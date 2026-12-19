"use client";

import { useEffect, useId, useRef, useState } from "react";

/* What each Marketing page does, in one plain sentence (owner, 18 Dec 2026: merchants mix up abandoned carts, repurchase
   reminders and campaigns). Shown by the «?» beside each page's title, like the Orders page's. */
export const marketingNotes = {
  carts: {
    title: { ar: "ما هي السلات المتروكة؟", en: "What are abandoned carts?" },
    ar: "عملاء أضافوا منتجات إلى السلة وغادروا دون إتمام الطلب. نذكّرهم بإكمال الطلب نفسه.",
    en: "Customers who put products in the cart and left without ordering. They're reminded to finish that same order.",
  },
  discounts: {
    title: { ar: "ما هي الخصومات؟", en: "What are discounts?" },
    ar: "أكواد خصم وتوصيل مجاني تخفّض السعر لعملائك عند الطلب.",
    en: "Discount codes and free delivery that lower the price for your customers at checkout.",
  },
  campaigns: {
    title: { ar: "ما هي الحملات التسويقية؟", en: "What are campaigns?" },
    ar: "رسالة واحدة تكتبها أنت وترسلها إلى عملائك مرة واحدة، مثل عرض أو منتجات جديدة.",
    en: "One message you write and send to your customers at once, like an offer or new products.",
  },
  repurchase: {
    title: { ar: "ما هي تذكيرات إعادة الشراء؟", en: "What are repurchase reminders?" },
    ar: "تذكير يصل تلقائيًا لمن اشترى من قبل، بعد مدة من تسليم طلبه، ليشتري مرة أخرى.",
    en: "A reminder sent by itself to customers who already bought, some time after their order arrived, so they buy again.",
  },
  emails: {
    title: { ar: "ما هي إشعارات العملاء؟", en: "What are customer notifications?" },
    ar: "الرسائل التلقائية عن الطلب نفسه: تأكيده وشحنه وتسليمه.",
    en: "The automatic messages about an order: it's confirmed, on its way, delivered.",
  },
} as const;

const CIRCLE = "M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2Z";

/** The «?» beside a page's title, the same as the Orders page's «How the board works»: a round two-tone help icon; hovering,
    focusing or pressing it shows a dark bubble with `title` in bold over `text`. Escape or a press elsewhere closes it. */
export function InfoNote({ title, text }: { title: string; text: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  return (
    <span ref={box} className="relative ms-2.5 inline-grid align-middle" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        aria-label={title}
        aria-describedby={id}
        aria-expanded={open}
        /* a press only opens it: the pointer's hover or the tap's focus has opened it already, so a toggle closed it
           again (on a phone one tap never opened it). Escape, a press outside it and leaving it close it. */
        onClick={() => setOpen(true)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className="grid h-[26px] w-[26px] cursor-help place-items-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <svg viewBox="0 0 24 24" width={22} height={22} aria-hidden fill="none" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="dk-i2">
          <path className="dk-tn" stroke="none" d={CIRCLE} />
          <path d={CIRCLE} />
          <path d="M9.6 9.4C9.6 8.0745 10.6745 7 12 7C13.3255 7 14.4 8.0745 14.4 9.4C14.4 10.3689 13.8174 11.2427 12.9231 11.6154C12.3641 11.8483 12 12.3944 12 13" />
          <path d="M12 17h.01" />
        </svg>
      </button>
      <span
        id={id}
        role="tooltip"
        className={`pointer-events-none absolute start-0 top-[calc(100%+10px)] z-30 block w-[300px] max-w-[80vw] rounded-[14px] bg-fg px-3.5 py-3 text-[12.5px] font-normal not-italic leading-[1.7] tracking-normal text-white shadow-[0_12px_30px_rgb(var(--dark)/0.18)] transition duration-200 [font-family:var(--font-sans)] ${open ? "translate-y-0 opacity-100" : "-translate-y-1 opacity-0"}`}
      >
        <b className="mb-0.5 block font-semibold">{title}</b>
        <span className="block">{text}</span>
      </span>
    </span>
  );
}
