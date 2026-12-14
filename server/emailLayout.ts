import { SITE_HOST } from "@/components/siteAddress";

/* The one look of every email Dukkan sends (owner, 2026-12-14: "make sample emails, with a nice design"). Sending lives
   in server/email.ts; this file only turns an email into its HTML and its plain-text copy. It is kept apart, with no
   database or server imports, so scripts/email-samples.mjs can draw the very same emails for the owner's preview page.

   What an email looks like, top to bottom, on Dukkan's Espresso palette (light only: there is no dark mode):
   - the header: Dukkan's logo (the chamfered «D», public/brand/dukkan-email-logo.png) and its name; a store's own
     email to its customers (a campaign, an order step, a cart reminder, back in stock) shows the store's name instead;
   - a white card with a thin orange line on top: the heading, a one-time code shown large when there is one, the text
     (a paragraph per line), a small details box when there are facts to read at a glance (an order's number, an amount),
     and at most one orange button;
   - the footer: who sent it and why the reader got it, a way to stop them only on campaigns (a store's, or Dukkan's
     own to merchants: the caller passes `foot.link`), and the site's address.

   Mail apps are old-fashioned: the layout is tables with every style inline, 600px wide at most, and it shrinks on a
   phone. Arabic reads right to left (dir="rtl"), English left to right. Gmail and Outlook don't show SVG, so the logo is
   a small PNG at an absolute address on Dukkan's own site (SITE_HOST, the same setting every other link uses). */

export type EmailLang = "ar" | "en";
type Button = { label: string; url: string };
/** One fact in the details box: "Order" → "#1042" */
export type EmailDetail = { label: string; value: string };

export type Email = {
  to: string | string[];
  subject: string;
  /* the message, a paragraph per line */
  text: string;
  lang: EmailLang;
  /* a short title at the top of the card */
  heading?: string;
  /* a one-time code, shown large on its own */
  code?: string;
  /* facts read at a glance, in a small box under the text (an order's number and total, an amount) */
  details?: EmailDetail[];
  /* one button, to where the email asks the reader to go (an https address on Dukkan's site) */
  button?: Button;
  /* a two-language email (emailWords.ts bothLangs): each language in its own block with its own reading direction,
     Arabic first. heading/text/button above are then only a fallback. */
  parts?: EmailPart[];
  /* the help line under the email: "dashboard" (a signed-in merchant: use Support), else only "replies aren't read" */
  help?: "dashboard";
  /* a store's own email to its customers (a campaign, server/campaigns.ts): the store's name as the sender's name and on
     top of the email instead of Dukkan's, its own line under the email instead of Dukkan's (why it came, with the link
     that stops them), and mail headers (List-Unsubscribe, so mail apps offer their own "Unsubscribe") */
  sender?: string;
  foot?: { lang: EmailLang; text: string; link?: Button };
  headers?: Record<string, string>;
  /* a store's campaign whose opens are counted: the address of its invisible 1×1 picture (an https address on Dukkan's
     site, server/campaigns.ts; Dukkan's own campaigns to merchants too, server/merchantCampaigns.ts) */
  pixel?: string;
};

export type EmailPart = { lang: EmailLang; heading: string; text: string; button?: Button; details?: EmailDetail[] };

/* Espresso (components: globals.css tokens; the owner's Dukkan-Colorings palette) */
const PAGE = "#F8F5EF";
const CARD = "#FFFFFF";
const INK = "#1B120C";
const MUTED = "#6B5D52";
const LINE = "#E3D9CC";
const ORANGE = "#E67726";
const PALE = "#FBD9BF";
/* the code box: a lighter wash of the pale orange, so the digits stand out */
const PALE_SOFT = "#FEF3EA";

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Tahoma,Arial,sans-serif";
const MONO = "'SFMono-Regular',Menlo,Consolas,'Courier New',monospace";

/** The logo's address: a 96px PNG drawn at 36px, sharp on phone screens */
export const EMAIL_LOGO_URL = `https://${SITE_HOST}/brand/dukkan-email-logo.png`;

const NAME = { ar: "دكان", en: "Dukkan" };
const FOOT = {
  ar: {
    sent: "أُرسلت هذه الرسالة من دكان، ولا يُستقبل الرد عليها.",
    why: "وصلتك لأن لديك متجرًا على دكان.",
    help: "للمساعدة استخدم صفحة الدعم في لوحة التحكم.",
  },
  en: {
    sent: "Sent by Dukkan. Replies to this email aren't read.",
    why: "You got it because you have a store on Dukkan.",
    help: "For help, use Support in your dashboard.",
  },
};
/* a merchant's notice says why it came and where to get help; a code says only who sent it */
const footLine = (lang: EmailLang, help: Email["help"]) => (help === "dashboard" ? `${FOOT[lang].sent} ${FOOT[lang].why} ${FOOT[lang].help}` : FOOT[lang].sent);

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Only an https address on Dukkan's own site becomes a button or a link: an email can't be made to point elsewhere */
export const safeUrl = (u: string) => {
  try {
    const url = new URL(u);
    return url.protocol === "https:" && url.host === SITE_HOST ? url.toString() : null;
  } catch {
    return null;
  }
};

