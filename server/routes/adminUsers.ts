import express from "express";
import { admin, dbAdmin } from "../firebaseAdmin";
import { authenticateUser } from "../middleware/auth";
import { rateLimit, requireAdmin, escapeHtml } from "../middleware/security";
import { brandedEmail, emailParagraph } from "../emailBrand";
import { dispatchEmailPayload, safeFrom } from "./email";
import { AdminUserError, applyOrphanLinks, callerIsSuperAdmin, createManagedUser, deleteManagedUser, findOrphans, prepareSetPasswordLink } from "../admin/userAccounts";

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
  return brandedEmail({
    label: "New account",
    heading: "Set your Packer Tools password",
    preheader: "An administrator created your Packer Tools account.",
    bodyHtml: emailParagraph(`Hi ${escapeHtml(name)}, an administrator created a Packer Tools account for you. Choose a password to start using it.`),
    cta: { text: "Set your password", href: link },
    note: "The link works once and expires after a short time. If it has expired, open packer.tools, choose Sign in, then Forgot password, and use this email address. If you did not expect this, ignore this email.",
  });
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
    const sent = await dispatchEmailPayload(email, "Set your Packer Tools password", passwordLinkEmail(name, link), safeFrom("Packer Tools Team", "no-reply@packer.tools"), "Packer Tools");
    const emailSent = sent?.success === true && !sent?.simulated;
    // If email is not configured, hand the link to the admin (who is allowed to create the account) to pass on.
    res.json({ uid, emailSent, emailError: emailSent ? undefined : (sent?.error || sent?.notice || "The email was not sent."), link: emailSent ? undefined : link });
  })
);

router.post(
  "/api/admin/users/resend-link",
  authenticateUser,
  requireAdmin,
  rateLimit("admin-user-resend", 60, 60 * 60 * 1000),
  wrap(async (req, res) => {
    const r = await prepareSetPasswordLink(admin.auth(), dbAdmin, String(req.body?.uid || ""), req.user.uid, appUrl());
    const sent = await dispatchEmailPayload(r.email, "Set your Packer Tools password", passwordLinkEmail(r.name, r.link), safeFrom("Packer Tools Team", "no-reply@packer.tools"), "Packer Tools");
    const emailSent = sent?.success === true && !sent?.simulated;
    // If the email can't be sent, the admin gets the link to pass on themselves.
    res.json({ email: r.email, emailSent, emailError: emailSent ? undefined : (sent?.error || sent?.notice || "The email was not sent."), link: emailSent ? undefined : r.link });
  })
);

router.post(
  "/api/admin/users/delete",
  authenticateUser,
  requireAdmin,
  rateLimit("admin-user-delete", 30, 60 * 60 * 1000),
  wrap(async (req, res) => {
    const actorUid = req.user.uid as string;
    const isSuper = await callerIsSuperAdmin(dbAdmin, actorUid, req.user);
    const result = await deleteManagedUser(admin.auth(), dbAdmin, String(req.body?.uid || ""), actorUid, isSuper);
    res.json({ deleted: true, ...result });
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
