import type { Metadata } from "next";
import { cache, Suspense } from "react";
import { cookies, headers } from "next/headers";
import { publicStore, returnsWhilePaused, storeLoadingLook, storeRows } from "@/server/publicStore";
import { storeClock, type PublicStore as Store } from "@/components/publicStore";
import { MissingPage, MovedPage } from "@/components/StoreNotice";
import { movedStore } from "@/server/slugHolds";
import { PublicStore } from "./PublicStore";
import { StoreBootScript } from "./StoreBootScript";
import { HEADER_FIT_SCRIPT } from "@/components/storefront/headerFit";
import { categoryJsonLd, JsonLd, productJsonLd } from "@/components/jsonLd";
import { productCategories } from "@/components/records";
import { productInLang } from "@/components/productWords";
import { productId } from "@/components/safeOrder";
import { cleanCategoryList, matchCategory, storeCategories, withCategoryNames, withOtherCategory } from "@/components/storefront/categories";
import { fontFiles } from "@/server/fontFiles";
import { LANG_COOKIE } from "@/server/lang";
import { pagesOpenIn } from "@/components/storefront/pageLanguage";
import { shareMeta } from "@/components/shareMeta";
import { safeStoredImage } from "@/components/safe";
import { pageIdOfParam, pageParam } from "@/components/pageAddress";
import { langOr } from "@/components/langs";

/* Every store lives at Bastah's address followed by its link name (components/siteAddress.ts): this page is that
   address. The platform's own pages are folders next to this one and always win over it, and no store may take one of
   their names (safe.ts isPlatformPage). A link name no shop has is "not found". What is shown comes from
   server/publicStore.ts: only what a visitor may see, read fresh on every visit. */

export const dynamic = "force-dynamic";

/* the page and its title ask once per visit: the store's rows first (one trip to the database), then the rest of what
   publicStore asks, from those same rows */
const rows = cache((slug: string) => storeRows(slug));
const load = cache(async (slug: string) => publicStore(slug, await rows(slug)));
/* the store as its rows already show it, for the loading screen drawn while publicStore asks the rest (never null for a
   store that has rows; null only when no shop has the link) */
const look = cache(async (slug: string): Promise<Store | null> => {
  const r = await rows(slug);
  return r ? storeLoadingLook(r).catch(() => null) : null;
});
/* a link no shop has now: a store that gave it up lately says where it moved (server/slugHolds.ts) */
const moved = cache((slug: string) => movedStore(slug).catch(() => null));

/* The category an address names (?category=<name>, the store's own: StorefrontTheme), in the store's spelling, when
   the store shows it. Read with the browser's own rules (storefront/categories.ts) on the products as the browser
   builds them (useStoreData: each id once, its first category the label), so both agree: any case, and "Other"/"أخرى"
   in either language is the group of products with none or with a category he named Other himself, named in the
   visitor's language (the server draws in it, and the browser puts that spelling in the address). */
function storeCategory(products: Record<string, unknown>[], name: unknown, lang: "en" | "ar", saved?: unknown[]): string | null {
  if (typeof name !== "string") return null;
  const seen = new Set<number>();
  const shown = products.flatMap((p) => {
    const id = productId(p.id);
    if (id === null || seen.has(id)) return [];
    seen.add(id);
    const all = productCategories(p);
    return [{ category: all[0] ?? "", ...(all.length > 1 ? { categories: all } : {}) }];
  });
  /* his categories list too (its categories show before a product is in them, each named in this language) */
  const list = cleanCategoryList(saved);
  return matchCategory(name, storeCategories(withOtherCategory(withCategoryNames(shown, list, lang), lang), lang, list), list);
}

/** A product's main category as the page names it in this language ("" for none) */
function shownCategoryOf(p: Record<string, unknown>, lang: "en" | "ar", saved?: unknown[]): string {
  const own = productCategories(p)[0];
  return own ? withOtherCategory(withCategoryNames([{ category: own }], cleanCategoryList(saved), lang), lang)[0].category : "";
}

/* The canonical address of a store's page: a product (?p=<id>), an info page (?page=<id>, or its readable address when
   it has one: pageAddress.ts, the number leading to the same canonical) or a category
   (?category=<name>) the store really shows is its own address; anything else (a search, a cart link, made-up or old
   parts) is the store's home. The store's link name as saved, so /My-Store and /my-store count as one, and a category
   in the store's own spelling. A page drawn in English keeps ?lang=en (the address without it is the Arabic page), so a
   search engine and a shared link both get the English one. A store in one language has one address for each page, with
   no ?lang= (as its links and the sitemap have it: pageLanguage.ts storeLinkLang), English only too. */
