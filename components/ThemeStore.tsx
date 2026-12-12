"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { brandName, dateLocale } from "./content";
import { DashboardBar } from "./DashboardBar";
import { usePrefs } from "./Prefs";
import { PreviewEye, PreviewWindow } from "./ThemePopup";
import { ThemePreview } from "./ThemePreview";
import { themeWords } from "./themesContent";
import { refreshCatalog, useCatalog } from "./catalog";
import { payNote, themePays, usePublicSettings, type ThemePay } from "./platformPublic";
import { buyTheme, catalogKnown, findTheme, isFeatured, isFreeTheme, loadThemeState, storeThemes, type ThemeInfo, type ThemeState } from "./themes";
import { usePageTitle } from "./pageTitle";

const card = "rounded-2xl bg-card p-5 shadow-sm ring-1 ring-fg/10 sm:p-7";

/** A theme's price as Diwan shows it (components/diwan/ui.tsx useFmt().jod): JOD has 3 decimals (fils), so up to 3 decimals and
    no trailing zeros (12.345, 12.5, 12), in the dates' locale (Western digits in Arabic too). A free theme says so. */
export const priceText = (n: number, lang: "en" | "ar", free: string) =>
  n === 0 ? free : `${Number(n).toLocaleString(dateLocale(lang), { minimumFractionDigits: 0, maximumFractionDigits: 3 })} ${lang === "ar" ? "د.أ" : "JOD"}`;

/* The theme checkout's ways to pay; only the ones Dukkan's staff have on in Diwan (platform settings) are offered */
const methods: { key: ThemePay; logo: string; h: string }[] = [
  { key: "card", logo: "/logos/visa.png", h: "h-5" },
  { key: "cliq", logo: "/logos/cliq-tight.png", h: "h-7" },
];

