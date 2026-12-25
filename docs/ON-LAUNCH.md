# On launch: what is left before Bastah opens to everyone

Bastah is not launched yet. The site already runs at https://bastah.co (closed to search engines until launch). Below is
only what is still to do: finished items were checked and removed on 24 Dec 2026.
Keep this list up to date: add an item whenever something is left "for launch", and delete it once it is done.

## 1. Domain and server (whoever runs the server / Cloudflare)

- [ ] **A working mailbox** on bastah.co (hello@bastah.co, already shown on the site; checked 24 Dec 2026: no mail records yet) with SPF, DKIM and DMARC records, so Bastah's emails (Amazon SES, see below) aren't marked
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

- [ ] **Allow search engines** at launch: `SEARCH_INDEXING=on` in the server's `.env` (app/robots.ts). Until then
      https://bastah.co answers `Disallow: /`. It must also be added to docker-compose.yml's app `environment` first
      (Zaid): without that the value in `.env` never reaches the app. Never set it on a test server.
- [ ] **Always Use HTTPS**: Cloudflare > SSL/TLS > Edge Certificates > "Always Use HTTPS". Checked 24 Dec 2026:
      `http://bastah.co/` answers 200 over plain http, no redirect (the HSTS header only helps after a first https
      visit).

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
A new setting must also be named under the app's `environment` in docker-compose.yml (Zaid), or it never reaches the app.
None of `DATABASE_MUST_HAVE_DATA`, `SEARCH_INDEXING`, `META_*`, `WHATSAPP_*` and `CUSTOM_DOMAIN_*` is there yet (checked 24 Dec 2026).

- [ ] **Already there, keep as they are:** `DATABASE_URL`, `DUKKAN_DATA_KEY`, `RESEND_API_KEY`, `EMAIL_FROM`. Never rename or change `DUKKAN_DATA_KEY` for the Bastah name: it unlocks the customer details already
      saved, and a new name or value locks them for good.
      `EMAIL_FROM` keeps its address until the move to Amazon SES; its name part is what every inbox shows as the sender.
- [ ] **`DIWAN_SETUP_KEY`: take it out** once the first Diwan owner has signed in. It is only for making that owner, and on
      an empty database it would let whoever has it make one again.
- [ ] **`DATABASE_MUST_HAVE_DATA=on`** once the first real store exists: a server whose database comes up empty then
      stays closed instead of opening as a new Bastah (docs/restore.md, with the line docker-compose.yml needs).
- [ ] **Connect with Instagram:** `META_APP_ID`, `META_APP_SECRET`, `META_LOGIN_CONFIG_ID` (the read-only configuration
      that asks for `instagram_basic` only). Details in "Instagram import" below.
- [ ] **Own domains:** `CUSTOM_DOMAIN_TARGET`, the address merchants point their www (or sub-name) CNAME at;
      `CUSTOM_DOMAIN_IP`, Bastah's public IPv4 address that a merchant's root domain's A record names (one, or several
      comma-separated); optional `CUSTOM_DOMAIN_IPV6` for an AAAA record. Details in "Custom domains".
