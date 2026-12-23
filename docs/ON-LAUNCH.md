# On launch: what to do when Bastah moves to its real domain

Bastah is not launched yet: the demo runs at dukkan-demo.afaneh.dev, which is not the final address. Everything below is
ready in the code but waits for launch, or needs someone with access to the server, Cloudflare or the domain.
Keep this list up to date: add an item whenever something is left "for launch".

## 1. Domain and server (whoever runs the server / Cloudflare)

- [x] **Settle the name**: Bastah («بسطة») (owner, 16 Dec 2026), which also ends the clash with dukkanjo.com.
- [x] **The domain**: Bastah's domain is **bastah.co**, already ours (owner, 20 Dec 2026; not bastah.store). The site
      and its texts say bastah.co and hello@bastah.co.
- [ ] **Set up bastah.co**: point it at the server (Cloudflare) so it opens the site. The dukkan.store notes below are
      from before the rename.
- [ ] **A working mailbox** on the final domain with SPF, DKIM and DMARC records, so Bastah's emails (Amazon SES, see below) aren't marked
      as spam and the support address really receives mail.
- [ ] **Send emails with Amazon SES instead of Resend** (owner, 18 Dec 2026). Today every email (codes, orders, receipts,
      campaigns, reminders) goes out through Resend (`RESEND_API_KEY`, server/email.ts). Before launch: open Amazon SES
      in a region near Jordan (for example eu-central-1), verify the sending domain there (its DKIM, SPF/MAIL FROM and
      DMARC records), ask AWS to move the account out of the sandbox (until then it only sends to verified addresses),
      and set up bounce and complaint notices so bad addresses stop being mailed. Then switch server/email.ts (and the
      other senders that call Resend) to SES, with the new keys in the production `.env` in place of `RESEND_API_KEY`,
      and send a test of each email before turning Resend off. Keep the campaign emails' own mail headers
      (`List-Unsubscribe` and `List-Unsubscribe-Post`, server/campaigns.ts `unsubHeaders`, server/merchantCampaigns.ts
      `marketingUnsubHeaders`) when switching: they give Gmail's and Yahoo's one-click "Unsubscribe", which they ask of
      bulk senders, and DKIM must sign them. Needs Zaid (server and DNS).
- [ ] **Move n8n off the main domain** (it answers on dukkan.store today, see below).

- [ ] **Set the site address**: `NEXT_PUBLIC_SITE_HOST=<final domain>` at build time (components/siteAddress.ts). It feeds
      metadataBase (canonical tags, share cards), robots.txt's Sitemap line, sitemap.xml, the JSON-LD and the store
      addresses shown to merchants.
- [ ] **Allow search engines**: `SEARCH_INDEXING=on` in the production environment only (app/robots.ts). Without it every
      copy of the site answers `Disallow: /`, which is what the demo does today. Never set it on the demo or a test server.
- [ ] **301 every demo address to its new home**: in Cloudflare, a Redirect Rule (or Bulk Redirect) from
      `dukkan-demo.afaneh.dev/*` to `https://<final domain>/${1}`, keeping the path and query, status 301. Then store
      links, product links (?p=) and shared cards keep working.
- [ ] **Always Use HTTPS**: Cloudflare > SSL/TLS > Edge Certificates > "Always Use HTTPS". Checked 3 Dec 2026:
      `http://dukkan-demo.afaneh.dev/` answers 200 over plain http, no redirect (the HSTS header only helps after a first
      https visit).
- [ ] **dukkan.store is broken**: checked 3 Dec 2026, http redirects to https, but the name points straight at a server
      (157.230.237.95, nginx) instead of through Cloudflare. That server shows a Cloudflare Origin certificate, which
      browsers don't trust, and serves an **n8n login page**. Fix: turn on the orange cloud (proxy) for dukkan.store in
      Cloudflare DNS, or give that nginx a real certificate and a server block for dukkan.store; and make sure n8n is not
      the default site of that nginx. The support email (hello@dukkan.store) uses this domain too.
- [ ] **favicon / manifest / share card** need nothing: they use relative addresses.

