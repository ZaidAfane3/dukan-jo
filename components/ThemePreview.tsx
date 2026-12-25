"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePrefs } from "./Prefs";
import { useKind } from "./store/memory";
import { StorefrontTheme } from "./storefront/StorefrontTheme";
import { DEFAULT_THEME_ID, designWith, previewProducts, themeAddress, type ThemeInfo } from "./themes";
import { storeAddress } from "./siteAddress";
import { pictureProps } from "./picture";
import { Glyph } from "./themeIcons";

/* A live preview is laid out as on a wide screen and shrunk to fit, so it shows a lot of the page, not a zoomed-in corner */
const WIDTH = 1920;
const SPEED = 28; /* px a second, while it scrolls by itself */
/* The day the theme pictures (public/themes) were last taken again. Browsers keep a picture for days (next.config.mjs), so a
   picture that changed under the same name needs a new address to be seen: change this each time they are retaken. */
const SHOTS_TAKEN = "2026-12-25";

/** The props of a theme's picture, each address with the day it was taken */
export function shotProps(shot: string, sizes: string) {
  const p = pictureProps(shot, sizes);
  const dated = (list: string) => list.replace(/\.webp(?= |$)/g, `.webp?v=${SHOTS_TAKEN}`);
  return { ...p, src: dated(p.src), ...(p.srcSet ? { srcSet: dated(p.srcSet) } : {}) };
}

/** A theme's picture: a browser window with the whole home page inside.
    In the theme store the page scrolls by itself, slowly, down to the end and back up again, without end (it pauses while the
    mouse is over it), and the visitor can take it with the mouse and move it up or down himself; from then on it stays where he
    leaves it.
    With `scroll` the picture is a plain scrolling area (the preview window). */
/* With `sample` the theme is always shown on its own made-up store, never on the store of whoever is looking (Diwan). */
/* With `still` it is the merchant pages' picture (My themes, the theme store, the payment window: the redesign
   mock-up): no browser frame, 18px corners, the top of the page standing still; on hover the page slides
   down slowly (7 seconds) and, with `onOpen`, a dark «معاينة» label with an eye fades in at the corner. Pressing it opens
   the preview window. */
