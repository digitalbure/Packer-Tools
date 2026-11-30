/** Branded email layout: hosted logo, real version, escaping. Pure functions, no emulator needed. */
import { emailTable, emailFacts, emailCallout, brandedEmail, emailLogoUrl, appVersion, emailParagraph, EMAIL_LOGO_URL } from "../server/emailBrand";
import fs from "fs";

let pass = 0, failed = 0;
const check = (name: string, cond: boolean, extra = "") => { cond ? pass++ : failed++; console.log(`${cond ? "PASS" : "FAIL"}  ${name}${cond ? "" : "  <- " + extra}`); };

check("falls back to the hosted logo when none is set", emailLogoUrl(undefined) === EMAIL_LOGO_URL);
check("data: logos are rejected (mail clients block them)", emailLogoUrl("data:image/png;base64,AAAA") === EMAIL_LOGO_URL);
check("http (non-https) logos are rejected", emailLogoUrl("http://x.test/a.png") === EMAIL_LOGO_URL);
check("the old stock-photo placeholder is rejected", emailLogoUrl("https://images.unsplash.com/photo-1?q=80") === EMAIL_LOGO_URL);
check("a custom https logo is kept", emailLogoUrl("https://cdn.example.com/logo.png") === "https://cdn.example.com/logo.png");
check("version matches package.json", appVersion() === JSON.parse(fs.readFileSync("package.json", "utf8")).version, appVersion());

const html = brandedEmail({ label: "Test", heading: "Hi <b>x</b>", bodyHtml: emailParagraph("ok"), cta: { text: "Go", href: "https://packer.tools/a?b=1&c=2" }, companyName: 'A"B', accent: "javascript:1" });
check("heading is escaped", html.includes("Hi &lt;b&gt;x&lt;/b&gt;") && !html.includes("<b>x</b>"));
check("company name is escaped", html.includes("A&quot;B") && !html.includes('alt="A"B"'));
check("a bad accent falls back to hazard orange", html.includes("#ff5500") && !html.includes("javascript:1"));
check("uses the hosted logo image", html.includes(`src="${EMAIL_LOGO_URL}"`));
check("button link is escaped and present", html.includes('href="https://packer.tools/a?b=1&amp;c=2"'));
check("no data: or stock-photo images", !/src="data:/.test(html) && !html.includes("unsplash"));

const tbl = emailTable(["Item", "Tag"], [["<strong>Cam</strong>", "CAM-014"]], ["l", "r"]);
check("table renders head and rows", tbl.includes("Item") && tbl.includes("CAM-014") && tbl.includes("text-align:right"));
check("facts and callout render", emailFacts([["From", "A"]]).includes("From") && emailCallout("Return it").includes("Return it"));
console.log(`\n${pass} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
