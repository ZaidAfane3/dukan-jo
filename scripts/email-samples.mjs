/* The owner's preview of every email Bastah sends (owner, 2026-12-14: "make sample emails, with a nice design").
   Run:  node scripts/email-samples.mjs [output folder]
   Default folder: Downloads/Dukkan-QA/email-samples in the user's home. It writes there:
   - index.html: every email, grouped by who gets it (merchants, their customers, Bastah's team in Diwan), in Arabic or
     English, each drawn at a computer's width and at a phone's width side by side, with its sender, subject and its
     plain-text copy;
   - emails/<name>.<lang>.html: each email on its own, to open in a browser;
   - bastah-email-*.png: the logo, the card's corner pieces and the receipt's paper, edges and watermark,
     cart-email-basket.jpg: the cart reminder's picture,
     diwan-lockup-800.png: Diwan's logo on the emails to Diwan's team, and sample-*.jpg: the sample products' pictures, so the preview shows them without the live site (a real email loads
     them from Bastah's own address, server/emailLayout.ts EMAIL_BRAND_URL).

   The emails are drawn by the very code that sends them: server/emailLayout.ts (the look) and server/emailWords.ts (the
   words), loaded here with jiti (it comes with Tailwind), so the preview can never drift from what is sent. Only the
   sample data below is made up: the store «متجر عطور» / "Perfume store", its products, an order, a code. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.resolve(process.argv[2] || path.join(os.homedir(), "Downloads", "Dukkan-QA", "email-samples"));

const require = createRequire(import.meta.url);
const load = require("jiti")(fileURLToPath(import.meta.url), { alias: { "@": ROOT }, interopDefault: true });
const L = load(path.join(ROOT, "server/emailLayout.ts"));
const W = load(path.join(ROOT, "server/emailWords.ts"));
const N = load(path.join(ROOT, "components/orderNoticeRules.ts"));
const { SITE_HOST } = load(path.join(ROOT, "components/siteAddress.ts"));

/* ---------------- sample data ---------------- */

const site = (p) => `https://${SITE_HOST}${p}`;
const S = {
  store: { ar: "متجر عطور", en: "Perfume store" },
  slug: "perfume-store",
  products: { ar: ["عطر العود الملكي", "مسك الليل", "زيت الورد الطائفي", "عطر الياسمين"], en: ["Royal Oud", "Night Musk", "Taif Rose Oil", "Jasmine"] },
  customer: { ar: "سارة", en: "Sara" },
  code: "482913",
  minutes: 10,
  /* server/emailVerify.ts maskEmail("ahmad.store@gmail.com") */
  masked: "ah••••••@gmail.com",
  phone: "+962 79 000 0000",
  order: 1042,
  total: "48.75",
};
/* two of the demo perfume store's pictures (public/demo/perfume), as an order keeps a product's picture: a path on the
   site. The preview shows its own copies of them (a real email loads them from the live site). */
const SAMPLE_PICTURES = ["/demo/perfume/p1.jpg", "/demo/perfume/p2.jpg"];
/* a sample order as store_orders keeps it (server/orderEmailData.ts): three products, one in a size and one without a
   picture, a delivery fee and a code's discount; 28 + 2 × 6.50 + 9.75 = 50.75, + 3 delivery, - 5 = 48.75 */
const sampleOrder = (l) => ({
  number: S.order,
  store: S.store[l],
  name: tr("سارة الخطيب", "Sara Khatib")(l),
  at: new Date("2026-12-14T11:24:00Z"),
  items: [
    { name: S.products[l][0], qty: 1, price: 28, size: "100 ml", image: SAMPLE_PICTURES[0] },
    { name: S.products[l][1], qty: 2, price: 6.5, image: SAMPLE_PICTURES[1] },
    /* no picture: its tile shows its first letter */
    { name: S.products[l][2], qty: 1, price: 9.75 },
  ],
  subtotal: "50.75",
  discount: "5",
  delivery: "3",
  total: S.total,
  coupon: "WINTER5",
  pay: "cash",
  fulfil: "delivery",
  shipBy: "own",
  feeOpen: false,
  city: "Amman",
});
const tr = (ar, en) => (l) => (l === "ar" ? ar : en);

