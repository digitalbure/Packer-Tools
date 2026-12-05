import crypto from "crypto";
import type { Firestore } from "firebase-admin/firestore";
import { chargeKindLabel, chargesReference, parseChargesReference, MAX_CHARGES, type RentalCharge } from "../../src/lib/rentalPayment";

/**
 * Frilensa (invoicing and bookkeeping, frilensa.com) connection for a Packer Tools user.
 *
 * Packer Tools stays in charge of the gear; Frilensa handles the money. The user connects with Frilensa's
 * OAuth (authorization code + PKCE, dynamic client registration), and the server then:
 *  - sends their gear to Frilensa (PUT/POST /api/v1/gear): a copy they can turn into services and listings;
 *  - creates draft quotes in Frilensa from Packer Tools rental bookings (POST /api/v1/documents);
 *  - creates draft invoices for after-hire charges (damage, missing items, late returns) on a rental.
 * Frilensa's API only reads and creates drafts: nothing is sent to a client or marked paid from here.
 *
 * Server-only collections (Firestore rules deny clients): frilensaConnections/{uid} (tokens, encrypted
 * when INTEGRATIONS_KEY is set), frilensaOAuthStates/{state}, frilensaClients/{origin hash}.
 */

export const FRILENSA_URL = (process.env.FRILENSA_URL || "https://frilensa.com").replace(/\/+$/, "");
const CONNECTIONS = "frilensaConnections";
const STATES = "frilensaOAuthStates";
const CLIENTS = "frilensaClients";
const STATE_TTL_MS = 10 * 60_000;
const BATCH = 100;

export class FrilensaError extends Error {
  /** `details` are extra fields from Frilensa (for a 402: limit, max, used, monthly, plan, upgrade) passed on to the app. */
  constructor(public status: number, message: string, public details?: Record<string, unknown>) { super(message); }
}

const PLAN_FIELDS = ["limit", "max", "used", "monthly", "plan", "upgrade"];
const pick = (o: any, keys: string[]) => Object.fromEntries(keys.filter(k => o && o[k] !== undefined).map(k => [k, o[k]]));

/** Where Frilensa sends the user back to. Production is always packer.tools (the address registered once); local dev uses its own. */
export function redirectUriFor(origin: string) {
  const local = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  return `${local ? origin : (process.env.FRILENSA_REDIRECT_BASE || "https://packer.tools").replace(/\/+$/, "")}/api/frilensa/callback`;
}

/** Why Frilensa refused a person who can't sign up, in words for the app. */
export const SIGNUP_MESSAGES: Record<string, string> = {
  signup_invite_only: "Frilensa is invite-only right now, so a new account can't be created yet. Ask for an invite, then connect again.",
  signup_closed: "Frilensa isn't accepting new accounts right now. Try again later."
};

export type Fetch = (url: string, init?: any) => Promise<{ ok: boolean; status: number; json: () => Promise<any> }>;

export interface Connection {
  uid: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  clientId: string;
  frilensaUrl: string;
  connectedAt: string;
  scope: string;
  /** Which gear to send: everything, or only gear marked available for hire. */
  gearScope: "rentable" | "all";
  lastSync?: { at: string; sent: number; removed: number; errors: number; message?: string };
  account?: { name: string; email: string };
  refreshLeaseUntil?: number;
  /** This connection's own webhook address id (given to Frilensa up front), and the sealed signing secret once pasted. */
  webhookId?: string;
  webhookSecret?: string;
}

// ---------- Token storage (encrypted at rest when INTEGRATIONS_KEY is set) ----------

const key = () => process.env.INTEGRATIONS_KEY ? crypto.createHash("sha256").update(process.env.INTEGRATIONS_KEY).digest() : null;
export function seal(text: string): string {
  const k = key();
  if (!k) return text;
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", k, iv);
  const enc = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return `enc:${iv.toString("base64url")}.${c.getAuthTag().toString("base64url")}.${enc.toString("base64url")}`;
}
export function unseal(stored: string): string {
  if (!stored.startsWith("enc:")) return stored;
  const k = key();
  if (!k) throw new FrilensaError(500, "The Frilensa connection can't be read: INTEGRATIONS_KEY is not set on the server.");
  const [iv, tag, data] = stored.slice(4).split(".").map(s => Buffer.from(s, "base64url"));
  const d = crypto.createDecipheriv("aes-256-gcm", k, iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]).toString("utf8");
}

const form = (body: Record<string, string>) => ({
  method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(body).toString()
});

// ---------- Connecting ----------

/** This server's OAuth client at Frilensa for a redirect URI, registered once and reused. */
async function clientFor(db: Firestore, fetchFn: Fetch, redirectUri: string): Promise<string> {
  const id = crypto.createHash("sha256").update(`${FRILENSA_URL}|${redirectUri}`).digest("hex").slice(0, 40);
  const ref = db.collection(CLIENTS).doc(id);
  const existing = (await ref.get()).data();
  if (existing?.clientId) return existing.clientId;
  const res = await fetchFn(`${FRILENSA_URL}/oauth/register`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ client_name: "Packer Tools", redirect_uris: [redirectUri] })
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.client_id) throw new FrilensaError(502, "Frilensa didn't accept the connection request. Try again in a minute.");
  await ref.set({ clientId: body.client_id, redirectUri, frilensaUrl: FRILENSA_URL, createdAt: new Date().toISOString() });
  return body.client_id;
}

