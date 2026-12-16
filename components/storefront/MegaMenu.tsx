"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { Lang } from "../content";
import { ProductImage } from "./parts";
import type { StoreProduct } from "./useStoreData";

/* «قائمة منسدلة» / "Dropdown menu" of the store's header (owner, 16 Dec 2026; config.ts NavMenu, categoryLinks.ts).
   On a computer: a button in the header's row of links (drawn like its neighbours, with a small arrow) that opens a panel
   across the whole width under the header: the categories (or his links) in columns, with a picture and the number of
   products when he wants them, and a "View all" link. It opens when the mouse rests on it or on a click, and closes when
   the mouse leaves, on Escape (the focus goes back to the button), a click anywhere else or a scroll of the page. The
   links follow the button in the order of the keys (the panel sits right after it). On a phone the same button opens the
   list under the header, one row each; in the store's sidebar it is a group that opens in place (DrawerDropdown).
   Every colour, font and corner is the theme's own (--sf-*), so it looks the same as the rest of each store. */

export type MegaItem = {
  key: string;
  title: string;
  /* the link's address and click (StorefrontTheme gives sections.tsx linkProps: a category, a page, a part, a web address) */
  link: { href?: string; onClick?: (e: React.MouseEvent) => void; target?: string; rel?: string };
  /* the first product of the category, for its picture */
  pic?: StoreProduct;
  count?: number;
};

const words = {
  en: { products: (n: number) => (n === 1 ? "1 product" : `${n} products`) },
  ar: { products: (n: number) => (n === 1 ? "منتج واحد" : n === 2 ? "منتجان" : n >= 3 && n <= 10 ? `${n} منتجات` : `${n} منتج`) },
};

