"use client";

/* The Discounts page's look, shared by its list (DiscountsPage.tsx) and its form (DiscountForm.tsx): the colours, the
   buttons, the icons, the heading and the window */

import { useEffect, useRef, useState } from "react";
import { type Lang } from "./content";
import { type DiscountType } from "./records";
import { InfoNote, marketingNotes } from "./dash/InfoNote";

/* The page's colours, in one place */
export const tone = {
  line: "border-dk-line",
  /* the mock-up's soft panel is drawn on its white page; this page is the app's Neutral page colour, so the panel
     keeps the mock-up's step down from the page (Silver) instead of its colour, or it would vanish */
  soft: "bg-silver",
  /* a line inside that panel, the same step down from it as the mock-up's (the spec's Line) */
  panelLine: "border-divider",
  muted: "text-dk-muted",
  brandInk: "text-dk-brand-ink",
  bad: "text-dk-bad",
};
/* a white field on a soft panel, as the mock-up's .field */
export const field = `w-full rounded-xl border border-control bg-white px-3 py-2.5 text-sm outline-none transition focus:border-primary focus:shadow-[0_0_0_3px_rgb(var(--primary)/.2)] aria-[invalid=true]:border-dk-bad`;
/* the mock-up's pill buttons: black (ink), outlined (ghost), pale red (bad) */
const btn = "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full px-4 py-[9px] text-[13px] font-semibold transition duration-200 dk-press";
export const btnInk = `${btn} bg-btn-ink text-white hover:bg-btn-ink-hover`;
export const btnGhost = `${btn} border ${tone.line} bg-white text-dk-ink hover:bg-dk-soft`;
export const btnBad = `${btn} bg-dk-bad-tint text-dk-bad hover:bg-[#f7d3cf]`;
/* the mock-up's spring for the windows */
export const spring = "[transition-timing-function:cubic-bezier(.34,1.56,.64,1)]";

/* ---------------- icons ----------------
   Two-tone, with no tile (owner's icon rule): a Dark outline (--icon-line) over one Lavender tint shape (--icon-tint). Keyline icons
   (keyline-icons/stroke, MIT), as the mock-up: products = the tag with a percent, buy X get Y = two tags, the order = the
   orders bag, delivery = the truck (its cab tinted); the page's own = the coupon ticket. */
