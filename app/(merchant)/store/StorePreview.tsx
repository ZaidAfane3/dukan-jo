"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { usePageTitle } from "@/components/pageTitle";
import { usePrefs } from "@/components/Prefs";
import { MadeUpStore } from "@/components/storefront/Cart";
import { StorefrontTheme } from "@/components/storefront/StorefrontTheme";
import { useTabIcon } from "@/components/storefront/tabIcon";
import { defaultConfig, type StorefrontConfig } from "@/components/storefront/config";
import { loadConfig, loadTemplate, refreshTemplate, storeIsLive, TEMPLATE_EVENT } from "@/components/storefront/storage";
import { defaultStoreName } from "@/components/setup";
import { useCatalog } from "@/components/catalog";
import { designNow, findTheme, loadThemeState, previewProducts, savedThemeInfo } from "@/components/themes";
import { sampleProducts, useStoreLists, type StoreData, type StoreProduct } from "@/components/storefront/useStoreData";
import { refreshProofs } from "@/components/proofStatus";
import { useKind } from "@/components/store/memory";
import { KindFailed } from "@/components/store/words";
import { MaintenancePage } from "@/components/MaintenancePage";
import { OpenStoreButton } from "@/components/StoreStatus";
import { Notice } from "@/components/StoreNotice";
import { StoreOpenedGreeting } from "@/components/StoreOpenedPopup";
import { demoActive } from "@/components/demoSandbox";
import { usePublicSettings } from "@/components/platformPublic";
import { storeOnlyLang } from "@/components/storeEnglish";
import { DESIGN_NOW_CHANGED, designFromOpener, inDesignerFrame, type DesignNow } from "@/components/storefront/designNow";
import { setDesignerPages } from "@/components/infoPagesStore";
import { staffStorePage } from "@/components/staffStore";

const banner = {
  en: { title: "Your store is under construction", body: "All you have to do is finish the launch steps today to start your journey with Bastah.", button: "Finish the launch steps", preview: "Preview" },
  ar: { title: "متجرك حاليًا قيد الإنشاء", body: "كل ما عليك هو إتمام خطوات التدشين اليوم لبدء رحلتك في التجارة مع بسطة.", button: "استكمل خطوات التدشين", preview: "معاينة" },
};
const openingWords = { en: "Opening the preview…", ar: "جارٍ فتح المعاينة…" };
/* the line over a preview opened from the designer: what it shows is not on the store yet */
const nowWords = {
  en: "A preview of your design as it is in the designer, unsaved changes included. Your customers see them once you press Save changes.",
  ar: "معاينة لتصميمك كما هو في المصمم، مع التعديلات غير المحفوظة. يراها زبائنك بعد أن تضغط «حفظ التغييرات».",
};

/* the same for the starter template or a Diwan theme (staff: designNow.ts STAFF_NOW) */
const staffNowWords = {
  en: "A preview of this design as it is in the designer, unsaved changes included.",
  ar: "معاينة لهذا التصميم كما هو في المصمم، مع التعديلات غير المحفوظة.",
};

/* The merchant's store as visitors see it: his saved design with the products he has added. Like the public store, the
   address follows the product, page or category he opens (StorefrontTheme `addressed`), so Back closes it.
   `owner` turns the empty state into a shortcut to add the first product. The browser tab
   shows his store name and his tab icon (favicon).
   `preview` is the owner's own look at the store before it is launched: the same store, with
   a banner on top that is always there and leads back to the launch steps. */
/* What the server read in the address (app/(merchant)/store/page.tsx): a ready theme to preview (?theme=<id>) or the original design
   (?original=1). Those are known without this browser's storage, so the page's first HTML is already that store's own
   loading screen. */
export type PreviewAddress = { theme?: string; original?: boolean };