- [ ] **WhatsApp codes:** `WHATSAPP_TOKEN` (permanent system-user token with whatsapp_business_messaging),
      `WHATSAPP_PHONE_ID` (the number's Phone number ID, not the number itself), `WHATSAPP_CODE_TEMPLATE` (the approved
      Authentication template's name, in `ar` and `en`). All three, or WhatsApp stays off and codes go by email. Then
      turn on Diwan > Settings > "2-step codes by WhatsApp". Full steps under section 1, "2-step codes by WhatsApp".
- [ ] **Never on the real server:** `DIWAN_DEV_LOGIN` (a shortcut for testing on a PC only).
- [ ] After changing the `.env`, run `docker compose up -d` (it makes the app's container again): a plain restart keeps
      the old values.

## 2. Search engines (the owner's accounts)

- [ ] Google Search Console: add bastah.co (DNS check), submit `https://bastah.co/sitemap.xml`.
- [ ] Bing Webmaster Tools: import from Search Console, or add the site and submit the sitemap.
- [ ] Check the Rich Results test on the home page (Organization, FAQPage) and on one product address (`/<store>?p=<id>`).
- [ ] After a week: look at "Pages" in Search Console for 404s and "Duplicate without canonical".

- [ ] Analytics: choose a tool (privacy-friendly, no cookie banner needed if possible) and add it at launch.
- [ ] Free link and listing work (QA report section 07: directories, listings, profiles), then re-test what AI assistants
      answer about Bastah about a month after launch.

## 3. Content that waits for the owner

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

- [ ] "Connect with Instagram" is built (16 Dec 2026: `app/api/instagram/connect` and `/callback`,
      `server/instagramLogin.ts`, Unified login / Facebook Login for Business). For the live server (Zaid):
      - in Meta, check the configuration asks for `instagram_basic` ONLY (profile and posts): never messages, comments,
        publishing or ads, so Bastah can never read a merchant's chats.
      - set the server's environment variables `META_APP_ID`, `META_APP_SECRET` (secret: never in git or a log) and
        `META_LOGIN_CONFIG_ID` (the configuration with `instagram_basic` only).
        Missing any of the first three: the button shows switched off («غير متاح الآن»).
      - register `https://bastah.co/api/instagram/callback` (exactly that, https) in the Meta app's redirect URLs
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

## 4. Later improvements (not needed for launch)

- [ ] Pages still missing from the QA launch checklist: help pages, one honest comparison page, and a public page per
      theme (today a theme is only a preview at /store?theme=, which robots.txt keeps closed).

- [ ] An English /en/signup drawn on the server (today it answers 404 and /signup arrives in Arabic), and `lang="en"
      dir="ltr"` on the `<html>` tag of the /en pages (their content already arrives in English).
- [ ] Readable product addresses (/store/product-name instead of ?p=), with the products in the sitemap.

- [ ] Later, decided 17 Dec 2026 (owner): a "Messages" page in the dashboard for contact-form messages (they go to the bell
      and his email until then); a full cart page as one more "Cart design" choice; uploading video files (links only until
      storage is decided); ordering many kinds at once (when there are wholesale merchants); pre-orders; a country/currency
      picker (when stores can sell outside Jordan).
- [ ] Hide the "Continue without an account" button (kept for testing, owner decision 4 Dec) and make middleware ignore the `bastah-guest` cookie (components/guest.ts), so signed-out visitors always go to sign-in.

## Orders and customer data (owner, 10 Dec 2026)

The privacy policy (components/legalContent.ts, "How long we keep it") now promises these. Build them before launch, and
check the periods with a lawyer under Jordan's Personal Data Protection Law (2023) and the tax rules for keeping records.

- [ ] **No order is deleted automatically.** The archive only hides delivered orders from the board.
- [ ] **The server must refuse a save that drops an order that was ever a sale** (even one cancelled later), so a store's
      sales records and closed periods stay complete. Today only the Orders page checks it
      (components/orderDeleteRule.ts everSale).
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
- [ ] **How merchants pay their plan.** The plans (9.99, 19.99 and 39.99 JOD a month), their limits, the free start and
      what happens when a plan isn't paid are built. Today a merchant asks through a support ticket and staff record the
      payment in Diwan. Decide: stay by hand, or online payment.
- [ ] **Before the payment gateway is linked: a paid theme can go live without being bought.** Trying a paid theme
      (`/design?theme=atelier`), moving something, leaving, then opening `/design` again brings that work back, and
      "Save as theme" then takes it (components/designer/Designer.tsx `unbought()` looks at the theme being tried and the
      one in use, not at the one the brought-back work came from: `draft.theme`). Check that one too, there and on the
      server.
- [ ] A database made before 22 Dec 2026 still holds the old commission tables, unused, until it is reset.
- [ ] **The terms say nothing about what Bastah charges.** The commission sections were taken out; the subscription needs
      its own section (price, renewal, non-payment, cancelling, refunds), checked by a lawyer.
- [ ] **Sales tax on the subscription and a Bastah tax invoice for each payment:** decide with the accountant.

## Website promises the app doesn't keep yet (checked 23 Dec 2026)
- [ ] **Build each one or change its words, in Arabic and English:** Visa and Apple Pay, the loyalty programme, instant
      digital delivery, serial number tracking, ad management, "within a day" (all in `components/siteContent.ts`) and
      "Expected by 6 PM" (`components/LiveCards.tsx`).
- [ ] **Customer sign-in:** the FAQ says "mobile number or email" (`components/site/questions.ts`,
      `components/siteContent.ts`), but the code goes only to
      the mobile.
- [ ] **Exporting coupons:** the Marketing page shows an "Export coupons" button (`components/site/marketingContent.ts`), but the
      Discounts page has no export.
- [ ] **"Payments and inventory in one report"** (`components/site/marketingContent.ts`): they are two separate reports and two
      separate report files.
- [ ] **Perfume size on the card:** the Perfumes page says each card shows "notes and size" (`components/site/industriesContent.ts`).
      The notes show (the product's short description, once "Short line under the name" is switched on in the designer); the size does not.
- [ ] **"Flat price per order" for Bastah Ship** («سعر ثابت لكل طلب»): each delivery speed has its own price since 22 Dec 2026
      (`components/siteContent.ts` for the FAQ, `components/site/shippingContent.ts`, `components/site/industriesContent.ts`).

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
- [ ] **Closed months: still open.** The first request after a long time can be
      slow (it closes every month back to the store's first); a quarter's or year's "same days last time" badges come
      from saved whole months, the open month's from live figures.

## Lamma's price on the website's Themes page (23 Dec 2026)
- [ ] **Say one price for the Lamma theme everywhere.** The website's Themes page says its price is still to be confirmed,
      while the theme store in the dashboard sells it for 39 JOD.
