/**
 * Frilensa connection (server/integrations/frilensa.ts) against the Firestore emulator, with a small
 * stand-in Frilensa server that behaves like the real one: dynamic client registration, PKCE codes,
 * single-use rotating refresh tokens, /api/v1/gear, /clients and /documents.
 */
import crypto from "crypto";
import express from "express";
import type { AddressInfo } from "net";

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
const fr = { plan402: false, bookingRequests: [] as any[], clients: new Map<string, any>(), codes: new Map<string, any>(), access: new Set<string>(), refresh: new Map<string, { used: boolean }>(),
  refreshCalls: 0, gear: new Map<string, any>(), people: [] as any[], docs: [] as any[], revoked: [] as string[] };
const tok = (p: string) => `${p}_${crypto.randomBytes(12).toString("hex")}`;
const issue = () => { const a = tok("fra"), r = tok("frr"); fr.access.add(a); fr.refresh.set(r, { used: false }); return { access_token: a, refresh_token: r, expires_in: 3600, scope: "read draft", token_type: "Bearer" }; };
app.post("/oauth/register", (req, res) => { const id = tok("frc"); fr.clients.set(id, req.body); res.status(201).json({ client_id: id }); });
app.post("/oauth/token", (req, res) => {
  const b = req.body;
  if (b.grant_type === "authorization_code") {
    const c = fr.codes.get(b.code); fr.codes.delete(b.code);
    if (!c || c.redirect_uri !== b.redirect_uri || crypto.createHash("sha256").update(b.code_verifier).digest("base64url") !== c.challenge) return res.status(400).json({ error: "invalid_grant" });
    return res.json(issue());
  }
  if (b.grant_type === "refresh_token") {
    fr.refreshCalls++;
    const r = fr.refresh.get(b.refresh_token);
    if (!r || r.used) return res.status(400).json({ error: "invalid_grant" });
    r.used = true;
    return res.json(issue());
  }
  res.status(400).json({ error: "unsupported_grant_type" });
});
app.post("/oauth/revoke", (req, res) => { fr.revoked.push(req.body.token); res.json({}); });
const authed = (req: any, res: any, next: any) => fr.access.has(String(req.headers.authorization || "").replace("Bearer ", "")) ? next() : res.status(401).json({ error: "expired" });
app.get("/api/v1/me", authed, (_q, res) => res.json({ name: "Ana", email: "ana@reef.fj", activeBusinessId: "b1", businesses: [{ id: "b1", name: "Reef Hire" }] }));
app.post("/api/v1/gear/batch", authed, (req, res) => {
  let added = 0, updated = 0; const errors: any[] = [];
  for (const it of req.body.items) { if (!it.name) { errors.push({ externalId: it.externalId, error: "name" }); continue; } fr.gear.has(it.externalId) ? updated++ : added++; fr.gear.set(it.externalId, { ...it, removed: false }); }
  res.json({ added, updated, errors, services: { created: added, updated, edited: updated ? ["cam"] : [] } });
});
app.put("/api/v1/gear/:id", authed, (req, res) => { if (!req.body.name) return res.status(400).json({ error: "name" }); fr.gear.set(req.params.id, { ...req.body, externalId: req.params.id, removed: false }); res.json({ ok: true }); });
app.get("/api/v1/gear", authed, (_q, res) => res.json({ gear: [...fr.gear.values()].filter(g => !g.removed) }));
app.delete("/api/v1/gear/:id", authed, (req, res) => { const g = fr.gear.get(req.params.id); if (!g) return res.status(404).json({ error: "no" }); g.removed = true; res.json({ ok: true }); });
app.get("/api/v1/clients", authed, (req, res) => res.json({ clients: fr.people.filter(c => String(c.email).includes(String(req.query.search || ""))) }));
app.post("/api/v1/clients", authed, (req, res) => { const c = { id: tok("cl"), ...req.body }; fr.people.push(c); res.json({ client: c }); });
app.post("/api/v1/documents", authed, (req, res) => {
  if (fr.plan402) return res.status(402).json({ error: "You have reached the 3 clients on the free plan. Move to Solo for 25.", limit: "clients", max: 3, used: 3, monthly: false, plan: "free", upgrade: { plan: "solo", name: "Solo", max: 25 } });
  const src = req.body.source;
  const again = src && fr.docs.find(d => d.source?.app === src.app && d.source?.reference === src.reference && d.type === req.body.type);
  if (again) return res.status(200).json({ created: false, document: again });
  const d = { id: tok("doc"), number: `QT-${1000 + fr.docs.length}`, status: "draft", appUrl: `${FR}/#/documents/${fr.docs.length}`, total: req.body.items.reduce((s: number, i: any) => s + i.quantity * i.rate, 0), ...req.body }; fr.docs.push(d); res.status(201).json({ created: true, document: d, note: "draft" });
});
app.get("/api/v1/booking-form", authed, (_q, res) => res.json({ businessId: "b1", services: [
  { id: "svc-cam", name: "FX6", unit: "Day", rate: 450, gear: { source: "packer_tools", externalId: "cam" } },
  { id: "svc-cam-w", name: "FX6 (week)", unit: "Week", rate: 1800, gear: { source: "packer_tools", externalId: "cam" } },
  { id: "svc-other", name: "Operator", unit: "Day", rate: 300 }] }));