/* the same objects the senders build (the file each one copies is named on its line) */
const dukkan = (words, extra = {}) => ({ ...words, ...extra });
/* server/notify.ts sendToOwner: a merchant's notice */
const notice = (words) => (l) => dukkan(words(l), { lang: l, help: "dashboard" });
/* server/emailVerify.ts, server/staffSignin.ts, server/sendCode.ts: a code */
const coded = (words) => (l) => dukkan(words(l), { lang: l, code: S.code });
const plain = (words) => (l) => dukkan(words(l), { lang: l });
/* server/emailVerify.ts and server/staffSignin.ts, server/staffNotice.ts: Diwan's team asks an owner for help */
const staffCoded = (words) => (l) => dukkan(words(l), { lang: l, code: S.code, help: "staff" });
const staffPlain = (words) => (l) => dukkan(words(l), { lang: l, help: "staff" });
/* server/orderNotices.ts sendOrderNotice */
const orderNotice = (step) => (l) => {
  const words = N.noticeWordsFor(step, null, l);
  const store = S.store[l];
  const fill = (s) => N.fillNotice(s, { name: S.customer[l], order: W.orderNo(S.order), store });
  const frame = W.orderNoticeFrame(l, step, sampleOrder(l));
  const subject = fill(words.subject);
  return { lang: l, subject, heading: frame.heading ?? subject, text: fill(words.body), receipt: frame.receipt, sender: store, contact: site(`/${S.slug}`), button: { label: frame.button, url: site(`/${S.slug}`) }, foot: { lang: l, text: frame.foot } };
};

const MERCHANTS = "To merchants";
const CUSTOMERS = "To a store's customers";
const STAFF = "To Bastah's team (Diwan)";

