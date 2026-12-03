import type { Metadata } from "next";
import { cache } from "react";
import { publicStore } from "@/server/publicStore";
import { MissingPage, MovedPage } from "@/components/StoreNotice";
import { movedStore } from "@/server/slugHolds";
import { PublicStore } from "./PublicStore";
import { JsonLd, productJsonLd } from "@/components/jsonLd";
import { shareMeta } from "@/components/shareMeta";

/* Every store lives at Dukkan's address followed by its link name (components/siteAddress.ts): this page is that
   address. The platform's own pages are folders next to this one and always win over it, and no store may take one of
   their names (safe.ts isPlatformPage). A link name no shop has is "not found". What is shown comes from
   server/publicStore.ts: only what a visitor may see, read fresh on every visit. */

export const dynamic = "force-dynamic";

/* the page and its title ask once per visit */
const load = cache((slug: string) => publicStore(slug));
/* a link no shop has now: a store that gave it up lately says where it moved (server/slugHolds.ts) */
const moved = cache((slug: string) => movedStore(slug).catch(() => null));

/* The canonical address of a store's page: a product (?p=<id>) or an info page (?page=<id>) the store really shows is its
   own address; anything else (a search, a cart link, made-up or old parts) is the store's home. The store's link name as
   saved, so /My-Store and /my-store count as one. */
function storeCanonical(store: { setup: { slug: string }; products: Record<string, unknown>[]; pages: unknown[] | null }, q: Record<string, string | string[] | undefined>): string {
  const home = `/${encodeURIComponent(store.setup.slug)}`;
  const has = (list: unknown[] | null, id: string) => !!list?.some((x) => !!x && typeof x === "object" && String((x as { id?: unknown }).id) === id);
  if (typeof q.p === "string" && has(store.products, q.p)) return `${home}?p=${encodeURIComponent(q.p)}`;
  if (typeof q.page === "string" && has(store.pages, q.page)) return `${home}?page=${encodeURIComponent(q.page)}`;
  return home;
}

export async function generateMetadata(props: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }): Promise<Metadata> {
  const params = await props.params;
  /* a link name no shop has: the page below says so (middleware.ts gives it the 404) */
  const store = await load(params.slug);
  /* the first drawing is Arabic (the site's first language); the page then puts the visitor's language in the tab */
  if (!store) return { title: (await moved(params.slug)) ? "انتقل هذا المتجر · دكان" : "المتجر غير موجود · دكان", robots: { index: false, follow: false } };
  if (store.status !== "open") {
    const name = store.status === "unavailable" ? "" : store.name;
    /* a store that can't be visited now is kept out of search engines; a suspended one gives no name, so its tab says
       what happened (in Arabic first, then the visitor's language: components/StoreNotice.tsx Notice) */
    return { title: name || (store.status === "unavailable" ? "هذا المتجر غير متاح · دكان" : "دكان"), robots: { index: false, follow: false } };
  }
  const canonical = storeCanonical(store, await props.searchParams);
  /* a shared link shows the store's own card, or its product's (app/[slug]/og.png): the product's name as the title */
  const pid = canonical.match(/\?p=([^&]+)/)?.[1];
  const product = pid ? store.products.find((x) => encodeURIComponent(String(x.id)) === pid) : undefined;
  const storeName = store.setup.name || "Dukkan";
  const title = product && typeof product.name === "string" && product.name ? `${product.name} | ${storeName}` : storeName;
  const description = (product && typeof product.description === "string" && product.description ? product.description : store.setup.description).slice(0, 160);
  const image = { url: `/${encodeURIComponent(store.setup.slug)}/og.png${pid ? `?p=${pid}` : ""}`, width: 1200, height: 630, alt: title };
  return {
    title: storeName,
    description: store.setup.description.slice(0, 160) || undefined,
    alternates: { canonical },
    ...shareMeta({ title, description: description || storeName, url: canonical, image, siteName: storeName }),
  };
}

export default async function StorePage(props: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await props.params;
  const store = await load(params.slug);
  /* drawn here rather than with notFound(): Next 14 shows its own plain page for a notFound() from this segment */
  if (!store) {
    const to = await moved(params.slug);
    return to ? <MovedPage to={to.slug} name={to.name} /> : <MissingPage kind="store" />;
  }
  /* a product's own address (?p=<id>) carries its structured data (components/jsonLd.tsx): the product, its offer and
     where it sits in the store, for search engines, in the page's first HTML */
  const p = (await props.searchParams).p;
  const product = store.status === "open" && typeof p === "string" ? store.products.find((x) => String(x.id) === p) : undefined;
  const ld = product && store.status === "open" ? productJsonLd({ slug: store.setup.slug, name: store.setup.name }, product) : null;
  return (
    <>
      {ld && <JsonLd data={ld} />}
      <PublicStore store={store} />
    </>
  );
}