- [ ] **2-step codes by WhatsApp** (owner, 15 Dec 2026; server/whatsapp.ts). Until all three are set, WhatsApp is not
      offered and codes go by email:
      - Meta Business verification of Bastah's business, a WhatsApp Business account and a phone number on the WhatsApp
        Cloud API (a number not used in the normal WhatsApp app).
      - Create an **Authentication** template with a **copy-code** button, in two languages: Arabic (`ar`) and English
        (`en`, not en_US), with "Add security recommendation" on and "code expires in 10 minutes" (codes work 10
        minutes). Wait for Meta's approval of both.
      - In the production environment: `WHATSAPP_TOKEN` (a permanent system-user token with whatsapp_business_messaging),
        `WHATSAPP_PHONE_ID` (the number's Phone number ID, not the number) and `WHATSAPP_CODE_TEMPLATE` (the template's
        name).
      - Then turn on Diwan > Settings > "2-step codes by WhatsApp", and set "WhatsApp messages a day" (500 is a sample).
      - Add a payment method in Meta's WhatsApp Manager: authentication messages are charged per message.

## The production `.env` in one list (owner, 16 Dec 2026)

Values are never written in this file, in chat or in git: the owner or Zaid types them on the server only.

- [ ] **Already there, keep as they are:** `DATABASE_URL`, `DUKKAN_DATA_KEY`, `DIWAN_SETUP_KEY`, `RESEND_API_KEY`,
      `EMAIL_FROM`. Never rename or change `DUKKAN_DATA_KEY` for the Bastah name: it unlocks the customer details already
      saved, and a new name or value locks them for good.
      `EMAIL_FROM` keeps its address; its name part is what every inbox shows as the sender (the code has no fallback).
      Done 20 Dec 2026: the server's name part changed from Dukkan to Bastah (address unchanged, `.env` backed up first),
      and the example in docker-compose.yml says Bastah.
- [ ] **Connect with Instagram:** `META_APP_ID`, `META_APP_SECRET`, `META_LOGIN_CONFIG_ID` (the read-only configuration
      that asks for `instagram_basic` only). Details in "Instagram import" below.
- [ ] **Bastah's address:** `NEXT_PUBLIC_SITE_HOST` (`bastah.co`) once the domain opens the site.
- [ ] **Own domains:** `CUSTOM_DOMAIN_TARGET`, the address merchants point their www (or sub-name) CNAME at;
      `CUSTOM_DOMAIN_IP`, Bastah's public IPv4 address that a merchant's root domain's A record names (one, or several
      comma-separated); optional `CUSTOM_DOMAIN_IPV6` for an AAAA record. Details in "Custom domains".
