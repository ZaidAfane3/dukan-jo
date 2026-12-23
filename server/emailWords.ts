import { arCount, countNum } from "@/components/arCount";
import { SITE_HOST } from "@/components/siteAddress";
import { moneyText, roundFils } from "@/components/moneyText";
import { cutText } from "@/components/safe";
import { colourName, KNOWN_CITIES } from "@/components/safeOrder";
import { lineName } from "@/components/productWords";
import { dateLocale } from "@/components/content";
import { feeIsOpen, feeOpenWords } from "@/components/feeOpen";
import { CASH_WORDS } from "@/components/customerOrderWords";
import { isPlanId, planPhrase } from "@/components/plans";
import { PRODUCT_MAX } from "@/components/records";
import { storeHome } from "@/components/campaignRules";
import type { CartAuto } from "@/components/cartReminderRules";
import type { Email, EmailCart, EmailDetail, EmailReceipt, ReceiptItem, ReceiptRow } from "./emailLayout";
import { PAY_LOGOS } from "./emailLayout";

/* Every email Bastah sends, in one place so the words can be read and changed together. Each function gives one
   email's { subject, heading, text, details?, button? } in one language. `text` is a paragraph per line. `details` are
   facts read at a glance (an order's number and total), shown in a small box under the text. `button` is where the
   email asks the reader to go: server/emailLayout.ts shows it as one Lavender button (only an https address on SITE_HOST).
   The owner's preview of every email (scripts/email-samples.mjs) is drawn from these same functions.

   Who reads them:
   - resetCodeEmail        server/sendCode.ts (a forgotten password's code; the code itself is shown large by email.ts)
   - codeEmail             server/emailVerify.ts, a merchant's other codes (sign-up, sign-in, 2-step, a new email)
   - emailChangedEmail     app/api/account/emailSteps.ts, to a merchant's old address once his email changed
   - the merchant notices  server/notify.ts, next to the bell's message of the same kind (the bell's own words are in
                           components/content.ts, notifications.server); stockAlertEmail groups the stock notices
                           of one change (notify.ts emailStockNotices)
   - staffChangeEmail      the Diwan staff routes (app/api/diwan/staff), to the other owners
   - staffSigninCodeEmail, staffEmailApproveEmail, staffEmailCodeEmail, staffEmailChangedEmail   a staff member's own codes (server/staffSignin.ts)
   - cartReminderEmail     server/storeCarts.ts, to a store's customer: the cart he left, sent by the store's automatic reminders
   - backInStockEmail      server/storeSignups.ts, to a store's customer: the product he asked about is back, when the merchant says so
   - campaignFoot          server/campaigns.ts, the line under a store's campaign email (the rest is the merchant's words)
   - bastahCampaignFoot    server/merchantCampaigns.ts, the line under Bastah's own campaign to merchants
   - orderNoticeFrame      server/orderNotices.ts, the parts of a store's order-step email the merchant doesn't write
   - invoiceEmail          server/invoiceEmails.ts, a store's invoice to its customer (a button to the invoice's page)
   - customerMailFrame     server/customerMail.ts, the parts around a merchant's own message to one customer («راسل العميل»
                           on an order, a reply to a contact-form message)
   - announcementEmail     NOT SENT YET: sample only, for the owner's preview (the bell has it)

   Notices go out in the language the reader uses Bastah in (accounts.lang / staff.lang, server/lang.ts): wordsIn. Someone
   whose language isn't saved yet gets the site's default, Arabic: an email is never in both languages (owner decision
   2026-11-24). An order's emails (the store's to its customer, Bastah's "new order" to the merchant) carry the order
   as a paper receipt (orderReceipt: its number, date, products with their pictures, totals and how it is paid) and at most the customer's
   first name and city, never his phone number or street address: the merchant opens the order in the dashboard for
   those. Nothing here holds a password or a secret. */

export type EmailLang = "ar" | "en";
type Button = { label: string; url: string };
export type EmailWords = {
  subject: string;
  heading: string;
  text: string;
  details?: EmailDetail[];
  /* an order written out like a receipt (orderReceipt) */
  receipt?: EmailReceipt;
  /* a cart reminder's sentences one by one, for its own look (cartReminderEmail) */
  cart?: EmailCart;
  button?: Button;
  parts?: { lang: EmailLang; heading: string; text: string; details?: EmailDetail[]; button?: Button }[];
};

const link = (path: string) => `https://${SITE_HOST}${path}`;
/* "3 طلبات جديدة", "11 طلبًا جديدًا" (Arabic counts take another form from 11 on) */
const arOrders = (n: number) => arCount(n, { one: "طلب جديد", two: "طلبان جديدان", few: "طلبات جديدة", many: "طلبًا جديدًا" });
/* written as everywhere else (components/moneyText.ts): "22", "18.50", "14.475" */
const jod = (total: string | number, lang: EmailLang) => `${moneyText(Number(total))} ${lang === "ar" ? "د.أ" : "JOD"}`;
/* an amount taken off ("-3.75 د.أ"): the minus and the number kept together left to right (Unicode isolate marks), so an
   Arabic line can't move the minus to the number's other end */
const jodOff = (n: string | number, lang: EmailLang) => `\u2066-${moneyText(Number(n))}\u2069 ${lang === "ar" ? "د.أ" : "JOD"}`;
/** An order's number as the emails write it, "#1042", kept left to right (Unicode isolate marks): in an Arabic line the
    "#" would otherwise land after the digits ("1042#"). Used in the merchant's notice texts too (server/orderNotices.ts). */
export const orderNo = (n: number | string) => `\u2066#${n}\u2069`;
/** A phone number or an email address as the emails write it, kept left to right (Unicode isolate marks), in a sentence
    or a details box: in Arabic a phone's "+" and digit groups would otherwise come out reversed ("4567 123 79 962+").
    Every phone an email shows goes through this. (Copied back into a phone field, the marks are dropped: components/phone.ts) */
export const ltr = (s: string) => (s ? `\u2066${s}\u2069` : "");
/* free text from elsewhere (a reason, a note, a ticket's subject) on one short line */
const line = (s: unknown, max = 200) => {
  const t = String(s ?? "").replace(/\s+/g, " ").trim();
  const cut = t.length > max ? `${t.slice(0, max - 1)}…` : t;
  /* kept apart from the sentence around it (Unicode isolate marks), so an English name in an Arabic line, or the other
     way round, keeps its own order and its brackets */
  return cut ? `⁨${cut}⁩` : cut;
};

/* "متجر عطور" and not "متجر متجر عطور": an Arabic sentence names a store as «متجر X», unless its name already starts with
   «متجر» (the name as `line` gave it, inside its isolate marks) */
const arStore = (name: string) => (/^\u2068?\s*متجر(\s|\u2069|$)/.test(name) ? name : `متجر ${name}`);

/** One email in both languages: the Arabic first, the English under it */
export function bothLangs(words: (lang: EmailLang) => EmailWords): EmailWords {
  const ar = words("ar");
  const en = words("en");
  return {
    subject: `${ar.subject} | ${en.subject}`,
    heading: `${ar.heading} · ${en.heading}`,
    text: `${ar.text}\n---\n${en.text}`,
    ...(ar.button && en.button ? { button: { label: `${ar.button.label} · ${en.button.label}`, url: en.button.url } } : {}),
    /* the email itself shows each language in its own block, right to left then left to right (email.ts) */
    parts: [
      { lang: "ar", heading: ar.heading, text: ar.text, ...(ar.details ? { details: ar.details } : {}), ...(ar.button ? { button: ar.button } : {}) },
      { lang: "en", heading: en.heading, text: en.text, ...(en.details ? { details: en.details } : {}), ...(en.button ? { button: en.button } : {}) },
    ],
  };
}

/** One email in one language only (owner decision 2026-11-24: never both): the reader's saved language (`lang` as read
    from the database, the language they use the site in), else `fallback` (the language of the page that caused it, when
    there is one), else Arabic, the site's default */
export function wordsIn(lang: unknown, words: (lang: EmailLang) => EmailWords, fallback?: unknown): { lang: EmailLang; words: EmailWords } {
  const l: EmailLang = lang === "ar" || lang === "en" ? lang : fallback === "en" || fallback === "ar" ? fallback : "ar";
  return { lang: l, words: words(l) };
}

/* ---------------- password reset (server/sendCode.ts) ---------------- */

/* a code's minutes as Arabic counts them: 10 or fewer, or more (a long code: server/longCodes.ts) */
const minutesAr = (m: number) => `${m} ${m > 10 ? "دقيقة" : "دقائق"}`;

/** The code for a forgotten password (the code is shown on its own by email.ts and is not in the text) */
export const resetCodeEmail = (lang: EmailLang, minutes = 10): EmailWords =>
  lang === "ar"
    ? {
        subject: "رمز إعادة تعيين كلمة المرور في بسطة",
        heading: "رمز إعادة تعيين كلمة المرور",
        text: `هذا رمزك لإعادة تعيين كلمة المرور في بسطة. ينتهي خلال ${minutesAr(minutes)}.\nإذا لم تطلبه فتجاهل هذه الرسالة.`,
      }
    : {
        subject: "Your Bastah password reset code",
        heading: "Password reset code",
        text: `This is your Bastah password reset code. It expires in ${minutes} minutes.\nIf you didn't ask for it, ignore this message.`,
      };

/* ---------------- the merchant's notices (server/notify.ts) ---------------- */

/* how a new order is paid, as its email says it: a cash order is a real order (cash on delivery, or on pickup), a card
   or CliQ one waits for the customer to pay the merchant. Never "a test order": the Orders page, Diwan and the sales
   count a cash order as a real one (NOTIF-007). The same words as the bell (components/content.ts orderHow). Empty
   when it isn't known. */
const orderHow = (lang: EmailLang, pay: string | undefined, fulfil: string | undefined) => {
  const ar = lang === "ar";
  if (pay === "cash" && fulfil === "none") return ar ? "الدفع نقدًا" : "cash";
  if (pay === "cash") return fulfil === "pickup" ? (ar ? "الدفع نقدًا عند الاستلام من المتجر" : "cash on pickup") : ar ? "الدفع عند الاستلام" : "cash on delivery";
  if (pay === "cliq") return ar ? "بانتظار الدفع عبر كليك" : "awaiting payment by CliQ";
  if (pay === "card") return ar ? "بانتظار الدفع بالبطاقة" : "awaiting payment by card";
  return "";
};