function storeCanonical(store: { setup: { slug: string }; products: Record<string, unknown>[]; categories?: unknown[]; pages: unknown[] | null; onlyLang?: "ar" | "en" | null }, q: Record<string, string | string[] | undefined>, lang: "en" | "ar"): string {
  const home = `/${encodeURIComponent(store.setup.slug)}`;
  const inLang = (u: string) => (lang === "en" && !store.onlyLang ? `${u}${u.includes("?") ? "&" : "?"}lang=en` : u);
  const has = (list: unknown[] | null, id: string) => !!list?.some((x) => !!x && typeof x === "object" && String((x as { id?: unknown }).id) === id);
  if (typeof q.p === "string" && has(store.products, q.p)) return inLang(`${home}?p=${encodeURIComponent(q.p)}`);
  const page = typeof q.page === "string" ? shownPage(pagesOpenIn(store.pages, lang), q.page) : null;
  if (page) return inLang(`${home}?page=${encodeURIComponent(pageParam(page))}`);
  const cat = storeCategory(store.products, q.category, lang, store.categories);
  if (cat) return inLang(`${home}?category=${encodeURIComponent(cat)}`);
  return inLang(home);
}

/** The store's page a ?page= value names (its number or its readable address), or null */
function shownPage(pages: unknown[] | null, v: string): { id: number; address?: string } | null {
  const list = (pages ?? []).flatMap((x) => (x && typeof x === "object" && typeof (x as { id?: unknown }).id === "number" ? [x as { id: number; address?: string }] : []));
  const id = pageIdOfParam(v, list);
  return list.find((p) => p.id === id) ?? null;
}

/* The store's own font, asked for early (Bastah's own on a page that is not an open store: "not found", closed). Its saved
   design's, else the starter's it began from, as the store itself takes it (storefront/storage.ts visitorDesign) */
async function StoreFont({ store }: { store: Store | null }) {
  const from = store?.status === "open" ? (store.design ?? store.template) : null;
  const theme = from && typeof from === "object" ? (from as { theme?: { font?: unknown } }).theme : undefined;
  return (await fontFiles(theme?.font)).map((f) => <link key={f} rel="preload" href={f} as="font" type="font/woff2" crossOrigin="" />);
}

/* What the address opens, for the store's first drawing on the server (StorefrontTheme checks it again in the browser) */
function firstView(store: { products: Record<string, unknown>[]; categories?: unknown[]; pages: unknown[] | null }, q: Record<string, string | string[] | undefined>, lang: "en" | "ar") {
  const id = (v: unknown) => (typeof v === "string" && /^[1-9]\d{0,14}$/.test(v) ? Number(v) : null);
  const has = (list: unknown[] | null, n: number | null) => n !== null && !!list?.some((x) => !!x && typeof x === "object" && Number((x as { id?: unknown }).id) === n);
  const product = has(store.products, id(q.p)) ? id(q.p) : null;
  /* a page of his with no title in this language is not in it (pageLanguage.ts), in a store in one language too */
  const here = pagesOpenIn(store.pages, lang);
  const page = product === null && typeof q.page === "string" ? shownPage(here, q.page)?.id ?? null : null;
  const cat = product === null && page === null ? storeCategory(store.products, q.category, lang, store.categories) : null;
  /* an address naming a product or a page customers can't open (deleted, hidden, or never there) is the store's own
     "page not found" from the first drawing (StorefrontTheme reads the address the same way), the page middleware.ts
     answers with a 404 */
  const lost = (id(q.p) !== null && product === null) || (typeof q.page === "string" && q.page !== "" && page === null);
  return { product, page, cat, ...(lost ? { lost } : {}) };
}

/* The store is drawn on the server in the visitor's language: the one the address asks (?lang=en or ?lang=ar, a shared
   link: the page shows it in that language too, components/Prefs.tsx), else the one their browser keeps in its cookie
   (server/lang.ts), Arabic when they never chose one (the site's first language). Its title, description and shared
   card go by the same language. */
async function visitorLang(q: Record<string, string | string[] | undefined>): Promise<"en" | "ar"> {
  const asked = Array.isArray(q.lang) ? q.lang[0] : q.lang;
  if (asked === "en" || asked === "ar") return asked;
  return langOr((await cookies()).get(LANG_COOKIE)?.value);
}

/* app/layout.tsx hides the page of a visitor who reads English until the page's code has put English on it (so the
   Arabic it is sent in never shows). A store drawn in English is already in English: shown at once when this
   browser's choice is English too. A browser whose choice is not English (its cookie was older) stays hidden until
   the page's code switches it, like any page (Prefs shows it then, or 3 s after everything has loaded). */
const showEnglish = `try{var d=document.documentElement;if(localStorage.getItem("seen-lang")==="en"){delete d.dataset.boot}else{d.dataset.boot="1";addEventListener("load",function(){setTimeout(function(){delete d.dataset.boot},3000)})}}catch(e){}`;
/* A store in one language (Arabic or English) is drawn in it for every visitor, so there is nothing to wait for: shown at
   once, like a store drawn in English for an English reader (its own direction is the store's: StorefrontTheme onlyLang) */
