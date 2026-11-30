import express from "express";
import axios from "axios";
import { Resend } from "resend";
import nodemailer from "nodemailer";
import { dbAdmin } from "../firebaseAdmin";
import { authenticateUser } from "../middleware/auth";
import { brandedEmail, emailLogoUrl, emailParagraph, emailTable, emailFacts, emailCallout, appVersion, EMAIL_SITE } from "../emailBrand";
import { rateLimit, requireAdmin, escapeDeep, safeHref, sanitizeRichHtml, isValidEmail } from "../middleware/security";

const router = express.Router();

export type EmailLocale = 'en' | 'es' | 'fr' | 'de' | 'ja' | 'fj';

const EMAIL_TRANSLATIONS: Record<EmailLocale, any> = {
  en: {
    verification: {
      subject: "Your Verification Security Code: {code}",
      greeting: "Hello, {name}",
      body: "Use the following secure, temporary verification token to verify your workspace identity:",
      expireNotice: "This security code expires in 15 minutes. If you did not request this, please disregard this email."
    },
    welcome: {
      subject: "Welcome to {companyName}!",
      greeting: "Welcome aboard, {name}! 👋",
      body: "Your account has been successfully initialized on our cloud logistics infrastructure. You now have full access to visual asset tracking, equipment management, and team collaboration.",
      cta: "Launch Workspace Portal"
    },
    checkout: {
      subject: "Gear Transfer Confirmation - {orderNumber}",
      title: "Equipment Handover Receipt",
      greeting: "Hello, {name}",
      body: "You have successfully processed an equipment logistical handover. Below are the items assigned to your profile record:",
      returnNotice: "Please return all listed gear on or before the designated return date."
    },
    overdue: {
      subject: "🚨 [URGENT] Overdue Gear Return Notice",
      title: "Overdue Equipment Notice",
      greeting: "Dear {name},",
      body: "The following equipment items assigned to you are currently overdue for return. Please return them to the inventory dock immediately or contact your administrator.",
      returnNotice: "Outstanding equipment flags audit compliance protocols. Immediate action required.",
      cta: "View Assigned Equipment"
    },
    lowStock: {
      subject: "⚠️ [ALERT] Low Stock Inventory Warning",
      title: "Low Inventory Stock Alert",
      body: "The following inventory items have dropped below their designated minimum threshold quantity:",
      cta: "Restock Inventory Items"
    },
    newsletter: {
      defaultSubject: "Monthly Gear & Operations Newsletter",
      unsubscribeText: "You received this newsletter because you are subscribed to updates. Click here to unsubscribe."
    },
    adminAlert: {
      subject: "Admin Alert: {title}",
      warning: "Automated administrative system notification. Action may be required at the admin console."
    }
  },
  es: {
    verification: {
      subject: "Su código de verificación de seguridad: {code}",
      greeting: "Hola, {name}",
      body: "Utilice el siguiente código de verificación temporal y seguro para validar su identidad:",
      expireNotice: "Este código expira en 15 minutos. Si no solicitó este código, ignore este correo."
    },
    welcome: {
      subject: "¡Bienvenido a {companyName}!",
      greeting: "¡Bienvenido a bordo, {name}! 👋",
      body: "Su cuenta ha sido inicializada con éxito en nuestra infraestructura logística en la nube.",
      cta: "Iniciar Portal de Trabajo"
    },
    checkout: {
      subject: "Confirmación de Entrega de Equipo - {orderNumber}",
      title: "Recibo de Entrega de Equipo",
      greeting: "Hola, {name}",
      body: "Ha procesado con éxito la entrega logística de equipos. A continuación se muestran los elementos asignados a su perfil:",
      returnNotice: "Por favor devuelva todos los equipos en o antes de la fecha de devolución designada."
    },
    overdue: {
      subject: "🚨 [URGENTE] Aviso de Equipo Vencido",
      title: "Aviso de Devolución Vencida",
      greeting: "Estimado/a {name},",
      body: "Los siguientes equipos asignados a su cuenta están actualmente vencidos. Por favor devuélvalos al muelle de inventario de inmediato.",
      returnNotice: "Los equipos no devueltos activan protocolos de auditoría de seguridad.",
      cta: "Ver Equipos Asignados"
    },
    lowStock: {
      subject: "⚠️ [ALERTA] Advertencia de Stock Bajo",
      title: "Alerta de Inventario Bajo",
      body: "Los siguientes artículos de inventario han caído por debajo del umbral mínimo designado:",
      cta: "Reabastecer Inventario"
    },
    newsletter: {
      defaultSubject: "Boletín Mensual de Equipos y Logística",
      unsubscribeText: "Recibió este boletín porque está suscrito a las actualizaciones. Haga clic aquí para cancelar la suscripción."
    },
    adminAlert: {
      subject: "Alerta de Administración: {title}",
      warning: "Notificación automatizada del sistema administrativo."
    }
  },
  fr: {
    verification: {
      subject: "Votre code de vérification de sécurité: {code}",
      greeting: "Bonjour, {name}",
      body: "Utilisez le jeton de vérification temporaire suivant pour valider votre identité d'espace de travail:",
      expireNotice: "Ce code expire dans 15 minutes. Si vous n'avez pas demandé ce code, ignorez cet e-mail."
    },
    welcome: {
      subject: "Bienvenue sur {companyName}!",
      greeting: "Bienvenue à bord, {name}! 👋",
      body: "Votre compte a été initialisé avec succès sur notre infrastructure logistique cloud.",
      cta: "Lancer le Portail"
    },
    checkout: {
      subject: "Confirmation de Remise d'Équipement - {orderNumber}",
      title: "Reçu de Remise d'Équipement",
      greeting: "Bonjour, {name}",
      body: "Vous avez effectué avec succès une remise logistique d'équipement. Voici la liste des matériels assignés à votre profil:",
      returnNotice: "Veuillez retourner tous les équipements listés au plus tard à la date de retour prévue."
    },
    overdue: {
      subject: "🚨 [URGENT] Avis d'Équipement en Retard",
      title: "Avis de Retard de Restitution",
      greeting: "Cher(e) {name},",
      body: "Les équipements suivants qui vous ont été attribués sont en retard de restitution. Veuillez les ramener immédiatement au dépôt.",
      returnNotice: "Les équipements non restitués déclenchent des audits de conformité.",
      cta: "Voir les Équipements Attribués"
    },
    lowStock: {
      subject: "⚠️ [ALERTE] Avertissement de Stock Bas",
      title: "Alerte de Stock Insuffisant",
      body: "Les articles d'inventaire suivants sont tombés en dessous du seuil minimal désigné:",
      cta: "Réapprovisionner le Stock"
    },
    newsletter: {
      defaultSubject: "Bulletin Mensuel Matériel & Logistique",
      unsubscribeText: "Vous recevez ce bulletin car vous êtes abonné aux mises à jour. Cliquez ici pour vous désabonner."
    },
    adminAlert: {
      subject: "Alerte Administrateur: {title}",
      warning: "Notification système automatisée. Une action peut être requise sur la console d'administration."
    }
  },
  de: {
    verification: {
      subject: "Ihr Sicherheits-Verifizierungscode: {code}",
      greeting: "Hallo, {name}",
      body: "Verwenden Sie den folgenden temporären Sicherheitscode, um Ihre Identität zu verifizieren:",
      expireNotice: "Dieser Sicherheitscode läuft in 15 Minuten ab."
    },
    welcome: {
      subject: "Willkommen bei {companyName}!",
      greeting: "Willkommen an Board, {name}! 👋",
      body: "Ihr Konto wurde erfolgreich in unserer Cloud-Logistikinfrastruktur eingerichtet.",
      cta: "Workspace Portal Öffnen"
    },
    checkout: {
      subject: "Ausrüstungs-Übergabebestätigung - {orderNumber}",
      title: "Ausrüstungs-Übergabeschein",
      greeting: "Hallo, {name}",
      body: "Sie haben eine Ausrüstungsübergabe erfolgreich durchgeführt. Folgende Artikel wurden Ihrem Profil zugewiesen:",
      returnNotice: "Bitte geben Sie alle aufgeführten Geräte spätestens am vorgesehenen Rückgabedatum zurück."
    },
    overdue: {
      subject: "🚨 [DRINGEND] Überfällige Rückgabe-Benachrichtigung",
      title: "Mahnung: Überfällige Ausrüstung",
      greeting: "Sehr geehrte(r) {name},",
      body: "Die folgenden Ihnen zugewiesenen Ausrüstungsgegenstände sind überfällig. Bitte bringen Sie diese umgehend zurück.",
      returnNotice: "Nicht zurückgegebene Geräte lösen eine Sicherheitsüberprüfung aus.",
      cta: "Zugewiesene Ausrüstung Anzeigen"
    },
    lowStock: {
      subject: "⚠️ [WARNUNG] Niedriger Lagerbestand",
      title: "Lagerbestand-Warnung",
      body: "Die folgenden Inventarartikel haben die festgelegte Mindestmenge unterschritten:",
      cta: "Inventar Nachbestellen"
    },
    newsletter: {
      defaultSubject: "Monatlicher Logistik- & Ausrüstungs-Newsletter",
      unsubscribeText: "Sie erhalten diesen Newsletter, weil Sie Abonnent sind. Hier klicken zum Abbestellen."
    },
    adminAlert: {
      subject: "Administrator-Warnung: {title}",
      warning: "Automatische Systembenachrichtigung."
    }
  },
  ja: {
    verification: {
      subject: "セキュリティ認証コード: {code}",
      greeting: "こんにちは、{name} 様",
      body: "ワークスペースの本人確認のために、以下のセキュリティ認証コードをご使用ください:",
      expireNotice: "この認証コードは15分後に有効期限が切れます。"
    },
    welcome: {
      subject: "{companyName}へようこそ！",
      greeting: "{name} 様、歓迎いたします！ 👋",
      body: "クラウド物流インフラ上にアカウントが正常に初期化されました。",
      cta: "ワークスペースを開く"
    },
    checkout: {
      subject: "機材貸出・受渡確認書 - {orderNumber}",
      title: "機材受渡受領書",
      greeting: "こんにちは、{name} 様",
      body: "機材の貸出手続きが正常に完了しました。お客様のプロフィールに割り当てられた機材一覧は以下の通りです:",
      returnNotice: "指定の返却日までに、すべての貸出機材をご返却ください。"
    },
    overdue: {
      subject: "🚨【至急】機材返却期限超過のお知らせ",
      title: "返却期限超過のご連絡",
      greeting: "{name} 様",
      body: "担当されている以下の機材の返却期限が過ぎております。速やかに機材ドックへご返却ください。",
      returnNotice: "未返却の機材は監査プロトコルの対象となります。",
      cta: "割り当て機材を確認"
    },
    lowStock: {
      subject: "⚠️【警告】在庫不足アラート",
      title: "在庫少額警告通知",
      body: "以下のインベントリ品目が設定された最小在庫数を下回りました:",
      cta: "在庫を補充する"
    },
    newsletter: {
      defaultSubject: "月刊 機材＆ロジスティクス ニュースレター",
      unsubscribeText: "このメールはニュースレター購読者にお送りしています。配信停止はこちら。"
    },
    adminAlert: {
      subject: "管理者アラート: {title}",
      warning: "自動システム通知です。"
    }
  },
  fj: {
    verification: {
      subject: "Noni taucoko ni taro vakadinadina: {code}",
      greeting: "Bula Vinaka, {name}",
      body: "Yagataka na naba ni taro vakadinadina oqo mo curu kina kina nomu valenivolavola ni Packer Tools:",
      expireNotice: "Na naba oqo e cava ena 15 na miniti."
    },
    welcome: {
      subject: "Bula Vinaka mai na {companyName}!",
      greeting: "Bula Vinaka kei na marau, {name}! 👋",
      body: "Sa ciqomi vakadodonu na nomu akaunti ena neitou yaya ni valenivolavola e Viti kei na vuravura.",
      cta: "Dolava na Valenivolavola"
    },
    checkout: {
      subject: "Vakadadinataki ni Iyaya soli - {orderNumber}",
      title: "Soli ni Iyaya volai",
      greeting: "Bula Vinaka, {name}",
      body: "Sa vakadonuya vakavinaka na kena saumi ka soli yani na iyaya oqo. Ni raica na veiyaya e tiko oqo:",
      returnNotice: "Kerekere vakasuka tale mai na veiyaya kece oqo ni bera na siga e lavaki."
    },
    overdue: {
      subject: "🚨 [VAKATOTOLO] Sivia na Siga ni Vakasuka Iyaya",
      title: "Tukutuku ni Vakasuka Iyaya",
      greeting: "Bula Vinaka {name},",
      body: "Na veiyaya oqo sa sivia na siga me vakasuki mai kina. Kerekere vakasuka vakatotolo mai kina vanua ni maroroi iyaya.",
      returnNotice: "Na veiyaya sega ni vakasuki e taro tiko ena vakatulewa ni timi.",
      cta: "Raica na Nomu Iyaya"
    },
    lowStock: {
      subject: "⚠️ [LEQA] Lailai na Iyaya ena Sitoa",
      title: "Tukutuku ni Lailai na Iyaya",
      body: "Na veiyaya oqo ena sitoa sa somidi tiko mai na naba e lavaki:",
      cta: "Vakaikuritaka na Sitoa"
    },
    newsletter: {
      defaultSubject: "Tukutuku ni Vula me baleta na Iyaya kei na Veiqaravi",
      unsubscribeText: "O ciqoma na meli oqo baleta ni o vakadonuya na tukutuku."
    },
    adminAlert: {
      subject: "Tukutuku mai na Admin: {title}",
      warning: "Tukutuku mai na kompyuta."
    }
  }
};