type IconDef = { tint: string; d: string; dots?: string };
const ICONS: Record<DiscountType | "ticket", IconDef> = {
  prod: {
    tint: "M4.99997 4H14C14.5304 4 15.0391 4.21071 15.4142 4.58579L21.4142 10.5858C22.1953 11.3669 22.1953 12.6331 21.4142 13.4142L15.4142 19.4142C15.0391 19.7893 14.5304 20 14 20H4.99997C3.34311 20 1.99997 18.6569 1.99997 17V7C1.99997 5.34315 3.34311 4 4.99997 4Z",
    d: "M4.99997 4H14C14.5304 4 15.0391 4.21071 15.4142 4.58579L21.4142 10.5858C22.1953 11.3669 22.1953 12.6331 21.4142 13.4142L15.4142 19.4142C15.0391 19.7893 14.5304 20 14 20H4.99997C3.34311 20 1.99997 18.6569 1.99997 17V7C1.99997 5.34315 3.34311 4 4.99997 4ZM12.75 15L6.75 9",
    dots: "M11.25 8.5C11.25 9.3284 11.9216 10 12.75 10C13.5784 10 14.25 9.3284 14.25 8.5C14.25 7.6716 13.5784 7 12.75 7C11.9216 7 11.25 7.6716 11.25 8.5ZM5.25 15.5C5.25 16.3284 5.9216 17 6.75 17C7.5784 17 8.25 16.3284 8.25 15.5C8.25 14.6716 7.5784 14 6.75 14C5.9216 14 5.25 14.6716 5.25 15.5Z",
  },
  bxgy: {
    tint: "M6 9C6 7.3431 7.3431 6 9 6L13.1716 6C13.702 6 14.2107 6.2107 14.5858 6.5858L21.4142 13.4142C22.1952 14.1952 22.1952 15.4616 21.4142 16.2426L16.2426 21.4142C15.4616 22.1952 14.1952 22.1952 13.4142 21.4142L6.5858 14.5858C6.2107 14.2107 6 13.702 6 13.1716Z",
    d: "M6 9C6 7.3431 7.3431 6 9 6L13.1716 6C13.702 6 14.2107 6.2107 14.5858 6.5858L21.4142 13.4142C22.1952 14.1952 22.1952 15.4616 21.4142 16.2426L16.2426 21.4142C15.4616 22.1952 14.1952 22.1952 13.4142 21.4142L6.5858 14.5858C6.2107 14.2107 6 13.702 6 13.1716ZM2 9L2 5C2 3.3431 3.3431 2 5 2L9 2",
    dots: "M12.5 11C12.5 11.8284 11.8284 12.5 11 12.5C10.1716 12.5 9.5 11.8284 9.5 11C9.5 10.1716 10.1716 9.5 11 9.5C11.8284 9.5 12.5 10.1716 12.5 11Z",
  },
  order: {
    tint: "M6.1 4.2C6.66656 3.44458 7.55573 3 8.5 3H15.5C16.4443 3 17.3334 3.44458 17.9 4.2L19.8 6.73333C19.9298 6.90643 20 7.11696 20 7.33333V18C20 19.6569 18.6569 21 17 21H7C5.34315 21 4 19.6569 4 18V7.33333C4 7.11696 4.07018 6.90643 4.2 6.73333L6.1 4.2Z",
    d: "M4.0572 7H19.9428M15 11C15 12.6569 13.6569 14 12 14C10.3431 14 9 12.6569 9 11M6.1 4.2C6.66656 3.44458 7.55573 3 8.5 3H15.5C16.4443 3 17.3334 3.44458 17.9 4.2L19.8 6.73333C19.9298 6.90643 20 7.11696 20 7.33333V18C20 19.6569 18.6569 21 17 21H7C5.34315 21 4 19.6569 4 18V7.33333C4 7.11696 4.07018 6.90643 4.2 6.73333L6.1 4.2Z",
  },
  ship: {
    tint: "M14 8h3a2 2 0 0 1 1.4.6l3 3A2 2 0 0 1 22 13v4a1 1 0 0 1-1 1h-7Z",
    d: "M14 18L14 7C14 5.34315 12.6569 4 11 4L2 4M2 8L8 8M2 12L5 12M2 16L2 17C2 17.5523 2.44772 18 3 18L4 18M10 18L14 18M20 18L21 18C21.5523 18 22 17.5523 22 17L22 13C22 12.4696 21.7893 11.9609 21.4142 11.5858L18.4142 8.58579C18.0391 8.21071 17.5304 8 17 8L14 8M9 18C9 19.1046 8.1046 20 7 20C5.8954 20 5 19.1046 5 18C5 16.8954 5.8954 16 7 16C8.1046 16 9 16.8954 9 18ZM19 18C19 19.1046 18.1046 20 17 20C15.8954 20 15 19.1046 15 18C15 16.8954 15.8954 16 17 16C18.1046 16 19 16.8954 19 18Z",
  },
  ticket: {
    tint: "M5 4H19C20.65685 4 22 5.34315 22 7V9C20.34315 9 19 10.34315 19 12C19 13.65685 20.34315 15 22 15V17C22 18.65685 20.65685 20 19 20H5C3.34315 20 2 18.65685 2 17V15C3.65685 15 5 13.65685 5 12C5 10.34315 3.65685 9 2 9V7C2 5.34315 3.34315 4 5 4Z",
    d: "M5 4H19C20.65685 4 22 5.34315 22 7V9C20.34315 9 19 10.34315 19 12C19 13.65685 20.34315 15 22 15V17C22 18.65685 20.65685 20 19 20H5C3.34315 20 2 18.65685 2 17V15C3.65685 15 5 13.65685 5 12C5 10.34315 3.65685 9 2 9V7C2 5.34315 3.34315 4 5 4ZM9 15L15 9",
    dots: "M10.5 8.5C10.5 9.3284 9.8284 10 9 10C8.1716 10 7.5 9.3284 7.5 8.5C7.5 7.6716 8.1716 7 9 7C9.8284 7 10.5 7.6716 10.5 8.5ZM16.5 15.5C16.5 16.3284 15.8284 17 15 17C14.1716 17 13.5 16.3284 13.5 15.5C13.5 14.6716 14.1716 14 15 14C15.8284 14 16.5 14.6716 16.5 15.5Z",
  },
};
export function Icon({ name, size = 22 }: { name: keyof typeof ICONS; size?: number }) {
  const i = ICONS[name];
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="var(--icon-line)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
      <path d={i.tint} fill="var(--icon-tint)" stroke="none" />
      <path d={i.d} />
      {i.dots && <path d={i.dots} fill="var(--icon-line)" stroke="none" />}
    </svg>
  );
}

