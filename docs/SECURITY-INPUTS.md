# Every input the server takes, and how each is checked

Security round of 17 Dec 2026 (branch cleanup-2026-12-17). Read with `docs/security-checklist.md` and
`docs/forms-and-uploads-notes.md`. The table at the bottom lists all 185 API routes; the sections above it cover the
inputs that are not API routes, and the checks every route shares.

## The checks every route shares

| Check | Where | What it does |
|---|---|---|
| Who is asking | `server/tickets.ts` `merchantRoute`, `server/documents.ts` `documentsRoute`, `app/api/instagram/guard.ts`, `server/staff.ts` `staffRoute`, `server/shoppers.ts` `currentShopper` | Signed in (401 otherwise), Diwan staff need the 2-step code and the route's permission (403). Merchant routes always use the session's own account id in every query (`account_id = $n`), never an id from the request, so one merchant can't reach another's orders, documents, tickets or campaigns. |
| Cross-site requests (CSRF) | `server/auth.ts` `sameOrigin` | Every request that changes something must carry an `Origin` that is Bastah's own https address (`SITE_HOST`), never compared with the Host header. All 120-odd changing routes have it (column "Origin" below). Session cookies are http-only, `SameSite=Lax` (Diwan's `Strict`), `Secure` on https. |
| Limits on tries | `server/auth.ts` `tooMany`, `tooManyAtStore`, `tooManyFor`, `reserveTry`, `signInTries` | Per visitor address, per store, per account or per mailbox, in memory (they start again after a deploy). Merchant routes share two ceilings per account in 10 minutes, 3000 reads and 600 changes (`accountBusy`), every Diwan route 900 per staff member; the merchant routes without it have a limit of their own, and only the session questions (`/api/auth/me`, `/api/auth/logout`) have none. |
| Body size | `server/auth.ts` `readJson` / `readJsonOr` / `readBytes` | Read piece by piece and dropped the moment it passes the route's limit (a missing or false Content-Length can't get past it). Not a JSON object: 400 "invalid"; too big: 413 "too-big". |
| Form shape (new) | `server/forms.ts` (zod) | Sign-in, sign-up, password reset, 2-step, Diwan sign-in, shopper sign-in, and every public store form: each field the right type and no longer than a real form sends, before anything else reads the body. Unknown extra fields are let through (the routes never read them), so an older open page is not refused. |
| Cleaning | `components/safe.ts` (`cleanLine`, `cleanLines`, `emailOf`, `safeUrl`, `safeColor`, `safeImage`, `safeStoredImage`, `cleanFileName`), `components/safeAccount.ts`, `components/safeOrder.ts`, `components/safeDesign.ts`, `components/records.ts` | Trims, cuts to the limit, removes control characters, `<` `>`, zero-width and direction-override characters; links only http(s); colours only `#rrggbb`; pictures only Bastah's own `/media/...` or picture data. Prices and stock are always recomputed from the store's saved catalog (`priceCart`), never taken from the request. |
| Database | every `pool.query` / `c.query` | Parameterized (`$1`, `$2` ...). Where SQL text is put together, the pieces are fixed text from the code (column lists, sort orders picked from a fixed table, `$n` placeholders, whole numbers already parsed); a search's `%` and `_` are made literal (`likeOf`). A sort name from the address is looked up only among the table's own keys (`components/ownValue.ts`, fixed in this round). |
| Errors | `server/auth.ts` `guarded`, the `try/catch` of the public store routes | Anything unexpected is written to the server log (method and path, never the body) and answered `{ result: "error" }` 503; text the database can't take answers 400 "invalid". The client turns every `result` word into its own Arabic and English sentence; no route sends an error's message or a stack trace. |
| Raw HTML | `dangerouslySetInnerHTML` is used only for fixed scripts (`app/layout.tsx`, `app/[slug]/StoreBootScript.tsx`), fixed icons, the QR plate (colour from a fixed list, logo address escaped) and JSON-LD (`components/jsonLd.tsx`, `<` written as `\u003c`). Emails escape every value (`server/emailLayout.ts` `escapeHtml`). Rich text is built element by element, never as an HTML string (`components/richText.tsx`). |

