import { timingSafeEqual } from "node:crypto";
import { storeHome } from "@/components/campaignRules";
import { dateLocale, type Lang } from "@/components/content";
import { pagesForShow } from "@/components/diwan/platformSettings";
import { feeIsOpen } from "@/components/feeOpen";
import { CASH_WORDS } from "@/components/customerOrderWords";
import { noticeWay } from "@/components/orderNoticeRules";
import { BOARD_STAGES, INVOICE_KEY, invoiceWords, type InvoiceSettings } from "@/components/ordersContent";
import { cleanInvoice, taxNumber } from "@/components/records";
import { safeStoredImage } from "@/components/safe";
import { cleanSetup } from "@/components/safeAccount";
import { safePicture, sanitizePages } from "@/components/safeDesign";
import { colourName, inLang, KNOWN_CITIES, lineColour } from "@/components/safeOrder";
import { latin } from "@/components/digits";
import { JORDAN_TZ } from "@/components/jordanTime";
import { sheetVat, vatOrderOfRow } from "@/components/sheetVat";
import { invoiceCarrier } from "@/components/invoiceCarrier";
import { jordanNumber } from "@/components/phone";
import { SITE_HOST, storeUrl } from "@/components/siteAddress";
import { lineName } from "@/components/productWords";
import type { SheetData } from "@/components/InvoiceSheet";
import { shownInvoiceSettings, shownSheet } from "@/components/invoiceShown";
import type { LogoConfig } from "@/components/storefront/config";
import { reserveTry } from "./auth";
import { shopOf } from "./campaigns";
import { blind } from "./crypto";
import { db } from "./db";
import { emailOn, sendEmail } from "./email";
import { invoiceEmail } from "./emailWords";
import { startingPages } from "./legalPages";
import { orderForEmail } from "./orderEmailData";
import { storeReturns } from "./returns";
import { readSetting, readSettings } from "./settings";
import { returnDaysOf } from "@/components/returnsPromise";

/* The store's invoice, emailed to its customer (owner, 14 Dec 2026: «متى تُرسل الفاتورة» now sends it).

   The merchant picks on «تخصيص الفواتير» the order status his invoice goes out at (components/ordersContent.ts
   INVOICE_SEND_AT: confirmed, on its way or delivered; saved in his invoice settings, "seen-invoice"). When one of his
   store's orders reaches that status or a later stage of the board (BOARD_STAGES; server/storeOrders.ts
   setStoreOrderStatus, server/shipOrders.ts markShipOrder, which can jump stages), invoiceEmailSoon sends the customer
   one email from the store with a button to the invoice. It goes when:
   - Diwan has invoice emails on (platform setting invoice_emails);
   - the new status is the one the store's invoice settings name, or a later stage;
   - the order has the customer's email, and the store isn't suspended;
   - the order never got its invoice (store_invoice_emails_sent, one row per order, claimed before sending, given back
     on failure), so moving an order back and forth, or the store changing its choice later, never sends it twice;
   - the store is under Diwan's daily number of order emails (order_notices.perDay, shared with the order emails but
     not «وصلنا طلبك», which has its own: server/orderNotices.ts).
   It never stops or slows the status change; a failure is only logged. Nothing is logged of the address.

   The invoice is a link, not an attached PDF: the app makes no PDFs (the merchant prints the A4 sheet from his browser),
   and a link needs no new library, can't carry a forged attachment, and stops working when Diwan switches invoice emails
   off. The link is /invoice?t=<token>: the store's id, the order's id, the time the email was sent and a keyed signature
   of all three (server/crypto.ts blind), so it can't be made up for another order, nor made to last longer by changing
   its time. Anyone holding it can open that one invoice without signing in, as with the private document links; the
   page (app/invoice) draws the same A4 sheet the merchant prints, with his saved invoice settings, from the order as the
   server keeps it, and lets the customer print it or save it as a PDF.

   What the link can't do (owner, 14 Dec 2026):
   - it works for Diwan's number of days from when it was sent (invoice_emails.days, 90 to start), then says it has
     expired, with the store's name and a way to reach it;
   - it stops at once when the order is cancelled or deleted ("no longer available"), or Diwan turns invoice emails off;
   - its sheet carries less about the customer than the merchant's own: his name, the city and only the start of the
     street (the rest hidden), and any phone number in the order's note masked to its last 3 digits. This is done here,
     so the full address and numbers never reach the browser. */

