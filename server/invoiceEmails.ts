import { timingSafeEqual } from "node:crypto";
import { storeHome } from "@/components/campaignRules";
import { dateLocale, type Lang } from "@/components/content";
import { pagesForShow, starterLegalPages } from "@/components/diwan/platformSettings";
import { INVOICE_KEY, invoiceWords, type InvoiceSettings } from "@/components/ordersContent";
import { cleanInvoice } from "@/components/records";
import { safeStoredImage } from "@/components/safe";
import { cleanSetup } from "@/components/safeAccount";
import { safePicture, sanitizePages } from "@/components/safeDesign";
import { inLang, KNOWN_CITIES } from "@/components/safeOrder";
import { SITE_HOST, storeUrl } from "@/components/siteAddress";
import type { SheetData } from "@/components/InvoiceSheet";
import type { LogoConfig } from "@/components/storefront/config";
import { reserveTry } from "./auth";
import { shopOf } from "./campaigns";
import { blind } from "./crypto";
import { db } from "./db";
import { emailOn, sendEmail } from "./email";
import { invoiceEmail } from "./emailWords";
import { orderForEmail } from "./orderEmailData";
import { readSetting, readSettings } from "./settings";

/* The store's invoice, emailed to its customer (owner, 14 Dec 2026: «متى تُرسل الفاتورة» now sends it).

   The merchant picks on «تخصيص الفواتير» the order status his invoice goes out at (components/ordersContent.ts
   INVOICE_SEND_AT: confirmed, on its way or delivered; saved in his invoice settings, "seen-invoice"). When one of his
   store's orders reaches that status (server/storeOrders.ts setStoreOrderStatus, server/shipOrders.ts markShipOrder),
   invoiceEmailSoon sends the customer one email from the store with a button to the invoice. It goes when:
   - Diwan has invoice emails on (platform setting invoice_emails);
   - the new status is the one the store's invoice settings name;
   - the order has the customer's email, and the store isn't suspended;
   - the order never got its invoice at this status (store_invoice_emails_sent, claimed before sending, given back
     on failure), so moving an order back and forth never sends it twice;
   - the store is under Diwan's daily number of order emails (order_notices.perDay, shared with the order emails).
   It never stops or slows the status change; a failure is only logged. Nothing is logged of the address.

   The invoice is a link, not an attached PDF: the app makes no PDFs (the merchant prints the A4 sheet from his browser),
   and a link needs no new library, can't carry a forged attachment, and stops working when Diwan switches invoice emails
   off. The link is /invoice?t=<token>: the store's id, the order's id and a keyed signature of both (server/crypto.ts
   blind), so it can't be made up for another order. Anyone holding it can open that one invoice without signing in, as
   with the private document links; the page (app/invoice) draws the same A4 sheet the merchant prints, with his saved
   invoice settings, from the order as the server keeps it, and lets the customer print it or save it as a PDF. */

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

const invoiceSig = (accountId: string, orderId: string) => blind(`invoice-link:${accountId}:${orderId}`).slice(0, 32);
const TOKEN = /^(\d{1,18})-(\d{1,18})-([0-9a-f]{32})$/;

/** The token of one order's invoice link */
export const invoiceToken = (accountId: string, orderId: string) => `${accountId}-${orderId}-${invoiceSig(accountId, orderId)}`;
/** The page an invoice email's button opens (app/invoice) */
export const invoicePage = (token: string) => `https://${SITE_HOST}/invoice?t=${token}`;