function getT(locale: string = 'en') {
  const loc = (locale in EMAIL_TRANSLATIONS) ? (locale as EmailLocale) : 'en';
  return EMAIL_TRANSLATIONS[loc];
}

export async function dispatchEmailPayload(
  to: string | string[],
  subject: string,
  htmlContent: string,
  fromAddress: string,
  companyName: string,
  overrideSmtpConfig?: any,
  options: { replyTo?: string } = {}
) {
  let smtpConfig = overrideSmtpConfig || null;
  if (!smtpConfig) {
    try {
      const adminSettingsDoc = await dbAdmin.collection('adminSettings').doc('global').get();
      if (adminSettingsDoc.exists) {
        smtpConfig = adminSettingsDoc.data()?.smtp;
      }
    } catch (dbErr: any) {
      console.warn("Could not retrieve global SMTP settings from Firestore db:", dbErr.message);
    }
  }

  // 1. SMTP Dispatch if configured
  if (smtpConfig && smtpConfig.enabled && smtpConfig.host) {
    try {
      console.info(`[SMTP Gateway] Transmitting email to ${to} via SMTP Server: ${smtpConfig.host}:${smtpConfig.port}`);
      const transporter = nodemailer.createTransport({
        host: smtpConfig.host,
        port: Number(smtpConfig.port) || 587,
        secure: Number(smtpConfig.port) === 465,
        auth: {
          user: smtpConfig.user || '',
          pass: smtpConfig.pass || ''
        },
        // TLS certificates are verified. (Previously disabled, which allowed man-in-the-middle attacks.)
        tls: { rejectUnauthorized: true }
      });

      let senderEmail = smtpConfig.user || 'no-reply@packer.tools';
      let customFromAddress = safeFrom(companyName, senderEmail);

      const response = await transporter.sendMail({
        from: customFromAddress,
        to: Array.isArray(to) ? to.join(', ') : to,
        subject,
        html: htmlContent,
        ...(options.replyTo ? { replyTo: options.replyTo } : {})
      });

      return {
        success: true,
        simulated: false,
        smtpMessageId: response.messageId,
        recipient: to,
        from: customFromAddress,
        gateway: 'SMTP'
      };
    } catch (smtpErr: any) {
      console.error("[SMTP Gateway] Transmission failed:", smtpErr.message);
      if (overrideSmtpConfig && overrideSmtpConfig.enabled) {
        return {
          success: false,
          error: `SMTP Error: ${smtpErr.message}`,
          recipient: to,
          gateway: 'SMTP'
        };
      }
    }
  }

  // 2. Resend API dispatch
  const key = process.env.RESEND_API_KEY;
  const keyMissing = !key || key === "YOUR_RESEND_API_KEY";
  if (keyMissing) {
    // Simulation is OPT-IN (EMAIL_SIMULATE=true, for local development). It must never happen implicitly: the runtime
    // does not reliably set NODE_ENV, and a silent "sent" with nothing delivered is worse than an error.
    if (process.env.EMAIL_SIMULATE !== "true") {
      console.error("[Email] RESEND_API_KEY is missing or still the placeholder; email NOT sent:", subject);
      return {
        success: false, simulated: false, recipient: to, gateway: 'none',
        error: "Email is not configured: set a valid RESEND_API_KEY (starts with re_) in the server secrets and republish.",
      };
    }
    console.info("[Email] EMAIL_SIMULATE=true. Simulated email:", subject);
    return {
      success: true,
      simulated: true,
      recipient: to,
      subject,
      html: htmlContent,
      fromAddress,
      notice: "Simulated: EMAIL_SIMULATE is on, so nothing was sent."
    };
  }

  try {
    const resendClient = new Resend(key);
    const emailRecipients = Array.isArray(to) ? to : [to];

    // NOTE: the Resend SDK does NOT throw on API errors; it resolves with { data, error }.
    const response = await resendClient.emails.send({
      from: fromAddress,
      to: emailRecipients,
      subject,
      html: htmlContent,
      ...(options.replyTo ? { replyTo: options.replyTo } : {})
    });

    if (response.error || !response.data?.id) {
      const msg = response.error?.message || "Resend returned no message id";
      console.error(`[Email] Resend rejected the message (${(response.error as any)?.name || "unknown"}): ${msg}`);
      const domainHint = /domain|verif|not allowed|from/i.test(msg)
        ? " Check that the sending domain (packer.tools) is verified in Resend (SPF/DKIM) and that the From address uses it."
        : "";
      return { success: false, simulated: false, error: `Email provider rejected the message: ${msg}.${domainHint}`, recipient: to, gateway: 'Resend' };
    }

    return {
      success: true,
      simulated: false,
      resendId: response.data.id,
      recipient: to,
      from: fromAddress,
      gateway: 'Resend'
    };
  } catch (err: any) {
    console.error("[Email] Resend request failed:", err.message);
    return { success: false, simulated: false, error: `Email delivery failed: ${err.message}`, recipient: to, gateway: 'Resend' };
  }
}