/** Starts connecting: returns the Frilensa page to send the user to. */
export async function startConnect(db: Firestore, fetchFn: Fetch, uid: string, redirectUri: string, returnTo = "/profile?tab=frilensa") {
  // Tokens are only ever stored encrypted: refuse to connect rather than keep them in the clear.
  if (!key()) throw new FrilensaError(500, "Billing can't be connected on this server yet: INTEGRATIONS_KEY is not set.");
  const clientId = await clientFor(db, fetchFn, redirectUri);
  const verifier = crypto.randomBytes(32).toString("base64url");
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
  const state = crypto.randomBytes(24).toString("base64url");
  await db.collection(STATES).doc(state).set({ uid, verifier: seal(verifier), clientId, redirectUri, returnTo, expiresAt: Date.now() + STATE_TTL_MS });
  const url = new URL(`${FRILENSA_URL}/oauth/authorize`);
  Object.entries({
    response_type: "code", client_id: clientId, redirect_uri: redirectUri, state, code_challenge: challenge, code_challenge_method: "S256",
    scope: "read draft", resource: `${FRILENSA_URL}/api/v1`
  }).forEach(([k, v]) => url.searchParams.set(k, v));
  return url.toString();
}

/** Finishes connecting after Frilensa sends the user back. Returns where to send them in Packer Tools. */
export async function finishConnect(db: Firestore, fetchFn: Fetch, state: string, code: string) {
  const ref = db.collection(STATES).doc(String(state).slice(0, 100));
  const saved = await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists) return null;
    tx.delete(ref);
    return snap.data() as any;
  });
  if (!saved || saved.expiresAt < Date.now()) throw new FrilensaError(400, "This connection request has expired. Start again from Packer Tools.");
  const res = await fetchFn(`${FRILENSA_URL}/oauth/token`, form({
    grant_type: "authorization_code", code, code_verifier: unseal(saved.verifier), client_id: saved.clientId, redirect_uri: saved.redirectUri
  }));
  const t = await res.json().catch(() => ({}));
  if (!res.ok || !t.access_token) throw new FrilensaError(502, "Frilensa didn't complete the connection. Start again from Packer Tools.");
  const prev = (await db.collection(CONNECTIONS).doc(saved.uid).get()).data() as Connection | undefined;
  const conn: Connection = {
    uid: saved.uid, accessToken: seal(t.access_token), refreshToken: seal(t.refresh_token || ""), expiresAt: Date.now() + (Number(t.expires_in) || 3600) * 1000,
    clientId: saved.clientId, frilensaUrl: FRILENSA_URL, connectedAt: new Date().toISOString(), scope: String(t.scope || ""),
    gearScope: prev?.gearScope || "rentable",
    webhookId: prev?.webhookId || crypto.randomBytes(18).toString("base64url"),
    ...(prev?.webhookSecret ? { webhookSecret: prev.webhookSecret } : {})
  };
  await db.collection(CONNECTIONS).doc(saved.uid).set(conn);
  return { uid: saved.uid, returnTo: saved.returnTo || "/profile?tab=frilensa" };
}

export async function getConnection(db: Firestore, uid: string) {
  return (await db.collection(CONNECTIONS).doc(uid).get()).data() as Connection | undefined;
}

/**
 * A working access token. Frilensa's refresh tokens are single use, so only one refresh may run at a time:
 * a short lease on the connection document makes other requests wait for it rather than refresh again.
 */
export async function accessToken(db: Firestore, fetchFn: Fetch, uid: string, wait = (ms: number) => new Promise(r => setTimeout(r, ms))): Promise<string> {
  const ref = db.collection(CONNECTIONS).doc(uid);
  for (let attempt = 0; attempt < 10; attempt++) {
    const conn = (await ref.get()).data() as Connection | undefined;
    if (!conn) throw new FrilensaError(409, "Connect Frilensa first.");
    if (conn.expiresAt > Date.now() + 60_000) return unseal(conn.accessToken);
    const leased = await db.runTransaction(async tx => {
      const c = (await tx.get(ref)).data() as Connection | undefined;
      if (!c || (c.refreshLeaseUntil && c.refreshLeaseUntil > Date.now()) || c.expiresAt > Date.now() + 60_000) return null;
      tx.update(ref, { refreshLeaseUntil: Date.now() + 30_000 });
      return c;
    });
    if (!leased) { await wait(500); continue; }
    const res = await fetchFn(`${FRILENSA_URL}/oauth/token`, form({ grant_type: "refresh_token", refresh_token: unseal(leased.refreshToken), client_id: leased.clientId }));
    const t = await res.json().catch(() => ({}));
    if (!res.ok || !t.access_token) {
      await ref.delete();
      throw new FrilensaError(409, "The Frilensa connection was removed or has expired. Connect Frilensa again.");
    }
    await ref.update({ accessToken: seal(t.access_token), refreshToken: seal(t.refresh_token || ""), expiresAt: Date.now() + (Number(t.expires_in) || 3600) * 1000, refreshLeaseUntil: 0 });
    return t.access_token;
  }
  throw new FrilensaError(503, "Frilensa is busy. Try again in a moment.");
}