/* [group, name, when it is sent, build(lang), note?] */
const EMAILS = [
  /* ---- a merchant's codes and account ---- */
  [MERCHANTS, "Sign-up code", "A new merchant creates an account.", coded((l) => W.codeEmail("signup", l, S.minutes))],
  [MERCHANTS, "Sign-in code", "A merchant with 2-step sign-in on signs in.", coded((l) => W.codeEmail("login", l, S.minutes))],
  [MERCHANTS, "2-step settings code", "A merchant changes 2-step sign-in in Settings.", coded((l) => W.codeEmail("twostep", l, S.minutes))],
  [MERCHANTS, "Approve an email change", "A merchant asks to change his email: sent to the current address first.", coded((l) => W.codeEmail("change-old", l, S.minutes, S.masked))],
  [MERCHANTS, "Confirm the new email", "Then sent to the new address.", coded((l) => W.codeEmail("change", l, S.minutes))],
  [MERCHANTS, "Close account code", "A merchant asks Bastah to close his account in Settings.", coded((l) => W.codeEmail("close", l, S.minutes))],
  [MERCHANTS, "Email was changed", "Sent to the old address once the change is done.", plain((l) => W.emailChangedEmail(l, S.masked))],
  [MERCHANTS, "Password reset code", "A merchant forgot his password.", coded((l) => W.resetCodeEmail(l))],
  [MERCHANTS, "2-step turned off by Bastah", "Bastah's team turned off a merchant's 2-step sign-in.", notice((l) => W.twoStepOffEmail(l))],
  [MERCHANTS, "2-step turned off by the merchant", "The merchant turned off 2-step sign-in himself.", notice((l) => W.twoStepOffEmail(l, true))],
  [MERCHANTS, "2-step turned on", "The merchant turned on 2-step sign-in: codes go to his email.", notice((l) => W.twoStepOnEmail(l))],
  [MERCHANTS, "2-step turned on, by WhatsApp", "The same, with the codes sent on WhatsApp.", notice((l) => W.twoStepOnEmail(l, S.phone))],
  /* ---- his plan ---- */
  [MERCHANTS, "Free orders used", "A store with no plan got the last of its free orders.", notice((l) => W.freeUsedEmail(l, { orders: 5, days: 3 }))],
  [MERCHANTS, "New orders paused, no plan chosen", "The days to choose a plan ended with none chosen.", notice((l) => W.freePausedEmail(l))],
  [MERCHANTS, "Plan ending", "A plan's last paid day is near, each day from Diwan's warning days on.", notice((l) => W.planEndingEmail(l, { plan: "growth", days: 3, until: "2027-01-18", stops: "2027-01-22" }))],
  [MERCHANTS, "Plan ended", "The last paid day passed and the store still takes orders.", notice((l) => W.planLateEmail(l, { plan: "growth", until: "2027-01-18", stops: "2027-01-22" }))],
  [MERCHANTS, "New orders paused, plan not renewed", "The days after a plan's end are over and it was not renewed.", notice((l) => W.planPausedEmail(l, { plan: "growth" }))],
  /* ---- the store ---- */
  [MERCHANTS, "New order", "A customer orders (if New orders by email is on).", notice((l) => W.orderPlacedEmail(l, { number: S.order, total: S.total, count: 1, pay: "cash", fulfil: "delivery", order: sampleOrder(l) }))],
  [MERCHANTS, "New order, paid by CliQ", "The same, while the CliQ payment is awaited.", notice((l) => W.orderPlacedEmail(l, { number: S.order, total: S.total, count: 1, pay: "cliq", fulfil: "delivery", order: { ...sampleOrder(l), pay: "cliq" } }))],
  [MERCHANTS, "Several new orders", "More orders within 5 minutes of the first: grouped in one email.", notice((l) => W.orderPlacedEmail(l, { number: S.order, total: S.total, count: 4, pay: "cliq" }))],
  [MERCHANTS, "A product ran out", "An order took the last piece (if Out of stock by email is on).", notice((l) => W.stockAlertEmail(l, { out: [{ id: 7, name: S.products[l][0] }], low: [] }))],
  [MERCHANTS, "A product is running low", "An order brought a product down to its warning number.", notice((l) => W.stockAlertEmail(l, { out: [], low: [{ id: 8, name: S.products[l][1], left: 3 }] }))],
  [MERCHANTS, "Several products low or out", "One order changed several products at once.", notice((l) => W.stockAlertEmail(l, { out: [{ id: 7, name: S.products[l][0] }], low: [{ id: 8, name: S.products[l][1], left: 3 }, { id: 9, name: S.products[l][2], left: 1 }] }))],
  [MERCHANTS, "New return request", "A customer asked to return products of an order.", notice((l) => W.returnRequestedEmail(l, { number: S.order, name: S.customer[l], count: 2 }))],
  [MERCHANTS, "Contact form message", "A visitor wrote from the store's contact form.", notice((l) => W.contactMessageEmail(l, { name: S.customer[l], email: "sa••••••@gmail.com", phone: S.phone, message: tr("مرحبًا، هل يتوفر عطر العود الملكي بحجم أكبر؟", "Hi, does Royal Oud come in a bigger size?")(l), reply: 41 }))],
  [MERCHANTS, "Delivery failed", "Bastah Ship could not deliver an order.", notice((l) => W.shipFailedEmail(l, { number: S.order, note: tr("لم يرد الزبون على الهاتف بعد ثلاث محاولات", "The customer didn't answer the phone after three tries")(l) }))],
  [MERCHANTS, "Support replied", "Bastah's support answered a ticket.", notice((l) => W.ticketRepliedEmail(l, { number: 318, subject: tr("مشكلة في رفع صور المنتجات", "Trouble uploading product photos")(l) }))],
  [MERCHANTS, "Document approved", "Bastah approved a document the merchant sent.", notice((l) => W.documentStatusEmail(l, { name: tr("السجل التجاري", "Commercial registration")(l), approved: true }))],
  [MERCHANTS, "Document not accepted", "Bastah did not accept a document.", notice((l) => W.documentStatusEmail(l, { name: tr("السجل التجاري", "Commercial registration")(l), approved: false, note: tr("الصورة غير واضحة، أرسل صورة أوضح.", "The photo is blurry; please send a clearer one.")(l) }))],
  [MERCHANTS, "Store suspended", "Bastah suspended the store.", notice((l) => W.shopSuspendedEmail(l, { reason: tr("طلبات متكررة لم تُسلَّم للزبائن", "Repeated orders not delivered to customers")(l) }))],
  [MERCHANTS, "Store reopened", "Bastah opened the store again.", notice((l) => W.shopReactivatedEmail(l))],
  /* server/merchantCampaigns.ts emailOf: the words are the team's, written in Diwan */
  [
    MERCHANTS,
    "Bastah's campaign to merchants",
    "Bastah's team sends a campaign from Diwan (the words below are only an example of theirs).",
    (l) => {
      const foot = W.bastahCampaignFoot(l);
      return {
        lang: l,
        subject: tr("استعد لموسم الأعياد", "Get ready for the holiday season")(l),
        heading: tr("موسم الأعياد على الأبواب", "The holiday season is close")(l),
        text: tr(
          "يزيد الطلب على الهدايا في الأسابيع القادمة.\nأضف صورًا واضحة لمنتجاتك، وجهّز كوبون خصم لزبائنك، وتأكد من كمياتك قبل أن تنفد.",
          "Gift orders rise in the coming weeks.\nAdd clear photos of your products, set up a discount coupon for your customers, and check your stock before it runs out.",
        )(l),
        button: { label: tr("افتح لوحة التحكم", "Open your dashboard")(l), url: site("/dashboard") },
        foot: { lang: l, text: foot.text, link: { label: foot.link, url: site("/unsubscribe/bastah?t=sample") } },
        help: "dashboard",
      };
    },
  ],
  [MERCHANTS, "Announcement from Bastah", "Bastah's team posts an announcement in Diwan.", notice((l) => W.announcementEmail(l, { title: tr("صفحات متجرك صارت أسرع", "Your store's pages are faster")(l), body: tr("حسّنا طريقة تحميل الصور، فصارت صفحات المتاجر تفتح أسرع على الهاتف.\nلا تحتاج إلى فعل شيء.", "We improved how pictures load, so store pages open faster on phones.\nYou don't need to do anything.")(l) })), "Not sent yet: the merchant sees it in the bell only."],

  /* ---- a store's customers ---- */
  [CUSTOMERS, "Order confirmed", "The merchant confirms the order (the merchant can change these words).", orderNotice("confirmed")],
  [CUSTOMERS, "Order on its way", "The order goes out for delivery.", orderNotice("shipping")],
  [CUSTOMERS, "Order delivered", "The order was delivered.", orderNotice("delivered")],
  [CUSTOMERS, "Order refunded", "The merchant refunded the order (off unless the merchant turns it on).", orderNotice("refund")],
  /* server/nextCodeEmails.ts sendCodeEmail */
  [
    CUSTOMERS,
    "Next-order discount code",
    "Half an hour after an order is delivered, when a next-order coupon runs.",
    (l) => {
      const w = W.nextCodeEmail(l);
      const fill = (s) => N.fillNotice(s, { name: S.customer[l], order: W.orderNo(S.order), store: S.store[l] });
      const frame = W.orderNoticeFrame(l, "delivered", sampleOrder(l));
      const subject = fill(w.subject);
      return { lang: l, subject, heading: frame.heading ?? subject, text: `${fill(w.body)}\n\n${W.nextCodeLine(l, "NEXT-7K2M", "2027-01-31")}`, receipt: frame.receipt, sender: S.store[l], contact: site(`/${S.slug}`), button: { label: frame.button, url: site(`/${S.slug}`) }, foot: { lang: l, text: frame.foot } };
    },
  ],
  /* server/returns.ts returnMail and app/api/public/store/<link>/return/code */
  ...[
    ["Return request received", "The customer asked to return products.", "requested"],
    ["Return accepted", "The merchant accepted the request, or opened it himself.", "accepted"],
    ["Return refused", "The merchant refused the request, with a reason.", "refused"],
    ["Return money given back", "The merchant marked the money as returned.", "refunded"],
  ].map(([name, when, kind]) => [
    CUSTOMERS,
    name,
    when,
    (l) => {
      const w = W.returnEmail(l, { kind, order: sampleOrder(l), lines: [{ i: 0, q: 1 }, { i: 1, q: 1 }], reason: tr("المنتج مفتوح ومستعمل", "The product was opened and used")(l), amount: kind === "refunded" ? 31.054 : null, pay: "cliq" });
      return { lang: l, subject: w.subject, heading: w.heading, text: w.text, receipt: w.receipt, sender: S.store[l], contact: site(`/${S.slug}`), button: { label: w.button, url: site(`/${S.slug}`) }, foot: { lang: l, text: w.foot } };
    },
  ]),
  [CUSTOMERS, "Return page code", "A customer without an account opens an order's return page.", coded((l) => W.returnCodeEmail(l, { store: S.store[l], number: S.order, minutes: S.minutes }))],
  /* server/invoiceEmails.ts sendInvoiceEmail: the button opens the invoice's page (a private link, app/invoice) */
  [
    CUSTOMERS,
    "Invoice",
    "The order reaches the status the merchant chose under «When is the invoice sent» (if Invoice emails is on in Diwan).",
    (l) => {
      const w = W.invoiceEmail(l, sampleOrder(l));
      return { lang: l, subject: w.subject, heading: w.heading, text: w.text, receipt: w.receipt, sender: S.store[l], contact: site(`/${S.slug}`), button: { label: w.button, url: site("/invoice?t=sample") }, foot: { lang: l, text: w.foot } };
    },
  ],
  /* server/storeCarts.ts sendAutoReminder (the store's automatic reminders, with its products shown) */
  [
    CUSTOMERS,
    "Cart reminder",
    "The store's automatic reminder of the cart a customer left (at most 3 per cart), with the cart's products.",
    (l) => {
      const items = sampleOrder(l).items.slice(0, 2);
      const w = W.cartReminderEmail(l, { store: S.store[l], count: 3, products: S.products[l].slice(0, 2), url: site(`/${S.slug}?cart=sample`), items, code: "WINTER5", max: 3 });
      return { lang: l, subject: w.subject, heading: w.heading, text: w.text, receipt: w.receipt, details: w.details, cart: w.cart, button: w.button, sender: S.store[l], contact: site(`/${S.slug}`), foot: { lang: l, text: w.foot } };
    },
  ],
  /* server/storeSignups.ts emailsOf */
  [
    CUSTOMERS,
    "Back in stock",
    "A product the customer asked about is back, and the merchant presses Tell them.",
    (l) => {
      const w = W.backInStockEmail(l, { store: S.store[l], product: S.products[l][0], size: "100 ml", url: site(`/${S.slug}?p=7`) });
      return { lang: l, subject: w.subject, heading: w.heading, text: w.text, button: w.button, sender: S.store[l], contact: site(`/${S.slug}`), foot: { lang: l, text: w.foot } };
    },
  ],
  /* server/campaigns.ts emailOf: the words are the merchant's */
  [
    CUSTOMERS,
    "Store's campaign",
    "The merchant sends a campaign to his customers (the words below are only an example of his).",
    (l) => {
      const foot = W.campaignFoot(l, S.store[l]);
      return {
        lang: l,
        subject: tr("خصم 20% على عطور الشتاء", "20% off winter perfumes")(l),
        sender: S.store[l],
        heading: tr("عطور الشتاء وصلت", "Winter perfumes are here")(l),
        text: tr(
          "اخترنا لكم أدفأ عطورنا لهذا الموسم: العود والمسك والعنبر.\nاستخدم الكوبون WINTER20 لخصم 20% حتى نهاية الشهر.",
          "We picked our warmest perfumes for the season: oud, musk and amber.\nUse the coupon WINTER20 for 20% off until the end of the month.",
        )(l),
        button: { label: tr("تسوّق الآن", "Shop now")(l), url: site(`/${S.slug}`) },
        foot: { lang: l, text: foot.text, link: { label: foot.unsubscribe, url: site("/unsubscribe?t=sample") } },
      };
    },
  ],

  /* ---- Diwan staff ---- */
  [STAFF, "Diwan sign-in code", "A team member signs in to Diwan.", staffCoded((l) => W.staffSigninCodeEmail(l, S.minutes))],
  [STAFF, "Approve a Diwan email change", "A team member changes their email: sent to the current address first.", staffCoded((l) => W.staffEmailApproveEmail(l, S.minutes, "la••••@gmail.com"))],
  [STAFF, "Confirm the new Diwan email", "Then sent to the new address.", staffCoded((l) => W.staffEmailCodeEmail(l, S.minutes))],
  [STAFF, "Diwan email was changed", "Sent to the old address once the change is done.", staffPlain((l) => W.staffEmailChangedEmail(l, "la••••@gmail.com"))],
  [
    STAFF,
    "Staff change",
    "Someone on the team is added, turned off, or has their password or 2-step reset: sent to the other owners.",
    staffPlain((l) => W.staffChangeEmail(l, { change: "added", target: tr("ليلى حداد (layla@example.com)", "Layla Haddad (layla@example.com)")(l), by: tr("عمر", "Omar")(l), at: new Date("2026-12-14T11:05:00Z") })),
  ],
];