export function StorePreview({ preview = false, address }: { preview?: boolean; address?: PreviewAddress }) {
  const { lang } = usePrefs();
  const b = banner[lang];
  const [config, setConfig] = useState<StorefrontConfig>(defaultConfig);
  /* /store?theme=<id> can be a theme made in Diwan: shown once the theme store's list is here */
  const catalog = useCatalog();
  const [demo, setDemo] = useState(false);
  /* /store?theme=mada: a ready theme's own made-up store, with its photos and products, to look at (nothing of his is shown or saved) */
  /* products: the theme's made-up ones; none: his own (a design he saved is shown on his own store) */
  const [showcase, setShowcase] = useState<{ products?: StoreProduct[]; pages?: StoreData["pages"]; name?: string; color?: string } | null>(null);
  /* His saved design is read in the browser, so show a placeholder until it is ready */
  const [ready, setReady] = useState(false);
  /* the store paused for maintenance (dashboard): visitors get the "back soon" page, with his message */
  const pause = useKind("pause");
  /* his own store as visitors get it, not a preview of it */
  const [own, setOwn] = useState(false);
  /* his store's own words and choices, in his preview and on his own store */
  const mine = preview || own;
  const setup = useKind("setup", mine);
  /* and his products and categories: drawn without them, his store is one with nothing in it, and it all moves as they come */
  const lists = useStoreLists();
  const stocked = !!showcase?.products || !lists.wait || lists.failed;
  /* his own courier is offered only once approved (useStoreData): asked before the store is drawn, answered or not */
  const [courierAsked, setCourierAsked] = useState(false);
  useEffect(() => void refreshProofs().finally(() => setCourierAsked(true)), []);
  const courierKnown = courierAsked || !mine || setup.value.delivery.shipping?.mode !== "own";
  /* his own design, pages and saved themes, as saved */
  const his = !staffStorePage();
  const [design, draft, pages, themes] = [useKind("design", his), useKind("draft", his), useKind("pages", his), useKind("themes", his)];
  const known = !his || [design, draft, pages, themes].every((x) => x.state !== "loading");
  const shut = own && pause.value.on;
  const paused = shut && !pause.value.ready;
  /* closed since its setup ended and never opened yet (maintenance.ts `ready`): visitors get "coming soon", not the
     maintenance page (server/publicStore.ts) */
  const soon = shut && pause.value.ready;
  /* opened by the designer's Preview button: the design as it is there now, unsaved changes too (designNow.ts), read once
     as the page opens (undefined: not read yet) */
  const fromDesigner = useRef<DesignNow | null | undefined>(undefined);
  const [now, setNow] = useState<DesignNow | null>(null);
  /* the store is live: "under construction" is no longer true, so its bar goes */
  const [live, setLive] = useState(false);
  /* the designer's phone view (a frame inside it): the store alone, as a customer's phone shows it, following each change */
  const [framed, setFramed] = useState(false);
  /* the designer's pages this page shows in place of the saved ones (infoPagesStore.ts setDesignerPages, read-only here): only
     while this page is open, so a page opened from here by a link (the Info pages dashboard) reads and saves the real ones */
  const ownPages = useRef(false);
  useEffect(() => () => setDesignerPages(null, null), []);
  useEffect(() => {
    if (!(preview || staffStorePage()) || !inDesignerFrame()) return;
    setFramed(true);
    const changed = (e: MessageEvent) => {
      if (e.source !== window.parent || e.origin !== window.location.origin || e.data !== DESIGN_NOW_CHANGED) return;
      const drawn = designFromOpener();
      if (!drawn) return;
      fromDesigner.current = drawn;
      /* his pages as the designer has them now; none there any more (taken back, Undo, thrown away): the saved ones */
      if (drawn.pages || ownPages.current) {
        const pages = drawn.pages;
        if (pages) setDesignerPages(() => pages, () => {});
        else setDesignerPages(null, null);
        ownPages.current = !!pages;
        /* the store reads its pages again (useStoreData listens for it) */
        window.dispatchEvent(new Event("storage"));
      }
      setConfig(drawn.config);
      setNow(drawn);
      setDemo(drawn.sample);
    };
    window.addEventListener("message", changed);
    return () => window.removeEventListener("message", changed);
  }, [preview]);
  /* he opened his store here («افتح متجرك الآن»): the congratulations, if it is the first time (StoreOpenedPopup.tsx) */
  const [opened, setOpened] = useState(false);
  /* his own store in one language (its «لغة المتجر» / "Store language" while Diwan's store_english is on): in it, as his
     customers see it; never the sample designs (original, starter, demo), which follow the page's language */
  const englishFeature = usePublicSettings().store_english.on;
  const onlyLang = demo ? null : storeOnlyLang(config, englishFeature);
  /* the designer's store as typed there, with its line in the language this preview shows (the designer sends both, so
     switching the language here never shows the other language's line) */
  const shownLang = onlyLang ?? lang;
  const storeNow = now ? { ...now.store, description: shownLang === "en" ? now.store.descriptionEn : now.store.description } : undefined;
  /* the loading screen's store, when the address names one the server knows (see PreviewAddress) */
  const early = useMemo(() => {
    const shown = findTheme(address?.theme);
    if (shown) return { config: shown.build(lang, { samples: true }), products: previewProducts(lang, shown), store: { name: shown.demo?.name[lang] ?? shown.name[lang], color: shown.demo?.color ?? "" } };
    if (address?.original) return { config: defaultConfig, products: sampleProducts(lang), store: undefined };
    return null;
  }, [address?.theme, address?.original, lang]);
  /* the starter template came from the server and differs from this browser's copy: a store without a design of its
     own (and the template preview) is drawn again with it (storage.ts TEMPLATE_EVENT) */
  const [templateRev, setTemplateRev] = useState(0);
  useEffect(() => {
    const again = () => setTemplateRev((n) => n + 1);
    window.addEventListener(TEMPLATE_EVENT, again);
    void refreshTemplate();
    return () => window.removeEventListener(TEMPLATE_EVENT, again);
  }, []);

  /* &look=1 (the preview window of the themes pages): the store can only be scrolled, every click and form is stopped */
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("look") !== "1") return;
    const stop = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };
    const events = ["click", "auxclick", "submit", "pointerdown", "mousedown", "touchend", "keydown", "dragstart"] as const;
    events.forEach((n) => window.addEventListener(n, stop, true));
    document.documentElement.style.cursor = "default";
    return () => events.forEach((n) => window.removeEventListener(n, stop, true));
  }, []);

  /* before the first paint, so a page opened from another one never shows its loading screen at all (only the page's first
     HTML, before its code has run, does) */
  useLayoutEffect(() => {
    const q = new URLSearchParams(window.location.search);
    /* /store?original=1 is the original design exactly as we made it (it never changes);
       /store?starter=1 is the template the admin can edit (the original if there is none). Both use sample products. */
    const original = q.get("original") === "1";
    const starter = q.get("starter") === "1";
    const shown = findTheme(q.get("theme"));
    if (shown) {
      setConfig(shown.build(lang, { samples: true }));
      setShowcase({ products: previewProducts(lang, shown), pages: shown.opensPages ? shown.pages?.().map((p) => ({ id: p.id, title: p.title[lang], content: p.content[lang], rich: p.rich?.[lang], sections: p.sections ?? [] })) : undefined, name: shown.demo?.name[lang] ?? shown.name[lang], color: shown.demo?.color ?? "" });
      setReady(true);
      return;
    }
    /* /store?saved=<id>: a design he saved in My themes, on his own store */
    /* (what the designer hands over needs none of his saved ones) */
    if (fromDesigner.current === undefined) fromDesigner.current = preview || starter ? designFromOpener() : null;
    if (!fromDesigner.current && !original && !starter && !known) return;
    const saved = loadThemeState().custom.find((c) => c.id === q.get("saved"));
    if (saved) {
      setConfig(savedThemeInfo(saved).build(lang, { samples: false }));
      setShowcase({});
      setReady(true);
      return;
    }
    const drawn = fromDesigner.current;
    setLive(storeIsLive());
    if (drawn) {
      /* his pages as the designer has them (never saved from here: this tab writes nothing) */
      if (drawn.pages) {
        const pages = drawn.pages;
        setDesignerPages(() => pages, () => {});
        ownPages.current = true;
      }
      setConfig(drawn.config);
      setNow(drawn);
      setDemo(drawn.sample);
      setOwn(false);
      setReady(true);
      return;
    }
    setConfig(original ? defaultConfig : starter ? loadTemplate() ?? defaultConfig : preview ? designNow() : loadConfig());
    /* /store?demo=1 shows the store with sample products, for screenshots. Nothing is saved. */
    setDemo(original || starter || q.get("demo") === "1");
    /* his own store, not a preview of it: paused, it shows the maintenance page instead. Only once it is live: visitors of
       a store that never went live see "coming soon" whether it is paused or not (server/publicStore.ts asks "published"
       before "paused"), so the maintenance page would not be what they see. Closed since its setup ended and never
       opened (`ready`), visitors get "coming soon" too, so that is the page he sees. */
    setOwn(!preview && !original && !starter && q.get("demo") !== "1" && !demoActive() && storeIsLive());
    setReady(true);
  }, [lang, preview, catalog, templateRev, setup, known, design.value, draft.value, pages.value, themes.value]);

  useTabIcon(config.identity.favicon);

  /* The loading screen, until his design is read in this browser: the store the address names, drawn from its design by the
     storefront's own code with its words and pictures held back (StorefrontTheme `skeleton`), when the server could tell
     which (a ready theme, the original design); his own design lives in this browser only, so nothing is drawn for it
     (no made-up store shape). The preview's bar is drawn as it will be, so nothing moves when the store comes. */
  if (!ready || !stocked || !courierKnown || (own && pause.state === "loading") || (mine && setup.state === "loading")) {
    return (
      <div role="status" aria-label="Loading" className="min-h-screen bg-white">
        {early && <StorefrontTheme skeleton config={early.config} products={early.products} store={early.store} />}
      </div>
    );
  }

  /* what it needs could not be read: neither his store nor its closed page would be sure to be what visitors see */
  if ((own && pause.state === "failed") || (mine && setup.state === "failed")) return <div className="grid min-h-screen place-items-center bg-white px-5 text-center"><KindFailed lang={lang} /></div>;

  const name = setup.value.name.trim() || defaultStoreName(lang);
  if (soon) {
    /* the "coming soon" page his visitors get (app/[slug]/PublicStore.tsx), with his bar on top and "Open your store now" */
    return <Notice kind="soon" lang={lang} name={name} ownerAction={<OpenStoreButton lang={lang} onOpened={() => setOpened(true)} />} />;
  }

  const title = <TabTitle title={preview ? `${b.preview} | ${name}` : name} />;
  if (paused) {
    /* the visitors' page as they see it (no logo: Bastah's maintenance mark), with his bar on top and "Open your store
       now", which makes it live by the profile menu switch's rules and then shows his store here */
    return <>{title}<MaintenancePage lang={lang} name={name} message="" owner ownerAction={<OpenStoreButton lang={lang} onOpened={() => setOpened(true)} />} /></>;
  }

  return (
    <div data-store-page="" className="min-h-screen bg-white">
      {title}
      {opened && <StoreOpenedGreeting />}
      {preview && !live && !framed && <PreviewBanner b={b} />}
      {now && !framed && (
        <p role="status" className="bg-brand-dark px-5 py-2.5 text-center text-sm font-semibold text-white">
          {(preview ? nowWords : staffNowWords)[lang]}
        </p>
      )}
      {/* Like a real website, the store fills the browser; its content keeps a comfortable width in the middle
          (StorefrontTheme STORE_COLUMN) */}
      <div className="bg-white">
        {/* a ready theme's store, the sample one, and staff's: never his, so an order placed there is not kept. The one the
            designer handed over is his, with samples while he has no product. */}
        <MadeUpStore.Provider value={!his || !!showcase?.products || (demo && !now)}>
          {showcase ? (
            <StorefrontTheme addressed config={config} products={showcase.products} samplePages={showcase.pages} store={showcase.name ? { name: showcase.name, color: showcase.color } : undefined} />
          ) : (
            /* his store in one language shows here as his customers see it (components/storeEnglish.ts) */
            <StorefrontTheme addressed config={config} owner={!demo} sample={demo} onlyLang={onlyLang ?? undefined} store={storeNow} />
          )}
        </MadeUpStore.Provider>
      </div>
    </div>
  );
}