const dirOf = (lang: EmailLang) => (lang === "ar" ? "rtl" : "ltr");
const startOf = (lang: EmailLang) => (lang === "ar" ? "right" : "left");
const endOf = (lang: EmailLang) => (lang === "ar" ? "left" : "right");

/* the details box: a row per fact, its name on the reading side and its value across from it */
function detailsBox(lang: EmailLang, details: EmailDetail[]): string {
  const rows = details
    .filter((d) => d.label.trim() || d.value.trim())
    .map(
      (d, n) => `<tr>
<td dir="${dirOf(lang)}" style="padding:10px 16px;${n ? `border-top:1px solid ${LINE};` : ""}font-family:${FONT};font-size:14px;line-height:1.5;color:${MUTED};text-align:${startOf(lang)}">${escapeHtml(d.label)}</td>
<td dir="${dirOf(lang)}" style="padding:10px 16px;${n ? `border-top:1px solid ${LINE};` : ""}font-family:${FONT};font-size:14px;line-height:1.5;font-weight:700;color:${INK};text-align:${endOf(lang)}">${escapeHtml(d.value)}</td>
</tr>`,
    )
    .join("");
  if (!rows) return "";
  return `<table role="presentation" dir="${dirOf(lang)}" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 22px;border-collapse:separate;background:${PAGE};border:1px solid ${LINE};border-radius:12px">${rows}</table>`;
}

/* the one button: a table cell painted orange around the link, so Outlook (which ignores a link's padding) draws it too */
function buttonOf(lang: EmailLang, button: Button | undefined): string {
  const url = button ? safeUrl(button.url) : null;
  if (!button || !url) return "";
  return `<table role="presentation" dir="${dirOf(lang)}" cellpadding="0" cellspacing="0" align="${startOf(lang)}" style="margin:8px 0 4px"><tr>
<td bgcolor="${ORANGE}" style="border-radius:10px;background:${ORANGE}">
<a href="${escapeHtml(url)}" target="_blank" style="display:inline-block;padding:13px 26px;border-radius:10px;font-family:${FONT};font-size:15px;font-weight:700;line-height:1.2;color:#FFFFFF;text-decoration:none">${escapeHtml(button.label)}</a>
</td></tr></table>`;
}

