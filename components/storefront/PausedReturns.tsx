"use client";

import { useEffect, useMemo, useState } from "react";
import { usePrefs } from "../Prefs";
import type { PublicStoreOpen } from "../publicStore";
import { richPlain } from "../richDoc";
import { LogoMark, priceLang, resolveLogo } from "./parts";
import { ReturnRequest } from "./ReturnRequest";
import { visitorDesign } from "./storage";
import { storeVars } from "./storeVars";
import { useStoreData } from "./useStoreData";
import { VisitorStoreContext } from "./visitorStore";

/* The one page a store its merchant paused still opens (app/[slug] ?account=returns): its return page alone, in the
   store's look and language. His days to return go on while the store is paused, so a customer can still ask, or follow
   his request. No products, basket or account here: selling stays closed, and the visitor's kept basket is not touched. */
const words = {
  ar: { closed: "المتجر مغلق مؤقتًا، ويمكنك طلب الإرجاع أو متابعته هنا.", other: "English" },
  en: { closed: "The store is closed for now. You can still ask for a return or follow one here.", other: "العربية" },
};

export function PausedReturns({ store }: { store: PublicStoreOpen }) {
  return (
    <VisitorStoreContext.Provider value={store}>
      <Page store={store} />
    </VisitorStoreContext.Provider>
  );
}

function Page({ store }: { store: PublicStoreOpen }) {
  const prefs = usePrefs();
  const lang = store.onlyLang ?? prefs.lang;
  const other = lang === "ar" ? "en" : "ar";
  const w = words[lang];
  const config = useMemo(() => visitorDesign(store.design, store.template, store.pages, undefined), [store]);
  const data = useStoreData(lang);
  const page = data.pages.find((p) => p.legal === "returns");
  const [compact, setCompact] = useState(true);
  useEffect(() => {
    const m = window.matchMedia("(max-width: 719px)");
    const on = () => setCompact(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return (
    <div dir={lang === "ar" ? "rtl" : "ltr"} lang={lang} className="store-preview min-h-screen text-[var(--sf-text)] [overflow-wrap:break-word]" style={storeVars(config.theme, data.color).vars}>
      <header className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-5">
        {config.identity.showLogo && <LogoMark logo={resolveLogo(config.identity.logo, data.logo)} name={data.name} size={40} tile className="rounded-2xl" />}
        <b dir="auto" className="min-w-0 flex-1 truncate text-lg font-extrabold text-[var(--sf-title)]" style={{ fontFamily: "var(--sf-heading)" }}>{data.name}</b>
        {!store.onlyLang && (
          <button type="button" lang={other} onClick={() => prefs.setLang(other)} className="inline-flex min-h-11 shrink-0 items-center px-2 text-sm font-bold hover:underline">
            {w.other}
          </button>
        )}
      </header>
      <main className="px-4 pb-16 pt-2">
        <p role="status" className="mx-auto mb-6 max-w-2xl px-4 py-3 text-sm font-semibold" style={{ background: "color-mix(in srgb, var(--sf-primary) 10%, white)", color: "#1c1917", borderRadius: "var(--sf-ri)" }}>{w.closed}</p>
        <ReturnRequest slug={store.setup.slug} lang={lang} prices={priceLang(config.theme.prices, lang)} compact={compact} policy={page ? { title: page.title, text: page.rich ? richPlain(page.rich) : page.content } : null} />
      </main>
    </div>
  );
}
