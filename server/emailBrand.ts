import fs from "fs";
import path from "path";

/**
 * Shared look for Packer Tools emails: concrete background, foam-black header with the logo, a tape-label
 * strip for the email's purpose, one hazard-orange button. Table based with inline styles so it holds up
 * in Gmail, Apple Mail and Outlook. Images must be public https URLs (mail clients block data: images).
 */

/** Public site used for email assets. Fixed on purpose: APP_URL can point at a private Cloud Run URL. */
export const EMAIL_SITE = "https://packer.tools";
export const EMAIL_LOGO_URL = `${EMAIL_SITE}/icon-192.png`;

let cachedVersion: string | null = null;
/** The real app version, read from package.json (falls back to "unknown" rather than a stale number). */
export function appVersion(): string {
  if (cachedVersion) return cachedVersion;
  const here = typeof __dirname === "string" ? __dirname : process.cwd();
  for (const dir of [process.cwd(), path.resolve(here, ".."), path.resolve(here, "../..")]) {
    try {
      const v = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")).version;
      if (typeof v === "string" && v) return (cachedVersion = v);
    } catch { /* try next */ }
  }
  return (cachedVersion = "unknown");
}

/** Uses a custom logo only when it is a public https URL; otherwise the hosted Packer Tools mark. */
export function emailLogoUrl(custom?: unknown): string {
  const s = typeof custom === "string" ? custom.trim() : "";
  if (/^https:\/\//i.test(s) && !/unsplash\.com/i.test(s)) return s;
  return EMAIL_LOGO_URL;
}

const esc = (s: unknown) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const emailParagraph = (html: string) =>
  `<p style="margin:0 0 14px; font-size:15px; line-height:1.6; color:#14181b;">${html}</p>`;

export interface BrandedEmail {
  /** Short label printed on the tape strip, e.g. "Invitation". */
  label: string;
  heading: string;
  /** Trusted, already-escaped HTML. */
  bodyHtml: string;
  cta?: { text: string; href: string };
  /** Small print under the button. */
  note?: string;
  /** Hidden inbox preview text. */
  preheader?: string;
  companyName?: string;
  logo?: string;
  accent?: string;
  /** Extra trusted footer HTML (links etc.). */
  footerHtml?: string;
}

export function brandedEmail(o: BrandedEmail): string {
  const company = esc(o.companyName || "Packer Tools");
  const logo = esc(emailLogoUrl(o.logo));
  const accent = /^#[0-9a-f]{6}$/i.test(o.accent || "") ? (o.accent as string) : "#ff5500";
  const font = "'Barlow','Helvetica Neue',Helvetica,Arial,sans-serif";
  const cta = o.cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 20px;"><tr><td style="background:${accent}; border:2px solid #14181b; box-shadow:3px 3px 0 #14181b;">
         <a href="${esc(o.cta.href)}" style="display:inline-block; padding:13px 26px; font-family:${font}; font-size:15px; font-weight:800; letter-spacing:0.02em; color:#14181b; text-decoration:none;">${esc(o.cta.text)}</a>
       </td></tr></table>`
    : "";
  const note = o.note ? `<p style="margin:0; font-size:13px; line-height:1.55; color:#4a5257;">${o.note}</p>` : "";
  const pre = o.preheader
    ? `<div style="display:none; max-height:0; overflow:hidden; opacity:0; font-size:1px; line-height:1px; color:#dde0dc;">${esc(o.preheader)}</div>`
    : "";
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(o.heading)}</title></head>
<body style="margin:0; padding:0; background:#dde0dc; font-family:${font}; color:#14181b;">
${pre}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#dde0dc;"><tr><td align="center" style="padding:28px 12px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px; background:#f2f0e6; border:2px solid #14181b;">
    <tr><td style="background:#202427; padding:18px 24px; border-bottom:4px solid ${accent};">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td style="vertical-align:middle;"><img src="${logo}" width="40" height="40" alt="${company}" style="display:block; border:0; border-radius:6px;"></td>
        <td style="vertical-align:middle; padding-left:12px; font-family:${font}; font-size:20px; font-weight:800; letter-spacing:0.04em; color:#f2f0e6; text-transform:uppercase;">${company}</td>
      </tr></table>
    </td></tr>
    <tr><td style="padding:28px 24px 8px;">
      <span style="display:inline-block; background:#e9e5d0; border:1px solid #14181b; padding:3px 10px; font-family:'Courier New',monospace; font-size:12px; font-weight:700; letter-spacing:0.06em; text-transform:uppercase; color:#14181b;">${esc(o.label)}</span>
      <h1 style="margin:14px 0 14px; font-family:${font}; font-size:26px; line-height:1.15; font-weight:800; color:#14181b;">${esc(o.heading)}</h1>
      ${o.bodyHtml}
      ${cta}
      ${note}
    </td></tr>
    <tr><td style="padding:20px 24px 24px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #c9c6b8;"><tr><td style="padding-top:14px; font-size:12px; line-height:1.6; color:#6b7378;">
        ${company}, inventory, packing and check-out for crews with a lot of gear.<br>
        <a href="${EMAIL_SITE}" style="color:#6b7378;">packer.tools</a>
        ${o.footerHtml || ""}
      </td></tr></table>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
}

/**
 * Data table for manifests and lists. Cells are trusted HTML (callers pass already-escaped strings).
 * `align` is per column: "l" (default), "r", "c".
 */
export function emailTable(head: string[], rows: string[][], align: ("l" | "r" | "c")[] = []): string {
  const a = (i: number) => (align[i] === "r" ? "right" : align[i] === "c" ? "center" : "left");
  const th = head.map((h, i) => `<th align="${a(i)}" style="padding:0 8px 6px 0; border-bottom:2px solid #14181b; font-size:12px; font-weight:700; letter-spacing:0.04em; text-transform:uppercase; color:#4a5257; text-align:${a(i)};">${h}</th>`).join("");
  const body = rows.map(r => `<tr>${r.map((c, i) => `<td align="${a(i)}" style="padding:9px 8px 9px 0; border-bottom:1px solid #c9c6b8; font-size:14px; color:#14181b; text-align:${a(i)}; ${i === 1 ? "font-family:'Courier New',monospace; font-size:13px;" : ""}">${c}</td>`).join("")}</tr>`).join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse; margin:0 0 18px;"><thead><tr>${th}</tr></thead><tbody>${body}</tbody></table>`;
}

/** Label/value pairs (operator, email, return date...). Values are trusted HTML. */
export function emailFacts(pairs: [string, string][]): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 18px;">${pairs.map(([k, v]) => `<tr><td style="padding:3px 16px 3px 0; font-size:13px; color:#6b7378; white-space:nowrap;">${k}</td><td style="padding:3px 0; font-size:14px; font-weight:700; color:#14181b;">${v}</td></tr>`).join("")}</table>`;
}

/** Boxed callout, e.g. return reminders. */
export function emailCallout(html: string): string {
  return `<div style="margin:0 0 18px; padding:12px 14px; background:#e9e5d0; border-left:4px solid #ff5500; font-size:14px; line-height:1.5; color:#14181b;">${html}</div>`;
}
