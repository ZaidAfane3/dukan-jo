import { readCookie } from "@/components/legacyNames";
import { NextResponse, type NextRequest } from "next/server";
import { APP_PAGES, isStoreAddress, pageAccess, signInAddress } from "@/components/safe";
import { GUEST_COOKIE } from "@/components/guest";
import { LANG_COOKIE } from "@/server/lang";

/* A store's address is the site's address followed by its link name (app/[slug]). A link name no store has must answer
   "404 Not Found", but the page can't say so itself: the root app/loading.tsx starts sending the page (with 200) before
   the store is looked up. So, only for an address that could be a store link (one part, a link name, not one of the
   platform's own pages: safe.ts isStoreAddress), this asks first whether a shop has that link and gives the not-found
   page with a real 404 when there is no such store. A store Bastah suspended is no store to a visitor either: its "store
   unavailable" page is given with a 404 too. The question is a one-row check (app/api/store-exists), not the whole
   store: the page reads that once, right after. If the check can't be answered within 1.5 s the visit goes on as usual.

   A rewrite is fetched by Next from the server again when Next takes its address for another server's: that happens when
   the server listens on 127.0.0.1 (Next calls it "localhost" in here, and the two don't match). That second visit comes
   back here, and without a mark it would be sent round again and again (until a 30 s timeout and a 500). So the rewrite
   marks the request (PASSED), and a marked one goes straight on to the page, which shows "store not found" itself.
   A visitor sending the mark only skips the check: the page still shows the right thing.

   The rewrite's 404 alone is not kept: Next 16 sends the page it rewrites to with the page's own status (200), so a wrong
   link was a "soft 404" search engines could keep (QA SEO-009). So for a visitor's page load (GET or HEAD, not one of
   Next's in-page requests) the not-found page is asked of this server here, with the mark, and handed on with a 404:
   the same page, word for word (store not found, moved, or unavailable). Only when that can't be had in time is it the
   rewrite as before (the right page, with a 200). */
const PASSED = "x-dukkan-store-checked";

/* Names at the top of the site that are not a store's link (a dot, a capital, too short: "favicon.ico", "wp-login.php",
   ".env") also fall into app/[slug], which drew "store not found" with a 200 for them (QA SEO-012). They get the
   not-found page with a 404 too, but only when what this server answers for them is that page (HTML): a file the site
   really serves under such a name (app/icon.svg's /icon.svg) is passed on untouched. Next's own addresses ("_...") are
   left alone, and so are /robots.txt and /sitemap.xml: they are the site's own files for search engines (app/robots.ts,
   app/sitemap.ts), never a store page. */
const SITE_FILES = new Set(["robots.txt", "sitemap.xml"]);

/* Asks this server for the page at the visitor's address (marked PASSED, so it comes straight to the page): its HTML and
   its headers, to be handed on with another status. null when it is not an HTML page or it can't be had within the
   time. Encodings and lengths are dropped, since fetch has already unpacked the body. `asGet`: asked with GET even for a
   HEAD (the body is read here, never sent on for a HEAD). */
async function selfPage(req: NextRequest, base: string, asGet = false): Promise<{ status: number; html: string; headers: Headers } | null> {
  const headers = new Headers(req.headers);
  for (const h of ["host", "connection", "content-length", "accept-encoding"]) headers.delete(h);
  headers.set(PASSED, "1");
  try {
    const r = await fetch(new URL(`${req.nextUrl.pathname}${req.nextUrl.search}`, base), {
      method: asGet ? "GET" : req.method,
      headers,
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
    });
    if (!(r.headers.get("content-type") ?? "").toLowerCase().startsWith("text/html")) return null;
    const html = req.method === "HEAD" && !asGet ? "" : await r.text();
    const out = new Headers();
    r.headers.forEach((v, k) => {
      if (!/^(content-encoding|content-length|transfer-encoding|connection|keep-alive|x-middleware-)/i.test(k) && k.toLowerCase() !== "set-cookie") out.set(k, v);
    });
    for (const c of r.headers.getSetCookie()) out.append("set-cookie", c);
    out.set("Cache-Control", "no-store");
    return { status: r.status, html, headers: out };
  } catch {
    return null;
  }
}

/* The page at the visitor's address with a 404. null when it is not a not-found page in HTML or it can't be had within
   the time: the caller goes on as before. */
async function notFoundPage(req: NextRequest, base: string): Promise<NextResponse | null> {
  const p = await selfPage(req, base);
  if (!p || (p.status !== 200 && p.status !== 404)) return null;
  return new NextResponse(req.method === "HEAD" ? null : p.html, { status: 404, headers: p.headers });
}

