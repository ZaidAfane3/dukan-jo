"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Logo } from "./Nav";
import { supportLinks, usePublicSettings } from "./platformPublic";
import { FlagJO } from "./Flag";
import { brandName, type Lang } from "./content";
import { linkAttrs, SOCIAL_NAMES, withSupport, type IndustryIcon, type SiteView } from "./siteContent";
import { useHomeLink, useSite, useSiteLang } from "./useSiteContent";
import { SeenShipMark } from "./SeenShip";
import { Reveal, Tilt, Typed } from "./ui";
import { STORE_PREFIX } from "./siteAddress";
import { pictureProps } from "./picture";

/* hover effects (here and on the other buttons that lift) only where there is a real pointer: on a phone a tap left
   the button lifted and darkened until the next tap elsewhere */
const cta = "rounded-xl bg-ink px-6 py-3.5 font-semibold text-white transition [@media(hover:hover)]:hover:-translate-y-0.5 [@media(hover:hover)]:hover:bg-deep";

/* ---------- Industries ---------- */
const svg = (d: React.ReactNode) => (
  <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {d}
  </svg>
);

/* Own simple line icons; each industry in components/siteContent.ts picks one by name */
const industryIcons: Record<IndustryIcon, React.ReactNode> = {
  /* a hoodie: the hood, the sleeves, the pocket and the two strings */
  fashion: svg(<><path d="M8.5 5.2C9.2 3.8 10.5 3 12 3s2.8.8 3.500 2.200" /><path d="M8.500 5.200 4 7.500 2.500 17l3 .8L6.500 13v8h11v-8l1 4.800 3-.8L20 7.500l-4.500-2.300" /><path d="M8.500 5.200C9 8 10.300 9.500 12 9.500s3-1.500 3.500-4.300" /><path d="M10.500 9.500v3M13.500 9.500v3" /><path d="M8.500 17h7l-.8 3.500H9.300L8.500 17Z" /></>),
  perfume: svg(<><path d="M10 3h4v3h-4zM9 6h6v2H9z" /><path d="M7 11a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-8Z" /><path d="M10 14h4" /></>),
  jewelry: svg(<><path d="M6 4h12l3 5-9 11L3 9l3-5Z" /><path d="M3 9h18M9 4l3 16M15 4l-3 16" /></>),
  digital: svg(<><rect x="3" y="6" width="18" height="12" rx="4" /><path d="M8 10v4M6 12h4M16 11h.01M18 13h.01" /></>),
  electronics: svg(<><rect x="3" y="5" width="18" height="11" rx="2" /><path d="M8 20h8M12 16v4" /></>),
  beauty: svg(<><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" /><path d="M19 17l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2Z" /></>),
  home: svg(<><path d="M4 11V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3" /><path d="M2 12a2 2 0 0 1 4 0v2h12v-2a2 2 0 0 1 4 0v6H2v-6Z" /><path d="M5 18v2M19 18v2" /></>),
  /* a store front, as in the logo, for an industry with no picture of its own */
  store: svg(<path d="M4 9 5.5 4h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6" />),
};

/* Small icons for the three points of a detail card */
const detailIcons = [
  <path key="a" d="M20 12 12 20 4 12V4h8l8 8ZM8.5 8.5h.01" />,
  <path key="b" d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2s0-2 1.5-2h2a3 3 0 0 0 3-3A9 9 0 0 0 12 3ZM7.5 11h.01M10 7.5h.01M14.5 7.5h.01" />,
  <path key="c" d="M4 4h16v16H4zM4 15l5-4 4 3 3-2 4 3M8.5 8.5h.01" />,
];

/* How wide a store's window is (the card's big window, or the small one over it), so a phone gets a copy of the store's
   picture made for its width (components/picture.ts). The hidden pictures that load ahead use the same, so they fetch
   the very copy the window will show. */
const SHOT_SIZES = "(min-width: 1024px) 760px, 92vw";
const SHOT_SMALL_SIZES = "(min-width: 1024px) 340px, 44vw";

/* A few stores of an industry taking turns in one window: the first scrolls down its whole page, then the next fades in and does
   the same, and round again, without ever stopping. The address bar shows the store on screen. With less motion asked for, the
   stores simply change every few seconds. */
/* What a store's picture shows, for readers and search engines, in the page's language (`other`: the second, smaller window) */
const shotAlt = (lang: Lang, industry: string, other = false) =>
  lang === "ar"
    ? other ? `صفحة أخرى من متجر ${industry} نفسه` : `صفحة متجر ${industry} مصمم على دكان`
    : other ? `Another page of the same ${industry} store` : `A ${industry} store page made with Dukkan`;

function StoreTurns({ stores, name }: { stores: { src: string; address: string; view: string }[]; /* the industry's name */ name: string }) {
  const lang = useSiteLang();
  const [i, setI] = useState(0);
  /* the store that just finished: it stays on top, at the bottom of its page, and fades away while the next one starts */
  const [gone, setGone] = useState<string | null>(null);
  const next = () => {
    setGone(stores[i].src);
    setI((n) => (n + 1) % stores.length);
  };
  useEffect(() => {
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setInterval(next, 8000);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stores.length]);
  const st = stores[i];
  const after = stores[(i + 1) % stores.length];
  return (
    <div className="overflow-hidden rounded-2xl bg-white shadow-[0_40px_80px_-30px_rgba(20,20,20,0.55)] ring-1 ring-black/10">
      <div dir="ltr" className="relative flex items-center border-b border-black/10 bg-[#f4f1ea] px-4 py-2.5">
        <span className="mx-auto flex h-7 w-3/5 items-center justify-center gap-1.5 rounded-full bg-white text-xs text-[#7a6f62] ring-1 ring-black/5">
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
          {st.address}
        </span>
        {/* the eye opens the store on screen in a new tab, as a visitor sees it */}
        {st.view && <a href={st.view} target="_blank" rel="noreferrer" aria-label={lang === "ar" ? "افتح المتجر في صفحة جديدة" : "Open the store in a new tab"} title={lang === "ar" ? "افتح المتجر في صفحة جديدة" : "Open the store in a new tab"} className="absolute end-3 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full bg-white text-[#3d4a4f] shadow-sm ring-1 ring-black/10 transition [@media(hover:hover)]:hover:scale-105 [@media(hover:hover)]:hover:text-black">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2 12s3.500-6 10-6 10 6 10 6-3.500 6-10 6S2 12 2 12Z" /><circle cx="12" cy="12" r="2.500" /></svg>
        </a>}
      </div>
      <div className="relative h-[var(--box)] overflow-hidden [--box:22rem] sm:[--box:30rem] lg:[--box:36rem]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={`${st.src}-${i}`} {...pictureProps(st.src, SHOT_SIZES)} alt={shotAlt(lang, name)} draggable={false} className="dk-shot-once block w-full select-none" onAnimationEnd={(e) => e.animationName === "dk-shot-once" && next()} />
        {gone && (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={`gone-${gone}-${i}`} {...pictureProps(gone, SHOT_SIZES)} alt="" aria-hidden draggable={false} className="dk-shot-gone pointer-events-none absolute inset-x-0 top-0 block w-full select-none" onAnimationEnd={() => setGone(null)} />
        )}
        {/* the next store's picture loads now, so it appears at once */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {after.src !== st.src && <img {...pictureProps(after.src, SHOT_SIZES)} alt="" aria-hidden className="hidden" />}
      </div>
    </div>
  );
}

/* What an industry shows when it is pressed: a big window with a store like it (the whole page, scrolling slowly by itself),
   and a few lines about what Dukkan does for it. The card is wider than the page column. */
type Detail = NonNullable<SiteView["industries"]["items"][number]["detail"]>;

/* The "Start free" button under a feature or an industry card: the same words and address as the one in the top bar */
function StartButton({ className }: { className: string }) {
  const { s } = useSite();
  if (!s.nav.start.href) return null;
  return <a {...linkAttrs(s.nav.start.href)} className={className}>{s.nav.start.label}</a>;
}

function IndustryCard({ d, name }: { d: Detail; /* the industry's name */ name: string }) {
  const lang = useSiteLang();
  const shot = d.shots[0];
  return (
    <div className="mt-12" style={{ marginInline: "calc(50% - min(47vw, 42rem))" }}>
      <div className="animate-[fadeIn_0.5s_ease] overflow-hidden rounded-[2.25rem] bg-soft">
        <div className="grid items-center gap-10 p-6 sm:p-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-14 lg:p-14">
          <div>
            <h3 className="text-[clamp(1.625rem,0.75rem+4vw,1.875rem)] font-extrabold tracking-tight sm:text-4xl">{d.title}</h3>
            <p className="mt-4 text-lg leading-relaxed text-muted">{d.body}</p>
            <ul className="mt-8 space-y-5">
              {d.bullets.map((b, i) => (
                <li key={i} className="flex items-center gap-4 text-lg font-semibold">
                  <svg viewBox="0 0 24 24" className="h-8 w-8 shrink-0 text-primary" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{detailIcons[i % detailIcons.length]}</svg>
                  {b}
                </li>
              ))}
            </ul>
            <StartButton className={`${cta} mt-10 inline-block`} />
          </div>

          {/* A few stores of this industry take turns in one window */}
          {d.stores.length ? (
            <StoreTurns stores={d.stores} name={name} />
          ) : shot && (
            <div className="relative pb-8 sm:pb-10">
            <div className="group overflow-hidden rounded-2xl bg-white shadow-[0_40px_80px_-30px_rgba(20,20,20,0.55)] ring-1 ring-black/10">
              <div dir="ltr" className="flex items-center border-b border-black/10 bg-[#f4f1ea] px-4 py-2.5">
                <span className="mx-auto flex h-7 w-3/5 items-center justify-center gap-1.5 rounded-full bg-white text-xs text-[#7a6f62] ring-1 ring-black/5">
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
                  {STORE_PREFIX}your-store
                </span>
              </div>
              <div className="h-[var(--box)] overflow-hidden [--box:22rem] sm:[--box:30rem] lg:[--box:36rem]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img {...pictureProps(shot.src, SHOT_SIZES)} alt={shotAlt(lang, name)} draggable={false} className="dk-shot block w-full select-none" />
              </div>
            </div>
            {/* A second page of the same store, in a smaller window that overlaps the first, scrolling on its own */}
            {d.shots[1] && (
              <div className="absolute bottom-0 end-3 w-[44%] overflow-hidden rounded-xl bg-white shadow-[0_30px_60px_-20px_rgba(20,20,20,0.65)] ring-1 ring-black/10 sm:end-6">
                <div dir="ltr" className="flex items-center gap-1 border-b border-black/10 bg-[#f4f1ea] px-2.5 py-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#ff5f57]" /><span className="h-1.5 w-1.5 rounded-full bg-[#febc2e]" /><span className="h-1.5 w-1.5 rounded-full bg-[#28c840]" />
                </div>
                <div className="h-[var(--box)] overflow-hidden [--box:9rem] sm:[--box:12rem] lg:[--box:14rem]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img {...pictureProps(d.shots[1].src, SHOT_SMALL_SIZES)} alt={shotAlt(lang, name, true)} draggable={false} className="dk-shot block w-full select-none" style={{ animationDelay: "-18s", animationDuration: "40s" }} />
                </div>
              </div>
            )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function Industries() {
  const { lang, s } = useSite();
  const items = s.industries.items;
  const rtl = lang === "ar";
  /* Every industry is always there: the open one is the big card in the middle and the others are small icons on its two sides.
     The ones near it show and the farther ones fade away toward the edges. Each press of the arrow opens the next one and they
     all glide to their new place together. */
  const [picked, setActive] = useState(0);
  /* if the list is shorter than the card that was open, the last card that exists stays open */
  const active = Math.min(picked, Math.max(0, items.length - 1));
  /* The opening (when the row first comes into view) and the end (after the last industry): all the icons stand in one even
     row and a wave runs through them. After the end it starts again from the first. */
  const [finale, setFinale] = useState(false);
  const [seen, setSeen] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    /* The opening plays once, the first time the row comes into view */
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        setSeen(true);
        setFinale(true);
        timer.current = window.setTimeout(() => setFinale(false), 3600);
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const next = () => {
    if (finale) return;
    if (active >= items.length - 1) {
      setFinale(true);
      timer.current = window.setTimeout(() => {
        setFinale(false);
        setActive(0);
      }, 8000);
      return;
    }
    setActive(active + 1);
  };

  /* with no industries in components/siteContent.ts the section goes too */
  if (!items.length) return null;

  /* How far an item's middle is from the middle of the stage, toward the end side */
  const place = (i: number) => (finale ? (i - (items.length - 1) / 2) * 5 : i === active ? 0 : (10.5 + (Math.abs(i - active) - 1) * 4.25) * Math.sign(i - active));

  const arrow = "pointer-events-auto grid h-10 w-10 place-items-center rounded-full bg-card/70 text-fg/70 shadow-lg ring-1 ring-fg/10 backdrop-blur transition duration-300 hover:scale-110 hover:bg-card hover:text-fg md:h-12 md:w-12";
  const chevron = <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m15 6-6 6 6 6" /></svg>;
  /* The farther icons fade toward the two edges (in the opening and the end the whole row shows) */
  const mask = finale ? "linear-gradient(to right, transparent, black 2.5rem, black calc(100% - 2.5rem), transparent)" : "linear-gradient(to right, transparent 4%, black 30%, black 70%, transparent 96%)";

  return (
    <section id="industries" className="mx-auto max-w-6xl px-5 py-20 max-sm:py-[clamp(3.5rem,3rem+3vw,4.5rem)]">
      {/* The picture of the card open now and of the next one load ahead, so a card has its picture the moment it opens
          (not every card's at once: each is a whole store page) */}
      {items.map((x, i) => x.detail?.shots[0] && (i === active || i === (active + 1) % items.length) && <img key={i} {...pictureProps(x.detail.shots[0].src, SHOT_SIZES)} alt="" aria-hidden className="hidden" />)}
      <Reveal>
        <h2 className="text-center text-[clamp(1.625rem,0.75rem+4vw,1.875rem)] font-extrabold tracking-tight sm:text-4xl">{s.industries.title}</h2>
      </Reveal>

      {/* On a phone the stage below has room for the open card only: its neighbours were cut off and the arrows sat
          over them. So there the industries are a row of chips to swipe sideways (each one 44 px tall to tap), the open
          one dark, and the chip pressed glides to the middle of the row; the stage with its arrows and its wave shows
          from the sm size up. */}
      <div className="-mx-5 mt-8 flex snap-x scroll-px-5 gap-2 overflow-x-auto overscroll-x-contain px-5 pb-2 [scrollbar-width:none] sm:hidden [&::-webkit-scrollbar]:hidden">
        {items.map((ind, i) => (
          <button
            key={i}
            type="button"
            aria-pressed={active === i}
            onClick={(e) => {
              setActive(i);
              const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
              e.currentTarget.scrollIntoView({ inline: "center", block: "nearest", behavior: smooth ? "smooth" : "auto" });
            }}
            className={`flex min-h-[44px] shrink-0 snap-start items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors [&_svg]:h-5 [&_svg]:w-5 ${
              active === i ? "bg-ink text-white" : "bg-card text-fg ring-1 ring-fg/10"
            }`}
          >
            <span className={active === i ? "text-white" : "text-primary"}>{industryIcons[ind.icon] ?? industryIcons.store}</span>
            <span className="whitespace-nowrap">{ind.name}</span>
          </button>
        ))}
      </div>

      <div className="relative mt-10 px-11 max-sm:hidden md:px-14">
        {/* The arrows sit at the two sides on a soft fade, like the feedback arrows. The back arrow fades away on the first card. */}
        <div className={`pointer-events-none absolute inset-y-0 start-0 z-10 flex w-11 items-center justify-start bg-gradient-to-r from-page via-page/70 to-transparent transition-opacity duration-500 md:w-14 rtl:bg-gradient-to-l ${active === 0 || finale ? "opacity-0" : "opacity-100"}`}>
          <button type="button" onClick={() => setActive(Math.max(0, active - 1))} disabled={active === 0 || finale} tabIndex={active === 0 || finale ? -1 : 0} aria-label={rtl ? "السابق" : "Previous"} className={`${arrow} ${active === 0 || finale ? "!pointer-events-none" : ""}`}>
            <span className="rtl:rotate-180">{chevron}</span>
          </button>
        </div>
        <div className={`pointer-events-none absolute inset-y-0 end-0 z-10 flex w-11 items-center justify-end bg-gradient-to-l from-page via-page/70 to-transparent transition-opacity duration-500 md:w-14 rtl:bg-gradient-to-r ${finale ? "opacity-0" : "opacity-100"}`}>
          <button type="button" onClick={next} aria-label={rtl ? "التالي" : "Next"} disabled={finale} className={`${arrow} ${active === 0 && seen && !finale ? "dk-nudge" : ""} ${finale ? "!pointer-events-none" : ""}`}>
            <span className="rotate-180 rtl:rotate-0">{chevron}</span>
          </button>
        </div>

        {/* The stage: cards are placed from its middle, and the edges fade so cards dissolve as they slide away */}
        <div ref={stage} className={`relative h-48 transition-transform duration-700 [overflow-x:clip] ${finale ? "max-sm:scale-[0.7]" : ""}`} style={{ maskImage: mask, WebkitMaskImage: mask }}>
          {finale && (
            <>
              <span aria-hidden className="dk-halo absolute left-1/2 top-1/2 h-40 w-[30rem] max-w-full rounded-full bg-primary/10 ring-2 ring-primary/40" />
              <span aria-hidden className="dk-halo absolute left-1/2 top-1/2 h-40 w-[30rem] max-w-full rounded-full ring-2 ring-primary/30" style={{ animationDelay: "0.9s" }} />
            </>
          )}
          {items.map((ind, i) => {
            const on = active === i && !finale;
            const x = place(i) * (rtl ? -1 : 1);
            return (
              <button
                key={i}
                onClick={() => {
                  /* In the opening or the end a logo is a link: it ends the wave and opens that industry */
                  if (finale) {
                    window.clearTimeout(timer.current);
                    setFinale(false);
                  }
                  setActive(i);
                }}
                aria-pressed={on}
                aria-label={ind.name}
                title={ind.name}
                className={`absolute left-1/2 top-1/2 flex cursor-pointer flex-col items-center justify-center overflow-hidden border font-semibold transition-all duration-700 ease-[cubic-bezier(0.4,0,0.2,1)] ${
                  on
                    ? "z-10 h-40 w-56 gap-4 rounded-3xl border-ink bg-ink text-white shadow-lg sm:w-64"
                    : `h-14 w-14 gap-0 rounded-2xl text-primary hover:border-primary ${finale ? "border-primary bg-primary/10 hover:bg-primary hover:text-white hover:shadow-lg" : "border-primary/25 bg-card"}`
                }`}
                style={{ transform: `translate(calc(-50% + ${x}rem), -50%) scale(${seen ? 1 : 0.6})`, opacity: seen ? 1 : 0, transitionDelay: finale ? `${i * 70}ms` : undefined }}
              >
                <span className={`${finale ? "dk-wave" : "transition-transform duration-700"} ${on ? "scale-125 text-white" : "scale-100"}`} style={finale ? { animationDelay: `${i * 140}ms` } : undefined}>{industryIcons[ind.icon] ?? industryIcons.store}</span>
                <span className={`whitespace-nowrap text-base leading-snug transition-all duration-700 ${on ? "max-h-8 opacity-100" : "max-h-0 opacity-0"}`}>{ind.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* In the finale this line pops up bigger, with a ray of light crossing it, and then settles */}
      {(finale || !items[active].detail) && <p key={`${finale ? "all" : active}-${lang}`} className={`mt-6 text-center ${finale ? "dk-pop dk-text-brand text-2xl font-extrabold sm:text-3xl" : "animate-[fadeIn_0.5s_ease] text-lg text-muted"}`}>
        {finale ? s.industries.finale : items[active].blurb}
      </p>}

      {/* An industry with a detail card opens it under the line: pictures of a store like it, and what Dukkan does for it */}
      {!finale && items[active].detail && <IndustryCard key={`${active}-${lang}`} d={items[active].detail!} name={items[active].name} />}
    </section>
  );
}

/* ---------- Buying experience: three cards in a horizontal row ---------- */
function Tile({ children }: { children: React.ReactNode }) {
  return (
    <Tilt max={20}>
      <div className="relative grid h-[27rem] place-items-center rounded-[2rem] bg-soft p-6" style={{ transformStyle: "preserve-3d" }}>
        {/* Soft shadow on the "floor" under the raised card */}
        <div className="absolute bottom-6 h-6 w-44 rounded-full bg-ink/20 blur-xl" style={{ transform: "translateZ(5px)" }} />
        <div
          className="w-full max-w-[19rem] rounded-2xl bg-card p-5 shadow-[0_30px_60px_-20px_rgba(20,20,20,0.45)]"
          style={{ transform: "translateZ(55px)" }}
        >
          {children}
        </div>
      </div>
    </Tilt>
  );
}

function LoginMock() {
  const { s } = useSite();
  const m = s.experience.login;
  return (
    <Tile>
      <p className="text-center text-lg font-bold tracking-wide">{m.brand}</p>
      <p className="mt-3 text-center text-sm font-semibold">{m.title}</p>
      <p className="mt-4 text-xs text-muted">{m.label}</p>
      <div dir="ltr" className="mt-1.5 flex items-center overflow-hidden rounded-md border border-fg/25 text-xs">
        <span dir="ltr" className="border-e border-fg/15 px-2.5 py-2.5 font-semibold">+962</span>
        <span dir="ltr" className="flex-1 px-2.5 py-2.5 text-muted">7 7123 4567</span>
      </div>
      <div className="mt-3 rounded-md bg-ink py-2.5 text-center text-xs font-semibold text-white">{m.button}</div>
      <p className="mt-3 text-center text-[11px] text-muted">{m.link}</p>
    </Tile>
  );
}

/**
 * A white badge with a payment logo from /public/logos. Until the logo file
 * is there it shows a plain text version, so nothing looks broken.
 */
function FileLogo({ src, fallback, imgClass = "max-h-[58%] max-w-[74%] object-contain", box = "h-8 w-14", alt = "" }: { src: string; fallback: React.ReactNode; imgClass?: string; box?: string; /* the logo's name where no words beside it say it ("": a logo next to its name) */ alt?: string }) {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    const probe = new Image();
    probe.onload = () => setOk(true);
    probe.src = src;
  }, [src]);
  return (
    <span className={`grid ${box} shrink-0 place-items-center overflow-hidden rounded-lg bg-white shadow-sm ring-1 ring-black/10`} dir="ltr">
      {ok ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} className={imgClass} />
      ) : (
        fallback
      )}
    </span>
  );
}

/** Dukkan's own pictogram for cash on delivery: a banknote handed to an open palm. */
function CashHandIcon() {
  return (
    <span className="grid h-8 w-14 shrink-0 place-items-center rounded-lg bg-white text-primary shadow-sm ring-1 ring-black/10">
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <g transform="rotate(-14 14 7)">
          <rect x="8" y="2.5" width="12" height="7.5" rx="1.3" />
          <circle cx="14" cy="6.25" r="1.7" />
        </g>
        <path d="M3 14.5h3l3.4 1.8h4.9c1.2 0 1.8 1.4.8 2.1L13 19.6H9L3 18.2" />
      </svg>
    </span>
  );
}

function VisaLogo({ box, imgClass, alt }: { box?: string; imgClass?: string; alt?: string }) {
  return (
    <FileLogo
      src="/logos/visa.png"
      box={box}
      imgClass={imgClass}
      alt={alt}
      fallback={<span className={`${box ? "text-base" : "text-xs"} font-black italic tracking-tight text-[#1a1f71]`}>VISA</span>}
    />
  );
}

function PayLogo({ index, alt }: { index: number; alt?: string }) {
  if (index === 0) {
    return (
      <span className="flex shrink-0 items-center gap-1">
        <VisaLogo alt={alt} />
      </span>
    );
  }
  if (index === 1) {
    return (
      <FileLogo
        src="/logos/applepay.png"
        alt={alt}
        fallback={<span className="text-[10px] font-bold text-black">Apple Pay</span>}
      />
    );
  }
  if (index === 2) {
    return <FileLogo src="/logos/cliq.png" alt={alt} imgClass="max-h-[80%] max-w-[88%] object-contain" fallback={<span className="text-xs font-extrabold tracking-tight text-[#141923]">CliQ</span>} />;
  }
  return <CashHandIcon />;
}

function PayMock() {
  const { s } = useSite();
  const m = s.experience.pay;
  return (
    <Tile>
      <p className="text-sm font-semibold">{m.title}</p>
      <ul className="mt-3 space-y-2">
        {m.options.map((o, i) => (
          <li key={i} className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-xs font-medium ${i === 0 ? "border-primary bg-primary/10" : "border-fg/15"}`}>
            <span className={`grid h-4 w-4 place-items-center rounded-full border ${i === 0 ? "border-primary" : "border-fg/30"}`}>
              {i === 0 && <span className="h-2 w-2 rounded-full bg-primary" />}
            </span>
            <PayLogo index={i} />
            {o}
          </li>
        ))}
      </ul>
      <div className="mt-3 rounded-md bg-ink py-2.5 text-center text-xs font-semibold text-white">{m.button}</div>
    </Tile>
  );
}

function TrackMock() {
  const { s } = useSite();
  const m = s.experience.track;
  const done = 3;
  return (
    <Tile>
      <p className="text-sm font-semibold">{m.title}</p>
      <p className="mt-1 text-[11px] text-muted">{m.order}</p>
      <ol className="mt-4 space-y-3">
        {m.steps.map((step, i) => (
          <li key={i} className="flex items-center gap-3 text-xs">
            <span aria-hidden className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] ${i < done ? "bg-primary text-white" : "border border-fg/25"}`}>{i < done && "✓"}</span>
            <span className={i < done ? "font-semibold" : "text-muted"}>{step}</span>
          </li>
        ))}
      </ol>
    </Tile>
  );
}

export function Experience() {
  const { s } = useSite();
  const c = s.experience;
  const mocks = [<LoginMock key="l" />, <PayMock key="p" />, <TrackMock key="t" />];
  return (
    <section className="mx-auto max-w-6xl px-5 py-20 max-sm:py-[clamp(3.5rem,3rem+3vw,4.5rem)]">
      <Reveal>
        <h2 className="text-center text-[clamp(1.625rem,0.75rem+4vw,1.875rem)] font-extrabold tracking-tight sm:text-4xl">{c.title}</h2>
      </Reveal>
      {/* A horizontal row: swipeable on phones, three across on larger screens. */}
      <div className="mt-12 flex snap-x snap-mandatory gap-6 overflow-x-auto pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:grid md:grid-cols-3 md:overflow-visible">
        {mocks.map((mock, i) => (
          <Reveal key={i} delay={i * 0.12} className="w-[78%] shrink-0 snap-center sm:w-[55%] md:w-auto">
            <figure className="text-center">
              {mock}
              <figcaption className="mx-auto mt-12 max-w-[16rem] text-xl font-bold leading-snug">{c.captions[i]}</figcaption>
            </figure>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ---------- Feature rows ---------- */
function MockCard({ index }: { index: number }) {
  const hues = ["from-brand-light to-brand", "from-brand-light to-brand-deep", "from-brand to-brand-ink", "from-[#f7f1ea] to-[#d9c9b5]", "from-brand-pale to-brand-light", "from-brand-deep to-brand-ink"];
  const hue = hues[index % hues.length];
  return (
    <Tilt max={20} className="mx-auto w-full max-w-md">
      <div className="relative aspect-[4/3] w-full" style={{ transformStyle: "preserve-3d" }}>
        {/* Back plate, pushed behind */}
        <div className={`absolute inset-0 rounded-3xl bg-gradient-to-br ${hue} opacity-30`} style={{ transform: "translateZ(-40px) translate(18px, 18px)" }} />
        {/* Main card */}
        <div
          className="absolute inset-0 rounded-3xl bg-card p-5 shadow-[0_35px_70px_-25px_rgba(20,20,20,0.45)]"
          style={{ transform: "translateZ(10px)", transformStyle: "preserve-3d" }}
        >
          <div className="mb-4 flex gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-300" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-300" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-300" />
          </div>
          {/* Raised image block */}
          <div className={`h-24 rounded-xl bg-gradient-to-br ${hue} shadow-lg`} style={{ transform: "translateZ(38px)" }} />
          <div className="mt-4 space-y-2" style={{ transform: "translateZ(18px)" }}>
            <div className="h-3 w-3/4 rounded-full bg-soft" />
            <div className="h-3 w-1/2 rounded-full bg-soft" />
            <div className="h-3 w-2/3 rounded-full bg-soft" />
          </div>
        </div>
        {/* Floating badge, closest to the viewer */}
        <div
          className={`absolute -top-4 end-6 grid h-12 w-12 place-items-center rounded-2xl text-lg font-bold shadow-xl ${index === 3 ? "" : "bg-primary text-white"}`}
          style={{ transform: "translateZ(85px)" }}
        >
          {index === 3 ? <SeenShipMark className="h-12 w-12" /> : "✓"}
        </div>
      </div>
    </Tilt>
  );
}

/* The payments feature gets its own picture: a store wallet card, a payments list,
   a small summary panel and the payment methods floating in front. */
const payText = {
  en: {
    panel: "Dukkan payments",
    paid: "Paid",
    cod: "Cash on delivery (COD)",
    methods: ["Visa", "Apple Pay", "CliQ", "Cash on delivery (COD)"],
  },
  ar: {
    panel: "مدفوعات دكان",
    paid: "مدفوعة",
    cod: "الدفع عند الاستلام",
    methods: ["فيزا", "ابل باي", "كليك", "الدفع عند الاستلام"],
  },
};

function PaymentsMock() {
  const lang = useSiteLang();
  const t = payText[lang];
  /* The blue behind the card drifts in its own random way each time the page opens (made after it opens, so the server and the browser agree) */
  const [drift, setDrift] = useState<{ dx: number; dy: number; r: number; dur: number; delay: number }[]>([]);
  useEffect(() => {
    const between = (a: number, b: number) => a + Math.random() * (b - a);
    const signed = (a: number, b: number) => (Math.random() < 0.5 ? -1 : 1) * between(a, b);
    setDrift([0, 1, 2].map(() => ({ dx: signed(10, 34), dy: signed(8, 26), r: signed(1, 4), dur: between(6, 12), delay: -between(0, 10) })));
  }, []);
  const move = (i: number) => (drift[i] ? { ["--dx" as string]: `${drift[i].dx}px`, ["--dy" as string]: `${drift[i].dy}px`, ["--r" as string]: `${drift[i].r}deg`, animationDuration: `${drift[i].dur}s`, animationDelay: `${drift[i].delay}s` } : undefined);
  const cur = lang === "ar" ? "د.أ" : "JOD";
  const rows = [
    { logo: <VisaLogo />, name: t.methods[0], date: "19/10/2026", amount: "1,250" },
    { logo: <PayLogo index={1} />, name: t.methods[1], date: "18/10/2026", amount: "350" },
    { logo: <PayLogo index={2} />, name: t.methods[2], date: "17/10/2026", amount: "620" },
    { logo: <PayLogo index={3} />, name: t.methods[3], date: "16/10/2026", amount: "180" },
  ];
  return (
    <Tilt max={20} className="mx-auto w-full max-w-lg">
      <div className="relative aspect-[5/3.8] w-full" style={{ transformStyle: "preserve-3d" }}>
        {/* Soft blue and mint glows that wander behind the card */}
        <span aria-hidden className={`absolute -start-6 bottom-[14%] h-44 w-44 rounded-full bg-brand-2/35 blur-2xl ${drift[0] ? "dk-plate" : ""}`} style={{ ...move(0), transform: "translateZ(-70px)" }} />
        <span aria-hidden className={`absolute -end-4 top-[22%] h-40 w-40 rounded-full bg-brand-light/40 blur-2xl ${drift[1] ? "dk-plate" : ""}`} style={{ ...move(1), transform: "translateZ(-70px)" }} />
        <div className="absolute inset-x-0 bottom-0 top-[25%]" style={{ transform: "translateZ(-45px) translate(18px, 18px)" }}>
          <div className={`h-full w-full rounded-3xl bg-gradient-to-br from-brand-light to-brand opacity-30 ${drift[2] ? "dk-plate" : ""}`} style={move(2)} />
        </div>

        {/* Payments list */}
        <div className="absolute inset-x-0 bottom-[6%] top-[25%] rounded-3xl bg-card p-4 pt-[14%] shadow-[0_35px_70px_-25px_rgba(20,20,20,0.45)]" style={{ transform: "translateZ(8px)", transformStyle: "preserve-3d" }}>
          <div className="mb-2 space-y-1.5">
            <div className="h-2 w-16 rounded-full bg-primary/50" />
            <div className="h-2 w-10 rounded-full bg-soft" />
          </div>
          <ul className="space-y-2.5" style={{ transform: "translateZ(14px)" }}>
            {rows.map((r) => (
              <li key={r.name} className="flex items-center gap-3 text-[11px]">
                <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-primary text-[9px] text-white">✓</span>
                {r.logo}
                <span className="min-w-0 flex-1 truncate font-medium">{r.name}</span>
                <span dir="ltr" className="hidden text-muted sm:block">{r.date}</span>
                <span dir="ltr" className="font-bold">{r.amount} <small className="font-semibold opacity-70">{cur}</small></span>
              </li>
            ))}
          </ul>
        </div>

        {/* Summary panel. On a narrow phone (up to 400 px, where this picture is as wide as the screen) it is a little
            wider and its rows drop their icons, or the amounts were drawn over their names */}
        <div className="absolute end-[0%] top-[2%] w-[50%] rounded-2xl bg-card p-4 shadow-2xl max-[400px]:w-[56%] max-[400px]:p-3" style={{ transform: "translateZ(78px)" }}>
          <p className="text-sm font-bold">{t.panel}</p>
          {[
            { k: t.paid, v: "2,000", icon: <path d="M4 8h16v11H4zM9 8V6a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M4 13h16" /> },
            { k: t.cod, v: "450", icon: (
              <>
                <g transform="rotate(-14 14 7)">
                  <rect x="8" y="2.5" width="12" height="7.5" rx="1.3" />
                  <circle cx="14" cy="6.25" r="1.7" />
                </g>
                <path d="M3 14.5h3l3.4 1.8h4.9c1.2 0 1.8 1.4.8 2.1L13 19.6H9L3 18.2" />
              </>
            ) },
          ].map((r) => (
            <p key={r.k} className="mt-3 flex items-center gap-2.5 text-[11px]">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/20 text-deep dark:text-primary max-[400px]:hidden">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{r.icon}</svg>
              </span>
              <span className="min-w-0 flex-1 font-medium">{r.k}</span>
              <span dir="ltr" className="font-bold">{r.v} <small className="font-semibold opacity-70">{cur}</small></span>
            </p>
          ))}
        </div>

        {/* Amount received with Apple Pay */}
        <div className="absolute start-[2%] top-[21%] flex w-[34%] items-center justify-between gap-2 rounded-xl bg-card px-3 py-2 shadow-xl" style={{ transform: "translateZ(100px)" }}>
          <span dir="ltr" className="text-xs font-bold text-deep dark:text-primary">30,000 <small className="text-[9px] font-semibold opacity-70">{cur}</small></span>
          <PayLogo index={1} alt={t.methods[1]} />
        </div>

        {/* The Visa logo floats just below the card's corner, so it never covers its rows (PayPal is no longer taken, so it is not shown) */}
        <div dir="ltr" className="absolute inset-x-[3%] -bottom-[11%] flex items-center justify-end gap-3" style={{ transform: "translateZ(100px)" }}>
          <div className="flex items-center rounded-2xl bg-card px-3 py-2 shadow-xl">
            <VisaLogo box="h-11 w-28" imgClass="max-h-[70%] max-w-[80%] object-contain" alt={t.methods[0]} />
          </div>
        </div>
      </div>
    </Tilt>
  );
}

/* Shipping feature picture: the whole map of Jordan (so it is recognised at once) with a magnifier on the north, where the
   cities are. Inside the magnifier Dukkan Ship's routes run between the cities, and a delivery moves along them. A city lights up
   every moment, like orders being picked up. The map outline is a transparent PNG used as a mask, so it takes the brand colors. */
const MAP = { w: 374, h: 422 }; /* size of the map image */
/* The cities, as points of the map image */
const fleetCities = [
  { x: 80, y: 83, en: "Irbid", ar: "إربد" },
  { x: 62, y: 123, en: "Salt", ar: "السلط" },
  { x: 82, y: 141, en: "Amman", ar: "عمّان" },
];
/* The part of the map the magnifier shows (a square of the image), and the same part drawn as a ring on the small map */
const LENS = { x: 5, y: 50, size: 150 };
const lensPct = (n: number, from: number) => ((n - from) / LENS.size) * 100;
const lensMask = {
  WebkitMaskSize: `${(MAP.w / LENS.size) * 100}% auto`,
  maskSize: `${(MAP.w / LENS.size) * 100}% auto`,
  WebkitMaskPosition: `${(LENS.x / MAP.w / (1 - LENS.size / MAP.w)) * 100}% ${(LENS.y / MAP.h / (1 - LENS.size / MAP.h)) * 100}%`,
  maskPosition: `${(LENS.x / MAP.w / (1 - LENS.size / MAP.w)) * 100}% ${(LENS.y / MAP.h / (1 - LENS.size / MAP.h)) * 100}%`,
};
const maskImg = { WebkitMaskImage: "url(/maps/jordan.png)", maskImage: "url(/maps/jordan.png)", WebkitMaskRepeat: "no-repeat", maskRepeat: "no-repeat" };

function FleetMap() {
  const lang = useSiteLang();
  const [active, setActive] = useState(2);
  /* the cities take turns only while the map is on the screen and the tab is in view (no redrawing nobody sees) */
  const box = useRef<HTMLDivElement>(null);
  const onScreen = useRef(false);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      onScreen.current = true;
      return;
    }
    const io = new IntersectionObserver(([e]) => {
      onScreen.current = e.isIntersecting;
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => {
      if (!onScreen.current || document.hidden) return;
      setActive((a) => {
        let n = a;
        while (n === a) n = Math.floor(Math.random() * fleetCities.length);
        return n;
      });
    }, 1900);
    return () => clearInterval(id);
  }, []);

  /* Routes between the cities, in the magnifier's own coordinates (0 to 100) */
  const pt = fleetCities.map((c) => ({ x: lensPct(c.x, LENS.x), y: lensPct(c.y, LENS.y) }));
  /* Each road is drawn once: trucks leave Amman for Irbid and for Salt */
  const roadA = { a: pt[0], c1: { x: pt[0].x + 14, y: pt[0].y + 12 }, c2: { x: pt[2].x + 14, y: pt[2].y - 14 }, b: pt[2] }; /* Irbid and Amman */
  const roadB = { a: pt[1], c1: { x: pt[1].x - 10, y: pt[1].y + 6 }, c2: { x: pt[2].x - 12, y: pt[2].y - 6 }, b: pt[2] }; /* Salt and Amman */
  const there = (r: typeof roadA) => `M ${r.a.x} ${r.a.y} C ${r.c1.x} ${r.c1.y}, ${r.c2.x} ${r.c2.y}, ${r.b.x} ${r.b.y}`; /* to Amman */
  const back = (r: typeof roadA) => `M ${r.b.x} ${r.b.y} C ${r.c2.x} ${r.c2.y}, ${r.c1.x} ${r.c1.y}, ${r.a.x} ${r.a.y}`; /* out of Amman */
  const roads = [there(roadA), there(roadB)];
  /* The trucks: going out of Amman on each road, each at its own speed and moment */
  const trucks = [
    { d: back(roadA), out: true, dur: 5.8, begin: 0 },
    { d: back(roadB), out: true, dur: 4.6, begin: 1.6 },
  ];

  return (
    <Tilt max={20} className="mx-auto w-full max-w-md">
      {/* dir="ltr" keeps the geometry of the picture the same in both languages */}
      <div ref={box} dir="ltr" className="relative aspect-[4/4.3] w-full" style={{ transformStyle: "preserve-3d" }}>
        <div className="absolute inset-0 rounded-3xl bg-gradient-to-br from-brand-light to-brand opacity-30" style={{ transform: "translateZ(-45px) translate(18px, 18px)" }} />
        <div className="absolute inset-0 rounded-3xl bg-card shadow-[0_35px_70px_-25px_rgba(20,20,20,0.45)]" style={{ transform: "translateZ(8px)", transformStyle: "preserve-3d" }}>
          {/* The whole of Jordan, small, with a ring on the part the magnifier shows */}
          <div className="absolute bottom-[5%] left-[5%] aspect-[374/422] w-[56%]">
            <div aria-hidden className="absolute inset-0 bg-gradient-to-br from-[#d4d4d8] to-[#8b8b92]" style={{ ...maskImg, WebkitMaskSize: "contain", maskSize: "contain", WebkitMaskPosition: "center", maskPosition: "center" }} />
            <span
              aria-hidden
              className="absolute rounded-full border-2 border-dashed border-primary bg-primary/10"
              style={{ left: `${(LENS.x / MAP.w) * 100}%`, top: `${(LENS.y / MAP.h) * 100}%`, width: `${(LENS.size / MAP.w) * 100}%`, aspectRatio: "1" }}
            />
          </div>

          {/* The line from the ring to the magnifier */}
          <svg aria-hidden viewBox="0 0 100 107.5" className="pointer-events-none absolute inset-0 h-full w-full">
            <line x1="22" y1="55" x2="66" y2="35" stroke="rgb(var(--primary))" strokeWidth="0.5" strokeDasharray="1.6 1.6" opacity="0.7" />
          </svg>

          {/* The magnifier: the north of Jordan, large, with Dukkan Ship in its cities */}
          <div className="absolute right-[3%] top-[3%] aspect-square w-[64%] overflow-hidden rounded-full bg-card shadow-[0_25px_50px_-15px_rgba(20,20,20,0.55)] ring-[5px] ring-white" style={{ transform: "translateZ(30px)" }}>
            <div className="absolute inset-0 bg-gradient-to-br from-brand-mist to-brand-pale" />
            <div aria-hidden className="absolute inset-0 bg-gradient-to-br from-[#d4d4d8] to-[#8b8b92]" style={{ ...maskImg, ...lensMask }} />
            <svg aria-hidden viewBox="0 0 100 100" className="absolute inset-0 h-full w-full">
              {roads.map((d, i) => (
                <path key={i} d={d} fill="none" stroke="rgb(var(--primary))" strokeWidth="0.9" strokeLinecap="round" strokeDasharray="2.4 2.4" opacity="0.55" />
              ))}
              {trucks.map((t, i) => (
                <g key={`t${i}`}>
                  {/* a delivery truck driving along the road: a small round badge with a truck, which bobs a little as it goes.
                      The ones leaving Amman are black with the truck turned the other way; the ones coming in are the brand color. */}
                  <g>
                    <circle r="4.6" fill={t.out ? "#111111" : "rgb(var(--primary))"} stroke="#ffffff" strokeWidth="0.7" />
                    <g transform={t.out ? "translate(2.9 -2.9) scale(-0.24 0.24)" : "translate(-2.9 -2.9) scale(0.24)"} fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <g>
                        <path d="M2 6.5h12V16H2zM14 9.5h4l3 3.5V16h-7" />
                        <circle cx="6.5" cy="17.5" r="1.8" fill={t.out ? "#111111" : "rgb(var(--primary))"} />
                        <circle cx="17.5" cy="17.5" r="1.8" fill={t.out ? "#111111" : "rgb(var(--primary))"} />
                        <animateTransform attributeName="transform" type="translate" values="0 0;0 -1.4;0 0;0 -1;0 0" dur="0.5s" repeatCount="indefinite" />
                      </g>
                    </g>
                    <animateMotion dur={`${t.dur}s`} repeatCount="indefinite" path={t.d} begin={`${t.begin}s`} />
                  </g>
                </g>
              ))}
            </svg>
            {fleetCities.map((c, i) => {
              const on = i === active;
              return (
                <span key={c.en} className="absolute" style={{ left: `${pt[i].x}%`, top: `${pt[i].y}%`, transform: "translate(-50%, -50%)" }}>
                  {on && <span aria-hidden className="absolute inset-0 -m-1.5 animate-ping rounded-full bg-primary/40" style={{ animationDuration: "2s" }} />}
                  <span className={`relative grid place-items-center rounded-full bg-card shadow-lg ring-2 transition-all duration-500 ${on ? "h-10 w-10 ring-primary" : "h-7 w-7 ring-white/80"}`}>
                    <SeenShipMark className={on ? "h-7 w-7" : "h-[18px] w-[18px]"} />
                  </span>
                  <span className={`pointer-events-none absolute left-full top-1/2 ms-2 -translate-y-1/2 whitespace-nowrap rounded-full bg-ink px-2.5 py-1 text-[11px] font-bold text-onink shadow-xl transition-all duration-500 ${on ? "scale-100 opacity-100" : "scale-75 opacity-0"}`}>
                    {lang === "ar" ? c.ar : c.en}
                  </span>
                </span>
              );
            })}
          </div>
        </div>

        {/* Brand tag floating in front */}
        <div className="absolute left-[4%] top-[3%] flex items-center gap-2 rounded-2xl bg-card px-3 py-2 shadow-xl" style={{ transform: "translateZ(96px)" }}>
          <SeenShipMark className="h-7 w-7" />
          <span className="text-xs font-extrabold">{lang === "ar" ? "شحن دكان" : "Dukkan Ship"}</span>
        </div>
      </div>
    </Tilt>
  );
}

/* Small icons in front of the payments bullet points. */
const featureIcons: Record<string, React.ReactNode[]> = {
  solutions: [
    <path key="t" d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />,
    <path key="a" d="M4 10v4l12 5V5L4 10ZM8 15l1 5h3l-1-4M19 9v6" />,
    <path key="b" d="M13 3 5 13h6l-1 8 8-10h-6l1-8Z" />,
    <g key="c"><circle cx="12" cy="12" r="9" /><path d="m9 12 2 2 4-4" /></g>,
  ],
  design: [
    <path key="t" d="M12 3a9 9 0 1 0 0 18c1.500 0 2-1 1.500-2s0-2 1.500-2h2a3 3 0 0 0 3-3A9 9 0 0 0 12 3ZM7.500 11h.01M10 7.500h.01M14.500 7.500h.01" />,
    <path key="a" d="M4 4h16v12H4zM8 20h8M12 16v4" />,
    <path key="b" d="m4 20 1-4 11-11 3 3L8 19l-4 1ZM14 7l3 3" />,
    <path key="c" d="M8 8 4 12l4 4M16 8l4 4-4 4M13 6l-2 12" />,
  ],
  shipping: [
    <g key="t"><path d="M2 6.500h12V16H2zM14 9.500h4l3 3.500V16h-7" /><circle cx="6.500" cy="17.500" r="1.800" /><circle cx="17.500" cy="17.500" r="1.800" /></g>,
    <path key="a" d="M12 21s7-6.100 7-11.500A7 7 0 0 0 5 9.500C5 14.900 12 21 12 21ZM12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5Z" />,
    <path key="b" d="M3 7h18v13H3zM3 7l3-4h12l3 4M10 12h4" />,
    <g key="c"><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.500 1.500M9 3h6" /></g>,
  ],
  marketing: [
    <path key="t" d="M4 10v4l12 5V5L4 10ZM8 15l1 5h3l-1-4M19 9v6" />,
    <path key="a" d="M20 12 12 20 4 12V4h8l8 8ZM8.500 8.500h.01" />,
    <path key="b" d="M4 19V9M10 19V5M16 19v-7M22 19H2" />,
    <path key="c" d="M21 12a9 9 0 1 1-3-6.700M21 4v5h-5" />,
  ],
};

const payIcons = [
  <path key="c" d="M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7ZM3 10h18M7 15h3" />,
  <path key="b" d="M13 3 5 13h6l-1 8 8-10h-6l1-8Z" />,
  <g key="t"><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.500 1.500M9 3h6" /></g>,
  <g key="s"><path d="M12 3 5 6v5c0 4.500 3 8 7 10 4-2 7-5.500 7-10V6l-7-3Z" /><path d="m9 12 2 2 4-4" /></g>,
];

export function Features() {
  const { s } = useSite();
  const c = s.features;
  if (!c.items.length) return null;
  /* The payments picture has soft glows and a back plate that drift a few dozen pixels past its sides on purpose
     (PaymentsMock, the dk-plate animation). On a phone the picture fills the width, so they drifted past the screen's edge
     and the whole page could be pushed sideways (with text cut at the other edge). Below 1152 px (max-w-6xl) this section is as wide
     as the screen, so clipping its sides cuts the glows exactly at the screen's edge and nothing else; from 1152 px up the
     section is narrower than the screen and the glows keep spilling into the margins as before. overflow-x: clip (not
     hidden) makes no scroll box, so nothing inside stops working (the sticky header, the tilt) and the top and bottom
     are not cut. */
  return (
    <section className="mx-auto max-w-6xl space-y-28 px-5 py-10 max-[1152px]:overflow-x-clip max-sm:space-y-[clamp(4.5rem,3rem+8vw,6rem)]">
      <Reveal>
        <h2 className="text-center text-[clamp(1.625rem,0.75rem+4vw,1.875rem)] font-extrabold tracking-tight sm:text-4xl">{c.title}</h2>
      </Reveal>
      {c.items.map((f, i) => {
        /* the picture and the icons come with the kind of feature set in components/siteContent.ts */
        const icons = f.kind === "payments" ? payIcons : featureIcons[f.kind];
        const pointIcons = f.kind === "payments" ? payIcons : icons?.slice(1);
        return (
        <div key={i} id={f.anchor || undefined} className={`grid items-center gap-12 lg:grid-cols-2 ${i % 2 ? "lg:[&>*:first-child]:order-2" : ""}`}>
          <Reveal y={40}>
            {f.kind === "payments" ? <PaymentsMock /> : f.kind === "shipping" ? <FleetMap /> : <MockCard index={i} />}
          </Reveal>
          <Reveal delay={0.1}>
            <span className="inline-flex items-center gap-2 rounded-full bg-soft px-4 py-1.5 text-sm font-bold text-deep dark:text-primary">
              {f.tag}
              {icons && (
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{icons[0]}</svg>
              )}
            </span>
            <Typed as="h3" text={f.title} speed={50} className="mt-5 text-3xl font-extrabold tracking-tight" />
            <Typed as="p" text={f.body} speed={22} className="mt-3 text-muted" />
            <ul className="mt-6 space-y-3">
              {f.points.map((p, j) => (
                <li key={j} className="flex items-start gap-3 font-medium">
                  {pointIcons?.length ? (
                    <svg viewBox="0 0 24 24" className="mt-0.5 h-6 w-6 shrink-0 text-primary" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{pointIcons[j % pointIcons.length]}</svg>
                  ) : (
                    <span className="mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary text-[10px] text-white">✓</span>
                  )}
                  {p}
                </li>
              ))}
            </ul>
            <StartButton className={`${cta} mt-8 inline-block`} />
          </Reveal>
        </div>
        );
      })}
    </section>
  );
}

/* ---------- Testimonials (placeholder quotes) ---------- */
/* Each quote card is a little 3D stack: a shadow slab behind, the card, then the
   quote mark and the store tag floating in front. Moving the mouse tilts it. */
const skins = [
  { card: "bg-card ring-1 ring-fg/10", text: "text-fg", muted: "text-muted", mark: "text-primary", slab: "bg-primary/15" },
  { card: "bg-ink", text: "text-onink", muted: "text-onink/70", mark: "text-primary", slab: "bg-ink/30" },
  { card: "bg-primary/10 ring-1 ring-primary/30", text: "text-fg", muted: "text-muted", mark: "text-deep dark:text-primary", slab: "bg-primary/20" },
];

const quoteMark = "M10 8C6 9.500 4 13 4 17v7h9v-9H8c0-3 1.500-5 4-6L10 8Zm14 0c-4 1.500-6 5-6 9v7h9v-9h-5c0-3 1.500-5 4-6L24 8Z";

export function Testimonials() {
  const { lang, s } = useSite();
  const c = s.testimonials;
  const all = c.items;
  /* Three cards are in view on a big screen and one on a phone. The arrows move the view one card at a time:
     on the first card you cannot go back, and after the last the next arrow goes round to the first again. */
  const [start, setStart] = useState(0);
  const [visible, setVisible] = useState(3);
  useEffect(() => {
    const fit = () => setVisible(window.innerWidth >= 768 ? 3 : 1);
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  const last = Math.max(0, all.length - visible);
  const at = Math.min(start, last);
  const arrow = "pointer-events-auto grid h-10 w-10 place-items-center md:h-12 md:w-12 rounded-full bg-card/70 text-fg/70 shadow-lg ring-1 ring-fg/10 backdrop-blur transition duration-300 hover:scale-110 hover:bg-card hover:text-fg";
  const chevron = <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m15 6-6 6 6 6" /></svg>;
  if (!all.length) return null;
  return (
    <section className="mx-auto max-w-6xl px-5 py-24 max-sm:py-[clamp(3.5rem,3rem+3vw,4.5rem)]">
      <Reveal>
        <h2 className="text-center text-[clamp(1.625rem,0.75rem+4vw,1.875rem)] font-extrabold tracking-tight sm:text-4xl">{c.title}</h2>
      </Reveal>
      <div className="relative mt-16 px-11 md:px-14">
      {/* The arrows sit at the two sides, on a soft fade. They fade away on the first and the last card. */}
      <div className={`pointer-events-none absolute inset-y-0 start-0 z-10 flex w-11 items-center justify-start md:w-14 bg-gradient-to-r from-page via-page/70 to-transparent transition-opacity duration-500 rtl:bg-gradient-to-l ${at === 0 ? "opacity-0" : "opacity-100"}`}>
        <button type="button" onClick={() => setStart(Math.max(0, at - 1))} disabled={at === 0} tabIndex={at === 0 ? -1 : 0} aria-label={lang === "ar" ? "السابق" : "Previous"} className={`${arrow} ${at === 0 ? "!pointer-events-none" : ""}`}>
          <span className="rtl:rotate-180">{chevron}</span>
        </button>
      </div>
      <div className={`pointer-events-none absolute inset-y-0 end-0 z-10 flex w-11 items-center justify-end md:w-14 bg-gradient-to-l from-page via-page/70 to-transparent transition-opacity duration-500 rtl:bg-gradient-to-r`}>
        <button type="button" onClick={() => setStart(at >= last ? 0 : at + 1)} aria-label={lang === "ar" ? "التالي" : "Next"} className={arrow}>
          <span className="rotate-180 rtl:rotate-0">{chevron}</span>
        </button>
      </div>
      {/* All the cards sit in one long row that slides: the card at the far side leaves and a new one comes in from the other side.
          The row is wider than the screen, so each card is a share of it, and it moves by one share at a time. */}
      <div className="-mx-12 [overflow-x:clip] [mask-image:linear-gradient(to_right,transparent,black_2.5rem,black_calc(100%-2.5rem),transparent)]">
       <div className="px-8">
        <div
          className="flex transition-transform duration-700 ease-[cubic-bezier(0.4,0,0.2,1)]"
          style={{ width: `${(all.length / visible) * 100}%`, transform: `translateX(${(lang === "ar" ? 1 : -1) * (at / all.length) * 100}%)` }}
        >
          {all.map((q, i) => {
            const n = i - at;
            const inView = n >= 0 && n < visible;
            const k = skins[i % skins.length];
            return (
              <div
                key={i}
                aria-hidden={!inView}
                className={`shrink-0 px-4 pb-10 pt-16 transition duration-700 ${inView ? "opacity-100" : "pointer-events-none opacity-0"} ${visible === 3 && n === 1 ? "-translate-y-8" : visible === 3 && n === 2 ? "translate-y-4" : ""}`}
                style={{ width: `${100 / all.length}%` }}
              >
                <Tilt max={20} perspective={800} className="h-full">
                  <figure
                    className={`relative h-full rounded-[2rem] p-8 pt-12 shadow-[0_30px_50px_-25px_rgb(0_0_0/0.35),inset_0_1px_0_rgb(255_255_255/0.35)] ${k.card}`}
                    style={{ transformStyle: "preserve-3d" }}
                  >
                    {/* Slab behind the card */}
                    <span aria-hidden className={`absolute inset-0 rounded-[2rem] ${k.slab}`} style={{ transform: "translateZ(-45px) translate(14px, 16px)" }} />

                    {/* Quote mark floating in front */}
                    <svg aria-hidden viewBox="0 0 32 32" className={`absolute -top-6 start-7 h-14 w-14 fill-current drop-shadow-xl ${k.mark}`} style={{ transform: "translateZ(90px)" }}>
                      <path d={quoteMark} />
                    </svg>

                    {/* The text is typed out when the card comes into view */}
                    <blockquote className={`text-lg font-medium leading-relaxed ${k.text}`} style={{ transform: "translateZ(36px)" }}>
                      {inView ? <Typed as="span" text={q.quote} speed={26} /> : <span>{q.quote}</span>}
                    </blockquote>

                    <figcaption className={`mt-7 flex items-center gap-3 text-sm ${k.muted}`} style={{ transform: "translateZ(60px)" }}>
                      {q.avatar ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={q.avatar} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover shadow-lg" />
                      ) : (
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary text-white shadow-lg">
                          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                            <path d="M4 9 5.500 4h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6" />
                          </svg>
                        </span>
                      )}
                      <span>
                        <strong className={`block ${k.text}`}>{q.name}</strong>
                        {q.role}
                      </span>
                    </figcaption>

                    {/* The card number: its box follows the page direction, so "end" is always the side away from the logo. Only the digits are forced left-to-right. */}
                    <span aria-hidden className={`pointer-events-none absolute bottom-3 end-6 text-6xl font-extrabold opacity-10 ${k.text}`} style={{ transform: "translateZ(8px)" }}>
                      <span dir="ltr">{String(i + 1).padStart(2, "0")}</span>
                    </span>
                  </figure>
                </Tilt>
              </div>
            );
          })}
        </div>
       </div>
      </div>
      </div>

    </section>
  );
}

/* Reliability: proof that Dukkan is a registered company. A wide card carries the registration (its border glows
   and moves, the emblem floats, the number links to the ministry's register), then three cards that tilt. */
export function Trust() {
  const { s } = useSite();
  const w = s.legal;
  const reg = s.legal;
  const contact = s.contact;
  /* the phone and email as staff set them in Diwan (Platform settings > Support contact); an empty one is left out */
  const support = supportLinks(usePublicSettings());
  /* the registration links to the ministry's register when components/siteContent.ts gives its address */
  const regLink = reg.url ? linkAttrs(reg.url) : null;
  const icons = [
    <path key="0" d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h6" />,
    <path key="1" d="M12 21s7-6.100 7-11.500A7 7 0 0 0 5 9.500C5 14.900 12 21 12 21ZM12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5Z" />,
    <path key="2" d="M5 4h4l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A15 15 0 0 1 4 5a1 1 0 0 1 1-1Z" />,
  ];
  return (
    <section className="mx-auto max-w-6xl px-5 py-24 max-sm:py-[clamp(3.5rem,3rem+3vw,4.5rem)]">
      <Reveal>
        <div className="mx-auto max-w-2xl text-center">
          <span className="dk-shimmer inline-flex items-center rounded-full bg-primary/10 px-4 py-1.5 text-sm font-bold text-deep">{w.tag}</span>
          <h2 className="mt-4 text-[clamp(1.625rem,0.75rem+4vw,1.875rem)] font-extrabold tracking-tight sm:text-4xl">{w.title}</h2>
          <p className="mt-3 text-muted">{w.sub}</p>
        </div>
      </Reveal>

      {/* The registration: a card with a moving gradient border */}
      <Reveal delay={0.1}>
        <div className="dk-glow mx-auto mt-12 max-w-3xl rounded-[2rem] p-[2px]">
          <div className="flex flex-wrap items-center justify-between gap-6 rounded-[calc(2rem-2px)] bg-card p-6 sm:p-8">
            <div className="flex items-center gap-5">
              <span className="dk-float grid h-24 w-24 shrink-0 place-items-center rounded-3xl bg-white shadow-[0_18px_40px_-18px_rgb(0_0_0/0.4)] ring-1 ring-black/5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/logos/jo-ministry.png" alt={reg.emblem} className="h-[4.5rem] w-auto" />
              </span>
              <div>
                <span className="dk-shimmer inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-deep">
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12 5 5 9-10" /></svg>
                  {reg.verified}
                </span>
                <p className="mt-2 text-sm text-muted">{reg.label}</p>
                {regLink ? (
                  <a {...regLink} dir="ltr" className="mt-0.5 block w-fit text-4xl font-extrabold tracking-wide underline decoration-primary/30 underline-offset-8 transition hover:text-primary hover:decoration-primary">
                    {reg.number}
                  </a>
                ) : (
                  <p dir="ltr" className="mt-0.5 w-fit text-4xl font-extrabold tracking-wide">{reg.number}</p>
                )}
                {regLink && reg.howTo && <p className="mt-3 max-w-xs text-xs leading-relaxed text-muted">{reg.howTo}</p>}
              </div>
            </div>
            {regLink && <a {...regLink} className="group inline-flex items-center gap-2 rounded-xl bg-ink px-6 py-3 text-sm font-semibold text-onink transition [@media(hover:hover)]:hover:-translate-y-0.5 [@media(hover:hover)]:hover:bg-deep">
              {w.check}
              <svg viewBox="0 0 24 24" className="h-4 w-4 transition-transform group-hover:-translate-x-1 ltr:rotate-180 ltr:group-hover:translate-x-1" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m15 6-6 6 6 6" /></svg>
            </a>}
          </div>
        </div>
      </Reveal>

      {/* Three across from the md size; on a phone a row to swipe sideways (like the buying experience above), each card
          most of the screen wide with the next one peeking in, instead of three tall cards one under the other. The row
          runs from screen edge to screen edge (-mx-5 px-5) and scrolls inside itself, so the page never scrolls sideways. */}
      <div className="-mx-5 mt-8 flex snap-x snap-mandatory scroll-px-5 gap-4 overflow-x-auto px-5 pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:mx-0 md:grid md:grid-cols-3 md:gap-6 md:overflow-visible md:px-0 md:pb-0">
        {w.cards.map((card, i) => (
          <Reveal key={i} delay={0.2 + i * 0.1} className="w-[82%] max-w-sm shrink-0 snap-start md:w-auto md:max-w-none">
            <Tilt max={12} perspective={800} className="h-full">
              <div className="group relative h-full overflow-hidden rounded-[2rem] bg-gradient-to-br from-soft/80 to-card p-7 ring-1 ring-fg/10 transition-shadow duration-300 hover:shadow-[0_30px_50px_-30px_rgb(0_0_0/0.35)]">
                <span className="relative grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-primary to-deep text-onink shadow-md">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{icons[i]}</svg>
                </span>
                <h3 className="relative mt-4 text-lg font-bold">{card.title}</h3>
                <p className="relative mt-1.5 text-sm leading-relaxed text-muted">{card.body}</p>
                {/* The place, and the phone and email: plain lines with a small icon */}
                {i === 1 && contact.place && (
                  <p className="relative mt-4 flex items-center gap-2 text-sm font-bold">
                    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-primary" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{icons[1]}</svg>
                    {contact.place}
                  </p>
                )}
                {i === 2 && (
                  <div className="relative mt-4 space-y-2 text-sm font-bold">
                    {support.tel && <a href={support.tel} dir="ltr" className="flex w-fit items-center gap-2 transition-colors hover:text-primary">
                      <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-primary" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{icons[2]}</svg>
                      {support.phone}
                    </a>}
                    {support.mailto && <a href={support.mailto} dir="ltr" className="flex w-fit items-center gap-2 transition-colors hover:text-primary">
                      <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-primary" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></svg>
                      {support.email}
                    </a>}
                  </div>
                )}
              </div>
            </Tilt>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* Small glass tiles that float around the final banner. They sit on both sides, at different heights, and each bobs at
   its own pace, so nothing moves together. */
const ctaTiles = [
  { pos: "start-[6%] top-[14%]", rot: -10, dur: 5.2, delay: 0, icon: <path d="M5 8h14l-1 12H6L5 8Zm4 0V6a3 3 0 0 1 6 0v2" /> },
  { pos: "start-[15%] bottom-[12%]", rot: 8, dur: 6.4, delay: 1.1, icon: <path d="M12 3l2.600 5.400 5.900.8-4.300 4.100 1 5.800L12 16.300 6.800 19.100l1-5.800L3.500 9.200l5.900-.8L12 3Z" /> },
  { pos: "start-[2%] top-[58%]", rot: 12, dur: 7, delay: 2.2, icon: <><path d="M2 6.500h12V16H2zM14 9.500h4l3 3.500V16h-7" /><circle cx="6.500" cy="17.500" r="1.800" /><circle cx="17.500" cy="17.500" r="1.800" /></> },
  { pos: "end-[7%] top-[20%]", rot: 9, dur: 6, delay: 0.6, icon: <path d="M3 7h18v10H3zM3 10.500h18M7 15h3" /> },
  { pos: "end-[16%] bottom-[10%]", rot: -8, dur: 5.6, delay: 1.7, icon: <path d="M20 12 12 20 4 12V4h8l8 8ZM8.500 8.500h.01" /> },
  { pos: "end-[2%] top-[60%]", rot: -12, dur: 6.8, delay: 2.8, icon: <path d="M12 21s-7-4.400-7-10a4 4 0 0 1 7-2.600A4 4 0 0 1 19 11c0 5.600-7 10-7 10Z" /> },
];

/* ---------- FAQ ---------- */
/* The questions of components/siteContent.ts (faq), each one opening its answer. Plain <details>, so it works and reads
   without any script (also for search engines), and the Resources menu and the footer reach it at /#faq. The first one is
   open, so the section shows at a glance what it is. */
export function Faq() {
  const { s } = useSite();
  const c = s.faq;
  if (!c.items.length) return null;
  return (
    <section id="faq" className="mx-auto max-w-3xl scroll-mt-24 px-5 py-20 max-sm:py-[clamp(3.5rem,3rem+3vw,4.5rem)]">
      <Reveal>
        <h2 className="text-center text-[clamp(1.625rem,0.75rem+4vw,1.875rem)] font-extrabold tracking-tight sm:text-4xl">{c.title}</h2>
        {c.sub && <p className="mt-3 text-center text-fg/60">{c.sub}</p>}
      </Reveal>
      <div className="mt-10 space-y-3">
        {c.items.map((x, i) => (
          <details key={i} open={i === 0} className="group rounded-2xl bg-card ring-1 ring-fg/10 transition hover:ring-fg/20">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-start font-bold [&::-webkit-details-marker]:hidden">
              <span>{x.q}</span>
              <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-fg/50 transition-transform duration-300 group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="m6 9 6 6 6-6" />
              </svg>
            </summary>
            <p className="px-5 pb-5 leading-relaxed text-fg/70">{x.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export function FinalCta() {
  const { s } = useSite();
  const c = s.finalCta;
  /* Random motion for every tile: its own speed, direction, distance, tilt and starting moment, so they never move together.
     It is made after the page opens, so the server and the browser agree on what they show first. */
  const [motion, setMotion] = useState<{ dx: number; dy: number; r: number; dur: number; delay: number }[]>([]);
  useEffect(() => {
    const between = (a: number, b: number) => a + Math.random() * (b - a);
    const signed = (a: number, b: number) => (Math.random() < 0.5 ? -1 : 1) * between(a, b);
    setMotion([...ctaTiles, null, null].map(() => ({ dx: signed(5, 18), dy: signed(6, 18), r: signed(4, 10), dur: between(11, 20), delay: -between(0, 20) })));
  }, []);
  return (
    <section className="px-5 pb-24">
      <Reveal>
        <div className="relative isolate mx-auto max-w-6xl overflow-hidden rounded-[2rem] bg-ink px-6 py-24 text-center text-white">
          {/* A slow glow that drifts across the banner in two directions */}
          <span aria-hidden className="dk-drift-a absolute -start-24 -top-32 -z-10 h-80 w-80 rounded-full bg-brand/30 blur-3xl" style={motion[6] ? { animationDuration: `${motion[6].dur + 4}s`, animationDelay: `${motion[6].delay}s` } : undefined} />
          <span aria-hidden className="dk-drift-b absolute -bottom-36 -end-20 -z-10 h-96 w-96 rounded-full bg-brand-2/25 blur-3xl" style={motion[7] ? { animationDuration: `${motion[7].dur + 5}s`, animationDelay: `${motion[7].delay}s` } : undefined} />
          {/* Fine dots, fading toward the edges */}
          <span aria-hidden className="absolute inset-0 -z-10 opacity-30 [background-image:radial-gradient(rgb(255_255_255/0.5)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]" />

          {ctaTiles.map((tile, i) => (
            <span
              key={i}
              aria-hidden
              className={`${motion[i] ? "dk-bob" : ""} absolute hidden h-14 w-14 place-items-center rounded-2xl bg-white/10 text-white/80 shadow-lg ring-1 ring-white/20 backdrop-blur-sm lg:grid ${tile.pos}`}
              style={motion[i] ? { ["--dx" as string]: `${motion[i].dx}px`, ["--dy" as string]: `${motion[i].dy}px`, ["--r" as string]: `${motion[i].r}deg`, animationDuration: `${motion[i].dur}s`, animationDelay: `${motion[i].delay}s` } : { transform: `rotate(${tile.rot}deg)` }}
            >
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{tile.icon}</svg>
            </span>
          ))}

          <h2 className="dk-text-sweep text-3xl font-extrabold tracking-tight sm:text-5xl">{c.title}</h2>
          {c.body && <Typed as="p" text={c.body} speed={24} className="mx-auto mt-4 max-w-xl text-white" />}
          {c.button.href && <div className="relative mt-9 inline-block">
            {/* A ring that keeps growing and fading around the button */}
            <span aria-hidden className="dk-ring absolute inset-0 rounded-xl ring-2 ring-white/50" style={{ animationDuration: "5s" }} />
            <a {...linkAttrs(c.button.href)} style={{ animationDuration: "15s" }} className="dk-shimmer group relative inline-flex items-center gap-2 rounded-xl bg-white px-7 py-4 font-semibold text-brand-dark transition [@media(hover:hover)]:hover:-translate-y-0.5 [@media(hover:hover)]:hover:bg-brand-mist">
              {c.button.label}
              <svg viewBox="0 0 24 24" className="h-4 w-4 transition-transform group-hover:-translate-x-1 ltr:rotate-180 ltr:group-hover:translate-x-1" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m15 6-6 6 6 6" /></svg>
            </a>
          </div>}
        </div>
      </Reveal>
    </section>
  );
}

/* One icon per social network; components/siteContent.ts gives each network its address */
const socialIcons: Record<SiteView["social"][number]["kind"], React.ReactNode> = {
  tiktok: <path d="M14 4v10.500a3.500 3.500 0 1 1-3.500-3.500M14 4c.4 2.500 2 4 4.500 4.200" />,
  x: <path d="M5 5l14 14M19 5 5 19" />,
  youtube: <g><rect x="3" y="6" width="18" height="12" rx="3.500" /><path d="m10.500 9.500 4 2.500-4 2.500Z" /></g>,
  instagram: <g><rect x="4" y="4" width="16" height="16" rx="4.500" /><circle cx="12" cy="12" r="3.500" /><path d="M16.800 7.200v.01" /></g>,
  facebook: <path d="M14.500 8H17V4.500h-2.500A3.500 3.500 0 0 0 11 8v2.500H8.500V14H11v6h3.500v-6H17l.5-3.500h-3V8.500a.5.5 0 0 1 .5-.5Z" />,
  linkedin: <g><rect x="3.500" y="3.500" width="17" height="17" rx="3" /><path d="M8 10.500V16M8 7.700v.01M11.500 16v-5.500M11.500 13c0-1.500 1-2.500 2.300-2.500S16 11.300 16 13v3" /></g>,
};

export function Footer() {
  const { lang, s } = useSite();
  const c = s.footer;
  /* the phone and email as staff set them in Diwan (Platform settings > Support contact); an empty one is left out */
  const support = supportLinks(usePublicSettings());
  const homeLink = useHomeLink();
  /* A link with no address is left out, and a column left with no links goes too. The industries column lists the
     industries of the section above and leads to it (on the landing page from another page: useHomeLink). */
  const cols = [
    ...c.columns.map((col) => ({ title: col.title, links: col.links.map((l) => ({ ...l, href: homeLink(withSupport(l.href, support.mailto)) })).filter((l) => l.href && l.label) })),
    { title: c.industriesTitle, links: s.industries.items.map((i) => ({ label: i.name, href: homeLink("#industries") })) },
  ].filter((col) => col.links.length);
  /* with up to three link columns, the payment logos and "Available in" keep their own two columns at the far side */
  const placed = cols.length <= 3;
  const social = s.social.filter((x) => x.href);
  const contact = s.contact;
  const pin = (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 21s7-6.100 7-11.500A7 7 0 0 0 5 9.500C5 14.900 12 21 12 21Z" />
      <circle cx="12" cy="9.500" r="2.500" />
    </svg>
  );
  const phone = (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 4h4l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A15 15 0 0 1 4 5a1 1 0 0 1 1-1Z" />
    </svg>
  );
  const mail = (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </svg>
  );

  return (
    <footer data-lang-fade className="border-t border-fg/10 bg-soft/50">
      <div className="mx-auto max-w-6xl px-5 pt-12">
        {/* Brand, where it is available, language, and social links */}
        <div className="flex flex-wrap items-start justify-between gap-8">
          <div className="flex items-start gap-6">
            <div>
              <Logo />
              {c.tagline && <p className="mt-3 max-w-xs text-sm text-muted">{c.tagline}</p>}
            </div>
          </div>

          {social.length > 0 && (
            <ul className="flex items-center gap-3">
              {social.map((x) => {
                const name = SOCIAL_NAMES[x.kind][lang];
                return (
                  <li key={x.kind}>
                    <a {...linkAttrs(x.href)} aria-label={name} title={name} className="grid h-10 w-10 place-items-center rounded-xl text-primary transition [@media(hover:hover)]:hover:-translate-y-0.5 [@media(hover:hover)]:hover:bg-fg/[0.07]">
                      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        {socialIcons[x.kind]}
                      </svg>
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* two link columns side by side already on a phone (one long column made the footer a long scroll) */}
        <div className="mt-10 grid grid-cols-2 gap-x-6 gap-y-10 border-t border-fg/10 py-12 md:grid-cols-5 md:gap-10">
          {cols.map((col, i) => (
            <div key={i}>
              {/* h3: the page's last section title above is an h2, so the footer's column titles come next in order */}
              <h3 className="text-sm font-bold text-muted">{col.title}</h3>
              <ul className="mt-5 space-y-3 text-sm">
                {col.links.map((l, j) => (
                  <li key={j}><a {...linkAttrs(l.href)} className="transition-colors hover:text-primary">{l.label}</a></li>
                ))}
              </ul>
            </div>
          ))}

          {/* The two columns that were empty: the payment methods, small, two above two, next to the industries; and "Available in" as the last thing on the far side */}
          {c.payments.length > 0 && (
            <div className={`col-span-2 md:col-span-1 ${placed ? "md:col-start-4" : ""}`}>
              <div className="grid w-fit grid-cols-[6.5rem_6.5rem] items-center gap-y-4">
                {/* Two even columns, every logo starting at the same edge, and every row on one centre line. CliQ uses a copy of its picture with the empty space cut away, so it starts at the edge like the others. */}
                {c.payments.map((p, i) => (
                  <span key={i} className="flex h-6 items-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.src} alt={p.name} className={`block w-auto ${p.invertInDark ? "dark:brightness-0 dark:invert" : ""}`} style={{ height: p.height }} />
                  </span>
                ))}
              </div>
            </div>
          )}
          {(c.availableIn || c.country) && (
            <div className={`col-span-2 md:col-span-1 ${placed ? "md:col-start-5" : ""}`}>
              {c.availableIn && <p className="text-sm font-bold text-muted">{c.availableIn}</p>}
              {c.country && (
                <p className="mt-2 flex items-center gap-2 text-sm font-semibold">
                  <FlagJO />
                  {c.country}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="border-t border-fg/10 bg-card/60">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-3 px-5 py-5 text-sm text-muted">
          <p>{c.legal}</p>
          <ul className="flex flex-wrap items-center gap-x-6 gap-y-2">
            {support.tel && <li><a href={support.tel} className="flex items-center gap-2 transition-colors hover:text-primary">{phone}<span dir="ltr">{support.phone}</span></a></li>}
            {contact.place && <li className="flex items-center gap-2">{pin}{contact.place}</li>}
            {support.mailto && <li><a href={support.mailto} className="flex items-center gap-2 transition-colors hover:text-primary">{mail}<span dir="ltr">{support.email}</span></a></li>}
          </ul>
        </div>
      </div>
    </footer>
  );
}
