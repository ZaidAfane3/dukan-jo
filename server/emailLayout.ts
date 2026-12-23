import { isStoreAddress } from "@/components/safe";
import { inLang } from "@/components/site/sitePages";
import { SITE_HOST } from "@/components/siteAddress";

/* The one look of every email Bastah sends (owner, 2026-12-14: "make sample emails, with a nice design"; then the same
   day: "on top right, the bottom-left part of the D of Bastah, and bottom left, the upper-right part of the D ... with
   some creative touch, a different font, and the title different, and with some footer: 'if you need any help don't
   hesitate'"). Sending lives in server/email.ts; this file only turns an email into its HTML and its plain-text copy. It
   is kept apart, with no database or server imports, so scripts/email-samples.mjs can draw the very same emails for the
   owner's preview page.

   What an email looks like, top to bottom, on Bastah's purple palette (light only: there is no dark mode):
   - the header: Bastah's full logo on light (public/brand/bastah-email-logo.png, from public/brand/bastah-logo-on-light.svg;
     the name is part of the artwork, never typed beside it); Diwan's emails to its team show Diwan's logo instead
     (public/diwan/png/diwan-lockup-800.png, 240px wide); a store's own
     email to its customers (a campaign, an order step, a cart reminder, back in stock) shows the store's name instead;
   - a white card with a big cropped piece of the B mark in two opposite corners (public/brand/bastah-email-corner-*.png,
     drawn by scripts/email-corners.mjs): the B's bottom-left part in the top corner at the end of the reading line, its
     upper-right part in the bottom corner at the start, so an Arabic email has them mirrored. Inside it: a short Lavender
     line and the heading in Readex Pro (the site's own heading font), a one-time code shown large when there is one,
     the text (a paragraph per line), a small details box when there are facts to read at a glance (an order's number,
     an amount), an order's paper receipt when the email is about an order (receiptBox: its number and date, each
     product with its picture, quantity and price, the totals and how it is paid), and at most one Lavender button;
   - at the card's foot, beside the lower corner piece, a friendly help line ("Need any help? Don't hesitate to reach
     out") with where to reach someone: Support for a signed-in merchant, Bastah's contact page for anyone else, the
     store's own page for a store's email when the sender gave it (`contact`), and no link for Diwan's team (they ask an
     owner);
   - under the card: who sent it and why the reader got it, a way to stop them only on campaigns (a store's, or Bastah's
     own to merchants: the caller passes `foot.link`), and the site's address;
   - at the very bottom, centred: a small B mark and «مدعوم من بسطة» / "Powered by Bastah" in muted text, linking to Bastah's
     website (owner, 15 Dec 2026). On every email, a store's own emails to its customers too.

   The one exception is a store's cart reminder (`cart`; owner's spec, 22 Dec 2026), which has its own look: cartHtmlOf.

   Mail apps are old-fashioned: the layout is tables with every style inline, 600px wide at most, and it shrinks on a
   phone. Arabic reads right to left (dir="rtl"), English left to right. Gmail and Outlook don't show SVG, so the logo
   and the corner pieces are small PNGs at an absolute address on Bastah's own site (SITE_HOST, the same setting every
   other link uses). Many mail apps (Gmail, Outlook) also ignore web fonts: the heading then falls back to Segoe UI or
   Tahoma, which still read well in both languages. */

export type EmailLang = "ar" | "en";
type Button = { label: string; url: string };
/** One fact in the details box: "Order" → "#1042". `long`: a text of several lines (a visitor's message), shown under its
    name across the whole box, line by line, instead of beside it */
export type EmailDetail = { label: string; value: string; long?: boolean };

/** One line of a receipt's sums: what it is ("Delivery fee"), an optional small line under it (the discount's code),
    and its amount */
export type ReceiptRow = { label: string; note?: string; value: string };
/** One product on a receipt: its name, a small grey line (its size), how many, its line price (none on the short
    receipt), its picture (an https address on Bastah's own site; anything else is not shown) and the letter its tile
    shows when it has no picture */
export type ReceiptItem = { name: string; note?: string; qty: number; price?: string; image?: string; initial: string };
/** An order written out as a paper receipt (an order's emails: server/emailWords.ts orderReceipt): the store's name as
    its letterhead, the receipt's title and facts (number, date, where it goes), the products, the sums, the total, and
    how it is paid, as a plain line */
export type EmailReceipt = {
  store: string;
  title: string;
  facts: EmailDetail[];
  items: ReceiptItem[];
  /* the products past the most a receipt names, on one line ("3 more products") */
  more?: ReceiptRow;
  sums: ReceiptRow[];
  total: ReceiptRow;
  /* `logo`: the way to pay's own logo (PAY_LOGOS), drawn after `value`; `alt` names it (the plain-text copy too) */
  stamp?: { label: string; value: string; logo?: PayLogo };
};

/** A cart reminder's sentences, each kept apart so the email can put it next to what it talks about (cartHtmlOf):
    `message` the merchant's own words, a paragraph each (none when he wrote none); `waiting` "your products are still
    waiting"; `code` his discount code, its name and the sentence about it; `note` the small line under the button.
    The same sentences are in the email's `text`, which the plain-text copy uses. */
export type EmailCart = { message: string[]; waiting: string; code?: { label: string; text: string; value: string }; note: string };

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
  /* an order written out in full (its number and date, each product, the totals and the payment), under the text */
  receipt?: EmailReceipt;
  /* a store's cart reminder: drawn with its own look (cartHtmlOf), its products and total read from `receipt` */
  cart?: EmailCart;
  /* one button, to where the email asks the reader to go (an https address on Bastah's site) */
  button?: Button;
  /* a two-language email (emailWords.ts bothLangs): each language in its own block with its own reading direction,
     Arabic first. heading/text/button above are then only a fallback. */
  parts?: EmailPart[];
  /* who the reader can turn to for help (the help line at the card's foot): "dashboard" a signed-in merchant (Support),
     "staff" Diwan's team (an owner on the team, no link); none: Bastah's contact page. A store's email (`sender`) always
     points to the store instead. */
  help?: "dashboard" | "staff";
  /* a store's email: the store's own page on Bastah (its contact details are in its footer), linked from the help line.
     Only when the sender has it at hand; without it the help line names the store and has no link. */
  contact?: string;
  /* a store's own email to its customers (a campaign, server/campaigns.ts): the store's name as the sender's name and on
     top of the email instead of Bastah's, its own line under the email instead of Bastah's (why it came, with the link
     that stops them), and mail headers (List-Unsubscribe and List-Unsubscribe-Post, so mail apps offer their own one-click
     "Unsubscribe") */
  sender?: string;
  foot?: { lang: EmailLang; text: string; link?: Button };
  headers?: Record<string, string>;
  /* a store's campaign whose opens are counted: the address of its invisible 1×1 picture (an https address on Bastah's
     site, server/campaigns.ts; Bastah's own campaigns to merchants too, server/merchantCampaigns.ts) */
  pixel?: string;
};

export type EmailPart = { lang: EmailLang; heading: string; text: string; button?: Button; details?: EmailDetail[]; receipt?: EmailReceipt };

/* Bastah's purple palette (the same colours as the tokens in app/globals.css). Email HTML can't read CSS variables, so the
   palette's hex values live here, once. */