- [ ] **WhatsApp codes:** `WHATSAPP_TOKEN` (permanent system-user token with whatsapp_business_messaging),
      `WHATSAPP_PHONE_ID` (the number's Phone number ID, not the number itself), `WHATSAPP_CODE_TEMPLATE` (the approved
      Authentication template's name, in `ar` and `en`). All three, or WhatsApp stays off and codes go by email. Then
      turn on Diwan > Settings > "2-step codes by WhatsApp". Full steps under section 1, "2-step codes by WhatsApp".
- [ ] **Never on the real server:** `DIWAN_DEV_LOGIN` (a shortcut for testing on a PC only).
- [ ] Restart the app after changing the `.env`: it is read only at start.

## 2. Files with the demo address written in them

- [x] public/llms.txt: the key links name bastah.co (owner, 20 Dec 2026).
- [x] The site-address fallback in the code (used when `NEXT_PUBLIC_SITE_HOST` is not set) is bastah.co (Zaid, #49).
- [x] public/opengraph-image.png: the card shows bastah.co (Zaid, #50).

## 3. Search engines (the owner's accounts)

- [ ] Google Search Console: add the final domain (DNS check), submit `https://<domain>/sitemap.xml`.
- [ ] Bing Webmaster Tools: import from Search Console, or add the site and submit the sitemap.
- [ ] Check the Rich Results test on the home page (Organization, FAQPage) and on one product address (`/<store>?p=<id>`).
- [ ] After a week: look at "Pages" in Search Console for 404s and "Duplicate without canonical".

- [ ] Analytics: choose a tool (privacy-friendly, no cookie banner needed if possible) and add it at launch.
- [ ] Free link and listing work (QA report section 07: directories, listings, profiles), then re-test what AI assistants
      answer about Bastah about a month after launch.

## 4. Content that waits for the owner

- [ ] Testimonials: the six reviews use the same first names as the sample orders (عمر ك.، ليلى أ.، سارة م.). Replace
      with real merchants (name, store, link) or remove the section before launch.
- [ ] Demo store name: the demo store is called متجر عطور (perfume store) but its theme shows clothing.
- [ ] Privacy policy and terms (/privacy, /terms) are a starting version: have them checked by a lawyer before launch.
      Open points in the privacy policy, for the owner and the lawyer to decide (components/legalContent.ts):
      - It says staff access is limited by role. Diwan has no roles today: every staff member can see and do
        everything. Change the sentence, or add roles.
      - It does not mention the shopper account: one account for each mobile number, shared by all stores on Bastah,
        made with the first order (name, email, birthday, gender), and its sign-in cookie (bastah-shopper).
      - It does not mention the Instagram connection: Bastah keeps the store's Instagram username, id and access key,
        and reads its posts through Meta. This is also the page given to Meta for the app.
      - It says the browser keeps a light or dark choice. That choice no longer exists.
- [ ] Staff-typed Diwan text that still says Dukkan (for example the "Store rules" page summary): staff fix it in
      Diwan > Pages, and check the other staff-written text on the live server (owner, 17 Dec 2026).

## Sign in with Google (owner, 16 Dec 2026)

- [ ] The «المتابعة باستخدام Google» button on sign-in/sign-up is shown but only says "coming soon" (components/SignupForm.tsx).
      Build Google sign-in (Google Cloud OAuth client, keys on the server from whoever runs it), with a Diwan on/off switch.

## Instagram import (owner, 16 Dec 2026)

- [ ] **What merchants see on Meta's permission screen** is the Meta app's own name and icon, never the owner's
      Facebook or Instagram profile. Before launch, in developers.facebook.com > the app > App settings > Basic: set
      Display name to «Bastah» / Bastah (today "Bastah Acc"), upload the Bastah app icon (1024×1024,
      `public/icon-512.png` scaled up or the brand kit's icon), and fill Privacy Policy URL, Terms of Service URL, User
      data deletion (the site's privacy page / a deletion instructions page) and Category. Rename the business portfolio
      from "Bastah Test" to the company's legal name too: business verification shows it.

- [x] Replace "paste an access token" with a "Connect with Instagram" button (Meta app with Instagram login, the server's
      app keys from whoever runs the server). It must ask the merchant for `instagram_basic` ONLY (profile and posts):
      never messages, comments, publishing or ads, so Bastah can never read a merchant's chats. A pasted token can carry
      more than that (Meta's template asks for messages too), another reason to drop pasting.
- [ ] "Connect with Instagram" is built (16 Dec 2026: `app/api/instagram/connect` and `/callback`,
      `server/instagramLogin.ts`, Unified login / Facebook Login for Business). For the live server (Zaid):
      - set the server's environment variables `META_APP_ID`, `META_APP_SECRET` (secret: never in git or a log) and
        `META_LOGIN_CONFIG_ID` (the configuration with `instagram_basic` only); `META_REDIRECT_BASE=https://<real domain>`
        only if the server can't be reached at `https://<NEXT_PUBLIC_SITE_HOST>` (without it the live server uses
        `https://<SITE_HOST>`). Missing any of the first three: the button shows switched off («غير متاح الآن»).
      - register `https://<real domain>/api/instagram/callback` (exactly that, https) in the Meta app's redirect URLs
        (Facebook Login for Business > Settings > Valid OAuth Redirect URIs, and the Instagram API setup's "Redirect URL"),
        and remove the `http://localhost:3001/...` test address there before launch.
- [ ] Meta business verification of Bastah's business portfolio, then App Review for `instagram_basic` (advanced access),
      so merchants who are not testers of the app can connect.
- [ ] Remove the guest Instagram button check (`app/api/instagram/guest`, `igGuestCall` in `app/api/instagram/guard.ts`,
      the guest parts of `components/InstagramImport.tsx`) together with "Continue without an account".

## Custom domains: «اربط نطاقك الخاص» (owner, 15-16 Dec 2026)

Built in the app: the Store link page's card (components/CustomDomainCard.tsx), its route (app/api/shop/domain), the DNS
check (server/customDomains.ts, DNS only, never HTTP), the table store_domains (server/schema.ts) and Diwan's switch
(Settings > "Connect your own domain", `custom_domains`). The main case is his root domain (owner, 16 Dec 2026): he
types example.com (www.example.com is kept as example.com) and adds at his registrar

| Type | Name | Value |
|---|---|---|
| A | @ | `CUSTOM_DOMAIN_IP` |
| AAAA | @ | `CUSTOM_DOMAIN_IPV6` (only when it is set) |
| CNAME | www | `CUSTOM_DOMAIN_TARGET` |

"@" passes when its CNAME names the target or every A/AAAA address it has is `CUSTOM_DOMAIN_IP`/`CUSTOM_DOMAIN_IPV6`
or one of the target's own addresses (a flattened CNAME/ALIAS at the root, e.g. Cloudflare); a leftover parking-page
address fails it. www passes the same way. "@" right = verified (first verified store wins; one row per store keeps
the root, www is worked out from it, so example.com and www.example.com can never be two stores'); "@" and www right
= "found". A sub-name (shop.example.com) still works on its own with `CNAME shop → <target>`. Both example.com and
www.example.com open the store: **the root is served and www.example.com is sent to it with a 301**
(`storeForHost()` gives the host to serve). Nothing serves a store at its domain yet. For whoever runs the server
(Zaid):

- [ ] **Pick the target and set `CUSTOM_DOMAIN_TARGET`** in the production environment (e.g. `stores.bastah.co`, a
      hostname in Bastah's Cloudflare zone, proxied, pointing at the app). Without it the app shows the placeholder
      `stores.bastah.co`, which does not exist yet. Changing it later means every connected merchant must change his
      record, so pick it once.
- [ ] **Set `CUSTOM_DOMAIN_IP`** (and `CUSTOM_DOMAIN_IPV6` if the server has a public IPv6 address): the fixed public
      address merchants' root domains point at with an A (AAAA) record; it must reach the same app/proxy as the target.
      Without it the card shows the placeholder `192.0.2.1` (an address kept for documentation, never a server's), and
      no root domain can pass the check. It must be a static address that stays: changing it means every merchant with
      a root domain must change his A record. Cloudflare for SaaS gives apex (A record) custom hostnames only on
      Enterprise; without it, this address is the server's own (or a load balancer's) IP and certificates are issued
      on it directly (next item).
- [ ] **Certificates and routing for merchants' hostnames**: Cloudflare for SaaS (SSL for SaaS) custom hostnames on that
      zone, fallback origin = the app, or an equivalent (Caddy on-demand TLS, etc.). For each domain in status "found"
      (`domainsToCertify()` in server/customDomains.ts; its `hosts` are every name that needs a certificate: a root
      domain **and its www name**, or a sub-name), create the custom hostname(s); when all of them are active,
      call `setDomainActive(domain, true)` (the merchant then sees «يعمل» / "Working"). When a row is removed or leaves
      "found"/"active" (merchant removed it, changed it, or a re-check found the record gone), delete the custom hostname
      and call `setDomainActive(domain, false)` if it was active. A small cron job or a Cloudflare webhook can do both.
- [ ] **Serve the store on its domain in middleware.ts**: at the top of `middleware()`, when the Host header is not the
      site's own (SITE_HOST, components/siteAddress.ts) nor localhost, ask a small internal route (like
      app/api/store-exists, since middleware can't reach the database) that calls `storeForHost(host)` from
      server/customDomains.ts. It gives `{ slug, host }` only for an active, verified domain of a store that is not
      suspended; when `host` differs from the visitor's Host (he opened www.example.com), answer 301 to
      `https://<host><same path>`. Then rewrite `/` to `/<slug>` (and `/?p=<id>` to `/<slug>?p=<id>`), and answer 404 for anything else
      that is not the store's own page, the store's APIs and `/_next`, `/media` files. Dashboard, Diwan and sign-in pages
      must never open on a merchant's domain (cookies are per host, so sessions don't carry over, which is right).
      Also: canonical tags and share links on that host should use the custom domain (app/[slug]/page.tsx metadata).
- [ ] **TLS for root + www (needs Zaid's server/proxy):** a root domain's visitors reach `CUSTOM_DOMAIN_IP` directly,
      not the Cloudflare target, so the server or its proxy must issue a certificate for both example.com and
      www.example.com itself (e.g. Caddy on-demand TLS / Traefik with Let's Encrypt HTTP-01, allowed only for hosts
      `storeForHost()` or `domainsToCertify()` knows, so nobody can make it request certificates for random names), or
      Cloudflare for SaaS Enterprise apex proxying. Nothing in Dockerfile, docker-compose, .github or deploy files was
      changed for this.
- [ ] **Decide: ownership proof.** Today a domain is the store's once its record (a root's A record, a sub-name's CNAME) points at Bastah's shared address and it is
      checked first. Someone could type another merchant's domain between that merchant adding the record and checking
      it. A per-store TXT record (`_bastah.<domain>` = a token) or Cloudflare's own hostname validation would close that.
- [ ] Later: buy a domain inside Bastah through Name.com (reseller account; owner, 15 Dec 2026).

- [ ] **Decide: the real plans.** /pricing shows sample plans and prices (9.99, 19.99 and 39.99 JOD a month, `components/site/pricingContent.ts`),
      made up on 22 Dec 2026. Set the real ones, build what limits a store by its plan, and make the FAQ page's cost answer match.

## 5. Later improvements (not needed for launch)

- [ ] Pages still missing from the QA launch checklist: help pages, one page per industry, one page per feature, one honest
      comparison page, and a public page per theme (today a theme is only a preview at /store?theme=, which robots.txt
      keeps closed). The pricing page exists since 22 Dec 2026 (below).

- [ ] English pages are rendered in the browser: /en is its own address with hreflang, but the server's first HTML is
      still drawn in Arabic and switched before the first paint. Drawing English on the server would help search engines
      that don't run JavaScript. Same for an English /en/signup.
- [ ] Store pages in a second language, and readable product addresses (/store/product-name instead of ?p=).

- [ ] Later, decided 17 Dec 2026 (owner): a "Messages" page in the dashboard for contact-form messages (they go to the bell
      and his email until then); a full cart page as one more "Cart design" choice; uploading video files (links only until
      storage is decided); ordering many kinds at once (when there are wholesale merchants); pre-orders; a country/currency
      picker (when stores can sell outside Jordan).
- [ ] Hide the "Continue without an account" button (kept for testing, owner decision 4 Dec) and make middleware ignore the `bastah-guest` (and old `dukkan-guest`) cookie (components/guest.ts), so signed-out visitors always go to sign-in.

## Orders and customer data (owner, 10 Dec 2026)

The privacy policy (components/legalContent.ts, "How long we keep it") now promises these. Build them before launch, and
check the periods with a lawyer under Jordan's Personal Data Protection Law (2023) and the tax rules for keeping records.

- [ ] **No order is deleted automatically.** The archive only hides delivered orders from the board.
- [ ] **Merchants can delete only cancelled or test orders that were never a sale by hand**, with a warning that it can't
      be undone. Delivered or paid orders, and any order that was ever a sale (even one cancelled later), can only be
      cancelled or archived, so a store's sales records and closed periods stay complete. Done on the Orders page: an
      order he added himself that was ever a sale has Delete switched off with «هذا الطلب دخل في مبيعاتك؛ ألغِه بدلًا من
      حذفه» (components/orderDeleteRule.ts everSale). Still to do: the server refusing a save of his orders that drops
      such an order (today only the page checks).
- [ ] **Erase customers' personal details 3 years after the order** (name, phone, address), and sooner when a customer
      asks. Keep the order's items, amounts and date so reports still add up.
- [ ] **Closing a store:** the merchant can download all their orders in one file first. We keep the data 90 days in case
      they come back, then delete it, except what the law requires us to keep. Tell them this before they close.

## Security test before launch (owner, 19 Dec 2026)
- [ ] **Outside attack test with OpenHack** (github.com/openhackai/openhack): one pentest of a test copy of Bastah before
      it goes live, to catch what code reviews can't see (server settings, live sign-in, checkout and payment pages).
      Needs: WSL with Ubuntu (no Windows build yet), Docker Desktop, and an OpenAI, Morph or OpenRouter key (paid per
      use; a Claude Code login only runs its code scan, not the pentest). Target: localhost or a staging copy with a
      test merchant and test store. Never the live site or anything on Railway without Zaid's OK: those servers are his.

## Subscription instead of a commission (owner, 22 Dec 2026)
- [ ] **Bastah takes no commission; merchants pay a fixed subscription.** The commission, its statement, its payments and
      the «اعترض» objection were removed. The old code is kept in the branch `archive-commission-2026-12-22`. A new database
      has none of its tables; one made before 22 Dec 2026 still holds them, unused, until it is reset. Still to decide and build: the price, how merchants pay it, any free
      time, and what happens when it isn't paid. Nothing charges merchants until then.
- [ ] **The terms say nothing about what Bastah charges.** The commission sections were taken out; the subscription needs
      its own section (price, renewal, non-payment, cancelling, refunds), checked by a lawyer.
- [ ] **Sales tax on the subscription and a Bastah tax invoice for each payment:** decide with the accountant.

## Website promises the app doesn't keep yet (checked 23 Dec 2026)
- [ ] **Build each one or change its words, in Arabic and English:** Visa and Apple Pay, the loyalty programme, instant
      digital delivery, serial number tracking, ad management, "within a day" (all in `components/siteContent.ts`) and
      "Expected by 6 PM" (`components/LiveCards.tsx`).
- [ ] **Customer sign-in:** the FAQ says "mobile number or email" (`components/site/faqContent.ts`, `components/site/paymentsContent.ts`,
      `components/siteContent.ts`), but the code goes only to
      the mobile.
- [ ] **Exporting coupons:** the Marketing page shows an "Export coupons" button (`components/site/marketingContent.ts`), but the
      Discounts page has no export.
- [ ] **"Payments and inventory in one report"** (`components/site/marketingContent.ts`): they are two separate reports and two
      separate report files.
- [ ] **Perfume size on the card:** the Perfumes page says each card shows "notes and size" (`components/site/industriesContent.ts`).
      The notes show (the product's short description, once "Short line under the name" is switched on in the designer); the size does not.
- [ ] **"Flat price per order" for Bastah Ship** («سعر ثابت لكل طلب»): each delivery speed has its own price since 22 Dec 2026
      (`components/site/faqContent.ts`, `components/site/shippingContent.ts`, `components/site/industriesContent.ts`, `components/siteContent.ts`).

## Return requests (owner, 22 Dec 2026)
- [ ] **Check the starting values** in Diwan > Settings > «طلبات الإرجاع»: customers can ask from every store, for 7 days
      after delivery, until a merchant chooses his own (platform setting `order_returns`).
- [ ] **Customers' emails must really go out:** a customer without an account opens his return from the link in the
      "delivered" email or with a code sent to his order's email.
- [ ] **Later:** exchanges, collecting the product with Bastah Ship, and codes by SMS for orders without an email.

## Stores' sales tax rates (owner, 19 Dec 2026)
- [ ] **Confirm the stores' sales tax (VAT) rates with the accountant.** Diwan > Settings > «نسب ضريبة المبيعات» holds the
      rates a store registered for sales tax picks for its products and the standard one (sample: 16% standard, with
      10, 8, 5, 4, 2, 1 and 0%; platform setting `sales_tax`). Prices are tax-included. Each order line keeps the rate it
      was sold at, so set them right before stores start selling.

## Closed months for reports (owner, 20 Dec 2026)
- [x] **Each month is worked out once and saved, then never worked out again.** On the 1st of a month the server saves
      the month that just ended: every Summary figure (sales, refunds, costs, profit, sales tax) and every
      report file's rows. Reports and the files read a closed month from what was saved, so a
      month already sent to an accountant or paid on can never move, even if a calculation later turns out wrong.
      Anything that happens afterwards (a refund, a cancel)
      goes into the month it happens in. The current month stays live and says it isn't closed yet.
- [x] **Report files by whole periods only:** a month, a quarter or a year (quarters and years are the saved months added
      together). Drop "last 7 days", "last 30 days" and custom ranges from the files; the dashboard keeps its live recent
      days. Chosen instead of a full money ledger: it removes the replaying of old months that every round of the money
      checks kept finding problems in (19-20 Dec 2026).
      Built 20 Dec 2026 (branch closed-months-2026-12-20): table `closed_months` (sealed), closed lazily the first time
      a request needs the month (no timer), `components/closedMonths.ts` + `server/closedMonths.ts`; the tour closes its
      months in the browser with the same function. Fix round 5 (20 Dec 2026): a month closes only 30 minutes after it
      ends; a change the closing did not see (saved after it, whatever its time) goes into a later month, never lost and
      never twice (each closed month saves what it saw: `closed_months.marks`).
- [ ] **Closed months: still open.** The first request after a long time can be
      slow (it closes every month back to the store's first); a quarter's or year's "same days last time" badges come
      from saved whole months, the open month's from live figures.

## Lamma's price on the website's Themes page (23 Dec 2026)
- [ ] **Say one price for the Lamma theme everywhere.** The website's Themes page says its price is still to be confirmed,
      while the theme store in the dashboard sells it for 39 JOD.
