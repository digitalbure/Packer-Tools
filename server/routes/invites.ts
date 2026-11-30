import express from "express";
import { dbAdmin } from "../firebaseAdmin";
import { authenticateUser } from "../middleware/auth";
import { rateLimit, requireAdmin, escapeHtml } from "../middleware/security";
import { brandedEmail, emailParagraph } from "../emailBrand";
import { dispatchEmailPayload, safeFrom } from "./email";
import { InviteError, prepareBetaInvite, prepareOrgInvite } from "../admin/invites";

/** Emails invitations that already exist in Firestore (beta list, organization invitations). */
const router = express.Router();

const appUrl = () => (process.env.APP_URL || "https://packer.tools").replace(/\/$/, "") + "/";

const wrap = (fn: (req: any, res: express.Response) => Promise<any>) => async (req: any, res: express.Response) => {
  try {
    await fn(req, res);
  } catch (e: any) {
    if (e instanceof InviteError) return res.status(e.status).json({ error: e.message });
    console.error("[Invites]", req.path, e.message);
    return res.status(500).json({ error: "The request failed. Try again." });
  }
};

function layout(heading: string, bodyHtml: string, cta: string, label = "Invitation") {
  return brandedEmail({
    label, heading, bodyHtml,
    cta: { text: cta, href: appUrl() },
    preheader: heading,
    note: "If you did not expect this, you can ignore this email.",
  });
}

const p = emailParagraph;

async function send(to: string, subject: string, html: string) {
  const r = await dispatchEmailPayload(to, subject, html, safeFrom("Packer Tools Team", "no-reply@packer.tools"), "Packer Tools");
  if (!(r?.success === true) || r?.simulated) {
    throw new InviteError(502, r?.error || r?.notice || "The email could not be sent. Check the email settings.");
  }
}

const MAX_BATCH = 25;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * Admin types one or more addresses (optionally a short personal note). Each is added to the beta list if
 * needed and emailed a ready-made invitation. One failure does not stop the others.
 */
router.post("/api/invites/beta", authenticateUser, requireAdmin, rateLimit("invite-beta", 60, 60 * 60 * 1000), wrap(async (req, res) => {
  const raw: string[] = Array.isArray(req.body?.emails) ? req.body.emails : [req.body?.email];
  const emails = [...new Set(raw.flatMap((e) => String(e ?? "").split(/[\s,;]+/)).map((e) => e.trim().toLowerCase()).filter(Boolean))];
  if (!emails.length) throw new InviteError(400, "Enter at least one email address.");
  if (emails.length > MAX_BATCH) throw new InviteError(400, `Invite up to ${MAX_BATCH} people at a time.`);
  const note = String(req.body?.note || "").trim().slice(0, 500);
  const inviter = String(req.user?.name || req.user?.email || "The Packer Tools team");

  const results: { email: string; sent: boolean; created?: boolean; error?: string }[] = [];
  for (const email of emails) {
    if (!EMAIL_RE.test(email)) { results.push({ email, sent: false, error: "Not a valid email address." }); continue; }
    try {
      const { created } = await prepareBetaInvite(dbAdmin, email, Date.now(), { create: req.body?.create !== false, invitedBy: req.user?.uid });
      await send(
        email,
        "You are invited to try Packer Tools",
        layout(
          "You are invited to try Packer Tools",
          p(`${escapeHtml(inviter)} invited you to Packer Tools, the inventory, packing and check-out system for crews with a lot of gear.`) +
            (note ? `<div style="margin:0 0 14px; padding:12px 14px; background:#ffffff; border-left:4px solid #14181b; font-size:15px; line-height:1.55; white-space:pre-wrap;">${escapeHtml(note)}</div>` : "") +
            p("Your invitation gives you a 3-month trial with full access. Here is how to start:") +
            `<ol style="margin:0 0 14px; padding-left:20px; font-size:15px; line-height:1.7;"><li>Open Packer Tools with the button below.</li><li>Choose <strong>Start free</strong> and sign up with <strong>${escapeHtml(email)}</strong>. Use Google, or an email and password.</li><li>If you use a password, verify your address when we email you. That applies your invitation.</li></ol>`,
          "Open Packer Tools"
        )
      ).catch(async (e) => { await dbAdmin.collection("betaInvitations").doc(email).update({ lastEmailedAt: null }); throw e; });
      results.push({ email, sent: true, created });
    } catch (e: any) {
      results.push({ email, sent: false, error: e instanceof InviteError ? e.message : "The email could not be sent." });
    }
  }
  const sent = results.filter((r) => r.sent).length;
  res.json({ sent: sent > 0 && sent === results.length, count: sent, results, email: results[0]?.email });
}));

router.post("/api/invites/org", authenticateUser, rateLimit("invite-org", 60, 60 * 60 * 1000), wrap(async (req, res) => {
  const id = String(req.body?.invitationId || "");
  const d = await prepareOrgInvite(dbAdmin, id, req.user.uid);
  await send(
    d.email,
    `${d.inviterName} invited you to ${d.orgName} on Packer Tools`,
    layout(
      `Join ${escapeHtml(d.orgName)} on Packer Tools`,
      p(`${escapeHtml(d.inviterName)} invited you to join <strong>${escapeHtml(d.orgName)}</strong> as ${escapeHtml(d.role)}.`) +
      p(`Sign in or create an account with <strong>${escapeHtml(d.email)}</strong>. If you sign up with an email and password, verify the address first. Your invitation will be waiting under Organizations.`),
      "Open Packer Tools"
    )
  ).catch(async (e) => { await dbAdmin.collection("invitations").doc(id).update({ lastEmailedAt: null }); throw e; });
  res.json({ sent: true, email: d.email });
}));

export default router;
