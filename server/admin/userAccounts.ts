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