/* A small eye beside a theme's name: it opens the theme in a new tab, as a whole store, to look at */
export function ThemeStore() {
  const { lang } = usePrefs();
  const w = themeWords[lang];
  const [state, setState] = useState<ThemeState>({ owned: [], custom: [], active: "" });
  const [buying, setBuying] = useState<ThemeInfo | null>(null);
  const [previewing, setPreviewing] = useState<ThemeInfo | null>(null);
  /* the theme being bought as the store's list has it now (its price and name follow Diwan while the checkout is open);
     once the server answered "price-changed", its price is the server's, even if the list could not be asked again */
  const [serverPriced, setServerPriced] = useState(false);
  const listed = buying ? findTheme(buying.id) ?? buying : null;
  const buyingNow = listed && buying ? (serverPriced ? { ...listed, price: buying.price } : listed) : null;
  /* the list Dukkan's staff run from Diwan (what is in the store, its order and prices), and the free designs */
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
    const id = new URLSearchParams(window.location.search).get("theme");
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

      <main data-lang-fade className="mx-auto max-w-[1100px] space-y-6 px-5 py-8 md:px-10">
        <div>
          <h1 className="text-xl font-extrabold">{w.store.title}</h1>
          <p className="mt-1 text-sm text-muted">{w.store.sub}</p>
        </div>

        {/* only the themes in the store now (Diwan: live), in the store's order; one taken out (hidden) is not listed */}
        {!ready && [0, 1].map((i) => <div key={i} aria-hidden className={`${card} skeleton h-[420px] lg:h-[600px]`} />)}
        {ready && storeThemes().map((t) => {
          /* a free design (Mada) is every merchant's already: no checkout, it waits in My themes */
          const free = isFreeTheme(t.id);
          const owned = free || state.owned.some((o) => o.id === t.id);
          return (
            <section key={t.id} id={`theme-${t.id}`} className={`${card} grid scroll-mt-24 items-start gap-7 transition-shadow duration-700 lg:grid-cols-[1.1fr_1fr] ${focus === t.id ? "!ring-2 !ring-primary shadow-xl" : ""}`}>
              {/* Pressing the picture opens the preview, like the Preview button */}
              <div
                role="button"
                tabIndex={0}
                aria-label={`${w.store.preview}: ${t.name[lang]}`}
                onClick={() => setPreviewing(t)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setPreviewing(t);
                  }
                }}
                className="group/prev relative block cursor-pointer rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              >
                <ThemePreview theme={t} height={560} />
                <span className="pointer-events-none absolute inset-x-0 bottom-8 flex justify-center opacity-0 transition-opacity duration-300 group-hover/prev:opacity-100 group-focus-visible/prev:opacity-100">
                  <span className="rounded-full bg-ink px-5 py-2 text-sm font-semibold text-onink shadow-lg">{w.store.preview}</span>
                </span>
              </div>

              <div className="flex flex-col">
                <div className="flex flex-wrap gap-2">
                  {isFeatured(t.id) && <span className="rounded-full bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-800 dark:text-amber-300">{w.store.featured}</span>}
                  {t.tags.map((x) => (
                    <span key={x.en} className="rounded-full bg-soft px-3 py-1 text-xs font-bold text-deep dark:text-primary">{x[lang]}</span>
                  ))}
                </div>
                <div className="mt-4 flex items-center gap-3">
                  <h2 className="text-2xl font-extrabold">{t.name[lang]}</h2>
                  <PreviewEye onOpen={() => setPreviewing(t)} />
                </div>
                <p className="mt-1 font-semibold text-primary">{t.tagline[lang]}</p>
                <p className="mt-3 text-sm leading-relaxed text-muted">{t.about[lang]}</p>

                {t.features.length > 0 && <p className="mt-5 text-sm font-bold">{w.store.inside}</p>}
                <ul className="mt-2 space-y-1.5 text-sm text-muted">
                  {t.features.map((f) => (
                    <li key={f.en} className="flex items-start gap-2">
                      <svg viewBox="0 0 24 24" className="mt-0.5 h-4 w-4 shrink-0 text-primary" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12 4 4 10-10" /></svg>
                      {f[lang]}
                    </li>
                  ))}
                </ul>
                <p className="mt-4 text-xs text-muted">{w.store.photosNote}</p>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  {owned ? (
                    <>
                      <span className="rounded-full bg-emerald-500/15 px-4 py-2 text-sm font-bold text-emerald-700 dark:text-emerald-400">{free ? w.store.freeOwned : w.store.owned}</span>
                      <Link href="/themes/mine" className="h-11 rounded-xl bg-ink px-6 text-sm font-semibold leading-[2.75rem] text-onink transition hover:bg-deep">{w.store.goMine}</Link>
                    </>
                  ) : (
                    <button type="button" onClick={() => { setServerPriced(false); setBuying(t); }} className="h-11 rounded-xl bg-ink px-6 text-sm font-semibold text-onink transition hover:bg-deep">
                      {w.store.buy} · <span dir="ltr">{priceText(t.price, lang, w.store.free)}</span>
                    </button>
                  )}
                  <button type="button" onClick={() => setPreviewing(t)} className="h-11 rounded-xl border border-fg/20 px-6 text-sm font-semibold transition hover:bg-soft">{w.store.preview}</button>
                </div>
              </div>
            </section>
          );
        })}

        <p className="text-center text-sm text-muted">{w.store.more}</p>
      </main>

      {previewing && <PreviewWindow theme={previewing} onClose={() => setPreviewing(null)} />}

      {buyingNow && (
        <Checkout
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
    </div>
  );
}

function Modal({ children, onClose, label, wide = false }: { children: React.ReactNode; onClose: () => void; label: string; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/60 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={label} className={`dash w-full rounded-3xl bg-card p-6 text-fg shadow-2xl ring-1 ring-fg/10 ${wide ? "max-w-5xl" : "max-w-md"}`}>
        {children}
      </div>
    </div>
  );
}

type Refusal = "method-off" | "failed" | "price-changed" | "gone";

