"use client";

import { useEffect, useRef, useState } from "react";
import { kindNow, useKind } from "./store/memory";
import { KindFailed } from "./store/words";
import { createPortal } from "react-dom";
import { type Lang } from "./content";
import { invoiceCopy, invoiceIn, invoiceWords, type Pos, type ShownInvoice } from "./ordersContent";
import { feeIsOpen, feeOpenWords } from "./feeOpen";
import { payWord } from "./orderWords";
import { noticeWay } from "./orderNoticeRules";
import type { Order } from "./records";
import { colourName, KNOWN_CITIES, inLang } from "./safeOrder";
import { initialOf } from "./safe";
import { loadSetup } from "./setup";
import { LogoMark, resolveLogo } from "./storefront/parts";
import { loadConfig } from "./storefront/storage";
import { useStoreLanguage, useStoreLanguageWaits } from "./storefront/storeLanguageNow";
import type { LogoConfig } from "./storefront/config";
import { moneyText, rateText } from "./moneyText";
import { invoiceTax, sheetVat } from "./sheetVat";
import { invoiceCarrier } from "./invoiceCarrier";
import { dateText } from "./jordanTime";
import { qrMatrix, qrPath } from "./qr";
import { storeUrl } from "./siteAddress";
import { PaymentMark } from "./PaymentMethodIcon";
import { load as loadPages } from "./infoPagesStore";
import { publicSettings, usePublicSettings } from "./platformPublic";
import { pagesForShow } from "./diwan/platformSettings";
import { returnsText } from "./returnsPromise";
import { returnDaysNow, returnDaysSure, useReturnDaysSure } from "./storeReturnsNow";
import { Jod } from "./Jod";
import { langOr } from "./langs";

/* The A4 invoice, the merchant's only invoice (owner, 13 Dec 2026: the printer receipt is gone). One sheet, drawn two
   ways: on «تخصيص الفواتير» (components/Invoices.tsx) with sample data, so every setting shows at once, and from an
   order (components/Orders.tsx, OrderInvoice below) with that order's own data, to print. Its look follows the owner's
   mock-up: white paper in A4 shape, dashed rules, the logo in a circle. The
   paper stays white with near-black text whatever the page around it, because it is what gets printed. */

/** What one invoice prints. The sample fills every line; an order leaves out what it doesn't know (no receiver, no
    weight or delivery time is kept with an order). */
export type SheetData = {
  invoiceNo: string;
  orderNo: string;
  date: string;
  customer: string;
  customerAddress?: string;
  receiver?: string;
  carrier?: string;
  /* nothing in it is delivered (and no fee was taken): no shipping details and no delivery fee line. An older order with
     no way saved keeps both */
  noShip?: true;
  weight?: string;
  eta?: string;
  method?: string;
  /* the way to pay itself, so the sheet shows its logo in place of its name */
  pay?: "cliq" | "cash" | "card";
  items: { name: string; qty: number; price: number; image?: string; desc?: string }[];
  subtotal: number;
  delivery: number;
  /* no fee in the total: the store confirms it (feeOpen.ts) */
  feeOpen?: true;
  discount?: number;
  /* the discounts that took it off (a code, or the name customers saw) */
  discountNames?: string[];
  /* the sales tax inside its prices, by rate (sheetVat.ts sheetVat: storeNumbers.ts orderVatByRate, the one function the
     reports read, shared with the customer's invoice link): each line's own kept rate; none kept: not given */
  vat?: { bp: number; amount: number }[];
  /* the store's tax number kept with the order when it was placed (R33: "" the store was not registered then); left out
     on older orders (sheetVat.ts invoiceTax decides what is printed) */
  taxNumber?: string;
  /* the settings page's sample: it shows the tax settings as they are now, not an order's */
  sample?: true;
  total: number;
  note?: string;
  /* the customer's note for the courier, typed at checkout (a delivered order only): on the slip for whoever delivers it */
  deliveryNote?: string;
  policy?: string;
  phone?: string;
  storeAddress?: string;
};