/* ---------------- the heading ---------------- */

/* The eyebrow with the page's icon, the title with its last words in the accent colour, a line under it and a button on
   the other side (the mock-up's head()) */
export function Head({ lang, eyebrow, h1, sub, right }: { lang: Lang; eyebrow: string; h1: [string, string]; sub?: string; right?: React.ReactNode }) {
  return (
    <>
      <span className={`inline-flex items-center gap-2 rounded-full bg-dk-tint px-3.5 py-[7px] text-[12.5px] font-semibold leading-none ${tone.brandInk}`}>
        <Icon name="ticket" size={15} />
        {eyebrow}
      </span>
      <div className="mb-[22px] mt-2.5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] font-bold leading-[1.2]">
            {h1[0]}
            <span className={`text-primary ${lang === "ar" ? "text-[1.12em] [font-family:var(--font-ruqaa),var(--font-sans)]" : "italic [font-family:var(--font-lp-calli),Georgia,serif]"}`}>{h1[1]}</span>
            <InfoNote title={marketingNotes.discounts.title[lang]} text={marketingNotes.discounts[lang]} />
          </h1>
          {sub && <p className={`mt-1.5 max-w-[620px] ${tone.muted}`}>{sub}</p>}
        </div>
        {right}
      </div>
    </>
  );
}

/* ---------------- windows ---------------- */

/* A centred window over a dimmed page: the backdrop fades in and the box springs up; Escape and a click outside close
   it (the mock-up's .dz-modal) */
export function Modal({ labelledBy, onClose, children, className = "" }: { labelledBy: string; onClose: () => void; children: React.ReactNode; className?: string }) {
  const [on, setOn] = useState(false);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const id = requestAnimationFrame(() => setOn(true));
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    document.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(id);
      document.removeEventListener("keydown", onKey);
    };
  }, []);
  return (
    <div className={`dash fixed inset-0 z-[90] grid place-items-center bg-[rgba(14,14,12,.42)] p-5 transition-opacity duration-[250ms] ${on ? "opacity-100" : "opacity-0"}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby={labelledBy} className={`w-[min(560px,100%)] rounded-[28px] bg-white py-2.5 text-dk-ink shadow-[0_2px_4px_rgb(var(--dark)/.06),0_40px_80px_-24px_rgb(var(--dark)/.28)] transition-transform duration-[450ms] ${spring} ${on ? "" : "translate-y-2.5 scale-[.98]"} ${className}`}>
        {children}
      </div>
    </div>
  );
}
export const CloseX = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button type="button" onClick={onClick} aria-label={label} className={`grid h-[38px] w-[38px] place-items-center rounded-full border ${tone.line} bg-white text-sm`}>
    ✕
  </button>
);
