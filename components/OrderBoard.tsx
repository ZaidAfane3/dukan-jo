"use client";

/* The pieces of the merchant's order board (components/Orders.tsx) and its Archive page (components/OrdersArchive.tsx):
   an order card, the payment logo, the stage pills, the confirm box every move asks first, the order panel that slides in,
   the manual order panel and the corner toasts. The owner's mock-up of 13 Dec 2026
   (redesign/work-in-progress-dashboard-diwan.html V.orders / V.archive / orderDrawer / ord-confirm-js,
   wip/manual-order.js), rebuilt on the page's own data and words (ordersContent.ts boardCopy). Its look is orders.css. */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Lang } from "./content";
import { OrderPath } from "./OrderPath";
import { CASH_WORDS } from "./customerOrderWords";
import { noticeWay, type NoticeWay } from "./orderNoticeRules";
import { BOARD_STAGES, STATUS_PILL, agoText, boardCopy, invoiceWords, orderStatusName, ordersCopy, piecesText, placedAgo, type StatusKey } from "./ordersContent";
import { jordanMobile, jordanNumber, typedPhone } from "./phone";
import { latin, plainAmount } from "./digits";
import { KNOWN_CITIES, ORDER_LIMITS, colourName, inLang, isCity, lineMost, pickedIn, productSizes, sellableStock, unitPrice, type Fulfil } from "./safeOrder";
import { typedMoney, type Order, type OrderItem, type Product } from "./records";
import { lineFacts } from "./reportFacts";
import type { SalesTax } from "./diwan/platformSettings";
import type { StoreOrderRow } from "./useStoreOrders";
import { feeIsOpen, feeOpenWords } from "./feeOpen";
import { useChanged, useLeaveGuard } from "./leaveGuard";
import { merchantMoney, roundFils } from "./moneyText";
import { fromFils, toFils } from "./storeNumbers";
import { noPhotoHue, ProductPhoto } from "./storefront/NoPhoto";
import { CopyButton } from "./CopyButton";
import { PaymentMark } from "./PaymentMethodIcon";
import { visibleLength } from "./safe";
import { maskEmail } from "./safeEmail";
import { ToastHost, toast as showToast } from "./dash/Toast";

export type Row = StoreOrderRow;
type Copy = (typeof ordersCopy)[Lang];

export const keyOf = (x: Row) => (x.serverId ? `s:${x.serverId}` : `l:${x.id}`);
/* a store order (from his public store or his own preview of it) is paid the way the customer chose at checkout */
export const fromStore = (x: Row) => !!x.pay && (x.channel === 1 || x.payment === "test");

/** How a store order is paid, worked out from its way to pay and its status (nothing is kept for it in the browser):
    cash is "Cash on delivery" (or on pickup, or "Cash" with nothing to deliver) until it is delivered, then "Paid (cash)", the same rule the home page and
    Reports count a sale by (storeNumbers.ts saleState); card and CliQ take no money online, so they say nothing was
    charged until he marks the payment received ("Payment received": `payment` "paid"), then "Paid (card)" / "Paid (CliQ)".
    Null for an order he added himself. */
export function payLine(x: Row, o: Copy, lang: Lang): { text: string; hint?: string; tone: "paid" | "due" | "test" | "off" } | null {
  if (!fromStore(x)) return null;
  if ((x.pay === "card" || x.pay === "cliq") && x.payment === "paid") {
    if (x.status === "cancelled") return { text: o.cancelledPaid, tone: "off" };
    if (x.status === "refunded") return { text: o.refundedPay, tone: "off" };
    return { text: x.pay === "card" ? o.paidCard : o.paidCliq, tone: "paid" };
  }
  /* a store order on the server can be marked paid (canMarkPaid); one from his own preview stays a test */
  if (x.pay === "card" || x.pay === "cliq") return { text: x.pay === "card" ? o.testCard : o.testCliq, hint: canMarkPaid(x) ? o.payDueHint : o.testOrderHint, tone: "test" };
  if (x.status === "delivered") return { text: o.paidCash, tone: "paid" };
  if (x.status === "cancelled") return { text: o.cancelledPay, tone: "off" };
  if (x.status === "refunded") return { text: o.refundedPay, tone: "off" };
  const way = noticeWay(x);
  return { text: CASH_WORDS[way][lang], hint: way === "pickup" ? o.cashPickupHint : way === "none" ? o.cashNoneHint : o.cashHint, tone: "due" };
}

/** When the order reached the stage it is on, or undefined when that is not kept: a store order's from its status history
    (the server's lists), one kept in this browser only when it was delivered */
export const stageAt = (x: Row): number | undefined => x.statusAt ?? (x.status === "delivered" ? x.doneAt : undefined);

/** A card or CliQ order from his public store whose payment he can mark received: not paid yet, not cancelled or refunded */
export function canMarkPaid(x: Row) {
  return !!x.serverId && (x.pay === "card" || x.pay === "cliq") && x.payment !== "paid" && x.status !== "cancelled" && x.status !== "refunded";
}

/* the customer's phone as links: a call (any Jordan number, or an international one) and WhatsApp (a mobile, as
   international digits: 9627XXXXXXXX). Null when it is not a number that can be dialled. */
export function dialOf(phone: string): { tel: string; wa: string } | null {
  const mobile = jordanMobile(phone);
  if (mobile) return { tel: `+962${mobile}`, wa: `962${mobile}` };
  const jo = jordanNumber(phone);
  if (jo) return { tel: `+962${jo}`, wa: "" };
  const d = latin(phone).replace(/[^\d+]/g, "");
  const intl = d.startsWith("+") ? d.slice(1) : d.startsWith("00") ? d.slice(2) : "";
  if (/^[1-9]\d{7,14}$/.test(intl)) return { tel: `+${intl}`, wa: intl };
  return /^\d{6,15}$/.test(d) ? { tel: d, wa: "" } : null;
}

