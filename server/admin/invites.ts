import type { Firestore } from "firebase-admin/firestore";

export class InviteError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const THROTTLE_MS = 5 * 60 * 1000;
const ORG_INVITER_ROLES = ["owner", "admin", "manager"];

const throttled = (lastEmailedAt: unknown, now: number) => {
  const t = typeof lastEmailedAt === "string" ? Date.parse(lastEmailedAt) : NaN;
  return Number.isFinite(t) && now - t < THROTTLE_MS;
};

/** Emails a beta invite. With `create`, an address that is not on the list yet is added first (admin-only caller). */
export async function prepareBetaInvite(db: Firestore, emailRaw: string, now = Date.now(), opts: { create?: boolean; invitedBy?: string } = {}): Promise<{ email: string; created: boolean }> {
  const email = String(emailRaw || "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new InviteError(400, "Enter a valid email address.");
  const ref = db.collection("betaInvitations").doc(email);
  const snap = await ref.get();
  if (!snap.exists) {
    if (!opts.create) throw new InviteError(404, "That email is not on the beta list. Add it first.");
    await ref.set({ email, invitedAt: new Date(now).toISOString(), invitedBy: opts.invitedBy || null, lastEmailedAt: new Date(now).toISOString() });
    return { email, created: true };
  }
  if (throttled(snap.data()?.lastEmailedAt, now)) throw new InviteError(429, "An invite was emailed to this address a moment ago. Try again in a few minutes.");
  await ref.update({ lastEmailedAt: new Date(now).toISOString() });
  return { email, created: false };
}

export interface OrgInviteDetails { email: string; orgName: string; role: string; inviterName: string }

/**
 * An organization invitation may be emailed by an owner, admin or manager of the same organization
 * (or a super admin). The recipient and organization come from the stored invitation, never from the request.
 */
export async function prepareOrgInvite(db: Firestore, invitationId: string, callerUid: string, now = Date.now()): Promise<OrgInviteDetails> {
  const ref = db.collection("invitations").doc(String(invitationId || "x"));
  const snap = await ref.get();
  if (!snap.exists) throw new InviteError(404, "Invitation not found.");
  const inv = snap.data()!;
  if (inv.status !== "pending") throw new InviteError(409, "That invitation is no longer pending.");

  const caller = (await db.collection("users").doc(callerUid).get()).data() || {};
  const sameOrg = !!inv.orgId && caller.orgId === inv.orgId;
  if (!(caller.isSuperAdmin === true || (sameOrg && ORG_INVITER_ROLES.includes(caller.role)))) {
    throw new InviteError(403, "Only an owner, admin or manager of this organization can email invitations.");
  }
  const email = String(inv.email || "").trim().toLowerCase();
  if (!email) throw new InviteError(400, "This invitation has no email address.");
  if (throttled(inv.lastEmailedAt, now)) throw new InviteError(429, "This invitation was emailed a moment ago. Try again in a few minutes.");

  await ref.update({ lastEmailedAt: new Date(now).toISOString(), lastEmailedBy: callerUid });
  return { email, orgName: String(inv.orgName || "an organization"), role: String(inv.role || "member"), inviterName: String(caller.displayName || inv.invitedBy || "A teammate") };
}