/** Builds a safe From header: display names cannot contain quotes, angle brackets or line breaks. */
export function safeFrom(displayName: string, address: string): string {
  const name = String(displayName || "Packer Tools").replace(/&(amp|lt|gt|quot|#039);/g, "").replace(/["<>\r\n,;]/g, "").trim().slice(0, 60) || "Packer Tools";
  return `${name} <${address}>`;
}

// -------------------------------------------------------------
// Test Connection Endpoint for SMTP / Resend Credentials
// -------------------------------------------------------------

// ---- Abuse controls for all outbound-email routes ----
// Per-user limits (receipts 600/h, other 60/h, welcome/contact 10/h). All string payload fields are HTML-escaped before templating.
const emailRateLimit = rateLimit("email", 60, 60 * 60 * 1000);
const receiptRateLimit = rateLimit("email-receipt", 600, 60 * 60 * 1000); // busy kiosks send many receipts
const lowVolumeRateLimit = rateLimit("email-lowvol", 10, 60 * 60 * 1000);
const BROADCAST_MAX_RECIPIENTS = 500;
function emailGuard(req: any, res: any, next: any) {
  const original = req.body || {};
  const recipientFields = [original.to, original.toEmail, original.payload?.to].filter(v => v !== undefined);
  if (recipientFields.some(v => !isValidEmail(v))) {
    return res.status(400).json({ error: "A single valid recipient email address is required." });
  }
  const skip = req.path.includes("/newsletter/broadcast") ? ["recipients", "bodyHtml"] : ["smtp", "toEmail", "to"];
  req.body = escapeDeep(original, skip);
  if (original.payload?.to !== undefined && req.body.payload) req.body.payload.to = original.payload.to;
  // Neutralise non-http(s) links supplied through branding / CTA fields
  if (Array.isArray(req.body?.branding?.footerLinks)) {
    req.body.branding.footerLinks = req.body.branding.footerLinks.slice(0, 10).map((l: any) => ({ label: l?.label, href: safeHref(l?.href) }));
  }
  for (const f of ["ctaUrl", "bannerUrl"]) if (req.body?.[f]) req.body[f] = safeHref(req.body[f]);
  if (req.body?.branding?.logo) req.body.branding.logo = safeHref(req.body.branding.logo);
  next();
}
router.use("/api/send-email", authenticateUser, receiptRateLimit, emailGuard);
router.use(["/api/send-welcome-email", "/api/send-contact-email"], authenticateUser, lowVolumeRateLimit, emailGuard);
router.use("/api/emails", authenticateUser, emailRateLimit, emailGuard);

router.post("/api/emails/test-connection", authenticateUser, requireAdmin, async (req, res) => {
  const { toEmail, smtp, branding } = req.body;
  const targetEmail = toEmail || (req as any).user?.email || "admin@packer.tools";
  const companyName = branding?.companyName || "Packer Tools";
  const logo = emailLogoUrl(branding?.logo);
  const primaryColor = branding?.primaryColor || "#FF5500";
  const fromAddress = safeFrom(`${companyName} Team`, "no-reply@packer.tools");
  const subject = `🧪 [Diagnostic] Email Connection Test - ${new Date().toLocaleTimeString()}`;

  const row = (k: string, v: string) => `<tr><td style="padding:3px 12px 3px 0; color:#6b7378; white-space:nowrap;">${k}</td><td style="padding:3px 0; color:#14181b;">${v}</td></tr>`;
  const htmlContent = brandedEmail({
    label: "Email test",
    heading: "Email is working",
    preheader: "This test email confirms Packer Tools can send mail.",
    companyName,
    logo,
    accent: primaryColor,
    bodyHtml:
      emailParagraph("This test email confirms that Packer Tools can send mail with the current settings.") +
      `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 18px; font-family:'Courier New',monospace; font-size:13px;">
        ${row("Sent to", String(targetEmail))}
        ${row("Time", new Date().toISOString())}
        ${row("Gateway", smtp?.enabled ? `SMTP (${String(smtp.host)}:${smtp.port || 587})` : "Resend")}
        ${row("Version", `Packer Tools v${appVersion()}`)}
      </table>`,
    note: "Sent from the admin Emails settings. No action needed.",
  });

  try {
    const result = await dispatchEmailPayload(targetEmail, subject, htmlContent, fromAddress, companyName, smtp);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err.message || "Failed to execute connection test",
      gateway: smtp?.enabled ? 'SMTP' : 'Resend'
    });
  }
});