/** The phone as the panel shows it: "079 123 4567" for a Jordan mobile, otherwise as it was typed */
export const phoneShown = (phone: string) => {
  const m = jordanMobile(phone);
  return m ? `0${m.slice(0, 2)} ${m.slice(2, 5)} ${m.slice(5)}` : phone;
};

/** The pieces in an order (its lines' quantities; an older order he added by hand has no lines: one) */
export const piecesOf = (x: Pick<Order, "items">) => Math.max(1, (x.items ?? []).reduce((n, it) => n + it.qty, 0));

/** Where the order goes, as the card's last line says it: the city in his language, or the pickup */
export const placeOf = (x: Row, lang: Lang) =>
  x.fulfil === "pickup" ? boardCopy[lang].ways.pickup : x.city ? inLang(x.city, KNOWN_CITIES, lang) : "";

/** The same place as a filter keeps it: never a translated word, so a choice still holds after the language changes */
export const placeKey = (x: Row) => (x.fulfil !== "pickup" && x.city ? inLang(x.city, KNOWN_CITIES, "en") : "");

/** The stage one step on (null once delivered, or for a cancelled or refunded order) */
export const nextStage = (s: StatusKey): StatusKey | null => {
  const i = (BOARD_STAGES as readonly StatusKey[]).indexOf(s);
  return i >= 0 && i < BOARD_STAGES.length - 1 ? BOARD_STAGES[i + 1] : null;
};
/** An order moves one stage at a time, on or back (owner, 9 Dec 2026): no skipping */
export const canMove = (from: StatusKey, to: StatusKey) => {
  const a = (BOARD_STAGES as readonly StatusKey[]).indexOf(from);
  const b = (BOARD_STAGES as readonly StatusKey[]).indexOf(to);
  return a >= 0 && b >= 0 && Math.abs(a - b) === 1;
};

/* ---------------- icons: two-tone (Dark line, one Lavender-tint shape: the icon rule) ---------------- */

export function TwoTone({ d, tint, size = 22, className = "" }: { d: string[]; tint?: string; size?: number; className?: string }) {
  return (
    <svg className={`i2 ${className}`} viewBox="0 0 24 24" width={size} height={size} aria-hidden>
      {tint && <path className="tn" d={tint} />}
      {d.map((p, i) => <path key={i} d={p} />)}
    </svg>
  );
}
export const IC = {
  orders: {
    d: ["M4.0572 7H19.9428M15 11C15 12.6569 13.6569 14 12 14C10.3431 14 9 12.6569 9 11M6.1 4.2C6.66656 3.44458 7.55573 3 8.5 3H15.5C16.4443 3 17.3334 3.44458 17.9 4.2L19.8 6.73333C19.9298 6.90643 20 7.11696 20 7.33333V18C20 19.6569 18.6569 21 17 21H7C5.34315 21 4 19.6569 4 18V7.33333C4 7.11696 4.07018 6.90643 4.2 6.73333L6.1 4.2Z"],
    tint: "M4.0572 7H19.9428V18C19.9428 19.6569 18.6 21 17 21H7C5.4 21 4.0572 19.6569 4.0572 18Z",
  },
  archive: {
    d: ["M6 15L7.4472 12.1056C7.786 11.428 8.4785 11 9.2361 11L19.9978 11C21.4451 11 22.4132 12.4897 21.8254 13.8123L19.6032 18.8123C19.2822 19.5345 18.5659 20 17.7756 20L4 20C2.8954 20 2 19.1046 2 18L2 6C2 4.8954 2.8954 4 4 4L7.3787 4C7.7765 4 8.158 4.158 8.4393 4.4393L9.5607 5.5607C9.842 5.842 10.2235 6 10.6213 6L17 6C18.1046 6 19 6.8954 19 8L19 11"],
    tint: "M7.4472 12.1056C7.786 11.428 8.4785 11 9.2361 11L19.9978 11C21.4451 11 22.4132 12.4897 21.8254 13.8123L19.6032 18.8123C19.2822 19.5345 18.5659 20 17.7756 20L4 20L6 15Z",
  },
  help: {
    d: ["M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2Z", "M9.6 9.4C9.6 8.0745 10.6745 7 12 7C13.3255 7 14.4 8.0745 14.4 9.4C14.4 10.3689 13.8174 11.2427 12.9231 11.6154C12.3641 11.8483 12 12.3944 12 13", "M12 17h.01"],
    tint: "M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2Z",
  },
  filter: { d: ["M3.5 4.5h17a.5.5 0 0 1 .38.82L14 13.5V19l-4 2v-7.5L3.12 5.32A.5.5 0 0 1 3.5 4.5Z"], tint: "M3.5 4.5h17a.5.5 0 0 1 .38.82L14 13.5h-4L3.12 5.32A.5.5 0 0 1 3.5 4.5Z" },
  /* a bare arrow between the two status pills: no tinted circle behind it (owner, 15 Dec) */
  arrow: { d: ["M19 12H5.94129M11.8771 5L5.17385 11.5875C4.94205 11.8153 4.94205 12.1847 5.17385 12.4125L11.8771 19"] },
  mail: { d: ["M5 4H19C20.6569 4 22 5.34315 22 7V17C22 18.6569 20.6569 20 19 20H5C3.34315 20 2 18.6569 2 17V7C2 5.34315 3.34315 4 5 4ZM2 7L11.2929 11C11.7154 11.2817 12.2846 11.2817 12.7071 11L22 7"], tint: "M2 7L11.2929 11C11.7154 11.2817 12.2846 11.2817 12.7071 11L22 7V17C22 18.6569 20.6569 20 19 20H5C3.34315 20 2 18.6569 2 17Z" },
};

export const xIcon = (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);