app.post("/api/v1/booking-requests", authed, (req, res) => {
  const it = req.body.items?.[0];
  if (req.body.eventDate === "2031-01-01") return res.status(409).json({ error: "FX6: unavailable from 2031-01-01 to 2031-01-03 (Booked)." });
  const again = fr.bookingRequests.find(r => r.source.reference === req.body.source.reference);
  if (again) return res.status(200).json(again.out);
  const out = { id: tok("br"), ref: `QR-${fr.bookingRequests.length + 1}`, status: "new", estimate: 450 * (it?.quantity || 1), currency: "FJD" };
  fr.bookingRequests.push({ ...req.body, out }); res.status(201).json(out);
});
const server = app.listen(0);
const FR = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
process.env.FRILENSA_URL = FR;
process.env.INTEGRATIONS_KEY = "test-integrations-key";

const { dbAdmin } = await import("../server/firebaseAdmin");
const f = await import("../server/integrations/frilensa");
const fetchFn = ((url: string, init?: any) => fetch(url, init)) as any;

let pass = 0, failed = 0;
const check = (name: string, cond: boolean, extra = "") => { cond ? pass++ : failed++; console.log(`${cond ? "PASS" : "FAIL"}  ${name}${cond ? "" : "  <- " + extra}`); };
const rejects = async (p: Promise<unknown>, status: number) => { try { await p; return false; } catch (e: any) { return e instanceof f.FrilensaError && e.status === status; } };

const U = "frilensaUser", OTHER = "otherUser";
const REDIRECT = f.redirectUriFor("https://packer.tools");
check("the redirect is the registered packer.tools address", REDIRECT === "https://packer.tools/api/frilensa/callback" && f.redirectUriFor("http://localhost:3000") === "http://localhost:3000/api/frilensa/callback");