const isDev = () => process.env.NODE_ENV !== "production";
const masked = (to: string) => `${to.split("@")[0]?.slice(0, 1) ?? ""}…@${to.split("@")[1] ?? ""}`;
const text = (v: unknown) => (v == null ? "" : String(v));
const parse = (v: unknown): unknown => {
  try {
    return typeof v === "string" && v ? JSON.parse(v) : null;
  } catch {
    return null;
  }
};
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/* ---------------- the link ---------------- */

const invoiceSig = (accountId: string, orderId: string, sent: string) => blind(`invoice-link:${accountId}:${orderId}:${sent}`).slice(0, 32);
const TOKEN = /^(\d{1,18})-(\d{1,18})-(\d{9,11})-([0-9a-f]{32})$/;

/** The token of one order's invoice link, sent at `sent` (seconds since 1970; now by default) */
export const invoiceToken = (accountId: string, orderId: string, sent = Math.floor(Date.now() / 1000)) => `${accountId}-${orderId}-${sent}-${invoiceSig(accountId, orderId, String(sent))}`;
/** The page an invoice email's button opens (app/invoice) */
export const invoicePage = (token: string) => `https://${SITE_HOST}/invoice?t=${token}`;

/** The store and the order a link names, and when it was sent, when its signature is right; else null */
export function readInvoiceToken(t: unknown): { accountId: string; orderId: string; sent: number } | null {
  const m = typeof t === "string" ? TOKEN.exec(t) : null;
  if (!m) return null;
  const want = Buffer.from(invoiceSig(m[1], m[2], m[3]));
  const got = Buffer.from(m[4]);
  return want.length === got.length && timingSafeEqual(want, got) ? { accountId: m[1], orderId: m[2], sent: Number(m[3]) } : null;
}

/* ---------------- sending ---------------- */

/** The store's saved invoice settings, cleaned (none saved: the starting ones) */
async function invoiceSettingsOf(accountId: string): Promise<InvoiceSettings> {
  const { rows } = await (await db()).query(`SELECT value FROM store_data WHERE account_id = $1 AND key = $2`, [accountId, INVOICE_KEY]);
  return cleanInvoice(parse(rows[0]?.value));
}

/** Emails the customer his invoice if this new status is the one the store sends it at (see the top of this file).
    Never throws and never waits: call it once the status change is committed. */
export function invoiceEmailSoon(accountId: string | number, orderId: string | number, status: string): void {
  void sendInvoiceEmail(String(accountId), String(orderId), status).catch((e) => console.error(`[invoice emails] ${status} could not be sent:`, (e as Error)?.message ?? e));
}

async function sendInvoiceEmail(accountId: string, orderId: string, status: string): Promise<void> {
  if (!emailOn() && !isDev()) return;
  if (!(await readSetting("invoice_emails")).on) return;
  const settings = await invoiceSettingsOf(accountId);
  /* this status is the chosen one or a later stage of the board (Bastah Ship can take an order from confirmed straight
     to delivered, and a cash order can go from new to delivered: the chosen stage was passed, not skipped) */
  const stages = BOARD_STAGES as readonly string[];
  const want = stages.indexOf(settings.sendStatuses[settings.sendStatuses.length - 1] ?? "delivered");
  if (want < 0 || stages.indexOf(status) < want) return;
  const pool = await db();
  const shop = await shopOf(pool, accountId);
  if (!shop || shop.status === "suspended") return;
  const o = await orderForEmail(pool, accountId, { id: orderId }, shop.store, "customer");
  const to = o?.email ?? "";
  if (!o || !to) return;

  /* the day's allowance first (the same one as the order emails), then the claim: two changes at once can't both send */
  const { perDay } = await readSetting("order_notices");
  const back = reserveTry(`order-notice-shop:${accountId}`, perDay, 24 * 60);
  if (!back) return void console.warn(`[invoice emails] store ${accountId} reached its ${perDay} order emails for the day`);
  /* once per order, whatever status it went at (order_id is unique: server/schema.ts) */
  const claimed = await pool.query(`INSERT INTO store_invoice_emails_sent (order_id, status) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING 1`, [orderId, status]);
  if (!claimed.rows.length) return back();
  const unclaim = () => pool.query(`DELETE FROM store_invoice_emails_sent WHERE order_id = $1`, [orderId]).catch(() => {});

  const lang = o.lang === "en" ? "en" : "ar";
  const w = invoiceEmail(lang, o);
  const email = {
    to,
    lang,
    subject: w.subject,
    heading: w.heading,
    text: w.text,
    receipt: w.receipt,
    sender: shop.store,
    contact: storeHome(shop.slug),
    button: { label: w.button, url: invoicePage(invoiceToken(accountId, orderId)) },
    foot: { lang, text: w.foot },
  } as const;
  if (!emailOn()) {
    /* development without email: the claim stays (as if it went), so the once-per-order rule can be tried */
    back();
    console.info(`[dev] invoice email at "${status}" for order #${o.number} to ${masked(to)} in ${lang} (email is off, nothing was sent): ${w.subject} ${email.button.url}`);
    return;
  }
  try {
    await sendEmail(email);
  } catch (e) {
    back();
    await unclaim();
    throw e;
  }
}