/* The store's name in the browser's tab, once the store is read (the "coming soon" page sets its own: StoreNotice.tsx) */
function TabTitle({ title }: { title: string }) {
  usePageTitle(title);
  return null;
}

/* The bar on top of his preview before launch: always there, leading back to the launch steps (drawn on his loading screen
   too, so nothing moves when the store comes) */
function PreviewBanner({ b }: { b: (typeof banner)["ar"] }) {
  return (
    <div role="status" className="relative isolate overflow-hidden bg-brand-dark text-white">
      <span aria-hidden className="absolute -end-10 -top-16 -z-10 h-52 w-52 rounded-full bg-white/[0.06]" />
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-4 px-5 py-5 sm:px-8">
        {/* A small drawing of a page behind a barrier */}
        <svg aria-hidden viewBox="0 0 120 80" className="h-16 w-24 shrink-0">
          <rect x="22" y="6" width="76" height="52" rx="6" fill="#ffffff" fillOpacity="0.12" strokeWidth="2" className="stroke-brand-light" />
          <rect x="30" y="16" width="34" height="5" rx="2.500" className="fill-brand-light" />
          <rect x="30" y="28" width="58" height="4" rx="2" fill="#ffffff" fillOpacity="0.35" />
          <rect x="30" y="38" width="46" height="4" rx="2" fill="#ffffff" fillOpacity="0.35" />
          <rect x="6" y="46" width="62" height="12" rx="3" fill="#e5484d" />
          <path d="M16 46l8 12M30 46l8 12M44 46l8 12M58 46l8 12" stroke="#ffffff" strokeWidth="4" />
          <path d="M16 58v16M58 58v16" stroke="#ffffff" strokeOpacity="0.7" strokeWidth="3" />
        </svg>
        <div className="min-w-0 flex-1 basis-64">
          <h1 className="text-lg font-extrabold sm:text-xl">{b.title}</h1>
          <p className="mt-1 text-sm text-white/75">{b.body}</p>
        </div>
        <Link href="/onboarding" className="shrink-0 rounded-lg bg-brand-light px-6 py-3 text-sm font-bold text-brand-dark transition hover:bg-brand-pale">
          {b.button}
        </Link>
      </div>
    </div>
  );
}

/** The preview's loading screen before its page is in (app/(merchant)/preview/loading.tsx): a spinner that says it is opening (the
    "under construction" bar shows only for a store not live yet, which is known only once the page is in) */
export function StorePreviewLoading() {
  const { lang } = usePrefs();
  return (
    <div role="status" className="grid min-h-screen place-items-center bg-white">
      <span className="flex flex-col items-center gap-3 text-sm font-semibold text-muted">
        <span aria-hidden className="h-8 w-8 animate-spin rounded-full border-[3px] border-silver border-t-primary" />
        {openingWords[lang]}
      </span>
    </div>
  );
}
