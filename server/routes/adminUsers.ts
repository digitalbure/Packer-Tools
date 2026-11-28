import express from "express";
import { admin, dbAdmin } from "../firebaseAdmin";
import { authenticateUser } from "../middleware/auth";
import { rateLimit, requireAdmin, escapeHtml } from "../middleware/security";
import { dispatchEmailPayload, safeFrom } from "./email";
import { AdminUserError, applyOrphanLinks, callerIsSuperAdmin, createManagedUser, findOrphans } from "../admin/userAccounts";

/**
 * Admin user management. Runs server-side with the Admin SDK because creating another person's login
 * (and reading who has one) is not possible from the browser.
 */
const router = express.Router();

const wrap = (fn: (req: any, res: express.Response) => Promise<any>) => async (req: any, res: express.Response) => {
  try {
    await fn(req, res);
  } catch (e: any) {
    if (e instanceof AdminUserError) return res.status(e.status).json({ error: e.message });
    console.error("[AdminUsers]", req.path, e.message);
    return res.status(500).json({ error: "The request failed. Try again." });
  }
};

const appUrl = () => (process.env.APP_URL || "https://packer.tools").replace(/\/$/, "") + "/";

function passwordLinkEmail(name: string, link: string) {
  const n = escapeHtml(name);
  return `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="font-family: -apple-system, 'Segoe UI', Roboto, Arial, sans-serif; background:#dde0dc; padding:32px 12px; margin:0; color:#14181b;">
  <div style="max-width:520px; margin:0 auto; background:#f2f0e6; border:2px solid #14181b; padding:28px;">
    <h1 style="margin:0 0 12px; font-size:24px;">Set your Packer Tools password</h1>
    <p style="font-size:15px; line-height:1.55; margin:0 0 20px;">Hi ${n}, an administrator created a Packer Tools account for you. Choose a password to start using it.</p>
    <p style="margin:0 0 20px;"><a href="${escapeHtml(link)}" style="background:#ff5500; color:#14181b; border:2px solid #14181b; padding:12px 22px; text-decoration:none; font-weight:700; display:inline-block;">Set your password</a></p>
    <p style="font-size:13px; color:#4a5257; line-height:1.5; margin:0;">The link works once and expires after a short time. If it has expired, open packer.tools, choose Sign in, then Forgot password, and use this email address. If you did not expect this, ignore this email.</p>
  </div>
</body></html>`;
}

router.post(
  "/api/admin/users/create",
  authenticateUser,
  requireAdmin,
  rateLimit("admin-user-create", 30, 60 * 60 * 1000),
  wrap(async (req, res) => {
    const actorUid = req.user.uid as string;
    const isSuper = await callerIsSuperAdmin(dbAdmin, actorUid, req.user);
    const { uid, link } = await createManagedUser(admin.auth(), dbAdmin, req.body || {}, actorUid, isSuper, appUrl());

    const email = String(req.body.email).trim().toLowerCase();
    const name = String(req.body.displayName).trim();
    const sent = await dispatchEmailPayload(email, "Set your Packer Tools password", passwordLinkEmail(name, link), safeFrom("Packer Tools", "no-reply@packer.tools"), "Packer Tools");
    const emailSent = sent?.success === true && !sent?.simulated;
    // If email is not configured, hand the link to the admin (who is allowed to create the account) to pass on.
    res.json({ uid, emailSent, emailError: emailSent ? undefined : (sent?.error || sent?.notice || "The email was not sent."), link: emailSent ? undefined : link });
  })
);

router.post(
  "/api/admin/users/link-orphans",
  authenticateUser,
  requireAdmin,
  rateLimit("admin-link-orphans", 30, 60 * 60 * 1000),
  wrap(async (req, res) => {
    if (req.body?.apply === true) {
      const result = await applyOrphanLinks(admin.auth(), dbAdmin, req.user.uid);
      return res.json({ applied: true, ...result });
    }
    res.json({ applied: false, rows: await findOrphans(admin.auth(), dbAdmin) });
  })
);

export default router;