/** A way to pay as he picks or reads it: always its logo, with no box around it; cash has no logo, so its banknote keeps the
    words beside it (PaymentMethodIcon.tsx). `way`: how the order reaches the customer, which words its cash ("Cash on
    pickup"; "none": plain "Cash"). `short`: one word for cash, on a card (the full words stay for screen readers).
    Nothing for an order with no way saved. */
export function PayMark({ pay, way = "delivery", lang, cashWords, short = false, className }: { pay?: Order["pay"] | "apple"; way?: NoticeWay; lang: Lang; cashWords?: string; short?: boolean; className?: string }) {
  if (!pay) return null;
  const names = ordersCopy[lang].payNames;
  return <PaymentMark method={pay} name={pay === "apple" ? "Apple Pay" : pay === "cash" ? cashWords ?? CASH_WORDS[way][lang] : names[pay]} short={short ? ordersCopy[lang].cashShort : undefined} className={className} />;
}

/** A status's solid pill (the mock-up's stage colours) */
export function StagePill({ status, label, className = "" }: { status: StatusKey | "archive"; label: string; className?: string }) {
  return <span className={`ob-pill ${status === "archive" ? "ob-arch-pill" : STATUS_PILL[status]} ${className}`}>{label}</span>;
}

/** Money with the currency, as the board writes it (64.00 د.أ / 64.00 JOD) */
export const Money = ({ n, lang }: { n: number; lang: Lang }) => (
  <span dir="ltr" className="whitespace-nowrap font-semibold">
    {lang === "ar" ? `${merchantMoney(n)} د.أ` : `${merchantMoney(n)} JOD`}
  </span>
);

/* ---------------- an order card (the board, the Archive page) ---------------- */

export function OrderCard({
  row,
  lang,
  index,
  selecting,
  on,
  dragging,
  draggable,
  onOpen,
  onDragStart,
  onDragEnd,
}: {
  row: Row;
  lang: Lang;
  index: number;
  selecting: boolean;
  on: boolean;
  dragging: boolean;
  draggable: boolean;
  onOpen: (e: React.MouseEvent | React.KeyboardEvent) => void;
  onDragStart?: (e: React.DragEvent) => void;
  onDragEnd?: () => void;
}) {
  const place = placeOf(row, lang);
  return (
    <div
      role="button"
      tabIndex={0}
      data-order-key={keyOf(row)}
      draggable={draggable}
      aria-pressed={selecting ? on : undefined}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen(e);
        }
      }}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className={`ob-card${on ? " on" : ""}${dragging ? " drag" : ""}`}
      /* the cards pop in one after another */
      style={{ animationDelay: `${Math.min(index, 12) * 0.05}s` }}
    >
      <div className="row1">
        <span>
          {selecting && <span className="ob-ck" aria-hidden />}
          <bdi dir="ltr">#{row.id}</bdi>
        </span>
        <span title={placedAgo(row.created, lang)}>{agoText(row.created, lang)}</span>
      </div>
      <div className="mid">
        <b dir="auto">{row.customer}</b>
        <Money n={row.total} lang={lang} />
      </div>
      <div className="meta">
        <span>{[place, piecesText(piecesOf(row), lang)].filter(Boolean).join(" · ")}</span>
        <PayMark pay={row.pay} way={noticeWay(row)} lang={lang} short />
      </div>
    </div>
  );
}

/* ---------------- the confirm box every move asks first (ord-confirm-js) ---------------- */

export type ConfirmAsk = {
  title: string;
  number: number;
  customer: string;
  from: { status: StatusKey | "archive"; label: string };
  to: { status: StatusKey; label: string };
  /* a line under the pills (putting an order back on the board) */
  note?: string;
  /* the line about the customer's email (left out when nothing is sent: an order he added himself, a put-back) */
  mail: boolean;
  yes: string;
  onYes: () => void;
};

export function ConfirmMove({ ask, lang, onClose }: { ask: ConfirmAsk; lang: Lang; onClose: () => void }) {
  const b = boardCopy[lang];
  const box = useRef<HTMLDivElement>(null);
  const yes = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    yes.current?.focus();
    /* Esc closes; Tab stays between its two buttons */
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (e.key === "Tab") {
        const list = [...(box.current?.querySelectorAll("button") ?? [])];
        if (!list.length) return;
        e.preventDefault();
        const i = list.indexOf(document.activeElement as HTMLButtonElement);
        list[(i + (e.shiftKey ? list.length - 1 : 1)) % list.length].focus();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      prev?.focus?.({ preventScroll: true });
    };
  }, [onClose]);
  return (
    <div className="ob ob-dlg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} className="box" role="alertdialog" aria-modal="true" aria-labelledby="ob-dlg-t">
        <h3 id="ob-dlg-t">
          {ask.title} <bdi dir="ltr">#{ask.number}</bdi>
        </h3>
        <p dir="auto">{ask.customer}</p>
        <div className="ft" aria-label={`${b.from} ${ask.from.label} ${b.to} ${ask.to.label}`}>
          <StagePill status={ask.from.status} label={ask.from.label} />
          <span className="ar" aria-hidden>
            <TwoTone {...IC.arrow} size={22} />
          </span>
          <StagePill status={ask.to.status} label={ask.to.label} />
        </div>
        {ask.note && <p className="note">{ask.note}</p>}
        {ask.mail && (
          <p className="mail">
            <TwoTone {...IC.mail} size={20} />
            {b.mailNote}
          </p>
        )}
        <div className="acts">
          <button type="button" className="ob-btn ob-btn--ghost ob-btn--sm" onClick={onClose}>{b.discard}</button>
          <button
            ref={yes}
            type="button"
            className="ob-btn ob-btn--ink ob-btn--sm"
            onClick={() => {
              onClose();
              ask.onYes();
            }}
          >
            {ask.yes}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- the corner toasts: the shared toast stack (components/dash/Toast.tsx) ---------------- */

export type Toast = { id: number; title: string; sub?: string; warn?: boolean };
const NO_TOASTS: Toast[] = [];
/** [the list (always empty now: the shared stack holds them), show]: a ✓ toast, or a red ! one with `warn`, for 4.2s */
export function useToasts(): [Toast[], (title: string, sub?: string, warn?: boolean) => void] {
  const show = useCallback((title: string, sub?: string, warn?: boolean) => {
    showToast({ title, sub: sub || undefined, tone: warn ? "bad" : "good", duration: 4200 });
  }, []);
  return [NO_TOASTS, show];
}
/** Where the page's toasts were drawn: the shared stack draws them now (this only makes sure it is on the page) */
export function Toasts(_: { list: Toast[] }) {
  return <ToastHost />;
}

/* ---------------- the side panel (an order, the manual order) ---------------- */

export function Drawer({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  /* the newest close, so the focus is taken once per opening and never while he types */
  const live = useRef(onClose);
  live.current = onClose;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus() ?? ref.current?.querySelector<HTMLElement>("button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      /* a box opened over the panel (the confirm box, the invoice, «راسل العميل»'s form: .ob-over) closes first, and so
         does a dropdown's list (dash/Select.tsx marks its Escape with preventDefault) */
      if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector(".ob-dlg, .invoice-print, .ob-over")) live.current();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      prev?.focus?.({ preventScroll: true });
    };
  }, []);
  return (
    <div className="ob">
      <div className="ob-scrim" onMouseDown={onClose} aria-hidden />
      <div ref={ref} className="ob-drawer" role="dialog" aria-modal="true" aria-label={label}>
        {children}
      </div>
    </div>
  );
}