const PAGE = "#F5F4F6"; // Neutral
const CARD = "#FFFFFF";
const INK = "#1F0433"; // Dark
const MUTED = "#6A5C78"; // Muted text
const LINE = "#D9D2DF"; // Line
/* the brand fill (the button, the short strokes): Lavender, always with Dark words on it, never white */
const LAVENDER = "#AE72FF";
/* the brand colour as words on white (links, a letter on a pale tile): Purple text */
const PURPLE = "#6D33D6";
const PALE = "#DCC6FF"; // Lavender tint
/* the code box: a lighter wash of the Lavender tint, so the digits stand out */
const PALE_SOFT = "#F3ECFF"; // Lavender wash

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Tahoma,Arial,sans-serif";
/* the headings, the button and the help line: Readex Pro where the mail app loads web fonts (Apple Mail, iOS), else
   Segoe UI (Windows) or Tahoma, both of which draw Arabic well */
const DISPLAY = "'Readex Pro','Segoe UI',Tahoma,Arial,sans-serif";
const DISPLAY_LINK = "https://fonts.googleapis.com/css2?family=Readex+Pro:wght@400;600;700&display=swap";
const MONO = "'SFMono-Regular',Menlo,Consolas,'Courier New',monospace";

/** Where the email's pictures live: Bastah's own site (public/brand/). The preview swaps this for its local copies. */
export const EMAIL_BRAND_URL = `https://${SITE_HOST}/brand/`;
/** The logos of the ways to pay an email shows (public/logos), with the size they are drawn at. The way to pay is always
    its logo (owner, 22 Dec 2026); cash has none and stays words. */
export type PayLogo = { url: string; w: number; h: number; alt: string };
export const PAY_LOGOS: Record<"cliq" | "card", PayLogo> = {
  cliq: { url: `https://${SITE_HOST}/logos/cliq-tight.png`, w: 45, h: 20, alt: "CliQ" },
  card: { url: `https://${SITE_HOST}/logos/visa.png`, w: 49, h: 16, alt: "Visa" },
};
/** The logo's address: Bastah's full logo on light (scripts/email-logo.mjs), a 303×168 PNG drawn at 101×56, sharp on phone screens */
export const EMAIL_LOGO_URL = `${EMAIL_BRAND_URL}bastah-email-logo.png`;
/** Bastah's B alone in Purple (scripts/email-logo.mjs), a 42×42 PNG drawn at 14×14 beside "Powered by Bastah" (too small for the name) */
export const EMAIL_MARK_URL = `${EMAIL_BRAND_URL}bastah-email-b.png`;
/** The cart reminder's picture on top (the owner's file), a 1200×600 JPG drawn up to 600 wide */
export const EMAIL_CART_BASKET_URL = `${EMAIL_BRAND_URL}cart-email-basket.jpg`;
/** Bastah's B alone in Lavender (scripts/email-logo.mjs), a 60×60 PNG drawn at 30×30 under the cart reminder's card */
export const EMAIL_CART_MARK_URL = `${EMAIL_BRAND_URL}bastah-email-b-lavender.png`;
/** Where Diwan's pictures live (public/diwan/png, the owner's files as they came). The preview swaps this too. */
export const EMAIL_DIWAN_URL = `https://${SITE_HOST}/diwan/png/`;
/** Diwan's logo for the emails Diwan sends its team (help "staff": sign-in codes, email changes, staff changes): the
    symbol beside «ديوان» and "Diwan", an 800×309 PNG with a clear background, drawn 240px wide (owner's spec, 18 Dec 2026) */
export const EMAIL_DIWAN_LOGO_URL = `${EMAIL_DIWAN_URL}diwan-lockup-800.png`;
/* the corner pieces: 240px PNGs drawn at 120px (76px on a phone); "-rtl" is the mirrored pair for Arabic */
const CORNER = 120;
const cornerUrl = (where: "top" | "bottom", lang: EmailLang) => `${EMAIL_BRAND_URL}bastah-email-corner-${where}${lang === "ar" ? "-rtl" : ""}.png`;

const NAME = { ar: "بسطة", en: "Bastah" };
const FOOT = {
  ar: {
    sent: "أُرسلت هذه الرسالة من بسطة، ولا يُستقبل الرد عليها.",
    why: "وصلتك لأن لديك متجرًا على بسطة.",
  },
  en: {
    sent: "Sent by Bastah. Replies to this email aren't read.",
    why: "You got it because you have a store on Bastah.",
  },
};
/* the centred line at the very bottom of every email (owner, 15 Dec 2026), stores' own emails too */
const POWERED = { ar: "مدعوم من بسطة", en: "Powered by Bastah" };
/* Bastah's website in the email's language (the English pages are under /en); both languages: the main page */
const poweredUrl = (langs: EmailLang[]) => `https://${SITE_HOST}${langs.length === 1 && langs[0] === "en" ? "/en" : ""}`;
const poweredWords = (langs: EmailLang[]) => langs.map((l) => POWERED[l]).filter((x, i, a) => a.indexOf(x) === i).join(" · ");

/* a merchant's notice says why it came; a code says only who sent it (where to get help is the help line's job) */
const footLine = (lang: EmailLang, help: Email["help"]) => (help === "dashboard" ? `${FOOT[lang].sent} ${FOOT[lang].why}` : FOOT[lang].sent);