// -------------------------------------------------------------
// Core Multilingual Transactional Email Router
// -------------------------------------------------------------
router.post("/api/emails/send", authenticateUser, async (req, res) => {
  const { to, type, data, branding, fromType, locale = 'en' } = req.body;

  if (!to) {
    return res.status(400).json({ error: "Recipient is required" });
  }

  const t = getT(locale);
  const companyName = branding?.companyName || "Packer Tools";
  const logo = emailLogoUrl(branding?.logo);
  const primaryColor = branding?.primaryColor || "#FF5500";
  const contactEmail = branding?.contactEmail || "hi@packer.tools";

  let fromAddress = safeFrom(`${companyName} Team`, "no-reply@packer.tools");
  if (fromType === "hi") {
    fromAddress = safeFrom(`${companyName} Team`, "hi@packer.tools");
  } else if (fromType === "team") {
    fromAddress = safeFrom(`${companyName} Team`, "team@packer.tools");
  }

  const footerLinksArr = branding?.footerLinks || [];
  const footerLinksHtml = footerLinksArr.length > 0
    ? `<div style="margin-top: 14px; margin-bottom: 12px; font-weight: 600;">
        ${footerLinksArr.map((link: any) => `<a href="${link.href}" style="color: ${primaryColor}; text-decoration: none; margin: 0 8px; font-size: 11px;">${link.label}</a>`).join('&nbsp;&nbsp;|&nbsp;&nbsp;')}
       </div>`
    : '';
  const footerCustomTextHtml = branding?.footerText
    ? `<p style="margin: 8px 0 0 0; line-height: 1.5; font-size: 11.5px; color: #94a3b8;">${branding.footerText}</p>`
    : '';

  let subject = `[${companyName}] Operational Notice`;
  let htmlContent = "";

  if (type === 'verification') {
    const code = data?.code || '------';
    const userName = data?.userName || 'Operator';
    subject = `[${companyName}] ${t.verification.subject.replace('{code}', code)}`;

    htmlContent = brandedEmail({
      label: "Verification code",
      heading: t.verification.greeting.replace('{name}', userName),
      preheader: `Your code is ${code}`,
      companyName, logo, accent: primaryColor,
      bodyHtml:
        emailParagraph(t.verification.body) +
        `<div style="margin:4px 0 18px; display:inline-block; background:#202427; color:#f2f0e6; font-family:'Courier New',monospace; font-size:32px; font-weight:700; letter-spacing:6px; padding:14px 22px; border-bottom:4px solid ${primaryColor};">${code}</div>`,
      note: t.verification.expireNotice,
      footerHtml: footerLinksHtml + footerCustomTextHtml,
    });
  } else if (type === 'welcome') {
    const name = data?.displayName || 'Explorer';
    subject = t.welcome.subject.replace('{companyName}', companyName);

    htmlContent = brandedEmail({
      label: "Welcome",
      heading: t.welcome.greeting.replace('{name}', name),
      preheader: t.welcome.subject.replace('{companyName}', companyName),
      companyName, logo, accent: primaryColor,
      bodyHtml: emailParagraph(t.welcome.body),
      cta: { text: t.welcome.cta, href: EMAIL_SITE },
      footerHtml: footerLinksHtml + footerCustomTextHtml,
    });
  } else if (type === 'checkout') {
    const orderNumber = data?.orderNumber || 'ORD-0000';
    const userName = data?.userName || 'Operator';
    const items = data?.items || [];
    subject = `[${companyName}] ${t.checkout.subject.replace('{orderNumber}', orderNumber)}`;

    const itemsHtml = items.map((it: any) => `
      <tr style="border-bottom: 1px solid #f1f5f9;">
        <td style="padding: 10px 8px; font-weight: bold; color: #0f172a;">${it.name || 'Equipment'}</td>
        <td style="padding: 10px 8px; font-family: monospace; color: #64748b;">${it.serial || it.assetTag || 'N/A'}</td>
        <td style="padding: 10px 8px; color: #64748b;">${it.category || 'Gear'}</td>
        <td style="padding: 10px 8px; text-align: right; font-weight: bold; color: #0f172a;">${it.qty || 1}</td>
      </tr>
    `).join('');

    htmlContent = brandedEmail({
      label: "Receipt",
      heading: t.checkout.title,
      preheader: subject,
      companyName, logo, accent: primaryColor,
      bodyHtml:
        emailParagraph(`<strong>${t.checkout.greeting.replace('{name}', userName)}</strong>`) +
        emailParagraph(t.checkout.body) +
        emailTable(["Item", "Serial / tag", "Category", "Qty"], items.map((it: any) => [`<strong>${it.name || 'Equipment'}</strong>`, it.serial || it.assetTag || 'N/A', it.category || 'Gear', String(it.qty || 1)]), ["l", "l", "l", "r"]) +
        emailCallout(t.checkout.returnNotice),
      footerHtml: footerLinksHtml + footerCustomTextHtml,
    });
  } else if (type === 'overdue') {
    const userName = data?.userName || 'Team Member';
    const items = data?.items || [];
    subject = `[${companyName}] ${t.overdue.subject}`;

    const rowsHtml = items.map((it: any) => `
      <tr style="border-bottom: 1px solid #fee2e2;">
        <td style="padding: 10px 8px; font-weight: bold; color: #991b1b;">${it.name || 'Equipment'}</td>
        <td style="padding: 10px 8px; font-family: monospace; color: #7f1d1d;">${it.serial || 'N/A'}</td>
        <td style="padding: 10px 8px; text-align: right; color: #dc2626; font-weight: bold;">${it.returnDate || 'Overdue'}</td>
      </tr>
    `).join('');

    htmlContent = brandedEmail({
      label: "Overdue",
      heading: t.overdue.title,
      preheader: subject,
      companyName, logo, accent: primaryColor,
      bodyHtml:
        emailParagraph(`<strong>${t.overdue.greeting.replace('{name}', userName)}</strong>`) +
        emailParagraph(t.overdue.body) +
        emailTable(["Item", "Serial", "Return by"], items.map((it: any) => [`<strong>${it.name || 'Equipment'}</strong>`, it.serial || 'N/A', it.returnDate || 'Overdue']), ["l", "l", "r"]) +
        emailCallout(t.overdue.returnNotice),
      cta: { text: t.overdue.cta, href: `${EMAIL_SITE}/gear` },
      footerHtml: footerLinksHtml + footerCustomTextHtml,
    });
  } else if (type === 'low_stock') {
    const items = data?.items || [];
    subject = `[${companyName}] ${t.lowStock.subject}`;

    const rowsHtml = items.map((it: any) => `
      <tr style="border-bottom: 1px solid #fef3c7;">
        <td style="padding: 10px 8px; font-weight: bold; color: #92400e;">${it.name}</td>
        <td style="padding: 10px 8px; font-family: monospace; color: #78350f;">${it.sku || 'N/A'}</td>
        <td style="padding: 10px 8px; text-align: center; color: #b45309; font-weight: bold;">${it.quantity}</td>
        <td style="padding: 10px 8px; text-align: right; color: #92400e; font-weight: bold;">${it.threshold}</td>
      </tr>
    `).join('');

    htmlContent = brandedEmail({
      label: "Low stock",
      heading: t.lowStock.title,
      preheader: subject,
      companyName, logo, accent: primaryColor,
      bodyHtml:
        emailParagraph(t.lowStock.body) +
        emailTable(["Item", "SKU", "In stock", "Minimum"], items.map((it: any) => [`<strong>${it.name}</strong>`, it.sku || 'N/A', String(it.quantity), String(it.threshold)]), ["l", "l", "r", "r"]),
      cta: { text: t.lowStock.cta, href: `${EMAIL_SITE}/inventory` },
      footerHtml: footerLinksHtml + footerCustomTextHtml,
    });
  } else if (type === 'admin_notification') {
    const title = data?.title || 'System Alert';
    subject = `[${companyName}] ${t.adminAlert.subject.replace('{title}', title)}`;
    const detailsHtml = data?.details 
      ? Object.entries(data.details).map(([k, v]) => `
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 10px 6px; font-weight: bold; color: #475569; width: 35%; font-size: 12px; text-transform: uppercase;">${k}:</td>
          <td style="padding: 10px 6px; color: #0f172a; font-family: monospace; font-size: 13px;">${v}</td>
        </tr>
      `).join('')
      : '';

    htmlContent = brandedEmail({
      label: "Admin alert",
      heading: String(title),
      preheader: String(data?.message || title),
      companyName, logo, accent: primaryColor,
      bodyHtml:
        emailParagraph(String(data?.message || '')) +
        (data?.details ? emailFacts(Object.entries(data.details).map(([k, v]) => [String(k), String(v)] as [string, string])) : '') +
        emailCallout(t.adminAlert.warning),
      footerHtml: footerLinksHtml + footerCustomTextHtml,
    });
  } else {
    subject = data?.subject || `[${companyName}] Operational Notice`;
    htmlContent = brandedEmail({
      label: "Notice",
      heading: String(data?.title || 'Operational notice'),
      preheader: String(data?.message || ''),
      companyName, logo, accent: primaryColor,
      bodyHtml: emailParagraph(String(data?.message || '')),
      cta: data?.actionUrl ? { text: String(data?.actionText || 'Review'), href: String(data.actionUrl) } : undefined,
      footerHtml: footerLinksHtml + footerCustomTextHtml,
    });
  }

  const result = await dispatchEmailPayload(to, subject, htmlContent, fromAddress, companyName);
  return res.json(result);
});

