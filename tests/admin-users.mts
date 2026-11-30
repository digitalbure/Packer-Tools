/** Admin-created accounts and linking of manually added ("man-…") profiles. Auth + Firestore emulators, Admin SDK. */
import { admin, dbAdmin } from "../server/firebaseAdmin";
import { AdminUserError, applyOrphanLinks, createManagedUser, deleteManagedUser, findOrphans, prepareSetPasswordLink } from "../server/admin/userAccounts";

let pass = 0, failed = 0;
const check = (name: string, cond: boolean, extra = "") => { cond ? pass++ : failed++; console.log(`${cond ? "PASS" : "FAIL"}  ${name}${cond ? "" : "  <- " + extra}`); };
const auth = admin.auth();
const rejects = async (p: Promise<unknown>, status: number) => { try { await p; return false; } catch (e: any) { return e instanceof AdminUserError && e.status === status; } };

// ---- create ----
const created = await createManagedUser(auth, dbAdmin, { displayName: "Ana Ravu", email: "Ana@Created.dev", role: "editor", plan: "pro", orgId: "orgX" }, "admin1", false, "https://packer.tools/");
const rec = await auth.getUser(created.uid);
check("creates a real Firebase account for the email (lower-cased)", rec.email === "ana@created.dev");
check("the new account starts unverified with no password", rec.emailVerified === false && (rec.providerData || []).length === 0);
const prof = (await dbAdmin.collection("users").doc(created.uid).get()).data()!;
check("profile uses the real uid, with the role, plan and org the admin chose", prof.uid === created.uid && prof.role === "editor" && prof.plan === "pro" && prof.orgId === "orgX");
check("a set-password link is returned", typeof created.link === "string" && created.link.length > 20);
check("the action is written to the admin audit log", (await dbAdmin.collection("adminAuditLogs").where("targetUid", "==", created.uid).get()).size === 1);
check("a second account for the same email is refused (409)", await rejects(createManagedUser(auth, dbAdmin, { displayName: "Dup", email: "ana@created.dev" }, "admin1", false, "https://packer.tools/"), 409));
check("an invalid email is refused (400)", await rejects(createManagedUser(auth, dbAdmin, { displayName: "X", email: "not-an-email" }, "admin1", false, "https://packer.tools/"), 400));
check("a non-super admin cannot create a super admin (403)", await rejects(createManagedUser(auth, dbAdmin, { displayName: "Eve", email: "eve@created.dev", isSuperAdmin: true }, "admin1", false, "https://packer.tools/"), 403));
check("a non-super admin cannot create an owner (403)", await rejects(createManagedUser(auth, dbAdmin, { displayName: "Own", email: "own@created.dev", role: "owner" }, "admin1", false, "https://packer.tools/"), 403));
const sup = await createManagedUser(auth, dbAdmin, { displayName: "Sue", email: "sue@created.dev", isSuperAdmin: true }, "super1", true, "https://packer.tools/");
check("a super admin can create a super admin", (await dbAdmin.collection("users").doc(sup.uid).get()).data()?.isSuperAdmin === true);

// ---- orphan linking ----
const man = (id: string, data: Record<string, unknown>) => dbAdmin.collection("users").doc(id).set({ uid: id, ...data });
await man("man-aaa", { email: "verified-existing@orph.dev", displayName: "Manual A", role: "manager", plan: "pro", isBetaTester: true, orgId: "orgA" });
await man("man-bbb", { email: "verified-noprofile@orph.dev", displayName: "Manual B", role: "editor", plan: "enterprise" });
await man("man-ccc", { email: "nobody@orph.dev", displayName: "Manual C", role: "viewer", plan: "free" });
await man("man-ddd", { email: "unverified@orph.dev", displayName: "Manual D", role: "admin", plan: "enterprise", isSuperAdmin: true });
await dbAdmin.collection("users").doc("real-unrelated").set({ uid: "real-unrelated", email: "x@x.dev" });

const a = await auth.createUser({ email: "verified-existing@orph.dev", emailVerified: true });
await dbAdmin.collection("users").doc(a.uid).set({ uid: a.uid, email: "verified-existing@orph.dev", displayName: "Real A", photoURL: "p.png", role: "viewer", plan: "free" });
const b = await auth.createUser({ email: "verified-noprofile@orph.dev", emailVerified: true });
await auth.createUser({ email: "unverified@orph.dev", emailVerified: false });

const rows = await findOrphans(auth, dbAdmin);
const by = (id: string) => rows.find(r => r.orphanUid === id)!;
check("only man- profiles are listed", rows.length === 4 && !rows.some(r => r.orphanUid === "real-unrelated" || r.orphanUid === created.uid));
check("verified account with a profile is ready to merge", by("man-aaa").status === "ready" && by("man-aaa").merge === true);
check("verified account with no profile is ready to create", by("man-bbb").status === "ready" && by("man-bbb").merge === false);
check("an email with no account is reported, not linked", by("man-ccc").status === "no_account");
check("an unverified account is not linked", by("man-ddd").status === "unverified");

