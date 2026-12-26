"use client";

/* What the account's pages are drawn with (ShopperPages.tsx, ShopperSignIn.tsx): icons, cards, boxes and buttons. */

import type { CSSProperties, ReactNode } from "react";
import { svg } from "./ShopperAccount";

export const P = {
  megaphone: <svg {...svg} className="h-5 w-5"><path d="M4 10v4a1 1 0 0 0 1 1h2l5 4V5L7 9H5a1 1 0 0 0-1 1Z" /><path d="M16 9a3.5 3.5 0 0 1 0 6M18.5 6.5a7 7 0 0 1 0 11" /></svg>,
  userX: <svg {...svg} className="h-5 w-5"><circle cx="10" cy="8" r="4" /><path d="M3 21a7 7 0 0 1 12.5-4.3M17 15l4 4M21 15l-4 4" /></svg>,
  chevron: <svg {...svg} className="h-4 w-4 rtl:-scale-x-100"><path d="m9 6 6 6-6 6" /></svg>,
  clock: <svg {...svg} className="h-4 w-4"><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>,
  shield: <svg {...svg} className="h-5 w-5"><path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6l-7-3Z" /><path d="m9 12 2 2 4-4" /></svg>,
};

export const card = "bg-white ring-1 ring-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.04)]";
export const cardRadius: CSSProperties = { borderRadius: "min(var(--sf-r2), 18px)" };
export const field = "h-12 w-full border border-black/20 bg-white px-4 text-[15px] text-[var(--sf-text)] outline-none transition focus:border-[var(--sf-primary)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--sf-primary)_30%,transparent)] disabled:bg-black/[0.03] disabled:text-sf-text/60";
export const fieldRadius: CSSProperties = { borderRadius: "var(--sf-ri)" };
export const primaryBtn = "inline-flex h-12 items-center justify-center gap-2 px-6 text-[15px] font-bold transition hover:brightness-95 active:scale-[0.98] disabled:opacity-60";
export const primaryStyle: CSSProperties = { background: "var(--sf-primary)", color: "var(--sf-on)", borderRadius: "var(--sf-pill)" };

export const Heading = ({ children }: { children: ReactNode }) => (
  <h1 className="mb-4 text-2xl font-extrabold text-[var(--sf-title,var(--sf-text))]" style={{ fontFamily: "var(--sf-heading)" }}>
    {children}
  </h1>
);