/** Calls Frilensa's API as the user. */
export async function api(db: Firestore, fetchFn: Fetch, uid: string, method: string, path: string, body?: unknown) {
  const token = await accessToken(db, fetchFn, uid);
  const res = await fetchFn(`${FRILENSA_URL}/api/v1${path}`, {
    method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, ...(body !== undefined ? { body: JSON.stringify(body) } : {})
  });
  const out = await res.json().catch(() => ({}));
  if (res.status === 401) throw new FrilensaError(409, "The Frilensa connection was removed. Connect Frilensa again.");
  // A plan limit (402) and a conflict such as unavailable dates (409) are shown as Frilensa words them.
  if (res.status === 402) throw new FrilensaError(402, out?.error || "Your Frilensa plan limit has been reached.", pick(out, PLAN_FIELDS));
  if (res.status === 409) throw new FrilensaError(409, out?.error || "Frilensa couldn't accept that.");
  if (res.status === 404) throw new FrilensaError(404, out?.error || "Frilensa couldn't find that.");
  if (!res.ok) throw new FrilensaError(res.status >= 500 ? 502 : 400, out?.error || `Frilensa returned an error (${res.status}).`);
  return out;
}

export async function disconnect(db: Firestore, fetchFn: Fetch, uid: string) {
  const conn = await getConnection(db, uid);
  if (!conn) return;
  // Revoking either token ends the connection in Frilensa too.
  await fetchFn(`${FRILENSA_URL}/oauth/revoke`, form({ token: unseal(conn.refreshToken || conn.accessToken) })).catch(() => {});
  await db.collection(CONNECTIONS).doc(uid).delete();
}

// ---------- Gear ----------

const CONDITION: Record<string, string> = { new: "new", good: "good", fair: "fair", poor: "worn" };
const STATUS: Record<string, string> = { available: "available", in_use: "checked_out", maintenance: "maintenance", retired: "retired", missing: "missing" };
const today = () => new Date().toISOString().slice(0, 10);
const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v);

/** True for gear bookings that still hold the dates (not cancelled or declined). */
export const bookingHolds = (b: any) => !/cancel|declin|reject/i.test(`${b?.paymentStatus || ""} ${b?.status || ""}`);

/** One Packer Tools gear item in the shape Frilensa's gear sync takes. */
export function gearForFrilensa(item: any, allById: Map<string, any>, bookings: any[], origin: string) {
  const period = item.rentalPeriod || "day";
  const rate = Number(item.rentalPrice) || 0;
  const kit = [
    ...(Array.isArray(item.addOns) ? item.addOns.map((a: any) => String(a?.name || "").trim()).filter(Boolean) : []),
    ...(Array.isArray(item.childItemIds) ? item.childItemIds.map((id: string) => allById.get(id)?.name).filter(Boolean) : [])
  ];
  const counted = new Map<string, number>();
  kit.forEach(n => counted.set(n, (counted.get(n) || 0) + 1));
  const unavailable = bookings
    .filter(b => b.gearId === item.id && bookingHolds(b) && isDay(b.startDate) && isDay(b.endDate) && String(b.endDate).slice(0, 10) >= today())
    .slice(0, 200)
    .map(b => ({ from: String(b.startDate).slice(0, 10), to: String(b.endDate).slice(0, 10), reason: "Booked" }))
    .filter(u => u.from <= u.to);
  return {
    externalId: item.id,
    name: String(item.name || "Unnamed item").slice(0, 140),
    brand: item.brand || "",
    model: item.model || item.modelNumber || "",
    category: item.primaryCategory || item.category || "",
    description: item.description || "",
    serialNumber: item.serialNumber || "",
    quantity: Math.max(1, Number(item.quantity) || 1),
    ...(rate && period === "day" ? { dayRate: rate } : {}),
    ...(rate && period === "week" ? { weekRate: rate } : {}),
    ...(/^[A-Z]{3}$/.test(String(item.currency || "")) ? { currency: item.currency } : {}),
    ...(Number(item.price) > 0 ? { replacementValue: Number(item.price) } : {}),
    ...(CONDITION[item.condition] ? { condition: CONDITION[item.condition] } : {}),
    status: STATUS[item.status] || "available",
    kit: [...counted.entries()].map(([name, quantity]) => ({ name, quantity })),
    unavailable,
    externalUrl: `${origin}/gear/${encodeURIComponent(item.id)}`,
    updatedAt: item.updatedAt || item.createdAt || undefined
  };
}

/** Whether a gear item is one the user chose to send to Frilensa. */
export const qualifies = (g: any, conn: Pick<Connection, "gearScope">) =>
  (g.status !== "retired" || conn.gearScope === "all") &&
  (conn.gearScope === "all" || g.isAvailableForRent || g.marketplaceType === "rental" || g.marketplaceType === "both" || Number(g.rentalPrice) > 0);