/** New orders on the store. `count` > 1: several came in within a few minutes, grouped into one email; `number`,
    `total`, `pay` and `fulfil` are then the newest one's. One order with the order itself at hand (`order`, read by
    server/notify.ts): "New order from Sara" with the whole order as a receipt (orderReceipt), so the merchant sees what
    to get ready without opening the dashboard; his customer's phone number and address stay in the dashboard. Without
    it (the order could not be read), its number, total and payment only. */
export function orderPlacedEmail(lang: EmailLang, p: { number: number | string; total: string | number; count: number; pay?: string; fulfil?: string; order?: ReceiptOrder }): EmailWords {
  const many = p.count > 1;
  const how = orderHow(lang, p.pay, p.fulfil);
  const button = { label: lang === "ar" ? "افتح الطلب" : "Open the order", url: link(`/orders?open=${p.number}`) };
  const o = !many ? p.order : undefined;
  /* the customer's first name only: the heading is a greeting, not his details */
  const first = o ? line(String(o.name ?? "").trim().split(/\s+/)[0] ?? "", 40) : "";
  if (lang === "ar")
    return many
      ? {
          subject: `${arOrders(p.count)} على متجرك`,
          heading: "طلبات جديدة",
          text: `وصل إلى متجرك ${arOrders(p.count)} في الدقائق الأخيرة.\nأحدثها الطلب رقم ${p.number} بمبلغ ${jod(p.total, lang)}${how ? `، ${how}` : ""}.`,
          button: { label: "افتح الطلبات", url: link("/orders") },
        }
      : o
        ? {
            subject: `طلب جديد رقم ${p.number}${first ? ` من ${first}` : ""}`,
            heading: first ? `طلب جديد من ${first}` : "طلب جديد",
            text: "وصل طلب جديد على متجرك، وهذه تفاصيله لتبدأ تجهيزه.\nعنوان العميل ورقم هاتفه في الطلب على لوحة التحكم.",
            receipt: orderReceipt(lang, o, "merchant"),
            button,
          }
        : {
            subject: `طلب جديد رقم ${p.number}`,
            heading: "طلب جديد",
            text: "وصل طلب جديد على متجرك. افتحه لترى ما طُلب وتجهّزه.",
            details: [
              { label: "رقم الطلب", value: orderNo(p.number) },
              { label: "المبلغ", value: jod(p.total, lang) },
              ...(how ? [{ label: "الدفع", value: how }] : []),
            ],
            button,
          };
  return many
    ? {
        subject: `${countNum(p.count)} new orders on your store`,
        heading: "New orders",
        text: `${countNum(p.count)} new orders came in on your store in the last few minutes.\nThe newest is order #${p.number}, ${jod(p.total, lang)}${how ? `, ${how}` : ""}.`,
        button: { label: "Open your orders", url: link("/orders") },
      }
    : o
      ? {
          subject: `New order #${p.number}${first ? ` from ${first}` : ""}`,
          heading: first ? `New order from ${first}` : "New order",
          text: "A new order came in on your store. Here is what was ordered, so you can start getting it ready.\nThe customer's address and phone number are in the order on your dashboard.",
          receipt: orderReceipt(lang, o, "merchant"),
          button,
        }
      : {
          subject: `New order #${p.number}`,
          heading: "New order",
          text: "A new order came in on your store. Open it to see what was ordered and get it ready.",
          details: [
            { label: "Order", value: orderNo(p.number) },
            { label: "Amount", value: jod(p.total, lang) },
            ...(how ? [{ label: "Payment", value: `${how[0].toUpperCase()}${how.slice(1)}` }] : []),
          ],
          button,
        };
}

/* ---------------- an order written out like a receipt (orderPlacedEmail above, orderNoticeFrame below) ---------------- */

/** What an order's emails show of it, as store_orders holds it (server/orderEmailData.ts reads it). `name`: the
    customer's name as he typed it; `items[].image`: the product's picture as the order saved it (an address on the
    site, "/media/…"); `city`: the city it goes to, as saved (either language); `shipBy`: who delivers it ("none":
    nothing to deliver); `feeOpen`: his own courier's fee not set, so the store confirms it. Never his phone or street
    address. */
export type ReceiptOrder = {
  number: number | string;
  store: string;
  name?: string;
  at: Date | string;
  items: { name: string; qty: number; price: number | string; size?: string; /* the colour chosen: its names */ colour?: { ar: string; en: string }; image?: string }[];
  subtotal: number | string;
  discount: number | string;
  delivery: number | string;
  total: number | string;
  coupon?: string | null;
  /* the discounts it got: a code, or the name customers saw; `ship`: free delivery. Left out: an older order, `coupon` alone */
  discounts?: { code: string; name: string; ship: boolean }[];
  pay: string;
  fulfil: string;
  shipBy?: string | null;
  feeOpen?: boolean | null;
  city?: string | null;
};

/* the most products a receipt names one by one; the rest are one line ("3 more products") */
const RECEIPT_ITEMS = { full: 12, short: 5 };

/* a city as saved on an order (either language), in the reader's language */
const cityIn = (city: string | null | undefined, lang: EmailLang) => {
  const c = String(city ?? "").trim();
  const i = Math.max(KNOWN_CITIES.ar.indexOf(c), KNOWN_CITIES.en.indexOf(c));
  return i >= 0 ? KNOWN_CITIES[lang][i] : line(c, 40);
};

/* a product's picture as a full address on Bastah's own site (mail apps load nothing else): the order keeps a path
   ("/media/…", which anyone can open: app/media/[id]/route.ts); anything else gets the letter tile instead. The file
   itself is sent, not a smaller copy: those are WebP, which Outlook on Windows doesn't show. */
const imageOf = (src: string | undefined) => (typeof src === "string" && /^\/(?!\/)[\w\-./%]*$/.test(src) && !src.includes("..") ? link(src) : undefined);
/* the letter a product's tile shows without a picture: its name's first letter */
const initialOf = (name: string) => (Array.from(name.replace(/[⁦-⁩]/g, "").trim())[0] ?? "•").toUpperCase();

/** An order as a paper receipt, in the reader's language (the owner's example, 2026-12-14: a food-delivery app's order
    email, for its content; the look is Bastah's own, server/emailLayout.ts receiptBox). `who`:
    - "customer": the store's "order confirmed" email to its customer (server/orderNotices.ts): the order's number,
      date and where it goes; each product with its picture, size, quantity and line price; the sums, the total, and
      how it is paid on the stamp;
    - "merchant": Bastah's "new order" email to the merchant, the same, with the payment as his Orders page says it
      ("cash on delivery", "awaiting payment by CliQ");
    - "short": the store's other order emails (on its way, delivered, refunded): the number, the products (picture,
      name, quantity) and the total. */
export function orderReceipt(lang: EmailLang, o: ReceiptOrder, who: "customer" | "merchant" | "short"): EmailReceipt {
  const ar = lang === "ar";
  const short = who === "short";
  const ships = o.shipBy !== "none";
  const pickup = ships && (o.fulfil === "pickup" || o.shipBy === "pickup");
  const city = cityIn(o.city, lang);
  const at = new Date(o.at);
  /* the store's name is the receipt's letterhead, so it isn't repeated among the facts */
  const facts: EmailDetail[] = [
    { label: ar ? "رقم الطلب" : "Order number", value: orderNo(o.number) },
    ...(short
      ? []
      : [
          ...(Number.isNaN(at.getTime()) ? [] : [{ label: ar ? "تاريخ الطلب" : "Order date", value: ammanTime(at, lang) }]),
          ...(!ships ? [] : pickup ? [{ label: ar ? "الاستلام" : "Delivery", value: ar ? "من المتجر" : "Pickup from the store" }] : city ? [{ label: ar ? "التوصيل" : "Delivery", value: ar ? `إلى ${city}` : `To ${city}` }] : []),
        ]),
  ];

  const list = o.items.filter((it) => it && Number(it.qty) > 0);
  const shown = list.slice(0, short ? RECEIPT_ITEMS.short : RECEIPT_ITEMS.full);
  const rest = list.slice(shown.length);
  const lineTotal = (it: { qty: number; price: number | string }) => roundFils(Number(it.qty) * Number(it.price));
  const items: ReceiptItem[] = shown.map((it) => {
    const name = line(it.name, PRODUCT_MAX.name);
    const image = imageOf(it.image);
    return {
      name,
      /* its size and colour, in the email's language (a colour named in one language only: that one) */
      ...(() => {
        const colour = it.colour ? line(colourName(it.colour, ar ? "ar" : "en"), 30) : "";
        const parts = [it.size ? (ar ? `المقاس: ${line(it.size, 30)}` : `Size: ${line(it.size, 30)}`) : "", colour ? (ar ? `اللون: ${colour}` : `Colour: ${colour}`) : ""].filter(Boolean);
        return parts.length ? { note: parts.join(" · ") } : {};
      })(),
      qty: Number(it.qty),
      ...(short ? {} : { price: jod(lineTotal(it), lang) }),
      ...(image ? { image } : {}),
      initial: initialOf(it.name),
    };
  });
  const more: ReceiptRow | undefined = rest.length
    ? {
        label: ar ? `منتجات أخرى (${rest.length})` : `${rest.length} more ${rest.length === 1 ? "product" : "products"}`,
        value: short ? `×${rest.reduce((k, it) => k + Number(it.qty), 0)}` : jod(rest.reduce((k, it) => k + lineTotal(it), 0), lang),
      }
    : undefined;
  const head = { store: line(o.store, 60), title: ar ? "إيصال الطلب" : "Order receipt" };
  const open = feeIsOpen({ feeOpen: o.feeOpen, delivery: o.delivery, ships: ships && !pickup });
  const total: ReceiptRow = { label: open ? feeOpenWords[lang].totalBefore : ar ? "المجموع" : "Total", value: jod(o.total, lang) };
  if (short) return { ...head, facts, items, ...(more ? { more } : {}), sums: [], total };

  /* delivery: its fee; free (a free delivery offer, or no fee); "the store confirms it" when his own courier has no fee
     set; no row for a pickup or an order with nothing to deliver */
  const fee = Number(o.delivery);
  const off = Number(o.discount);
  /* the discounts by name beside what they gave: the ones off the products or the order on the discount's row, a free
     delivery code on the delivery's. An older order kept only its code: it gave the discount when there is one, else
     the free delivery. Long names are cut, and past three only counted, so the row stays a row. */
  const got = o.discounts ?? (o.coupon ? [{ code: o.coupon, name: "", ship: !(off > 0) }] : []);
  const noteOf = (list: typeof got) => {
    const names = list.map((d) => (d.code ? `${ar ? "الكود" : "Code"}: ${line(d.code, 30)}` : line(d.name, 40))).filter(Boolean);
    const past = names.length - 3;
    const note = [...names.slice(0, 3), ...(past > 0 ? [ltr(`+${past}`)] : [])].join(ar ? "، " : ", ");
    return note ? { note } : {};
  };
  const deliveryRow: ReceiptRow[] = !ships || pickup
    ? []
    : [{ label: ar ? "رسوم التوصيل" : "Delivery fee", ...(fee > 0 || open ? {} : noteOf(got.filter((d) => d.ship && d.code))), value: fee > 0 ? jod(fee, lang) : open ? feeOpenWords[lang].byStore : ar ? "مجاني" : "Free" }];
  const sums: ReceiptRow[] = [
    { label: ar ? "المجموع الفرعي" : "Subtotal", value: jod(o.subtotal, lang) },
    ...deliveryRow,
    ...(off > 0 ? [{ label: ar ? "الخصم" : "Discount", ...noteOf(got.filter((d) => !d.ship)), value: jodOff(off, lang) }] : []),
  ];
  /* CliQ and card by their logo (the merchant's says the payment is still awaited), cash in words */
  const logo = o.pay === "cliq" || o.pay === "card" ? PAY_LOGOS[o.pay] : undefined;
  const how = logo ? (who === "merchant" ? (ar ? "بانتظار الدفع" : "awaiting payment") : "") : o.pay === "cash" ? CASH_WORDS[!ships ? "none" : pickup ? "pickup" : "delivery"][lang] : "";
  const stamp = how || logo ? { label: ar ? "طريقة الدفع" : "Payment", value: ar ? how : `${how.slice(0, 1).toUpperCase()}${how.slice(1)}`, ...(logo ? { logo } : {}) } : undefined;
  return { ...head, facts, items, ...(more ? { more } : {}), sums, total, ...(stamp ? { stamp } : {}) };
}

