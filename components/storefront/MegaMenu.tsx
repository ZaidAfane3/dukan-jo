"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { Lang } from "../content";
import { arCount, countNum } from "../arCount";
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

/* A link with no picture of its own that leads outside the store (an email, a phone, a website): a fitting sign in its
   tile, not the first letter of its name, which read like a picture that failed to load */
function linkMark(x: { link: { href?: string; target?: string } }): React.ReactNode | null {
  const href = x.link.href ?? "";
  const svg = (d: React.ReactNode) => <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{d}</svg>;
  if (/^mailto:/i.test(href)) return svg(<><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>);
  if (/^tel:/i.test(href)) return svg(<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />);
  if (x.link.target === "_blank" || /^https?:/i.test(href)) return svg(<><path d="M14 4h6v6" /><path d="M20 4 10 14" /><path d="M19 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h4" /></>);
  return null;
}

export type MegaItem = {
  key: string;
  title: string;
  /* the link's address and click (StorefrontTheme gives sectionBase.tsx linkProps: a category, a page, a part, a web address) */
  link: { href?: string; onClick?: (e: React.MouseEvent) => void; target?: string; rel?: string };
  /* the first product of the category, for its picture */
  pic?: StoreProduct;
  /* his own picture for the link (over the product's) */
  image?: string;
  count?: number;
  /* the links under it: then it is the heading of a column (menu test #1). A heading without a link of its own is plain words. */
  children?: MegaItem[];
  /* a heading with no link of its own */
  plain?: boolean;
};

/** A picture beside the links, with his own words and link (menu test #2) */
export type MegaCard = { key: string; title: string; image: string; link: MegaItem["link"] };

/* The picture of a link: his own, else the product's */
function ItemPic({ x, sizes, className }: { x: MegaItem; sizes: string; className: string }) {
  if (x.image)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={x.image} alt="" loading="lazy" decoding="async" className={`${className} object-cover`} />;
  return x.pic ? <ProductImage p={x.pic} flat sizes={sizes} className={className} /> : null;
}

const words = {
  en: { products: (n: number) => (n === 1 ? "1 product" : `${countNum(n)} products`) },
  ar: { products: (n: number) => arCount(n, { one: "منتج واحد", two: "منتجان", few: "منتجات", many: "منتجًا" }) },
};

