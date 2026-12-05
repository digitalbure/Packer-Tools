import express from "express";
import { dbAdmin } from "../firebaseAdmin";
import { authenticateUser } from "../middleware/auth";
import { rateLimit } from "../middleware/security";
import {
  FRILENSA_URL, FrilensaError, SIGNUP_MESSAGES, api, createChargesInvoice, createQuoteForBooking, disconnect, finishConnect, getConnection, handleWebhook, redirectUriFor,
  requestRental, setWebhookSecret, startConnect, syncGear, syncGearChanges, type Fetch
} from "../integrations/frilensa";

/**
 * Frilensa connection (invoicing and bookkeeping). See server/integrations/frilensa.ts.
 *   POST /api/integrations/frilensa/connect     start connecting (returns the Frilensa page to open)
 *   GET  /api/frilensa/callback                 Frilensa sends the user back here (checked by the one-time state)
 *   POST /api/frilensa/webhook/:id              signed deliveries from Frilensa (raw body; mounted before the JSON parser)
 *   PUT  /api/integrations/frilensa/webhook     save the signing secret; returns the endpoint to give Frilensa
 *   POST /api/integrations/frilensa/gear-changes  send or remove gear that just changed
 *   POST /api/public/frilensa/rental-request    ask the owner's Frilensa about a rental before the gear is held
 *   GET  /api/integrations/frilensa             connection status
 *   PATCH /api/integrations/frilensa            settings (which gear to send)
 *   POST /api/integrations/frilensa/sync        send gear now
 *   POST /api/integrations/frilensa/quote       draft quote in Frilensa from a gear booking
 *   POST /api/integrations/frilensa/charges     draft invoice in Frilensa for a booking's uninvoiced after-hire charges
 *   DELETE /api/integrations/frilensa           disconnect
 */
const router = express.Router();
const fetchFn: Fetch = (url, init) => fetch(url, init) as any;

/** This app's public address as the user reached it (for the redirect back from Frilensa and links to gear), as in routes/mcp.ts. */
function origin(req: express.Request) {
  const host = (req.headers["x-forwarded-host"] as string) || req.get("host") || "packer.tools";
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  return `${local ? req.protocol : "https"}://${host}`;
}
const callbackUrl = (req: express.Request) => redirectUriFor(origin(req));

const wrap = (fn: (req: any, res: express.Response) => Promise<any>) => async (req: any, res: express.Response) => {
  try {
    await fn(req, res);
  } catch (e: any) {
    // Plan limits (402) keep their fields (limit, max, used, upgrade) so the app can show Frilensa's own message.
    if (e instanceof FrilensaError) return res.status(e.status).json({ error: e.message, ...(e.details || {}) });
    console.error("[Frilensa]", req.method, req.path, e.message);
    return res.status(502).json({ error: "Frilensa couldn't be reached. Try again in a minute." });
  }
};
const limit = rateLimit("frilensa", 60, 60 * 1000);

router.post("/api/integrations/frilensa/connect", authenticateUser, limit, wrap(async (req, res) => {
  const url = await startConnect(dbAdmin, fetchFn, req.user.uid, callbackUrl(req));
  res.json({ url });
}));

// No Firebase sign-in on a browser redirect: the one-time state (saved when the user started) says who it is.
const callback: express.RequestHandler = async (req, res) => {
  const back = (path: string, params: Record<string, string>) => {
    const u = new URL(path, origin(req));
    Object.entries(params).forEach(([k, v]) => u.searchParams.set(k, v));
    res.redirect(302, u.pathname + u.search);
  };
  const { code, state, error, error_description } = req.query as Record<string, string>;
  if (error || !code || !state) {
    const reason = error === "access_denied" ? (SIGNUP_MESSAGES[error_description] ? error_description : "denied") : "failed";
    return back("/profile", { tab: "frilensa", frilensa: reason });
  }
  try {
    const done = await finishConnect(dbAdmin, fetchFn, state, code);
    const target = done.returnTo.startsWith("/") && !done.returnTo.startsWith("//") ? done.returnTo : "/profile?tab=frilensa";
    const u = new URL(target, origin(req));
    u.searchParams.set("frilensa", "connected");
    res.redirect(302, u.pathname + u.search);
  } catch (e: any) {
    console.error("[Frilensa] callback", e.message);
    back("/profile", { tab: "frilensa", frilensa: "failed" });
  }
};
const callbackLimit = rateLimit("frilensa-callback", 30, 15 * 60 * 1000, r => r.ip || "unknown");
router.get("/api/frilensa/callback", callbackLimit, callback);
router.get("/api/integrations/frilensa/callback", callbackLimit, callback); // the address used before v6.37.0