/* the help line at the card's foot (owner: "if you need any help don't hesitate"), the same promise in both languages */
const HELP = {
  ar: {
    title: "تحتاج مساعدة؟",
    us: "لا تتردد في التواصل معنا، فريق بسطة هنا ليساعدك.",
    staff: "لا تتردد في سؤال أحد المالكين في فريق ديوان.",
    store: (store: string) => `لا تتردد في التواصل مع «${store}».`,
    support: "افتح صفحة الدعم",
    contact: "تواصل معنا",
    storeLink: "تواصل مع المتجر",
    report: "تريد الإبلاغ عن هذا المتجر؟",
    reportLink: "تواصل مع دعم بسطة",
  },
  en: {
    title: "Need any help?",
    us: "Don't hesitate to reach out: Bastah's team is here to help.",
    staff: "Don't hesitate to ask an owner on your Diwan team.",
    store: (store: string) => `Don't hesitate to reach out to ${store}.`,
    support: "Open Support",
    contact: "Contact us",
    storeLink: "Contact the store",
    report: "Want to report this store?",
    reportLink: "Contact Bastah support",
  },
};
/* the help line's words and link for this email in one language (see `help` and `contact` on Email) */
function helpOf(lang: EmailLang, e: Pick<Email, "help" | "contact" | "sender">): { title: string; text: string; link: Button | null; report?: { text: string; link: Button } } {
  const w = HELP[lang];
  const site = (p: string) => `https://${SITE_HOST}${p}`;
  if (e.sender) {
    const url = e.contact ? linkIn(e.contact, lang) : null;
    /* a store's own email also says where to report the store to Bastah (owner, 15 Dec 2026) */
    const report = { text: w.report, link: { label: w.reportLink, url: site(inLang("/contact", lang)) } };
    return { title: w.title, text: w.store(e.sender), link: url ? { label: w.storeLink, url } : null, report };
  }
  if (e.help === "staff") return { title: w.title, text: w.staff, link: null };
  if (e.help === "dashboard") return { title: w.title, text: w.us, link: { label: w.support, url: site("/support") } };
  return { title: w.title, text: w.us, link: { label: w.contact, url: site(inLang("/contact", lang)) } };
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Only an https address on Bastah's own site becomes a button or a link: an email can't be made to point elsewhere */
export const safeUrl = (u: string) => {
  try {
    const url = new URL(u);
    return url.protocol === "https:" && url.host === SITE_HOST ? url.toString() : null;
  } catch {
    return null;
  }
};

/** safeUrl, and a store's own page opens in the email's language: without ?lang= a store opens in Arabic for whoever has
    no choice saved in that browser (a mail app's own browser has none). A store in one language ignores it. */
const linkIn = (u: string, lang: EmailLang): string | null => {
  const safe = safeUrl(u);
  if (!safe || lang !== "en") return safe;
  const url = new URL(safe);
  if (isStoreAddress(url.pathname) && !url.searchParams.has("lang")) url.searchParams.set("lang", "en");
  return url.toString();
};

const dirOf = (lang: EmailLang) => (lang === "ar" ? "rtl" : "ltr");
const startOf = (lang: EmailLang) => (lang === "ar" ? "right" : "left");
const endOf = (lang: EmailLang) => (lang === "ar" ? "left" : "right");
/* padding given by reading side (start/end), turned into CSS's left/right for this language; sideClass names the class
   (dk-l or dk-r) the phone rule uses to narrow that side's 32px */
const padOf = (lang: EmailLang, top: number, start: number, bottom: number, end: number) =>
  lang === "ar" ? `padding:${top}px ${start}px ${bottom}px ${end}px` : `padding:${top}px ${end}px ${bottom}px ${start}px`;
const sideClass = (lang: EmailLang, side: "start" | "end") => ((side === "start") === (lang === "ar") ? "dk-r" : "dk-l");

/* the short line above a heading: a stroke of Lavender and a dot of Lavender tint, a quiet echo of the corner pieces */
const eyebrow = `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 14px"><tr>
<td width="28" height="4" bgcolor="${LAVENDER}" style="width:28px;height:4px;font-size:0;line-height:0;background:${LAVENDER};border-radius:2px">&nbsp;</td>
<td width="5" style="width:5px;font-size:0;line-height:0">&nbsp;</td>
<td width="8" height="4" bgcolor="${PALE}" style="width:8px;height:4px;font-size:0;line-height:0;background:${PALE};border-radius:2px">&nbsp;</td>
</tr></table>`;

/* a heading in the display font. Letters are spaced a touch tighter in English only: spacing would pull Arabic's joined
   letters apart. */
function headingOf(lang: EmailLang, heading: string, size: number): string {
  const tight = lang === "en" ? "letter-spacing:-0.3px;" : "";
  return `<h1 dir="${dirOf(lang)}" style="margin:0;font-family:${DISPLAY};font-size:${size}px;line-height:1.35;font-weight:700;${tight}color:${INK};text-align:${startOf(lang)}">${escapeHtml(heading)}</h1>`;
}

/* the details box: a row per fact, its name on the reading side and its value across from it */
function detailsBox(lang: EmailLang, details: EmailDetail[]): string {
  const rows = details
    .filter((d) => d.label.trim() || d.value.trim())
    .map((d, n) =>
      d.long
        ? `<tr>
<td colspan="2" dir="${dirOf(lang)}" style="padding:10px 16px;${n ? `border-top:1px solid ${LINE};` : ""}font-family:${FONT};font-size:14px;line-height:1.5;color:${MUTED};text-align:${startOf(lang)}">${escapeHtml(d.label)}<div dir="auto" style="margin-top:6px;white-space:pre-line;color:${INK};text-align:${startOf(lang)}">${escapeHtml(d.value)}</div></td>
</tr>`
        : `<tr>
<td dir="${dirOf(lang)}" style="padding:10px 16px;${n ? `border-top:1px solid ${LINE};` : ""}font-family:${FONT};font-size:14px;line-height:1.5;color:${MUTED};text-align:${startOf(lang)}">${escapeHtml(d.label)}</td>
<td dir="${dirOf(lang)}" style="padding:10px 16px;${n ? `border-top:1px solid ${LINE};` : ""}font-family:${FONT};font-size:14px;line-height:1.5;font-weight:700;color:${INK};text-align:${endOf(lang)}">${escapeHtml(d.value)}</td>
</tr>`,
    )
    .join("");
  if (!rows) return "";
  return `<table role="presentation" dir="${dirOf(lang)}" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 22px;border-collapse:separate;background:${PAGE};border:1px solid ${LINE};border-radius:12px">${rows}</table>`;
}

/* The receipt (the owner picked the paper receipt on 2026-12-14, then asked for product pictures, no dotted leaders
   and "more touch"): a slip narrower than the card, on paper with a faint grain, torn zig-zag at both ends (PNGs:
   scripts/email-receipt-edges.mjs). On it: the store's name as a letterhead with a short Lavender rule; the order's
   facts; each product with its picture (or a pale tile with its first letter), its name, its size, a small "×2" and
   its price; the sums over a faint B mark; the total, larger, in the display font; and how it is paid as a plain line under it. Mail apps that show no background pictures
   (Outlook on Windows) draw the plain paper colour. */
const PAPER = "#F3ECFF"; // Lavender wash (was the warm cream #FBF7F1, owner 16 Dec: "doesn't fit the new colouring")
const SLIP_W = 460;
const THUMB = 48;
const brand = (f: string) => `${EMAIL_BRAND_URL}bastah-email-receipt-${f}.png`;
const edgeImg = (where: "top" | "bottom") =>
  `<img src="${escapeHtml(brand(where))}" width="${SLIP_W}" height="12" alt="" style="display:block;width:100%;max-width:${SLIP_W}px;height:12px;border:0">`;
const dashed = (pad = "14px 0") => `<div style="margin:${pad};height:0;line-height:0;font-size:0;border-top:1px dashed #DCC6FF">&nbsp;</div>`;

/* a product's picture, or its tile: a picture that fails to load shows the tile's colour and its letter (the alt) */
function thumbOf(it: ReceiptItem): string {
  const url = it.image ? safeUrl(it.image) : null;
  const tile = `width:${THUMB}px;height:${THUMB}px;border-radius:10px;background:${PALE_SOFT};border:1px solid ${PALE}`;
  if (url)
    return `<img src="${escapeHtml(url)}" width="${THUMB}" height="${THUMB}" alt="${escapeHtml(it.initial)}" style="display:block;${tile};object-fit:cover;font-family:${DISPLAY};font-size:18px;font-weight:700;line-height:${THUMB}px;text-align:center;color:${PURPLE}">`;
  return `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="${THUMB}" height="${THUMB}" align="center" valign="middle" bgcolor="${PALE_SOFT}" style="${tile};font-family:${DISPLAY};font-size:19px;font-weight:700;line-height:1;color:${PURPLE};text-align:center;vertical-align:middle">${escapeHtml(it.initial)}</td></tr></table>`;
}

function receiptBox(lang: EmailLang, r: EmailReceipt): string {
  const dir = dirOf(lang);
  const start = startOf(lang);
  const end = endOf(lang);
  const td = (side: string, style: string, inner: string) => `<td dir="${dir}" style="padding:4px 0;font-family:${FONT};text-align:${side};${style}">${inner}</td>`;

  const head = `<p style="margin:0;font-family:${DISPLAY};font-size:21px;font-weight:700;line-height:1.3;color:${INK};text-align:center">${escapeHtml(r.store)}</p>
<table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:8px auto 6px"><tr>
<td width="8" height="3" bgcolor="${PALE}" style="width:8px;height:3px;font-size:0;line-height:0;background:${PALE};border-radius:2px">&nbsp;</td><td width="5" style="width:5px;font-size:0">&nbsp;</td>
<td width="28" height="3" bgcolor="${LAVENDER}" style="width:28px;height:3px;font-size:0;line-height:0;background:${LAVENDER};border-radius:2px">&nbsp;</td><td width="5" style="width:5px;font-size:0">&nbsp;</td>
<td width="8" height="3" bgcolor="${PALE}" style="width:8px;height:3px;font-size:0;line-height:0;background:${PALE};border-radius:2px">&nbsp;</td></tr></table>
<p style="margin:0;font-family:${DISPLAY};font-size:11px;font-weight:600;${lang === "en" ? "letter-spacing:3px;text-transform:uppercase;" : ""}color:${MUTED};text-align:center">${escapeHtml(r.title)}</p>`;

  const facts = r.facts.length
    ? `<table role="presentation" dir="${dir}" width="100%" cellpadding="0" cellspacing="0" style="margin-top:14px">${r.facts
        .map((f) => `<tr>${td(start, `font-size:13px;line-height:1.5;color:${MUTED}`, escapeHtml(f.label))}${td(end, `font-size:13px;line-height:1.5;font-weight:700;color:${INK}`, escapeHtml(f.value))}</tr>`)
        .join("")}</table>`
    : "";

  /* "×2" kept left to right, so an Arabic line doesn't turn it into "2×" */
  const pill = (n: number) =>
    `<span dir="ltr" style="display:inline-block;margin-top:5px;padding:1px 8px;border-radius:999px;background:#FFFFFF;border:1px solid ${LINE};font-family:${DISPLAY};font-size:11px;font-weight:700;line-height:1.6;color:${INK}">×${n}</span>`;
  const item = (it: ReceiptItem) => `<tr>
<td width="${THUMB}" valign="top" style="width:${THUMB}px;padding:7px 0;vertical-align:top">${thumbOf(it)}</td>
<td dir="${dir}" valign="top" style="padding:7px 12px;vertical-align:top;font-family:${FONT};text-align:${start}"><span style="font-size:14px;font-weight:700;line-height:1.4;color:${INK}">${escapeHtml(it.name)}</span>${it.note ? `<br><span style="font-size:12px;line-height:1.5;color:${MUTED}">${escapeHtml(it.note)}</span>` : ""}<br>${pill(it.qty)}</td>
<td dir="${dir}" valign="top" style="padding:7px 0;vertical-align:top;font-family:${FONT};font-size:14px;font-weight:700;line-height:1.4;color:${INK};text-align:${end};white-space:nowrap">${escapeHtml(it.price ?? "")}</td></tr>`;
  const more = r.more
    ? `<tr><td colspan="2" dir="${dir}" style="padding:6px 0;font-family:${FONT};font-size:13px;color:${MUTED};text-align:${start}">${escapeHtml(r.more.label)}</td><td dir="${dir}" style="padding:6px 0;font-family:${FONT};font-size:14px;font-weight:700;color:${INK};text-align:${end};white-space:nowrap">${escapeHtml(r.more.value)}</td></tr>`
    : "";
  const items = `<table role="presentation" dir="${dir}" width="100%" cellpadding="0" cellspacing="0">${r.items.map(item).join("")}${more}</table>`;

  const sums = r.sums.length
    ? `<table role="presentation" dir="${dir}" width="100%" cellpadding="0" cellspacing="0">${r.sums
        .map((x) => `<tr>${td(start, `padding-${end}:12px;font-size:14px;line-height:1.5;color:${MUTED};word-break:break-word`, `${escapeHtml(x.label)}${x.note ? `<br><span style="font-size:12px">${escapeHtml(x.note)}</span>` : ""}`)}${td(end, `font-size:14px;line-height:1.5;font-weight:700;color:${INK};white-space:nowrap;vertical-align:top`, escapeHtml(x.value))}</tr>`)
        .join("")}</table>`
    : "";
  const total = `<table role="presentation" dir="${dir}" width="100%" cellpadding="0" cellspacing="0" style="margin-top:${r.sums.length ? 10 : 0}px;border-top:2px solid ${INK}"><tr>
<td dir="${dir}" style="padding:12px 0 4px;font-family:${DISPLAY};font-size:18px;font-weight:700;color:${INK};text-align:${start}">${escapeHtml(r.total.label)}</td>
<td dir="${dir}" style="padding:12px 0 4px;font-family:${DISPLAY};font-size:23px;font-weight:700;color:${INK};text-align:${end};white-space:nowrap">${escapeHtml(r.total.value)}</td></tr></table>`;
  /* how it is paid: a plain line under the total, like the sums above it (owner, 15 Dec 2026: no rubber stamp) */
  const stamp = r.stamp
    ? `<table role="presentation" dir="${dir}" width="100%" cellpadding="0" cellspacing="0" style="margin-top:6px;border-top:1px dashed ${LINE}"><tr>${td(start, `padding-top:10px;font-size:14px;line-height:1.5;color:${MUTED}`, escapeHtml(r.stamp.label))}${td(end, `padding-top:10px;font-size:14px;line-height:1.5;font-weight:700;color:${INK};white-space:nowrap`, stampValue(r.stamp))}</tr></table>`
    : "";
  /* the watermark sits behind the sums and the stamp, at the end of the line; a short receipt (the total alone) has no
     room for it beside the amount */
  const mark = r.sums.length ? `background-image:url('${brand("mark")}');background-repeat:no-repeat;background-position:${end} bottom;background-size:84px 97px` : "";

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 24px"><tr><td align="center">
<table role="presentation" width="${SLIP_W}" cellpadding="0" cellspacing="0" style="width:100%;max-width:${SLIP_W}px;table-layout:fixed;margin:0 auto">
<tr><td style="font-size:0;line-height:0">${edgeImg("top")}</td></tr>
<tr><td class="dk-slip" bgcolor="${PAPER}" style="background-color:${PAPER};background-image:url('${brand("paper")}');padding:10px 26px 20px">
${head}${facts}${dashed()}${items}${r.sums.length ? dashed("10px 0 12px") : `<div style="height:10px;line-height:10px;font-size:0">&nbsp;</div>`}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="${mark}">${sums}${total}${stamp}</td></tr></table>
</td></tr>
<tr><td style="font-size:0;line-height:0">${edgeImg("bottom")}</td></tr>
</table></td></tr></table>`;
}

/* how it is paid: the words, then the way's logo */
const stampValue = (s: NonNullable<EmailReceipt["stamp"]>) =>
  [escapeHtml(s.value), s.logo ? `<img src="${escapeHtml(s.logo.url)}" width="${s.logo.w}" height="${s.logo.h}" alt="${escapeHtml(s.logo.alt)}" style="display:inline-block;width:${s.logo.w}px;height:${s.logo.h}px;border:0;vertical-align:middle">` : ""].filter(Boolean).join("&nbsp; ");

/* the receipt in the plain-text copy */
const receiptText = (r: EmailReceipt) =>
  [
    [r.store, r.title, ...r.facts.map((f) => `${f.label}: ${f.value}`)].join("\n"),
    [...r.items.map((it) => `${it.name}${it.note ? ` (${it.note})` : ""} ×${it.qty}${it.price ? `: ${it.price}` : ""}`), ...(r.more ? [`${r.more.label}: ${r.more.value}`] : [])].join("\n"),
    [...r.sums.map((x) => `${x.label}${x.note ? ` (${x.note})` : ""}: ${x.value}`), `${r.total.label}: ${r.total.value}`, ...(r.stamp ? [`${r.stamp.label}: ${[r.stamp.value, r.stamp.logo?.alt].filter(Boolean).join(" ")}`] : [])].join("\n"),
  ].join("\n\n");

/* the one button: a table cell painted Lavender around the link (its words Dark), so Outlook (which ignores a link's padding) draws it too */
function buttonOf(lang: EmailLang, button: Button | undefined): string {
  const url = button ? linkIn(button.url, lang) : null;
  if (!button || !url) return "";
  return `<table role="presentation" dir="${dirOf(lang)}" cellpadding="0" cellspacing="0" align="${startOf(lang)}" style="margin:8px 0 4px"><tr>
<td bgcolor="${LAVENDER}" style="border-radius:12px;background:${LAVENDER}">
<a href="${escapeHtml(url)}" target="_blank" style="display:inline-block;padding:14px 28px;border-radius:12px;font-family:${DISPLAY};font-size:15px;font-weight:700;line-height:1.2;color:${INK};text-decoration:none">${escapeHtml(button.label)}</a>
</td></tr></table>`;
}

/* one language's block: its heading (unless the card's top row already shows it), the code, its paragraphs, its details
   and its button, in its own direction */
function blockOf(lang: EmailLang, heading: string | undefined, text: string, button: Button | undefined, code?: string, details?: EmailDetail[], receipt?: EmailReceipt): string {
  const dir = dirOf(lang);
  const align = startOf(lang);
  const h = heading ? `${eyebrow}<div style="margin:0 0 16px">${headingOf(lang, heading, 22)}</div>` : "";
  const codeBox = code
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 22px"><tr>
<td align="center" dir="ltr" bgcolor="${PALE_SOFT}" style="padding:18px 8px;border:1px solid ${PALE};border-radius:12px;background:${PALE_SOFT}">
<span dir="ltr" style="white-space:nowrap;-webkit-user-select:all;user-select:all;font-family:${MONO};${code.length > 6 ? "font-size:24px;font-weight:700;letter-spacing:3px;padding-left:3px" : "font-size:34px;font-weight:700;letter-spacing:10px;padding-left:10px"};color:${INK}">${escapeHtml(code)}</span>
</td></tr></table>`
    : "";
  const lines = text
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => `<p dir="${dir}" style="margin:0 0 14px;font-family:${FONT};font-size:15px;line-height:1.75;color:${INK};text-align:${align}">${escapeHtml(l)}</p>`)
    .join("");
  const box = (details?.length ? detailsBox(lang, details) : "") + (receipt ? receiptBox(lang, receipt) : "");
  return `<div dir="${dir}" lang="${lang}" style="text-align:${align}">${h}${codeBox}${lines}${box}${buttonOf(lang, button)}</div>`;
}