// -------------------------------------------------------------
// Newsletter Broadcast Campaign Endpoint
// -------------------------------------------------------------
router.post("/api/emails/newsletter/broadcast", authenticateUser, requireAdmin, async (req, res) => {
  const { recipients, subject, title, bodyHtml, ctaText, ctaUrl, bannerUrl, locale = 'en', branding } = req.body;

  if (!recipients || !Array.isArray(recipients) || recipients.length === 0) {
    return res.status(400).json({ error: "Recipients array is required for newsletter broadcast" });
  }
  if (recipients.length > BROADCAST_MAX_RECIPIENTS || !recipients.every(isValidEmail)) {
    return res.status(400).json({ error: `Recipients must be valid emails (max ${BROADCAST_MAX_RECIPIENTS}).` });
  }

  const t = getT(locale);
  const companyName = branding?.companyName || "Packer Tools";
  const logo = emailLogoUrl(branding?.logo);
  const primaryColor = branding?.primaryColor || "#FF5500";
  const fromAddress = safeFrom(`${companyName} Newsletter`, "hi@packer.tools");
  const campaignSubject = subject || t.newsletter.defaultSubject;

  const htmlContent = brandedEmail({
    label: "Newsletter",
    heading: String(title || campaignSubject),
    preheader: campaignSubject,
    companyName, logo, accent: primaryColor,
    bodyHtml:
      (bannerUrl ? `<img src="${bannerUrl}" alt="" width="512" style="display:block; width:100%; max-width:512px; height:auto; margin:0 0 16px; border:0;">` : '') +
      `<div style="font-size:15px; line-height:1.6; color:#14181b;">${sanitizeRichHtml(bodyHtml) || '<p>Welcome to our latest newsletter update.</p>'}</div>`,
    cta: ctaUrl ? { text: String(ctaText || 'Read more'), href: String(ctaUrl) } : undefined,
    footerHtml: `<br><a href="${EMAIL_SITE}/unsubscribe" style="color:#6b7378; text-decoration:underline;">${t.newsletter.unsubscribeText}</a>`,
  });

  const results = [];
  for (const recipient of recipients) {
    const resPayload = await dispatchEmailPayload(recipient, campaignSubject, htmlContent, fromAddress, companyName);
    results.push(resPayload);
  }

  return res.json({
    success: true,
    recipientsCount: recipients.length,
    subject: campaignSubject,
    dispatches: results
  });
});