router.get("/api/integrations/frilensa", authenticateUser, limit, wrap(async (req, res) => {
  const conn = await getConnection(dbAdmin, req.user.uid);
  if (!conn) return res.json({ connected: false, frilensaUrl: FRILENSA_URL });
  // Who it's connected to (refreshes the cached name now and then).
  let account = conn.account;
  if (!account) {
    try {
      const me = await api(dbAdmin, fetchFn, req.user.uid, "GET", "/me");
      account = { name: me.businesses?.find((b: any) => b.id === me.activeBusinessId)?.name || me.businesses?.[0]?.name || me.name || "", email: me.email || "" };
      await dbAdmin.collection("frilensaConnections").doc(req.user.uid).update({ account });
    } catch (e) {
      if (e instanceof FrilensaError && e.status === 409) return res.json({ connected: false, frilensaUrl: FRILENSA_URL, message: e.message });
    }
  }
  res.json({
    connected: true, frilensaUrl: FRILENSA_URL, connectedAt: conn.connectedAt, canCreateDrafts: conn.scope.includes("draft"),
    gearScope: conn.gearScope, lastSync: conn.lastSync || null, account: account || null,
    webhook: { configured: !!conn.webhookSecret, url: conn.webhookId ? `${origin(req)}/api/frilensa/webhook/${conn.webhookId}` : null }
  });
}));

router.patch("/api/integrations/frilensa", authenticateUser, limit, wrap(async (req, res) => {
  const conn = await getConnection(dbAdmin, req.user.uid);
  if (!conn) throw new FrilensaError(409, "Connect Frilensa first.");
  const gearScope = req.body?.gearScope === "all" ? "all" : "rentable";
  await dbAdmin.collection("frilensaConnections").doc(req.user.uid).update({ gearScope });
  res.json({ ok: true, gearScope });
}));

router.post("/api/integrations/frilensa/sync", authenticateUser, rateLimit("frilensa-sync", 10, 10 * 60 * 1000), wrap(async (req, res) => {
  const lastSync = await syncGear(dbAdmin, fetchFn, req.user.uid, origin(req));
  res.json({ ok: true, lastSync });
}));

const ids = (v: unknown) => (Array.isArray(v) ? v : []).map(x => String(x)).filter(x => x && x.length <= 200).slice(0, 50);
router.post("/api/integrations/frilensa/gear-changes", authenticateUser, rateLimit("frilensa-gear", 120, 10 * 60 * 1000), wrap(async (req, res) => {
  const out = await syncGearChanges(dbAdmin, fetchFn, req.user.uid, origin(req), ids(req.body?.upserts), ids(req.body?.removes));
  res.json({ ok: true, ...out });
}));

router.put("/api/integrations/frilensa/webhook", authenticateUser, limit, wrap(async (req, res) => {
  const { webhookId } = await setWebhookSecret(dbAdmin, req.user.uid, String(req.body?.secret || ""));
  res.json({ ok: true, url: `${origin(req)}/api/frilensa/webhook/${webhookId}` });
}));

// Anyone can ask for a rental; the owner's connection and gear are looked up here, never taken from the request.
router.post("/api/public/frilensa/rental-request", rateLimit("frilensa-rental", 10, 10 * 60 * 1000, r => r.ip || "unknown"), wrap(async (req, res) => {
  const b = req.body || {};
  const out = await requestRental(dbAdmin, fetchFn, {
    ownerId: String(b.ownerId || ""), gearId: String(b.gearId || ""), reference: String(b.reference || ""),
    startDate: String(b.startDate || ""), endDate: String(b.endDate || ""), name: String(b.name || ""), email: String(b.email || ""),
    phone: b.phone ? String(b.phone) : undefined, message: b.message ? String(b.message) : undefined
  }, origin(req));
  res.json(out);
}));

router.post("/api/integrations/frilensa/quote", authenticateUser, rateLimit("frilensa-quote", 30, 10 * 60 * 1000), wrap(async (req, res) => {
  const bookingId = String(req.body?.bookingId || "");
  if (!bookingId) throw new FrilensaError(400, "Choose a booking.");
  const quote = await createQuoteForBooking(dbAdmin, fetchFn, req.user.uid, bookingId, origin(req));
  res.json({ ok: true, quote });
}));

router.post("/api/integrations/frilensa/charges", authenticateUser, rateLimit("frilensa-charges", 30, 10 * 60 * 1000), wrap(async (req, res) => {
  const bookingId = String(req.body?.bookingId || "");
  if (!bookingId) throw new FrilensaError(400, "Choose a booking.");
  const invoice = await createChargesInvoice(dbAdmin, fetchFn, req.user.uid, bookingId, origin(req));
  res.json({ ok: true, invoice });
}));

router.delete("/api/integrations/frilensa", authenticateUser, limit, wrap(async (req, res) => {
  await disconnect(dbAdmin, fetchFn, req.user.uid);
  res.json({ ok: true });
}));

/** The signed webhook. It needs the raw body, so server/index.ts mounts it before the JSON parser. */
export const frilensaWebhook: express.RequestHandler = async (req, res) => {
  try {
    const raw = Buffer.isBuffer(req.body) ? req.body.toString("utf8") : "";
    const out = await handleWebhook(dbAdmin, fetchFn, req.params.id, raw, {
      "frilensa-signature": req.header("frilensa-signature"), "frilensa-delivery": req.header("frilensa-delivery"), "frilensa-event": req.header("frilensa-event")
    }, origin(req));
    res.status(200).json(out);
  } catch (e: any) {
    if (e instanceof FrilensaError) return res.status(e.status).json({ error: e.message });
    console.error("[Frilensa] webhook", e.message);
    res.status(500).json({ error: "Could not process this delivery." }); // Frilensa retries
  }
};

export default router;