/* the header: Bastah's full logo (its name drawn in it, so the picture's alt text is the only name read), Diwan's logo on
   the emails Diwan sends its team, or a store's name on its own emails */
function headerOf(lang: EmailLang, sender: string | undefined, both: boolean, help?: Email["help"]): string {
  const dir = dirOf(lang);
  if (sender)
    return `<td dir="${dir}" style="padding:0 4px 18px;font-family:${DISPLAY};font-size:19px;font-weight:700;line-height:1.3;color:${INK};text-align:${startOf(lang)}">${escapeHtml(sender)}</td>`;
  /* a fixed drawing: the symbol stays on the left whatever the email's direction */
  if (help === "staff")
    return `<td dir="${dir}" style="padding:0 4px 18px;text-align:${startOf(lang)}">
<table role="presentation" dir="${dir}" cellpadding="0" cellspacing="0" align="${startOf(lang)}"><tr>
<td style="padding:0;vertical-align:middle"><img src="${escapeHtml(EMAIL_DIWAN_LOGO_URL)}" width="240" height="93" alt="ديوان Diwan" style="display:block;width:240px;height:93px;border:0"></td>
</tr></table></td>`;
  const name = both ? `${NAME.ar} · ${NAME.en}` : NAME[lang];
  return `<td dir="${dir}" style="padding:0 4px 18px;text-align:${startOf(lang)}">
<table role="presentation" dir="${dir}" cellpadding="0" cellspacing="0" align="${startOf(lang)}"><tr>
<td style="padding:0;vertical-align:middle"><img src="${escapeHtml(EMAIL_LOGO_URL)}" width="101" height="56" alt="${escapeHtml(name)}" style="display:block;width:101px;height:56px;border:0"></td>
</tr></table></td>`;
}