// -------------------------------------------------------------
// Automated Email Trigger Endpoint
// -------------------------------------------------------------
router.post("/api/emails/auto/trigger", authenticateUser, async (req, res) => {
  const { eventType, payload, locale = 'en', branding } = req.body;

  if (!eventType) {
    return res.status(400).json({ error: "eventType is required for automated email triggers" });
  }

  const companyName = branding?.companyName || "Packer Tools";

  if (eventType === 'overdue_checkouts') {
    const { to, userName, items } = payload || {};
    if (!to || !items) return res.status(400).json({ error: "Missing recipient or items for overdue_checkouts" });
    
    const sendRes = await dispatchEmailPayload(
      to,
      `[${companyName}] 🚨 Overdue Gear Return Notice`,
      brandedEmail({ label: "Overdue", heading: "Overdue gear return", companyName, bodyHtml: emailParagraph(`Dear ${userName || 'Operator'}, you have ${items.length} overdue item(s).`), cta: { text: "View assigned equipment", href: `${EMAIL_SITE}/gear` } }),
      safeFrom(`${companyName} Team`, "no-reply@packer.tools"),
      companyName
    );
    return res.json({ success: true, trigger: 'overdue_checkouts', result: sendRes });
  }

  if (eventType === 'low_stock_inventory') {
    const { to, items } = payload || {};
    if (!to || !items) return res.status(400).json({ error: "Missing recipient or items for low_stock_inventory" });

    const sendRes = await dispatchEmailPayload(
      to,
      `[${companyName}] ⚠️ Low Stock Inventory Alert`,
      brandedEmail({ label: "Low stock", heading: "Low stock alert", companyName, bodyHtml: emailParagraph(`${items.length} item(s) are below their minimum quantity.`), cta: { text: "Restock items", href: `${EMAIL_SITE}/inventory` } }),
      safeFrom(`${companyName} Team`, "no-reply@packer.tools"),
      companyName
    );
    return res.json({ success: true, trigger: 'low_stock_inventory', result: sendRes });
  }

  return res.status(400).json({ error: `Unknown trigger eventType: ${eventType}` });
});