/** The order panel: number, time and status, the customer, the products and under them every money line of the order as
    one receipt (owner, 15 Dec 2026: "everything should be under the summary of order"): the products' subtotal, the
    discount (a code's or an automatic one's, with their names), the delivery fee, the total, then how it is paid and whether it is paid. Then the delivery, the
    page's extras, the journey through the four stages, and the footer's invoice and one-step move. No money line lives
    anywhere else in the panel. `payAction`: what the page
    does with the payment («تم استلام الدفع»), under its status. `extras`: what the page keeps that the mock-up has no
    place for (reaching the customer, the Bastah Ship state, the customer's note, cancelling, deleting). */
export function OrderPanel({
  row,
  lang,
  onClose,
  onMove,
  invoice,
  payAction,
  extras,
}: {
  row: Row;
  lang: Lang;
  onClose: () => void;
  /* «نقل إلى: X» (one stage on); left out once delivered, cancelled or refunded, or on the Archive page */
  onMove?: (to: StatusKey) => void;
  /* «الفاتورة» (components/InvoiceSheet.tsx OrderInvoice): left out when Diwan switched invoice printing off */
  invoice?: React.ReactNode;
  payAction?: React.ReactNode;
  extras?: React.ReactNode;
}) {
  const b = boardCopy[lang];
  const o = ordersCopy[lang];
  const at = (BOARD_STAGES as readonly StatusKey[]).indexOf(row.status);
  const next = nextStage(row.status);
  const items = row.items ?? [];
  const sub = items.reduce((n, it) => n + it.qty * it.price, 0);
  const pickup = row.fulfil === "pickup";
  /* only codes or services in it: no delivery to show, charge or follow */
  const nothing = row.shipBy === "none";
  const way = pickup ? "pickup" : row.shipBy === "dukkan" || row.shipBy === "own" ? row.shipBy : row.ship ? "dukkan" : null;
  const fee = row.delivery;
  const feeOpen = feeIsOpen({ feeOpen: row.feeOpen, delivery: row.delivery, ships: !pickup && !nothing });
  const feeText = pickup || nothing ? b.noCharge : fee === undefined ? null : fee > 0 ? <Money n={fee} lang={lang} /> : feeOpen ? b.feeByStore : <span className="ob-free">{b.free}</span>;
  const place = [row.city && inLang(row.city, KNOWN_CITIES, lang), row.address].filter(Boolean).join(lang === "ar" ? "، " : ", ");
  const methodText = way && <>{b.ways[way]}{way === "own" && row.speedName && <> · <bdi>{row.speedName[lang]}</bdi></>}</>;
  const path = !pickup && !nothing && at >= 0;
  const reached = stageAt(row);
  const shown = row.phone ? phoneShown(row.phone) : "";
  /* paid or not: a store order's payLine (cash still to collect says «غير مدفوع بعد», its way to pay is the line above);
     an order from his own preview is a test */
  const paid = payLine(row, o, lang);
  const payState = paid ? { text: paid.tone === "due" ? b.unpaid : paid.text, hint: paid.hint, tone: paid.tone } : row.payment === "test" ? { text: o.testOrder, hint: o.testOrderHint, tone: "test" as const } : null;
  return (
    <Drawer label={`${b.order} #${row.id}`} onClose={onClose}>
      <header>
        <span className="ob-av" aria-hidden>#</span>
        <div>
          <b>
            {b.order} <bdi dir="ltr">#{row.id}</bdi>
          </b>
          <div className="text-xs text-[var(--o-muted)]">{placedAgo(row.created, lang)}</div>
        </div>
        <span className="flex-1" />
        <StagePill status={row.status} label={orderStatusName(row, lang)} />
        <button type="button" className="ob-x" onClick={onClose} aria-label={b.close} data-autofocus>{xIcon}</button>
      </header>
      <div className="body">
        {row.deletedWhy && (
          <div className="ob-soft mb-4 px-4 py-3">
            <p className="text-xs text-[var(--o-muted)]">{o.deletedWhy}</p>
            <p dir="auto" className="mt-1 whitespace-pre-line text-sm">{row.deletedWhy}</p>
          </div>
        )}
        {/* the customer: an initial, the name, the city and the phone (click to copy) */}
        <div className="ob-soft flex items-center gap-3 p-3.5">
          <span className="ob-me" aria-hidden>{[...row.customer.trim()][0] ?? "؟"}</span>
          <div className="min-w-0">
            <b dir="auto" className="block truncate">{row.customer}</b>
            <div className="flex flex-wrap items-center gap-1 text-[12.5px] text-[var(--o-muted)]">
              {(pickup ? b.ways.pickup : row.city ? inLang(row.city, KNOWN_CITIES, lang) : "") && <span>{pickup ? b.ways.pickup : inLang(row.city ?? "", KNOWN_CITIES, lang)}</span>}
              {shown && (
                <>
                  <span aria-hidden>·</span>
                  <bdi dir="ltr">{shown}</bdi>
                  {/* PARITY: the mock-up copies by clicking the number itself; the codebase's copy control is CopyButton */}
                  <CopyButton value={row.phone} label={o.phone} size="icon" />
                </>
              )}
              {/* an order placed with his email alone (pickup, or nothing delivered): the email in the phone's place, masked
                  and with nothing to copy (owner, 18 Dec 2026: the merchant never sees a customer's full email,
                  components/safeEmail.ts) */}
              {!shown && maskEmail(row.email) && (
                <>
                  <span aria-hidden>·</span>
                  <bdi dir="ltr" className="min-w-0 truncate">{maskEmail(row.email)}</bdi>
                </>
              )}
            </div>
          </div>
        </div>

        <h3 className="ob-h3" style={{ marginTop: 18 }}>{b.items}</h3>
        {items.map((it, n) => (
          <div key={n} className="mb-2.5 flex items-center gap-3 text-[13px]">
            <ProductPhoto src={it.image} hue={noPhotoHue(it.id)} className="h-11 w-11 shrink-0 rounded-[10px]" />
            <span dir="auto" className="min-w-0 flex-1">
              {it.name} <span dir="ltr">× {it.qty}</span>
              {/* the colour chosen: its swatch (the merchant's own colour) and its name */}
              {it.colour && (
                <span className="flex items-center gap-1.5 text-xs text-[var(--o-muted)]">
                  <span aria-hidden className="inline-block h-3 w-3 shrink-0 rounded-full border border-control" style={{ background: it.colour.hex }} />
                  {o.colour}: <bdi>{colourName(it.colour, lang)}</bdi>
                </span>
              )}
              {it.size && <span className="block text-xs text-[var(--o-muted)]">{o.size}: <bdi>{it.size}</bdi></span>}
            </span>
            <Money n={it.price * it.qty} lang={lang} />
          </div>
        ))}
        {/* the order summary: every money line, in receipt order, then the payment */}
        <div className="ob-sum">
          {items.length > 0 && (
            <div className="ob-row">
              <span>{b.subtotal}</span>
              <Money n={sub} lang={lang} />
            </div>
          )}
          {/* what the discounts took off at checkout, a typed code's or an automatic one's, with their names (the total is
              already after it; free delivery shows in the delivery line) */}
          {!!row.discount && (
            <div className="ob-row text-[var(--o-good)]">
              <span>
                {invoiceWords[lang].discount}
                {row.discountNames?.map((n, i) => (
                  <span key={i}>{i > 0 ? (lang === "ar" ? "، " : ", ") : " "}<bdi>{n}</bdi></span>
                ))}
              </span>
              <span dir="ltr" className="whitespace-nowrap font-semibold">−{merchantMoney(row.discount)} {lang === "ar" ? "د.أ" : "JOD"}</span>
            </div>
          )}
          {feeText !== null && (
            <div className="ob-row">
              <span>{b.fee}</span>
              <span>{feeText}</span>
            </div>
          )}
          <div className="ob-row ob-tot">
            <b>{feeOpen ? feeOpenWords[lang].totalBefore : b.total}</b>
            <b><Money n={row.total} lang={lang} /></b>
          </div>
          {(row.pay || payState || payAction) && (
            <div className="ob-sum-pay">
              {row.pay && (
                <div className="ob-row">
                  <span>{b.payment}</span>
                  <b><PayMark pay={row.pay} way={noticeWay(row)} lang={lang} /></b>
                </div>
              )}
              {payState && (
                <div className="ob-row">
                  <span>{b.payState}</span>
                  <b className={payState.tone === "paid" ? "text-[var(--o-good)]" : payState.tone === "off" ? "text-[var(--o-muted)]" : ""}>{payState.text}</b>
                </div>
              )}
              {payState?.hint && <p className="text-xs text-[var(--o-muted)]">{payState.hint}</p>}
              {payAction}
            </div>
          )}
        </div>

        {/* delivered to the customer and on one of the four stages: the journey, then the delivery (OrderPath.tsx) */}
        {path && <OrderPath key={row.id} lang={lang} at={at} created={row.created} stageAt={stageAt(row)} method={way && methodText} address={place} />}

        {/* the others (pickup, cancelled, refunded): the delivery here and the plain list of stages at the end.
            «التوصيل»: how it reaches the customer and where (its fee is in the summary above). The mock-up's
            «المدة المتوقعة» and «رقم الشحنة» are left out: orders keep neither. */}
        {!path && (way || place) && (
          <>
            <h3 className="ob-h3">{b.delivery}</h3>
            <div className="ob-soft ob-box">
              {way && (
                <div className="ob-row">
                  <span>{b.method}</span>
                  {/* with his own courier's option, its name too («مندوبك · سريع») */}
                  <b>{methodText}</b>
                </div>
              )}
              {pickup ? (
                <div className="ob-row">
                  <span>{b.pickup}</span>
                  <b>{b.pickupNote}</b>
                </div>
              ) : (
                place && (
                  <div className="ob-row">
                    <span>{b.address}</span>
                    <b dir="auto">{place}</b>
                  </div>
                )
              )}
            </div>
          </>
        )}

        {extras}

        {/* «مسار الطلب»: the four stages, ticked up to where the order is */}
        {!path && (
          <>
            <h3 className="ob-h3" style={{ marginBottom: 12 }}>{b.journey}</h3>
            <ul className="ob-timeline">
              {BOARD_STAGES.map((s, i) => (
                <li key={s} className={at >= 0 && i <= at ? "done" : ""}>
                  <span className="dot" aria-hidden>{at >= 0 && i <= at ? "✓" : ""}</span>
                  <div>
                    <b className="text-[13px] font-semibold">{o.statuses[s]}</b>
                    <div className="text-xs text-[var(--o-muted)]">{at < 0 || i > at ? "-" : i === 0 ? placedAgo(row.created, lang) : i < at ? b.stepDone : reached ? agoText(reached, lang) : ""}</div>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      {(invoice || (onMove && next)) && (
        <footer>
          {invoice}
          {onMove && next && (
            <button type="button" className="ob-btn ob-btn--ink" onClick={() => onMove(next)}>
              {b.moveTo}
              {o.statuses[next]}
            </button>
          )}
        </footer>
      )}
    </Drawer>
  );
}

/* ---------------- the manual order (wip/manual-order.js) ---------------- */

/* no Bastah Ship here: he sends an order he adds by hand himself, so Bastah never ships it (owner, 22 Dec 2026) */
type Way = "own" | "pickup";
type ManualBox = "name" | "phone" | "address" | "fee" | "products";
export type ManualOrder = Pick<Order, "customer" | "phone" | "total" | "items" | "fulfil" | "city" | "address" | "delivery" | "pay" | "note" | "shipBy" | "taxNumber">;

/* The manual order's delivery fee and total, to the fils (money has 3 decimals): the fee it starts from written to the
   fils (2.125 stays 2.125, never cut to 2 decimals), a typed fee of up to 999 with up to 3 decimals (as cleanMoney /
   typedMoney(…, 3)), and the total added up in whole fils. */
export const manualFeeText = (fee: number | null): string => (fee === null || !Number.isFinite(fee) ? "" : String(roundFils(fee)));
export const manualFeeOk = (text: string): boolean => /^\d{1,3}(\.\d{1,3})?$/.test(plainAmount(text));
export const manualTotal = (lines: readonly { price: number; qty: number }[], fee: number): number =>
  fromFils(lines.reduce((n, x) => n + toFils(x.price) * x.qty, 0) + toFils(fee));

/** «طلب يدوي»: an order that came by phone or a message. The customer (name, mobile), the products from his own list
    (sold-out ones can't be picked; the quantity stops at the stock), the delivery (his own / pickup,
    with the city, the fee and the address), the way to pay (CliQ or cash on delivery; Apple Pay and card are
    «قريبًا!»), a note, and the totals as he types. */
export function ManualOrderPanel({
  lang,
  products,
  tax,
  taxWaiting = false,
  taxNumber = "",
  cities: ownList,
  fee: startFee,
  way: startWay,
  onClose,
  onCreate,
}: {
  lang: Lang;
  products: Product[];
  /* Diwan's sales tax rates when the store is registered for sales tax and the page heard them from the server (each
     line keeps its product's rate: components/reportFacts.ts handOrderTax), else null */
  tax: SalesTax | null;
  /* registered, but Bastah's rates have not been heard yet: the lines keep no rate, and the panel says so */
  taxWaiting?: boolean;
  /* the store's tax number now ("" not registered: reportFacts.ts taxNumberAtSale), kept with the order (R33) */
  taxNumber?: string;
  /* the cities his own delivery goes to (his checkout's own list; none set: every city) */
  cities: { en: readonly string[]; ar: readonly string[] };
  /* the delivery fee to start from: his courier's, when he set one */
  fee: number | null;
  way: Way;
  onClose: () => void;
  onCreate: (o: ManualOrder) => void;
}) {
  const b = boardCopy[lang];
  const o = ordersCopy[lang];
  const sellable = useMemo(() => products.filter((p) => !p.deletedAt && unitPrice(p) !== null), [products]);
  const stockOf = (p: Product, size?: string) => lineMost(size ? productSizes(p).find((s) => s.name === size)?.quantity ?? 0 : sellableStock(p));
  const firstSize = (p: Product) => productSizes(p).find((s) => s.quantity > 0)?.name;
  const firstFree = (used: number[]) => sellable.find((p) => stockOf(p, firstSize(p)) > 0 && !used.includes(p.id)) ?? sellable.find((p) => stockOf(p, firstSize(p)) > 0);
  const [lines, setLines] = useState<{ id: number; qty: number; size?: string }[]>(() => {
    const p = firstFree([]);
    return p ? [{ id: p.id, qty: 1, size: firstSize(p) }] : [];
  });
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [way, setWay] = useState<Way>(startWay);
  const cities = ownList.en.length ? ownList : KNOWN_CITIES;
  const [cityPicked, setCity] = useState(() => cities[lang][0] ?? "");
  /* what the list shows is what is kept: the city picked, in the page's language now; one no longer his: the first */
  const city = pickedIn(cityPicked, cities, lang) || (cities[lang][0] ?? "");
  const [fee, setFee] = useState(() => manualFeeText(startFee));
  const [address, setAddress] = useState("");
  const [pay, setPay] = useState<"cliq" | "cash">("cliq");
  const [note, setNote] = useState("");
  /* the boxes that were wrong when he pressed «إنشاء»: each shows what is wrong with it now, so it goes once put right */
  const [told, setTold] = useState<ManualBox[]>([]);
  const leave = useLeaveGuard(useChanged([lines, name, phone, way, city, fee, address, pay, note]));
  const close = () => leave(onClose);

  const priced = lines.flatMap((l) => {
    const p = sellable.find((x) => x.id === l.id);
    return p ? [{ p, l, price: unitPrice(p) as number }] : [];
  });
  const subtotal = manualTotal(priced.map((x) => ({ price: x.price, qty: x.l.qty })), 0);
  const feeNow = way === "pickup" ? 0 : roundFils(Number(plainAmount(fee)) || 0);
  const total = manualTotal(priced.map((x) => ({ price: x.price, qty: x.l.qty })), feeNow);
  const cityList = cities[lang];

  const mobile = jordanMobile(`0${latin(phone).replace(/\D/g, "")}`) || jordanMobile(phone);
  const wrong = () => {
    const next: Partial<Record<ManualBox, string>> = {};
    if (visibleLength(name) < 2) next.name = o.errName;
    if (!mobile) next.phone = b.errPhone;
    if (way !== "pickup") {
      if (visibleLength(address) < 4) next.address = o.errAddress;
      if (!manualFeeOk(fee)) next.fee = b.errFee;
    }
    if (!priced.length) next.products = b.errProducts;
    /* past what an order can be kept at (records.ts MAX_MONEY), its total would be lost */
    else if (total > ORDER_LIMITS.total) next.products = b.errTooBig;
    return next;
  };
  const now = told.length ? wrong() : {};
  const err: Partial<Record<ManualBox, string>> = Object.fromEntries(told.map((k) => [k, now[k]]));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next = wrong();
    setTold(Object.keys(next) as ManualBox[]);
    const first = (["name", "phone", "fee", "address"] as const).find((k) => next[k]);
    if (first) return document.getElementById(`mo-${first}`)?.focus();
    if (next.products) return;
    /* each line keeps its product's cost price, VAT rate and SKU as they are now (components/reportFacts.ts lineFacts) */
    const items: OrderItem[] = priced.map(({ p, l, price }) => ({ id: p.id, name: p.name, qty: l.qty, price, ...(p.images?.[0] ? { image: p.images[0] } : {}), ...(l.size ? { size: l.size } : {}), ...lineFacts(p as unknown as Record<string, unknown>, l, tax) }));
    const fulfil: Fulfil = way === "pickup" ? "pickup" : "delivery";
    onCreate({
      customer: name.trim(),
      phone: `0${mobile}`,
      total,
      items,
      fulfil,
      shipBy: way,
      ...(fulfil === "delivery" && isCity(city, cities) ? { city } : {}),
      ...(fulfil === "delivery" ? { address: address.trim(), delivery: feeNow } : { delivery: 0 }),
      pay,
      ...(note.trim() ? { note: note.trim() } : {}),
      /* the tax number as it is now, which its invoice prints for good (R33) */
      taxNumber,
    });
  };
  const inv = (k: ManualBox) => (err[k] ? { "aria-invalid": true as const, "aria-describedby": `mo-${k}-e` } : {});
  const errLine = (k: ManualBox) => err[k] && <small className="ob-mo-err" id={`mo-${k}-e`}>{err[k]}</small>;
  const WAYS: [Way, string][] = [["own", b.ways.own], ["pickup", b.ways.pickup]];

  return (
    <Drawer label={b.manual} onClose={close}>
      <header>
        <span className="grid flex-none place-items-center"><TwoTone {...IC.orders} /></span>
        <div>
          <b>{b.manual}</b>
          <div className="text-xs text-[var(--o-muted)]">{b.manualSub}</div>
        </div>
        <span className="flex-1" />
        <button type="button" className="ob-x" onClick={close} aria-label={b.close}>{xIcon}</button>
      </header>
      <form id="mo-form" className="body ob-mo" noValidate onSubmit={submit}>
        <div className="ob-mo-g" role="group" aria-labelledby="mo-g1">
          <h3 id="mo-g1">{o.customer}</h3>
          <label className="f" htmlFor="mo-name">{b.name}</label>
          <input id="mo-name" data-autofocus className="ob-field" autoComplete="off" maxLength={60} placeholder={o.namePh} value={name} onChange={(e) => setName(e.target.value)} {...inv("name")} />
          {errLine("name")}
          <label className="f" htmlFor="mo-phone">{o.phone}</label>
          <div className="ob-mo-ph">
            <span dir="ltr">+962</span>
            <input id="mo-phone" className="ob-field" dir="ltr" inputMode="tel" maxLength={24} placeholder="7X XXX XXXX" value={phone} onChange={(e) => setPhone(typedPhone(e.target.value))} {...inv("phone")} />
          </div>
          {errLine("phone")}
        </div>

        <div className="ob-mo-g" role="group" aria-labelledby="mo-g4">
          <h3 id="mo-g4">{b.products}</h3>
          {!sellable.length && <p className="ob-mo-note">{b.noProducts}</p>}
          {lines.map((l, k) => {
            const p = sellable.find((x) => x.id === l.id);
            const sizes = p ? productSizes(p) : [];
            const most = p ? stockOf(p, l.size) : 0;
            return (
              <div key={k} className="ob-mo-line">
                <div className="flex min-w-0 gap-2">
                  {/* PARITY: use <Gooey> (the shared gooey dropdown) for the product and the city */}
                  <select
                    className="ob-field min-w-0"
                    aria-label={b.productLabel}
                    value={l.id}
                    onChange={(e) => {
                      const np = sellable.find((x) => x.id === Number(e.target.value));
                      setLines((ls) => ls.map((x, i) => (i === k ? { id: Number(e.target.value), qty: 1, size: np ? firstSize(np) : undefined } : x)));
                    }}
                  >
                    {/* taken off his products meanwhile: not in the order, and never shown as another product */}
                    {!p && <option value={l.id} disabled>-</option>}
                    {sellable.map((x) => {
                      const out = stockOf(x, firstSize(x)) <= 0;
                      return (
                        <option key={x.id} value={x.id} disabled={out}>
                          {x.name} · {merchantMoney(unitPrice(x) as number)}{out ? ` · ${b.soldOut}` : ""}
                        </option>
                      );
                    })}
                  </select>
                  {/* clothing and shoes are sold in sizes: the line names one */}
                  {sizes.length > 0 && (
                    <select className="ob-field w-auto" aria-label={o.size} value={l.size} onChange={(e) => setLines((ls) => ls.map((x, i) => (i === k ? { ...x, size: e.target.value, qty: 1 } : x)))}>
                      {sizes.map((s) => <option key={s.name} value={s.name} disabled={s.quantity <= 0}>{s.name}</option>)}
                    </select>
                  )}
                </div>
                <div className="ob-mo-qty" role="group" aria-label={b.quantity}>
                  <button type="button" aria-label={b.less} disabled={l.qty <= 1} onClick={() => setLines((ls) => ls.map((x, i) => (i === k ? { ...x, qty: Math.max(1, x.qty - 1) } : x)))}>−</button>
                  <b dir="ltr">{l.qty}</b>
                  <button type="button" aria-label={b.more} disabled={l.qty >= most} onClick={() => setLines((ls) => ls.map((x, i) => (i === k ? { ...x, qty: Math.min(most, x.qty + 1) } : x)))}>+</button>
                </div>
                {lines.length > 1 ? (
                  <button type="button" className="ob-mo-x" aria-label={b.removeProduct} onClick={() => setLines((ls) => ls.filter((_, i) => i !== k))}>✕</button>
                ) : (
                  <span className="ob-mo-x" />
                )}
              </div>
            );
          })}
          {sellable.length > 0 && (
            <button
              type="button"
              className="ob-mo-add"
              onClick={() => {
                const p = firstFree(lines.map((l) => l.id));
                if (p) setLines((ls) => [...ls, { id: p.id, qty: 1, size: firstSize(p) }]);
              }}
            >
              + {b.addProduct}
            </button>
          )}
          {errLine("products")}
          {/* Bastah's tax rates not heard yet: the lines are saved with no rate (never one from an old copy), and he is told */}
          {taxWaiting && priced.length > 0 && <p className="ob-mo-note" role="status">{b.taxWaiting}</p>}
        </div>

        <div className="ob-mo-g" role="group" aria-labelledby="mo-g2">
          <h3 id="mo-g2">{b.delivery}</h3>
          {/* PARITY: use <GlidingPill> for the chips */}
          <div className="ob-mo-chips" role="radiogroup" aria-labelledby="mo-g2">
            {WAYS.map(([k, l]) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={way === k}
                onClick={() => {
                  setWay(k);
                  setTold((x) => x.filter((box) => box !== "fee" && box !== "address"));
                }}
              >
                {l}
              </button>
            ))}
          </div>
          {way === "pickup" ? (
            <p className="ob-mo-note">{b.pickupNoFee}</p>
          ) : (
            <>
              <div className="ob-mo-two">
                <div>
                  <label className="f" htmlFor="mo-city">{o.city}</label>
                  <select id="mo-city" className="ob-field" value={city} onChange={(e) => setCity(e.target.value)}>
                    {cityList.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="f" htmlFor="mo-fee">{b.feeLabel}</label>
                  <input id="mo-fee" className="ob-field" dir="ltr" inputMode="decimal" value={fee} onChange={(e) => setFee(typedMoney(e.target.value))} {...inv("fee")} />
                  {errLine("fee")}
                </div>
              </div>
              <label className="f" htmlFor="mo-address">{o.address}</label>
              <input id="mo-address" className="ob-field" maxLength={120} placeholder={o.addressPh} value={address} onChange={(e) => setAddress(e.target.value)} {...inv("address")} />
              {errLine("address")}
            </>
          )}
        </div>

        <div className="ob-mo-g" role="group" aria-labelledby="mo-g3">
          <h3 id="mo-g3">{b.payment}</h3>
          <div className="ob-mo-chips" role="radiogroup" aria-labelledby="mo-g3">
            {(["cliq", "cash"] as const).map((k) => (
              <button key={k} type="button" role="radio" aria-checked={pay === k} onClick={() => setPay(k)}><PayMark pay={k} way={way === "pickup" ? "pickup" : "delivery"} lang={lang} /></button>
            ))}
            {/* Apple Pay and cards are not open yet (as on the Wallet's ways to pay) */}
            {(["apple", "card"] as const).map((k) => (
              <button key={k} type="button" role="radio" aria-checked={false} disabled aria-disabled>
                <PayMark pay={k} lang={lang} /> <small>{b.soon}</small>
              </button>
            ))}
          </div>
        </div>

        <div className="ob-mo-g">
          <label className="ob-mo-lbl" htmlFor="mo-note">{b.note}</label>
          <input id="mo-note" className="ob-field" maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>

        <div className="ob-mo-sum" aria-live="polite">
          <div className="ob-row"><span>{b.subtotal}</span><Money n={subtotal} lang={lang} /></div>
          <div className="ob-row"><span>{b.delivery}</span>{way === "pickup" ? <span>{b.noCharge}</span> : <Money n={feeNow} lang={lang} />}</div>
          <div className="ob-row ob-tot"><b>{b.total}</b><b><Money n={total} lang={lang} /></b></div>
        </div>
      </form>
      <footer>
        <button type="button" className="ob-btn ob-btn--ghost" onClick={close}>{o.cancel}</button>
        <button type="submit" form="mo-form" className="ob-btn ob-btn--ink">{o.create}</button>
      </footer>
    </Drawer>
  );
}