/* A store's invoice opened from its customer's email (app/invoice). The page says itself why a link opens no invoice
   (components/InvoiceLink.tsx InvoiceGone, data-invoice-state), but it can't set its own status, so for a page load
   it is asked of this server here and handed on with the status that says it: 410 for a link that expired or an order
   cancelled or deleted, 404 for no such invoice (or invoice emails off in Diwan), 429 for too many opens, 503 when the
   server couldn't look just now, 200 for the invoice. Never kept by any cache (no-store, private), never listed by search engines. When the page can't be had in
   time it is drawn as usual (with a 200, the same words). The mark can't be forged by an order's words: React writes a
   quote inside text as &quot; (and as \" in its data), so only the attribute itself reads data-invoice-state="...". */
const INVOICE_STATUS: Record<string, number> = { expired: 410, gone: 410, missing: 404, off: 404, slow: 429, failed: 503 };
async function invoicePage(req: NextRequest): Promise<NextResponse> {
  const seal = (res: NextResponse) => {
    res.headers.set("Cache-Control", "no-store, private");
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    res.headers.set("Referrer-Policy", "no-referrer");
    return res;
  };
  if (!pageLoad(req)) return seal(NextResponse.next());
  const p = await selfPage(req, selfBase(req), true);
  if (!p || p.status !== 200) return seal(NextResponse.next());
  const state = /data-invoice-state="([a-z]+)"/.exec(p.html)?.[1];
  const status = state ? INVOICE_STATUS[state] ?? 404 : 200;
  return seal(new NextResponse(req.method === "HEAD" ? null : p.html, { status, headers: p.headers }));
}

/* The address of this same server, asked from inside: on the live site the public address goes out through Cloudflare
   and back, which can fail. The server listens on PORT (Dockerfile); in development the page's own address works. */
const selfBase = (req: NextRequest) => (process.env.NODE_ENV === "production" ? `http://127.0.0.1:${process.env.PORT || 3000}` : req.nextUrl.origin);

/* a visitor opening the page itself (an address typed, a link followed, a crawler), not Next's in-page requests for the
   next page's data (rsc), which the browser does not show as a page and which go on as before */
const pageLoad = (req: NextRequest) => (req.method === "GET" || req.method === "HEAD") && !req.headers.has("rsc") && !req.headers.has("next-router-prefetch");

/* the Diwan page asked for (path and query), handed to the console's layout so a signed-out visit can come back to it
   after signing in (/diwan/login?next=..., checked there by safeNext). Set here only, never taken from the visitor. */
export const DIWAN_PAGE = "x-diwan-page";

/* an address with a broken percent sign ("/%ff") can't be read: Next fails on it with a 500, so it is answered here */
function unreadable(pathname: string): boolean {
  try {
    decodeURIComponent(pathname);
    return false;
  } catch {
    return true;
  }
}

/* The page for such an address: no React page can be given for it (Next can't read the address to route it), so it is
   a small page of its own, drawn like the site's "page not found" (components/StoreNotice.tsx MissingPage) with the same
   colours (Bastah's purple tokens of app/globals.css written out, as this page can't read CSS variables), always light (Bastah has no dark mode), in Arabic then English (the visitor's language isn't known here). Nothing
   from the address is written into it. */