/* a corner piece: a picture flush in its cell, so it meets the card's edges; decoration only (empty alt) */
const cornerImg = (where: "top" | "bottom", lang: EmailLang) =>
  `<img class="dk-orn" src="${escapeHtml(cornerUrl(where, lang))}" width="${CORNER}" height="${CORNER}" alt="" style="display:block;width:${CORNER}px;height:${CORNER}px;border:0">`;

/* the help line in one language: a bold question, the promise, and where to go (Purple text, underlined) */
function helpBlock(lang: EmailLang, e: Pick<Email, "help" | "contact" | "sender">): string {
  const h = helpOf(lang, e);
  const link = h.link
    ? ` <a href="${escapeHtml(h.link.url)}" target="_blank" style="color:${PURPLE};font-weight:700;text-decoration:underline;white-space:nowrap">${escapeHtml(h.link.label)}</a>`
    : "";
  /* the store's emails: a quieter second line, "want to report this store? contact Bastah support" */
  const report = h.report
    ? `<p dir="${dirOf(lang)}" lang="${lang}" style="margin:0 0 10px;font-family:${FONT};font-size:12.5px;line-height:1.7;color:${MUTED};text-align:${startOf(lang)}">${escapeHtml(h.report.text)} <a href="${escapeHtml(h.report.link.url)}" target="_blank" style="color:${MUTED};font-weight:700;text-decoration:underline;white-space:nowrap">${escapeHtml(h.report.link.label)}</a></p>`
    : "";
  return `<p dir="${dirOf(lang)}" lang="${lang}" style="margin:0 0 10px;font-family:${DISPLAY};font-size:14px;line-height:1.7;color:${INK};text-align:${startOf(lang)}"><b style="font-weight:700">${escapeHtml(h.title)}</b><br><span style="font-family:${FONT};color:${MUTED}">${escapeHtml(h.text)}</span>${link}</p>${report}`;
}

