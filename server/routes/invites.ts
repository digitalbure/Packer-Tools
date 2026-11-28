import express from "express";
import { dbAdmin } from "../firebaseAdmin";
import { authenticateUser } from "../middleware/auth";
import { rateLimit, requireAdmin, escapeHtml } from "../middleware/security";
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

function layout(heading: string, bodyHtml: string, cta: string) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="font-family: -apple-system, 'Segoe UI', Roboto, Arial, sans-serif; background:#dde0dc; padding:32px 12px; margin:0; color:#14181b;">
  <div style="max-width:520px; margin:0 auto; background:#f2f0e6; border:2px solid #14181b; padding:28px;">
    <h1 style="margin:0 0 12px; font-size:24px;">${heading}</h1>
    ${bodyHtml}
    <p style="margin:20px 0;"><a href="${escapeHtml(appUrl())}" style="background:#ff5500; color:#14181b; border:2px solid #14181b; padding:12px 22px; text-decoration:none; font-weight:700; display:inline-block;">${cta}</a></p>
    <p style="font-size:13px; color:#4a5257; line-height:1.5; margin:0;">If you did not expect this, you can ignore this email.</p>
  </div>
</body></html>`;
}

const p = (t: string) => `<p style="font-size:15px; line-height:1.55; margin:0 0 12px;">${t}</p>`;

async function send(to: string, subject: string, html: string) {
  const r = await dispatchEmailPayload(to, subject, html, safeFrom("Packer Tools", "no-reply@packer.tools"), "Packer Tools");
  if (!(r?.success === true) || r?.simulated) {
    throw new InviteError(502, r?.error || r?.notice || "The email could not be sent. Check the email settings.");
  }
}

router.post("/api/invites/beta", authenticateUser, requireAdmin, rateLimit("invite-beta", 60, 60 * 60 * 1000), wrap(async (req, res) => {
  const { email } = await prepareBetaInvite(dbAdmin, req.body?.email);
  await send(
    email,
    "You are invited to try Packer Tools",
    layout(
      "You are invited to try Packer Tools",
      p("Packer Tools is the inventory, packing and check-out system for crews with a lot of gear.") +
      p(`Create an account with <strong>${escapeHtml(email)}</strong> (use Google or an email and password). Your invitation gives you a 3-month trial with full access. If you sign up with an email and password, verify the address when we email you, so the invitation can be applied.`),
      "Open Packer Tools"
    )
  ).catch(async (e) => { await dbAdmin.collection("betaInvitations").doc(email).update({ lastEmailedAt: null }); throw e; });
  res.json({ sent: true, email });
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