const showOneLanguage = `try{delete document.documentElement.dataset.boot}catch(e){}`;
/** The script that shows the page as soon as it arrives, for a store drawn in this language (`one`: the store is in one language only) */
const showScript = (lang: "en" | "ar", one: boolean) => (one ? showOneLanguage : lang === "en" ? showEnglish : null);

/* A phone, from the browser's name (or its hint), so the store's first drawing is the phone layout */
async function onPhone(): Promise<boolean> {
  const h = await headers();
  if (h.get("sec-ch-ua-mobile") === "?1") return true;
  return /Mobi|iPhone|iPod|Android.+Mobile|Windows Phone/i.test(h.get("user-agent") ?? "");
}

export async function generateMetadata(props: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }): Promise<Metadata> {
  const params = await props.params;
  /* a link name no shop has: the page below says so (middleware.ts gives it the 404) */
  const store = await load(params.slug);
  /* in the visitor's language from the start: a not-found page's title is put in the tab again after the page's own
     (StoreNotice.tsx), so an Arabic one stayed over an English page */
  const said = async (en: string, ar: string) => ((await visitorLang(await props.searchParams)) === "en" ? `${en} · Bastah` : `${ar} · بسطة`);
  if (!store) return { title: (await moved(params.slug)) ? await said("This store has moved", "انتقل هذا المتجر") : await said("This store doesn't exist", "المتجر غير موجود"), robots: { index: false, follow: false } };
  if (store.status !== "open") {
    const name = store.status === "unavailable" ? "" : store.name;
    /* a store that can't be visited now is kept out of search engines; a suspended one gives no name, so its tab says
       what happened (components/StoreNotice.tsx Notice) */
    return { title: name || (store.status === "unavailable" ? await said("This store is unavailable", "هذا المتجر غير متاح") : "بسطة"), robots: { index: false, follow: false } };
  }
  /* the category's name as the page draws it: the "Other" group is named in the visitor's language */
  const lang = store.onlyLang ?? (await visitorLang(await props.searchParams));
  const canonical = storeCanonical(store, await props.searchParams, lang);
  /* an address naming a page or product customers can't open: the store's "not found", kept out of search engines */
  const lost = !!firstView(store, await props.searchParams, lang).lost;
  /* a shared link shows the store's own card, or its product's (app/[slug]/og.png): the product's name as the title */
  const pid = canonical.match(/\?p=([^&]+)/)?.[1];
  const saved = pid ? store.products.find((x) => encodeURIComponent(String(x.id)) === pid) : undefined;
  /* in the visitor's language, as the page shows it (components/productWords.ts) */
  const product = saved && productInLang(saved, lang);
  /* a category's address: its name in the title, the description and the shared card's title */
  const cat = canonical.includes("?category=") ? storeCategory(store.products, (await props.searchParams).category, lang, store.categories) : null;
  const storeName = store.setup.name || "Bastah";
  /* the store's description in the visitor's language (an English visitor: the English one, none: none) */
  const storeDesc = (lang === "en" ? store.setup.descriptionEn : store.setup.description) ?? "";
  const title = product && typeof product.name === "string" && product.name ? `${product.name} | ${storeName}` : cat ? `${cat} | ${storeName}` : storeName;
  const description = (product && typeof product.description === "string" && product.description ? product.description : cat ? [cat, storeDesc].filter(Boolean).join(" · ") : storeDesc).slice(0, 160);
  /* (always in this page's language: the card has words of its own, the currency's too) */
  const card = [pid ? `p=${pid}` : "", store.onlyLang ? "" : `lang=${lang}`].filter(Boolean).join("&");
  const image = { url: `/${encodeURIComponent(store.setup.slug)}/og.png${card ? `?${card}` : ""}`, width: 1200, height: 630, alt: title };
  /* the merchant's own tab icon (Store identity in the designer), from his saved design (else the starter he began
     from): when he has one it is the only one the page names, so no browser shows Bastah's instead */
  const tabIcon = (v: unknown) => (v && typeof v === "object" ? (v as { identity?: { favicon?: unknown } }).identity?.favicon : undefined);
  const ownIcon = safeStoredImage(store.design && typeof store.design === "object" ? tabIcon(store.design) : tabIcon(store.template));
  return {
    ...(ownIcon ? { icons: { icon: [{ url: ownIcon }], apple: [{ url: ownIcon }] } } : {}),
    /* the tab: a product's or a category's name before the store's (as the page writes it once it runs: StorefrontTheme) */
    title: product && typeof product.name === "string" && product.name ? `${product.name} · ${storeName}` : cat ? `${cat} · ${storeName}` : storeName,
    description: (cat ? description : storeDesc.slice(0, 160)) || undefined,
    alternates: { canonical },
    ...(lost ? { robots: { index: false, follow: true } } : {}),
    /* the shared card says which language the page is in (an English page: en_US) */
    ...shareMeta({ title, description: description || storeName, url: canonical, image, siteName: storeName, locale: lang === "en" ? "en_US" : "ar_JO" }),
  };
}

