"use client";

import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { MaintenancePage } from "@/components/MaintenancePage";
import { Notice } from "@/components/StoreNotice";
import { usePrefs } from "@/components/Prefs";
import { usePublicSettings } from "@/components/platformPublic";
import type { PublicStore as Store, PublicStoreOpen } from "@/components/publicStore";
import { safeStoredImage } from "@/components/safe";
import { visitorDesign } from "@/components/storefront/storage";
import { StorefrontTheme, type FirstView } from "@/components/storefront/StorefrontTheme";
import { clockDiffers, heardClock } from "@/components/storefront/storeClock";
import { VisitorRefreshContext, VisitorStoreContext } from "@/components/storefront/visitorStore";

/* the return page a paused store still opens: only for who asks for it (drawn by the server as before) */
const PausedReturns = lazy(() => import("@/components/storefront/PausedReturns").then((m) => ({ default: m.PausedReturns })));

/* A merchant's store at its address, for its visitors (app/[slug]/page.tsx). Everything shown comes from what the server
   sent; the visitor's own browser storage is never read or written for it (see storefront/visitorStore.ts), so a visitor
   who has a Bastah store of their own sees this store only. Only the visitor's basket is kept there, per store
   (storefront/visitorBasket.ts). A product, page or category open has its own address (?p=<id>, ?page=<id>,
   ?category=<name>, see StorefrontTheme).
   The language is the visitor's own choice. */

/* An open store: its design is put together from what the server sent, the same way on the server and in the browser,
   so the store with its products is in the page's first HTML (no placeholders while the page's code arrives).
   `view`: the product, page or category of the address, as the server read it, so a shared ?p= link is drawn on that
   product from the start. `phone`: the server guessed a phone from the browser's name, so the first drawing is the
   phone layout (it follows the real width once the page's code runs). `lang`: the language the server drew it in. */
function OpenStore({ store, view, phone, lang, skeleton = false, clock }: { store: PublicStoreOpen; clock?: number; view?: FirstView; phone?: boolean; lang?: "en" | "ar"; skeleton?: boolean }) {
  /* Bastah's own settings (the delivery line of the perks): the starting values on the server and the browser's first
     drawing, then the newest ones */
  const platform = usePublicSettings();
  const { lang: pageLang } = usePrefs();
  const config = useMemo(() => visitorDesign(store.design, store.template, store.pages, store.setup.shipping?.mode, platform), [store, platform]);
  /* the store as read last: the page's own copy, or a fresh one asked for after an order (the cart asks, so a product
     that just sold out shows as sold out). Only an open store's answer replaces it: a store that closed meanwhile keeps
     its page until the next visit, and its checkout says it is closed. The design stays the one the page opened with. */
  const [live, setLive] = useState(store);
  useEffect(() => setLive(store), [store]);
  const slug = store.setup.slug;
  const refresh = useCallback(async () => {
    try {
      /* (a new address each time, so no cache in between answers with the copy from before the order) */
      const r = await fetch(`/api/public/store/${encodeURIComponent(slug)}?fresh=${Date.now()}`, { cache: "no-store", headers: { accept: "application/json" } });
      const j = (await r.json().catch(() => null)) as { result?: string; store?: Store; clock?: unknown } | null;
      heardClock(j?.clock);
      if (j?.result === "ok" && j.store?.status === "open") setLive(j.store);
    } catch {
      /* offline: the page keeps what it has; the server checks the stock at every order anyway */
    }
  }, [slug]);
  /* the server's Jordan time as it drew the page: when this phone's is another, one of them is wrong (the phone's, or a
     page brought back from long ago), so a fresh answer is asked for and its time is the one gone by (storeClock.ts) */
  useEffect(() => {
    if (!skeleton && clockDiffers(clock)) void refresh();
  }, [clock, skeleton, refresh]);

  /* the store's own tab icon while it is open (only picture data or the site's own file, never another site's) */
  const favicon = config.identity.favicon;
  useEffect(() => {
    const icon = safeStoredImage(favicon);
    if (!icon) return;
    const old = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]'));
    old.forEach((l) => l.remove());
    const link = document.createElement("link");
    link.rel = "icon";
    link.href = icon;
    document.head.appendChild(link);
    return () => {
      link.remove();
      old.forEach((l) => document.head.appendChild(l));
    };
  }, [favicon]);

  return (
    <VisitorStoreContext.Provider value={live}>
      <VisitorRefreshContext.Provider value={refresh}>
        {/* Like a real website, the store fills the browser; its content keeps a comfortable width in the middle
            (StorefrontTheme STORE_COLUMN) */}
        <div className="min-h-screen bg-white">
          {/* new orders are paused for now (server/freeStart.ts): one line above every theme; its cart says it too */}
          {live.ordersPaused && (
            <p role="status" className="bg-fg px-4 py-2.5 text-center text-sm font-semibold text-white">
              {(store.onlyLang ?? pageLang) === "ar" ? "الطلبات متوقفة مؤقتًا" : "Orders are paused for now"}
            </p>
          )}
          <StorefrontTheme config={config} firstView={view} firstWidth={phone ? 390 : undefined} firstLang={lang} onlyLang={store.onlyLang} skeleton={skeleton} />
        </div>
      </VisitorRefreshContext.Provider>
    </VisitorStoreContext.Provider>
  );
}

/* `skeleton`: the store's loading screen (app/[slug]/page.tsx), drawn from what its rows already show while the server asks
   the rest; the store itself takes its place. `returns`: a paused store asked for its return page, which it still opens
   (server/publicStore.ts returnsWhilePaused) */
export function PublicStore({ store, view, phone, lang: firstLang, skeleton = false, returns = null, clock }: { store: Store; /* the server's Jordan time as it drew the page (publicStore.ts storeClock) */ clock?: number; returns?: PublicStoreOpen | null; view?: FirstView; phone?: boolean; /* the language the server drew the store in */ lang?: "en" | "ar"; skeleton?: boolean }) {
  const { lang, setLang } = usePrefs();
  /* a store in one language, Arabic or English (its «لغة المتجر» / "Store language": components/storeEnglish.ts), puts the
     page itself in it too (its language and direction), quietly: the visitor's own choice of language is kept for the
     rest of the site */
  const onlyLang = store.status === "open" ? store.onlyLang : returns?.onlyLang;
  useEffect(() => {
    if (onlyLang && lang !== onlyLang) setLang(onlyLang, { quiet: true });
  }, [onlyLang, lang, setLang]);
  if (store.status === "unavailable") return <Notice kind="unavailable" lang={lang} />;
  if (store.status === "soon") return <Notice kind="soon" name={store.name} lang={lang} />;
  if (store.status === "paused") {
    if (returns)
      return (
        <Suspense>
          <PausedReturns store={returns} />
        </Suspense>
      );
    return <MaintenancePage lang={lang} name={store.name} message={store.message[lang]} />;
  }
  return <OpenStore store={store} view={view} phone={phone} lang={firstLang} skeleton={skeleton} clock={clock} />;
}