/* ---------------- drawing ---------------- */

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const slugOf = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

fs.mkdirSync(path.join(OUT, "emails"), { recursive: true });
for (const f of fs.readdirSync(path.join(ROOT, "public/brand")).filter((f) => (f.startsWith("bastah-email-") && f.endsWith(".png")) || f === "cart-email-basket.jpg"))
  fs.copyFileSync(path.join(ROOT, "public/brand", f), path.join(OUT, f));
/* Diwan's logo, on the emails to Diwan's team (server/emailLayout.ts EMAIL_DIWAN_LOGO_URL) */
fs.copyFileSync(path.join(ROOT, "public/diwan/png/diwan-lockup-800.png"), path.join(OUT, "diwan-lockup-800.png"));
/* the sample products' pictures, next to index.html like the brand pictures */
const PAY_PICTURES = Object.values(L.PAY_LOGOS).map((x) => x.url);
for (const u of PAY_PICTURES) fs.copyFileSync(path.join(ROOT, "public/logos", path.basename(u)), path.join(OUT, path.basename(u)));
for (const p of SAMPLE_PICTURES) fs.copyFileSync(path.join(ROOT, "public", p), path.join(OUT, `sample-${path.basename(p)}`));
const local = (html, up) =>
  SAMPLE_PICTURES.reduce((h, p) => h.split(site(p)).join(`${up}sample-${path.basename(p)}`), PAY_PICTURES.reduce((h, u) => h.split(u).join(`${up}${path.basename(u)}`), html).split(L.EMAIL_BRAND_URL).join(up).split(L.EMAIL_DIWAN_URL).join(up));

