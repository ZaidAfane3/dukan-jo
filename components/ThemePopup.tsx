"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePrefs } from "./Prefs";
import { useKind } from "./store/memory";
import { storeAddress } from "./siteAddress";
import { Glyph, TwoTone } from "./themeIcons";
import { EASE, roundBtn, shadowLg } from "./themeLook";
import { themeWords } from "./themesContent";
import { themeAddress, type ThemeInfo } from "./themes";

/* Theme previews in a window over the page (not a new tab). The founders' gift that was here is a pop-up run from Diwan
   now (the "theme-gift" template, components/popupTemplates.tsx). */

/** Where a theme's view-only page is: a theme's sample store, or a design he saved, drawn on his own store */
export const previewUrl = (t: ThemeInfo) => (t.custom ? `/store?saved=${t.id}` : `/store?theme=${themeAddress(t.id)}`);

/* a theme's own sample store is not his store: the window says so instead of showing his address over it, and says it
   is opening until the store has loaded */
const frameWords = {
  en: { sample: "Sample store with made-up products", loading: "Opening the preview…" },
  ar: { sample: "متجر تجريبي بمنتجات وهمية", loading: "جارٍ فتح المعاينة…" },
};

/* how long the window takes to fade away before it is gone (the mock-up's 320ms) */
const LEAVE_MS = 320;

/** A theme's store in a window over the page, to scroll through only (nothing in it can be clicked). Esc, the × or a click
    outside closes it. As in the mock-up (themes-account.js TA.preview): at most 1080px wide and 88% of the screen tall, a
    window bar (three dots, «معاينة الثيم» with the theme's name under it, the store's address, a round ×) over a blurred
    page; it fades in and lifts as it opens, fades out as it closes, and the × takes the focus.
    `details`: the theme's words beside the store (the theme store's cards are short, so its line, its description, what is
    inside and the buy button are here): a column at the side on a wide screen, above the store on a narrow one. */
export function PreviewWindow({ theme, onClose, details }: { theme: ThemeInfo; onClose: () => void; details?: React.ReactNode }) {
  const { lang } = usePrefs();
  const w = themeWords[lang];
  const reduced = useReducedMotion() ?? false;
  const [leaving, setLeaving] = useState(false);
  const closeBtn = useRef<HTMLButtonElement>(null);
  /* the address chip: his store's own address, as on the store cards */
  const setup = useKind("setup");
  const address = setup.state === "ready" ? storeAddress(setup.value.slug || "your-store") : "";

  const close = useCallback(() => {
    if (reduced) return onClose();
    setLeaving(true);
    window.setTimeout(onClose, LEAVE_MS);
  }, [onClose, reduced]);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    closeBtn.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", key);
    const was = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", key);
      document.body.style.overflow = was;
      before?.focus?.({ preventScroll: true });
    };
  }, [close]);

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={`${w.previewTitle}: ${theme.name[lang]}`}
      className="fixed inset-0 z-[110] grid place-items-center bg-[rgb(var(--dark)/.55)] p-2.5 backdrop-blur-[6px] sm:p-6"
      onClick={close}
      initial={reduced ? false : { opacity: 0 }}
      animate={{ opacity: leaving ? 0 : 1 }}
      transition={{ duration: 0.3, ease: EASE }}
    >
      <motion.div
        className={`flex h-[min(88vh,920px)] w-full max-w-[1080px] flex-col overflow-hidden rounded-[18px] bg-card sm:rounded-[28px] ${shadowLg}`}
        onClick={(e) => e.stopPropagation()}
        initial={reduced ? false : { y: 18, scale: 0.98 }}
        animate={{ y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: EASE }}
      >
        <div className="flex items-center gap-3 border-b border-dk-line px-4 py-3">
          <span aria-hidden className="hidden gap-1.5 sm:flex">
            {[0, 1, 2].map((i) => <i key={i} className="h-2.5 w-2.5 rounded-full bg-dk-line" />)}
          </span>
          <div className="min-w-0">
            <b className="block text-sm font-bold">{w.previewTitle}</b>
            <small className="block truncate text-xs text-muted">{theme.name[lang]}</small>
          </div>
          {theme.custom ? (
            <span dir="ltr" className="ms-auto hidden max-w-[40%] truncate rounded-full bg-soft px-3 py-[5px] text-xs text-muted sm:inline">{address}</span>
          ) : (
            <span className="ms-auto hidden max-w-[40%] truncate rounded-full bg-soft px-3 py-[5px] text-xs text-muted sm:inline">{frameWords[lang].sample}</span>
          )}
          <button ref={closeBtn} type="button" onClick={close} aria-label={w.close} title={w.close} className={`${roundBtn} max-sm:ms-auto`}>
            <Glyph name="x" size={18} />
          </button>
        </div>
        {details ? (
          <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
            <div className="max-h-[42%] shrink-0 overflow-y-auto border-b border-dk-line p-5 lg:max-h-none lg:w-[340px] lg:border-b-0 lg:border-e">{details}</div>
            <ScaledStore src={`${previewUrl(theme)}&look=1`} title={theme.name[lang]} loading={frameWords[lang].loading} />
          </div>
        ) : (
          <ScaledStore src={`${previewUrl(theme)}&look=1`} title={theme.name[lang]} loading={frameWords[lang].loading} />
        )}
      </motion.div>
    </motion.div>
  );
}

