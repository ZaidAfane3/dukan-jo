import fs from "node:fs";

/** @type {import('next').NextConfig} */
const nextConfig = {
  /* a second build folder can be chosen (NEXT_DIST_DIR), so a test build never touches the running dev server's .next */
  distDir: process.env.NEXT_DIST_DIR || ".next",
  /* the Docker build sets SKIP_CHECKS=1 because the pipeline's `check` job type-checks in parallel; a local
     `npm run build` still checks types as before (Next 16 no longer runs ESLint in the build) */
  typescript: { ignoreBuildErrors: process.env.SKIP_CHECKS === "1" },
  /* Dukkan serves its own pictures (/media/<id>) and never uses next/image, so Next's resizing address (/_next/image)
     is switched off: it answers 404. Left on, anyone could ask it to resize a store's largest picture over and over and
     use up the server's memory and disk. */
  images: { unoptimized: true },
  /* no "X-Powered-By: Next.js": it only tells a visitor what the server runs */
  poweredByHeader: false,
  /* Security headers on every page, file and API answer. Frames: SAMEORIGIN, not DENY, because the theme store shows a
     theme's preview in a frame from this same site (components/ThemePopup.tsx); no other site may frame Bastah.
     Permissions-Policy switches off what Bastah never uses (copying to the clipboard, which it does use, stays on;
     screen capture stays on for this site only: the designer's "Bug or idea" snaps the screen, and the browser asks first).
     Strict-Transport-Security: the live site is https only (http is sent on to https); browsers ignore it over http,
     so local development on http is not affected. No Content-Security-Policy yet: it can break pages (owner's decision). */
  /* old addresses of pages that are gone, so an old link, bookmark or notification still lands somewhere: Dukkan no longer
     sells or connects domains ("Store domain" became "Store link", and Diwan's domains queue became the stores list, which
     shows each store's link), and Diwan's "Plans and payments" became "Payments" (no plans or free trial). Not permanent,
     so the names stay free to use again. */
  async redirects() {
    return [
      { source: "/domain", destination: "/store-link", permanent: false },
      { source: "/diwan/domains", destination: "/diwan/shops", permanent: false },
      { source: "/diwan/plans", destination: "/diwan/payments", permanent: false },
      /* Coupons and Free delivery became one page, Discounts (13 Dec 2026): their old addresses open it (a coupon the
         dashboard search links to keeps its ?open=, Next passes the query on) */
      { source: "/marketing/coupons", destination: "/marketing/discounts", permanent: false },
      { source: "/marketing/free-delivery", destination: "/marketing/discounts", permanent: false },
      /* Addresses people and old tools guess. Permanent (301): there is no /login page, sign-in is a tab of /signup, and
         /index.html is the home page. */
      { source: "/login", destination: "/signup?tab=login", statusCode: 301 },
      { source: "/index.html", destination: "/", statusCode: 301 },
      /* the example store address written without its dash goes to its page (app/your-store). Both names are kept from
         stores for good (components/safe.ts), so this one is permanent
         (301). */
      { source: "/yourstore", destination: "/your-store", statusCode: 301 },
      /* Bastah's privacy policy and terms have no /en twin: each is one page in both languages (components/LegalPage.tsx).
         The English address people guess from the other /en pages opens it in English (?lang=en). Not permanent, so an
         English twin can still be added later. */
      { source: "/en/privacy", destination: "/privacy?lang=en", permanent: false },
      { source: "/en/terms", destination: "/terms?lang=en", permanent: false },
      /* Bastah's old Dukkan-named addresses (16 Dec 2026), kept for good: the campaign emails already sent link to
         /unsubscribe/dukkan?t=... (also in their List-Unsubscribe header) and saved links or notifications to /from-dukkan.
         Next passes the query (the signed ?t=) on. The emails' open-counting picture keeps its old address as a route of
         its own (app/api/public/dukkan-open), so a mail app gets the picture without a redirect. */
      { source: "/unsubscribe/dukkan", destination: "/unsubscribe/bastah", permanent: true },
      { source: "/from-dukkan", destination: "/from-bastah", permanent: true },
      { source: "/from-dukkan/:slug", destination: "/from-bastah/:slug", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), hid=(), bluetooth=(), midi=(), display-capture=(self), accelerometer=(), gyroscope=(), magnetometer=()",
          },
        ],
      },
      /* Dukkan's own pictures (theme screenshots, the demo stores' photos, payment logos, maps) were sent with
         max-age=0, so every page view asked for each again. Browsers keep them a day now and may use a copy up to a week
         old while they check for a newer one. Not "immutable": saved store designs point at /demo/... without a version,
         so a file changed in place must still reach visitors. Files only (a name with an extension): /themes, /themes/mine
         and /demo are pages too, and "/themes/:path*" gave them this day-long caching as well, so a browser could keep
         showing a page from before an update that asks for files the update removed ("This page couldn't load"). */
      ...["themes", "demo", "logos", "maps"].map((dir) => ({
        source: `/${dir}/:file(.+\\.\\w+)`,
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      })),
      /* The merchant dashboard, Diwan and the platform's other private screens tell search engines not to list them or
         follow their links (X-Robots-Tag works like a noindex meta tag, on every screen at once). robots.txt already asks
         crawlers to stay out (app/robots.ts, keep the two lists in step); this covers a crawler that arrives by a link.
         Exact names and their sub-pages only, so a store whose link merely starts the same way (/orders-shop) is untouched.
         Pages only, never files (a last part with an extension): the theme screenshots in /themes and the demo stores'
         photos in /demo are pictures of the public landing page, not private screens. */
      ...["diwan", "dashboard", "onboarding", "orders", "products", "reports", "settings", "design", "themes", "pages", "marketing",
        "delivery", "store-link", "support", "preview", "store", "demo", "from-bastah", "from-dukkan", "suspended", "unsubscribe", "invoice",
        /* the Wallet (and /wallet/objection under it) and the dashboard's Store design page, as in app/robots.ts */
        "wallet", "store-design"].flatMap((p) =>
        [`/${p}`, `/${p}/:path((?!.*\\.\\w+$).*)`].map((source) => ({ source, headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] })),
      ),
      /* Pages (and their in-app answers, ?_rsc=) are never kept by a cache in between. Next sends the pages it draws
         ahead of time (/, /dashboard, /signup, ...) with s-maxage=31536000: a CDN told to cache pages (Cloudflare's
         "Cache Everything") would then keep each one for a year, past every update, and visitors would get an old page
         that asks for files the new version no longer has. Pages drawn on each visit already say this; now all do.
         Not for Next's own files (/_next/), the API, stored pictures (/media/) or any file with an extension. */
      ...["/", "/:path((?!_next/|api/|media/)[^.]*)"].map((source) => ({
        source,
        headers: [{ key: "Cache-Control", value: "private, no-cache, no-store, max-age=0, must-revalidate" }],
      })),
    ];
  },
};

try {
  const buildTime = fs.readFileSync(new URL("./BUILD_TIME", import.meta.url), "utf-8").trim();
  console.log(`[build] built at ${buildTime}`);
} catch {
  console.log("[build] no BUILD_TIME file (local build)");
}

export default nextConfig;