/* ---------------- the invoice page ---------------- */

/** What the invoice page (app/invoice) draws: the store's saved invoice settings, the order as the sheet prints it, and
    the store's face (its logo resolved on the page, storefront/parts.tsx resolveLogo). `marks`: Diwan lets invoices
    carry their watermark and stamp (invoice_marks). */
export type InvoiceView = {
  settings: InvoiceSettings;
  data: SheetData;
  marks: boolean;
  store: { name: string; color: string; url: string; logo: LogoConfig | null; setupLogo: string };
};

/** The store a link that stopped working names, so its customer can ask it for the invoice: its name, its page, and a way
    to reach it (its WhatsApp, else its phone; "" when it has neither) */
export type InvoiceStore = { name: string; url: string; contact: string };

/** Why a link opens no invoice: "missing" (not a real link, or its store is gone or suspended), "off" (Diwan has invoice
    emails off), "expired" (older than Diwan's days) or "gone" (its order was cancelled or deleted). The last two name
    the store. */
export type InvoiceStop = { why: "missing" | "off" } | { why: "expired" | "gone"; store: InvoiceStore };

/* a few minutes of difference between clocks are allowed; a link "sent" later than that is no link this server made */
const CLOCK_SKEW = 5 * 60;

/** The store's WhatsApp chat, else its phone, as a link; "" when it has neither */
function contactOf(setup: ReturnType<typeof cleanSetup>): string {
  const wa = setup?.whatsapp?.trim() ?? "";
  if (wa) {
    const jo = jordanNumber(wa);
    if (jo) return `https://wa.me/962${jo}`;
    const d = latin(wa).replace(/\D/g, "").replace(/^00/, "");
    if (d.length >= 8) return `https://wa.me/${d}`;
  }
  const phone = setup?.phone?.trim() ?? "";
  if (phone) {
    const jo = jordanNumber(phone);
    if (jo) return `tel:+962${jo}`;
    const d = latin(phone).replace(/\D/g, "");
    if (d.length >= 7) return `tel:${phone.trim().startsWith("+") ? "+" : ""}${d}`;
  }
  return "";
}

/* Phone numbers in a text the customer's link shows (the order's note): each kept to its first 2 and last 3 digits, the
   rest dots (0791234567: 07•••••567). A number is 7 digits or more, written with spaces or dashes between or not, in
   Latin or Arabic digits. */
const NUMBER = /\+?[0-9٠-٩۰-۹](?:[\s-]?[0-9٠-٩۰-۹]){6,}/g;
export function maskPhones(v: string): string {
  return v.replace(NUMBER, (m) => {
    const d = latin(m).replace(/\D/g, "");
    return `${d.slice(0, 2)}${"•".repeat(Math.max(0, d.length - 5))}${d.slice(-3)}`;
  });
}

/* Only the start of a street address: its first part (up to the first comma or line), at most 3 words and 24 letters,
   then "…" when anything was left out. «شارع الجامعة، عمارة 12، الطابق 3» → «شارع الجامعة …» */