export default async function StorePage(props: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await props.params;
  /* An open store's page is sent in two steps. As soon as its rows are read, its loading screen: the store itself, drawn
     from its own design by the storefront's code (its colours, header, sections in their order, the product or page the
     address opens, in the store's direction), with every word and picture held back (StorefrontTheme `skeleton`). Then,
     once publicStore has asked the rest, the store, in its place. Anything else (no such store, not open) waits for
     publicStore and is drawn as it always was. */
  const early = await look(params.slug);
  if (early?.status !== "open")
    return (
      <>
        <StoreFont store={early} />
        <StoreBody slug={params.slug} searchParams={props.searchParams} />
      </>
    );
  const q = await props.searchParams;
  /* the language and the view the store itself will be drawn with (StoreBody works them out the same way) */
  const lang = early.onlyLang ?? (await visitorLang(q));
  return (
    <>
      <StoreFont store={early} />
      {showScript(lang, !!early.onlyLang) && <StoreBootScript code={showScript(lang, !!early.onlyLang)!} />}
      <StoreBootScript code={HEADER_FIT_SCRIPT} />
      <Suspense fallback={<PublicStore store={withoutLongWords(early, q)} view={firstView(early, q, lang)} phone={await onPhone()} lang={lang} skeleton />}>
        <StoreBody slug={params.slug} searchParams={props.searchParams} early />
      </Suspense>
    </>
  );
}

/* The loading screen draws the words as blocks, so it needs their length only where they are long and shown: a product's
   description on its own page. Left out of every other product, so the page's first part stays small. */
function withoutLongWords(store: Extract<Store, { status: "open" }>, q: Record<string, string | string[] | undefined>): Store {
  const open = typeof q.p === "string" ? q.p : "";
  return { ...store, products: store.products.map((p) => (String(p.id) === open || !("description" in p) ? p : { ...p, description: undefined, descriptionAr: undefined, descriptionEn: undefined })) };
}

/** The store as visitors see it, once publicStore has answered. `early`: its loading screen was sent already, with the
    script that shows an English page (so it is not sent twice). */
async function StoreBody({ slug, searchParams, early = false }: { slug: string; searchParams: Promise<Record<string, string | string[] | undefined>>; early?: boolean }) {
  const store = await load(slug);
  /* drawn here rather than with notFound(): Next 14 shows its own plain page for a notFound() from this segment */
  if (!store) {
    const to = await moved(slug);
    return to ? <MovedPage to={to.slug} name={to.name} /> : <MissingPage kind="store" />;
  }
  /* a product's own address (?p=<id>) carries its structured data (components/jsonLd.tsx): the product, its offer and
     where it sits in the store, for search engines, in the page's first HTML */
  const q = await searchParams;
  /* a store in one language (its «لغة المتجر» / "Store language": components/storeEnglish.ts) is in it for everyone,
     whatever the visitor's language or the address (?lang=) asks */
  const lang = store.status === "open" ? (store.onlyLang ?? (await visitorLang(q))) : "ar";
  const view = store.status === "open" ? firstView(store, q, lang) : undefined;
  /* a paused store still opens its return page (?account=returns), alone */
  const read = store.status === "paused" && q.account === "returns" ? await rows(slug) : null;
  const returns = read && (await returnsWhilePaused(read));
  const product = store.status === "open" && view?.product != null ? store.products.find((x) => Number(x.id) === view.product) : undefined;
  const ld = store.status !== "open" ? null : product ? productJsonLd({ slug: store.setup.slug, name: store.setup.name }, productInLang(product, lang), shownCategoryOf(product, lang, store.categories)) : view?.cat ? categoryJsonLd({ slug: store.setup.slug, name: store.setup.name }, view.cat) : null;
  /* the store is drawn on the server with its products (PublicStore), on the product, page or category of the address,
     in the visitor's language */
  return (
    <>
      {ld && <JsonLd data={ld} />}
      {!early && store.status === "open" && showScript(lang, !!store.onlyLang) && <StoreBootScript code={showScript(lang, !!store.onlyLang)!} />}
      {!early && store.status === "open" && <StoreBootScript code={HEADER_FIT_SCRIPT} />}
      <PublicStore store={store} view={view} phone={store.status === "open" ? await onPhone() : false} lang={lang} returns={returns} clock={storeClock()} />
    </>
  );
}