// ---- connecting ----
delete process.env.INTEGRATIONS_KEY;
check("won't connect without an encryption key (tokens are never stored in the clear)", await rejects(f.startConnect(dbAdmin, fetchFn, U, REDIRECT), 500));
process.env.INTEGRATIONS_KEY = "test-integrations-key";
check("signup_invite_only and signup_closed have clear messages", /invite-only/.test(f.SIGNUP_MESSAGES.signup_invite_only) && /isn't accepting/.test(f.SIGNUP_MESSAGES.signup_closed));
const url = new URL(await f.startConnect(dbAdmin, fetchFn, U, REDIRECT));
check("sends the user to Frilensa's sign-in page", url.origin === FR && url.pathname === "/oauth/authorize");
check("asks for read and draft access to the REST API with PKCE", url.searchParams.get("scope") === "read draft" && url.searchParams.get("code_challenge_method") === "S256" && url.searchParams.get("resource") === `${FR}/api/v1`);
check("registers one OAuth client", fr.clients.size === 1 && fr.clients.values().next().value.redirect_uris[0] === REDIRECT);
await f.startConnect(dbAdmin, fetchFn, U, REDIRECT);
check("reuses the registered client", fr.clients.size === 1);

const state = url.searchParams.get("state")!;
const code = tok("frx");
fr.codes.set(code, { redirect_uri: REDIRECT, challenge: url.searchParams.get("code_challenge") });
const done = await f.finishConnect(dbAdmin, fetchFn, state, code);
check("finishing connects the user who started", done.uid === U && done.returnTo === "/profile?tab=frilensa");
const stored = (await dbAdmin.collection("frilensaConnections").doc(U).get()).data()!;
check("tokens are stored encrypted", String(stored.accessToken).startsWith("enc:") && !String(stored.accessToken).includes("fra_"));
check("new connections send gear available for hire", stored.gearScope === "rentable");
check("a state can't be used twice", await rejects(f.finishConnect(dbAdmin, fetchFn, state, code), 400));
check("an unknown state is refused", await rejects(f.finishConnect(dbAdmin, fetchFn, "nope", code), 400));

// ---- refreshing: single-use refresh tokens, so concurrent requests refresh once ----
await dbAdmin.collection("frilensaConnections").doc(U).update({ expiresAt: Date.now() - 1000 });
const [t1, t2, t3] = await Promise.all([1, 2, 3].map(() => f.accessToken(dbAdmin, fetchFn, U, ms => new Promise(r => setTimeout(r, Math.min(ms, 100))))));
check("concurrent requests refresh only once", fr.refreshCalls === 1, `refreshed ${fr.refreshCalls} times`);
check("and all get the new token", t1 === t2 && t2 === t3 && fr.access.has(t1));
check("not connected: asks to connect", await rejects(f.accessToken(dbAdmin, fetchFn, OTHER), 409));

// ---- gear ----
const gear = dbAdmin.collection("users").doc(U).collection("gearLibrary");
await gear.doc("cam").set({ name: "FX6", brand: "Sony", modelNumber: "ILME-FX6", primaryCategory: "Cameras", serialNumber: "S1", ownerId: U, isAvailableForRent: true,
  rentalPrice: 450, rentalPeriod: "day", price: 9000, currency: "FJD", condition: "poor", status: "in_use", quantity: 1,
  addOns: [{ name: "Battery", price: 0 }, { name: "Battery", price: 0 }, { name: "24-70 lens", price: 0 }], childItemIds: ["case"], updatedAt: "2026-11-10T00:00:00.000Z", photoUrls: [] });
await gear.doc("case").set({ name: "Peli case", ownerId: U, photoUrls: [] });
await gear.doc("light").set({ name: "Aputure 600d", ownerId: U, marketplaceType: "rental", rentalPrice: 900, rentalPeriod: "week", photoUrls: [] });
const future = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
const later = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
await dbAdmin.collection("gearBookings").doc("bk1").set({ gearId: "cam", gearName: "FX6", brand: "Sony", ownerId: U, clientName: "Big Pictures", clientEmail: "Prod@BigPictures.fj", clientPhone: "999",
  startDate: future, endDate: later, totalPrice: 1462.5, taxAmount: 162.5, depositAmount: 500, paymentStatus: "Pending Deposit", pickupDropoff: { transitCost: 0 } });
await dbAdmin.collection("gearBookings").doc("bk2").set({ gearId: "cam", ownerId: U, clientName: "Old", startDate: "2020-01-01", endDate: "2020-01-02", paymentStatus: "Deposit Paid" });
await dbAdmin.collection("gearBookings").doc("bk3").set({ gearId: "cam", ownerId: U, clientName: "Gone", startDate: future, endDate: future, paymentStatus: "Cancelled" });
await dbAdmin.collection("gearBookings").doc("bkOther").set({ gearId: "x", ownerId: OTHER, clientName: "X", startDate: future, endDate: future });

let r = await f.syncGear(dbAdmin, fetchFn, U, "https://packer.tools");
check("sends only gear available for hire by default", r.sent === 2 && fr.gear.has("cam") && fr.gear.has("light") && !fr.gear.has("case"), JSON.stringify(r));
const cam = fr.gear.get("cam");
check("maps rates, model, category and value", cam.dayRate === 450 && cam.weekRate === undefined && cam.model === "ILME-FX6" && cam.category === "Cameras" && cam.replacementValue === 9000);
check("maps condition and status", cam.condition === "worn" && cam.status === "checked_out");
check("kit: in-the-box items counted, and items inside the kit", JSON.stringify(cam.kit) === JSON.stringify([{ name: "Battery", quantity: 2 }, { name: "24-70 lens", quantity: 1 }, { name: "Peli case", quantity: 1 }]), JSON.stringify(cam.kit));
check("booked dates: upcoming and not cancelled", cam.unavailable.length === 1 && cam.unavailable[0].from === future && cam.unavailable[0].to === later);
check("links back to the item", cam.externalUrl === "https://packer.tools/gear/cam");
check("weekly rates go as week rates", fr.gear.get("light").weekRate === 900 && fr.gear.get("light").dayRate === undefined);

await dbAdmin.collection("frilensaConnections").doc(U).update({ gearScope: "all" });
r = await f.syncGear(dbAdmin, fetchFn, U, "https://packer.tools");
check("all gear when chosen", r.sent === 3 && fr.gear.has("case"));
await gear.doc("light").delete();
r = await f.syncGear(dbAdmin, fetchFn, U, "https://packer.tools");
check("gear deleted here is marked removed in Frilensa", r.removed === 1 && fr.gear.get("light").removed === true);
const conn = (await dbAdmin.collection("frilensaConnections").doc(U).get()).data()!;
check("the last send is recorded", conn.lastSync?.sent === 2 && conn.lastSync?.removed === 1);
check("not connected: can't send", await rejects(f.syncGear(dbAdmin, fetchFn, OTHER, "https://packer.tools"), 409));

check("the send reports how many services were created, updated and left alone", r.services !== undefined, JSON.stringify(r));

// ---- gear changes, one by one ----
await gear.doc("light").set({ name: "Aputure 600d", ownerId: U, marketplaceType: "rental", rentalPrice: 900, rentalPeriod: "week", photoUrls: [] });
let c = await f.syncGearChanges(dbAdmin, fetchFn, U, "https://packer.tools", ["light"], []);
check("a changed item is sent on its own (PUT)", c.sent === 1 && fr.gear.get("light").removed === false && fr.gear.get("light").weekRate === 900, JSON.stringify(c));
await gear.doc("light").delete();
c = await f.syncGearChanges(dbAdmin, fetchFn, U, "https://packer.tools", ["light"], []);
check("an item that no longer exists is marked removed", c.removed === 1 && fr.gear.get("light").removed === true, JSON.stringify(c));
await dbAdmin.collection("frilensaConnections").doc(U).update({ gearScope: "rentable" });
c = await f.syncGearChanges(dbAdmin, fetchFn, U, "https://packer.tools", ["case"], []);
check("an item that isn't for hire is removed, not sent", c.sent === 0 && c.removed === 1 && fr.gear.get("case").removed === true, JSON.stringify(c));
check("changes for someone who isn't connected do nothing", (await f.syncGearChanges(dbAdmin, fetchFn, OTHER, "https://packer.tools", ["x"], [])).skipped === true);

// ---- quotes from bookings ----
const q = f.quoteForBooking({ id: "x", gearName: "FX6", startDate: "2026-12-01", endDate: "2026-12-03", totalPrice: 1462.5, taxAmount: 162.5, depositAmount: 500, pickupDropoff: { transitCost: 100, distanceKm: 12 } }, "c1");
check("quote: hire per day without Packer's tax, transport as its own line", q.items[0].quantity === 3 && q.items[0].rate === 400 && q.items[1].rate === 100 && q.items.length === 2, JSON.stringify(q.items));
check("quote: deposit in the notes", /deposit: 500\.00/.test(q.notes));
check("quote: carries the rental as source (app + reference + link)", q.source.app === "Packer Tools" && q.source.reference === "x");
const ql = f.quoteForBooking({ id: "x", gearId: "cam", gearName: "FX6", startDate: "2026-12-01", endDate: "2026-12-03", totalPrice: 1462.5, taxAmount: 162.5 }, "c1", { linked: true, origin: "https://packer.tools" });
check("quote: a line for synced gear is linked by source and id, at this booking's own rate", ql.items[0].gear?.source === "packer_tools" && ql.items[0].gear?.externalId === "cam" && ql.items[0].rate === 433.33 && ql.source.url === "https://packer.tools/listings", JSON.stringify(ql.items[0]));
check("quote: gear that isn't synced stays a plain line", !("gear" in q.items[0]));

const quote = await f.createQuoteForBooking(dbAdmin, fetchFn, U, "bk1");
check("creates a draft quote", quote.number === "QT-1000" && fr.docs[0].type === "quote");
check("the quote's line is linked to the synced gear and the source is the booking", fr.docs[0].items[0].gear?.externalId === "cam" && fr.docs[0].source.reference === "bk1");
check("keeps the Review and send link", quote.appUrl === fr.docs[0].appUrl && !!quote.appUrl);
check("adds the client once, by email", fr.people.length === 1 && fr.people[0].email === "prod@bigpictures.fj" && fr.docs[0].clientId === fr.people[0].id);
check("remembers the quote on the booking", (await dbAdmin.collection("gearBookings").doc("bk1").get()).data()?.frilensaQuote?.number === "QT-1000");
const again = await f.createQuoteForBooking(dbAdmin, fetchFn, U, "bk1", "https://packer.tools");
check("repeating is safe: the same draft comes back, nothing new is created", again.number === "QT-1000" && again.id === quote.id && fr.docs.length === 1, `docs ${fr.docs.length}`);
await f.createQuoteForBooking(dbAdmin, fetchFn, U, "bk3");
check("a booking without an email adds the client by name", fr.people.length === 2 && fr.people[1].name === "Gone" && !fr.people[1].email);
await dbAdmin.collection("gearBookings").doc("bk4").set({ gearId: "cam", gearName: "FX6", ownerId: U, clientName: "Big Pictures", clientEmail: "prod@bigpictures.fj", startDate: future, endDate: future, totalPrice: 450 });
await f.createQuoteForBooking(dbAdmin, fetchFn, U, "bk4");
check("an existing client is found by email and reused", fr.people.length === 2 && fr.docs[2].clientId === fr.people[0].id);
check("someone else's booking is refused", await rejects(f.createQuoteForBooking(dbAdmin, fetchFn, U, "bkOther"), 404));
fr.plan402 = true;
try { await f.createQuoteForBooking(dbAdmin, fetchFn, U, "bk2"); check("a plan limit is refused", false); }
catch (e: any) {
  check("a plan limit (402) keeps Frilensa's message and fields as-is", e.status === 402 && /3 clients on the free plan/.test(e.message) && e.details?.limit === "clients" && e.details?.max === 3 && e.details?.used === 3 && e.details?.upgrade?.name === "Solo", JSON.stringify(e.details));
}
fr.plan402 = false;

// ---- webhooks: status back from Frilensa ----
const SECRET = "whsec_" + "a".repeat(32);
check("a signing secret must look like one", await rejects(f.setWebhookSecret(dbAdmin, U, "nope"), 400));
await f.setWebhookSecret(dbAdmin, U, SECRET);
const wconn = (await dbAdmin.collection("frilensaConnections").doc(U).get()).data()!;
const wid = wconn.webhookId as string;
check("each connection has its own webhook address", !!wid && wid.length >= 20);
check("the signing secret is stored encrypted", String(wconn.webhookSecret).startsWith("enc:") && !String(wconn.webhookSecret).includes("whsec_"));
const sign = (raw: string, t = Math.floor(Date.now() / 1000), secret = SECRET) => `t=${t},v1=${crypto.createHmac("sha256", secret).update(`${t}.${raw}`).digest("hex")}`;
const now = Date.now();
check("a correct signature is accepted", f.verifySignature("{}", sign("{}"), SECRET, now));
check("a wrong secret is refused", !f.verifySignature("{}", sign("{}", undefined, "whsec_" + "b".repeat(32)), SECRET, now));
check("a changed body is refused", !f.verifySignature('{"x":1}', sign("{}"), SECRET, now));
check("a timestamp more than 5 minutes old is refused", !f.verifySignature("{}", sign("{}", Math.floor(now / 1000) - 301), SECRET, now));
check("a timestamp 4 minutes old is still accepted", f.verifySignature("{}", sign("{}", Math.floor(now / 1000) - 240), SECRET, now));
check("a malformed header is refused", !f.verifySignature("{}", "garbage", SECRET, now) && !f.verifySignature("{}", undefined, SECRET, now));

const T0 = "2026-12-01T10:00:00.000Z", T1 = "2026-12-01T11:00:00.000Z", T2 = "2026-12-01T12:00:00.000Z";
const deliver = (event: string, body: any, id: string, opts: { id?: string; sig?: string } = {}) => {
  const raw = JSON.stringify(body);
  return f.handleWebhook(dbAdmin, fetchFn, opts.id ?? wid, raw, { "frilensa-signature": opts.sig ?? sign(raw), "frilensa-delivery": id, "frilensa-event": event }, "https://packer.tools");
};
const docEvent = (status: string, reference: string, updatedAt: string, app = "Packer Tools") => ({ event: "x", document: { id: quote.id, number: quote.number, type: "quote", status, total: 1462.5, updatedAt, source: { app, reference } } });
const rental = async (id: string) => (await dbAdmin.collection("gearBookings").doc(id).get()).data()!;

check("an unknown webhook address is refused", await rejects(deliver("document.accepted", docEvent("accepted", "bk1", T0), "d0", { id: "nope" }), 404));
check("a bad signature is refused and changes nothing", await rejects(deliver("document.accepted", docEvent("accepted", "bk1", T0), "d1", { sig: "t=1,v1=" + "0".repeat(64) }), 401) && !(await rental("bk1")).frilensa);
check("a delivery without an id is refused", await rejects(f.handleWebhook(dbAdmin, fetchFn, wid, "{}", { "frilensa-signature": sign("{}"), "frilensa-event": "x" }), 400));

let w: any = await deliver("document.accepted", docEvent("accepted", "bk1", T0), "d2");
let bk = await rental("bk1");
check("quote accepted: the rental shows it and the gear is held", w.applied && bk.frilensa.stage === "quote_accepted" && bk.frilensa.held === true && bk.status === "confirmed" && f.bookingHolds(bk), JSON.stringify(w));
w = await deliver("document.accepted", docEvent("accepted", "bk1", T0), "d2");
check("the same delivery again is ignored", w.duplicate === true);
await deliver("document.part_paid", docEvent("partial", "bk1", T1), "d3");
check("a deposit shows as part paid and stays held", (await rental("bk1")).frilensa.stage === "part_paid" && (await rental("bk1")).frilensa.held === true);
w = await deliver("document.accepted", docEvent("accepted", "bk1", T0), "d4");
check("an older event arriving late can't move the rental back", w.applied === false && (await rental("bk1")).frilensa.stage === "part_paid", JSON.stringify(w));
await deliver("document.paid", docEvent("paid", "bk1", T2), "d5");
check("paid", (await rental("bk1")).frilensa.stage === "paid");
const br = (stage: string, updatedAt: string, reference = "bk1", app = "Packer Tools") => ({ previousStage: "paid", bookingRequest: { id: "br1", ref: "QR-1", stage, updatedAt, source: { app, reference }, quote: { onlineUrl: "https://frilensa.com/?doc=q" }, invoices: [{ number: "INV-1", kind: "deposit", status: "sent", total: 500, amountPaid: 0, balance: 500, onlineUrl: "https://frilensa.com/?doc=i" }] } });
await deliver("booking_request.stage_changed", br("cancelled", "2026-12-02T09:00:00.000Z"), "d6");
bk = await rental("bk1");
check("cancelled in Frilensa: the rental is released and no longer holds the dates", bk.frilensa.stage === "cancelled" && bk.frilensa.held === false && bk.status === "cancelled" && !f.bookingHolds(bk), JSON.stringify(bk.frilensa));
check("the request's quote and invoice links are kept", bk.frilensa.invoices?.[0]?.onlineUrl === "https://frilensa.com/?doc=i" && bk.frilensa.quoteUrl === "https://frilensa.com/?doc=q");
check("the gear's booked dates in Frilensa follow the release", !fr.gear.get("cam").unavailable.some((u: any) => u.to === later), JSON.stringify(fr.gear.get("cam").unavailable));
await deliver("booking_request.stage_changed", br("quote_accepted", "2026-12-03T09:00:00.000Z"), "d7");
check("accepted again later: held again (the state in the payload decides, not counts)", (await rental("bk1")).frilensa.held === true && f.bookingHolds(await rental("bk1")));
await deliver("booking_request.stage_changed", br("dismissed", "2026-12-04T09:00:00.000Z"), "d8");
check("dismissed releases", (await rental("bk1")).frilensa.held === false);
await deliver("booking_request.stage_changed", br("quoted", "2026-12-05T09:00:00.000Z"), "d9");
check("quoted changes the stage but doesn't hold", (await rental("bk1")).frilensa.stage === "quoted" && (await rental("bk1")).frilensa.held === false);
w = await deliver("booking_request.stage_changed", br("paid", "2026-12-06T09:00:00.000Z", "bkOther"), "d10");
check("someone else's rental is never touched", w.applied === false && !(await rental("bkOther")).frilensa);
w = await deliver("booking_request.stage_changed", br("paid", "2026-12-06T09:00:00.000Z", "bk1", "Soqo Stream"), "d11");
check("a booking from another app is ignored", w.applied === false && (await rental("bk1")).frilensa.stage === "quoted");
w = await deliver("booking_request.created", br("new", "2026-12-07T09:00:00.000Z"), "d12");
check("an event we don't act on is acknowledged", w.applied !== undefined);

// ---- public rental request: Frilensa checks the dates before the gear is held ----
const rr = (o: any = {}) => ({ ownerId: U, gearId: "cam", reference: "Req1Abcd1234", startDate: future, endDate: later, name: "Mere", email: "mere@example.com", phone: "999", ...o });
check("an owner who isn't connected is skipped", (await f.requestRental(dbAdmin, fetchFn, rr({ ownerId: OTHER }), "https://packer.tools")).skipped === true);
check("gear that isn't in Frilensa is skipped", (await f.requestRental(dbAdmin, fetchFn, rr({ gearId: "ghost" }), "https://packer.tools")).skipped === true);
check("a bad reference is refused", await rejects(f.requestRental(dbAdmin, fetchFn, rr({ reference: "x" }), "https://packer.tools"), 400));
check("bad dates are refused", await rejects(f.requestRental(dbAdmin, fetchFn, rr({ startDate: later, endDate: future }), "https://packer.tools"), 400));
check("a name and email are required", await rejects(f.requestRental(dbAdmin, fetchFn, rr({ email: "nope" }), "https://packer.tools"), 400));
const req1: any = await f.requestRental(dbAdmin, fetchFn, rr(), "https://packer.tools");
const sent1 = fr.bookingRequests[0];
check("sends a booking request for the gear's day service", req1.requested === true && req1.ref === "QR-1" && sent1.items[0].serviceId === "svc-cam" && sent1.items[0].quantity === 3, JSON.stringify(req1));
check("with the dates, the rental as source and the business id", sent1.eventDate === future && sent1.endDate === later && sent1.source.app === "Packer Tools" && sent1.source.reference === "Req1Abcd1234" && sent1.businessId === "b1");
const req2: any = await f.requestRental(dbAdmin, fetchFn, rr(), "https://packer.tools");
check("sending the same reference again is safe", req2.repeated === true && fr.bookingRequests.length === 1);
try { await f.requestRental(dbAdmin, fetchFn, rr({ reference: "Req2Abcd1234", startDate: "2031-01-01", endDate: "2031-01-03" }), "https://packer.tools"); check("a refused date is refused", false); }
catch (e: any) { check("a refusal (409) keeps Frilensa's own message", e.status === 409 && e.message === "FX6: unavailable from 2031-01-01 to 2031-01-03 (Booked).", e.message); }
check("a refused request isn't remembered", !(await dbAdmin.collection("frilensaRequests").doc("Req2Abcd1234").get()).exists);

// ---- after-hire charges → draft invoice ----
const { newCharge } = await import("../src/lib/rentalPayment");
const mk = (kind: any, description: string, amount: number) => newCharge({ kind, gearId: "cam", gearName: "FX6", description, amount }) as any;
const c1 = mk("damage", "Cracked LCD", 250), c2 = mk("late", "Two days late", 50);
const stageBefore = (await rental("bk1")).frilensa?.stage;
await dbAdmin.collection("gearBookings").doc("bk1").update({ charges: [c1, c2] });
const ci = f.chargesInvoiceForBooking({ id: "bk1", gearName: "FX6", startDate: "2026-12-01", endDate: "2026-12-03" }, "c1", 1, [c1, c2], "https://packer.tools");
check("charges invoice: an invoice with one line per charge", ci.type === "invoice" && ci.items.length === 2 && ci.items[0].name === "Damage: FX6" && ci.items[0].rate === 250 && ci.items[1].name === "Late return: FX6" && ci.items[0].description === "Cracked LCD", JSON.stringify(ci.items));
check("charges invoice: its own reference per batch, never the rental's", ci.source.reference === "bk1:charges:1" && ci.source.app === "Packer Tools" && /2026-12-01 to 2026-12-03/.test(ci.notes));
const docsBefore = fr.docs.length;
const inv1 = await f.createChargesInvoice(dbAdmin, fetchFn, U, "bk1", "https://packer.tools");
const sent = fr.docs[fr.docs.length - 1];
check("creates one draft invoice for the charges", fr.docs.length === docsBefore + 1 && sent.type === "invoice" && sent.items.length === 2 && sent.total === 300 && sent.source.reference === "bk1:charges:1", JSON.stringify(sent.items));
check("the invoice goes to the rental's client", sent.clientId === fr.people[0].id);
let rb = await rental("bk1");
check("each charge is marked with its invoice; the invoice is kept on the rental", rb.charges.every((c: any) => c.invoice?.n === 1 && c.invoice?.number === inv1.number) && rb.frilensaCharges.length === 1 && rb.frilensaCharges[0].appUrl === inv1.appUrl && rb.frilensaChargesPending === null, JSON.stringify(rb.frilensaCharges));
check("nothing new to invoice is refused", await rejects(f.createChargesInvoice(dbAdmin, fetchFn, U, "bk1"), 400));
const c3 = mk("missing", "Charger not returned", 40);
await dbAdmin.collection("gearBookings").doc("bk1").update({ charges: [...rb.charges, c3] });
const inv2 = await f.createChargesInvoice(dbAdmin, fetchFn, U, "bk1");
check("a later charge goes on a second invoice, alone", inv2.n === 2 && fr.docs[fr.docs.length - 1].items.length === 1 && fr.docs[fr.docs.length - 1].source.reference === "bk1:charges:2" && inv2.id !== inv1.id);
const c4 = mk("cleaning", "Sand in the case", 30), c5 = mk("other", "Lost lens cap", 15);
rb = await rental("bk1");
await dbAdmin.collection("gearBookings").doc("bk1").update({ charges: [...rb.charges, c4] });
fr.plan402 = true;
check("a plan limit while invoicing is refused", await rejects(f.createChargesInvoice(dbAdmin, fetchFn, U, "bk1"), 402));
fr.plan402 = false;
rb = await rental("bk1");
check("after a failure the batch is kept and the lease freed", rb.frilensaChargesPending?.n === 3 && rb.frilensaChargesPending.chargeIds.join() === c4.id && Date.parse(rb.frilensaChargesPending.at) === 0 && !rb.charges.find((c: any) => c.id === c4.id).invoice);
await dbAdmin.collection("gearBookings").doc("bk1").update({ charges: [...rb.charges, c5] });
const inv3 = await f.createChargesInvoice(dbAdmin, fetchFn, U, "bk1");
rb = await rental("bk1");
check("the retry sends the same batch under the same reference; a charge added meanwhile waits", inv3.n === 3 && fr.docs[fr.docs.length - 1].items.length === 1 && fr.docs[fr.docs.length - 1].items[0].rate === 30 && !rb.charges.find((c: any) => c.id === c5.id).invoice, JSON.stringify(fr.docs[fr.docs.length - 1].items));
await dbAdmin.collection("gearBookings").doc("bk1").update({ frilensaChargesPending: { n: 4, chargeIds: [c5.id], at: new Date().toISOString() } });
check("a second press while one is running is refused", await rejects(f.createChargesInvoice(dbAdmin, fetchFn, U, "bk1"), 409));
await dbAdmin.collection("gearBookings").doc("bk1").update({ frilensaChargesPending: null });
check("someone else's rental is refused", await rejects(f.createChargesInvoice(dbAdmin, fetchFn, U, "bkOther"), 404));
check("without a connection it asks to connect", await rejects(f.createChargesInvoice(dbAdmin, fetchFn, OTHER, "bk1"), 409));

const chargesEvent = (status: string, n: number, updatedAt: string) => ({ document: { id: "inv", number: "INV-9", type: "invoice", status, total: 300, amountPaid: status === "paid" ? 300 : 100, updatedAt, source: { app: "Packer Tools", reference: `bk1:charges:${n}` } } });
w = await deliver("document.part_paid", chargesEvent("partial", 1, T1), "dc1");
rb = await rental("bk1");
check("a payment on a charges invoice shows on that invoice", w.applied && rb.frilensaCharges[0].status === "part_paid" && rb.frilensaCharges[0].amountPaid === 100, JSON.stringify(w));
check("and never moves the rental's own stage", rb.frilensa?.stage === stageBefore, `${rb.frilensa?.stage} vs ${stageBefore}`);
await deliver("document.paid", chargesEvent("paid", 1, T2), "dc2");
w = await deliver("document.part_paid", chargesEvent("partial", 1, T0), "dc3");
check("charges invoice paid; an older event can't undo it", (await rental("bk1")).frilensaCharges[0].status === "paid" && w.applied === false);
w = await deliver("document.paid", chargesEvent("paid", 9, T2), "dc4");
check("an unknown charges invoice is ignored", w.applied === false);

// ---- connection removed in Frilensa ----
fr.access.clear();
check("a removed connection asks to reconnect", await rejects(f.api(dbAdmin, fetchFn, U, "GET", "/me"), 409));

// ---- disconnecting ----
await f.disconnect(dbAdmin, fetchFn, U);
check("disconnect revokes in Frilensa and forgets the tokens", fr.revoked.length === 1 && fr.revoked[0].startsWith("frr_") && !(await dbAdmin.collection("frilensaConnections").doc(U).get()).exists);

server.close();
console.log(`\n${pass} passed, ${failed} failed`);
if (failed) process.exit(1);
process.exit(0);