/* The cart reminder («سلتك بانتظارك»; the owner's spec and preview, 22 Dec 2026). Its own page, none of the frame above:
   the store's name; a white card with the basket picture, the heading, the merchant's words and "still waiting", the
   products straight in the card, the total, a pale green panel with the discount code, a full-width Dark button with its
   small note, and the help lines; then Bastah's B and the line that says why it came. Tables and inline styles on
   purpose, as every email here. Colours are written twice (bgcolor and background-color) because Outlook reads the first
   one, and the parts between [if mso] are only for Outlook on Windows. */
const CART_PAGE = "#ECE8F0"; // the page around the card, a shade deeper than Neutral
const CART_SKY = "#E3D3F8"; // the basket picture's own background, seen while it loads or when pictures are blocked
const CART_LINE = "#E8E4EB"; // the thin lines inside the card
const CART_GREEN = "#E6F9E4"; // the discount panel
const CART_GREEN_INK = "#4A5F4B"; // its small label
const CART_GREEN_EDGE = "#5CBF55"; // the dashes around the code
const CART_FONT = "'Readex Pro', 'Segoe UI', Tahoma, Arial, sans-serif";
const CART_THUMB = 76;

/* a product's picture; without one, today's stand-in: a pale tile with the name's first letter */
function cartThumb(it: ReceiptItem): string {
  const url = it.image ? safeUrl(it.image) : null;
  if (url)
    return `<img src="${escapeHtml(url)}" width="${CART_THUMB}" height="${CART_THUMB}" alt="" style="display: block; width: ${CART_THUMB}px; height: ${CART_THUMB}px; border: 0; border-radius: 16px; object-fit: cover;">`;
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="${CART_THUMB}" height="${CART_THUMB}" align="center" valign="middle" bgcolor="${PALE_SOFT}" style="width: ${CART_THUMB}px; height: ${CART_THUMB}px; border-radius: 16px; background-color: ${PALE_SOFT}; font-size: 28px; line-height: 38px; font-weight: 700; color: ${PURPLE};">${escapeHtml(it.initial)}</td></tr></table>`;
}

function cartHtmlOf(e: Omit<Email, "to">, cart: EmailCart): string {
  const { lang, receipt } = e;
  const dir = dirOf(lang);
  const start = startOf(lang);
  const end = endOf(lang);
  /* padding in reading order (top, end, bottom, start), as CSS's top, right, bottom, left for this language */
  const pad = (top: number, endSide: number, bottom: number, startSide: number) =>
    `padding: ${top}px ${lang === "ar" ? startSide : endSide}px ${bottom}px ${lang === "ar" ? endSide : startSide}px;`;
  const full = `role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"`;
  /* one row of the card */
  const row = (style: string, inner: string, attrs = "") => `<tr>\n<td class="px"${attrs} style="${style}">${inner}</td>\n</tr>`;
  const p = (style: string, inner: string) => `<p style="margin: 0; ${style}">${inner}</p>`;

  /* the heading and the sentences under it: the first one sits 8px below the heading */
  const said = [
    ...cart.message.map((x) => ({ style: `font-size: 18px; line-height: 30px; color: ${INK};`, text: x })),
    { style: `font-size: 16px; line-height: 28px; color: ${MUTED};`, text: cart.waiting },
  ]
    .map((x, n) => `<p style="margin: ${n ? "0" : "8px 0 0"}; ${x.style}">${escapeHtml(x.text)}</p>`)
    .join("\n");
  const top = row(
    "padding: 32px 40px 14px; word-break: break-word;",
    `\n<h1 class="title" style="margin: 0; font-size: 38px; line-height: 54px; font-weight: 700; color: ${INK};">${escapeHtml(e.heading ?? "")}</h1>\n${said}\n`,
    ` align="center"`,
  );

  /* a row per product, a thin line above each but the first; those past the most an email names share one line */
  const price = `white-space: nowrap; font-size: 19px; line-height: 28px; font-weight: 700; color: ${INK};`;
  const items = (receipt?.items ?? []).map((it, n) => {
    const line = n ? ` border-top: 1px solid ${CART_LINE};` : "";
    return row(
      "padding: 0 40px;",
      `<table ${full} dir="${dir}"><tr>
<td width="${CART_THUMB}" valign="middle" style="width: ${CART_THUMB}px; padding: 18px 0;${line}">${cartThumb(it)}</td>
<td valign="middle" align="${start}" style="${pad(18, 12, 18, 18)} word-break: break-word;${line}">${p(`font-size: 18px; line-height: 28px; font-weight: 600; color: ${INK};`, escapeHtml(it.name))}
${p(`font-size: 15px; line-height: 24px; color: ${MUTED};`, `${it.note ? `${escapeHtml(it.note)}&nbsp;&nbsp;` : ""}<span dir="ltr" style="font-weight: 600; color: ${INK};">×${it.qty}</span>`)}</td>
<td valign="middle" align="${end}" style="padding: 18px 0; ${price}${line}">${escapeHtml(it.price ?? "")}</td>
</tr></table>`,
    );
  });
  const more = receipt?.more
    ? row(
        "padding: 0 40px;",
        `<table ${full} dir="${dir}"><tr>
<td valign="middle" align="${start}" style="padding: 18px 0; border-top: 1px solid ${CART_LINE}; font-size: 15px; line-height: 24px; color: ${MUTED};">${escapeHtml(receipt.more.label)}</td>
<td valign="middle" align="${end}" style="padding: 18px 0; ${price} border-top: 1px solid ${CART_LINE};">${escapeHtml(receipt.more.value)}</td>
</tr></table>`,
      )
    : "";
  const total = receipt
    ? row(
        "padding: 0 40px;",
        `<table ${full} dir="${dir}"><tr>
<td align="${start}" style="padding: 18px 0 0; border-top: 2px solid ${INK}; font-size: 20px; line-height: 38px; font-weight: 600; color: ${INK};">${escapeHtml(receipt.total.label)}</td>
<td align="${end}" style="padding: 18px 0 0; border-top: 2px solid ${INK}; font-size: 28px; line-height: 38px; font-weight: 700; white-space: nowrap; color: ${INK};">${escapeHtml(receipt.total.value)}</td>
</tr></table>`,
      )
    : "";

  /* no code: no panel, and the button moves up by itself */
  const code = cart.code
    ? row(
        "padding: 24px 40px 0;",
        `<table ${full} dir="${dir}" bgcolor="${CART_GREEN}" style="background-color: ${CART_GREEN}; border-radius: 18px;"><tr>
<td class="stack" valign="middle" align="${start}" style="padding: 18px 22px; word-break: break-word;">${p(`font-size: 15px; line-height: 24px; color: ${CART_GREEN_INK};`, escapeHtml(cart.code.label))}
${p(`font-size: 16px; line-height: 26px; font-weight: 500; color: ${INK};`, escapeHtml(cart.code.text))}</td>
<td class="stack stack-code" valign="middle" align="${end}" style="${pad(18, 22, 18, 0)}"><table role="presentation" cellpadding="0" cellspacing="0" border="0" class="code"><tr>
<td class="code-in" dir="ltr" align="center" bgcolor="${CARD}" style="padding: 12px 18px; border: 2px dashed ${CART_GREEN_EDGE}; border-radius: 12px; background-color: ${CARD}; font-size: 20px; line-height: 26px; font-weight: 700; letter-spacing: 0.5px; white-space: nowrap; color: ${INK};">${escapeHtml(cart.code.value)}</td>
</tr></table></td>
</tr></table>`,
      )
    : "";

  const url = e.button ? linkIn(e.button.url, lang) : null;
  const button = e.button && url
    ? row(
        "padding: 20px 40px 0;",
        `<table ${full}><tr>
<td align="center" bgcolor="${INK}" style="background-color: ${INK}; border-radius: 16px;"><a href="${escapeHtml(url)}" target="_blank" style="display: block; padding: 16px 20px; font-size: 19px; line-height: 28px; font-weight: 600; color: #FFFFFF; text-decoration: none; border-radius: 16px;">${escapeHtml(e.button.label)}</a></td>
</tr></table>`,
      )
    : "";
  const note = row(`padding: 14px 40px 28px; font-size: 14px; line-height: 24px; text-wrap: balance; color: ${MUTED};`, escapeHtml(cart.note), ` align="center"`);

  const h = helpOf(lang, e);
  const link = (b: Button, style: string) => `<a href="${escapeHtml(b.url)}" target="_blank" style="${style} text-decoration: underline;">${escapeHtml(b.label)}</a>`;
  const help = row(
    `padding: 26px 40px 30px; border-top: 1px solid ${CART_LINE}; word-break: break-word;`,
    `${p(`font-size: 17px; line-height: 28px; font-weight: 600; color: ${INK};`, escapeHtml(h.title))}
${p(`font-size: 16px; line-height: 28px; color: ${MUTED};`, `${escapeHtml(h.text)}${h.link ? ` ${link(h.link, `font-weight: 600; color: ${PURPLE};`)}` : ""}`)}${
      h.report ? `\n<p style="margin: 6px 0 0; font-size: 14px; line-height: 26px; color: ${MUTED};">${escapeHtml(h.report.text)} ${link(h.report.link, `font-weight: 500; color: ${MUTED};`)}</p>` : ""
    }`,
    ` align="center"`,
  );

  /* under the B: why it came and when it stops, with the link that stops it when the sender gives one */
  const stop = e.foot?.link ? safeUrl(e.foot.link.url) : null;
  const foot = e.foot
    ? `<tr><td align="center" dir="${dirOf(e.foot.lang)}" style="padding: 0 20px 26px; font-size: 12px; line-height: 20px; color: ${MUTED};">${escapeHtml(e.foot.text)}${
        e.foot.link && stop ? `<br><a href="${escapeHtml(stop)}" target="_blank" style="color: ${MUTED}; text-decoration: underline;">${escapeHtml(e.foot.link.label)}</a>` : ""
      }</td></tr>`
    : "";
  /* the line mail apps show next to the subject in the inbox: the text's first paragraph, as on every email */
  const preview = e.text.split("\n").find((l) => l.trim()) ?? "";
  const pixelUrl = e.pixel ? safeUrl(e.pixel) : null;
  const pixel = pixelUrl ? `<img src="${escapeHtml(pixelUrl)}" width="1" height="1" alt="" style="display: block; width: 1px; height: 1px; border: 0;">` : "";

  return `<!DOCTYPE html>
<html lang="${lang}" dir="${dir}" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>${escapeHtml(e.heading ?? e.subject)}</title>
<!--[if !mso]><!-->
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Readex+Pro:wght@400;500;600;700&display=swap">
<!--<![endif]-->
<!--[if mso]>
<style>body, table, td, p, a, h1 { font-family: Tahoma, Arial, sans-serif !important; }</style>
<![endif]-->
<style>
:root { color-scheme: light only; }
body { margin: 0; padding: 0; width: 100% !important; -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
table { border-collapse: separate; mso-table-lspace: 0; mso-table-rspace: 0; }
@media only screen and (max-width: 520px) {
  .outer { padding: 0 10px !important; }
  .px { padding-left: 20px !important; padding-right: 20px !important; }
  .title { font-size: 30px !important; line-height: 44px !important; }
  .stack { display: block !important; width: auto !important; }
  .stack-code { padding: 0 22px 20px !important; }
  .code { width: 100% !important; }
  .code-in { white-space: normal !important; word-break: break-all !important; }
}
</style>
</head>
<body bgcolor="${CART_PAGE}" style="margin: 0; padding: 0; background-color: ${CART_PAGE}; font-family: ${CART_FONT};">
<div style="display: none; max-height: 0; max-width: 0; overflow: hidden; opacity: 0; mso-hide: all;">${escapeHtml(preview)}</div>
<table ${full} bgcolor="${CART_PAGE}" style="background-color: ${CART_PAGE}; font-family: ${CART_FONT};">
<tr>
<td class="outer" align="center" style="padding: 0 20px;">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table ${full} dir="${dir}" style="max-width: 600px;">
<tr><td align="center" style="padding: 18px 0 16px; font-size: 20px; line-height: 30px; font-weight: 700; word-break: break-word; color: ${INK};">${escapeHtml(e.sender ?? "")}</td></tr>
</table>
<table ${full} dir="${dir}" bgcolor="${CARD}" style="max-width: 600px; background-color: ${CARD}; border-radius: 26px; overflow: hidden;">
<tbody>
<tr>
<td bgcolor="${CART_SKY}" style="background-color: ${CART_SKY}; border-radius: 26px 26px 0 0; font-size: 0; line-height: 0;"><img src="${escapeHtml(EMAIL_CART_BASKET_URL)}" width="600" alt="" style="display: block; width: 100%; max-width: 600px; height: auto; border: 0; border-radius: 26px 26px 0 0;"></td>
</tr>
${[top, ...items, more, total, code, button, note, help].filter(Boolean).join("\n")}
</tbody>
</table>
<table ${full} style="max-width: 600px;">
<tr><td align="center" style="padding: 20px 0 26px;"><a href="${escapeHtml(poweredUrl([lang]))}" target="_blank" style="color: ${MUTED}; text-decoration: none;"><img src="${escapeHtml(EMAIL_CART_MARK_URL)}" width="30" height="30" alt="${escapeHtml(NAME[lang])}" style="display: block; border: 0;"></a></td></tr>
${foot}
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td>
</tr>
</table>${pixel}
</body>
</html>`;
}