const chevron = (open: boolean) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${open ? "rotate-180" : ""}`}>
    <path d="m6 9 6 6 6-6" />
  </svg>
);

/** One dropdown of the header: its button and, while open, its panel under the header (positioned against the header,
    which is the nearest positioned box: keep the boxes between them unpositioned) */
export function MegaMenu({ title, items, cards = [], viewAll, open, onOpen, onClose, compact, lang, triggerClass, triggerStyle, pad, pictures, counts, pop, small = false }: {
  title: string;
  items: MegaItem[];
  cards?: MegaCard[];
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
  /* a small list under the button instead of the full-width panel (on a computer; a phone shows its list either way) */
  small?: boolean;
}) {
  const w = words[lang];
  const id = useId();
  const wrap = useRef<HTMLSpanElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /* only while it is still the one open: the mouse may have gone on to the dropdown beside it, which onClose would shut */
  const openNow = useRef(open);
  openNow.current = open;
  const later = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => openNow.current && onClose(), 180);
  };
  const now = () => clearTimeout(timer.current);
  /* opened by the mouse resting on it: the click that naturally follows keeps it open (menu test #19); a click on a
     menu opened by a click closes it */
  const hovered = useRef(false);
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
  /* the small list on a computer: placed against the header like the wide panel (the row of links scrolls sideways, so
     its edge cut off anything hanging below it), lined up under its own button */
  const [listAt, setListAt] = useState<{ left?: number; right?: number } | null>(null);
  useLayoutEffect(() => {
    if (!open || !small || compact) return setListAt(null);
    const place = () => {
      const b = btn.current, host = panel.current?.offsetParent as HTMLElement | null;
      if (!b || !host) return;
      const r = b.getBoundingClientRect(), h = host.getBoundingClientRect();
      /* the designer's preview is drawn smaller or bigger than it is: its scale, so the place is right in it too */
      const k = host.offsetWidth ? h.width / host.offsetWidth : 1;
      setListAt(getComputedStyle(b).direction === "rtl" ? { right: Math.max(0, (h.right - r.right) / k) } : { left: Math.max(0, (r.left - h.left) / k) });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open, small, compact]);

  const go = (x: MegaItem) => (e: React.MouseEvent) => {
    x.link.onClick?.(e);
    onClose();
  };
  const count = (x: MegaItem) => (counts && typeof x.count === "number" ? <span className="text-xs font-normal opacity-60">{w.products(x.count)}</span> : null);

  return (
    <span
      ref={wrap}
      className="inline-flex shrink-0"
      onPointerEnter={(e) => { if (e.pointerType === "mouse" && !compact) { now(); if (!open) hovered.current = true; onOpen(); } }}
      onPointerLeave={(e) => { if (e.pointerType === "mouse" && !compact) later(); }}
    >
      <button
        ref={btn}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          if (open && hovered.current) return void (hovered.current = false);
          hovered.current = false;
          if (open) onClose();
          else onOpen();
        }}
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
          /* the header stays at the top of the screen, so a list longer than the room under it scrolls inside itself
             (the page scrolling closes it, so its end could not be reached otherwise) */
          className={small && !compact
            ? `absolute top-full z-40 mt-1 max-h-[calc(100dvh-var(--sf-headend,var(--sf-head,0px))-1rem)] min-w-[13rem] max-w-[20rem] overflow-y-auto overscroll-contain rounded-[var(--sf-ri)] text-start font-normal normal-case tracking-normal shadow-[0_18px_40px_-18px_rgba(0,0,0,0.35)] ${pop ? "border-2 border-[var(--sf-text)]" : "border"}`
            : `absolute inset-x-0 top-full z-40 text-start font-normal normal-case tracking-normal shadow-[0_18px_40px_-18px_rgba(0,0,0,0.35)] ${pop ? "border-y-2 border-[var(--sf-text)]" : "border-y"} overflow-y-auto overscroll-contain ${compact ? "max-h-[70vh]" : "max-h-[calc(100dvh-var(--sf-headend,var(--sf-head,0px))-1rem)]"}`}
          style={{ background: "var(--sf-bg)", color: "var(--sf-text)", ...(small && !compact ? (listAt ?? { visibility: "hidden" as const }) : { paddingInline: pad }), ...(pop ? {} : { borderColor: "color-mix(in srgb, var(--sf-text) 10%, transparent)" }) }}
        >
          {compact || small ? (
            /* a phone: one row each, under the header */
            <ul className="px-4 py-2">
              {items.map((x) => (
                <li key={x.key}>
                  {x.plain ? (
                    <p className="flex min-h-[40px] items-center px-2 pt-2 text-xs font-bold uppercase tracking-wide opacity-60"><bdi>{x.title}</bdi></p>
                  ) : (
                    <a {...x.link} onClick={go(x)} className="flex min-h-[48px] items-center gap-3 rounded-[var(--sf-ri)] px-2 py-1.5 text-sm font-semibold transition hover:bg-black/[0.05]">
                      {pictures && (x.image || x.pic) && <ItemPic x={x} sizes="40px" className="h-10 w-10 shrink-0 overflow-hidden rounded-[var(--sf-ri)]" />}
                      <span className="flex min-w-0 flex-1 flex-col items-start"><bdi className="max-w-full truncate">{x.title}</bdi>{count(x)}</span>
                    </a>
                  )}
                  {!!x.children?.length && (
                    <ul className="mb-1 ms-3 border-s-2 ps-2" style={{ borderColor: "color-mix(in srgb, var(--sf-text) 12%, transparent)" }}>
                      {x.children.map((k) => (
                        <li key={k.key}>
                          <a {...k.link} onClick={go(k)} className="flex min-h-[44px] items-center rounded-[var(--sf-ri)] px-2 text-sm transition hover:bg-black/[0.05]"><bdi className="max-w-full truncate">{k.title}</bdi></a>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
              {cards.length > 0 && (
                <li className="grid grid-cols-2 gap-3 py-2">
                  {cards.map((k) => (
                    <a key={k.key} {...k.link} onClick={go({ key: k.key, title: k.title, link: k.link })} className="block">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={k.image} alt="" loading="lazy" decoding="async" className="aspect-[4/3] w-full rounded-[var(--sf-ri)] object-cover" />
                      {k.title && <bdi className="mt-1.5 block truncate text-xs font-bold uppercase tracking-wide">{k.title}</bdi>}
                    </a>
                  ))}
                </li>
              )}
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
              <div className="flex items-start gap-8">
              <div className="min-w-0 flex-1">
              {items.some((x) => x.children?.length) ? (
                /* headings with their links under them, a column each (menu test #1) */
                <div className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-x-8 gap-y-6">
                  {items.map((x) => (
                    <div key={x.key} className="min-w-0">
                      {x.plain ? (
                        <p className="mb-2 text-sm font-bold"><bdi>{x.title}</bdi></p>
                      ) : (
                        <a {...x.link} onClick={go(x)} className="mb-2 flex items-center gap-2 text-sm font-bold transition hover:text-[var(--sf-primarytext,var(--sf-primary))]">
                          {pictures && (x.image || x.pic) && <ItemPic x={x} sizes="36px" className="h-9 w-9 shrink-0 overflow-hidden rounded-[var(--sf-ri)]" />}
                          <bdi className="min-w-0 truncate">{x.title}</bdi>
                        </a>
                      )}
                      {!!x.children?.length && (
                        <ul>
                          {x.children.map((k) => (
                            <li key={k.key}>
                              <a {...k.link} onClick={go(k)} className="flex min-h-[34px] items-center py-1 text-sm transition hover:text-[var(--sf-primarytext,var(--sf-primary))]"><bdi>{k.title}</bdi></a>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              ) : pictures ? (
                <ul className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-5">
                  {items.map((x) => (
                    <li key={x.key}>
                      <a {...x.link} onClick={go(x)} className="group/mm block rounded-[var(--sf-ri)] outline-offset-4">
                        <span className={`block aspect-[4/3] overflow-hidden rounded-[var(--sf-ri)] ${pop ? "border-2 border-[var(--sf-text)]" : "ring-1 ring-black/[0.06]"}`} style={{ background: "color-mix(in srgb, var(--sf-primary) 10%, var(--sf-bg))" }}>
                          {x.image || x.pic ? (
                            <ItemPic x={x} sizes="200px" className="h-full w-full transition duration-300 group-hover/mm:scale-105" />
                          ) : (
                            <span aria-hidden className="grid h-full w-full place-items-center text-2xl font-bold opacity-40" style={{ fontFamily: "var(--sf-heading)" }}>{linkMark(x) ?? x.title.slice(0, 1)}</span>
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
              {/* his pictures beside the links, each with his own words (menu test #2) */}
              {cards.length > 0 && (
                <div className="grid shrink-0 gap-5" style={{ gridTemplateColumns: `repeat(${cards.length}, minmax(0, 13rem))` }}>
                  {cards.map((k) => (
                    <a key={k.key} {...k.link} onClick={go({ key: k.key, title: k.title, link: k.link })} className="group/mc block min-w-0">
                      <span className={`block aspect-[4/5] overflow-hidden rounded-[var(--sf-ri)] ${pop ? "border-2 border-[var(--sf-text)]" : ""}`}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={k.image} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-300 group-hover/mc:scale-105" />
                      </span>
                      {k.title && <bdi className="mt-2 block truncate text-sm font-bold uppercase tracking-wide transition group-hover/mc:text-[var(--sf-primarytext,var(--sf-primary))]">{k.title}</bdi>}
                    </a>
                  ))}
                </div>
              )}
              </div>
            </div>
          )}
        </div>
      )}
    </span>
  );
}

/** A dropdown in the store's sidebar: its name opens its links in place, under it */
export function DrawerDropdown({ title, items, cards = [], viewAll, className, style, onGo }: { title: string; items: MegaItem[]; cards?: MegaCard[]; viewAll?: MegaItem | null; className: string; style?: React.CSSProperties; onGo: () => void }) {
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
              {x.plain ? (
                <p className="flex min-h-[36px] items-center px-3 pt-1 text-xs font-bold uppercase tracking-wide opacity-60"><bdi>{x.title}</bdi></p>
              ) : (
                <a {...x.link} onClick={go(x)} className="flex min-h-[40px] items-center rounded-lg px-3 text-sm font-semibold transition hover:bg-black/[0.05]">
                  <bdi>{x.title}</bdi>
                </a>
              )}
              {/* the links under a heading */}
              {!!x.children?.length && (
                <ul className="ms-3 space-y-0.5">
                  {x.children.map((k) => (
                    <li key={k.key}>
                      <a {...k.link} onClick={go(k)} className="flex min-h-[40px] items-center rounded-lg px-3 text-sm transition hover:bg-black/[0.05]"><bdi>{k.title}</bdi></a>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
          {cards.length > 0 && (
            <li className="grid grid-cols-2 gap-2 py-1.5 pe-1">
              {cards.map((k) => (
                <a key={k.key} {...k.link} onClick={go({ key: k.key, title: k.title, link: k.link })} className="block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={k.image} alt="" loading="lazy" decoding="async" className="aspect-[4/3] w-full rounded-lg object-cover" />
                  {k.title && <bdi className="mt-1 block truncate text-xs font-bold">{k.title}</bdi>}
                </a>
              ))}
            </li>
          )}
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