/** The store and the order a link names, when its signature is right; else null */
export function readInvoiceToken(t: unknown): { accountId: string; orderId: string } | null {
  const m = typeof t === "string" ? TOKEN.exec(t) : null;
  if (!m) return null;
  const want = Buffer.from(invoiceSig(m[1], m[2]));
  const got = Buffer.from(m[3]);
  return want.length === got.length && timingSafeEqual(want, got) ? { accountId: m[1], orderId: m[2] } : null;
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
  if (settings.sendStatuses[settings.sendStatuses.length - 1] !== status) return;
  const pool = await db();
  const shop = await shopOf(pool, accountId);
  if (!shop || shop.status === "suspended") return;
  const o = await orderForEmail(pool, accountId, { id: orderId }, shop.store);
  const to = o?.email ?? "";
  if (!o || !to) return;

  /* the day's allowance first (the same one as the order emails), then the claim: two changes at once can't both send */
  const { perDay } = await readSetting("order_notices");
  const back = reserveTry(`order-notice-shop:${accountId}`, perDay, 24 * 60);
  if (!back) return void console.warn(`[invoice emails] store ${accountId} reached its ${perDay} order emails for the day`);
  const claimed = await pool.query(`INSERT INTO store_invoice_emails_sent (order_id, status) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING 1`, [orderId, status]);
  if (!claimed.rows.length) return back();
  const unclaim = () => pool.query(`DELETE FROM store_invoice_emails_sent WHERE order_id = $1 AND status = $2`, [orderId, status]).catch(() => {});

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
    /* development without email: the claim stays (as if it went), so the once-per-status rule can be tried */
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

/** The invoice a link names, or "off" while Diwan has invoice emails off, or null (a wrong link, an order or store
    that is gone, a suspended store) */
export async function invoiceForLink(t: unknown): Promise<InvoiceView | "off" | null> {
  const who = readInvoiceToken(t);
  if (!who) return null;
  const sw = await readSettings(["invoice_emails", "invoice_marks", "store_legal_templates", "info_pages"]);
  if (!sw.invoice_emails.on) return "off";
  const pool = await db();
  const { rows: shops } = await pool.query(`SELECT slug, name, status FROM shops WHERE account_id = $1`, [who.accountId]);
  const shop = shops[0];
  if (!shop || shop.status === "suspended") return null;
  const { rows: orders } = await pool.query(
    `SELECT number, created_at, items, subtotal, discount, delivery_fee, total, fulfil, ship_by, payment_method, customer_name, city, address, notes
       FROM store_orders WHERE id = $1 AND account_id = $2`,
    [who.orderId, who.accountId],
  );
  const o = orders[0];
  if (!o) return null;
  const { rows: saved } = await pool.query(`SELECT key, value FROM store_data WHERE account_id = $1 AND key = ANY($2::text[])`, [who.accountId, [INVOICE_KEY, "seen-setup", "seen-storefront", "seen-pages"]]);
  const data = new Map<string, string>(saved.map((r) => [String(r.key), String(r.value)]));

  const settings = cleanInvoice(parse(data.get(INVOICE_KEY)));
  const L: Lang = settings.invoiceLang === "en" ? "en" : "ar";
  const w = invoiceWords[L];
  const setup = cleanSetup(parse(data.get("seen-setup")));
  const slug = text(shop.slug);

  /* the logo the store shows (its designer's choice; "auto" is the setup's logo), as server/publicStore.ts reads it */
  const design = parse(data.get("seen-storefront"));
  const id = isObj(design) ? design.identity : null;
  const lg = isObj(id) && isObj(id.logo) ? id.logo : null;
  const kind = lg && ["auto", "letter", "sample", "image"].includes(lg.kind as string) ? (lg.kind as LogoConfig["kind"]) : "auto";
  const logo: LogoConfig = { kind, sample: (lg && typeof lg.sample === "string" ? lg.sample : "shop") as LogoConfig["sample"], image: kind === "image" ? safeStoredImage(safePicture(lg?.image) ?? "") : "" };

  /* the store's own return policy (its published return page), as the merchant's printed invoice has it */
  const pages = (data.has("seen-pages") ? sanitizePages(parse(data.get("seen-pages"))) : undefined) ?? starterLegalPages(sw.store_legal_templates);
  type Shown = Parameters<typeof pagesForShow>[0][number] & { published?: boolean };
  const page = pagesForShow(pages as Shown[], sw.store_legal_templates, sw.info_pages).find((p) => p.type === 1 && p.published === true);
  let policy = "";
  if (page) {
    const lines = (page.content[L] || page.content[L === "ar" ? "en" : "ar"] || "").split(/\n+/).map((x) => x.trim()).filter(Boolean);
    if (lines[0] && (lines[0] === page.title[L] || lines[0] === page.title.en || lines[0] === page.title.ar)) lines.shift();
    policy = lines.join(" ");
    if (policy.length > 600) policy = `${policy.slice(0, 597)}…`;
  }

  const pickup = o.fulfil === "pickup" || o.ship_by === "pickup";
  const items = (Array.isArray(o.items) ? o.items : [])
    .filter((it: unknown): it is Record<string, unknown> => isObj(it))
    .map((it: Record<string, unknown>) => ({
      name: text(it.name),
      qty: Number(it.qty) || 0,
      price: Number(it.price) || 0,
      ...(typeof it.image === "string" && it.image ? { image: it.image } : {}),
      desc: typeof it.size === "string" && it.size.trim() ? `${w.size}: ${it.size}` : "",
    }))
    .filter((it: { name: string; qty: number }) => it.name && it.qty > 0);
  const city = text(o.city);
  const ship = setup?.shipping;
  const carrier = pickup ? w.pickup : o.ship_by === "dukkan" ? w.carrier1 : o.ship_by === "own" ? ship?.name || w.ownCourier : undefined;
  const discount = Number(o.discount) || 0;
  const created = o.created_at instanceof Date ? o.created_at : new Date(text(o.created_at));
  const pay = text(o.payment_method);

  return {
    settings,
    marks: sw.invoice_marks.on,
    store: { name: setup?.name || text(shop.name) || slug, color: setup?.color || "#e67726", url: slug ? storeUrl(slug) : "", logo, setupLogo: setup?.logo ?? "" },
    data: {
      invoiceNo: text(o.number),
      orderNo: text(o.number),
      date: created.toLocaleString(dateLocale(L), { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Amman" }),
      customer: text(o.customer_name).trim(),
      customerAddress: pickup ? w.pickup : [text(o.address).trim(), city ? inLang(city, KNOWN_CITIES, L) : ""].filter(Boolean).join(L === "ar" ? "، " : ", ") || undefined,
      carrier,
      method: pay === "cash" || pay === "cliq" || pay === "card" ? w[pay] : undefined,
      items,
      subtotal: Number(o.subtotal) || 0,
      delivery: pickup ? 0 : Number(o.delivery_fee) || 0,
      ...(discount ? { discount } : {}),
      total: Number(o.total) || 0,
      note: text(o.notes).trim() || undefined,
      policy: policy || undefined,
      phone: setup?.phone || setup?.whatsapp || undefined,
      storeAddress: [ship?.address, ship?.city ? inLang(ship.city, KNOWN_CITIES, L) : ""].filter(Boolean).join(L === "ar" ? "، " : ", ") || undefined,
    },
  };
}