const data = EMAILS.map(([group, name, when, build, note]) => {
  const id = slugOf(name);
  const langs = {};
  for (const l of ["ar", "en"]) {
    const e = build(l);
    const html = L.htmlOf(e);
    /* the preview's pictures: the copies next to index.html (a real email loads them from the live site) */
    fs.writeFileSync(path.join(OUT, "emails", `${id}.${l}.html`), local(html, "../"));
    langs[l] = { from: e.sender || (l === "ar" ? "بسطة" : "Bastah"), subject: e.subject, html: local(html, ""), text: L.textOf(e) };
  }
  return { group, id, name, when, note: note || "", ...langs };
});

const groups = [...new Set(data.map((d) => d.group))];
const PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Bastah emails: samples</title>
<style>
:root{--bg:#F5F4F6;--ink:#1F0433;--muted:#6A5C78;--line:#D9D2DF;--lavender:#AE72FF;--purple:#6D33D6;--pale:#DCC6FF;--card:#fff}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",Tahoma,Arial,sans-serif}
header{position:sticky;top:0;z-index:2;background:rgba(245,244,246,.94);backdrop-filter:blur(8px);border-bottom:1px solid var(--line)}
.bar{max-width:1180px;margin:0 auto;padding:14px 24px;display:flex;align-items:center;gap:14px;flex-wrap:wrap}
.bar img{width:32px;height:32px;border-radius:8px}
.bar h1{font-size:18px;margin:0;font-weight:800}
.bar .sp{flex:1}
.seg{display:inline-flex;background:#fff;border:1px solid var(--line);border-radius:10px;padding:3px}
.seg button{border:0;background:none;font:inherit;font-size:14px;font-weight:600;color:var(--muted);padding:6px 14px;border-radius:7px;cursor:pointer}
.seg button[aria-pressed=true]{background:var(--ink);color:#fff}
main{max-width:1180px;margin:0 auto;padding:28px 24px 80px}
.intro{color:var(--muted);max-width:760px;margin:0 0 22px}
.toc{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:18px;background:#fff;border:1px solid var(--line);border-radius:14px;padding:18px 22px;margin-bottom:34px}
.toc h3{margin:0 0 6px;font-size:13px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted)}
.toc ol{margin:0;padding-left:20px}
.toc a{color:var(--ink);text-decoration:none}
.toc a:hover{color:var(--purple)}
h2.group{font-size:22px;margin:44px 0 16px;padding-bottom:8px;border-bottom:2px solid var(--lavender)}
section.mail{background:#fff;border:1px solid var(--line);border-radius:16px;padding:20px 22px 22px;margin:0 0 22px}
.head{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}
.num{font-weight:800;color:var(--purple)}
.head h3{margin:0;font-size:18px}
.tag{font-size:12px;font-weight:700;background:var(--pale);color:var(--ink);border-radius:999px;padding:2px 10px}
.when{color:var(--muted);margin:2px 0 12px}
.inbox{display:flex;gap:10px;align-items:center;background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:9px 14px;margin-bottom:14px;font-size:14px}
.inbox b{white-space:nowrap}
.inbox span{color:var(--muted)}
.views{display:flex;gap:22px;align-items:flex-start;flex-wrap:wrap}
.view{display:flex;flex-direction:column;gap:6px}
.view small{color:var(--muted);font-size:12px;font-weight:600}
iframe{border:1px solid var(--line);border-radius:12px;background:var(--bg);display:block}
.desk iframe{width:680px}
.phone iframe{width:375px;border-radius:26px;border:8px solid var(--ink)}
body[data-view=desk] .phone,body[data-view=phone] .desk{display:none}
details{margin-top:14px}
summary{cursor:pointer;color:var(--muted);font-size:14px}
pre{white-space:pre-wrap;background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:14px;font:13px/1.6 Consolas,monospace;max-width:1080px}
</style></head>
<body data-view="both">
<header><div class="bar"><img src="bastah-email-logo.png" alt=""><h1>Bastah emails: samples</h1><span class="sp"></span>
<div class="seg" id="lang"><button data-v="ar">العربية</button><button data-v="en">English</button></div>
<div class="seg" id="view"><button data-v="both">Computer + phone</button><button data-v="desk">Computer</button><button data-v="phone">Phone</button></div>
</div></header>
<main>
<p class="intro">Every email Bastah sends, drawn by the same code that sends them (server/emailLayout.ts and server/emailWords.ts). Sample store: «${esc(S.store.ar)}» / "${esc(S.store.en)}". Each email is shown at a computer's width and a phone's width; the language buttons above switch every email. Made ${new Date().toISOString().slice(0, 10)}: run <code>node scripts/email-samples.mjs</code> again after a change.</p>
<nav class="toc">${groups
  .map(
    (g) =>
      `<div><h3>${esc(g)}</h3><ol start="${data.findIndex((d) => d.group === g) + 1}">${data
        .filter((d) => d.group === g)
        .map((d) => `<li><a href="#${d.id}">${esc(d.name)}</a>${d.note ? ' <span class="tag">not sent yet</span>' : ""}</li>`)
        .join("")}</ol></div>`,
  )
  .join("")}</nav>
<div id="list"></div>
</main>
<script type="application/json" id="data">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>
<script>
const data = JSON.parse(document.getElementById("data").textContent);
const q = new URLSearchParams(location.search);
let lang = q.get("lang") === "en" ? "en" : "ar";
const list = document.getElementById("list");
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/* each frame as tall as its email (srcdoc frames share this page's origin, so their height can be read) */
/* (shrunk first: a page is never shorter than its frame, so it could only grow) */
const fit = (f) => { try { const d = f.contentDocument; if (!d || !d.body || !f.offsetWidth) return; f.style.height = "40px"; f.style.height = d.documentElement.scrollHeight + "px"; } catch (e) {} };
function draw() {
  let html = "", group = "";
  data.forEach((d, n) => {
    const m = d[lang];
    if (d.group !== group) { group = d.group; html += '<h2 class="group">' + esc(group) + "</h2>"; }
    html += '<section class="mail" id="' + d.id + '"><div class="head"><span class="num">' + (n + 1) + '</span><h3>' + esc(d.name) + "</h3>" +
      (d.note ? '<span class="tag">' + esc(d.note) + "</span>" : "") + '</div><p class="when">Sent when: ' + esc(d.when) + "</p>" +
      '<div class="inbox"><b dir="auto">' + esc(m.from) + '</b><span dir="auto">' + esc(m.subject) + "</span></div>" +
      '<div class="views"><div class="view desk"><small>Computer</small><iframe data-n="' + n + '" height="600"></iframe></div>' +
      '<div class="view phone"><small>Phone</small><iframe data-n="' + n + '" height="600"></iframe></div></div>' +
      '<details><summary>Plain-text copy (for mail apps that don\\'t show designs)</summary><pre dir="auto">' + esc(m.text) + "</pre></details></section>";
  });
  list.innerHTML = html;
  list.querySelectorAll("iframe").forEach((f) => {
    f.addEventListener("load", () => { fit(f); setTimeout(() => fit(f), 300); });
    f.srcdoc = data[f.dataset.n][lang].html;
  });
  document.documentElement.lang = lang;
}
function press(group, v) { document.querySelectorAll("#" + group + " button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === v))); }
document.querySelectorAll("#lang button").forEach((b) => b.onclick = () => { lang = b.dataset.v; press("lang", lang); draw(); });
document.querySelectorAll("#view button").forEach((b) => b.onclick = () => { document.body.dataset.view = b.dataset.v; press("view", b.dataset.v); list.querySelectorAll("iframe").forEach(fit); });
const view = ["both", "desk", "phone"].includes(q.get("view")) ? q.get("view") : "both";
document.body.dataset.view = view; press("view", view); press("lang", lang);
addEventListener("resize", () => list.querySelectorAll("iframe").forEach(fit));
draw();
</script>
</body></html>`;

fs.writeFileSync(path.join(OUT, "index.html"), PAGE);
console.log(`${data.length} emails, in Arabic and English: ${path.join(OUT, "index.html")}`);