/* one language's block: its heading, the code, its paragraphs, its details and its button, in its own direction */
function blockOf(lang: EmailLang, heading: string | undefined, text: string, button: Button | undefined, code?: string, details?: EmailDetail[]): string {
  const dir = dirOf(lang);
  const align = startOf(lang);
  const h = heading
    ? `<h1 dir="${dir}" style="margin:0 0 16px;font-family:${FONT};font-size:22px;line-height:1.4;font-weight:800;color:${INK};text-align:${align}">${escapeHtml(heading)}</h1>`
    : "";
  const codeBox = code
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 22px"><tr>
<td align="center" dir="ltr" bgcolor="${PALE_SOFT}" style="padding:18px 8px;border:1px solid ${PALE};border-radius:12px;background:${PALE_SOFT}">
<span dir="ltr" style="font-family:${MONO};font-size:34px;font-weight:700;letter-spacing:10px;padding-left:10px;color:${INK}">${escapeHtml(code)}</span>
</td></tr></table>`
    : "";
  const lines = text
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => `<p dir="${dir}" style="margin:0 0 14px;font-family:${FONT};font-size:15px;line-height:1.75;color:${INK};text-align:${align}">${escapeHtml(l)}</p>`)
    .join("");
  const box = details?.length ? detailsBox(lang, details) : "";
  return `<div dir="${dir}" lang="${lang}" style="text-align:${align}">${h}${codeBox}${lines}${box}${buttonOf(lang, button)}</div>`;
}

/* the header: Dukkan's logo and name, or a store's name on its own emails */
function headerOf(lang: EmailLang, sender: string | undefined, both: boolean): string {
  const dir = dirOf(lang);
  if (sender)
    return `<td dir="${dir}" style="padding:0 4px 18px;font-family:${FONT};font-size:19px;font-weight:800;line-height:1.3;color:${INK};text-align:${startOf(lang)}">${escapeHtml(sender)}</td>`;
  const name = both ? `${NAME.ar} · ${NAME.en}` : NAME[lang];
  return `<td dir="${dir}" style="padding:0 4px 18px;text-align:${startOf(lang)}">
<table role="presentation" dir="${dir}" cellpadding="0" cellspacing="0" align="${startOf(lang)}"><tr>
<td style="padding:0;vertical-align:middle"><img src="${escapeHtml(EMAIL_LOGO_URL)}" width="36" height="36" alt="${escapeHtml(name)}" style="display:block;width:36px;height:36px;border:0;border-radius:9px"></td>
<td dir="${dir}" style="padding:0 10px;vertical-align:middle;font-family:${FONT};font-size:19px;font-weight:800;line-height:1;color:${INK}">${escapeHtml(name)}</td>
</tr></table></td>`;
}

/** The email's HTML (see the top of this file). A two-language email shows each language in its own block. */
export function htmlOf(e: Omit<Email, "to">): string {
  const parts = e.parts?.length ? e.parts : null;
  const langs: EmailLang[] = parts ? parts.map((x) => x.lang) : [e.lang];
  const first = langs[0];
  const rule = `<div style="height:1px;line-height:1px;font-size:1px;background:${LINE};margin:26px 0">&nbsp;</div>`;
  const body = parts
    ? parts.map((x, n) => (n ? rule : "") + blockOf(x.lang, x.heading, x.text, x.button, n === 0 ? e.code : undefined, x.details)).join("")
    : blockOf(e.lang, e.heading, e.text, e.button, e.code, e.details);

  const footP = (l: EmailLang, inner: string) =>
    `<p dir="${dirOf(l)}" style="margin:0 0 8px;font-family:${FONT};font-size:12px;line-height:1.7;color:${MUTED};text-align:${startOf(l)}">${inner}</p>`;
  const own = e.foot;
  const ownUrl = own?.link ? safeUrl(own.link.url) : null;
  const foot = own
    ? footP(own.lang, escapeHtml(own.text)) +
      (own.link && ownUrl ? footP(own.lang, `<a href="${escapeHtml(ownUrl)}" target="_blank" style="color:${MUTED};text-decoration:underline">${escapeHtml(own.link.label)}</a>`) : "")
    : langs.map((l) => footP(l, escapeHtml(footLine(l, e.help)))).join("");
  const site = `<p dir="ltr" style="margin:6px 0 0;font-family:${FONT};font-size:12px;line-height:1.6;color:${MUTED};text-align:${startOf(first)}"><a href="https://${escapeHtml(SITE_HOST)}" target="_blank" style="color:${MUTED};text-decoration:none">${escapeHtml(SITE_HOST)}</a></p>`;

  /* the line mail apps show next to the subject in the inbox: the text's first paragraph */
  const preview = (parts ? parts[0].text : e.text).split("\n").find((l) => l.trim()) ?? "";
  const pixelUrl = e.pixel ? safeUrl(e.pixel) : null;
  const pixel = pixelUrl ? `<img src="${escapeHtml(pixelUrl)}" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0;margin:0;padding:0">` : "";
  const dir = dirOf(first);

  return `<!doctype html>
<html lang="${first}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${escapeHtml(e.subject)}</title>
<style>@media (max-width:620px){.dk-card{padding:26px 20px!important}.dk-wrap{padding:20px 10px!important}}</style></head>
<body style="margin:0;padding:0;background:${PAGE};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all">${escapeHtml(preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${PAGE}" style="background:${PAGE}"><tr><td class="dk-wrap" align="center" style="padding:32px 16px">
<table role="presentation" dir="${dir}" align="center" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;margin:0 auto">
<tr>${headerOf(first, e.sender, !!parts && langs.length > 1)}</tr>
<tr><td bgcolor="${CARD}" style="background:${CARD};border:1px solid ${LINE};border-radius:16px;overflow:hidden">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td height="4" bgcolor="${ORANGE}" style="height:4px;line-height:4px;font-size:4px;background:${ORANGE}">&nbsp;</td></tr>
<tr><td class="dk-card" style="padding:34px 32px 30px">${body}</td></tr></table>
</td></tr>
<tr><td style="padding:20px 6px 0">${foot}${site}</td></tr>
</table></td></tr></table>${pixel}</body></html>`;
}

/** The plain-text copy: per language its heading, the code, its text, its details and its button's address; then the
    footer */
export function textOf(e: Omit<Email, "to">): string {
  const parts: EmailPart[] = e.parts?.length ? e.parts : [{ lang: e.lang, heading: e.heading ?? "", text: e.text, button: e.button, details: e.details }];
  const blocks = parts.map((x, n) =>
    [
      x.heading,
      n === 0 ? e.code : null,
      x.text,
      x.details?.length ? x.details.map((d) => `${d.label}: ${d.value}`).join("\n") : null,
      x.button && safeUrl(x.button.url) ? `${x.button.label}: ${safeUrl(x.button.url)}` : null,
    ]
      .filter(Boolean)
      .join("\n\n"),
  );
  const own = e.foot;
  const ownUrl = own?.link ? safeUrl(own.link.url) : null;
  const foot = own ? [own.text, own.link && ownUrl ? `${own.link.label}: ${ownUrl}` : null].filter(Boolean).join("\n") : parts.map((x) => footLine(x.lang, e.help)).join("\n");
  return [...blocks, foot, SITE_HOST].join("\n\n—\n\n");
}
