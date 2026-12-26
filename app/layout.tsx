import type { Metadata } from "next";
import { SITE_HOST } from "@/components/siteAddress";
import { shareMeta } from "@/components/shareMeta";
import { Alexandria, Archivo, Almarai, Amiri, Aref_Ruqaa, Baloo_Bhaijaan_2, Cairo, Cormorant_Garamond, El_Messiri, Epilogue, Fraunces, Geist, Harmattan, IBM_Plex_Sans_Arabic, Instrument_Sans, Inter, Lemonada, Newsreader, Noto_Kufi_Arabic, Oswald, Prompt, Readex_Pro, Roboto_Mono, Rubik, Tajawal, Vazirmatn, Work_Sans } from "next/font/google";
import { Boot } from "@/components/Boot";
import { BuildTimeLogger } from "@/components/BuildTimeLogger";
import { FieldCheck } from "@/components/FieldCheck";
import { fontFiles } from "@/server/fontFiles";
import { langAddressScript } from "@/components/langAddress";
import { loadFailScript } from "@/components/loadFailScript";
import { PageFont } from "@/components/PageFont";
import { PrefsProvider } from "@/components/Prefs";
import { PressFeel } from "@/components/PressFeel";
import { SkeletonOverlay } from "@/components/Skeleton";
import "./globals.css";

/* Readex Pro covers both Arabic and Latin, and is open-licensed (SIL OFL). PageFont asks for it early: preload here would
   ask for it on every store's page too, whatever the store's own font. */
const sans = Readex_Pro({
  subsets: ["arabic", "latin"],
  variable: "--font-sans",
  preload: false,
});

/* Fonts a merchant can choose for his store (all open-licensed). They are not loaded until a store uses them. */
/* no made-up fallback face: it would draw Arabic letters in Times New Roman instead of passing them on to Amiri */
const elegantLatin = Cormorant_Garamond({ subsets: ["latin"], weight: ["400", "500", "600", "700"], style: ["normal", "italic"], variable: "--font-elegant-latin", preload: false, adjustFontFallback: false });
const elegantArabic = Amiri({ subsets: ["arabic", "latin"], weight: ["400", "700"], variable: "--font-elegant-ar", preload: false });
const cairo = Cairo({ subsets: ["arabic", "latin"], variable: "--font-cairo", preload: false });
const tajawal = Tajawal({ subsets: ["arabic", "latin"], weight: ["400", "500", "700", "800"], variable: "--font-tajawal", preload: false });
/* A rounded, friendly Arabic font for playful stores */
const baloo = Baloo_Bhaijaan_2({ subsets: ["arabic", "latin"], weight: ["500", "700", "800"], variable: "--font-baloo", preload: false });
const plex = IBM_Plex_Sans_Arabic({ subsets: ["arabic", "latin"], weight: ["300", "400", "500", "700"], variable: "--font-plex", preload: false });
/* Expressive display fonts for banner titles: a royal calligraphic one and a rounded, friendly one */
const ruqaa = Aref_Ruqaa({ subsets: ["arabic", "latin"], weight: ["700"], variable: "--font-ruqaa", preload: false });
const lemonada = Lemonada({ subsets: ["arabic", "latin"], variable: "--font-lemonada", preload: false });
/* An elegant display Arabic for titles and prices, and a light, clean Arabic for text */
const messiri = El_Messiri({ subsets: ["arabic", "latin"], weight: ["400", "600", "700"], variable: "--font-messiri", preload: false });
const almarai = Almarai({ subsets: ["arabic"], weight: ["300", "400", "700"], variable: "--font-almarai", preload: false });
/* A clean, modern Kufi Arabic for fashion stores (with its English letters, so English stores can use it too).
   Almarai writes Arabic only: the English font pickers leave it out (fontChoices in storefront/config.ts). */
