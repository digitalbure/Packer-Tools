import type { Auth } from "firebase-admin/auth";
import type { Firestore } from "firebase-admin/firestore";
import { FieldPath } from "firebase-admin/firestore";

export class AdminUserError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface CreateUserInput {
  displayName: string;
  email: string;
  role?: string;
  plan?: string;
  isSuperAdmin?: boolean;
  isBetaTester?: boolean;
  orgId?: string;
  deptId?: string;
  teamId?: string;
}

const CARRY_FIELDS = ["role", "plan", "isSuperAdmin", "isBetaTester", "orgId", "deptId", "teamId"] as const;

const clean = (v: unknown, max = 120) => String(v ?? "").trim().slice(0, max);

/** Only a super admin may mint another super admin or owner. */
export async function callerIsSuperAdmin(db: Firestore, uid: string, claims: any = {}): Promise<boolean> {
  if (claims.role === "superAdmin") return true;
  const snap = await db.collection("users").doc(uid).get();
  return snap.data()?.isSuperAdmin === true;
}

/**
 * Creates a real Firebase Auth account (no password) plus its users/{uid} profile, and returns a one-time
 * set-password link. The link also verifies the email address when it is used.
 */
export async function createManagedUser(
  auth: Auth,
  db: Firestore,
  input: CreateUserInput,
  actorUid: string,
  actorIsSuper: boolean,
  continueUrl: string
): Promise<{ uid: string; link: string }> {
  const email = clean(input.email, 254).toLowerCase();
  const displayName = clean(input.displayName, 80);
  if (!displayName || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new AdminUserError(400, "Enter a name and a valid email address.");

  const role = clean(input.role || "viewer", 30);
  if ((input.isSuperAdmin || role === "owner") && !actorIsSuper) {
    throw new AdminUserError(403, "Only a super admin can create another super admin or owner.");
  }

  try {
    await auth.getUserByEmail(email);
    throw new AdminUserError(409, "An account with this email already exists. If it is a manually added profile, use Link manual users.");
  } catch (e: any) {
    if (e instanceof AdminUserError) throw e;
    if (e?.code !== "auth/user-not-found") throw e;
  }

  const record = await auth.createUser({ email, displayName, emailVerified: false });
  const uid = record.uid;

  const profile: Record<string, unknown> = {
    uid,
    email,
    displayName,
    photoURL: `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(displayName)}`,
    role,
    plan: clean(input.plan || "free", 30),
    isSuperAdmin: !!input.isSuperAdmin,
    isBetaTester: !!input.isBetaTester,
    createdAt: new Date().toISOString(),
    createdBy: actorUid,
    addedByAdmin: true,
  };
  for (const k of ["orgId", "deptId", "teamId"] as const) if (clean(input[k])) profile[k] = clean(input[k]);
  await db.collection("users").doc(uid).set(profile);

  const link = await resetLink(auth, email, continueUrl);
  await db.collection("adminAuditLogs").add({ actorUid, action: "admin.create_user", targetUid: uid, at: new Date().toISOString(), after: { email, role, plan: profile.plan } });
  return { uid, link };
}

export async function resetLink(auth: Auth, email: string, continueUrl: string): Promise<string> {
  try {
    return await auth.generatePasswordResetLink(email, { url: continueUrl });
  } catch (e: any) {
    // A continue URL on a domain not authorised in Firebase Auth is rejected; the plain link still works.
    if (/domain|continue|url/i.test(String(e?.message))) return auth.generatePasswordResetLink(email);
    throw e;
  }
}

export type OrphanStatus = "ready" | "no_account" | "unverified";
export interface OrphanRow {
  orphanUid: string;
  email: string;
  displayName: string;
  status: OrphanStatus;
  realUid?: string;
  /** true when the real account already has a profile that the manual settings will be merged into */
  merge?: boolean;
}

/** Manually added profiles from before accounts were created have ids starting "man-" and no login. */
export async function findOrphans(auth: Auth, db: Firestore): Promise<OrphanRow[]> {
  const snap = await db.collection("users").where(FieldPath.documentId(), ">=", "man-").where(FieldPath.documentId(), "<", "man.").get();
  const rows: OrphanRow[] = [];
  for (const d of snap.docs) {
    const data = d.data();
    const email = clean(data.email, 254).toLowerCase();
    const row: OrphanRow = { orphanUid: d.id, email, displayName: clean(data.displayName, 80), status: "no_account" };
    if (email) {
      try {
        const rec = await auth.getUserByEmail(email);
        // Only a verified address may inherit the role and plan an admin set for that email.
        row.realUid = rec.uid;
        row.status = rec.emailVerified ? "ready" : "unverified";
        if (row.status === "ready") row.merge = (await db.collection("users").doc(rec.uid).get()).exists;
      } catch (e: any) {
        if (e?.code !== "auth/user-not-found") throw e;
      }
    }
    rows.push(row);
  }
  return rows;
}

export async function applyOrphanLinks(auth: Auth, db: Firestore, actorUid: string): Promise<{ linked: OrphanRow[]; skipped: OrphanRow[] }> {
  const rows = await findOrphans(auth, db);
  const linked: OrphanRow[] = [];
  const skipped: OrphanRow[] = [];
  for (const row of rows) {
    if (row.status !== "ready" || !row.realUid) { skipped.push(row); continue; }
    const orphanRef = db.collection("users").doc(row.orphanUid);
    const targetRef = db.collection("users").doc(row.realUid);
    const orphan = (await orphanRef.get()).data() || {};
    const carry: Record<string, unknown> = {};
    for (const k of CARRY_FIELDS) if (orphan[k] !== undefined && orphan[k] !== "") carry[k] = orphan[k];
    const now = new Date().toISOString();
    const target = await targetRef.get();
    if (target.exists) {
      await targetRef.update({ ...carry, linkedFromManualUid: row.orphanUid, updatedAt: now });
    } else {
      await targetRef.set({ ...orphan, uid: row.realUid, linkedFromManualUid: row.orphanUid, updatedAt: now });
    }
    await orphanRef.delete();
    await db.collection("adminAuditLogs").add({ actorUid, action: "admin.link_manual_user", targetUid: row.realUid, at: now, before: { orphanUid: row.orphanUid }, after: carry });
    linked.push(row);
  }
  return { linked, skipped };
}

export interface DeleteResult { uid: string; email: string; deletedLogin: boolean }

/**
 * Deletes a user: their login (if they have one; profiles added by hand before accounts were real have none),
 * their profile and everything stored under it (gear library and the like). Only a super admin may do this,
 * never to themselves and never to another super admin (remove that access first). Data owned elsewhere
 * (organizations, shared lists) is not touched.
 */
export async function deleteManagedUser(auth: Auth, db: Firestore, targetUid: string, actorUid: string, actorIsSuper: boolean): Promise<DeleteResult> {
  const uid = String(targetUid || "").trim();
  if (!uid || uid.length > 200 || uid.includes("/")) throw new AdminUserError(400, "Choose a user to delete.");
  if (!actorIsSuper) throw new AdminUserError(403, "Only a super admin can delete users.");
  if (uid === actorUid) throw new AdminUserError(400, "You can't delete your own account here.");

  const ref = db.collection("users").doc(uid);
  const snap = await ref.get();
  const profile = snap.data() || {};
  let authUser: { email?: string } | null = null;
  try { authUser = await auth.getUser(uid); } catch (e: any) { if (e?.code !== "auth/user-not-found") throw e; }
  if (!snap.exists && !authUser) throw new AdminUserError(404, "That user no longer exists.");
  if (profile.isSuperAdmin === true || profile.role === "superAdmin") {
    throw new AdminUserError(403, "That user is a super admin. Remove their super admin access first, then delete them.");
  }

  if (authUser) await auth.deleteUser(uid);
  await db.recursiveDelete(ref);
  const email = String(profile.email || authUser?.email || "");
  console.log(`[AdminUsers] ${actorUid} deleted user ${uid} (${email})`);
  return { uid, email, deletedLogin: !!authUser };
}

const RESEND_THROTTLE_MS = 2 * 60 * 1000;

export interface ResendResult { uid: string; email: string; name: string; link: string }

/**
 * A fresh one-time set-password link for a user who has a login. Refused when they have none (profiles added by
 * hand before accounts were real) and when one was sent in the last two minutes.
 */
export async function prepareSetPasswordLink(auth: Auth, db: Firestore, targetUid: string, actorUid: string, continueUrl: string, now = Date.now()): Promise<ResendResult> {
  const uid = String(targetUid || "").trim();
  if (!uid || uid.length > 200 || uid.includes("/")) throw new AdminUserError(400, "Choose a user.");
  const ref = db.collection("users").doc(uid);
  const snap = await ref.get();
  let authUser: { email?: string; displayName?: string } | null = null;
  try { authUser = await auth.getUser(uid); } catch (e: any) { if (e?.code !== "auth/user-not-found") throw e; }
  if (!snap.exists && !authUser) throw new AdminUserError(404, "That user no longer exists.");
  if (!authUser) throw new AdminUserError(409, "This person has no login yet. Ask them to sign up at packer.tools with the same email, then use Link manual users.");
  const email = String(authUser.email || snap.data()?.email || "").trim().toLowerCase();
  if (!email) throw new AdminUserError(409, "This person has no email address.");
  const last = Date.parse(String(snap.data()?.setPasswordEmailedAt || ""));
  if (Number.isFinite(last) && now - last < RESEND_THROTTLE_MS) throw new AdminUserError(429, "A link was sent a moment ago. Try again in a couple of minutes.");

  const link = await resetLink(auth, email, continueUrl);
  await ref.set({ setPasswordEmailedAt: new Date(now).toISOString() }, { merge: true });
  await db.collection("adminAuditLogs").add({ actorUid, action: "admin.resend_set_password", targetUid: uid, at: new Date(now).toISOString(), after: { email } });
  return { uid, email, name: String(snap.data()?.displayName || authUser.displayName || email), link };
}