## Inputs that are not API routes

| Input | Checked by |
|---|---|
| `middleware.ts` (every page) | Reads only the path, the guest cookie and the store-exists answer; a broken `%` in an address gets its own small page; the Diwan "come back here" address is set here, never taken from the visitor. |
| `app/diwan/login` `?next=` | `components/diwan/safeNext.ts`: only a `/diwan/...` page on Bastah's own address; `//evil`, `/\evil`, `https://...`, control characters all go to `/diwan`. |
| `app/(merchant)/signup` `?next=` / `?tab=` | `components/safe.ts` `dashboardNext` (only Bastah's own dashboard pages). |
| `app/[slug]` `?p=`, `?category=` | Looked up in the store's own data; shown through React (escaped). |
| `app/invoice`, `app/unsubscribe`, `app/unsubscribe/bastah` `?t=` | Signed tokens, checked on the server; a wrong one shows the "link expired / not found" page. Opening an unsubscribe page changes nothing on the server (mail scanners open links); its own script then sends the one-click POST (owner, 19 Dec 2026). |
| Visitor address (`cf-connecting-ip`, `x-forwarded-for`) | `server/auth.ts` `visitorIp`: Cloudflare's header first, cut to 64 characters, IPv6 counted by its /64. Safe because the app port is only open on 127.0.0.1 and visitors come through the Cloudflare tunnel (docker-compose.yml). |
| Uploads: store pictures and video (`/api/media?kind=`) | `kind` from a fixed list; body read with the kind's byte limit; the type is read from the bytes (`components/safe.ts` `checkImageBytes`), never the name or declared type; pictures re-checked for size, completeness and dimensions; SVG never stored. |
| Uploads: documents | `server/documents.ts` `checkUpload`: base64 only, at most 5 MB, JPEG/PNG/WebP/PDF read from the bytes (SVG refused), hidden data removed (EXIF/GPS, PDF author). Served back with `nosniff`, a sandboxing CSP, and PDFs always downloaded. File names: `cleanFileName` (no folders, no markup). |
| Uploads: ticket pictures | `server/tickets.ts` `sniffBytes`, size limit `TICKET_PICTURE_BYTES`; served with `nosniff`. |
| Instagram sign-in callback | `app/api/instagram/callback`: the `state` must match this browser's one-time cookie and account; the code is cleaned before use. |
| Campaign open and click links | Signed tokens (`?t=`), at most 200 characters; a click only ever redirects to a page on Bastah's own address. |

## What this round added

1. `zod` as a dependency and `server/forms.ts`: 18 routes now check the shape of the body with a zod schema first
   (sign-in, sign-up, sign-up code, password reset request / verify / set, 2-step code, Diwan sign-in and code, shopper
   code and verify, store contact, newsletter, back-in-stock, coupon, cart, checkout, report a store). A failure gets
   the route's own "invalid" answer (with `fields` where the page reads them), so the pages need no change. The old
   checks all still run after it.
2. A real (small) bug: `?sort=constructor` (or `toString`, `__proto__`...) on Diwan's shop list, its CSV export and the
   ticket list found a value every object inherits and put a function's text into the SQL `ORDER BY`. The query failed
   and staff got a 503 instead of the list. Not an injection (the text isn't the attacker's), but fixed:
   `components/ownValue.ts` only reads the table's own keys.
3. `server/security.test.ts`: 156 tests that send malicious input to the schemas, the body reader, the origin check,
   the upload check, the cleaners, the Diwan return address and the JSON-LD writer.

## Left as it is (owner's decision or not needed)

- No Content-Security-Policy on pages yet (`next.config.mjs`, owner's earlier decision: it can break pages).
- Limits on tries are kept in the server's memory: right for one server; a second server would need them shared.
- A few cheap public reads have no limit of their own (`/api/health`, `/api/platform/settings`,
  `/api/platform/template`, `/api/store-exists/<link>`, campaign open/click): Cloudflare's limits cover them.
- Unknown extra fields in a form are ignored, not refused (the checklist said "reject"); refusing them would break a
  page left open from before an update.
- The other 162 routes keep their own hand-written checks (types, lengths, allowed values, ownership), listed in the
  table as "own". They were read for this round and nothing unsafe was found; they were not rewritten to zod, so their
  answers stay exactly the same.

## Every API route

Columns: who may call it; Origin = the cross-site check on changes; Limit = its own limit on tries and/or the
per-account or per-staff ceiling; Body = the largest JSON body it reads; Other = query string, URL part or cookie it
reads; Checks = zod schema first, or the route's own checks only. Generated from the code on 17 Dec 2026, checked against it again on 23 Dec 2026.

| Route | Methods | Who | Origin | Limit | Body | Other | Checks |
|---|---|---|---|---|---|---|---|
| `/api/abandoned-carts/auto/preview` | POST | merchant, own data | yes | own + account ceiling | JSON max 8_000 B | - | own |
| `/api/abandoned-carts/auto` | GET, PUT | merchant, own data | yes | own + account ceiling | JSON max 8_000 B | - | own |
| `/api/abandoned-carts` | GET | merchant, own data | read only | account ceiling | - | query | own |
| `/api/account/close` | GET, POST | merchant, own data | yes | own + account ceiling | JSON max 4_000 B | - | own |
| `/api/account/email` | GET, POST | merchant, own data | yes | own + account ceiling | JSON max 1_000 B | - | own |
| `/api/account/heard-about` | GET, POST | merchant, own data | yes | own + account ceiling | JSON max 2_000 B | - | own |
| `/api/account/password` | POST | merchant, own data | yes | own | JSON max 2_000 B | cookie | own |
| `/api/account/welcome-guide` | GET, POST | merchant, own data | yes | own + account ceiling | JSON max 200 B | - | own |
| `/api/account` | GET, PUT | merchant, own data | yes | own + account ceiling | JSON max 4_000 B | - | own |
| `/api/auth/login` | POST | anyone | yes | own | JSON max 2_000 B | cookie | zod + own |
| `/api/auth/logout` | POST | merchant, own data | yes | - | - | - | own |
| `/api/auth/me` | GET | merchant, own data | read only | - | - | - | own |
| `/api/auth/reset/request` | POST | anyone | yes | own | JSON max 1_000 B | - | zod + own |
| `/api/auth/reset/set` | POST | anyone | yes | own | JSON max 2_000 B | - | zod + own |
| `/api/auth/reset/verify` | POST | anyone | yes | own | JSON max 1_000 B | - | zod + own |
| `/api/auth/signup/code` | GET, POST | sign-in in progress | yes | own | JSON max 1_000 B | - | zod + own |
| `/api/auth/signup` | POST | anyone | yes | own | JSON max 4_000 B | - | zod + own |
| `/api/auth/totp/disable` | POST | merchant, own data | yes | own | JSON max 1_000 B | - | own |
| `/api/auth/totp` | POST | sign-in in progress | yes | own | JSON max 500 B | - | zod + own |
| `/api/auth/totp/setup` | GET, POST | merchant, own data | yes | own + account ceiling | JSON max 500 B | - | own |
| `/api/badges` | GET, POST | merchant, own data | yes | account ceiling | JSON max 200 B | - | own |
| `/api/campaigns/[id]` | GET, PUT, DELETE | merchant, own data | yes | account ceiling | JSON max 128_000 B | URL part | own |
| `/api/campaigns/[id]/send` | POST | merchant, own data | yes | account ceiling | JSON max 64_000 B | URL part | own |
| `/api/campaigns/audience` | GET | merchant, own data | read only | own + account ceiling | - | query | own |
| `/api/campaigns` | GET, POST | merchant, own data | yes | account ceiling | JSON max 64_000 B | query | own |
| `/api/campaigns/test` | POST | merchant, own data | yes | account ceiling | JSON max 64_000 B | - | own |
| `/api/closed-months` | GET | merchant, own data | read only | account ceiling | - | query | own |
| `/api/diwan/account/email` | GET, POST | staff | yes | own + staff ceiling | JSON max 1_000 B, staff password again | - | own |
| `/api/diwan/activity` | GET | staff (audit.read) | read only | staff ceiling | - | query | own |
| `/api/diwan/announcements/[id]` | PUT, PATCH, DELETE | staff (announce) | yes | staff ceiling | JSON max 100_000 / 500 B | URL part | own |
| `/api/diwan/announcements` | GET, POST | staff (announce) | yes | staff ceiling | JSON max 50_000 B | query | own |
| `/api/diwan/announcements/shops` | GET | staff (announce) | read only | staff ceiling | - | query | own |
| `/api/diwan/auth/code` | POST | sign-in in progress | yes | own | JSON max 2_000 B | - | zod + own |
| `/api/diwan/auth/devices` | POST | staff | yes | staff ceiling | - | - | own |
| `/api/diwan/auth/login` | POST | anyone | yes | own | JSON max 2_000 B | cookie | zod + own |
| `/api/diwan/auth/logout` | POST | staff | yes | - | - | - | own |
| `/api/diwan/auth/me` | GET | staff | read only | - | - | - | own |
| `/api/diwan/badges` | GET, POST | staff | yes | staff ceiling | JSON max 200 B | - | own |
| `/api/diwan/campaigns/[id]` | GET | staff (shops.read) | read only | staff ceiling | - | URL part | own |
| `/api/diwan/campaigns/[id]/stop` | POST | staff (shops.status) | yes | staff ceiling | - | URL part | own |
| `/api/diwan/campaigns` | GET | staff (shops.read) | read only | staff ceiling | - | query | own |
| `/api/diwan/complaints/[id]` | PATCH | staff (complaints) | yes | staff ceiling | JSON max 20_000 B | URL part | own |
| `/api/diwan/complaints` | GET, POST | staff (complaints) | yes | staff ceiling | JSON max 6_000 B | query | own |
| `/api/diwan/documents/[id]/file` | GET | staff (documents) | read only | staff ceiling | - | URL part | own |
| `/api/diwan/documents/[id]` | POST | staff (documents) | yes | staff ceiling | JSON max 4_000 B | URL part | own |
| `/api/diwan/documents` | GET | staff (documents) | read only | staff ceiling | - | query | own |
| `/api/diwan/feedback` | GET | staff (tickets) | read only | staff ceiling | - | query | own |
| `/api/diwan/funnel` | GET | staff (shops.read) | read only | staff ceiling | - | query | own |
| `/api/diwan/marketplace/developers/[id]` | PATCH | staff (marketplace) | yes | staff ceiling | JSON max 8_000 B | URL part | own |
| `/api/diwan/marketplace/developers` | POST | staff (marketplace) | yes | staff ceiling | JSON max 4_000 B | - | own |
| `/api/diwan/marketplace/items/[id]` | PATCH | staff (marketplace) | yes | staff ceiling | JSON max 12_000 B | URL part | own |
| `/api/diwan/marketplace/items` | POST | staff (marketplace) | yes | staff ceiling | JSON max 6_000 B | - | own |
| `/api/diwan/marketplace` | GET | staff (marketplace) | read only | staff ceiling | - | - | own |
| `/api/diwan/media` | GET, DELETE | staff (shops.status) | yes | staff ceiling | JSON max 4_000 B, staff password again | query | own |
| `/api/diwan/media` | POST | staff | yes | staff ceiling, own | bytes, capped | query | own |
| `/api/diwan/merchant-campaigns/[id]` | GET, PUT, DELETE | staff (announce) | yes | staff ceiling | JSON max 200_000 B | URL part | own |
| `/api/diwan/merchant-campaigns/[id]/send` | POST | staff (announce) | yes | staff ceiling | JSON max 100_000 B | URL part | own |
| `/api/diwan/merchant-campaigns/[id]/stop` | POST | staff (announce) | yes | staff ceiling | - | URL part | own |
| `/api/diwan/merchant-campaigns/count` | POST | staff (announce) | yes | staff ceiling | JSON max 2_000 B | - | own |
| `/api/diwan/merchant-campaigns` | GET, POST | staff (announce) | yes | staff ceiling | JSON max 100_000 B | query | own |
| `/api/diwan/merchant-campaigns/test` | POST | staff (announce) | yes | staff ceiling | JSON max 100_000 B | - | own |
| `/api/diwan/merchant-campaigns/unsub-page` | GET, PUT | staff (announce) | yes | staff ceiling | JSON max 20_000 B | - | own |
| `/api/diwan/merchant-log` | GET | staff (shops.read) | read only | staff ceiling | - | query | own |
| `/api/diwan/overview` | GET | staff (shops.read) | read only | staff ceiling | - | query | own |
| `/api/diwan/pages/[id]` | PATCH, DELETE | staff (announce) | yes | staff ceiling | JSON max 120_000 B | URL part | own |
| `/api/diwan/pages` | GET, POST | staff (announce) | yes | staff ceiling | JSON max 120_000 B | - | own |
| `/api/diwan/payment-methods` | GET | staff (settings) | read only | staff ceiling | - | query | own |
| `/api/diwan/payments/[id]` | GET, PATCH | staff (billing) | yes | staff ceiling | JSON max 4_000 B, staff password again | URL part | own |
| `/api/diwan/payments` | GET, POST | staff (billing) | yes | own + staff ceiling | JSON max 1_000 B, staff password again | query | own |
| `/api/diwan/plans` | GET | staff (billing) | read only | staff ceiling | - | query | own |
| `/api/diwan/popups/[id]` | PATCH, DELETE | staff (announce) | yes | staff ceiling | JSON max 700_000 B | URL part | own |
| `/api/diwan/popups` | GET, POST | staff (announce) | yes | staff ceiling | JSON max 700_000 B | query | own |
| `/api/diwan/settings` | GET, PUT | staff (settings) | yes | staff ceiling | JSON max 200_000 B | - | own |
| `/api/diwan/settings/template` | GET, PUT, DELETE | staff (settings) | yes | staff ceiling | JSON max 6_000_000 B | - | own |
| `/api/diwan/settings/unlock` | POST, DELETE | staff (settings) | yes | staff ceiling | JSON max 1_000 B | - | own |
| `/api/diwan/setup` | GET, POST | anyone | yes | own | JSON max 2_000 B | - | own |
| `/api/diwan/ship/orders/[id]` | PATCH | staff (ship.orders) | yes | staff ceiling | JSON max 2_000 B | URL part | own |
| `/api/diwan/ship/orders` | GET | staff (ship.orders) | read only | staff ceiling | - | query | own |
| `/api/diwan/ship` | GET | staff (settings) | read only | staff ceiling | - | query | own |
| `/api/diwan/ship/stores` | GET | staff (shops.read) | read only | staff ceiling | - | query | own |
| `/api/diwan/shops/[id]/contacts` | POST | staff (shops.read) | yes | own + staff ceiling | JSON max 4_000 B, staff password again | URL part | own |
| `/api/diwan/shops/[id]/notes` | GET, POST | staff (shops.read) | yes | staff ceiling | JSON max 4_000 B | query, URL part | own |
| `/api/diwan/shops/[id]/payments` | POST | staff (billing) | yes | staff ceiling | JSON max 4_000 B, staff password again | URL part | own |
| `/api/diwan/shops/[id]/plan` | POST | staff (billing) | yes | staff ceiling | JSON max 4_000 B, staff password again | URL part | own |
| `/api/diwan/shops/[id]` | GET | staff (shops.read) | read only | staff ceiling | - | URL part | own |
| `/api/diwan/shops/[id]/status` | POST | staff (shops.status) | yes | staff ceiling | JSON max 4_000 B, staff password again | URL part | own |
| `/api/diwan/shops/[id]/totp` | POST | staff (shops.status) | yes | staff ceiling | JSON max 4_000 B, staff password again | URL part | own |
| `/api/diwan/shops/export` | POST | staff (shops.export) | yes | own + staff ceiling | JSON max 1_000 B, staff password again | query | own |
| `/api/diwan/shops` | GET | staff (shops.read) | read only | staff ceiling | - | query | own |
| `/api/diwan/staff/[id]` | PATCH | staff (staff) | yes | staff ceiling | JSON max 2_000 B, staff password again | URL part | own |
| `/api/diwan/staff` | GET, POST | staff (staff) | yes | staff ceiling | JSON max 2_000 B, staff password again | - | own |
| `/api/diwan/themes/[id]/design` | GET, PUT | staff (marketplace) | yes | staff ceiling | JSON max 6_000_000 B | URL part | own |
| `/api/diwan/themes/[id]` | PATCH, DELETE | staff (marketplace) | yes | staff ceiling | JSON max 40_000 B | URL part | own |
| `/api/diwan/themes` | GET, POST | staff (marketplace) | yes | staff ceiling | JSON max 6_000_000 B | - | own |
| `/api/diwan/tickets/[number]/events` | GET | staff (tickets) | read only | staff ceiling | - | URL part, cookie | own |
| `/api/diwan/tickets/[number]/pictures/[id]` | GET | staff (tickets) | read only | staff ceiling | - | URL part | own |
| `/api/diwan/tickets/[number]/reply` | POST | staff (tickets) | yes | staff ceiling | JSON max 11_000_000 B | URL part | own |
| `/api/diwan/tickets/[number]` | GET, PATCH | staff (tickets) | yes | staff ceiling | JSON max 2000 B | URL part | own |
| `/api/diwan/tickets/canned` | GET, PUT | staff (tickets) | yes | staff ceiling | JSON max 600_000 B | - | own |
| `/api/diwan/tickets/events` | GET | staff (tickets) | read only | staff ceiling | - | cookie | own |
| `/api/diwan/tickets` | GET | staff (tickets) | read only | staff ceiling | - | query | own |
| `/api/documents/[id]/file` | GET | merchant, own data | read only | account ceiling | - | URL part | own |
| `/api/documents/[id]/restore` | POST | merchant, own data | yes | account ceiling | - | URL part | own |
| `/api/documents/[id]` | POST, DELETE | merchant, own data | yes | account ceiling | - | URL part | own |
| `/api/documents` | GET, POST, PUT | merchant, own data | yes | own + account ceiling | JSON max file (5 MB as base64) / 2_000 B | - | own |
| `/api/documents/send` | POST | merchant, own data | yes | own + account ceiling | JSON max 4_000 B | - | own |
| `/api/dukkan-pages/[slug]` | GET | merchant, own data | read only | account ceiling | - | URL part | own |
| `/api/dukkan-pages` | GET | merchant, own data | read only | account ceiling | - | - | own |
| `/api/health` | GET | anyone | read only | - | - | - | own |
| `/api/instagram/callback` | GET (saves the link) | merchant, own data | state cookie (Meta's redirect) | own | - | query, cookie | own |
| `/api/instagram/connect` | GET | merchant, own data | read only | own | - | query | own |
| `/api/instagram/guest` | GET | guest preview | read only | own | - | cookie | own |
| `/api/instagram/import` | POST | merchant, own data | yes | own | JSON max 64_000 B | - | own |
| `/api/instagram/posts` | GET | merchant, own data | read only | own | - | query | own |
| `/api/instagram` | GET, DELETE | merchant, own data | yes | own | - | - | own |
| `/api/media` | POST | merchant, own data | yes | own | bytes, capped | query | own |
| `/api/notification-prefs` | GET, PUT | merchant, own data | yes | own + account ceiling | JSON max 2_000 B | - | own |
| `/api/notifications/read` | POST | merchant, own data | yes | account ceiling | JSON max 5000 B | - | own |
| `/api/notifications` | GET | merchant, own data | read only | account ceiling | - | - | own |
| `/api/notifications/[id]` | GET | merchant, own contact message only | read only | account ceiling | - | - | own; visitor email masked |
| `/api/notifications/[id]/reply` | POST | merchant, own contact message only | yes | own + account ceiling | JSON max 12_000 B | URL part | own |
| `/api/order-notices` | GET, PUT | merchant, own data | yes | own + account ceiling | JSON max 16_000 B | - | own |
| `/api/orders/[id]/paid` | POST | merchant, own data | yes | account ceiling | - | URL part | own |
| `/api/orders/[id]/email` | POST | merchant, own data | yes | own + account ceiling | JSON max 12_000 B | URL part | own |
| `/api/orders/[id]` | GET, PATCH | merchant, own data | yes | account ceiling | JSON max 1_000 B | URL part, `status` | own |
| `/api/orders/archive` | GET, POST, PUT | merchant, own data | yes | account ceiling | JSON max 20_000 / 1_000 B | - | own |
| `/api/orders` | GET | merchant, own data | read only | account ceiling | - | query | own |
| `/api/returns` | GET, PUT, POST | merchant, own data | yes | account ceiling | JSON max 400_000 / 40_000 B | query | own |
| `/api/returns/order` | GET | merchant, own data | read only | account ceiling | - | query | own |
| `/api/returns/[id]` | POST | merchant, own data | yes | account ceiling | JSON max 20_000 B | URL part | own |
| `/api/returns/photos/[id]` | GET | merchant, own data | read only | account ceiling | - | URL part | own |
| `/api/plan` | GET | merchant, own data | read only | account ceiling | - | - | own |
| `/api/platform/settings` | GET | anyone | read only | - | - | - | own |
| `/api/platform/template` | GET | anyone | read only | - | - | - | own |
| `/api/popups/[id]` | POST | merchant, own data | yes | account ceiling | JSON max 200 B | URL part | own |
| `/api/popups` | GET | merchant, own data | read only | account ceiling | - | query | own |
| `/api/prefs/lang` | POST | merchant, own data | yes | own | JSON max 200 B | - | own |
| `/api/public/bastah-open` | GET | anyone | read only | own | - | query | own |
| `/api/public/campaigns/click` | GET | anyone | read only | - | - | query | own |
| `/api/public/campaigns/open` | GET | anyone | read only | - | - | query | own |
| `/api/public/dukkan-open` | GET (as bastah-open) | anyone | read only | - | - | - | own |
| `/api/public/dukkan-unsubscribe` | GET, POST | anyone | page JSON: yes; one-click form: no (RFC 8058, from mail services; the signed `?t=` is the proof) | own (page 30 / 10 min per visitor; one-click 600 / 10 min per visitor and 10 / 10 min per link) | JSON max 1_000 B; form max 2_000 B (`server/oneClick.ts`) | query | own |
| `/api/public/store/[slug]/back-in-stock` | POST | anyone | yes | own | JSON max 600 B | URL part | zod + own |
| `/api/public/store/[slug]/cart` | POST | anyone | yes | own | JSON max 8_000 B | URL part | zod + own |
| `/api/public/store/[slug]/contact` | POST | anyone | yes | own | JSON max 6000 B | URL part | zod + own |
| `/api/public/store/[slug]/coupon` | POST | anyone | yes | own | JSON max 500 B | URL part | zod + own |
| `/api/public/store/[slug]/newsletter` | POST | anyone | yes | own | JSON max 600 B | URL part | zod + own |
| `/api/public/store/[slug]/orders` | POST | anyone | yes | own | JSON max 16_000 B | URL part | zod + own |
| `/api/public/return` | POST | anyone, with the order's link | yes | own | JSON max 1_000 B | - | zod + own |
| `/api/public/store/[slug]/return/code` | POST | anyone | yes | own | JSON max 1_000 B | URL part | zod + own |
| `/api/public/store/[slug]/return/verify` | POST | anyone, with the emailed code | yes | own | JSON max 1_000 B | URL part | zod + own |
| `/api/public/store/[slug]/return/open` | POST | the order's link or its signed-in customer | yes | own | JSON max 1_000 B | URL part | zod + own |
| `/api/public/store/[slug]/return` | POST | the order's link or its signed-in customer | yes | own | JSON max about 10 MB (3 photos) | URL part | zod + own |
| `/api/public/store/[slug]` | GET | anyone | read only | own | - | URL part | own |
| `/api/public/store/[slug]/visit` | POST | anyone | yes | own | JSON max 400 B | URL part, cookie | own |
| `/api/public/unsubscribe` | GET, POST | anyone | page JSON: yes; one-click form: no (RFC 8058, from mail services; the signed `?t=` is the proof) | own (page 30 / 10 min per visitor; one-click 600 / 10 min per visitor and 10 / 10 min per link) | JSON max 1_000 B; form max 2_000 B (`server/oneClick.ts`) | query | own |
| `/api/shop/domain` | GET, PUT, POST, DELETE | merchant, own data | yes | own | JSON max 2_000 B | - | own |
| `/api/shop/opened` | POST | merchant, own data | yes | account ceiling | - | - | own |
| `/api/shop/slug` | GET | merchant, own data | read only | own | - | query | own |
| `/api/shopper/code` | POST | anyone | yes | own | JSON max 1_000 B | - | zod + own |
| `/api/shopper/delete` | POST | shopper, own data | yes | own | JSON max 200 B | - | own |
| `/api/shopper/logout` | POST | anyone | yes | - | - | - | own |
| `/api/shopper/me` | GET | shopper, own data | read only | own | - | - | own |
| `/api/shopper/orders` | GET | shopper, own data | read only | own | - | - | own |
| `/api/shopper/profile` | GET, POST | shopper, own data | yes | own | JSON max 2_000 B | - | own |
| `/api/shopper/promo` | POST | shopper, own data | yes | own | JSON max 200 B | - | own |
| `/api/shopper/rating` | POST | shopper, own data | yes | own | JSON max 4_000 B | - | own |
| `/api/shopper/verify` | POST | anyone | yes | own | JSON max 1_000 B | - | zod + own |
| `/api/stock-history` | GET | merchant, own data | read only | account ceiling | - | query | own |
| `/api/store-exists/[slug]` | GET | anyone | read only | - | - | URL part | own |
| `/api/store-ratings` | GET | merchant, own data | read only | account ceiling | - | - | own |
| `/api/store-reports` | POST | anyone | yes | own | JSON max 6_000 B | - | zod + own |
| `/api/store-signups/back-in-stock` | POST, DELETE | merchant, own data | yes | own + account ceiling | JSON max 300 B | - | own |
| `/api/store-signups` | GET | merchant, own data | read only | account ceiling | - | query | own |
| `/api/store/change/[kind]/[id]` | POST | merchant, own data | yes | own | JSON max 256_000 B, 2_000_000 B for a list, 8_000_000 B for the design | URL part | own (`readOp`: each change field by field) |
| `/api/store/kinds` | GET | merchant, own data | read only | own | - | query | own |
| `/api/themes/access` | GET | merchant, own data | read only | account ceiling | - | - | own |
| `/api/themes/catalog` | GET | merchant, own data | read only | account ceiling | - | - | own |
| `/api/themes/purchase` | POST | merchant, own data | yes | own | JSON max 1_000 B | - | own |
| `/api/tickets/[number]/events` | GET | merchant, own data | read only | account ceiling | - | URL part | own |
| `/api/tickets/[number]/pictures/[id]` | GET | merchant, own data | read only | account ceiling | - | URL part | own |
| `/api/tickets/[number]/reply` | POST | merchant, own data | yes | own + account ceiling | JSON max 11_000_000 B | URL part | own |
| `/api/tickets/[number]` | GET, PATCH | merchant, own data | yes | account ceiling | JSON max 1000 B | URL part | own |
| `/api/tickets/events` | GET | merchant, own data | read only | account ceiling | - | - | own |
| `/api/tickets` | GET, POST | merchant, own data | yes | own + account ceiling | JSON max 11_000_000 B | - | own |
| `/api/visits` | GET | merchant, own data | read only | account ceiling | - | - | own |
| `/api/wallet` | GET | merchant, own data | read only | account ceiling | - | query | own |
| `/media/[id]` | GET, HEAD | anyone | read only | own | - | query, URL part | own |
