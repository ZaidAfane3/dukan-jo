# On launch: what to do when Dukkan moves to its real domain

Dukkan is not launched yet: the demo runs at dukkan-demo.afaneh.dev, which is not the final address. Everything below is
ready in the code but waits for launch, or needs someone with access to the server, Cloudflare or the domain.
Keep this list up to date: add an item whenever something is left "for launch".

## 1. Domain and server (whoever runs the server / Cloudflare)

- [ ] **Settle the name and the final domain**, keeping in mind the clash with dukkanjo.com (QA report, launch checklist).
- [ ] **A working mailbox** on the final domain with SPF, DKIM and DMARC records, so Dukkan's emails (Resend) aren't marked
      as spam and the support address really receives mail.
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
      - Meta Business verification of Dukkan's business, a WhatsApp Business account and a phone number on the WhatsApp
        Cloud API (a number not used in the normal WhatsApp app).
      - Create an **Authentication** template with a **copy-code** button, in two languages: Arabic (`ar`) and English
        (`en`, not en_US), with "Add security recommendation" on and "code expires in 10 minutes" (codes work 10
        minutes). Wait for Meta's approval of both.
      - In the production environment: `WHATSAPP_TOKEN` (a permanent system-user token with whatsapp_business_messaging),
        `WHATSAPP_PHONE_ID` (the number's Phone number ID, not the number) and `WHATSAPP_CODE_TEMPLATE` (the template's
        name).
      - Then turn on Diwan > Settings > "2-step codes by WhatsApp", and set "WhatsApp messages a day" (500 is a sample).
      - Add a payment method in Meta's WhatsApp Manager: authentication messages are charged per message.

## 2. Files with the demo address written in them

- [ ] public/llms.txt: the key links name dukkan-demo.afaneh.dev. Replace with the final domain.
- [ ] public/opengraph-image.png: the card shows "dukkan-demo.afaneh.dev" in its corner. Edit docs/share-card/dukkan-card.html
      (the domain line near the end) and render it again at 1200 x 630 (open it in Chrome at that size and screenshot, or
      use Playwright), then compress (sharp, palette PNG) to keep it under ~300 KB for WhatsApp.

## 3. Search engines (the owner's accounts)

- [ ] Google Search Console: add the final domain (DNS check), submit `https://<domain>/sitemap.xml`.
- [ ] Bing Webmaster Tools: import from Search Console, or add the site and submit the sitemap.
- [ ] Check the Rich Results test on the home page (Organization, FAQPage) and on one product address (`/<store>?p=<id>`).
- [ ] After a week: look at "Pages" in Search Console for 404s and "Duplicate without canonical".

- [ ] Analytics: choose a tool (privacy-friendly, no cookie banner needed if possible) and add it at launch.
- [ ] Free link and listing work (QA report section 07: directories, listings, profiles), then re-test what AI assistants
      answer about Dukkan about a month after launch.

## 4. Content that waits for the owner

- [ ] Testimonials: the six reviews use the same first names as the sample orders (عمر ك.، ليلى أ.، سارة م.). Replace
      with real merchants (name, store, link) or remove the section before launch.
- [ ] Demo store name: the demo store is called متجر عطور (perfume store) but its theme shows clothing.
- [ ] Privacy policy and terms (/privacy, /terms) are a starting version: have them checked by a lawyer before launch.

## 5. Later improvements (not needed for launch)

- [ ] Pages still missing from the QA launch checklist: help pages, one page per industry, one page per feature, one honest
      comparison page, and a public page per theme (today a theme is only a preview at /store?theme=, which robots.txt
      keeps closed). Pricing page: not wanted for now (owner, 3 Dec 2026).

- [ ] English pages are rendered in the browser: /en is its own address with hreflang, but the server's first HTML is
      still drawn in Arabic and switched before the first paint. Drawing English on the server would help search engines
      that don't run JavaScript. Same for an English /en/signup.
- [ ] Store pages in a second language, and readable product addresses (/store/product-name instead of ?p=).

- [ ] Hide the "Continue without an account" button (kept for testing, owner decision 4 Dec) and make middleware ignore the `dukkan-guest` cookie (components/guest.ts), so signed-out visitors always go to sign-in.

## Orders and customer data (owner, 10 Dec 2026)

The privacy policy (components/legalContent.ts, "How long we keep it") now promises these. Build them before launch, and
check the periods with a lawyer under Jordan's Personal Data Protection Law (2023) and the tax rules for keeping records.

- [ ] **No order is deleted automatically.** The archive only hides delivered orders from the board.
- [ ] **Merchants can delete only cancelled or test orders by hand**, with a warning that it can't be undone. Delivered or
      paid orders can only be archived, so a store's sales records stay complete.
- [ ] **Erase customers' personal details 3 years after the order** (name, phone, address), and sooner when a customer
      asks. Keep the order's items, amounts and date so reports still add up.
- [ ] **Closing a store:** the merchant can download all their orders in one file first. We keep the data 90 days in case
      they come back, then delete it, except what the law requires us to keep. Tell them this before they close.
