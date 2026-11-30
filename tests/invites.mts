/** Who may email an invitation, and the resend throttle. Firestore emulator via the Admin SDK. */
import { dbAdmin } from "../server/firebaseAdmin";
import { InviteError, prepareBetaInvite, prepareOrgInvite } from "../server/admin/invites";

let pass = 0, failed = 0;
const check = (name: string, cond: boolean, extra = "") => { cond ? pass++ : failed++; console.log(`${cond ? "PASS" : "FAIL"}  ${name}${cond ? "" : "  <- " + extra}`); };
const status = async (p: Promise<unknown>) => { try { await p; return 200; } catch (e: any) { return e instanceof InviteError ? e.status : -1; } };

const T0 = Date.parse("2026-11-29T10:00:00Z");

await dbAdmin.collection("betaInvitations").doc("new@beta.dev").set({ email: "new@beta.dev" });
check("rejects a malformed email (400)", await status(prepareBetaInvite(dbAdmin, "nope", T0)) === 400);
check("rejects an email that is not on the beta list (404)", await status(prepareBetaInvite(dbAdmin, "ghost@beta.dev", T0)) === 404);
const made = await prepareBetaInvite(dbAdmin, " Fresh@Beta.dev ", T0, { create: true, invitedBy: "admin1" });
const madeDoc = (await dbAdmin.collection("betaInvitations").doc("fresh@beta.dev").get()).data();
check("create: an unlisted email is added and flagged as created", made.created === true && made.email === "fresh@beta.dev" && madeDoc?.invitedBy === "admin1");
check("create: still rejects a malformed email (400)", await status(prepareBetaInvite(dbAdmin, "nope", T0, { create: true })) === 400);
check("create: a repeat is throttled (429)", await status(prepareBetaInvite(dbAdmin, "fresh@beta.dev", T0 + 60_000, { create: true })) === 429);
check("accepts a listed email, case-insensitively", (await prepareBetaInvite(dbAdmin, " NEW@Beta.dev ", T0)).email === "new@beta.dev");
check("a repeat within 5 minutes is throttled (429)", await status(prepareBetaInvite(dbAdmin, "new@beta.dev", T0 + 60_000)) === 429);
check("it can be sent again after 5 minutes", await status(prepareBetaInvite(dbAdmin, "new@beta.dev", T0 + 6 * 60_000)) === 200);

await dbAdmin.collection("users").doc("owner1").set({ uid: "owner1", orgId: "orgA", role: "owner", displayName: "Olive Owner" });
await dbAdmin.collection("users").doc("tech1").set({ uid: "tech1", orgId: "orgA", role: "technician" });
await dbAdmin.collection("users").doc("other1").set({ uid: "other1", orgId: "orgB", role: "owner" });
await dbAdmin.collection("users").doc("super1").set({ uid: "super1", orgId: "orgZ", role: "viewer", isSuperAdmin: true });
const inv = (id: string, extra: Record<string, unknown> = {}) => dbAdmin.collection("invitations").doc(id).set({ email: "Guest@Org.dev", orgId: "orgA", orgName: "Acme AV", role: "technician", status: "pending", invitedBy: "Olive Owner", ...extra });
await inv("i1"); await inv("i2"); await inv("i3"); await inv("i4"); await inv("i5", { status: "accepted" });

const d = await prepareOrgInvite(dbAdmin, "i1", "owner1", T0);
check("an org owner can email an invitation; recipient and org come from the stored invite", d.email === "guest@org.dev" && d.orgName === "Acme AV" && d.inviterName === "Olive Owner");
check("a technician in the same org cannot (403)", await status(prepareOrgInvite(dbAdmin, "i2", "tech1", T0)) === 403);
check("an owner of a different org cannot (403)", await status(prepareOrgInvite(dbAdmin, "i2", "other1", T0)) === 403);
check("a super admin can", await status(prepareOrgInvite(dbAdmin, "i3", "super1", T0)) === 200);
check("a repeat is throttled (429)", await status(prepareOrgInvite(dbAdmin, "i1", "owner1", T0 + 30_000)) === 429);
check("an accepted invitation is refused (409)", await status(prepareOrgInvite(dbAdmin, "i5", "owner1", T0)) === 409);
check("an unknown invitation is refused (404)", await status(prepareOrgInvite(dbAdmin, "nope", "owner1", T0)) === 404);
await dbAdmin.collection("invitations").doc("i4").update({ orgId: "" });
check("an invitation with no org cannot be emailed by a non-super admin (403)", await status(prepareOrgInvite(dbAdmin, "i4", "owner1", T0)) === 403);

console.log(`\n${pass} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