/* The checkout. Prototype: it asks for nothing and takes nothing; it only adds the theme to My themes. */
function Checkout({ theme, onClose, onDone }: { theme: ThemeInfo; onClose: () => void; onDone: (method: ThemePay | undefined) => Promise<Refusal | null> }) {
  const { lang } = usePrefs();
  const w = themeWords[lang];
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

  return (
    <Modal onClose={step === "paying" ? () => {} : onClose} label={w.checkout.title}>
      {step === "done" ? (
        <div className="text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-500/15 text-emerald-600">
            <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12 4 4 10-10" /></svg>
          </span>
          <h2 className="mt-4 text-lg font-bold">{w.checkout.doneTitle}</h2>
          <p className="mt-2 text-sm text-muted">{lang === "en" ? <><b className="text-fg">{theme.name.en}</b> </> : <><b className="text-fg">{theme.name.ar}</b>: </>}{w.checkout.doneBody}</p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row-reverse">
            <Link href="/themes/mine" className="h-11 flex-1 rounded-xl bg-ink px-4 text-center text-sm font-semibold leading-[2.75rem] text-onink transition hover:bg-deep">{w.store.goMine}</Link>
            <button type="button" onClick={onClose} className="h-11 flex-1 rounded-xl border border-fg/20 px-4 text-sm font-semibold transition hover:bg-soft">{w.checkout.close}</button>
          </div>
        </div>
      ) : (
        <>
          <h2 className="text-lg font-bold">{w.checkout.title}</h2>
          <div className="mt-4 flex items-center justify-between rounded-xl bg-soft px-4 py-3">
            <span className="font-semibold">{theme.name[lang]}</span>
            <span dir="ltr" className="font-extrabold">{priceText(theme.price, lang, w.store.free)}</span>
          </div>

          {free ? (
            <p className="mt-5 text-sm text-muted">{w.checkout.freeNote}</p>
          ) : (
          <>
          <p className="mt-5 text-sm font-semibold">{w.checkout.method}</p>
          <div className="mt-2 space-y-2" role="radiogroup" aria-label={w.checkout.method}>
            {!offered.length && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{w.checkout.noMethod}</p>}
            {offered.map((m) => (
              <button key={m.key} type="button" role="radio" aria-checked={method === m.key} disabled={step === "paying"} onClick={() => setMethod(m.key)} className={`flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-start transition ${method === m.key ? "border-primary bg-primary/10" : "border-fg/15 hover:bg-soft"}`}>
                <span className="text-sm font-semibold">{w.checkout.methods[m.key]}</span>
                <span className="grid h-9 w-20 place-items-center rounded-lg bg-white dark:bg-white/[0.07]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={m.logo} alt="" className={`${m.h} w-auto max-w-[70%] object-contain dark:brightness-0 dark:invert`} />
                </span>
              </button>
            ))}
          </div>
          {method && payNote(platform, method, lang) && <p dir="auto" className="mt-2 text-xs text-muted">{payNote(platform, method, lang)}</p>}
          </>
          )}
          {refused && <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">{refused === "method-off" ? w.checkout.methodOff : refused === "price-changed" ? w.checkout.priceChanged : refused === "gone" ? w.checkout.gone : w.checkout.failed}</p>}

          <div className="mt-5 flex items-center justify-between border-t border-fg/10 pt-4">
            <span className="text-sm text-muted">{w.checkout.total}</span>
            <span dir="ltr" className="text-lg font-extrabold">{priceText(theme.price, lang, w.store.free)}</span>
          </div>
          {!free && <p className="mt-3 text-xs text-muted">{w.checkout.note}</p>}

          <div className="mt-5 flex flex-col gap-2 sm:flex-row-reverse">
            <button type="button" onClick={pay} disabled={step === "paying" || (!method && !free)} className="h-11 flex-1 rounded-xl bg-ink px-4 text-sm font-semibold text-onink transition hover:bg-deep disabled:cursor-wait disabled:opacity-60">
              {step === "paying" ? w.checkout.paying : free ? w.checkout.getFree : <>{w.checkout.pay} · <span dir="ltr">{priceText(theme.price, lang, w.store.free)}</span></>}
            </button>
            <button type="button" onClick={onClose} disabled={step === "paying"} className="h-11 flex-1 rounded-xl border border-fg/20 px-4 text-sm font-semibold transition hover:bg-soft disabled:opacity-40">{w.mine.cancel}</button>
          </div>
        </>
      )}
    </Modal>
  );
}