/** Sends the user's gear to Frilensa, and removes items that are no longer here. */
export async function syncGear(db: Firestore, fetchFn: Fetch, uid: string, origin: string) {
  const conn = await getConnection(db, uid);
  if (!conn) throw new FrilensaError(409, "Connect Frilensa first.");
  const [gearSnap, bookingSnap] = await Promise.all([
    db.collection("users").doc(uid).collection("gearLibrary").get(),
    db.collection("gearBookings").where("ownerId", "==", uid).get()
  ]);
  const all = gearSnap.docs.map(d => ({ ...d.data(), id: d.id })) as any[];
  const byId = new Map(all.map(g => [g.id, g]));
  const chosen = all.filter(g => qualifies(g, conn));
  const bookings = bookingSnap.docs.map(d => d.data());
  const items = chosen.map(g => gearForFrilensa(g, byId, bookings, origin));

  let sent = 0, errors = 0;
  const services = { created: 0, updated: 0, edited: [] as string[] };
  for (let i = 0; i < items.length; i += BATCH) {
    const r = await api(db, fetchFn, uid, "POST", "/gear/batch", { source: "packer_tools", sourceName: "Packer Tools", items: items.slice(i, i + BATCH) });
    sent += (r.added || 0) + (r.updated || 0);
    errors += (r.errors || []).length;
    services.created += Number(r.services?.created) || 0;
    services.updated += Number(r.services?.updated) || 0;
    if (Array.isArray(r.services?.edited)) services.edited.push(...r.services.edited.map(String));
  }
  // Anything Frilensa still has from Packer Tools that isn't sent any more is marked removed there.
  const there = await api(db, fetchFn, uid, "GET", "/gear?source=packer_tools");
  const keep = new Set(items.map(i => i.externalId));
  let removed = 0;
  for (const g of (there.gear || []) as { externalId: string }[]) {
    if (keep.has(g.externalId)) continue;
    await api(db, fetchFn, uid, "DELETE", `/gear/${encodeURIComponent(g.externalId)}?source=packer_tools`);
    removed++;
  }
  const lastSync = { at: new Date().toISOString(), sent, removed, errors, services: { created: services.created, updated: services.updated, edited: services.edited.slice(0, 50) } };
  await db.collection(CONNECTIONS).doc(uid).update({ lastSync });
  return lastSync;
}

/** One gear item in Frilensa's shape, read fresh from Packer Tools (its kit and booked dates included). */
async function gearItem(db: Firestore, uid: string, id: string, origin: string, conn: Connection) {
  const lib = db.collection("users").doc(uid).collection("gearLibrary");
  const snap = await lib.doc(id).get();
  if (!snap.exists) return null;
  const g: any = { ...snap.data(), id };
  if (!qualifies(g, conn)) return null;
  const childIds: string[] = Array.isArray(g.childItemIds) ? g.childItemIds.slice(0, 50) : [];
  const children = await Promise.all(childIds.map(c => lib.doc(c).get()));
  const byId = new Map<string, any>(children.filter(c => c.exists).map(c => [c.id, { ...c.data(), id: c.id }]));
  const bookings = (await db.collection("gearBookings").where("ownerId", "==", uid).where("gearId", "==", id).get()).docs.map(d => d.data());
  return gearForFrilensa(g, byId, bookings, origin);
}

/**
 * Keeps Frilensa in step when gear changes here: items that still qualify are sent (PUT), the rest are
 * marked removed (DELETE). Failures on one item don't stop the others.
 */
export async function syncGearChanges(db: Firestore, fetchFn: Fetch, uid: string, origin: string, upserts: string[], removes: string[]) {
  const conn = await getConnection(db, uid);
  if (!conn || !conn.scope.includes("draft")) return { sent: 0, removed: 0, errors: 0, skipped: true };
  const gone = new Set(removes.map(String));
  let sent = 0, removed = 0, errors = 0;
  for (const id of [...new Set(upserts.map(String))].slice(0, 50)) {
    try {
      const item = await gearItem(db, uid, id, origin, conn);
      if (!item) { gone.add(id); continue; }
      await api(db, fetchFn, uid, "PUT", `/gear/${encodeURIComponent(id)}`, { source: "packer_tools", sourceName: "Packer Tools", ...item });
      sent++;
    } catch (e) {
      if (e instanceof FrilensaError && e.status === 402) throw e;
      errors++;
    }
  }
  for (const id of [...gone].slice(0, 50)) {
    try { await api(db, fetchFn, uid, "DELETE", `/gear/${encodeURIComponent(id)}?source=packer_tools`); removed++; }
    catch (e) { if (!(e instanceof FrilensaError && e.status === 404)) errors++; }
  }
  return { sent, removed, errors };
}

// ---------- Quotes from bookings ----------