/* the store's products, for the sample's product names and an order's product descriptions (none while they are not known) */
const products = () => (kindNow("products") ?? []).filter((p) => !p.deletedAt);

/* the store's own return policy (its published return page), in the invoice's language, without the title line the
   page's text starts with; "" when there is none */
function returnPolicy(L: Lang): string {
  /* as the store shows it: with «استخدم السياسة التلقائية» on, Diwan's template as it is now (platformSettings.ts) */
  const ps = publicSettings();
  const page = pagesForShow(loadPages(), ps.store_legal_templates, ps.info_pages, returnDaysSure()).find((p) => p.type === 1 && p.published);
  if (!page) return "";
  const text = (page.content[L] || page.content[L === "ar" ? "en" : "ar"] || "").trim();
  const lines = text.split(/\n+/).map((x) => x.trim()).filter(Boolean);
  if (lines[0] && (lines[0] === page.title[L] || lines[0] === page.title.en || lines[0] === page.title.ar)) lines.shift();
  const out = lines.join(" ");
  return out.length > 600 ? `${out.slice(0, 597)}…` : out;
}

/* the store's phone and its address from setup (the address his own courier picks up from, or pickup is from) */
function storeFacts(L: Lang) {
  const setup = loadSetup();
  const ship = setup?.shipping;
  const city = ship?.city ? inLang(ship.city, KNOWN_CITIES, L) : "";
  return { phone: setup?.phone || setup?.whatsapp || "", address: [ship?.address, city].filter(Boolean).join(L === "ar" ? "، " : ", ") };
}

/** The sample the settings page shows: the store's first two products (or sample names), as in the mock-up */
export function sampleSheet(L: Lang): SheetData {
  const w = invoiceWords[L];
  const p = products();
  return {
    invoiceNo: "33",
    orderNo: "1046",
    date: w.sampleDate,
    customer: w.customer,
    customerAddress: w.address,
    receiver: w.receiverName,
    carrier: w.carrier1,
    weight: `0.4 ${w.kg}`,
    eta: w.etaVal,
    method: w.cliq,
    pay: "cliq",
    items: [
      { name: p[0]?.name || w.product1, qty: 1, price: 38, image: p[0]?.images?.[0], desc: w.desc },
      { name: p[1]?.name || w.product2, qty: 1, price: 9.5, image: p[1]?.images?.[0], desc: w.desc },
    ],
    subtotal: 47.5,
    delivery: 2.5,
    total: 50,
    note: w.orderNote,
    policy: returnsText(w.returnsText, L, returnDaysNow()) || undefined,
    phone: "+962 7X XXX XXXX",
    storeAddress: w.address,
    sample: true,
  };
}