export interface KioskReceiptInput {
  to: string; orderNumber: string; actionType?: string; userName?: string; items?: any[];
  timestamp?: string; expectedReturnDate?: string; locale?: string;
}

/** Renders the kiosk hand-over receipt. Callers must pass HTML-escaped strings (see escapeDeep). */
export function renderKioskReceipt(input: KioskReceiptInput): { subject: string; html: string } {
  const { to, orderNumber, actionType, userName, items, timestamp, expectedReturnDate, locale = 'en' } = input;
  const t = getT(locale);
  const actionLabel = actionType === 'checkout' ? 'Check-Out' : actionType === 'checkin' ? 'Check-In' : 'Reservation';
  const actionColor = actionType === 'checkout' ? '#2563eb' : actionType === 'checkin' ? '#10b981' : '#1e293b';
  const subject = `[Packer Tools] Kiosk ${actionLabel} - ${orderNumber}`;

  const itemsHtml = Array.isArray(items) 
    ? items.map(it => `
      <tr style="border-bottom: 1px solid #f3f4f6;">
        <td style="padding: 12px 6px; font-weight: bold; color: #1f2937;">${it.name || 'Equipment'}</td>
        <td style="padding: 12px 6px; font-family: monospace; color: #4b5563;">${it.assetTag || it.serial || 'N/A'}</td>
        <td style="padding: 12px 6px; color: #6b7280;">${it.category || 'Gear'}</td>
        <td style="padding: 12px 6px; text-align: right; font-weight: bold; color: #111827;">${it.qty || 1}</td>
      </tr>
    `).join('')
    : '';

  const htmlContent = brandedEmail({
    label: `Kiosk ${actionLabel.toLowerCase()}`,
    heading: t.checkout.title,
    preheader: subject,
    bodyHtml:
      `<div style="margin:0 0 6px; font-size:12px; letter-spacing:0.06em; text-transform:uppercase; color:#6b7378;">Reference</div>` +
      `<div style="margin:0 0 18px; display:inline-block; background:#202427; color:#f2f0e6; font-family:'Courier New',monospace; font-size:24px; font-weight:700; letter-spacing:4px; padding:10px 18px; border-bottom:4px solid #ff5500;">${orderNumber}</div>` +
      emailFacts([
        ["Logged", String(timestamp || new Date().toLocaleString())],
        ["Operator", String(userName || '')],
        ["Email", String(to)],
        ...(expectedReturnDate ? [["Return by", String(expectedReturnDate)] as [string, string]] : []),
      ]) +
      emailTable(["Item", "Tag", "Category", "Qty"], (Array.isArray(items) ? items : []).map((it: any) => [`<strong>${it.name || 'Equipment'}</strong>`, it.assetTag || it.serial || 'N/A', it.category || 'Gear', String(it.qty || 1)]), ["l", "l", "l", "r"]),
    note: "Keep this email as your receipt.",
  });
  return { subject, html: htmlContent };
}