export function streetStart(address: string): string {
  const all = address.replace(/\s+/g, " ").trim();
  if (!all) return "";
  let start = all.split(/[,،؛;\n]/)[0].trim().split(" ").slice(0, 3).join(" ");
  if (start.length > 24) start = start.slice(0, 24).trim();
  start = maskPhones(start);
  return start.length < all.length ? `${start} …` : start;
}

/** The invoice a link names, or why it opens none (InvoiceStop) */
export async function invoiceForLink(t: unknown): Promise<InvoiceView | InvoiceStop> {
  const who = readInvoiceToken(t);
  const now = Math.floor(Date.now() / 1000);
  if (!who || who.sent > now + CLOCK_SKEW) return { why: "missing" };
  const sw = await readSettings(["invoice_emails", "invoice_marks", "store_legal_templates", "info_pages"]);
  if (!sw.invoice_emails.on) return { why: "off" };
  const pool = await db();
  const { rows: shops } = await pool.query(`SELECT slug, name, status FROM shops WHERE account_id = $1`, [who.accountId]);
  const shop = shops[0];
  if (!shop || shop.status === "suspended") return { why: "missing" };
  const { rows: saved } = await pool.query(`SELECT key, value FROM store_data WHERE account_id = $1 AND key = ANY($2::text[])`, [who.accountId, [INVOICE_KEY, "seen-setup", "seen-storefront", "seen-pages"]]);
  const data = new Map<string, string>(saved.map((r) => [String(r.key), String(r.value)]));
  const setup = cleanSetup(parse(data.get("seen-setup")));
  const slug = text(shop.slug);
  const storeName = setup?.name || text(shop.name) || slug;
  const named = (): InvoiceStore => ({ name: storeName, url: slug ? storeUrl(slug) : "", contact: contactOf(setup) });

  /* older than Diwan's days (read now, so a change there applies to the links already sent too) */
  if (now - who.sent > sw.invoice_emails.days * 24 * 60 * 60) return { why: "expired", store: named() };
  const { rows: orders } = await pool.query(
    `SELECT number, created_at, status, items, subtotal, discount, delivery_fee, total, fulfil, ship_by, fee_open, payment_method, customer_name, city, address, notes, delivery_note, tax_number
       FROM store_orders WHERE id = $1 AND account_id = $2`,
    [who.orderId, who.accountId],
  );
  const o = orders[0];
  /* the signature is right, so the order was there: deleted since, or cancelled */
  if (!o || o.status === "cancelled") return { why: "gone", store: named() };

  const settings = cleanInvoice(parse(data.get(INVOICE_KEY)));
  const L: Lang = settings.invoiceLang === "en" ? "en" : "ar";
  const w = invoiceWords[L];

  /* the logo the store shows (its designer's choice; "auto" is the setup's logo), as server/publicStore.ts reads it */
  const design = parse(data.get("seen-storefront"));
  const id = isObj(design) ? design.identity : null;
  const lg = isObj(id) && isObj(id.logo) ? id.logo : null;
  const kind = lg && ["auto", "letter", "sample", "image"].includes(lg.kind as string) ? (lg.kind as LogoConfig["kind"]) : "auto";
  const logo: LogoConfig = { kind, sample: (lg && typeof lg.sample === "string" ? lg.sample : "shop") as LogoConfig["sample"], image: kind === "image" ? safeStoredImage(safePicture(lg?.image) ?? "") : "" };

  /* the store's own return policy (its published return page), as the merchant's printed invoice has it */
  const pages = (data.has("seen-pages") ? sanitizePages(parse(data.get("seen-pages"))) : undefined) ?? sanitizePages(parse(await startingPages(pool, who.accountId))) ?? [];
  /* the days its customers can ask for a return in; a failure names none */
  const returnDays = await storeReturns(who.accountId, pool).then(returnDaysOf).catch((e) => (console.error("[invoice returns]", who.accountId, e), null));
  type Shown = Parameters<typeof pagesForShow>[0][number] & { published?: boolean };
  const page = pagesForShow(pages as Shown[], sw.store_legal_templates, sw.info_pages, returnDays).find((p) => p.type === 1 && p.published === true);
  let policy = "";
  if (page) {
    const lines = (page.content[L] || page.content[L === "ar" ? "en" : "ar"] || "").split(/\n+/).map((x) => x.trim()).filter(Boolean);
    if (lines[0] && (lines[0] === page.title[L] || lines[0] === page.title.en || lines[0] === page.title.ar)) lines.shift();
    policy = lines.join(" ");
    if (policy.length > 600) policy = `${policy.slice(0, 597)}…`;
  }

  const pickup = noticeWay({ fulfil: o.fulfil, shipBy: o.ship_by }) === "pickup";
  const items = (Array.isArray(o.items) ? o.items : [])
    .filter((it: unknown): it is Record<string, unknown> => isObj(it))
    .map((it: Record<string, unknown>) => ({
      name: lineName(it, L),
      qty: Number(it.qty) || 0,
      price: Number(it.price) || 0,
      ...(typeof it.image === "string" && it.image ? { image: it.image } : {}),
      desc: [typeof it.size === "string" && it.size.trim() ? `${w.size}: ${it.size}` : "", lineColour(it.colour) ? `${w.colour}: ${colourName(lineColour(it.colour), L)}` : ""].filter(Boolean).join(" · "),
    }))
    .filter((it: { name: string; qty: number }) => it.name && it.qty > 0);
  const city = text(o.city);
  const ship = setup?.shipping;
  const carrier = invoiceCarrier({ pickup, shipBy: o.ship_by }, ship, L);
  const discount = Number(o.discount) || 0;
  const created = o.created_at instanceof Date ? o.created_at : new Date(text(o.created_at));
  const pay = text(o.payment_method);
  /* the sales tax inside its prices by the rate each line kept, as the merchant's A4 invoice and the reports count it
     (R25: components/sheetVat.ts, the order read as the reports read it) */
  const vat = sheetVat(vatOrderOfRow(o));
  /* and the store's tax number as it was when the order was placed (R33: NULL on older orders, then components/sheetVat.ts
     invoiceTax decides), never the one in the settings today */
  const taxNo = o.tax_number == null ? undefined : taxNumber(String(o.tax_number));

  return {
    settings: shownInvoiceSettings(settings, sw.invoice_marks.on),
    marks: sw.invoice_marks.on,
    store: { name: storeName, color: setup?.color || "#ae72ff", url: slug ? storeUrl(slug) : "", logo, setupLogo: setup?.logo ?? "" },
    /* all of this is in the page's source: only what the sheet draws goes (components/invoiceShown.ts) */
    data: shownSheet(settings, {
      invoiceNo: text(o.number),
      orderNo: text(o.number),
      date: created.toLocaleString(dateLocale(L), { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: JORDAN_TZ }),
      customer: text(o.customer_name).trim(),
      /* the city, then only the start of the street (the merchant's own invoice has the whole address) */
      customerAddress: pickup ? w.pickup : [city ? inLang(city, KNOWN_CITIES, L) : "", streetStart(text(o.address))].filter(Boolean).join(L === "ar" ? "، " : ", ") || undefined,
      carrier,
      ...(o.ship_by === "none" && !Number(o.delivery_fee) ? { noShip: true as const } : {}),
      method: pay === "cash" ? CASH_WORDS[o.ship_by === "none" ? "none" : pickup ? "pickup" : "delivery"][L] : pay === "cliq" || pay === "card" ? w[pay] : undefined,
      pay: pay === "cash" || pay === "cliq" || pay === "card" ? pay : undefined,
      items,
      subtotal: Number(o.subtotal) || 0,
      delivery: pickup ? 0 : Number(o.delivery_fee) || 0,
      ...(feeIsOpen({ feeOpen: o.fee_open, delivery: o.delivery_fee, ships: !pickup && o.ship_by !== "none" }) ? { feeOpen: true as const } : {}),
      ...(discount ? { discount } : {}),
      ...(vat ? { vat } : {}),
      ...(taxNo !== undefined ? { taxNumber: taxNo } : {}),
      total: Number(o.total) || 0,
      note: maskPhones(text(o.notes).trim()) || undefined,
      /* his note for the courier (a delivered order only) */
      deliveryNote: (!pickup && maskPhones(text(o.delivery_note).trim())) || undefined,
      policy: policy || undefined,
      phone: setup?.phone || setup?.whatsapp || undefined,
      storeAddress: [ship?.address, ship?.city ? inLang(ship.city, KNOWN_CITIES, L) : ""].filter(Boolean).join(L === "ar" ? "، " : ", ") || undefined,
    }),
  };
}
