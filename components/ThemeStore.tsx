"use client";

import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { brandName, dateLocale } from "./content";
import { DashboardBar } from "./DashboardBar";
import { usePrefs } from "./Prefs";
import { PreviewWindow } from "./ThemePopup";
import { ThemePreview } from "./ThemePreview";
import { themeWords } from "./themesContent";
import { Glyph, KL, TwoTone, type KLName } from "./themeIcons";
import { btnGhost, btnInk, EASE, line, pillFeatured, pillSoft, roundBtn, shadowLg, SPRING, ThemesHead } from "./themeLook";
import { refreshCatalog, useCatalog } from "./catalog";
import { payNote, themePays, usePublicSettings, type ThemePay } from "./platformPublic";
import { buyTheme, catalogKnown, findTheme, isFeatured, themeFromAddress, isFreeTheme, loadThemeState, storeThemes, type ThemeInfo, type ThemeState } from "./themes";
import { usePageTitle } from "./pageTitle";

/** A theme's price: JOD has 3 decimals (fils), so up to 3 decimals and no trailing zeros (12.345, 12.5, 12), in the dates'
    locale (Western digits in Arabic too). As the mock-up writes it (themes-account.js TA.price): «39 د.أ» in Arabic,
    "JOD 39" in English. A free theme says so. */
export const priceText = (n: number, lang: "en" | "ar", free: string) => {
  if (n === 0) return free;
  const num = Number(n).toLocaleString(dateLocale(lang), { minimumFractionDigits: 0, maximumFractionDigits: 3 });
  return lang === "ar" ? `${num} د.أ` : `JOD ${num}`;
};

/* The theme checkout's ways to pay, each with its two-tone icon (a card, CliQ's paper plane); only the ones Bastah's staff
   have on in Diwan (platform settings) are offered */
const methods: { key: ThemePay; icon: KLName }[] = [
  { key: "card", icon: "card" },
  { key: "cliq", icon: "cliq" },
];