const kufi = Noto_Kufi_Arabic({ subsets: ["arabic", "latin"], weight: ["300", "400", "500", "600", "800"], variable: "--font-kufi", preload: false });
/* A warm, soft serif for titles and a plain modern sans for text. They write English only: Arabic letters pass on to Amiri and
   IBM Plex Arabic (fontFamily in storefront/config.ts), so no made-up fallback face here either.
   (The dev server makes one whatever adjustFontFallback says, unless a fallback is named: the font's own name adds nothing.) */
const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", preload: false, adjustFontFallback: false, fallback: ["Fraunces"] });
const instrument = Instrument_Sans({ subsets: ["latin"], variable: "--font-instrument", preload: false, adjustFontFallback: false, fallback: ["Instrument Sans"] });
/* six more of the same kind: a clean sans, a newspaper serif, a typewriter face, a wide, open sans, a sturdy and a sharp one */
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", preload: false, adjustFontFallback: false, fallback: ["Inter"] });
const newsreader = Newsreader({ subsets: ["latin"], variable: "--font-newsreader", preload: false, adjustFontFallback: false, fallback: ["Newsreader"] });
const mono = Roboto_Mono({ subsets: ["latin"], variable: "--font-mono-store", preload: false, adjustFontFallback: false, fallback: ["Roboto Mono"] });
const prompt = Prompt({ subsets: ["latin"], weight: ["300", "400", "500", "600", "700"], variable: "--font-prompt", preload: false, adjustFontFallback: false, fallback: ["Prompt"] });
const work = Work_Sans({ subsets: ["latin"], variable: "--font-work", preload: false, adjustFontFallback: false, fallback: ["Work Sans"] });
const geist = Geist({ subsets: ["latin"], variable: "--font-geist", preload: false, adjustFontFallback: false, fallback: ["Geist"] });
/* a light, handwritten-feeling Arabic face with its own Latin letters (theme fonts) */
const harmattan = Harmattan({ subsets: ["arabic", "latin"], weight: ["400", "500", "600", "700"], variable: "--font-harmattan", preload: false });
/* a tall, narrow face for titles, and a rounded sans with its own Arabic letters (theme fonts) */
const oswald = Oswald({ subsets: ["latin"], variable: "--font-oswald", preload: false, adjustFontFallback: false, fallback: ["Oswald"] });
const archivo = Archivo({ subsets: ["latin"], variable: "--font-archivo", preload: false, adjustFontFallback: false, fallback: ["Archivo"] });
const rubik = Rubik({ subsets: ["arabic", "latin"], variable: "--font-rubik", preload: false });
/* a calm, open Arabic face with its own Latin letters, and a sturdy face for titles in English (theme fonts) */
const vazir = Vazirmatn({ subsets: ["arabic", "latin"], variable: "--font-vazir", preload: false });
const epilogue = Epilogue({ subsets: ["latin"], variable: "--font-epilogue", preload: false, adjustFontFallback: false, fallback: ["Epilogue"] });
/* Bastah's own landing page (components/home.css): its body text, and the English headline's slanted word. Their own
   copies, so the store fonts above keep exactly the weights they had. Loaded only where the landing page uses them. */
const lpBody = IBM_Plex_Sans_Arabic({ subsets: ["arabic", "latin"], weight: ["400", "600"], variable: "--font-lp-body", preload: false });
const lpCalli = Amiri({ subsets: ["latin"], weight: ["700"], style: ["italic"], variable: "--font-lp-calli", preload: false });
/* The words of the setup's "your store is ready" card only (components/storeReadyCard.css) */
const alexandria = Alexandria({ subsets: ["arabic", "latin"], weight: ["400", "700"], variable: "--font-alexandria", preload: false });

/* What every page is first sent with: in Arabic, the language every page is first drawn in, so the tab and the page
   agree while it loads (an English tab over an Arabic page looked broken on slow loads). The pages then show their own
   title in the visitor's language (SiteMeta in components/useSiteContent.ts; each dashboard page sets its own). */
