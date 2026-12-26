<p align="center"><img src="app/icon.svg" width="88" alt="Bastah logo"></p>

<h1 align="center">Bastah</h1>


Bastah («بسطة») is an e-commerce platform for merchants in Jordan: a merchant signs up, sets up a store, designs it and
sells, and Bastah's staff run the platform from Diwan. Built with Next.js, TypeScript, Tailwind CSS, Framer Motion and
PostgreSQL.

## What is in it

- **Website:** the landing page, solutions, industries, pricing, blog, FAQ, about, contact, privacy and terms, in Arabic (right to left,
  the default) and English (`/en/...`).
- **Return requests** («طلبات الإرجاع», `/orders/returns`, every plan): a customer asks to return products of a delivered
  order from the store's own return page (`/<store>?account=returns`, open while the store is paused too): signed in, by the private link in the order's
  "delivered" email (`/return#r=...`, which finds the store by itself, so it survives a changed store link), or with a code sent to the email saved on the order. An order has one return (one closed because the order left Delivered doesn't count); the customer's orders page shows its state and the money given back. The merchant accepts or refuses, marks the
  product received (back in stock, unless he switches a damaged one off) and records the money he returned by CliQ or cash; Bastah never
  holds it. Part refunds go in `order_refunds`: reports subtract only what came back, and the wallet keeps the sale whole and
  says on its row how much was given back; the order becomes Refunded once everything did. Rules in `components/returnRules.ts`, server in `server/returns.ts`; Diwan > Settings can
  switch it off and sets what a store starts with.
- **Sign-up and setup:** account (email or phone, optional 2-step code), store setup and onboarding.
- **Merchant dashboard:** orders (board, archive, invoices, return requests), products, wallet (what customers paid by way to pay, and the Bastah Card),
  marketing (abandoned carts, discounts, campaigns, repurchase reminders, customer notifications), info pages, reports
  (the overview, «أقسام التقارير» / report sections: summary, sales and orders at `/reports?view=sections`, and report
  files: eight types as CSV or PDF, each with the columns the merchant picks, from one column list in
  `components/reportColumns.ts`, including the order lines: a new report starts on
  the type's «نظرة سريعة» / Quick look columns, adjusted with switches in folding sections, each column with a «؟» that
  says what it counts (`components/ReportColumnPicker.tsx`, rules in `components/reportPicker.ts`); never a customer's
  phone, address or email), settings, support tickets. What the reports need is kept when it happens (`server/reportData.ts`, rules in
  `components/reportFacts.ts`): every order status and payment change (`order_status_history`), refunds
  (`order_refunds`), every stock change (`stock_history`), each order line's cost price, VAT rate and SKU from when it
  was sold, and the delivery fee a free delivery discount waived. Every report figure (the home page, Reports and the files) comes from one shared function per figure, in whole
  fils and Jordan days: a sale counts on the day it became one (read from that history, `components/orderHistory.ts`)
  and stays there; a later refund (or cancel or move back) is its own entry on its own day, so a period that ended never
  changes; counts and amounts of a past period (still to collect, on the way, orders by status, test orders, every
  Order lines cell) are as they stood at its end, and a file's day rows read their orders at the end of the file's
  period, so they add up to its Total. Profit = net sales after refunds − sales with unknown cost − total costs (cost
  of goods less goods returned, free delivery he paid for, and the sales
  tax due for a store with a tax number), where total costs and profit count only the orders whose every cost is known
  (`components/sectionNumbers.ts` profitIn, summaryFigures). Reports read every store order page by page
  (`GET /api/orders?all=1&before=…`, 10,000 a page, each page with only its own orders' status history), up to 300,000
  orders (`components/orderCut.ts`); past that, the home page, Reports and every file built from the orders say, for
  every period, that orders placed before the oldest one read, and their later sales and refunds, are not
  counted. **Closed months:** a month that has
  ended (Jordan time) is worked out once and saved, sealed (`closed_months`: every Summary figure;
  `closed_month_files`: every report file's rows with every column, a row for each file), then read as
  saved, never worked out again (`components/closedMonths.ts` closeMonth, `server/closedMonths.ts`, `GET /api/closed-months`). There is no timer: a
  month is closed the first time Reports or a file needs it after it ended (saved with `ON CONFLICT DO
  NOTHING`, so two requests at once keep one row; the months before it are closed first, one at a time, in
  small steps that let other requests in between: `components/steps.ts`, `server/pause.ts`), and only once it has settled, 30 minutes after it ended (`SETTLE_MS`), from one consistent
  snapshot of the database. Each closed month also saves its watermark (`closed_months.marks`, `server/closedMarks.ts`:
  the highest id it saw of status history and refunds): anything it did not
  see (a refund, a cancel, one of his own orders saved late, or a change
  stamped just before midnight but saved after the closing) counts once, in a later month (`markedAt`). A month that
  ended but is not closed is worked out from its own days, stock at its end and the closed-carts line; a
  month before the store opened says so («قبل افتتاح متجرك»). The tour keeps its status changes in its own copy
  (`components/tourMoves.ts`) so its months follow the same rule. Report files and the Reports page cover this
  month (live, «الشهر الحالي · لم ينتهِ بعد») or any month, quarter or year: its closed months as saved («شهر مُقفل ·
  الأرقام محفوظة كما أُقفلت في …») added up, with the open month live when it is inside. A closed month's abandoned
  carts file says carts are kept 30 days only. What is read at a period's end (still on the way, still to collect,
  orders by their status at the end, an order line's state, lost orders, the stock: `end` in
  `components/reportColumns.ts`) is never the months added up: a quarter or a year shows its own end, worked out once
  when its last month closes (the open one's now). A month is never closed from data that was not read whole (more
  orders than can be read, or its visits not read): it is worked out now, with the note, and closed on a later
  request. The home page keeps its live recent days. Products have an optional SKU (and one per size and colour); a store registered for sales tax picks each
  product's VAT rate from Diwan's `sales_tax` setting (prices include the tax). Each order keeps its lines' rates and the
  store's tax number as they were when it was placed, and its invoice (the A4 sheet and the emailed link) prints those,
  whatever the tax settings say later. An order he added himself that was ever a sale can't be deleted, only cancelled. A customer's email always reaches the merchant masked (`sa***@gmail.com`,
  `components/safeEmail.ts`); the emails to customers go from the server. The merchant writes to one customer through
  Bastah too: «راسل العميل» / "Message customer" on an order, and a reply to a contact-form message from the bell
  (`server/customerMail.ts`), sent under the store's name with no Reply-To, so neither side sees the other's address.
- **Store designer** (`/design`) and the **theme store** (`/themes`, `/themes/mine`).
- **Public stores** at `/<store-address>`, with cart, checkout, order lookup and reviews.
- **Plans:** Basic, Growth and Pro (`components/plans.ts`: prices, limits and the first plan with each feature, the
  defaults of Diwan's `plans` setting). A store's plan and paid-until date are on its `shops` row and changed only from
  Diwan; nothing is charged online. The server checks the plan where something is added, sent or read
  (`server/plans.ts`): products, picture space, campaign emails per Jordan month, automatic cart reminders, own domain,
  Instagram import, back-in-stock emails, the next-order code, the background video, how far back reports go, costs and
  profit, busiest times and report files. A lower plan never hides or deletes what the merchant made and never stops
  his customers ordering; it only stops him adding more.
  **Renewing** (`server/planRenewals.ts`, until there is a payment gateway): from 3 days before the paid-until date the
  merchant is told every day (bell and email, from 9 in the morning) to renew; after it the store keeps selling for 7
  days, then new customer orders pause until staff record a payment. The days, and whether anything pauses, are Diwan
  settings; a plan with no paid-until date never ends.
  **The free start** (`server/freeStart.ts`): a store with no plan has Basic's features and its first 5 customer orders free, then 3 days to
  choose a plan while it keeps selling, then its new customer orders pause (the store stays visible and says only
  "Orders are paused for now") until staff give it a plan. Both numbers are Diwan settings. Orders the merchant adds
  himself are not counted and not stopped. The merchant sees his plan, what he used and a ready ticket to ask for an
  upgrade in Settings > Your plan (`components/PlanCard.tsx`); a feature outside his plan shows a locked card
  (`components/PlanLock.tsx`).
- **Welcome guide** («جولة تعريفية» / "Welcome tour"): nine cards with Next, Back and Skip that open each page of the dashboard and say
  what it is for. It opens by itself once, the first time a new merchant is on Home, and again from the account menu.
  That first time the pages behind it show the platform tour's made-up store, until he skips, finishes or leaves it
  (someone not signed in sees that store every time)
  (`components/welcomeGuideState.ts`, words in `components/welcomeGuideWords.ts`). A new page in the side menu gets its step there.
- **Diwan** (`/diwan`), the staff console: stores, plans (`/diwan/plans`: the stores by free start, days to choose,
  paused orders, each plan and past the paid date), payments, tickets, complaints, announcements, campaigns to merchants,
  pop-ups, pages, themes, Bastah Ship, staff and platform settings. It has its own logo, tab icon and tab titles («… · ديوان» / "… · Diwan").
- **Platform tour** (`/demo`): a made-up perfume store to try the dashboard with fake data.

## Typography

Both English and Arabic use **Readex Pro** (open license, SIL OFL), loaded through `next/font/google`. The setup's
"your store is ready" card alone uses **Alexandria** (also SIL OFL). A page asks for its font early: Readex Pro, or on a
store's page the font that store is drawn in (`server/fontFiles.ts`, `components/PageFont.tsx`).

## Getting started

Needs **Node.js 26** (the same version the server runs) and PostgreSQL.

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Create a production build (includes the type check) |
| `npm start` | Serve the production build |
| `npm run typecheck` | TypeScript check only |
| `npm test` | Run the tests (Vitest). `server/*.pg.test.ts` need `LOCAL_PG=1` and a `DATABASE_URL` in the environment of a local database whose name ends in `_test`; they are skipped otherwise |
| `npm run lint` | ESLint |
| `npm run knip` | Find unused files and code |

## Settings (environment variables)

Put them in `.env.local` for local work. The main ones:

| Variable | What it is for |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection |
| `DATABASE_MUST_HAVE_DATA` | `on`: the app does not work on a database without any account (a lost disk), and `/api/health` answers 503. Off when not set; keep it off for a new installation. See `docs/restore.md` |
| `DUKKAN_DATA_KEY` | 32 random bytes (base64) that encrypt customer details. The app refuses to start without it. Never change it on a database that already has data. |
| `DIWAN_SETUP_KEY` | Creates the first Diwan owner while Diwan has no staff |
| `RESEND_API_KEY`, `EMAIL_FROM` | Sending emails |
| `META_APP_ID`, `META_APP_SECRET`, `META_LOGIN_CONFIG_ID` | Connect with Instagram (product import) |
| `MEDIA_BACKEND` | Where uploaded files are kept (`postgres`, the default) |
| `CUSTOM_DOMAIN_IP`, `CLOUDFLARE_*` | Merchants' own domains (not live yet, see `docs/ON-LAUNCH.md`) |

## Project structure

```
app/          Next.js App Router: website pages, /diwan, public stores ([slug]), the API (app/api), and in app/(merchant) the
              merchant's own pages (dashboard, /design, sign-in, the tour): only they bring the merchant's code (components/Boot.tsx)
components/   UI and shared logic: storefront/ (the store and its design JSON), designer/ (the store designer),
              dash/ (dashboard parts), diwan/ (Diwan parts), site/ (website pages), store/ (reading and changing a store's data), the tour, the theme store
server/       Server-side code: database schema, accounts and sessions, orders, media, emails, Diwan
public/       Pictures, logos, theme pictures and the demo store's pictures
scripts/      One-off tools run by hand: picture sizes, email pictures, email previews, the layout check, after a database restore
docs/         Specs and notes (database, restoring it, security, launch list, open questions)
licenses/     Licences of the open-source pieces the site uses
```

## Store design: the starter template, themes and the demo

**The starter template is the default design of every new store.** A store that has not saved a design of its own
starts from it. `loadConfig()` in `components/storefront/storage.ts` picks a store's design in this order
(from the account's data the page has read, `components/store/memory.ts`):

1. the store's own saved design (`seen-storefront`);
2. the **starter template**, if Diwan has saved one (kept on the server, edited at `/design?template=1`);
3. the **original design**, written in code (`defaultConfig` in `components/storefront/config.ts`). It never changes.

| Address | What it is |
| --- | --- |
| `/design?template=1` | Diwan's editor for the starter template. Save keeps it for all new stores; "Restore main design" clears it, so new stores go back to the original. |
| `/design` | The store designer for the current store. |
| `/design?theme=<id>` | The designer with a theme from the theme store loaded, free to edit. Nothing goes on the store until Save. |
| `/store?theme=<id>` / `/store?original=1` | A theme / the original design, with sample products. |

**Themes** are separate from the template. A theme is a function that builds a store design (the same JSON the designer
edits). Using one replaces a store's own design and does not change the template.

- Theme store `/themes` and My themes `/themes/mine`, in the Store group of the dashboard sidebar. The theme store shows
  short cards (picture, name, price, one button; the eye or the picture opens the preview window with the description and
  what is inside), a price filter (Free / Paid) in a side column that folds away on a wide screen and opens as a drawer on
  a phone, and a Sort (relevance, newest, price). The filter and sort are kept in the address
  (`?price=free&sort=newest`, `components/themeFilters.ts`).
- Catalog and ownership: `components/themes.ts`. Themes today: Bastah (default), Bastah Founders (free,
  `components/storefront/madaTheme.ts`), Misk (`atelierTheme.ts`), Lamma (`lammaTheme.ts`) and
  Riwaq (free in the theme store, `riwaqTheme.ts`; its photos are free or made by AI, listed in `public/demo/riwaq/SOURCES.md`), Wahj (free, `wahjTheme.ts`) and Nabd (free, `nabdTheme.ts`), Bareeq (free, `bareeqTheme.ts`), Mawja (free, `mawjaTheme.ts`), Raqmi (free, `raqmiTheme.ts`), Safra (free, `safraTheme.ts`), Ghosn (free, `ghosnTheme.ts`), Jawhar (free, `jawharTheme.ts`), Nada (free, `nadaTheme.ts`), Lamsa (free, `lamsaTheme.ts`), Atyab (free, `atyabTheme.ts`), Bayti (free, `baytiTheme.ts`), Hadiya (free, `hadiyaTheme.ts`), Souq (free, `souqTheme.ts`), Anaqa (free, `anaqaTheme.ts`), Haqiba (free, `haqibaTheme.ts`), Raneen (free, `raneenTheme.ts`), Wishah (free, `wishahTheme.ts`), Zayy (free, `zayyTheme.ts`), Farha (free, `farhaTheme.ts`), Layan (free, `layanTheme.ts`), Hattaf (free, `hattafTheme.ts`), Khatwa (free, `khatwaTheme.ts`), Majlis (free, `majlisTheme.ts`), Masar (free, `masarTheme.ts`). A theme can bring its own kind of cart: a side panel, or a page under the store's header (`cart.page` with `cart.full`, styled in `app/globals.css` by `data-sf-cartpage`). What a theme's cart page has beside the products comes from its switches (`cart*` in `themeFx`, `components/storefront/config.ts`; drawn by `components/storefront/cartParts.tsx`): the size and colour changed in the cart, a card for each product, the steps to the store's own automatic discounts and free delivery, and the note for the store. A ready theme's preview shows sample offers there; a merchant's store only its own. The store's main product list shows as many as the theme sets, then "Show more" under it brings 24 at a time until every product shows (`Products` in `components/storefront/sections.tsx`). Diwan can add more, and sets each theme's price, whether it is featured, and the order of the theme store (Diwan > Themes > «ترتيب الثيمات»: dragged, saved together; featured themes always come first).

**What every theme must do for the merchant**, today's and the next ones. `components/themesMerchant.test.ts` and
`components/themesEdit.test.ts` run over every theme in the catalog in both languages, so a new theme is checked as soon
as it is added:

- His products, categories, logo, name, pages, contact details and menu come in by themselves; nothing of his is lost.
- Every word and every picture can be changed, and every block moved, hidden, copied or deleted. A copied block keeps the
  look the theme gives the first one (`like` in `components/storefront/config.ts`).
- The store color he picks is the one the store draws (`components/storefront/mainColor.ts`).
- What he picks in the designer wins over the theme's own CSS: `data-sf-own` names each setting that is not the one the
  theme came with, and the theme's rule gives way to it (`components/storefront/ownChoices.ts`, which lists what each
  theme came with).
- No words that tell him what to write ("a short line about…"): customers would read them.
- A picture with a free side for the words comes in two (`x-ar.jpg`, `x-en.jpg`) and follows the visitor's language
  (`components/storefront/sidedPictures.ts`).
- A theme's CSS never asks how wide the store is with `@container` or `cqw`: the store's root is no size container (on
  iPhones before iOS 18.4 the basket and the pop-ups would leave the screen). It uses `var(--sf-w)`, the store's width, and
  `[data-sf-under~="1024"]`, a store narrower than 1024px (the widths are in `components/storefront/headerFit.ts`).
- When he puts on another theme, the design he leaves is kept in My themes, and comes back when he returns to it.

**Store language** («لغة المتجر»): Arabic, English, or Arabic and English, chosen in the setup's Store identity step and
in the designer's Store identity (kept in the design as `header.storeLanguage`, `components/storeEnglish.ts`; a new store
is in Arabic). A store in one language shows only that language to every visitor, with no language button, and its
checkout, order page, emails, closed page and (until the merchant picks a language for it) invoice follow it; the merchant's forms ask the store's texts in that language only. Diwan's
`store_english` platform setting turns the choice on; with it off every store is in both languages. In a store in both,
a product can also have its name, description, short line and label in the other language (`components/productWords.ts`; a
usual label such as "New" is translated by itself): customers reading
that language see them in the store, the cart, their orders and their emails, and the main words where they are missing.
A store in one language says them in its language the same way (what is kept in the other stays saved, and orders keep both
names). The merchant's own pages (orders, invoices, reports) keep the main name. Products, info pages and the store's description
say when a language is missing.

**The tour (`/demo`)** uses a made-up perfume store, with its own copy in the tab (`components/pageStorage.ts`, started by
`components/demoSandbox.ts`, data in `components/demoData.ts`). The store designer opens in it but is view-only. Every dashboard feature shows sample data
there: two years of orders (most in the last three months, so Reports can compare periods), new and returning
customers, discounts, sizes and colours, brands, cost prices and SKUs, Bastah Ship / own courier / pickup, refunds, abandoned
carts at every stage, cart reminders, customer notifications, pages, the bell, the Wallet.
Its past months are closed in the browser with the same closing function (`components/tourClosedMonths.ts`, kept in
the same copy).
A new dashboard feature gets its sample data in `demoData.ts` too (`components/demoData.test.ts` checks the basics).
Nothing a visitor does in the tour is saved on the server.

## Accounts and the database

Merchants' accounts and everything their store saves are kept in PostgreSQL, which `docker-compose.yml` starts next to
the app. A merchant can sign up, set up their store, close the site and come back days later, or on another device, to carry on.
See [docs/database.md](docs/database.md) for how it works and the one-time password setup on the server,
and [docs/restore.md](docs/restore.md) for putting back an older copy of the database.

For local development, run Postgres and set `DATABASE_URL` (for example `postgres://dukkan:pw@localhost:5432/dukkan`)
before `npm run dev`. The tables are created on the first request.

## Deploying

Every push to `main` runs `.github/workflows/docker-publish.yml`: a type check and build on Node 26, then the Docker
image (`Dockerfile`, `node:26-alpine`) is built, pushed to GitHub's registry and deployed to the server. Changes go in
through pull requests; `main` is protected.

## Status

Under development, not launched yet. Testimonials and dashboard figures are placeholder sample content. What has to
happen before launch is in [docs/ON-LAUNCH.md](docs/ON-LAUNCH.md).

## Note about logos

Most of the logos in this project are temporary. They are placeholders for the prototype and are not the final design.
This includes the Bastah logo and the payment, shipping, ministry and demo-store logos. Do not treat them as permanent or approved artwork.

Many of the designs, including the AI-generated logos and pictures, must be changed. Saad does not like them, so they need to be replaced with proper, original artwork before launch.

## Logos and icons in the project

These are the logos and icons the prototype uses today. Remember that most of them are temporary (see the note above).

| Logo | What it is | File |
| --- | --- | --- |
| <img src="app/icon.svg" width="48" alt="Bastah"> | Bastah mark, also the browser tab icon | `app/icon.svg` |
| <img src="public/diwan/svg/diwan-lockup-horizontal.svg" height="28" alt="Diwan"> | Diwan logo (the owner's files, used as they came): the one-line lockup in Diwan's side menu, the symbol alone when the menu is folded, the stacked lockup on the sign-in page, the icon as Diwan's browser tab icon and home-screen app (`public/diwan/manifest.webmanifest`), and the PNG lockup on the emails Diwan sends its team | `public/diwan/svg/` (SVG: lockups, symbol, icon, words, on-dark and one-colour versions), `public/diwan/png/` (icon 16 to 512, lockups for emails) |
| <img src="public/logos/visa.png" height="28" alt="Visa"> | Visa, payment methods | `public/logos/visa.png` |
| <img src="public/logos/applepay.png" height="28" alt="Apple Pay"> | Apple Pay, payment methods | `public/logos/applepay.png` |
| <img src="public/logos/cliq.png" height="40" alt="CliQ"> | CliQ, payment methods | `public/logos/cliq.png` (`cliq-tight.png` is the same logo without the empty space, the one the app shows) |
| <img src="public/demo/perfume/logo.png" width="48" alt="Demo store logo"> | Logo of the demo perfume store used in the platform tour | `public/demo/perfume/logo.png` (tab icon: `favicon.png`) |