/* the width the store is laid out at in the window: a desktop screen, as the mock-up's whole-page screenshots are taken */
const DESK = 1440;

/** The store inside the preview window: laid out as on a 1440px desktop and shrunk to the window's width, so he sees the
    whole desktop page as the mock-up's screenshot shows it, not the narrower tablet layout a 1080px window would give.
    It still scrolls inside the window. */
function ScaledStore({ src, title, loading }: { src: string; title: string; loading: string }) {
  const box = useRef<HTMLDivElement>(null);
  /* until the store has loaded in the frame, a spinner says it is opening (it can take a few seconds) */
  const [loaded, setLoaded] = useState(false);
  const [size, setSize] = useState({ w: DESK, h: 800 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, []);
  /* never larger than it is: a window wider than a desktop shows it at its own size */
  const k = Math.min(1, size.w / DESK);
  return (
    <div ref={box} className="relative flex-1 overflow-hidden bg-white">
      <iframe
        src={src}
        title={title}
        onLoad={() => setLoaded(true)}
        className="absolute left-0 top-0 origin-top-left overscroll-contain border-0 bg-white"
        style={{ width: size.w / k, height: size.h / k, transform: `scale(${k})` }}
      />
      {!loaded && (
        <div role="status" className="absolute inset-0 grid place-items-center bg-white">
          <span className="flex flex-col items-center gap-3 text-sm font-semibold text-muted">
            <span aria-hidden className="h-8 w-8 animate-spin rounded-full border-[3px] border-silver border-t-primary" />
            {loading}
          </span>
        </div>
      )}
    </div>
  );
}

/** The small round eye beside a theme's name: opens its preview window.
    `store`: the theme store's card eye (owner, 18 Dec 2026: "more creative"): a little bigger, two-tone (Dark outline over a
    Lavender-tint eye), and on hover it sits on the pale Lavender wash while the eye opens a touch wider. */
export function PreviewEye({ onOpen, name, label: own, store = false }: { onOpen: () => void; name?: string; label?: string; store?: boolean }) {
  const { lang } = usePrefs();
  const label = own ?? themeWords[lang].store.preview;
  if (store)
    return (
      <button
        type="button"
        onClick={onOpen}
        aria-label={name ? `${label}: ${name}` : label}
        title={label}
        className="group/eye grid h-9 w-9 shrink-0 place-items-center rounded-full border border-dk-line bg-card transition duration-300 hover:border-brand-2 hover:bg-dk-tint focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none"
      >
        <TwoTone name="eye" size={19} className="transition-transform duration-300 ease-[cubic-bezier(.34,1.56,.64,1)] group-hover/eye:scale-y-[1.18] group-hover/eye:scale-x-110 motion-reduce:transition-none" />
      </button>
    );
  return (
    <button type="button" onClick={onOpen} aria-label={name ? `${label}: ${name}` : label} title={label} className={roundBtn}>
      <Glyph name="eye" size={16} />
    </button>
  );
}