/** Bastah support replied to one of the merchant's tickets */
export const ticketRepliedEmail = (lang: EmailLang, p: { number: number | string; subject?: string }): EmailWords => {
  const subject = line(p.subject, 120);
  const button = { label: lang === "ar" ? "اعرض التذكرة" : "View the ticket", url: link(`/support?ticket=${p.number}`) };
  return lang === "ar"
    ? {
        subject: `ردّت بسطة على تذكرتك رقم ${p.number}`,
        heading: "ردّ جديد على تذكرتك",
        text: `ردّ فريق دعم بسطة على تذكرتك رقم ${p.number}${subject ? `: ${subject}` : ""}.\nافتح التذكرة لقراءة الرد.`,
        button,
      }
    : {
        subject: `Bastah replied to your ticket #${p.number}`,
        heading: "New reply on your ticket",
        text: `Bastah support replied to your ticket #${p.number}${subject ? `: ${subject}` : ""}.\nOpen the ticket to read the reply.`,
        button,
      };
};

/** A document the merchant sent was approved or not accepted (`note`: why it was not accepted, or the note staff
    added to an approval, when Bastah wrote one) */
export const documentStatusEmail = (lang: EmailLang, p: { name: string; approved: boolean; note?: string }): EmailWords => {
  const name = line(p.name, 120);
  const note = line(p.note);
  const button = { label: lang === "ar" ? "افتح بسطة" : "Open Bastah", url: link("/dashboard") };
  if (lang === "ar")
    return p.approved
      ? {
          subject: "تمت الموافقة على مستندك",
          heading: "تمت الموافقة على المستند",
          text: `تمت الموافقة على مستندك «${name}».${note ? `\nملاحظة من بسطة: ${note}` : ""}`,
          button,
        }
      : {
          subject: "لم يُقبل مستندك",
          heading: "لم يُقبل المستند",
          text: `لم يُقبل مستندك «${name}».${note ? `\nالسبب: ${note}` : ""}\nيمكنك إرسال مستند جديد من بسطة.`,
          button,
        };
  return p.approved
    ? {
        subject: "Your document was approved",
        heading: "Document approved",
        text: `Your document “${name}” was approved.${note ? `\nNote from Bastah: ${note}` : ""}`,
        button,
      }
    : {
        subject: "Your document was not accepted",
        heading: "Document not accepted",
        text: `Your document “${name}” was not accepted.${note ? `\nReason: ${note}` : ""}\nYou can send a new one from Bastah.`,
        button,
      };
};

/** Bastah suspended the store (`reason`: what Bastah wrote, when it did) */
export const shopSuspendedEmail = (lang: EmailLang, p: { reason?: string }): EmailWords => {
  const reason = line(p.reason);
  const button = { label: lang === "ar" ? "تواصل مع دعم بسطة" : "Contact Bastah support", url: link("/support") };
  return lang === "ar"
    ? {
        subject: "تم إيقاف متجرك على بسطة",
        heading: "تم إيقاف متجرك",
        text: `أوقفت بسطة متجرك، فلا يمكن للزبائن الطلب منه الآن.${reason ? `\nالسبب: ${reason}` : ""}\nإذا كان لديك سؤال فتواصل مع دعم بسطة.`,
        button,
      }
    : {
        subject: "Your Bastah store was suspended",
        heading: "Your store was suspended",
        text: `Bastah suspended your store, so customers can't order from it now.${reason ? `\nReason: ${reason}` : ""}\nIf you have a question, contact Bastah support.`,
        button,
      };
};

/** The store is open again */
/* "3 days" / «3 أيام», for the free start's words */
const daysText = (lang: EmailLang, n: number) => (lang === "ar" ? arCount(n, { one: "يوم واحد", two: "يومان", few: "أيام", many: "يومًا" }) : n === 1 ? "1 day" : `${n} days`);

/** The store's last free order came (server/freeStart.ts): `days` to choose a plan */
export const freeUsedEmail = (lang: EmailLang, p: { orders: number; days: number }): EmailWords => {
  const button = { label: lang === "ar" ? "اختر باقة" : "Choose a plan", url: link("/support?plan=any&about=start") };
  return lang === "ar"
    ? {
        subject: "استخدمت طلباتك المجانية: اختر باقة لمتجرك",
        heading: "استخدمت طلباتك المجانية",
        text: `وصل متجرك إلى ${p.orders} من الطلبات المجانية. المدة لاختيار باقة: ${daysText("ar", p.days)}، ومتجرك يستقبل الطلبات كالمعتاد خلالها.\nإن لم تختر باقة حتى ذلك الحين تتوقف الطلبات الجديدة مؤقتًا. طلباتك ومنتجاتك وتصميمك تبقى لك.`,
        button,
      }
    : {
        subject: "Your free orders are used: choose a plan for your store",
        heading: "Your free orders are used",
        text: `Your store reached its ${p.orders} free orders. You have ${daysText("en", p.days)} to choose a plan, and your store keeps taking orders meanwhile.\nIf you haven't chosen one by then, new orders pause. Your orders, products and design stay yours.`,
        button,
      };
};

/** Those days ended with no plan: new customer orders are paused */
export const freePausedEmail = (lang: EmailLang): EmailWords => {
  const button = { label: lang === "ar" ? "اختر باقة" : "Choose a plan", url: link("/support?plan=any&about=start") };
  return lang === "ar"
    ? {
        subject: "الطلبات الجديدة في متجرك متوقفة مؤقتًا",
        heading: "الطلبات الجديدة متوقفة مؤقتًا",
        text: "انتهت المدة لاختيار باقة، فتوقفت الطلبات الجديدة مؤقتًا. متجرك ومنتجاتك ما زالت ظاهرة، وطلباتك السابقة تكمل كالمعتاد.\nاختر باقة ليعود متجرك إلى استقبال الطلبات.",
        button,
      }
    : {
        subject: "New orders in your store are paused",
        heading: "New orders are paused",
        text: "Your time to choose a plan has ended, so new orders are paused. Your store and products are still visible, and your earlier orders carry on as usual.\nChoose a plan and your store takes orders again.",
        button,
      };
};

/* "18 January" / «18 يناير», for a plan's days (dates "2027-01-18") */
const planDay = (lang: EmailLang, d: string) => {
  const at = new Date(`${d}T00:00:00Z`);
  return Number.isNaN(at.getTime()) ? d : new Intl.DateTimeFormat(dateLocale(lang), { day: "numeric", month: "long", timeZone: "UTC" }).format(at);
};
const planNamed = (lang: EmailLang, plan: string) => (isPlanId(plan) ? planPhrase(plan, lang) : lang === "ar" ? "باقتك" : "your plan");
const renewButton = (lang: EmailLang, plan: string) => ({ label: lang === "ar" ? "جدّد باقتك" : "Renew your plan", url: link(`/support?plan=${isPlanId(plan) ? plan : "any"}&about=renew`) });

/** His plan's last paid day is near, or today (server/planRenewals.ts) */
export const planEndingEmail = (lang: EmailLang, p: { plan: string; days: number; until: string; stops: string | null }): EmailWords => {
  const button = renewButton(lang, p.plan);
  if (lang === "ar") {
    const when = p.days === 0 ? "اليوم" : p.days === 1 ? "غدًا" : `بعد ${p.days === 2 ? "يومين" : daysText("ar", p.days)}`;
    return {
      subject: `تنتهي باقتك ${when}: جدّدها`,
      heading: `تنتهي باقتك ${when}`,
      text: `آخر يوم مدفوع من ${planNamed("ar", p.plan)} هو ${planDay("ar", p.until)}. جدّدها ليبقى متجرك يستقبل الطلبات.${p.stops ? `\nإن لم تُجدَّد، تتوقف الطلبات الجديدة مؤقتًا يوم ${planDay("ar", p.stops)}.` : ""}`,
      button,
    };
  }
  const when = p.days === 0 ? "today" : p.days === 1 ? "tomorrow" : `in ${daysText("en", p.days)}`;
  return {
    subject: `Your plan ends ${when}: renew it`,
    heading: `Your plan ends ${when}`,
    text: `The last paid day of ${planNamed("en", p.plan)} is ${planDay("en", p.until)}. Renew it so your store keeps taking orders.${p.stops ? `\nIf it isn't renewed, new orders pause on ${planDay("en", p.stops)}.` : ""}`,
    button,
  };
};