const result = await applyOrphanLinks(auth, dbAdmin, "admin1");
check("links the two ready profiles and skips the other two", result.linked.length === 2 && result.skipped.length === 2);
const merged = (await dbAdmin.collection("users").doc(a.uid).get()).data()!;
check("merge applies the admin's role, plan, beta and org to the real profile", merged.role === "manager" && merged.plan === "pro" && merged.isBetaTester === true && merged.orgId === "orgA");
check("merge keeps the person's own name and photo", merged.displayName === "Real A" && merged.photoURL === "p.png" && merged.uid === a.uid);
const made = (await dbAdmin.collection("users").doc(b.uid).get()).data()!;
check("a missing profile is created under the real uid", made.uid === b.uid && made.role === "editor" && made.plan === "enterprise");
check("linked manual profiles are removed", !(await dbAdmin.collection("users").doc("man-aaa").get()).exists && !(await dbAdmin.collection("users").doc("man-bbb").get()).exists);
check("skipped manual profiles are left untouched", (await dbAdmin.collection("users").doc("man-ccc").get()).exists && (await dbAdmin.collection("users").doc("man-ddd").get()).exists);
const unv = (await dbAdmin.collection("users").doc("man-ddd").get()).data()!;
check("the unverified owner's super-admin flag did not transfer", unv.isSuperAdmin === true && !(await dbAdmin.collection("users").doc((await auth.getUserByEmail("unverified@orph.dev")).uid).get()).exists);

// ---- resend the set-password link ----
const T = Date.parse("2026-12-01T10:00:00Z");
const rl = await prepareSetPasswordLink(auth, dbAdmin, created.uid, "super1", "https://packer.tools/", T);
check("resend: returns a fresh link for the user's own email and name", rl.email === "ana@created.dev" && rl.link.length > 20 && rl.name === "Ana Ravu" && rl.link !== created.link);
check("resend: a repeat within 2 minutes is throttled (429)", await rejects(prepareSetPasswordLink(auth, dbAdmin, created.uid, "super1", "https://packer.tools/", T + 60_000), 429));
check("resend: allowed again after 2 minutes", (await prepareSetPasswordLink(auth, dbAdmin, created.uid, "super1", "https://packer.tools/", T + 3 * 60_000)).email === "ana@created.dev");
await dbAdmin.collection("users").doc("man-nologin").set({ uid: "man-nologin", email: "nologin@x.dev", displayName: "No Login" });
check("resend: a profile with no login is refused with guidance (409)", await rejects(prepareSetPasswordLink(auth, dbAdmin, "man-nologin", "super1", "https://packer.tools/", T), 409));
check("resend: an unknown user is a 404 and a bad id a 400", await rejects(prepareSetPasswordLink(auth, dbAdmin, "ghost-id", "super1", "https://packer.tools/", T), 404) && await rejects(prepareSetPasswordLink(auth, dbAdmin, "a/b", "super1", "https://packer.tools/", T), 400));
check("resend: is written to the admin audit log", (await dbAdmin.collection("adminAuditLogs").where("action", "==", "admin.resend_set_password").get()).size === 2);

// ---- delete ----
const delMe = await createManagedUser(auth, dbAdmin, { displayName: "Del Me", email: "delme@created.dev" }, "super1", true, "https://packer.tools/");
await dbAdmin.collection("users").doc(delMe.uid).collection("gearLibrary").doc("g1").set({ name: "Camera" });
check("a non-super admin cannot delete (403)", await rejects(deleteManagedUser(auth, dbAdmin, delMe.uid, "admin1", false), 403) && (await dbAdmin.collection("users").doc(delMe.uid).get()).exists);
check("you cannot delete yourself (400)", await rejects(deleteManagedUser(auth, dbAdmin, "super1", "super1", true), 400));
check("another super admin cannot be deleted (403)", await rejects(deleteManagedUser(auth, dbAdmin, sup.uid, "super1", true), 403) && (await dbAdmin.collection("users").doc(sup.uid).get()).exists);
check("a missing or invalid uid is refused (400)", await rejects(deleteManagedUser(auth, dbAdmin, "", "super1", true), 400) && await rejects(deleteManagedUser(auth, dbAdmin, "a/b", "super1", true), 400));
check("an unknown user is a 404", await rejects(deleteManagedUser(auth, dbAdmin, "nobody-here", "super1", true), 404));
const gone = await deleteManagedUser(auth, dbAdmin, delMe.uid, "super1", true);
check("deleting removes the login, the profile and what is stored under it", gone.deletedLogin === true && gone.email === "delme@created.dev"
  && !(await dbAdmin.collection("users").doc(delMe.uid).get()).exists
  && (await dbAdmin.collection("users").doc(delMe.uid).collection("gearLibrary").get()).empty
  && await auth.getUser(delMe.uid).then(() => false, (e: any) => e.code === "auth/user-not-found"));
check("a profile added by hand (no login) can be deleted too", await (async () => {
  await dbAdmin.collection("users").doc("man-zzz").set({ uid: "man-zzz", email: "hand@added.dev", displayName: "By hand", role: "viewer", plan: "free" });
  const r = await deleteManagedUser(auth, dbAdmin, "man-zzz", "super1", true);
  return r.deletedLogin === false && !(await dbAdmin.collection("users").doc("man-zzz").get()).exists;
})());

console.log(`\n${pass} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