/** The email's HTML (see the top of this file). A two-language email shows each language in its own block; a store's cart
    reminder has its own look (cartHtmlOf). */
export function htmlOf(e: Omit<Email, "to">): string {
  if (e.cart) return cartHtmlOf(e, e.cart);
  const parts = e.parts?.length ? e.parts : null;
  const langs: EmailLang[] = parts ? parts.map((x) => x.lang) : [e.lang];
  const first = langs[0];
  const dir = dirOf(first);
  const rule = `<div style="height:1px;line-height:1px;font-size:1px;background:${LINE};margin:26px 0">&nbsp;</div>`;
  /* the first heading sits in the card's top row, beside the upper corner piece; the rest flows under it */
  const topHeading = parts ? parts[0].heading : e.heading;
  const body = parts
    ? parts.map((x, n) => (n ? rule : "") + blockOf(x.lang, n ? x.heading : undefined, x.text, x.button, n === 0 ? e.code : undefined, x.details, x.receipt)).join("")
    : blockOf(e.lang, undefined, e.text, e.button, e.code, e.details, e.receipt);

  const top = `<table role="presentation" dir="${dir}" width="100%" cellpadding="0" cellspacing="0"><tr>
<td class="${sideClass(first, "start")}" valign="top" dir="${dir}" style="${padOf(first, 34, 32, 18, 12)};vertical-align:top;text-align:${startOf(first)}">${eyebrow}${topHeading ? headingOf(first, topHeading, 26) : ""}</td>
<td class="dk-ornc" width="${CORNER}" valign="top" align="${endOf(first)}" style="width:${CORNER}px;padding:0;vertical-align:top;font-size:0;line-height:0">${cornerImg("top", first)}</td>
</tr></table>`;
  const middle = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td class="dk-l dk-r" style="padding:0 32px 10px">${body}</td></tr></table>`;
  const help = `<table role="presentation" dir="${dir}" width="100%" cellpadding="0" cellspacing="0"><tr>
<td class="dk-l dk-r" colspan="2" style="padding:0 32px"><div style="height:1px;line-height:1px;font-size:1px;background:${LINE}">&nbsp;</div></td></tr><tr>
<td class="dk-ornc" width="${CORNER}" valign="bottom" style="width:${CORNER}px;padding:0;vertical-align:bottom;font-size:0;line-height:0">${cornerImg("bottom", first)}</td>
<td class="${sideClass(first, "end")}" valign="middle" style="${padOf(first, 22, 8, 16, 32)};vertical-align:middle">${langs.map((l) => helpBlock(l, e)).join("")}</td>
</tr></table>`;

  const footP = (l: EmailLang, inner: string) =>
    `<p dir="${dirOf(l)}" style="margin:0 0 8px;font-family:${FONT};font-size:12px;line-height:1.7;color:${MUTED};text-align:${startOf(l)}">${inner}</p>`;
  const own = e.foot;
  const ownUrl = own?.link ? safeUrl(own.link.url) : null;
  const foot = own
    ? footP(own.lang, escapeHtml(own.text)) +
      (own.link && ownUrl ? footP(own.lang, `<a href="${escapeHtml(ownUrl)}" target="_blank" style="color:${MUTED};text-decoration:underline">${escapeHtml(own.link.label)}</a>`) : "")
    : langs.map((l) => footP(l, escapeHtml(footLine(l, e.help)))).join("");
  const site = `<p dir="ltr" style="margin:6px 0 0;font-family:${FONT};font-size:12px;line-height:1.6;color:${MUTED};text-align:${startOf(first)}"><a href="https://${escapeHtml(SITE_HOST)}" target="_blank" style="color:${MUTED};text-decoration:none">${escapeHtml(SITE_HOST)}</a></p>`;
  /* Bastah's B alone + "Powered by Bastah", centred under everything; the B is 42×42, drawn 14×14 */
  const powered = `<p dir="${dir}" style="margin:0;font-family:${FONT};font-size:12px;line-height:14px;color:${MUTED};text-align:center"><a href="${escapeHtml(poweredUrl(langs))}" target="_blank" style="color:${MUTED};text-decoration:none"><img src="${escapeHtml(EMAIL_MARK_URL)}" width="14" height="14" alt="" style="display:inline-block;width:14px;height:14px;border:0;vertical-align:middle;margin:0 0 2px">&nbsp;&nbsp;<span style="vertical-align:middle;color:${MUTED}">${escapeHtml(poweredWords(langs))}</span></a></p>`;

  /* the line mail apps show next to the subject in the inbox: the text's first paragraph */
  const preview = (parts ? parts[0].text : e.text).split("\n").find((l) => l.trim()) ?? "";
  const pixelUrl = e.pixel ? safeUrl(e.pixel) : null;
  const pixel = pixelUrl ? `<img src="${escapeHtml(pixelUrl)}" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0;margin:0;padding:0">` : "";

  /* on a phone: narrower sides, and the corner pieces shrink so the heading and the help line keep their room */
  return `<!doctype html>
<html lang="${first}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${escapeHtml(e.subject)}</title>
<link href="${DISPLAY_LINK}" rel="stylesheet">
<style>@media (max-width:620px){.dk-l{padding-left:20px!important}.dk-r{padding-right:20px!important}.dk-wrap{padding:20px 10px!important}.dk-ornc{width:76px!important}.dk-orn{width:76px!important;height:76px!important}.dk-slip{padding:8px 16px 18px!important}}</style></head>
<body style="margin:0;padding:0;background:${PAGE};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all">${escapeHtml(preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${PAGE}" style="background:${PAGE}"><tr><td class="dk-wrap" align="center" style="padding:32px 16px">
<table role="presentation" dir="${dir}" align="center" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;margin:0 auto">
<tr>${headerOf(first, e.sender, !!parts && langs.length > 1, e.help)}</tr>
<tr><td bgcolor="${CARD}" style="background:${CARD};border:1px solid ${LINE};border-radius:16px;overflow:hidden">
${top}${middle}${help}
</td></tr>
<tr><td style="padding:20px 6px 0">${foot}${site}</td></tr>
<tr><td align="center" style="padding:22px 6px 0;text-align:center">${powered}</td></tr>
</table></td></tr></table>${pixel}</body></html>`;
}