/** That day passed, and the store still sells */
export const planLateEmail = (lang: EmailLang, p: { plan: string; until: string; stops: string | null }): EmailWords => {
  const button = renewButton(lang, p.plan);
  return lang === "ar"
    ? {
        subject: p.stops ? `انتهت باقتك: جدّدها قبل ${planDay("ar", p.stops)}` : "انتهت باقتك: جدّدها",
        heading: "انتهت المدة المدفوعة من باقتك",
        text: `كان آخر يوم مدفوع من ${planNamed("ar", p.plan)} هو ${planDay("ar", p.until)}. متجرك ما زال يستقبل الطلبات.${p.stops ? `\nإن لم تُجدَّد، تتوقف الطلبات الجديدة مؤقتًا يوم ${planDay("ar", p.stops)}. طلباتك ومنتجاتك وتصميمك تبقى لك.` : ""}`,
        button,
      }
    : {
        subject: p.stops ? `Your plan ended: renew it before ${planDay("en", p.stops)}` : "Your plan ended: renew it",
        heading: "Your plan's paid time has ended",
        text: `The last paid day of ${planNamed("en", p.plan)} was ${planDay("en", p.until)}. Your store still takes orders.${p.stops ? `\nIf it isn't renewed, new orders pause on ${planDay("en", p.stops)}. Your orders, products and design stay yours.` : ""}`,
        button,
      };
};

/** The days after it are over: new customer orders are paused */
export const planPausedEmail = (lang: EmailLang, p: { plan: string }): EmailWords => {
  const button = renewButton(lang, p.plan);
  return lang === "ar"
    ? {
        subject: "الطلبات الجديدة في متجرك متوقفة مؤقتًا",
        heading: "الطلبات الجديدة متوقفة مؤقتًا",
        text: "لم تُجدَّد باقتك، فتوقفت الطلبات الجديدة مؤقتًا. متجرك ومنتجاتك ما زالت ظاهرة، وطلباتك السابقة تكمل كالمعتاد.\nجدّد باقتك ليعود متجرك إلى استقبال الطلبات.",
        button,
      }
    : {
        subject: "New orders in your store are paused",
        heading: "New orders are paused",
        text: "Your plan wasn't renewed, so new orders are paused. Your store and products are still visible, and your earlier orders carry on as usual.\nRenew your plan and your store takes orders again.",
        button,
      };
};

export const shopReactivatedEmail = (lang: EmailLang): EmailWords => {
  const button = { label: lang === "ar" ? "افتح بسطة" : "Open Bastah", url: link("/dashboard") };
  return lang === "ar"
    ? { subject: "عاد متجرك للعمل على بسطة", heading: "عاد متجرك للعمل", text: "أعادت بسطة فتح متجرك، ويمكن للزبائن الطلب منه من جديد.", button }
    : { subject: "Your Bastah store is open again", heading: "Your store is open again", text: "Bastah reopened your store. Customers can order from it again.", button };
};

/** Bastah Ship could not deliver one of the store's orders (`note`: why) */
export const shipFailedEmail = (lang: EmailLang, p: { number: number | string; note?: string }): EmailWords => {
  const note = line(p.note);
  const button = { label: lang === "ar" ? "افتح الطلب" : "Open the order", url: link(`/orders?open=${p.number}`) };
  return lang === "ar"
    ? {
        subject: `تعذّر تسليم الطلب رقم ${p.number}`,
        heading: "تعذّر التسليم",
        text: `تعذّر على شحن بسطة تسليم الطلب رقم ${p.number}.${note ? `\nالسبب: ${note}` : ""}`,
        button,
      }
    : {
        subject: `Order #${p.number} could not be delivered`,
        heading: "Delivery failed",
        text: `Bastah Ship couldn't deliver order #${p.number}.${note ? `\nReason: ${note}` : ""}`,
        button,
      };
};

/** The merchant's 2-step sign-in was turned off: by Bastah's team (they could no longer get its codes), or by the
    merchant in Settings (`self`). A safety notice, so a merchant who never asked for it knows at once */
export const twoStepOffEmail = (lang: EmailLang, self = false): EmailWords => {
  const button = { label: lang === "ar" ? "افتح الإعدادات" : "Open Settings", url: link("/settings#two-step") };
  if (self)
    return lang === "ar"
      ? {
          subject: "أُوقف التحقق بخطوتين في حسابك على بسطة",
          heading: "أُوقف التحقق بخطوتين",
          text: "أُوقف التحقق بخطوتين في حسابك من الإعدادات، بكلمة المرور ورمز التحقق، فصار الدخول بكلمة المرور وحدها.\nيمكنك تشغيله من جديد من الإعدادات.\nإذا لم تكن أنت، فغيّر كلمة المرور الآن وتواصل مع دعم بسطة.",
          button,
        }
      : {
          subject: "2-step sign-in was turned off on your Bastah account",
          heading: "2-step sign-in is off",
          text: "2-step sign-in was turned off on your account in Settings, with your password and a verification code, so you now sign in with your password alone.\nYou can turn it on again in Settings.\nIf this wasn't you, change your password now and contact Bastah support.",
          button,
        };
  return lang === "ar"
    ? {
        subject: "أوقفت بسطة التحقق بخطوتين في حسابك",
        heading: "أُوقف التحقق بخطوتين",
        text: "أوقف فريق بسطة التحقق بخطوتين في حسابك، فصار الدخول بكلمة المرور وحدها.\nيمكنك تشغيله من جديد من الإعدادات.\nإذا لم تطلب هذا، فغيّر كلمة المرور الآن وتواصل مع دعم بسطة.",
        button,
      }
    : {
        subject: "Bastah turned off 2-step sign-in on your account",
        heading: "2-step sign-in is off",
        text: "Bastah's team turned off 2-step sign-in on your account, so you now sign in with your password alone.\nYou can turn it on again in Settings.\nIf you did not ask for this, change your password now and contact Bastah support.",
        button,
      };
};

/** 2-step sign-in was turned on in the merchant's Settings: its codes go to his email, or by WhatsApp to `phone`
    (partly hidden: never the whole number). A safety notice, so an owner who never asked for it (someone with his
    password set it to their own phone) knows at once. The same meaning as the bell's line (components/content.ts
    twoStepOnEmail / twoStepOnPhone). */
export const twoStepOnEmail = (lang: EmailLang, phone = ""): EmailWords => {
  const button = { label: lang === "ar" ? "افتح الإعدادات" : "Open Settings", url: link("/settings#two-step") };
  return lang === "ar"
    ? {
        subject: "شُغّل التحقق بخطوتين في حسابك على بسطة",
        heading: "شُغّل التحقق بخطوتين",
        text: `شُغّل التحقق بخطوتين في حسابك من الإعدادات، بكلمة المرور. ${phone ? `تصل رموز الدخول الآن عبر واتساب إلى ${ltr(phone)}.` : "تصل رموز الدخول الآن إلى بريدك."}\nإذا لم تكن أنت، فغيّر كلمة المرور الآن وتواصل مع دعم بسطة.`,
        button,
      }
    : {
        subject: "2-step sign-in was turned on for your Bastah account",
        heading: "2-step sign-in is on",
        text: `2-step sign-in was turned on for your account in Settings, with your password. ${phone ? `Sign-in codes now go on WhatsApp to ${ltr(phone)}.` : "Sign-in codes now go to your email."}\nIf this wasn't you, change your password now and contact Bastah support.`,
        button,
      };
};

/* ---------------- Diwan: a change to the staff, to the other owners ---------------- */

export type StaffChange = "added" | "deactivated" | "reactivated" | "passwordReset" | "twoStepReset" | "emailFixed";