export function ThemePreview({
  theme,
  height,
  scroll = false,
  sample = false,
  still = false,
  onOpen,
  label,
  noHint = false,
  className = "",
}: {
  theme: ThemeInfo;
  height: number | string;
  scroll?: boolean;
  sample?: boolean;
  still?: boolean;
  onOpen?: () => void;
  /* the words of the hover label and of the picture's button for screen readers */
  label?: string;
  /** no corner «معاينة» label on hover: the page shows its own (the theme store's big centred one) */
  noHint?: boolean;
  className?: string;
}) {
  const { lang } = usePrefs();
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(380);
  /* The address of the merchant's own store: his store link (every store lives at Bastah's address) */
  const setup = useKind("setup", !sample);
  const address = sample ? storeAddress(themeAddress(theme.id)) : setup.state === "ready" ? storeAddress(setup.value.slug || "your-store") : "";

  /* React 18 does not know the inert attribute yet, so it is set by hand */
  const inertRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    inertRef.current?.setAttribute("inert", "");
  });

  const state = useRef({ hover: false, stopped: false, pos: 0, dir: 1, dragging: false, moved: false, startY: 0, startTop: 0 });
  const [grabbing, setGrabbing] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /* A live store is a whole page to draw, so a card draws it only once it comes near the screen (a list of themes no
     longer draws every store at once), and its slow scroll stops while it is off the screen. The preview window
     (`scroll`) is opened on purpose: drawn at once. */
  const [near, setNear] = useState(scroll);
  const onScreen = useRef(false);
  const wake = useRef<() => void>(() => {});
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      onScreen.current = true;
      setNear(true);
      return;
    }
    const io = new IntersectionObserver(
      ([e]) => {
        onScreen.current = e.isIntersecting;
        if (e.isIntersecting) {
          setNear(true);
          wake.current();
        }
      },
      { rootMargin: "300px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  /* The slow scroll: it moves the window's own scroll position, so dragging it by hand and the automatic movement never fight */
  useEffect(() => {
    const el = box.current;
    if (!el || scroll || still || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const s = state.current;
    let raf = 0;
    let last = 0;
    let begin = 0;
    const tick = (t: number) => {
      if (s.stopped) return;
      /* off the screen: no more frames until it comes back (wake), and no jump for the time it was away */
      if (!onScreen.current) {
        raf = 0;
        last = 0;
        return;
      }
      if (!begin) begin = t;
      const dt = last ? (t - last) / 1000 : 0;
      last = t;
      /* It waits a moment before starting, and pauses while the mouse is over it */
      if (t - begin > 1200 && !s.hover && !s.dragging) {
        const max = el.scrollHeight - el.clientHeight;
        s.pos = Math.max(0, Math.min(max, s.pos + SPEED * dt * s.dir));
        el.scrollTop = s.pos;
        /* at the end it turns and goes back up, at the top it goes down again */
        if (max > 0 && s.pos >= max) s.dir = -1;
        else if (s.pos <= 0) s.dir = 1;
      }
      raf = requestAnimationFrame(tick);
    };
    wake.current = () => {
      if (!raf && !s.stopped) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      wake.current = () => {};
    };
  }, [scroll, still, theme]);

  const down = (e: React.PointerEvent) => {
    if (scroll || still || e.pointerType !== "mouse" || e.button !== 0 || !box.current) return;
    const s = state.current;
    s.dragging = true;
    s.moved = false;
    s.startY = e.clientY;
    s.startTop = box.current.scrollTop;
  };
  const move = (e: React.PointerEvent) => {
    const s = state.current;
    if (!s.dragging || !box.current) return;
    const dy = e.clientY - s.startY;
    if (!s.moved && Math.abs(dy) < 5) return;
    if (!s.moved) {
      s.moved = true;
      s.stopped = true; /* once he has moved it, it stays where he leaves it */
      setGrabbing(true);
      box.current.setPointerCapture(e.pointerId);
    }
    box.current.scrollTop = s.startTop - dy;
  };
  const up = (e: React.PointerEvent) => {
    const s = state.current;
    if (!s.dragging) return;
    s.dragging = false;
    setGrabbing(false);
    try {
      box.current?.releasePointerCapture(e.pointerId);
    } catch {
      /* it was not captured */
    }
  };

  /* A drag is not a click: it must not open the preview */
  const onClickCapture = (e: React.MouseEvent) => {
    if (state.current.moved) {
      e.stopPropagation();
      e.preventDefault();
      state.current.moved = false;
    }
  };

  /* A theme without a picture of its own is drawn live, from the theme itself, with sample perfumes */
  const config = useMemo(() => {
    if (theme.shot) return null;
    /* A design the merchant saved is shown on his own store (his logo and his products) */
    if (theme.look && !sample) return theme.build(lang, { samples: false });
    /* Bastah's default design is shown on his own store too, so he sees what going back to it looks like */
    if (theme.id === DEFAULT_THEME_ID && !sample) return designWith(theme, lang);
    const c = theme.build(lang, { samples: true });
    c.identity.logo = { kind: "image", sample: "star", image: "/demo/perfume/logo.png" };
    return c;
  }, [theme, lang, sample]);
  /* his own store (a saved design, the default design): his products; any other theme: its sample products */
  const own = !sample && (!!theme.look || theme.id === DEFAULT_THEME_ID);
  const products = useMemo(() => (theme.shot ? [] : own ? undefined : previewProducts(lang, theme)), [theme, lang, own]);

  /* The frame around the window takes the theme's own colors (its background, with a touch of its accent), so each theme feels like itself */
  const backdrop = config
    ? (() => {
        const bg = config.theme.background || "rgb(var(--neutral))";
        const tint = config.theme.accent || config.theme.primary || config.theme.text || "rgb(var(--lavender-tint))";
        return `linear-gradient(135deg, color-mix(in srgb, ${tint} 28%, ${bg}), ${bg} 55%, color-mix(in srgb, ${tint} 40%, ${bg}))`;
      })()
    : "linear-gradient(135deg, rgb(var(--silver)), rgb(var(--neutral)) 55%, rgb(var(--divider)))";

  /* The still picture's slide on hover goes 38% of the way down the page (the mock-up moves its screenshot from the top
     to 38%), so it needs the page's height against the box's: measured, and again when either changes size */
  const page = useRef<HTMLDivElement>(null);
  const [pan, setPan] = useState(0);
  useEffect(() => {
    const el = box.current;
    const inner = page.current;
    if (!still || !el || !inner) return;
    const measure = () => setPan(Math.max(0, inner.offsetHeight - el.clientHeight) * 0.38);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    ro.observe(inner);
    measure();
    return () => ro.disconnect();
  }, [still]);

  const drawn = theme.shot ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img {...shotProps(theme.shot, still ? "(min-width: 1024px) 560px, 100vw" : "(min-width: 1024px) 720px, 100vw")} alt={still ? "" : theme.name[lang]} className="block w-full" draggable={false} loading={scroll ? undefined : "lazy"} decoding="async" />
  ) : (
    /* only a picture: its links and buttons can't be reached with the mouse or the keys (inert) */
    <div ref={inertRef} aria-hidden className="pointer-events-none" style={{ width: WIDTH, zoom: w / WIDTH }}>
      {config && near && <StorefrontTheme config={config} device="desktop" interactive={false} products={products} store={own ? undefined : theme.demo ? { name: theme.demo.name[lang], color: theme.demo.color } : { name: lang === "ar" ? "متجر عطور" : "Perfume Store", color: "#1c1a17" }} />}
    </div>
  );

  if (still) {
    const open = onOpen
      ? {
          role: "button" as const,
          tabIndex: 0,
          "aria-label": `${label ?? ""}: ${theme.name[lang]}`,
          onClick: onOpen,
          onKeyDown: (e: React.KeyboardEvent) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onOpen();
            }
          },
        }
      : { "aria-hidden": true };
    return (
      <div
        ref={box}
        {...open}
        className={`group/pic relative isolate overflow-hidden rounded-[18px] bg-dk-soft outline-none [contain:inline-size] focus-visible:shadow-[0_0_0_3px_rgb(var(--primary)/.45)] ${onOpen ? "cursor-zoom-in" : ""} ${className}`}
        style={{ height }}
      >
        <div
          ref={page}
          className="absolute inset-x-0 top-0 transition-transform duration-[7000ms] ease-[cubic-bezier(.45,0,.2,1)] group-hover/pic:[transform:translateY(var(--pan))] motion-reduce:transition-none"
          style={{ "--pan": `-${pan}px` } as React.CSSProperties}
        >
          {drawn}
        </div>
        {/* a hair-thin line inside the corners, so a white page still has an edge */}
        <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-[inset_0_0_0_1px_rgb(var(--dark)/.07)]" />
        {onOpen && label && !noHint && (
          <span aria-hidden className="pointer-events-none absolute bottom-3 start-3 z-[2] inline-flex translate-y-1.5 items-center gap-1.5 rounded-full bg-dk-ink/[.78] px-3 py-1.5 text-xs font-semibold text-white opacity-0 backdrop-blur-[6px] transition duration-300 group-hover/pic:translate-y-0 group-hover/pic:opacity-100 group-focus-visible/pic:translate-y-0 group-focus-visible/pic:opacity-100">
            <Glyph name="eye" size={16} />
            {label}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-2xl p-3 sm:p-5" style={{ background: backdrop }} onClickCapture={onClickCapture}>
      <div className="overflow-hidden rounded-xl bg-white shadow-[0_30px_60px_-25px_rgb(var(--dark)/0.55)] ring-1 ring-black/10">
        {/* The browser's bar with the store's address */}
        <div dir="ltr" className="flex items-center border-b border-black/10 bg-dk-soft px-3 py-2">
          <span className="mx-auto flex h-6 w-4/5 min-w-0 items-center justify-center gap-1.5 overflow-hidden whitespace-nowrap rounded-full bg-white px-2 text-[11px] text-dk-muted ring-1 ring-black/5">
            <svg viewBox="0 0 24 24" className="h-3 w-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
            {/* a long address ends in "…" instead of being cut on both sides (with the lock) in a narrow card */}
            <span className="min-w-0 truncate">{address}</span>
          </span>
        </div>

        <div
          ref={box}
          /* contain: its width comes from the card around it, never from the store drawn inside (that store is sized from this
             width, so without it a card could never get narrower than it first was, and a phone page scrolled sideways) */
          className={`relative select-none [contain:inline-size] ${scroll ? "overflow-y-auto overflow-x-hidden" : `overflow-hidden ${grabbing ? "cursor-grabbing" : "cursor-grab"}`}`}
          style={{ height, touchAction: scroll ? undefined : "pan-y" }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onPointerEnter={() => { state.current.hover = true; }}
          onPointerLeave={() => { state.current.hover = false; }}
        >
          {drawn}
        </div>
      </div>
    </div>
  );
}