const BAD_LINK_PAGE = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>رابط غير صالح · بسطة | Link not valid · Bastah</title>
<style>
  :root { color-scheme: light; --page: #f5f4f6; --fg: #1f0433; --muted: #6a5c78; --primary: #6d33d6; --fill: #ae72ff; --fill-hover: #9f5ff5; --on-fill: #1f0433; --line: #d9d2df; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 64px 20px; background: var(--page); color: var(--fg); font-family: system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif; }
  main { width: 100%; max-width: 36rem; }
  .code { margin: 0; font-size: 72px; font-weight: 800; line-height: 1; letter-spacing: -0.02em; color: var(--primary); }
  section { margin-top: 40px; }
  section + section { margin-top: 32px; padding-top: 32px; border-top: 1px solid var(--line); }
  h1 { margin: 0; font-size: 28px; font-weight: 800; letter-spacing: -0.01em; opacity: 0.85; }
  p { margin: 16px 0 0; line-height: 1.6; color: var(--muted); }
  a { display: inline-flex; align-items: center; min-height: 44px; margin-top: 24px; padding: 0 24px; border-radius: 999px; background: var(--fill); color: var(--on-fill); font-size: 14px; font-weight: 700; text-decoration: none; }
  a:hover { background: var(--fill-hover); }
  a:focus-visible { outline: 2px solid var(--primary); outline-offset: 3px; }
</style>
</head>
<body>
<main>
  <p class="code">400</p>
  <section>
    <h1>هذا الرابط غير صالح</h1>
    <p>فيه رموز لا يمكن قراءتها. تحقّق من الرابط، أو ابدأ من الصفحة الرئيسية.</p>
    <a href="/">الصفحة الرئيسية لبسطة</a>
  </section>
  <section lang="en" dir="ltr">
    <h1>This link is not valid</h1>
    <p>It has characters that can't be read. Check the link, or start from the home page.</p>
    <a href="/">Bastah's home page</a>
  </section>
</main>
</body>
</html>
`;

/* The session cookies (server/auth.ts COOKIE for merchants, server/staff.ts STAFF_COOKIE for Diwan staff). Here only
   whether one is there is looked at, never whether it is still good: that takes the database. A cookie that ran out or
   was replaced lets the page open, and the page itself then sends the visitor to sign in (accounts.ts syncOnOpen). */
const MERCHANT_COOKIE = "bastah-session";
const STAFF_COOKIE = "bastah-diwan";
const hasCookie = (req: NextRequest, name: string) => !!readCookie(req.cookies, name);
/* "Continue without an account" was pressed in this browser (components/guest.ts): the dashboard pages and the tour open
   for him, with a store kept in his browser only. The mark only lets the page be sent: it is never a session, and every
   API still asks for a real one (it answers 401 to a guest). */
const isGuest = (req: NextRequest) => readCookie(req.cookies, GUEST_COOKIE) === "1";

/* A page of the merchant's dashboard (components/safe.ts pageAccess) opened with no session: it is sent to sign in at once
   (307), and comes back to the page asked for once signed in (?next=, the path and query). A guest (the sign-in page's
   "Continue without an account", kept for the team's testing) is let through instead: his dashboard is an empty store
   kept in his browser only, as it was for anyone before. The tour's start (/demo) goes to the sign-in form that leads
   into the tour (?next=demo), unless he is a guest. Diwan's starter template and theme designer, and their previews,
   need a staff session: anyone else (a merchant, a guest) gets the not-found page, so nothing points to Diwan. The answer is never kept by a cache: it depends on the
   visitor's cookie. */
function signInFirst(req: NextRequest): NextResponse | null {
  const path = req.nextUrl.pathname;
  let to: string | null = null;
  if (path === "/demo") {
    if (!hasCookie(req, MERCHANT_COOKIE) && !isGuest(req)) to = "/signup?next=demo";
  } else {
    const access = pageAccess(path, req.nextUrl.searchParams);
    if (access === "merchant" && !hasCookie(req, MERCHANT_COOKIE) && !isGuest(req)) to = signInAddress(`${path}${req.nextUrl.search}`.slice(0, 2000));
    /* a staff-only page opened by anyone else is a page that doesn't exist: the not-found page with a 404, never a word
       about Diwan or its sign-in (owner, 4 Dec). The address has no page of its own (two parts, no route), so Next draws
       app/not-found.tsx for it. */
    else if (access === "staff" && !hasCookie(req, STAFF_COOKIE)) {
      const res = NextResponse.rewrite(new URL("/_dukkan-none/_none", req.nextUrl), { status: 404 });
      res.headers.set("Cache-Control", "no-store");
      res.headers.set("X-Robots-Tag", "noindex, nofollow");
      return res;
    }
  }
  if (!to) return null;
  const res = NextResponse.redirect(new URL(to, req.nextUrl), 307);
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

export async function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (unreadable(path)) {
    if (/^\/api\//.test(path)) return NextResponse.json({ result: "invalid" }, { status: 400 });
    return new NextResponse(BAD_LINK_PAGE, { status: 400, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
  }
  const gate = signInFirst(req);
  if (gate) return gate;
  if (path.startsWith("/diwan/")) {
    const headers = new Headers(req.headers);
    headers.set(DIWAN_PAGE, `${path}${req.nextUrl.search}`.slice(0, 2000));
    return NextResponse.next({ request: { headers } });
  }
  if (req.headers.has(PASSED)) return NextResponse.next();
  if (path === "/invoice") return invoicePage(req);
  if (!isStoreAddress(path)) {
    const name = path.replace(/^\/+|\/+$/g, "");
    /* one part, not Next's own, a page being opened */
    if (!name || name.includes("/") || name.startsWith("_") || !pageLoad(req)) return NextResponse.next();
    const lower = name.toLowerCase();
    /* the platform's real pages (components/safe.ts APP_PAGES) and the site's files for search engines (SITE_FILES) go on */
    if (APP_PAGES.has(name) || SITE_FILES.has(lower)) return NextResponse.next();
    /* a real page typed with capitals (/Signup) is sent to its one address, so it is never a second copy of the page */
    if (APP_PAGES.has(lower)) {
      const to = req.nextUrl.clone();
      to.pathname = `/${lower}`;
      return NextResponse.redirect(to, 301);
    }
    /* Anything else here has no page of its own: a reserved name with no page (/blog, /help, /api, /marketing) or a file
       that doesn't exist (/.env, /wp-login.php). A file the site does serve under such a name is passed on, as
       notFoundPage only answers for an HTML page. */
    return (await notFoundPage(req, selfBase(req))) ?? NextResponse.next();
  }
  const slug = req.nextUrl.pathname.slice(1).toLowerCase();
  /* a page of the store in the address (?page=): asked with the same check, for a visitor's page load only (pages test
     #6, #10). Its old address (he changed it) is sent on to its address now with a 301, so a shared link keeps working;
     one that opens no page customers can see (deleted, hidden, never made) gets the store's own "not found" with a 404,
     kept out of search engines. */
  const pageAsked = pageLoad(req) ? (req.nextUrl.searchParams.get("page") ?? "").slice(0, 200) : "";
  /* the language the store is drawn in for this visitor, read as app/[slug] reads it (visitorLang): the address's ?lang=,
     else this browser's cookie, else Arabic. A page with no title in it is not in it (storefront/pageLanguage.ts): a 404. */
  const askedLang = req.nextUrl.searchParams.get("lang");
  const visitorLang = askedLang === "en" || askedLang === "ar" ? askedLang : req.cookies.get(LANG_COOKIE)?.value === "en" ? "en" : "ar";
  try {
    const base = selfBase(req);
    const r = await fetch(new URL(`/api/store-exists/${slug}${pageAsked ? `?page=${encodeURIComponent(pageAsked)}&lang=${visitorLang}` : ""}`, base), {
      method: "GET",
      headers: { accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(1500),
    });
    if (r.status === 404) {
      const page = pageLoad(req) ? await notFoundPage(req, base) : null;
      if (page) return page;
      const to = req.nextUrl.clone();
      to.pathname = `/${slug}`;
      const headers = new Headers(req.headers);
      headers.set(PASSED, "1");
      return NextResponse.rewrite(to, { status: 404, request: { headers } });
    }
    if (pageAsked && r.ok) {
      const j = (await r.json().catch(() => null)) as { page?: string; to?: unknown } | null;
      if (j?.page === "moved" && typeof j.to === "string" && j.to) {
        const to = req.nextUrl.clone();
        to.searchParams.set("page", j.to);
        const res = NextResponse.redirect(to, 301);
        res.headers.set("Cache-Control", "no-store");
        return res;
      }
      if (j?.page === "none") {
        const page = await notFoundPage(req, base);
        if (page) {
          page.headers.set("X-Robots-Tag", "noindex");
          return page;
        }
      }
    }
  } catch {
    /* the server is restarting, unreachable or slow: let the page decide */
  }
  return NextResponse.next();
}

/* only addresses with a single part, never inside /api/, /_next/ or /media/ ("/api" and "/media" themselves do come here,
   for their 404, and "/mediashop" is a store link like any other). Files and the platform's own pages are passed on by isStoreAddress above. Inside /api/ and
   /media/ only an address with a percent sign comes here, for the broken-percent check. Diwan's pages come here to hand
   on the page asked for (DIWAN_PAGE). The pages under the dashboard's own (/orders/invoices, /marketing/coupons, ...)
   come here too, for the sign-in check (signInFirst): keep the list in step with components/safe.ts DASHBOARD_PAGES.
   The files in public/ under such a name (the theme screenshots, /themes/lamma.webp) come here as well, as Next runs
   this before serving them: pageAccess lets anything with an extension through to everyone. */
export const config = {
  matcher: [
    "/((?!(?:api|_next|media)/)[^/]+)",
    "/(api|media)/(.*%.*)",
    "/diwan/:path+",
    "/(dashboard|delivery|design|from-bastah|from-dukkan|marketing|onboarding|orders|pages|preview|products|reports|settings|store|store-link|support|themes)/:path+",
  ],
};