export const metadata: Metadata = {
  /* every canonical address and every other address in a page's metadata is made on the site's address
     (components/siteAddress.ts SITE_HOST, or NEXT_PUBLIC_SITE_HOST): moving to the final domain changes them all */
  metadataBase: new URL(`https://${SITE_HOST}`),
  title: "بسطة | أطلق متجرك الإلكتروني في دقائق",
  description: "بسطة منصة التجارة الإلكترونية المتكاملة: إنشاء المتجر والمدفوعات والشحن والتسويق والمزيد.",
  /* what a shared link shows (components/shareMeta.ts): Bastah's card, unless a page sets its own */
  ...shareMeta({
    title: "بسطة | أطلق متجرك الإلكتروني في دقائق",
    description: "بسطة منصة التجارة الإلكترونية المتكاملة: إنشاء المتجر والمدفوعات والشحن والتسويق والمزيد.",
    url: "/",
  }),
  /* Bastah's tab icons, named here (not only as app/ files) so a store's page can replace them all with the merchant's
     own (app/[slug]/page.tsx): the browser then has no Bastah icon to pick instead. /favicon.ico is a plain file
     (public/), for browsers that can't draw the SVG. */
  icons: { icon: [{ url: "/favicon.ico", sizes: "any" }, { url: "/icon.svg", type: "image/svg+xml" }], apple: [{ url: "/apple-icon.png" }] },
};

/* Applies the saved language before first paint to avoid a flash. Every page is light (Bastah has no dark mode, and
   doesn't follow the system's); the page is sent in Arabic, so only a saved English choice hides it until it has switched.
   PrefsProvider shows it again once English is on the page, however long the scripts take to arrive. A fixed timer
   could run out first on a slow connection and show the Arabic text. Only if the scripts can't run at all (one fails
   to load, or the page still isn't switched 3 s after everything has loaded) is it shown as it was sent.
   /en is sent in English already (components/PageLang.tsx), so it is never hidden: only the <html> element's language
   and direction are set here. This layout is the same for every address and stays static, so the server sends them as
   Arabic. An older ?lang= is dropped first (components/langAddress.ts). */
const initScript = `${langAddressScript};try{var d=document.documentElement,p=location.pathname,w=p==="/en"||p.indexOf("/en/")===0,q=/[?&]lang=(ar|en)/.exec(location.search),l=w?"en":q?q[1]:localStorage.getItem("seen-lang");if(l==="en"){d.lang="en";d.dir="ltr";if(!w){d.dataset.boot="1";var s=function(){delete d.dataset.boot};addEventListener("error",function(e){var x=e.target;if(x&&x.tagName==="SCRIPT")s()},true);addEventListener("load",function(){setTimeout(s,3000)})}}}catch(e){}`;

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: initScript }} />
        {/* one reload, then Bastah's error page, when the page's own code or styles fail to arrive on a full load */}
        <script dangerouslySetInnerHTML={{ __html: loadFailScript }} />
      </head>
      <body className={`${sans.variable} ${elegantLatin.variable} ${elegantArabic.variable} ${cairo.variable} ${tajawal.variable} ${plex.variable} ${ruqaa.variable} ${lemonada.variable} ${baloo.variable} ${messiri.variable} ${almarai.variable} ${kufi.variable} ${fraunces.variable} ${instrument.variable} ${inter.variable} ${newsreader.variable} ${mono.variable} ${prompt.variable} ${work.variable} ${geist.variable} ${harmattan.variable} ${oswald.variable} ${archivo.variable} ${rubik.variable} ${vazir.variable} ${epilogue.variable} ${lpBody.variable} ${lpCalli.variable} ${alexandria.variable}`}>
        <PrefsProvider>
          <BuildTimeLogger />
          <PageFont files={await fontFiles()} />
          <Boot />
          <SkeletonOverlay />
          <FieldCheck />
          <PressFeel />
          {children}
        </PrefsProvider>
        <noscript>
          <style>{`[data-skeleton-overlay]{display:none}`}</style>
        </noscript>
      </body>
    </html>
  );
}