/* the time in Jordan, e.g. "20 Nov 2026, 14:05" (Latin digits in Arabic too, as Diwan shows them) */
const ammanTime = (at: Date, lang: EmailLang) =>
  new Intl.DateTimeFormat(lang === "ar" ? "ar-EG-u-ca-gregory-nu-latn" : "en-GB", {
    timeZone: "Asia/Amman", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(at);

/** What changed on Diwan's staff, who did it and when. `target`: the member it was done to; `by`: who did it. */
export function staffChangeEmail(lang: EmailLang, p: { change: StaffChange; target: string; by: string; at: Date }): EmailWords {
  const target = line(p.target, 120);
  const by = line(p.by, 120);
  const when = ammanTime(p.at, lang);
  const button = { label: lang === "ar" ? "افتح سجل النشاط في ديوان" : "Open Diwan Activity", url: link("/diwan/activity") };
  if (lang === "ar") {
    const what: Record<StaffChange, [string, string]> = {
      added: ["أُضيف عضو جديد إلى فريق ديوان", `أُضيف ${target} إلى فريق ديوان.`],
      deactivated: ["أُوقف وصول عضو في ديوان", `أُوقف وصول ${target} إلى ديوان.`],
      reactivated: ["أُعيد وصول عضو في ديوان", `أُعيد وصول ${target} إلى ديوان.`],
      passwordReset: ["أُعيد تعيين كلمة مرور عضو في ديوان", `أُعطي ${target} كلمة مرور مؤقتة جديدة، وخرج من كل أجهزته.`],
      twoStepReset: ["أُلغي التحقق بخطوتين لعضو في ديوان", `أُلغي التحقق بخطوتين لـ ${target}، وخرج من كل أجهزته. سيُعدّه من جديد عند الدخول القادم.`],
      emailFixed: ["صُحّح بريد عضو في ديوان", `صُحّح بريد ${target} قبل أن يؤكّده. تصل رموز دخوله إلى هذا البريد من الآن.`],
    };
    const [subject, change] = what[p.change];
    return {
      subject,
      heading: "تغيير في فريق ديوان",
      text: `${change}\nإذا لم يكن هذا متوقعًا، افتح صفحة النشاط في ديوان الآن.`,
      details: [
        { label: "بواسطة", value: by },
        { label: "الوقت", value: `${when} (بتوقيت عمّان)` },
      ],
      button,
    };
  }
  const what: Record<StaffChange, [string, string]> = {
    added: ["A new member was added to Diwan", `${target} was added to Diwan's staff.`],
    deactivated: ["A Diwan member's access was turned off", `${target} can no longer sign in to Diwan.`],
    reactivated: ["A Diwan member's access was turned back on", `${target} can sign in to Diwan again.`],
    passwordReset: ["A Diwan member's password was reset", `${target} was given a new temporary password and signed out everywhere.`],
    twoStepReset: ["A Diwan member's 2-step was turned off", `2-step was turned off for ${target}, and they were signed out everywhere. They set up a new one at their next sign-in.`],
    emailFixed: ["A Diwan member's email was corrected", `The email of ${target} was corrected before they confirmed it. Their sign-in codes go to this address from now on.`],
  };
  const [subject, change] = what[p.change];
  return {
    subject,
    heading: "Diwan staff change",
    text: `${change}\nIf this wasn't expected, check Diwan's Activity page now.`,
    details: [
      { label: "By", value: by },
      { label: "When", value: `${when} (Amman time)` },
    ],
    button,
  };
}

/* ---------------- Diwan: a staff member's own codes (server/staffSignin.ts) ---------------- */

/** The 6-digit code that finishes a staff sign-in (the code is shown on its own by email.ts). `minutes`: how long it works. */
export const staffSigninCodeEmail = (lang: EmailLang, minutes: number): EmailWords =>
  lang === "ar"
    ? {
        subject: "رمز الدخول إلى ديوان",
        heading: "رمز الدخول إلى ديوان",
        text: `هذا رمز دخولك إلى ديوان، لوحة فريق بسطة.\nاكتبه في صفحة الدخول، وينتهي خلال ${minutes} دقائق.\nإذا لم تحاول الدخول، فهناك من يعرف كلمة مرورك: اطلب من مالك آخر في الفريق كلمة مرور جديدة لك الآن.`,
      }
    : {
        subject: "Your Diwan sign-in code",
        heading: "Diwan sign-in code",
        text: `Here is your code to sign in to Diwan, Bastah's staff console.\nType it on the sign-in page. It expires in ${minutes} minutes.\nIf you didn't try to sign in, someone knows your password: ask another owner on the team for a new one now.`,
      };

/** The code that confirms a new email a staff member typed in Diwan */
export const staffEmailCodeEmail = (lang: EmailLang, minutes: number): EmailWords =>
  lang === "ar"
    ? {
        subject: "أكّد بريدك الجديد في ديوان",
        heading: "تأكيد البريد الجديد",
        text: `هذا رمز تأكيد بريدك الإلكتروني الجديد في ديوان.\nاكتبه في صفحة الفريق، وينتهي خلال ${minutes} دقائق.\nإذا لم تطلبه فتجاهل هذه الرسالة.`,
      }
    : {
        subject: "Confirm your new Diwan email",
        heading: "Confirm your new email",
        text: `Here is the code to confirm your new email address in Diwan.\nType it on the Staff page. It expires in ${minutes} minutes.\nIf you didn't ask for it, you can ignore this email.`,
      };

/** To a staff member's CURRENT address, to approve a change to a new one (`to`: the new address, partly hidden): the code
    approves that address only */
export const staffEmailApproveEmail = (lang: EmailLang, minutes: number, to: string): EmailWords =>
  lang === "ar"
    ? {
        subject: "رمز الموافقة على تغيير بريدك في ديوان",
        heading: "الموافقة على تغيير البريد",
        text: `طُلب تغيير بريد حسابك في ديوان إلى ${line(to, 120)}. هذا رمز الموافقة على التغيير، وهو لهذا البريد وحده.\nاكتبه في صفحة الفريق، وينتهي خلال ${minutes} دقائق.\nإذا لم تطلبه فلا تكتبه لأحد، وأخبر مالكًا آخر في الفريق فورًا.`,
      }
    : {
        subject: "Approve the change of your Diwan email",
        heading: "Approve the email change",
        text: `Someone asked to change the email of your Diwan account to ${line(to, 120)}. Here is the code to approve it, for that address only.\nType it on the Staff page. It expires in ${minutes} minutes.\nIf it wasn't you, don't share this code, and tell another owner on the team right away.`,
      };

/** To a staff member's OLD address once their email changed (`to`: the new one, partly hidden) */
export const staffEmailChangedEmail = (lang: EmailLang, to: string): EmailWords =>
  lang === "ar"
    ? {
        subject: "تغيّر بريدك في ديوان",
        heading: "تغيّر بريد حسابك في ديوان",
        text: `تغيّر البريد الإلكتروني لحسابك في ديوان إلى ${line(to, 120)}.\nمن الآن تصل رموز الدخول إلى ديوان إلى البريد الجديد، لا إلى هذا البريد.\nإذا لم تكن أنت من غيّره، فأخبر مالكًا آخر في الفريق فورًا.`,
      }
    : {
        subject: "Your Diwan email was changed",
        heading: "Your Diwan email was changed",
        text: `The email of your Diwan account was changed to ${line(to, 120)}.\nFrom now on, Diwan's sign-in codes go to the new address, not to this one.\nIf it wasn't you, tell another owner on the team right away.`,
      };

/* ---------------- stock running low or out (server/notify.ts emailStockNotices) ---------------- */

/** Products an order took down: `out` ran out (none left), `low` reached the number the merchant set on them ("Warn me
    when the quantity reaches") with `left` still in stock. One product: about it, with a button to it; several: a
    line each, with a button to Products. Product names are the merchant's own words. */
export function stockAlertEmail(lang: EmailLang, p: { out: readonly { id: number; name: string }[]; low: readonly { id: number; name: string; left: number }[] }): EmailWords {
  const ar = lang === "ar";
  const one = p.out.length + p.low.length === 1 ? (p.out[0] ?? p.low[0]) : null;
  const name = (n: string) => line(n, PRODUCT_MAX.name);
  const button = one
    ? { label: ar ? "افتح المنتج" : "Open the product", url: link(`/products?open=${one.id}`) }
    : { label: ar ? "افتح المنتجات" : "Open your products", url: link("/products") };
  if (one && p.out.length)
    return ar
      ? {
          subject: `نفدت كمية «${name(one.name)}»`,
          heading: "نفدت كمية منتج",
          text: `نفدت كمية «${name(one.name)}» في متجرك، فلن يستطيع العملاء طلبه حتى تضيف كمية جديدة.`,
          button,
        }
      : {
          subject: `“${name(one.name)}” is out of stock`,
          heading: "A product ran out",
          text: `“${name(one.name)}” has run out in your store, so customers can't order it until you add more.`,
          button,
        };
  if (one)
    return ar
      ? {
          subject: `قاربت كمية «${name(one.name)}» على النفاد`,
          heading: "كمية منتج قاربت على النفاد",
          text: `بقي ${p.low[0].left} فقط من «${name(one.name)}» في متجرك.\nأضف كمية جديدة قبل أن تنفد.`,
          button,
        }
      : {
          subject: `“${name(one.name)}” is running low`,
          heading: "A product is almost out of stock",
          text: `Only ${p.low[0].left} of “${name(one.name)}” left in your store.\nAdd more before it runs out.`,
          button,
        };
  /* a row each in the details box: the product, then what is left of it */
  const details = [
    ...p.out.map((x) => ({ label: name(x.name), value: ar ? "نفدت الكمية" : "Out of stock" })),
    ...p.low.map((x) => ({ label: name(x.name), value: ar ? `بقي ${x.left} فقط` : `Only ${x.left} left` })),
  ];
  return ar
    ? {
        subject: "منتجات في متجرك تحتاج إلى كمية جديدة",
        heading: "تنبيه الكميات",
        text: "بعد تأكيد طلب، قلّت كمية هذه المنتجات في متجرك أو نفدت.\nأضف كمية جديدة من صفحة المنتجات.",
        details,
        button,
      }
    : {
        subject: "Products in your store need more stock",
        heading: "Stock alert",
        text: "An order was confirmed, and these products in your store are now low or out.\nAdd more stock on your Products page.",
        details,
        button,
      };
}

/* ---------------- a store's customer (server/storeCarts.ts) ---------------- */

/* "منتج واحد", "منتجان", "3 منتجات", "11 منتجًا", "100 منتج" (as the subject of a sentence) */
const arPieces = (n: number) => arCount(n, { one: "منتج واحد", two: "منتجان", few: "منتجات", many: "منتجًا" });

/** A store's automatic reminder of the cart its customer left (server/storeCarts.ts, sent by the reminders sweep; the
    merchant's preview on Marketing > Automatic reminders is drawn from this same function), in the language he shopped
    in. `cart` gives its sentences one by one: the email has its own look (server/emailLayout.ts cartHtmlOf); `text`,
    `details` and `receipt` hold the same words for the plain-text copy. What is in it is the merchant's choice (components/cartReminderRules.ts):
    - `message`: his own short words, on top (plain text, a paragraph per line; none when he wrote none in this language);
    - `items`: the cart's products with their pictures, quantities and prices and the cart's total (left out: the first
      few products are named in the text instead);
    - `code`: one of his discount codes, in the green panel over the button;
    and always the «أكمل طلبك» button back to the cart (`url` fills the basket again). `max`: the most reminders this cart
    can get from the store, said in the line under the email. The store's and the products' names are the merchant's
    words, each kept apart on one line (line). */
export function cartReminderEmail(
  lang: EmailLang,
  p: {
    store: string;
    count: number;
    products: string[];
    url: string;
    items?: { name: string; qty: number; price: number | string; size?: string; colour?: { ar?: string; en?: string } | null; image?: string }[] | null;
    total?: number | string;
    message?: string;
    code?: string;
    max: number;
  },
): EmailWords & { cart: EmailCart; foot: string } {
  const ar = lang === "ar";
  const store = line(p.store, 80);
  const shown = p.products.slice(0, 3).map((x) => line(x, 60)).filter(Boolean);
  const more = p.products.length > shown.length;
  const button = { label: ar ? "أكمل طلبك" : "Complete your order", url: p.url };
  const code = p.code ? line(p.code, 30) : "";
  /* his words, a paragraph per line, each line kept apart from the sentence direction around it */
  const message = (p.message ?? "").split("\n").map((x) => x.trim()).filter(Boolean).map((x) => `⁨${x}⁩`);
  const list = (p.items ?? []).filter((it) => it && Number(it.qty) > 0);
  const receipt: EmailReceipt | undefined = list.length
    ? (() => {
        const items: ReceiptItem[] = list.slice(0, RECEIPT_ITEMS.full).map((it) => {
          const colour = it.colour ? line(colourName(it.colour, lang), 30) : "";
          const note = [it.size ? (ar ? `المقاس: ${line(it.size, 30)}` : `Size: ${line(it.size, 30)}`) : "", colour ? (ar ? `اللون: ${colour}` : `Colour: ${colour}`) : ""].filter(Boolean).join(" · ");
          const image = imageOf(it.image);
          return { name: line(it.name, PRODUCT_MAX.name), ...(note ? { note } : {}), qty: Number(it.qty), price: jod(roundFils(Number(it.qty) * Number(it.price)), lang), ...(image ? { image } : {}), initial: initialOf(it.name) };
        });
        const rest = list.slice(items.length);
        const moreRow: ReceiptRow | undefined = rest.length
          ? { label: ar ? `منتجات أخرى (${rest.length})` : `${rest.length} more ${rest.length === 1 ? "product" : "products"}`, value: jod(roundFils(rest.reduce((k, it) => k + Number(it.qty) * Number(it.price), 0)), lang) }
          : undefined;
        const total = p.total ?? roundFils(list.reduce((k, it) => k + Number(it.qty) * Number(it.price), 0));
        return { store: line(p.store, 60), title: ar ? "سلتك" : "Your cart", facts: [], items, ...(moreRow ? { more: moreRow } : {}), sums: [], total: { label: ar ? "المجموع" : "Total", value: jod(total, lang) } };
      })()
    : undefined;
  /* the email's sentences, each on its own and all together as its text */
  const written = (cart: EmailCart) => ({
    text: [...cart.message, cart.waiting, ...(cart.code ? [cart.code.text] : []), cart.note].join("\n"),
    ...(receipt ? { receipt } : {}),
    ...(cart.code ? { details: [{ label: cart.code.label, value: cart.code.value }] } : {}),
    cart,
  });
  /* at most `max` emails about this cart: "رسالة واحدة", "رسالتين", "3 رسائل" */
  const max = Math.max(1, Math.floor(p.max) || 1);
  if (ar) {
    const names = shown.length ? `: ${shown.join("، ")}${more ? "…" : ""}` : "";
    const most = arCount(max, { one: "رسالة واحدة", two: "رسالتين", few: "رسائل", many: "رسالة" });
    return {
      subject: `سلتك في ${store} بانتظارك`,
      heading: "سلتك بانتظارك",
      ...written({
        message,
        waiting: receipt ? `ما زالت منتجاتك في سلتك في ${arStore(store)} بانتظارك.` : `ما زال في سلتك في ${arStore(store)} ${arPieces(p.count)}${names}.`,
        ...(code ? { code: { label: "كود الخصم", text: `استخدم كود الخصم ${code} عند إكمال طلبك.`, value: code } } : {}),
        note: "اضغط الزر لتعود إلى سلتك وتكمل طلبك. قد تتغير الأسعار أو الكميات المتوفرة قبل أن تطلب.",
      }),
      button,
      foot: `وصلتك هذه الرسالة لأنك كتبت بريدك الإلكتروني عند الطلب في هذا المتجر ولم تكمله. لن تصلك أكثر من ${most} عن هذه السلة، وتتوقف إذا أكملت طلبك أو أفرغت سلتك. أُرسلت عبر بسطة، ولا يُستقبل الرد عليها.`,
    };
  }
  const names = shown.length ? `: ${shown.join(", ")}${more ? "…" : ""}` : "";
  return {
    subject: `Your cart at ${store} is waiting`,
    heading: "Your cart is waiting",
    ...written({
      message,
      waiting: receipt ? `Your products are still waiting in your cart at ${store}.` : `You still have ${p.count === 1 ? "1 item" : `${countNum(p.count)} items`} in your cart at ${store}${names}.`,
      ...(code ? { code: { label: "Discount code", text: `Use the discount code ${code} when you finish your order.`, value: code } } : {}),
      note: "Press the button to go back to your cart and finish your order. Prices and stock may change before you order.",
    }),
    button,
    foot: `You got this email because you typed it at checkout on this store and didn't finish your order. You'll get at most ${max === 1 ? "1 email" : `${max} emails`} about this cart, and they stop once you order or empty your cart. Sent through Bastah; replies aren't read.`,
  };
}

/** "It's back": to a store's customer who pressed "Remind me when it's back" on a sold-out product (or a size of it),
    sent when the store's merchant says it is back (Marketing > Customer notifications, server/storeSignups.ts
    notifyBackInStock), in the language the customer asked in. `url`: the product's page on the store. The store's and
    the product's names are the merchant's words, each kept apart on one short line (line). `foot`: the line under the
    email (why it came: it is the one reminder they asked for, nothing more follows). */
export function backInStockEmail(lang: EmailLang, p: { store: string; product: string; size: string; /* a colour's name ("" none) */ colour?: string; url: string }): EmailWords & { foot: string } {
  const store = line(p.store, 80);
  const product = line(p.product, 80);
  const size = p.size ? line(p.size, 30) : "";
  const colour = p.colour ? line(p.colour, 30) : "";
  const button = { label: lang === "ar" ? "اطلبه الآن" : "Order it now", url: p.url };
  if (lang === "ar") {
    return {
      subject: `عاد ${product} إلى ${store}`,
      heading: "المنتج الذي طلبته متوفّر من جديد",
      text:
        `${product}${size || colour ? ` (${[size ? `المقاس ${size}` : "", colour ? `اللون ${colour}` : ""].filter(Boolean).join("، ")})` : ""} متوفّر الآن في ${arStore(store)}.\n` +
        "اضغط الزر لتفتح صفحته وتطلبه. الكمية محدودة وقد تنفد مرة أخرى.",
      button,
      foot: `وصلتك هذه الرسالة من ${arStore(store)} لأنك طلبت أن نخبرك عند توفّر هذا المنتج. هي رسالة واحدة ولن تصلك غيرها عنه. أُرسلت عبر بسطة، ولا يُستقبل الرد عليها.`,
    };
  }
  return {
    subject: `${product} is back at ${store}`,
    heading: "The product you asked about is back",
    text:
      `${product}${size || colour ? ` (${[size ? `size ${size}` : "", colour ? `colour ${colour}` : ""].filter(Boolean).join(", ")})` : ""} is available again at ${store}.\n` +
      "Press the button to open its page and order it. Stock is limited and may run out again.",
    button,
    foot: `You got this email from ${store} because you asked to be told when this product is back. It's the only one you'll get about it. Sent through Bastah; replies aren't read.`,
  };
}

/** The line under a store's campaign email (server/campaigns.ts), in the reader's language, with the words of its link
    that stops the store's campaigns. The rest of the email is the merchant's own words. */
export function campaignFoot(lang: EmailLang, store: string): { text: string; unsubscribe: string } {
  const s = line(store, 80);
  return lang === "ar"
    ? {
        text: `وصلتك هذه الرسالة من ${arStore(s)} لأنك طلبت منه أو اشتركت في نشرته البريدية. أُرسلت عبر بسطة، ولا يُستقبل الرد عليها.`,
        unsubscribe: "إلغاء الاشتراك في رسائل هذا المتجر",
      }
    : {
        text: `You got this email from ${s} because you ordered from it or joined its newsletter. Sent with Bastah; replies to it aren't read.`,
        unsubscribe: "Unsubscribe from this store's emails",
      };
}

/** The parts around a merchant's own message to one customer, sent by Bastah from its address under the store's name
    (server/customerMail.ts; owner, 19 Dec 2026: the customer's email stays hidden from the merchant): «راسل العميل» on an
    order (`order`: its number, shown in the details box) or his reply to a message from the store's contact form. The
    subject of a reply, the button to the store and the line under the email (why it came; replies to it aren't read,
    so the customer writes again from the store's page). The merchant's message is the email's text. */
export function customerMailFrame(lang: EmailLang, store: string, o: { order?: number | string } = {}): { replySubject: string; details?: EmailDetail[]; button: string; foot: string } {
  const s = line(store, 80);
  const details = o.order != null ? [{ label: lang === "ar" ? "الطلب" : "Order", value: orderNo(o.order) }] : undefined;
  return lang === "ar"
    ? {
        replySubject: `رد من ${arStore(s)}`,
        ...(details ? { details } : {}),
        button: "زيارة المتجر",
        foot:
          o.order != null
            ? `وصلتك هذه الرسالة من ${arStore(s)} بخصوص طلبك ${orderNo(o.order)}. أُرسلت عبر بسطة، ولا يُستقبل الرد عليها؛ للتواصل مع المتجر استخدم صفحته.`
            : `وصلتك هذه الرسالة من ${arStore(s)} ردًّا على رسالتك من نموذج التواصل في متجره. أُرسلت عبر بسطة، ولا يُستقبل الرد عليها؛ لتكتب له مجددًا استخدم نموذج التواصل في متجره.`,
      }
    : {
        replySubject: `Reply from ${s}`,
        ...(details ? { details } : {}),
        button: "Visit the store",
        foot:
          o.order != null
            ? `You got this email from ${s} about your order ${orderNo(o.order)}. Sent with Bastah; replies to it aren't read. To reach the store, use its page.`
            : `You got this email from ${s} in reply to your message from its contact form. Sent with Bastah; replies to it aren't read. To write again, use the store's contact form.`,
      };
}

/** A campaign's subject on the test the merchant sends himself */
export const campaignTestSubject = (lang: EmailLang, subject: string) => (lang === "ar" ? `[تجربة] ${subject}` : `[Test] ${subject}`);

/** The parts around a store's order email (server/orderNotices.ts) that the merchant doesn't write, in the customer's
    language: the order under his message (orderReceipt: the whole receipt on the "confirmed" email, the number, the
    products and the total on the others), the button to the store, and the line under the email (why it came). The
    "confirmed" email, the first the customer gets about his order, has a heading of its own too: "Thank you Sara for
    ordering from Perfume store" (the owner's example, 2026-12-14); the others keep the merchant's subject as their
    heading. His own subject and message are components/orderNoticeRules.ts. */
export function orderNoticeFrame(lang: EmailLang, step: string, o: ReceiptOrder): { heading?: string; receipt: EmailReceipt; button: string; foot: string } {
  const s = line(o.store, 80);
  /* his first name only, as the subject's {name} (server/orderNotices.ts): the whole name is typed by anyone at checkout,
     and a heading in Bastah's email must not carry a sentence of a stranger's under the store's name */
  const name = line(String(o.name ?? "").trim().split(/\s+/)[0] ?? "", 40);
  const thanks =
    step !== "confirmed" && step !== "received" ? undefined : lang === "ar" ? `شكرًا ${name ? `${name} ` : ""}لطلبك من ${arStore(s)}` : `Thank you${name ? ` ${name}` : ""} for ordering from ${s}`;
  const receipt = orderReceipt(lang, o, step === "confirmed" || step === "received" ? "customer" : "short");
  return lang === "ar"
    ? {
        ...(thanks ? { heading: thanks } : {}),
        receipt,
        button: "زيارة المتجر",
        foot: `وصلتك هذه الرسالة من ${arStore(s)} لأنك طلبت منه. أُرسلت عبر بسطة، ولا يُستقبل الرد عليها.`,
      }
    : {
        ...(thanks ? { heading: thanks } : {}),
        receipt,
        button: "Visit the store",
        foot: `You got this email from ${s} because you ordered from it. Sent with Bastah; replies to it aren't read.`,
      };
}

/** The line under the next-order code's own email (server/nextCodeEmails.ts)
    (server/nextOrderCodes.ts; owner, decision #37, made on delivery: 17 Dec 2026): the code and its last day (`ends`:
    YYYY-MM-DD) */
export function nextCodeLine(lang: EmailLang, code: string, ends: string): string {
  const day = new Intl.DateTimeFormat(lang === "ar" ? "ar-EG-u-ca-gregory-nu-latn" : "en-GB", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }).format(new Date(`${ends}T00:00:00Z`));
  const c = line(code, 20);
  return lang === "ar" ? `كود خصم لطلبك القادم: ${c}\nصالح حتى ${day}، لك وحدك ولمرة واحدة.` : `A discount code for your next order: ${c}\nValid until ${day}, for you only, once.`;
}

/** The line under the «وصلنا طلبك» email of an order placed while a next-order coupon ran: its code comes once it is
    delivered (server/nextOrderCodes.ts) */
export function nextLaterLine(lang: EmailLang): string {
  return lang === "ar" ? "سيصلك كود خصم لطلبك القادم عند استلامك هذا الطلب." : "You'll get a discount code for your next order once you receive this order.";
}

/** The email that gives a next-order code, within the hour after its order is delivered (server/nextCodeEmails.ts): its
    subject and opening words, with the order notices' fill-in words (nextCodeLine goes under them). `delivered` false: he
    picked it up, or nothing was delivered */
export function nextCodeEmail(lang: EmailLang, delivered = true): { subject: string; body: string } {
  return lang === "ar"
    ? { subject: "كود خصم لطلبك القادم من {المتجر}", body: `مرحبًا {الاسم}،\n${delivered ? "وصلك" : "اكتمل"} طلبك {رقم_الطلب}، وشكرًا لتسوّقك من {المتجر}.` }
    : { subject: "A discount code for your next order at {store}", body: `Hi {name},\nYour order {order} ${delivered ? "was delivered" : "is complete"}. Thank you for shopping at {store}.` };
}

/** The emails a store's customer gets about his return request (server/returns.ts returnMail): it arrived, it was accepted
    (or the store opened it for him), it was refused and why, and his money was given back, how much and how. The
    products he returns are under the words. */
export type ReturnMail = { kind: "requested" | "accepted" | "refused" | "refunded"; order: ReceiptOrder; lines: readonly { i: number; q: number }[]; reason: string; amount: number | null; pay: "cash" | "cliq" | null };
export function returnEmail(lang: EmailLang, m: ReturnMail): { subject: string; heading: string; text: string; receipt: EmailReceipt; button: string; foot: string } {
  const ar = lang === "ar";
  const s = line(m.order.store, 80);
  const store = ar ? arStore(s) : s;
  const no = orderNo(m.order.number);
  const first = line(String(m.order.name ?? "").trim().split(/\s+/)[0] ?? "", 40);
  const hi = ar ? `مرحبًا ${first || "عميلنا"}،` : `Hi ${first || "there"},`;
  const items = m.lines.flatMap(({ i, q }) => (m.order.items[i] ? [{ ...m.order.items[i], qty: q }] : []));
  const by = m.pay === "cliq" ? (ar ? "عبر كليك" : "by CliQ") : ar ? "نقدًا" : "in cash";
  const receipt: EmailReceipt = {
    ...orderReceipt(lang, { ...m.order, items }, "short"),
    title: ar ? "المنتجات المرتجعة" : "Returned products",
    total: m.kind === "refunded" && m.amount !== null ? { label: ar ? "المبلغ المُعاد" : "Money returned", value: jod(m.amount, lang) } : { label: ar ? "عدد القطع" : "Pieces", value: String(items.reduce((n, x) => n + Number(x.qty), 0)) },
  };
  const foot = orderNoticeFrame(lang, "shipping", m.order).foot;
  const why = m.reason ? line(m.reason, 500) : "";
  const w: [string, string, string] = ar
    ? {
        requested: [`وصل طلب الإرجاع للطلب ${no}`, "وصلنا طلب الإرجاع", `${hi}\nوصل طلب إرجاعك إلى ${store}. سيراجعه المتجر، وتصلك رسالة عند الرد.`],
        accepted: [`قُبل إرجاع الطلب ${no}`, "قُبل طلب الإرجاع", `${hi}\nقبِل ${store} إرجاع المنتجات أدناه. جهّزها كما وصلتك، وسيتواصل معك المتجر لاستلامها.`],
        refused: [`لم يُقبل إرجاع الطلب ${no}`, "لم يُقبل طلب الإرجاع", `${hi}\nراجع ${store} طلبك ولم يقبل الإرجاع.${why ? `\nالسبب: ${why}` : ""}\nللاستفسار، تواصل مع المتجر من صفحته.`],
        refunded: [`أُعيد مبلغ إرجاع الطلب ${no}`, "أُعيد المبلغ إليك", `${hi}\nاستلم ${store} المنتجات وأعاد إليك ${m.amount === null ? "المبلغ" : jod(m.amount, lang)} ${by}.`],
      }[m.kind] as [string, string, string]
    : {
        requested: [`We got your return request for order ${no}`, "We got your return request", `${hi}\nYour return request reached ${store}. The store will look at it, and you'll get an email with its answer.`],
        accepted: [`Your return for order ${no} was accepted`, "Your return was accepted", `${hi}\n${store} accepted the return of the products below. Keep them as they arrived, and the store will contact you to collect them.`],
        refused: [`Your return for order ${no} wasn't accepted`, "Your return wasn't accepted", `${hi}\n${store} looked at your request and didn't accept the return.${why ? `\nReason: ${why}` : ""}\nFor questions, contact the store from its page.`],
        refunded: [`Your money for order ${no} was returned`, "Your money was returned", `${hi}\n${store} received the products and gave you back ${m.amount === null ? "your money" : jod(m.amount, lang)} ${by}.`],
      }[m.kind] as [string, string, string];
  return { subject: w[0], heading: w[1], text: w[2], receipt, button: ar ? "زيارة المتجر" : "Visit the store", foot };
}

/** The code that opens an order's return page (app/api/public/store/<link>/return/code), sent to the email saved on it */
export function returnCodeEmail(lang: EmailLang, o: { store: string; number: number; minutes: number }): { subject: string; heading: string; text: string } {
  const s = line(o.store, 80);
  const no = orderNo(o.number);
  return lang === "ar"
    ? { subject: `رمز طلب الإرجاع للطلب ${no}`, heading: "رمز طلب الإرجاع", text: `هذا رمز فتح صفحة الإرجاع لطلبك ${no} من ${arStore(s)}.\nاكتبه في صفحة المتجر، وينتهي خلال ${minutesAr(o.minutes)}.\nإذا لم تطلبه، فتجاهل هذه الرسالة، ولا تعطِ الرمز لأحد.` }
    : { subject: `Your return code for order ${no}`, heading: "Your return code", text: `Here is the code to open the return page of your order ${no} from ${s}.\nType it on the store's page. It expires in ${o.minutes} minutes.\nIf you didn't ask for it, ignore this email and give the code to nobody.` };
}

/** A customer asked to return products of an order: to the merchant */
export const returnRequestedEmail = (lang: EmailLang, p: { number: number | string; name: string; count: number }): EmailWords => {
  const no = orderNo(p.number);
  const who = line(p.name, 40);
  const button = { label: lang === "ar" ? "اعرض طلب الإرجاع" : "View the return request", url: link("/orders/returns") };
  return lang === "ar"
    ? { subject: `طلب إرجاع جديد للطلب ${no}`, heading: "طلب إرجاع جديد", text: `طلب ${who || "عميل"} إرجاع منتجات من الطلب ${no}. عدد القطع: ${p.count}.\nافتح الطلب لترى السبب والصور، ثم اقبله أو ارفضه.`, button }
    : { subject: `New return request for order ${no}`, heading: "New return request", text: `${who || "A customer"} asked to return products from order ${no}. Pieces: ${p.count}.\nOpen the request to see the reason and photos, then accept or refuse it.`, button };
};

/** A store's invoice email to its customer (server/invoiceEmails.ts): his order in short (orderReceipt "short") and a
    button to his invoice's page, where he views it, prints it or saves it as a PDF. Sent from the store, with the same
    line under it as the store's order emails. */
export function invoiceEmail(lang: EmailLang, o: ReceiptOrder): { subject: string; heading: string; text: string; receipt: EmailReceipt; button: string; foot: string } {
  const s = line(o.store, 80);
  const first = line(String(o.name ?? "").trim().split(/\s+/)[0] ?? "", 40);
  const no = orderNo(o.number);
  const receipt = orderReceipt(lang, o, "short");
  const foot = orderNoticeFrame(lang, "shipping", o).foot;
  return lang === "ar"
    ? {
        subject: `فاتورة طلبك ${no} من ${arStore(s)}`,
        heading: `فاتورتك من ${arStore(s)}`,
        text: `مرحبًا ${first || "عميلنا"}،\nفاتورة طلبك ${no} جاهزة. افتحها من الزر أدناه لتعرضها أو تطبعها أو تحفظها بصيغة PDF.\nالرابط خاص بطلبك، فلا تشاركه إلا مع من تريد.`,
        receipt,
        button: "عرض الفاتورة",
        foot,
      }
    : {
        subject: `Your invoice for order ${no} from ${s}`,
        heading: `Your invoice from ${s}`,
        text: `Hi ${first || "there"},\nThe invoice for your order ${no} is ready. Open it with the button below to view it, print it or save it as a PDF.\nThe link is private to your order, so share it only with people you choose.`,
        receipt,
        button: "View invoice",
        foot,
      };
}

/* ---------------- a merchant's codes (server/emailVerify.ts) ---------------- */

export type CodeEmailPurpose = "signup" | "login" | "twostep" | "change-old" | "change" | "close";

/** The email that carries a merchant's 6-digit code (the code is shown large on its own by emailLayout.ts, never in the
    text): creating an account, signing in with 2-step on, changing 2-step in Settings, approving a new email from the
    current one, and confirming the new one. `minutes`: how long it works; `to`: for an approval, the new address it
    approves, already partly hidden, so the owner sees at once a change to an address that isn't his. */
export function codeEmail(purpose: CodeEmailPurpose, lang: EmailLang, minutes: number, to = ""): EmailWords {
  const m = minutes;
  if (lang === "ar") {
    const w = {
      signup: ["رمز إنشاء حسابك في بسطة", "أكّد بريدك الإلكتروني", `أهلًا بك في بسطة! هذا رمز إنشاء حسابك.\nاكتبه في صفحة التسجيل، وينتهي خلال ${minutesAr(m)}.\nإذا لم تطلبه فتجاهل هذه الرسالة.`],
      login: ["رمز تسجيل الدخول إلى بسطة", "رمز تسجيل الدخول", `هذا رمز تسجيل دخولك إلى بسطة.\nاكتبه في صفحة تسجيل الدخول، وينتهي خلال ${m} دقائق.\nإذا لم تحاول تسجيل الدخول فغيّر كلمة المرور الآن.`],
      twostep: ["رمز التحقق بخطوتين في بسطة", "رمز التحقق بخطوتين", `هذا رمزك لتغيير إعداد التحقق بخطوتين في بسطة.\nاكتبه في صفحة الإعدادات، وينتهي خلال ${m} دقائق.\nإذا لم تطلبه فغيّر كلمة المرور الآن.`],
      "change-old": ["رمز الموافقة على تغيير بريدك في بسطة", "الموافقة على تغيير البريد", `طُلب تغيير بريد حسابك في بسطة${to ? ` إلى ⁨${to}⁩` : ""}. هذا رمز الموافقة على التغيير، وهو لهذا البريد وحده.\nاكتبه في صفحة الإعدادات، وينتهي خلال ${m} دقائق.\nإذا لم تطلبه فلا تكتبه لأحد، وغيّر كلمة المرور الآن.`],
      change: ["أكّد بريدك الجديد في بسطة", "تأكيد البريد الإلكتروني الجديد", `هذا رمز تأكيد بريدك الإلكتروني الجديد في بسطة.\nاكتبه في صفحة الإعدادات، وينتهي خلال ${m} دقائق.\nإذا لم تطلبه فتجاهل هذه الرسالة.`],
      close: ["رمز طلب إغلاق حسابك في بسطة", "طلب إغلاق الحساب", `هذا رمز تأكيد طلب إغلاق حسابك في بسطة.\nاكتبه في صفحة الإعدادات، وينتهي خلال ${m} دقائق.\nإذا لم تطلبه فلا تكتبه لأحد، وغيّر كلمة المرور الآن.`],
    }[purpose];
    return { subject: w[0], heading: w[1], text: w[2] };
  }
  const w = {
    signup: ["Your Bastah sign-up code", "Confirm your email", `Welcome to Bastah! Here is the code to create your account.\nType it on the sign-up page. It expires in ${m} minutes.\nIf you didn't ask for it, you can ignore this email.`],
    login: ["Your Bastah sign-in code", "Sign-in code", `Here is your code to sign in to Bastah.\nType it on the sign-in page. It expires in ${m} minutes.\nIf you didn't try to sign in, change your password now.`],
    twostep: ["Your Bastah 2-step code", "2-step sign-in code", `Here is your code to change 2-step sign-in on Bastah.\nType it in Settings. It expires in ${m} minutes.\nIf you didn't ask for it, change your password now.`],
    "change-old": ["Approve the change of your Bastah email", "Approve the email change", `Someone asked to change the email of your Bastah account${to ? ` to ${to}` : ""}. Here is the code to approve it, for that address only.\nType it in Settings. It expires in ${m} minutes.\nIf it wasn't you, don't share this code, and change your password now.`],
    change: ["Confirm your new Bastah email", "Confirm your new email", `Here is the code to confirm your new Bastah email address.\nType it in Settings. It expires in ${m} minutes.\nIf you didn't ask for it, you can ignore this email.`],
    close: ["Your code to close your Bastah account", "Close account request", `Here is the code to confirm your request to close your Bastah account.\nType it in Settings. It expires in ${m} minutes.\nIf you didn't ask for it, don't share this code, and change your password now.`],
  }[purpose];
  return { subject: w[0], heading: w[1], text: w[2] };
}

/** After a merchant's email changed: to the OLD address (app/api/account/emailSteps.ts noticeOldEmail), so the owner
    hears of a change he did not make. `to`: the new address, already partly hidden. */
export const emailChangedEmail = (lang: EmailLang, to: string): EmailWords =>
  lang === "ar"
    ? {
        subject: "تغيّر البريد الإلكتروني لحسابك في بسطة",
        heading: "تغيّر بريد حسابك",
        text: `تغيّر البريد الإلكتروني لحسابك في بسطة إلى ⁨${to}⁩.
من الآن تصل رسائل بسطة ورموز تسجيل الدخول إلى البريد الجديد، لا إلى هذا البريد.
إذا لم تكن أنت من غيّره، فغيّر كلمة المرور فورًا وتواصل مع دعم بسطة.`,
      }
    : {
        subject: "Your Bastah email was changed",
        heading: "Your account's email was changed",
        text: `The email of your Bastah account was changed to ${to}.
From now on, Bastah's emails and sign-in codes go to the new address, not to this one.
If it wasn't you, change your password right away and contact Bastah support.`,
      };

/* ---------------- Bastah's own campaigns to merchants (server/merchantCampaigns.ts) ---------------- */

/** The line under Bastah's campaign email to a merchant, with the words of its link that stops Bastah's marketing
    emails. The rest of the email is what Bastah's team wrote in Diwan. */
export const bastahCampaignFoot = (lang: EmailLang): { text: string; link: string } =>
  lang === "ar"
    ? { text: "وصلتك هذه الرسالة لأن لديك متجرًا على بسطة. لا يُستقبل الرد عليها.", link: "إيقاف رسائل بسطة التسويقية" }
    : { text: "You got this email because you have a store on Bastah. Replies to it aren't read.", link: "Stop Bastah's marketing emails" };

/* ---------------- not sent yet: sample only (scripts/email-samples.mjs) ----------------
   The owner asked for a sample of every email (2026-12-14). This one reaches the merchant's bell today but not his
   mailbox; its words wait here so the day it is emailed (server/notify.ts EMAILED) it reads as the sample did. */

/** NOT SENT YET. An announcement from Bastah's team (Diwan > Announcements), which today shows only in the merchant's
    bell: its title and text are what the team wrote, in his language. */
export function announcementEmail(lang: EmailLang, p: { title: string; body: string }): EmailWords {
  const ar = lang === "ar";
  return {
    subject: ar ? `إعلان من بسطة: ${line(p.title, 100)}` : `From Bastah: ${line(p.title, 100)}`,
    heading: line(p.title, 120),
    text: p.body,
    button: { label: ar ? "افتح بسطة" : "Open Bastah", url: link("/dashboard") },
  };
}

/** A visitor sent a message from the store's contact form (server/storeContact.ts): who, how to reply, and the message.
    Nothing the visitor typed is in the subject or Bastah's own paragraphs: his name and message are shown only in the
    details box, each under its own label, so a message can never read as Bastah's words. The email has no "Reply" to the
    visitor (that would show the merchant his full address, owner 19 Dec 2026): its button opens the message in the
    dashboard's bell (`reply`: the notice's id), where his reply goes out from Bastah. */
export const contactMessageEmail = (lang: EmailLang, p: { name: string; email?: string; phone?: string; message: string; reply?: string | number }): EmailWords => {
  const ar = lang === "ar";
  /* the message as the visitor wrote it, line by line (the layout escapes it) */
  const message = cutText(String(p.message ?? ""), 2000);
  const replyId = /^\d{1,18}$/.test(String(p.reply ?? "")) ? String(p.reply) : "";
  const button = replyId ? { label: ar ? "الرد من بسطة" : "Reply in Bastah", url: link(`/dashboard?reply=${replyId}`) } : { label: ar ? "افتح بسطة" : "Open Bastah", url: link("/dashboard") };
  const details = [
    { label: ar ? "الاسم" : "Name", value: cutText(String(p.name ?? ""), 80) },
    ...(p.email ? [{ label: ar ? "البريد" : "Email", value: ltr(p.email) }] : []),
    ...(p.phone ? [{ label: ar ? "الهاتف" : "Phone", value: ltr(p.phone) }] : []),
    { label: ar ? "الرسالة" : "Message", value: message, long: true },
  ];
  return ar
    ? { subject: "رسالة جديدة من نموذج التواصل في متجرك", heading: "رسالة جديدة من نموذج التواصل", text: `أرسل لك زائر رسالة من نموذج التواصل في متجرك. اسمه ورسالته أدناه كما كتبهما. للرد عليه اضغط «الرد من بسطة»: يصله ردّك من بسطة باسم متجرك ويبقى بريده مخفيًا${p.phone ? "، أو اتصل بهاتفه" : ""}.`, details, button }
    : { subject: "New message from your store's contact form", heading: "New message from your contact form", text: `A visitor sent you a message from your store's contact form. Their name and message are below as they wrote them. To reply, press "Reply in Bastah": your reply reaches them from Bastah under your store's name, and their email stays hidden${p.phone ? ", or call their phone" : ""}.`, details, button };
};

/* One reminder email, as it is sent and as the merchant's preview shows it: the store's choice (`auto`), the cart's lines
   and total, the code (or ""), and how many reminders this cart can get in all (`max`). Sent by server/storeCarts.ts;
   the platform tour draws its preview with it too (components/CartAutoReminders.tsx), as no server has its store. */
export function reminderEmail(lang: "ar" | "en", o: { store: string; slug: string; url: string; items: Record<string, unknown>[]; total: number; auto: CartAuto; code: string; max: number }): Omit<Email, "to"> {
  const words = cartReminderEmail(lang, {
    store: o.store,
    count: o.items.reduce((n, it) => n + (Number(it.qty) || 0), 0),
    products: o.items.map((it) => lineName(it, lang)).filter(Boolean),
    url: o.url,
    items: o.auto.items
      ? o.items.map((it) => ({
          name: lineName(it, lang),
          qty: Number(it.qty) || 0,
          price: Number(it.price) || 0,
          ...(typeof it.size === "string" && it.size ? { size: it.size } : {}),
          ...(it.colour && typeof it.colour === "object" && !Array.isArray(it.colour) ? { colour: it.colour as { ar?: string; en?: string } } : {}),
          ...(typeof it.image === "string" ? { image: it.image } : {}),
        }))
      : null,
    total: o.total,
    /* his message in the cart's language; one he wrote only in the other language goes as he wrote it, never an empty
       one (a cart kept in a language his reminders page did not ask him: the store's language changed since he wrote it) */
    message: o.auto.message ? (o.auto.text[lang].trim() ? o.auto.text[lang] : o.auto.text[lang === "ar" ? "en" : "ar"]) : "",
    code: o.code,
    max: o.max,
  });
  return {
    lang,
    subject: words.subject,
    heading: words.heading,
    text: words.text,
    ...(words.receipt ? { receipt: words.receipt } : {}),
    ...(words.details ? { details: words.details } : {}),
    cart: words.cart,
    button: words.button,
    sender: o.store,
    contact: storeHome(o.slug),
    foot: { lang, text: words.foot },
  };
}