/** An order's own invoice: its number, date, customer, items and amounts, in the invoice's language */
export function orderSheet(o: Order & { ship?: unknown }, L: Lang): SheetData {
  const w = invoiceWords[L];
  const list = products();
  const setup = loadSetup();
  const pickup = noticeWay(o) === "pickup";
  const items = (o.items ?? []).map((it) => {
    const p = it.id ? list.find((x) => x.id === it.id) : undefined;
    const desc = p?.description ? p.description.split(/\n+/)[0].slice(0, 120) : "";
    return { name: it.name, qty: it.qty, price: it.price, image: it.image, desc: [it.size ? `${w.size}: ${it.size}` : "", it.colour ? `${w.colour}: ${colourName(it.colour, L)}` : "", desc].filter(Boolean).join(" · ") };
  });
  const delivery = pickup ? 0 : o.delivery ?? 0;
  /* what its discounts took off (a typed code's or an automatic one's: records.ts discountOf), and their names */
  const discount = o.discount || o.coupon?.discount || 0;
  /* an order added by hand has no lines, only its total: the subtotal is what the total says */
  const subtotal = items.length ? items.reduce((n, it) => n + it.qty * it.price, 0) : Math.max(0, o.total - delivery + discount);
  const facts = storeFacts(L);
  const vat = sheetVat(o);
  const carrier = invoiceCarrier({ pickup, shipBy: o.ship ? "dukkan" : o.shipBy, hand: o.channel !== 1 }, setup?.shipping, L);
  return {
    invoiceNo: String(o.id),
    orderNo: String(o.id),
    /* Jordan time, whatever the browser's time zone (R25), as the customer's invoice link and the reports date it */
    date: dateText(o.created, L, "dayTime"),
    customer: o.customer,
    customerAddress: pickup ? w.pickup : [o.address, o.city ? inLang(o.city, KNOWN_CITIES, L) : ""].filter(Boolean).join(L === "ar" ? "، " : ", ") || undefined,
    carrier,
    ...(o.shipBy === "none" && !delivery ? { noShip: true as const } : {}),
    method: o.pay ? payWord(o.pay, o.shipBy === "none" ? "none" : pickup ? "pickup" : "delivery", L) : undefined,
    pay: o.pay,
    items,
    subtotal,
    delivery,
    ...(feeIsOpen({ feeOpen: o.feeOpen, delivery, ships: !pickup && o.shipBy !== "none" }) ? { feeOpen: true as const } : {}),
    ...(discount ? { discount, ...(o.discountNames?.length ? { discountNames: o.discountNames } : {}) } : {}),
    ...(vat ? { vat } : {}),
    /* the tax number as it was when it was placed (R33), never today's */
    ...(o.taxNumber !== undefined ? { taxNumber: o.taxNumber } : {}),
    total: o.total,
    note: o.note || undefined,
    deliveryNote: (!pickup && o.deliveryNote) || undefined,
    policy: returnPolicy(L) || undefined,
    phone: facts.phone || undefined,
    storeAddress: facts.address || undefined,
  };
}

/* ---------------- the sheet ---------------- */

/* the sheet prints from this same page (window.print, app/globals.css "invoice-printing"), so its greys are the palette's
   tokens: Line for the dashed rules, Silver for the light ones and the head row, Neutral for the totals, Muted for labels */
const DASH = "border-0 border-t-[1.5px] border-dashed border-divider";

/** The store as the invoice shows it: its name, its logo (already resolved, storefront/parts.tsx resolveLogo), its colour
    and its address for the QR code */
export type SheetStore = { name: string; logo: LogoConfig; color: string; url: string };

/** The A4 invoice. The watermark and the stamp are the pictures saved with the settings (`s`), drawn while each is on and
    Diwan lets invoices carry them (`marks`: platform setting invoice_marks). `store`: the store's face when the page
    has it from elsewhere (the invoice page a customer opens from his email); without it, it is read from this browser. */
