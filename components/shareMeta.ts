import type { Metadata } from "next";

/* What a link to Dukkan shows when it is shared (WhatsApp, Facebook, X, iMessage, Slack...): Open Graph and Twitter
   card tags. Next replaces a page's `openGraph` / `twitter` whole rather than merging it with the layout's, so every page
   that sets its own builds them here, with the same defaults.
   - Dukkan's own pages: the Arabic card public/opengraph-image.png (1200 x 630; its source is docs/share-card).
   - A store, and each of its products: a card drawn for that store (app/[slug]/og.png/route.tsx).
   Addresses are relative: the root layout's metadataBase makes them absolute on the site's address. */

export const DUKKAN_CARD = { url: "/opengraph-image.png", width: 1200, height: 630, alt: "دكان: متجرك الإلكتروني، جاهز في دقائق" };

export function shareMeta(o: { title: string; description: string; url: string; image?: { url: string; width: number; height: number; alt: string }; siteName?: string; locale?: "ar_JO" | "en_US" }): Pick<Metadata, "openGraph" | "twitter"> {
  const image = o.image ?? DUKKAN_CARD;
  return {
    openGraph: {
      type: "website",
      siteName: o.siteName ?? "دكان",
      locale: o.locale ?? "ar_JO",
      alternateLocale: [o.locale === "en_US" ? "ar_JO" : "en_US"],
      title: o.title,
      description: o.description,
      url: o.url,
      images: [image],
    },
    twitter: { card: "summary_large_image", title: o.title, description: o.description, images: [image] },
  };
}