/** The plain-text copy: per language its heading, the code, its text, its details and its button's address; then the
    help line and the footer */
export function textOf(e: Omit<Email, "to">): string {
  const parts: EmailPart[] = e.parts?.length ? e.parts : [{ lang: e.lang, heading: e.heading ?? "", text: e.text, button: e.button, details: e.details, receipt: e.receipt }];
  const blocks = parts.map((x, n) =>
    [
      x.heading,
      n === 0 ? e.code : null,
      x.text,
      x.details?.length ? x.details.map((d) => (d.long ? `${d.label}:\n${d.value}` : `${d.label}: ${d.value}`)).join("\n") : null,
      x.receipt ? receiptText(x.receipt) : null,
      x.button && safeUrl(x.button.url) ? `${x.button.label}: ${linkIn(x.button.url, x.lang)}` : null,
    ]
      .filter(Boolean)
      .join("\n\n"),
  );
  const help = parts
    .map((x) => {
      const h = helpOf(x.lang, e);
      return [`${h.title} ${h.text}`, h.link ? `${h.link.label}: ${h.link.url}` : null, h.report ? `${h.report.text} ${h.report.link.label}: ${h.report.link.url}` : null].filter(Boolean).join("\n");
    })
    .join("\n\n");
  const own = e.foot;
  const ownUrl = own?.link ? safeUrl(own.link.url) : null;
  const foot = own ? [own.text, own.link && ownUrl ? `${own.link.label}: ${ownUrl}` : null].filter(Boolean).join("\n") : parts.map((x) => footLine(x.lang, e.help)).join("\n");
  const langs = parts.map((x) => x.lang);
  return [...blocks, help, foot, `${SITE_HOST}\n${poweredWords(langs)}: ${poweredUrl(langs)}`].join("\n\n---\n\n");
}