export function InvoiceSheet({ s, data, marks = true, store: given, className = "" }: { s: ShownInvoice; data: SheetData; marks?: boolean; store?: SheetStore; className?: string }) {
  const L: Lang = langOr(s.invoiceLang);
  const w = invoiceWords[L];
  const rtl = L === "ar";
  /* the sales tax lines, the 0% line and the tax number, decided from the order (R33: sheetVat.ts invoiceTax), never
     from today's settings, so an old order's invoice never changes when he turns tax on or off */
  const tax = invoiceTax(data, s);
  const title = s.customTitle.trim() || w.title;
  /* the store's name and logo, and its link for the QR code, read after the page loads (they are in this browser) */
  const [mine, setMine] = useState<SheetStore | null>(null);
  const setup = useKind("setup", !given);
  const design = useKind("design", !given).value.config;
  /* his return policy, for its line */
  useKind("pages", !given);
  useEffect(() => {
    if (given || setup.state !== "ready") return;
    const { name, logo, color, slug } = setup.value;
    setMine({ name, logo: resolveLogo(loadConfig().identity.logo, logo ?? ""), color, url: slug ? storeUrl(slug) : "" });
  }, [given, setup, design]);
  const store = given ?? mine;
  const watermark = marks && s.watermarkOn ? s.watermarkImage : "";
  const stamp = marks && s.stampOn ? s.stampImage : "";
  const shop = s.storeName.trim() || store?.name || "-";
  const jc: Record<Pos, string> = { right: rtl ? "justify-start" : "justify-end", center: "justify-center", left: rtl ? "justify-end" : "justify-start" };
  const logo = Math.round((22 + s.logoSize * 0.5) * 1.3);
  const main = { color: s.primaryColor, fontWeight: s.primaryBold ? 700 : 400 };
  const sub = { color: s.secondaryColor, fontWeight: s.secondaryBold ? 700 : 400 };
  /* `sign`: written in the number's own piece, so it stays in front of it in Arabic too, as a minus does */
  const money = (n: number, sign = "") => <Jod num={`${sign}${moneyText(n, { fixed: true })}`} lang={s.invoiceLang} curAs="span" />;
  const qr = s.qr && store?.url ? qrMatrix(store.url) : null;
  const thanks = s.thanksText.trim() || w.thanks;
  const h = "mb-[3px] underline decoration-1 underline-offset-[3px]";
  const grey = "mb-[3px] font-semibold text-dk-muted";

  return (
    <div
      dir={rtl ? "rtl" : "ltr"}
      lang={L}
      className={`a4-sheet store-preview relative mx-auto aspect-[210/297] w-full max-w-[600px] overflow-clip rounded-[6px] bg-white px-[36px] pb-[30px] pt-[34px] text-[12px] leading-[1.65] text-[#111] shadow-[0_1px_2px_rgb(var(--dark)/.08),0_24px_50px_-20px_rgb(var(--dark)/.35)] [print-color-adjust:exact] max-[620px]:px-4 max-[620px]:py-[22px] max-[620px]:text-[10.5px] ${className}`}
    >
      {watermark && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={watermark} alt="" className="pointer-events-none absolute left-1/2 top-1/2 w-[62%] -translate-x-1/2 -translate-y-1/2 object-contain" style={{ opacity: (s.watermarkOpacity / 100) * 0.5 }} />
      )}
      <div className="relative">
        <div className={`flex ${jc[s.logoPos]}`}>
          <div className="text-center">
            {s.logo &&
              (store && store.logo.kind !== "letter" ? (
                <span className="mx-auto block" style={{ width: logo, height: logo, ["--sf-primary" as string]: store.color }}>
                  <LogoMark logo={store.logo} name={shop} className="h-full w-full rounded-full" />
                </span>
              ) : (
                <span className="mx-auto grid place-items-center rounded-full border border-dk-line bg-dk-cream font-bold text-fg" style={{ width: logo, height: logo, fontSize: Math.round(logo * 0.42) }}>
                  {initialOf(shop)}
                </span>
              ))}
            <p className="mt-[6px] text-[15px] leading-[1.3] tracking-[.02em] opacity-55" style={main}><bdi>{title}</bdi></p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-x-[22px] gap-y-1 text-[11.5px]" style={sub}>
          <p>{w.no}: <span dir="ltr">#{data.invoiceNo}</span></p>
          <p>{w.orderNo}: <span dir="ltr">{data.orderNo}</span></p>
          <p>{w.date}: {data.date}</p>
        </div>
        <hr className={`my-[14px] ${DASH}`} />

        <div className="grid grid-cols-2 gap-4 max-[620px]:gap-2.5">
          <div>
            <p className={h} style={main}>{w.to}</p>
            <p style={sub}><bdi>{data.customer}</bdi></p>
            {s.address && data.customerAddress && <p style={sub}><bdi>{data.customerAddress}</bdi></p>}
            {s.receiver && data.receiver && <p style={sub}>{w.receiver}: <bdi>{data.receiver}</bdi></p>}
          </div>
          <div>
            <p className={h} style={main}>{w.from}</p>
            <p style={sub}><bdi>{shop}</bdi></p>
            {tax.number && <p style={sub}>{w.taxNo}: <span dir="ltr">{tax.number}</span></p>}
            {s.address && data.storeAddress && <p style={sub}>{w.storeAddress}: <bdi>{data.storeAddress}</bdi></p>}
          </div>
        </div>
        <hr className={`my-[14px] border-0 border-t-[1.5px] border-dashed border-silver`} />

        <div className="grid grid-cols-2 gap-4 max-[620px]:gap-2.5" style={sub}>
          {!data.noShip && (
            <div>
              <p className={grey}>{w.shipping}</p>
              {data.carrier && <p>{w.carrier}: <bdi>{data.carrier}</bdi></p>}
              {data.weight && <p>{w.weight}: <bdi>{data.weight}</bdi></p>}
              {data.eta && <p>{w.eta}: {data.eta}</p>}
            </div>
          )}
          <div>
            <p className={grey}>{w.payment}</p>
            <p>{w.amount}: <span dir="ltr">{money(data.total)}</span></p>
            {data.method && <p>{w.method}: {data.pay ? <PaymentMark method={data.pay} name={data.method} size={18} /> : data.method}</p>}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-[1fr_46px_82px_82px] items-start gap-2 rounded-lg bg-silver/70 px-[10px] py-[7px] max-[620px]:grid-cols-[1fr_26px_62px_62px] max-[620px]:gap-1 max-[620px]:px-1" style={main}>
          <span>{w.product}</span>
          <span className="text-center">{w.qty}</span>
          <span className="text-center">{w.price}</span>
          <span className="text-end">{w.sum}</span>
        </div>
        {data.items.map((it, i) => (
          <div key={i} className="grid grid-cols-[1fr_46px_82px_82px] items-start gap-2 border-b border-dashed border-silver px-[10px] py-[7px] max-[620px]:grid-cols-[1fr_26px_62px_62px] max-[620px]:gap-1 max-[620px]:px-1" style={sub}>
            <div className="flex min-w-0 items-start gap-[9px]">
              {s.image &&
                (it.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={it.image} alt="" className="h-[34px] w-[34px] shrink-0 rounded-[7px] object-cover" />
                ) : (
                  <span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[7px] bg-fg text-[13px] font-bold text-white">{initialOf(it.name)}</span>
                ))}
              <div className="min-w-0">
                <p style={main}><bdi>{it.name}</bdi></p>
                {s.description && it.desc && <p><bdi>{it.desc}</bdi></p>}
              </div>
            </div>
            <span className="text-center">{it.qty}</span>
            <span className="text-center" dir="ltr">{money(it.price)}</span>
            <span className="text-end">{money(it.price * it.qty)}</span>
          </div>
        ))}

        {s.summary && (
          <div className="mt-[10px] border-y border-divider [&>p+p]:border-t [&>p+p]:border-silver">
            <p className="flex justify-between bg-[rgb(var(--neutral))] px-[10px] py-[6px]" style={sub}><span>{w.sub}</span><span dir="ltr">{money(data.subtotal)}</span></p>
            {!data.noShip && <p className="flex justify-between px-[10px] py-[6px]" style={sub}><span>{w.ship}</span>{data.feeOpen ? <span>{feeOpenWords[s.invoiceLang].byStore}</span> : <span dir="ltr">{money(data.delivery, "+")}</span>}</p>}
            {/* the order's discount, a typed code's or an automatic one's, with their names (an order only; the total is
                already after it), so the lines add up to the total */}
            {!!data.discount && (
              <p className="flex justify-between gap-3 px-[10px] py-[6px]" style={sub}>
                <span>
                  {w.discount}
                  {data.discountNames?.map((n, i) => (
                    <span key={i}>{i > 0 ? (rtl ? "، " : ", ") : " "}<bdi>{n}</bdi></span>
                  ))}
                </span>
                <span>{money(-data.discount)}</span>
              </p>
            )}
            {/* the tax inside the prices at each rate its lines kept, the same amount the reports count; the 0% line only
                when its lines kept 0% and he asked for it (sheetVat.ts invoiceTax) */}
            {tax.lines.map((v) => (
              <p key={v.bp} className="flex justify-between bg-[rgb(var(--neutral))] px-[10px] py-[6px]" style={sub}><span>{w.taxIn.replace("{rate}", rateText(v.bp))}</span><span dir="ltr">{money(v.amount)}</span></p>
            ))}
            {tax.zero && <p className="flex justify-between bg-[rgb(var(--neutral))] px-[10px] py-[6px]" style={sub}><span>{w.tax0}</span><span dir="ltr">{money(0)}</span></p>}
            <p className="flex justify-between !border-t-[1.5px] !border-dashed !border-divider px-[10px] py-[6px] text-[13.5px]" style={main}><span>{data.feeOpen ? feeOpenWords[s.invoiceLang].totalBefore : w.grand}</span><span dir="ltr">{money(data.total)}</span></p>
          </div>
        )}

        {(s.contact || s.notes) && (
          <div className="mt-4 grid grid-cols-2 gap-4 max-[620px]:gap-2.5" style={sub}>
            {s.contact ? (
              <div>
                <p className={h} style={main}>{w.contact}</p>
                <p><bdi>{shop}</bdi></p>
                {data.phone && <p dir="ltr" className={rtl ? "text-end" : "text-start"}>{data.phone}</p>}
              </div>
            ) : (
              <div />
            )}
            {s.notes && (data.note || data.deliveryNote) && (
              <div className="grid gap-2">
                {data.note && (
                  <div>
                    <p className={h} style={main}>{w.notes}</p>
                    <p className="whitespace-pre-line"><bdi>{data.note}</bdi></p>
                  </div>
                )}
                {data.deliveryNote && (
                  <div>
                    <p className={h} style={main}>{w.deliveryNotes}</p>
                    <p className="whitespace-pre-line"><bdi>{data.deliveryNote}</bdi></p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {s.policy && data.policy && (
          <div className="mt-3" style={sub}>
            <p className={h} style={main}>{w.returns}</p>
            <p><bdi>{data.policy}</bdi></p>
          </div>
        )}

        {(s.thanks || qr) && (
          <div className={`mt-4 flex items-center justify-between gap-[14px] pt-3 ${DASH}`}>
            {s.thanks ? <p className="text-[13px] font-semibold"><bdi>{thanks}</bdi></p> : <span />}
            {qr && (
              <div className="flex items-center gap-2">
                <svg viewBox={`0 0 ${qr.length + 8} ${qr.length + 8}`} className="block h-[62px] w-[62px]" shapeRendering="crispEdges" role="img" aria-label={w.scan}>
                  <path d={qrPath(qr, 4)} fill="#000" />
                </svg>
                <small className="max-w-[90px] text-[10.5px] leading-[1.4] text-[#555]">{w.scan}</small>
              </div>
            )}
          </div>
        )}

        {stamp && (
          <div className={`mt-3 flex ${jc[s.stampPos]}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={stamp} alt="" className="h-[72px] w-auto max-w-[140px] object-contain" style={{ opacity: s.stampOpacity / 100 }} />
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------------- an order's invoice, to print ---------------- */

const printIcon = (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {/* the icon rule: a Dark line and one Lavender tint shape */}
    <path d="M5 9h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2Z" fill="var(--icon-tint)" stroke="none" />
    <g stroke="var(--icon-line)">
      <path d="M7 9V3.5h10V9" />
      <path d="M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2" />
      <path d="M7 14h10v6.5H7Z" />
    </g>
  </svg>
);

/** «الفاتورة» on an order: the order's A4 invoice in front of the page, drawn with the merchant's saved invoice settings,
    with Print (only the sheet goes to paper, A4: app/globals.css "invoice-printing") and Close. Diwan can switch invoice
    printing off for every store (platform setting invoice_printing): then this shows nothing and prints nothing. */
export function OrderInvoice({ order, lang, onClose }: { order: Order & { ship?: unknown }; lang: Lang; onClose: () => void }) {
  const c = invoiceCopy[lang];
  const platform = usePublicSettings();
  /* its return policy says his days: drawn again once they are read (returnPolicy) */
  useReturnDaysSure();
  const on = platform.invoice_printing.on;
  const kind = useKind("invoice");
  /* the store's phone and address are from its setup */
  const setup = useKind("setup");
  /* and the lines' descriptions from his products */
  const his = useKind("products");
  const ready = kind.state === "ready" && setup.state === "ready" && his.state !== "loading";
  /* in the store's language while he chose none for it, so it waits for that one */
  const s = invoiceIn(kind.value, useStoreLanguage());
  const waits = useStoreLanguageWaits() && !kind.value.invoiceLang;
  const printBtn = useRef<HTMLButtonElement>(null);
  const opener = useRef<Element | null>(null);
  useEffect(() => {
    opener.current = document.activeElement;
    return () => {
      document.documentElement.classList.remove("invoice-printing");
      (opener.current as HTMLElement | null)?.focus?.();
    };
  }, []);
  useEffect(() => {
    if (ready && !waits) printBtn.current?.focus({ preventScroll: true });
  }, [ready, waits]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  /* switched off in Diwan while it was open: it closes */
  useEffect(() => {
    if (!on) onClose();
  }, [on, onClose]);

  const print = () => {
    if (!on || !ready) return;
    const root = document.documentElement;
    root.classList.add("invoice-printing");
    const done = () => {
      root.classList.remove("invoice-printing");
      window.removeEventListener("afterprint", done);
    };
    window.addEventListener("afterprint", done);
    window.print();
  };

  if (kind.state === "loading" || setup.state === "loading" || waits || !on || typeof document === "undefined") return null;
  const label = `${c.orderInvoice}${order.id}`;
  return createPortal(
    <div
      className="invoice-print dash fixed inset-0 z-[120] grid place-items-center bg-[rgb(var(--dark)/.55)] p-5 backdrop-blur-[6px] animate-[fadeIn_.3s_ease_both]"
      role="dialog"
      aria-modal="true"
      aria-label={label}
      dir={lang === "ar" ? "rtl" : "ltr"}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="invoice-print-box grid max-h-[calc(100vh-40px)] w-[min(680px,100%)] grid-rows-[auto_1fr] overflow-hidden rounded-[28px] bg-card shadow-[0_2px_4px_rgb(var(--dark)/.06),0_40px_80px_-24px_rgb(var(--dark)/.28)]">
        <header className="invoice-print-chrome flex items-center gap-2.5 border-b border-fg/10 px-5 py-4">
          <b className="flex-1 text-base font-bold">{c.orderInvoice}<span dir="ltr">{order.id}</span></b>
          <button ref={printBtn} type="button" onClick={print} disabled={!ready} aria-label={c.print} title={c.print} className="grid h-[38px] w-[38px] place-items-center rounded-full border border-fg/10 bg-card transition hover:bg-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            {printIcon}
          </button>
          <button type="button" onClick={onClose} aria-label={c.close} title={c.close} className="grid h-[38px] w-[38px] place-items-center rounded-full border border-fg/10 bg-card transition hover:bg-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </header>
        <div className="invoice-print-paper overflow-auto bg-[repeating-linear-gradient(135deg,transparent_0_10px,rgb(var(--fg)/0.05)_10px_11px)] p-4">
          {ready ? <InvoiceSheet s={s} data={orderSheet(order, s.invoiceLang)} marks={platform.invoice_marks.on} /> : <KindFailed lang={lang} className="rounded-xl bg-card p-4" />}
        </div>
      </div>
    </div>,
    document.body,
  );
}