const chevron = (open: boolean) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${open ? "rotate-180" : ""}`}>
    <path d="m6 9 6 6 6-6" />
  </svg>
);

/** One dropdown of the header: its button and, while open, its panel under the header (positioned against the header,
    which is the nearest positioned box: keep the boxes between them unpositioned) */
export function MegaMenu({ title, items, viewAll, open, onOpen, onClose, compact, lang, triggerClass, triggerStyle, pad, pictures, counts, pop }: {
  title: string;
  items: MegaItem[];
  viewAll?: MegaItem | null;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  compact: boolean;
  lang: Lang;
  triggerClass: string;
  triggerStyle?: React.CSSProperties;
  /* the room on each side of the store's column on a wide screen (StorefrontTheme COLUMN_PAD) */
  pad: string;
  pictures: boolean;
  counts: boolean;
  /* the playful theme style (thick lines, as its header) */
  pop: boolean;
}) {
  const w = words[lang];
  const id = useId();
  const wrap = useRef<HTMLSpanElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const later = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(onClose, 180);
  };
  const now = () => clearTimeout(timer.current);
  /* when the mouse opened it: a click right after (the same move that brought the mouse there) keeps it open */
  const hovered = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      onClose();
      btn.current?.focus();
    };
    const away = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) onClose();
    };
    /* the page scrolling (not the list's own scroll on a phone) */
    const scrolled = (e: Event) => {
      if (panel.current && e.target instanceof Node && panel.current.contains(e.target)) return;
      onClose();
    };
    document.addEventListener("keydown", esc);
    document.addEventListener("pointerdown", away);
    /* a moment after it opens, so the scroll that brought the header into view does not close it */
    const t = setTimeout(() => document.addEventListener("scroll", scrolled, true), 250);
    return () => {
      clearTimeout(t);
      document.removeEventListener("keydown", esc);
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("scroll", scrolled, true);
    };
  }, [open, onClose]);

  const go = (x: MegaItem) => (e: React.MouseEvent) => {
    x.link.onClick?.(e);
    onClose();
  };
  const count = (x: MegaItem) => (counts && typeof x.count === "number" ? <span className="text-xs font-normal opacity-60">{w.products(x.count)}</span> : null);

  return (
    <span
      ref={wrap}
      className="inline-flex shrink-0"
      onPointerEnter={(e) => { if (e.pointerType === "mouse" && !compact) { now(); if (!open) hovered.current = Date.now(); onOpen(); } }}
      onPointerLeave={(e) => { if (e.pointerType === "mouse" && !compact) later(); }}
    >
      <button
        ref={btn}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => (open && Date.now() - hovered.current > 600 ? onClose() : onOpen())}
        onKeyDown={(e) => {
          /* the arrow down opens it and goes to its first link */
          if (e.key !== "ArrowDown") return;
          e.preventDefault();
          onOpen();
          setTimeout(() => panel.current?.querySelector<HTMLElement>("a")?.focus(), 30);
        }}
        className={`${triggerClass} inline-flex items-center gap-1`}
        style={triggerStyle}
      >
        <bdi>{title}</bdi>
        {chevron(open)}
      </button>
      {open && (
        <div
          ref={panel}
          id={id}
          role="region"
          aria-label={title}
          onPointerEnter={now}
          onClick={(e) => e.stopPropagation()}
          className={`absolute inset-x-0 top-full z-40 text-start font-normal normal-case tracking-normal shadow-[0_18px_40px_-18px_rgba(0,0,0,0.35)] ${pop ? "border-y-2 border-[var(--sf-text)]" : "border-y"} ${compact ? "max-h-[70vh] overflow-y-auto" : ""}`}
          style={{ background: "var(--sf-bg)", color: "var(--sf-text)", paddingInline: pad, ...(pop ? {} : { borderColor: "color-mix(in srgb, var(--sf-text) 10%, transparent)" }) }}
        >
          {compact ? (
            /* a phone: one row each, under the header */
            <ul className="px-4 py-2">
              {items.map((x) => (
                <li key={x.key}>
                  <a {...x.link} onClick={go(x)} className="flex min-h-[48px] items-center gap-3 rounded-[var(--sf-ri)] px-2 py-1.5 text-sm font-semibold transition hover:bg-black/[0.05]">
                    {pictures && x.pic && <ProductImage p={x.pic} flat sizes="40px" className="h-10 w-10 shrink-0 overflow-hidden rounded-[var(--sf-ri)]" />}
                    <span className="flex min-w-0 flex-1 flex-col items-start"><bdi className="max-w-full truncate">{x.title}</bdi>{count(x)}</span>
                  </a>
                </li>
              ))}
              {viewAll && (
                <li className="mt-1 border-t pt-1" style={{ borderColor: "color-mix(in srgb, var(--sf-text) 10%, transparent)" }}>
                  <a {...viewAll.link} onClick={go(viewAll)} className="flex min-h-[48px] items-center px-2 text-sm font-bold" style={{ color: "var(--sf-primarytext, var(--sf-primary))" }}><bdi>{viewAll.title}</bdi></a>
                </li>
              )}
            </ul>
          ) : (
            <div className="px-8 py-6">
              <div className="mb-4 flex items-baseline justify-between gap-4">
                <p className="text-lg font-bold" style={{ fontFamily: "var(--sf-heading)", color: "var(--sf-title, var(--sf-text))" }}><bdi>{title}</bdi></p>
                {viewAll && (
                  <a {...viewAll.link} onClick={go(viewAll)} className="inline-flex items-center gap-1.5 text-sm font-bold transition hover:opacity-75" style={{ color: "var(--sf-primarytext, var(--sf-primary))" }}>
                    <bdi>{viewAll.title}</bdi>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="h-4 w-4 rtl:rotate-180"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                  </a>
                )}
              </div>
              {pictures ? (
                <ul className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-5">
                  {items.map((x) => (
                    <li key={x.key}>
                      <a {...x.link} onClick={go(x)} className="group/mm block rounded-[var(--sf-ri)] outline-offset-4">
                        <span className={`block aspect-[4/3] overflow-hidden rounded-[var(--sf-ri)] ${pop ? "border-2 border-[var(--sf-text)]" : "ring-1 ring-black/[0.06]"}`} style={{ background: "color-mix(in srgb, var(--sf-primary) 10%, var(--sf-bg))" }}>
                          {x.pic ? (
                            <ProductImage p={x.pic} flat sizes="200px" className="h-full w-full transition duration-300 group-hover/mm:scale-105" />
                          ) : (
                            <span aria-hidden className="grid h-full w-full place-items-center text-2xl font-bold opacity-40" style={{ fontFamily: "var(--sf-heading)" }}>{x.title.slice(0, 1)}</span>
                          )}
                        </span>
                        <span className="mt-2 flex flex-col items-start gap-0.5">
                          <bdi className="max-w-full truncate text-sm font-semibold transition group-hover/mm:text-[var(--sf-primarytext,var(--sf-primary))]">{x.title}</bdi>
                          {count(x)}
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <ul className="columns-2 gap-8 sm:columns-3 lg:columns-4">
                  {items.map((x) => (
                    <li key={x.key} className="break-inside-avoid">
                      <a {...x.link} onClick={go(x)} className="flex min-h-[40px] items-baseline gap-2 py-1.5 text-sm font-semibold transition hover:text-[var(--sf-primarytext,var(--sf-primary))]">
                        <bdi>{x.title}</bdi>
                        {count(x)}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </span>
  );
}

/** A dropdown in the store's sidebar: its name opens its links in place, under it */
export function DrawerDropdown({ title, items, viewAll, className, style, onGo }: { title: string; items: MegaItem[]; viewAll?: MegaItem | null; className: string; style?: React.CSSProperties; onGo: () => void }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const go = (x: MegaItem) => (e: React.MouseEvent) => {
    x.link.onClick?.(e);
    onGo();
  };
  return (
    <>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)} className={`${className} flex items-center justify-between gap-2`} style={style}>
        <bdi>{title}</bdi>
        {chevron(open)}
      </button>
      {open && (
        <ul id={id} className="mt-1 space-y-0.5 border-s-2 ps-3 ms-3" style={{ borderColor: "color-mix(in srgb, var(--sf-text) 15%, transparent)" }}>
          {items.map((x) => (
            <li key={x.key}>
              <a {...x.link} onClick={go(x)} className="flex min-h-[40px] items-center rounded-lg px-3 text-sm font-semibold transition hover:bg-black/[0.05]">
                <bdi>{x.title}</bdi>
              </a>
            </li>
          ))}
          {viewAll && (
            <li>
              <a {...viewAll.link} onClick={go(viewAll)} className="flex min-h-[40px] items-center px-3 text-sm font-bold" style={{ color: "var(--sf-primarytext, var(--sf-primary))" }}>
                <bdi>{viewAll.title}</bdi>
              </a>
            </li>
          )}
        </ul>
      )}
    </>
  );
}