// Legacy Handover Receipt Route (Enhanced with locale support)
router.post("/api/send-email", authenticateUser, async (req, res) => {
  const { to, orderNumber, actionType, userName, items, timestamp, expectedReturnDate, locale = 'en' } = req.body;
  if (!to) return res.status(400).json({ error: "Recipient email is required" });

  const { subject, html: htmlContent } = renderKioskReceipt({ to, orderNumber, actionType, userName, items, timestamp, expectedReturnDate, locale });

  const result = await dispatchEmailPayload(to, subject, htmlContent, safeFrom("Packer Tools Kiosk", "kiosk-no-reply@packer.tools"), "Packer Tools", undefined, { replyTo: (req as any).user?.email });
  return res.json(result);
});

// Legacy Welcome Email Route
router.post("/api/send-welcome-email", authenticateUser, async (req, res) => {
  const { to, displayName, subPlan = "Free Starter", locale = 'en' } = req.body;
  if (!to) return res.status(400).json({ error: "Recipient email is required" });

  const t = getT(locale);
  const subject = t.welcome.subject.replace('{companyName}', 'Packer Tools');
  const name = displayName || "Explorer";

  const htmlContent = brandedEmail({
    label: "Welcome",
    heading: t.welcome.greeting.replace('{name}', name),
    preheader: subject,
    bodyHtml: emailParagraph(t.welcome.body) + emailFacts([["Plan", String(subPlan)]]),
    cta: { text: t.welcome.cta, href: EMAIL_SITE },
  });

  const result = await dispatchEmailPayload(to, subject, htmlContent, "onboarding-welcome@packer.tools", "Packer Tools");
  return res.json(result);
});

// Legacy Contact Email Route
router.post("/api/send-contact-email", authenticateUser, async (req, res) => {
  const { firstName, lastName, email, message, timestamp } = req.body;
  if (!email || !message) return res.status(400).json({ error: "Email and message are required" });

  const name = `${firstName || "Anonymous"} ${lastName || ""}`.trim();
  const subject = `[Packer Tools Contact Feed] Message from ${name}`;

  const htmlContent = brandedEmail({
    label: "Contact form",
    heading: `Message from ${name}`,
    preheader: String(message).slice(0, 90),
    bodyHtml: emailFacts([["From", `${name} (${email})`]]) + `<div style="margin:0 0 18px; padding:14px; background:#ffffff; border:1px solid #c9c6b8; font-size:15px; line-height:1.6; white-space:pre-wrap;">${message}</div>`,
    note: "Reply to this person at the address above.",
  });

  const result = await dispatchEmailPayload(process.env.CONTACT_INBOX || "hi@packer.tools", subject, htmlContent, "contact-form@packer.tools", "Packer Tools");
  return res.json(result);
});

export default router;