/* A small eye beside a theme's name: it opens the theme in a new tab, as a whole store, to look at */
export function ThemeStore() {
  const { lang } = usePrefs();
  const w = themeWords[lang];
  const reduced = useReducedMotion() ?? false;
  const [state, setState] = useState<ThemeState>({ owned: [], custom: [], active: "" });
  const [buying, setBuying] = useState<ThemeInfo | null>(null);
  const [previewing, setPreviewing] = useState<ThemeInfo | null>(null);
  /* the theme being bought as the store's list has it now (its price and name follow Diwan while the checkout is open);
     once the server answered "price-changed", its price is the server's, even if the list could not be asked again */
  const [serverPriced, setServerPriced] = useState(false);
  const listed = buying ? findTheme(buying.id) ?? buying : null;
  const buyingNow = listed && buying ? (serverPriced ? { ...listed, price: buying.price } : listed) : null;
  /* the list Bastah's staff run from Diwan (what is in the store, its order and prices), and the free designs */
  useCatalog();
  usePublicSettings();

  usePageTitle(`${brandName(lang)} | ${w.store.title}`);
  useEffect(() => setState(loadThemeState()), []);
  /* The themes are drawn once this browser has the theme store's list (its saved copy, or the server's answer), so the page
     never shows a theme staff took out, or an old price, for a moment, and its first draw is the server's (the server can't
     know the list in this browser). With no answer at all (no server), the code's own list is shown. */
  const [mounted, setMounted] = useState(false);
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    setMounted(true);
    void refreshCatalog().then(() => setSettled(true));
  }, []);
  const ready = settled || (mounted && catalogKnown());
  /* Opened from the designer on one theme (?theme=lamma): that theme is brought into view and marked for a moment */
  const [focus, setFocus] = useState("");
  useEffect(() => {
    if (!ready) return;
    const id = themeFromAddress(new URLSearchParams(window.location.search).get("theme"));
    if (!id) return;
    setFocus(id);
    const t1 = window.setTimeout(() => document.getElementById(`theme-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 250);
    const t2 = window.setTimeout(() => setFocus(""), 4000);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [ready]);

  return (
    <div className="dash min-h-screen bg-page">
      <DashboardBar active="store" subtabs={[w.store.title]} activeSub={0} />

      <main data-lang-fade className="mx-auto max-w-[1100px] px-5 py-8 md:px-10">
        <ThemesHead icon="roller" chip={w.store.title} title={w.store.head} sub={w.store.sub} lang={lang} />

        <div className="grid gap-[22px]">
          {/* only the themes in the store now (Diwan: live), in the store's order; one taken out (hidden) is not listed */}
          {!ready && [0, 1].map((i) => <div key={i} aria-hidden className={`skeleton h-[488px] rounded-[28px] border ${line}`} />)}
          {ready && storeThemes().map((t, i) => {
            /* a free design (Mada) is every merchant's already: no checkout, it waits in My themes */
            const free = isFreeTheme(t.id);
            const owned = free || state.owned.some((o) => o.id === t.id);
            return (
              <motion.article
                key={t.id}
                id={`theme-${t.id}`}
                /* the cards fade up one after another when the page opens, 0.08s apart */
                initial={reduced ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: i * 0.08, ease: EASE }}
                className={`grid scroll-mt-24 gap-[26px] rounded-[28px] border bg-card p-3.5 transition-[box-shadow,border-color] duration-[400ms] hover:shadow-[0_1px_2px_rgb(var(--dark)/.06),0_12px_40px_-12px_rgb(var(--dark)/.18)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] ${focus === t.id ? "border-primary shadow-[0_0_0_1px_rgb(var(--primary)/.35)]" : line}`}
              >
                {/* the picture: the page's top standing still, sliding down on hover; pressing it opens the preview */}
                <ThemePreview theme={t} height="auto" still onOpen={() => setPreviewing(t)} label={w.store.preview} className="min-h-[260px] sm:min-h-[320px] lg:min-h-[460px]" />

                <div className="flex flex-col px-1.5 pb-1.5 pt-3.5 sm:px-3 sm:pb-3 sm:pt-[18px]">
                  {/* the name with its labels on one row */}
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="me-1 text-[23px] font-bold leading-[1.2] sm:text-[28px]">{t.name[lang]}</h2>
                    {isFeatured(t.id) && (
                      <span className={pillFeatured}>
                        <Glyph name="star" size={13} />
                        {w.store.featured}
                      </span>
                    )}
                    {t.tags.map((x) => (
                      <span key={x.en} className={pillSoft}>{x[lang]}</span>
                    ))}
                  </div>
                  <p className="mb-1.5 mt-3 text-[15px] font-semibold leading-normal">{t.tagline[lang]}</p>
                  <p className="text-[13.5px] leading-[1.8] text-muted">{t.about[lang]}</p>

                  {t.features.length > 0 && (
                    <>
                      <h3 className="mb-2.5 mt-5 text-[13px] font-bold">{w.store.inside}</h3>
                      <ul className="grid gap-x-[18px] gap-y-[9px] sm:grid-cols-2">
                        {t.features.map((f) => (
                          <li key={f.en} className="flex items-start gap-[9px] text-[13px] leading-[1.55]">
                            <TwoTone name="check" size={20} />
                            <span>{f[lang]}</span>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                  <p className="mt-4 flex items-start gap-[7px] text-xs leading-[1.6] text-muted">
                    <TwoTone name="info" size={20} className="-mt-px" />
                    <span className="pt-0.5">{w.store.photosNote}</span>
                  </p>

                  <div className="mt-auto flex flex-wrap items-center gap-2.5 pt-[22px]">
                    {owned ? (
                      <>
                        <span className="inline-flex items-center gap-[7px] rounded-full bg-dk-good-tint px-4 py-2.5 text-[13px] font-semibold text-dk-good">
                          <TwoTone name="check" size={20} />
                          {free ? w.store.freeOwned : w.store.owned}
                        </span>
                        <Link href="/themes/mine" className={`${btnInk} px-[22px] py-3 text-sm`}>{w.store.goMine}</Link>
                      </>
                    ) : (
                      <button type="button" onClick={() => { setServerPriced(false); setBuying(t); }} className={`${btnInk} px-[22px] py-3 text-sm`}>
                        {w.store.buy} · <span dir="ltr" className="[unicode-bidi:isolate]">{priceText(t.price, lang, w.store.free)}</span>
                      </button>
                    )}
                    <button type="button" onClick={() => setPreviewing(t)} className={`${btnGhost} px-[22px] py-3 text-sm`}>
                      <TwoTone name="eye" size={20} />
                      {w.store.preview}
                    </button>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>

        {/* between two thin lines across the page */}
        <p className="mt-[30px] flex items-center gap-3.5 text-[13px] text-muted before:h-px before:flex-1 before:bg-dk-line before:content-[''] after:h-px after:flex-1 after:bg-dk-line after:content-['']">{w.store.more}</p>
      </main>

      {previewing && <PreviewWindow theme={previewing} onClose={() => setPreviewing(null)} />}

      <AnimatePresence>
        {buyingNow && (
          <Checkout
            key="checkout"
            theme={buyingNow}
            onClose={() => setBuying(null)}
            onDone={async (method) => {
              const r = await buyTheme(buyingNow, method);
              if (r.ok) setState(loadThemeState());
              if (r.ok) return null;
              /* staff changed the price since this page got the theme store's list: the list is asked again so every card
                 shows it, and the checkout stays open at the server's price (a free theme made paid now asks how to pay) */
              if (r.why === "price-changed") {
                await refreshCatalog(true);
                const now = findTheme(buyingNow.id) ?? buyingNow;
                setBuying({ ...now, price: r.price });
                setServerPriced(true);
                return "price-changed";
              }
              /* staff took it out of the store in Diwan since the page asked: the list is asked again so its card goes */
              if (r.why === "gone") await refreshCatalog(true);
              /* the browser is signed in to another account now: the tab is already leaving (themes.ts buyTheme) */
              return r.why === "other-account" ? "failed" : r.why;
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

/** The payment window: a 520px panel that slides in from the side away from the sidebar over a dimmed, softly blurred page
    (the mock-up's drawer, html:216-221). Esc, the × or a click on the dimmed page closes it, except while paying. */
function SidePanel({ children, onClose, label }: { children: React.ReactNode; onClose: () => void; label: string }) {
  const { lang } = usePrefs();
  const reduced = useReducedMotion() ?? false;
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLElement>("[data-close]")?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      before?.focus?.({ preventScroll: true });
    };
  }, [onClose]);
  /* it comes in from the page's end side: the right in English, the left in Arabic */
  const away = lang === "ar" ? "-105%" : "105%";
  return (
    <>
      <motion.div
        aria-hidden
        className="fixed inset-0 z-[70] bg-[rgb(var(--dark)/.4)] backdrop-blur-[2px]"
        onMouseDown={onClose}
        initial={reduced ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={reduced ? undefined : { opacity: 0 }}
        transition={{ duration: 0.35, ease: EASE }}
      />
      <motion.div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={`dash fixed inset-y-0 end-0 z-[71] flex w-[min(520px,94vw)] flex-col bg-card text-fg ${shadowLg}`}
        initial={reduced ? false : { x: away }}
        animate={{ x: 0 }}
        exit={reduced ? undefined : { x: away }}
        transition={{ duration: 0.5, ease: EASE }}
      >
        {children}
      </motion.div>
    </>
  );
}

type Refusal = "method-off" | "failed" | "price-changed" | "gone";

/* The checkout. Prototype: it asks for nothing and takes nothing; it only adds the theme to My themes. */
function Checkout({ theme, onClose, onDone }: { theme: ThemeInfo; onClose: () => void; onDone: (method: ThemePay | undefined) => Promise<Refusal | null> }) {
  const { lang } = usePrefs();
  const w = themeWords[lang];
  const reduced = useReducedMotion() ?? false;
  const platform = usePublicSettings();
  const open = themePays(platform);
  const offered = methods.filter((m) => open.includes(m.key));
  const [picked, setMethod] = useState<ThemePay>("card");
  /* one switched off in Diwan while the window is open is never kept: the first one still on is chosen */
  const method: ThemePay | null = open.includes(picked) ? picked : open[0] ?? null;
  /* a free theme asks for no way to pay (the server takes none for it: app/api/themes/purchase) */
  const free = !(theme.price > 0);
  const [step, setStep] = useState<"pick" | "paying" | "done">("pick");
  const [refused, setRefused] = useState<Refusal | null>(null);

  const pay = () => {
    if (!method && !free) return;
    setStep("paying");
    setRefused(null);
    setTimeout(async () => {
      /* "done" only when the purchase went through; otherwise back to choosing, with the reason */
      const why = await onDone(free ? undefined : method ?? undefined);
      setRefused(why);
      setStep(why ? "pick" : "done");
    }, 1200);
  };
  const close = step === "paying" ? () => {} : onClose;

  return (
    <SidePanel onClose={close} label={w.checkout.title}>
      <header className="flex items-center gap-2.5 border-b border-dk-line px-[22px] py-[18px]">
        <TwoTone name="palette" size={22} />
        <div className="min-w-0">
          <b className="block text-[17px] font-bold leading-snug">{w.checkout.title}</b>
          <small className="text-[12.5px] text-muted">{w.store.title}</small>
        </div>
        <button type="button" data-close onClick={close} disabled={step === "paying"} aria-label={w.checkout.close} title={w.checkout.close} className={`${roundBtn} ms-auto disabled:opacity-40`}>
          <Glyph name="x" size={18} />
        </button>
      </header>

      {step === "done" ? (
        <>
          <div className="flex-1 overflow-auto px-[22px] py-5">
            <div className="px-2 pb-2.5 pt-9 text-center">
              {/* the tick circle pops in and its tick draws itself */}
              <motion.span className="mx-auto mb-[18px] grid h-12 w-12 place-items-center" initial={reduced ? false : { scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.6, ease: SPRING }}>
                <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="var(--icon-line)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d={KL.check[0]} fill="var(--icon-tint)" stroke="none" />
                  <path d={KL.check[0]} />
                  <motion.path d={KL.check[1]} initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.5, delay: 0.35, ease: EASE }} />
                </svg>
              </motion.span>
              <h2 className="text-[22px] font-bold">{w.checkout.doneTitle}</h2>
              <p className="mx-auto mt-2 max-w-[340px] text-[13.5px] leading-[1.7] text-muted">
                <b className="text-fg">{theme.name[lang]}</b> {w.checkout.doneBody}
              </p>
            </div>
          </div>
          <footer className="flex gap-2 border-t border-dk-line px-[22px] py-3.5">
            <Link href="/themes/mine" className={`${btnInk} h-12 flex-1 text-sm`}>{w.store.goMine}</Link>
            <button type="button" onClick={onClose} className={`${btnGhost} h-12 flex-1 text-sm`}>{w.checkout.close}</button>
          </footer>
        </>
      ) : (
        <>
          <div className="flex-1 overflow-auto px-[22px] py-5">
            {/* the theme being bought: its picture, its name and its line */}
            <div className="flex items-center gap-3.5 rounded-[18px] border border-dk-line p-2.5">
              <ThemePreview theme={theme} height={92} still className="!w-[92px] shrink-0 !rounded-[14px]" />
              <div className="min-w-0">
                <b className="block text-base font-bold">{theme.name[lang]}</b>
                <small className="text-[12.5px] leading-normal text-muted">{theme.tagline[lang]}</small>
              </div>
            </div>

            {free ? (
              <p className="mt-[22px] text-sm text-muted">{w.checkout.freeNote}</p>
            ) : (
              <>
                <span id="theme-pay-label" className="mb-2.5 mt-[22px] block text-[13px] font-semibold">{w.checkout.method}</span>
                {!offered.length && <p role="alert" className="text-sm text-[#c0362c]">{w.checkout.noMethod}</p>}
                <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-labelledby="theme-pay-label">
                  {offered.map((m) => (
                    <button key={m.key} type="button" role="radio" aria-checked={method === m.key} disabled={step === "paying"} onClick={() => setMethod(m.key)} className={`flex items-center gap-2.5 rounded-[18px] border bg-card p-3.5 text-start text-sm font-semibold transition duration-300 hover:bg-soft ${method === m.key ? "border-dk-ink shadow-[0_0_0_1px_rgb(var(--dark))]" : "border-dk-line"}`}>
                      <TwoTone name={m.icon} size={22} />
                      {w.checkout.methods[m.key]}
                      <span aria-hidden className={`ms-auto h-[18px] w-[18px] shrink-0 rounded-full transition-[border] duration-300 ${method === m.key ? "border-[6px] border-dk-ink" : "border-2 border-control"}`} />
                    </button>
                  ))}
                </div>
                {/* a note staff wrote in Diwan beside this way to pay, when there is one */}
                {method && payNote(platform, method, lang) && <p dir="auto" className="mt-2 text-xs text-muted">{payNote(platform, method, lang)}</p>}
              </>
            )}
            {refused && <p role="alert" className="mt-3 text-sm text-[#c0362c]">{refused === "method-off" ? w.checkout.methodOff : refused === "price-changed" ? w.checkout.priceChanged : refused === "gone" ? w.checkout.gone : w.checkout.failed}</p>}

            <div className="mt-[22px] flex items-center justify-between border-t border-dashed border-dk-line pt-4">
              <span className="text-[13px] text-muted">{w.checkout.total}</span>
              <b dir="ltr" className="text-lg font-bold">{priceText(theme.price, lang, w.store.free)}</b>
            </div>
            {!free && <p className="mt-3 text-xs text-muted">{w.checkout.note}</p>}
          </div>
          <footer className="flex gap-2 border-t border-dk-line px-[22px] py-3.5">
            <button type="button" onClick={pay} disabled={step === "paying" || (!method && !free)} className={`${btnInk} h-12 flex-1 text-sm disabled:!pointer-events-auto disabled:cursor-wait`}>
              {step === "paying" ? (
                <>
                  <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-current border-e-transparent" />
                  {w.checkout.paying}
                </>
              ) : free ? (
                w.checkout.getFree
              ) : (
                <>{w.checkout.pay} · <span dir="ltr" className="[unicode-bidi:isolate]">{priceText(theme.price, lang, w.store.free)}</span></>
              )}
            </button>
          </footer>
        </>
      )}
    </SidePanel>
  );
}