const days = (from: string, to: string) => Math.max(1, Math.round((Date.parse(`${to.slice(0, 10)}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) / 86_400_000) + 1);

/** The draft quote for a Packer Tools gear booking: the hire, any transport, and the deposit noted. */
export function quoteForBooking(b: any, clientId: string, opts: { linked?: boolean; origin?: string } = {}) {
  const n = isDay(b.startDate) && isDay(b.endDate) ? days(b.startDate, b.endDate) : 1;
  const tax = Number(b.taxAmount) || 0;
  const transit = Number(b.pickupDropoff?.transitCost) || 0;
  const total = Number(b.totalPrice) || 0;
  // Packer Tools' total includes its tax either way; Frilensa adds the business's own VAT, so it's left out here.
  const hire = Math.max(0, total - tax - transit);
  const items: { name: string; description?: string; quantity: number; rate: number; gear?: { source: string; externalId: string } }[] = [{
    // Linked to the synced gear so Frilensa and Packer Tools know which kit this line is; the rate is this booking's own price.
    ...(opts.linked && b.gearId ? { gear: { source: "packer_tools", externalId: String(b.gearId) } } : {}),
    name: `${b.gearName || "Gear"} hire`,
    description: `${String(b.startDate).slice(0, 10)} to ${String(b.endDate).slice(0, 10)} (${n} day${n === 1 ? "" : "s"})${b.brand ? `, ${b.brand}` : ""}`,
    quantity: n, rate: Math.round((hire / n) * 100) / 100
  }];
  if (transit > 0) items.push({ name: "Delivery and collection", ...(b.pickupDropoff?.distanceKm ? { description: `${b.pickupDropoff.distanceKm} km` } : {}), quantity: 1, rate: transit });
  const deposit = Number(b.depositAmount ?? b.deposit) || 0;
  return {
    type: "quote", clientId, items,
    // One quote per rental: sending the same reference again returns the same draft.
    source: { app: "Packer Tools", reference: String(b.id || ""), ...(opts.origin ? { url: `${opts.origin}/listings` } : {}) },
    notes: [deposit > 0 ? `Refundable deposit: ${deposit.toFixed(2)}.` : "", `From Packer Tools booking ${b.id || ""}.`].filter(Boolean).join(" ")
  };
}

/** The renter as a Frilensa client: found by email, or added. */
async function clientForBooking(db: Firestore, fetchFn: Fetch, uid: string, b: any): Promise<string> {
  const email = String(b.clientEmail || "").trim().toLowerCase();
  const name = String(b.clientName || "").trim() || email || "Packer Tools client";
  let clientId = "";
  if (email) {
    const found = await api(db, fetchFn, uid, "GET", `/clients?search=${encodeURIComponent(email)}&limit=5`);
    clientId = (found.clients || []).find((c: any) => String(c.email || "").toLowerCase() === email)?.id || "";
  }
  if (!clientId) {
    const created = await api(db, fetchFn, uid, "POST", "/clients", { name, ...(email ? { email } : {}), ...(b.clientPhone ? { phone: String(b.clientPhone) } : {}) });
    clientId = created.client?.id;
    if (!clientId) throw new FrilensaError(502, "Frilensa didn't add the client. Try again.");
  }
  return clientId;
}

/** Creates a draft quote in Frilensa for one of the user's gear bookings, with the client found or added. */
export async function createQuoteForBooking(db: Firestore, fetchFn: Fetch, uid: string, bookingId: string, origin = "") {
  const ref = db.collection("gearBookings").doc(String(bookingId).slice(0, 200));
  const snap = await ref.get();
  const b = snap.data();
  if (!b || b.ownerId !== uid) throw new FrilensaError(404, "Booking not found.");
  const clientId = await clientForBooking(db, fetchFn, uid, b);
  const linked = !!b.gearId && (await db.collection("users").doc(uid).collection("gearLibrary").doc(String(b.gearId)).get()).exists;
  const out = await api(db, fetchFn, uid, "POST", "/documents", quoteForBooking({ ...b, id: snap.id }, clientId, { linked, origin }));
  const doc = out.document || {};
  const frilensaQuote = {
    id: doc.id || "", number: doc.number || "", total: doc.total ?? null, appUrl: doc.appUrl || "",
    createdAt: b.frilensaQuote?.createdAt || new Date().toISOString()
  };
  await ref.update({ frilensaQuote });
  return frilensaQuote;
}

// ---------- After-hire charges → draft invoice ----------

const CHARGE_LEASE_MS = 60_000;

/** The draft invoice for a batch of a rental's charges. Each batch has its own reference, so a retry never doubles it. */
export function chargesInvoiceForBooking(b: any, clientId: string, n: number, charges: RentalCharge[], origin = "") {
  const dates = isDay(b.startDate) && isDay(b.endDate) ? ` (${String(b.startDate).slice(0, 10)} to ${String(b.endDate).slice(0, 10)})` : "";
  return {
    type: "invoice", clientId,
    items: charges.map(c => ({
      name: `${chargeKindLabel(c.kind)}: ${c.gearName || "Item"}`.slice(0, 200),
      description: String(c.description || "").slice(0, 300),
      quantity: 1, rate: Math.round(Number(c.amount) * 100) / 100
    })),
    source: { app: "Packer Tools", reference: chargesReference(String(b.id), n), ...(origin ? { url: `${origin}/listings` } : {}) },
    notes: `Charges after the hire of ${b.gearName || "gear"}${dates}. From Packer Tools booking ${b.id}.`
  };
}

/**
 * Puts a rental's uninvoiced charges on a new draft invoice in Frilensa. The charges are picked and numbered in a
 * transaction first (a lease stops two presses running at once); a retry after a failure sends the same batch
 * under the same reference, which Frilensa answers with the invoice it already made.
 */
export async function createChargesInvoice(db: Firestore, fetchFn: Fetch, uid: string, bookingId: string, origin = "", nowMs = Date.now()) {
  const ref = db.collection("gearBookings").doc(String(bookingId).slice(0, 200));
  const conn = await getConnection(db, uid);
  if (!conn) throw new FrilensaError(409, "Connect Frilensa first (Profile → Frilensa).");
  if (!conn.scope.includes("draft")) throw new FrilensaError(403, "Packer Tools has read-only access to your Frilensa. Connect again and allow drafts.");

  const batch = await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    const b = snap.data();
    if (!b || b.ownerId !== uid) throw new FrilensaError(404, "Booking not found.");
    const charges: RentalCharge[] = (Array.isArray(b.charges) ? b.charges : []).slice(0, MAX_CHARGES);
    const pending = b.frilensaChargesPending;
    if (pending && Array.isArray(pending.chargeIds) && pending.chargeIds.length) {
      if (nowMs - Date.parse(pending.at || "") < CHARGE_LEASE_MS) throw new FrilensaError(409, "These charges are being sent to Frilensa already. Wait a moment.");
      const ids = new Set<string>(pending.chargeIds);
      const again = charges.filter(c => ids.has(c.id) && !c.invoice);
      if (again.length) {
        tx.update(ref, { frilensaChargesPending: { ...pending, at: new Date(nowMs).toISOString() } });
        return { b: { ...b, id: snap.id }, n: Number(pending.n), charges: again };
      }
    }
    const todo = charges.filter(c => !c.invoice && Number(c.amount) > 0);
    if (!todo.length) throw new FrilensaError(400, "There are no charges to invoice. Add a charge first.");
    const n = (Array.isArray(b.frilensaCharges) ? b.frilensaCharges.length : 0) + 1;
    tx.update(ref, { frilensaChargesPending: { n, chargeIds: todo.map(c => c.id), at: new Date(nowMs).toISOString() } });
    return { b: { ...b, id: snap.id }, n, charges: todo };
  });

  let out: any;
  try {
    const clientId = await clientForBooking(db, fetchFn, uid, batch.b);
    out = await api(db, fetchFn, uid, "POST", "/documents", chargesInvoiceForBooking(batch.b, clientId, batch.n, batch.charges, origin));
  } catch (err) {
    // Free the lease so the user can try again straight away; the same batch and reference are kept for that retry.
    await ref.update({ "frilensaChargesPending.at": new Date(0).toISOString() }).catch(() => {});
    throw err;
  }
  const d = out.document || {};
  const invoice = {
    n: batch.n, id: d.id || "", number: d.number || "", total: d.total ?? null, appUrl: d.appUrl || "",
    status: d.status || "draft", amountPaid: d.amountPaid ?? 0, onlineUrl: d.onlineUrl || "",
    chargeIds: batch.charges.map(c => c.id), createdAt: new Date(nowMs).toISOString()
  };
  await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    const b = snap.data() || {};
    const ids = new Set(invoice.chargeIds);
    const charges = (Array.isArray(b.charges) ? b.charges : []).map((c: RentalCharge) => ids.has(c.id) ? { ...c, invoice: { n: invoice.n, id: invoice.id, number: invoice.number } } : c);
    const list = (Array.isArray(b.frilensaCharges) ? b.frilensaCharges : []).filter((i: any) => i.n !== invoice.n);
    tx.update(ref, { charges, frilensaCharges: [...list, invoice].sort((a: any, z: any) => a.n - z.n), frilensaChargesPending: null });
  });
  return invoice;
}

// ---------- Webhooks (status back from Frilensa) ----------

const DELIVERIES = "frilensaDeliveries";
const REQUESTS = "frilensaRequests";
const MAX_AGE_SEC = 300;

/**
 * The user pastes the signing secret (whsec_…) from Frilensa → Settings → Webhooks. Each connection gets its own
 * endpoint id, so a delivery can be matched to the right user before the signature is checked.
 */
export async function setWebhookSecret(db: Firestore, uid: string, secret: string) {
  const conn = await getConnection(db, uid);
  if (!conn) throw new FrilensaError(409, "Connect Frilensa first.");
  const clean = String(secret || "").trim();
  if (!/^whsec_[A-Za-z0-9_\-]{16,200}$/.test(clean)) throw new FrilensaError(400, "That doesn't look like a Frilensa signing secret. It starts with whsec_.");
  const webhookId = conn.webhookId || crypto.randomBytes(18).toString("base64url");
  await db.collection(CONNECTIONS).doc(uid).update({ webhookId, webhookSecret: seal(clean) });
  return { webhookId };
}

/** Frilensa-Signature: t=<ts>,v1=<hex HMAC-SHA256 of "<ts>.<raw body>">; rejects anything older than 5 minutes. */
export function verifySignature(rawBody: string, header: string | undefined, secret: string, nowMs = Date.now()) {
  const m = String(header || "").match(/^t=(\d+),v1=([0-9a-f]{64})$/);
  if (!m) return false;
  if (Math.abs(nowMs / 1000 - Number(m[1])) > MAX_AGE_SEC) return false;
  const expected = crypto.createHmac("sha256", secret).update(`${m[1]}.${rawBody}`).digest();
  return crypto.timingSafeEqual(Buffer.from(m[2], "hex"), expected);
}

const HOLD_STAGES = new Set(["quote_accepted", "invoiced", "part_paid", "paid"]);
const RELEASE_STAGES = new Set(["dismissed", "cancelled"]);
const ours = (source: any) => source && source.app === "Packer Tools" && typeof source.reference === "string" && source.reference.length > 0 && source.reference.length <= 200;
const time = (v: unknown) => { const t = Date.parse(String(v || "")); return Number.isFinite(t) ? t : 0; };

/**
 * Applies one delivery to the rental it is about. Works from the state in the payload (stage / status and
 * updatedAt), so repeats and out-of-order deliveries can't move a rental backwards.
 */
export async function applyWebhook(db: Firestore, fetchFn: Fetch, uid: string, event: string, body: any, origin = "https://packer.tools") {
  let source: any, stage = "", status = "", updatedAt: unknown, summary: Record<string, unknown> = {};
  if (event === "booking_request.stage_changed" || event === "booking_request.created") {
    const br = body?.bookingRequest;
    source = br?.source; stage = String(br?.stage || ""); updatedAt = br?.updatedAt;
    summary = { requestId: br?.id || "", ref: br?.ref || "", quoteUrl: br?.quote?.onlineUrl || "", invoices: (br?.invoices || []).slice(0, 10).map((i: any) => ({ number: i.number, kind: i.kind, status: i.status, total: i.total, amountPaid: i.amountPaid, balance: i.balance, onlineUrl: i.onlineUrl || "" })) };
  } else if (/^document\.(accepted|part_paid|paid)$/.test(event)) {
    const d = body?.document;
    source = d?.source; status = String(d?.status || ""); updatedAt = d?.updatedAt;
    stage = event === "document.accepted" ? "quote_accepted" : event === "document.part_paid" ? "part_paid" : "paid";
    summary = { document: { id: d?.id || "", number: d?.number || "", type: d?.type || "", status, total: d?.total ?? null, amountPaid: d?.amountPaid ?? null, onlineUrl: d?.onlineUrl || "" } };
  } else return { applied: false, reason: "ignored event" };

  if (!ours(source)) return { applied: false, reason: "not a Packer Tools rental" };
  // A charges invoice (damage, late return): its status goes on that invoice, never on the rental's own stage.
  const charges = parseChargesReference(source.reference);
  if (charges) {
    if (!/^document\./.test(event)) return { applied: false, reason: "ignored event" };
    const doc = (summary as any).document || {};
    const cref = db.collection("gearBookings").doc(charges.bookingId);
    return db.runTransaction(async tx => {
      const snap = await tx.get(cref);
      const b = snap.data();
      if (!b || b.ownerId !== uid) return { applied: false, reason: "rental not found" };
      const list: any[] = Array.isArray(b.frilensaCharges) ? b.frilensaCharges : [];
      const i = list.findIndex(x => Number(x.n) === charges.n);
      if (i < 0) return { applied: false, reason: "charges invoice not found" };
      if (time(updatedAt) && time(updatedAt) < time(list[i].updatedAt)) return { applied: false, reason: "older than what is stored" };
      const next = [...list];
      next[i] = { ...list[i], status: stage === "paid" ? "paid" : stage === "part_paid" ? "part_paid" : (doc.status || list[i].status),
        amountPaid: doc.amountPaid ?? list[i].amountPaid ?? 0, total: doc.total ?? list[i].total ?? null,
        onlineUrl: doc.onlineUrl || list[i].onlineUrl || "", updatedAt: updatedAt || new Date().toISOString() };
      tx.update(cref, { frilensaCharges: next });
      return { applied: true, stage, charges: charges.n };
    });
  }
  const ref = db.collection("gearBookings").doc(source.reference);
  let gearId = "";
  const result = await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    const b = snap.data();
    if (!b || b.ownerId !== uid) return { applied: false, reason: "rental not found" };
    const prev = b.frilensa || {};
    if (time(updatedAt) && time(updatedAt) < time(prev.updatedAt)) return { applied: false, reason: "older than what is stored" };
    const next: any = { ...prev, ...summary, stage: stage || prev.stage || "", updatedAt: updatedAt || prev.updatedAt || new Date().toISOString() };
    const update: Record<string, unknown> = { frilensa: next };
    if (HOLD_STAGES.has(stage)) { next.held = true; update.status = "confirmed"; }
    else if (RELEASE_STAGES.has(stage)) { next.held = false; update.status = "cancelled"; }
    tx.update(ref, update);
    gearId = String(b.gearId || "");
    return { applied: true, stage, held: next.held ?? null };
  });
  // Booked dates in Frilensa follow the hold or release (best effort: the status above is already saved).
  if (result.applied && gearId && (HOLD_STAGES.has(stage) || RELEASE_STAGES.has(stage))) {
    await syncGearChanges(db, fetchFn, uid, origin, [gearId], []).catch(() => {});
  }
  return result;
}

/** A delivery from Frilensa: checks who it is for, the signature and repeats, then applies it. */
export async function handleWebhook(db: Firestore, fetchFn: Fetch, webhookId: string, rawBody: string, headers: Record<string, string | undefined>, origin?: string, nowMs = Date.now()) {
  const found = await db.collection(CONNECTIONS).where("webhookId", "==", String(webhookId).slice(0, 80)).limit(1).get();
  const conn = found.docs[0]?.data() as Connection | undefined;
  if (!conn?.webhookSecret) throw new FrilensaError(404, "Unknown endpoint.");
  if (!verifySignature(rawBody, headers["frilensa-signature"], unseal(conn.webhookSecret), nowMs)) throw new FrilensaError(401, "Bad signature.");
  const delivery = String(headers["frilensa-delivery"] || "").slice(0, 120);
  if (!delivery) throw new FrilensaError(400, "Missing delivery id.");
  let body: any;
  try { body = JSON.parse(rawBody); } catch { throw new FrilensaError(400, "Bad body."); }
  const event = String(headers["frilensa-event"] || body?.event || "");

  const dref = db.collection(DELIVERIES).doc(`${conn.uid}_${delivery}`.replace(/\//g, "_"));
  if ((await dref.get()).data()?.done) return { duplicate: true };
  const outcome = await applyWebhook(db, fetchFn, conn.uid, event, body, origin);
  // Marked done only after it was applied, so a failure above is retried by Frilensa instead of being skipped.
  await dref.set({ uid: conn.uid, event, done: true, at: new Date(nowMs).toISOString(), expiresAt: new Date(nowMs + 3 * 86_400_000) });
  return { duplicate: false, ...outcome };
}

// ---------- Public rental request (before the gear is held) ----------

const REFERENCE = /^[A-Za-z0-9]{8,40}$/;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export interface RentalRequestInput { ownerId: string; gearId: string; reference: string; startDate: string; endDate: string; name: string; email: string; phone?: string; message?: string }

/**
 * Tells the owner's Frilensa about a rental request before Packer Tools holds the gear, so Frilensa's own
 * date checks (closures and the gear's booked ranges) answer first. A refusal (409) or plan limit (402)
 * comes back as Frilensa words it. Owners who aren't connected, or gear that isn't in Frilensa, are skipped.
 */
export async function requestRental(db: Firestore, fetchFn: Fetch, input: RentalRequestInput, origin: string) {
  const { ownerId, gearId, reference, startDate, endDate } = input;
  if (!REFERENCE.test(reference) || !ownerId || !gearId) throw new FrilensaError(400, "That request is missing details.");
  if (!isDay(startDate) || !isDay(endDate) || endDate.slice(0, 10) < startDate.slice(0, 10)) throw new FrilensaError(400, "Choose valid start and end dates.");
  const name = String(input.name || "").trim().slice(0, 100);
  const email = String(input.email || "").trim().toLowerCase();
  if (!name || !EMAIL.test(email)) throw new FrilensaError(400, "Enter your name and a valid email.");
  const conn = await getConnection(db, ownerId);
  if (!conn || !conn.scope.includes("draft")) return { skipped: true as const };
  const gear = (await db.collection("users").doc(ownerId).collection("gearLibrary").doc(gearId).get()).data();
  if (!gear || !qualifies({ ...gear, id: gearId }, conn)) return { skipped: true as const };

  const done = (await db.collection(REQUESTS).doc(reference).get()).data();
  if (done?.ownerId === ownerId) return { skipped: false as const, requested: true, ref: done.ref || "", repeated: true };

  const me = await api(db, fetchFn, ownerId, "GET", "/me");
  const businessId = me.activeBusinessId || me.businesses?.[0]?.id;
  if (!businessId) return { skipped: true as const };
  const form = await api(db, fetchFn, ownerId, "GET", `/booking-form?businessId=${encodeURIComponent(businessId)}`);
  const service = (form.services || []).find((s: any) => s?.gear?.source === "packer_tools" && s.gear.externalId === gearId && !/\(week\)\s*$/i.test(String(s.name || "")));
  if (!service) return { skipped: true as const };

  const n = days(startDate, endDate);
  const res = await api(db, fetchFn, ownerId, "POST", "/booking-requests", {
    businessId, name, email,
    ...(input.phone ? { phone: String(input.phone).slice(0, 40) } : {}),
    ...(input.message ? { message: String(input.message).slice(0, 3000) } : {}),
    items: [{ serviceId: service.id, quantity: n }],
    eventDate: startDate.slice(0, 10), endDate: endDate.slice(0, 10),
    source: { app: "Packer Tools", reference, url: `${origin}/listings` }
  });
  await db.collection(REQUESTS).doc(reference).set({ ownerId, gearId, requestId: res.id || "", ref: res.ref || "", createdAt: new Date().toISOString() });
  return { skipped: false as const, requested: true, ref: res.ref || "" };
}
