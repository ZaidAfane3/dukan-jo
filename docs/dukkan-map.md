# Dukkan map

Every page of Dukkan, who can open it, and the main journeys through it, with the server step behind each step.
Use it to find your way around the app and as the checklist for a full QA test.

[![Dukkan map](map/dukkan-map.svg)](map/dukkan-map.svg)

- [map/dukkan-map.svg](map/dukkan-map.svg): the picture above, sharp at any zoom.
- [map/dukkan-map.png](map/dukkan-map.png): the same picture as a 6180 × 5620 image, for slides or chat.
- The same map as a whiteboard people can move things on and comment on: https://claude.ai/artifact/8fY3YS33L1KoDtL3boad2m

Made from the code on 30 Nov 2026. It includes the pages from pull request #24 (`/messages` and the store's
all-products page `?shop=`), which were not in `main` yet on that day. When pages are added or renamed, update this
file and the picture with it.

Colours: yellow = anyone, blue = shop owner, green = customer, purple = the Dukkan team (Diwan). A white rounded box
is the server step behind a step.

## 1. Sitemap

### Anyone

| Page | Address |
| --- | --- |
| Dukkan home | `/` |
| Sign up | `/signup` |
| Try the demo | `/demo` |
| News from Dukkan | `/from-dukkan`, one article at `/from-dukkan/<slug>` |
| Stop a store's emails | `/unsubscribe` |
| Stop Dukkan's emails | `/unsubscribe/dukkan` |
| Bad link or no such store | 404 (no store at that link) or 400 (a link that can't be read), from `middleware.ts` |

### Shop owner (signed in)

| Group | Page | Address |
| --- | --- | --- |
| Start | Store setup (6 steps) | `/onboarding` |
| Start | Dashboard | `/dashboard` |
| Start | Reports | `/reports` |
| Start | Store preview | `/preview` |
| Start | Starter store preview | `/store` |
| Selling | Products | `/products` |
| Selling | Orders | `/orders` |
| Selling | Invoice look | `/orders/invoices` |
| Selling | Delivery options | `/delivery` |
| Selling | Customer messages | `/messages` |
| Store look | Store design | `/design` |
| Store look | Info pages | `/pages` |
| Store look | Theme shop | `/themes` |
| Store look | My themes | `/themes/mine` |
| Store look | Store link | `/store-link` |
| Marketing | Coupons | `/marketing/coupons` |
| Marketing | Free delivery | `/marketing/free-delivery` |
| Marketing | Email campaigns | `/marketing/campaigns` |
| Marketing | Abandoned carts | `/marketing/abandoned-carts` |
| Marketing | Cart reminders | `/marketing/reminders` |
| Marketing | Buy-again reminders | `/marketing/repurchase` |
| Marketing | Customer emails | `/marketing/emails` |
| Account | Account settings | `/settings` |
| Account | Notifications | `/settings/notifications` |
| Account | Support tickets | `/support` |
| Account | Store suspended | `/suspended` |

### Customer (the live store)

| Page | Address |
| --- | --- |
| Store home | `/<store>` |
| Product | `/<store>?p=<product id>` |
| Info page | `/<store>?page=<page id>` |
| All products | `/<store>?shop=` (all) or `/<store>?shop=<category>` |
| Search results | `/<store>?q=<words>` |
| Basket and checkout | a drawer on any store page |
| Thank-you screen | in the basket, after ordering |
| Back soon | shown when the owner paused the store |
| Not open yet | shown while the store is not ready to sell |

### Dukkan team (Diwan)

| Group | Page | Address |
| --- | --- | --- |
| Shops | Sign in | `/diwan/login` |
| Shops | Overview | `/diwan` |
| Shops | All shops | `/diwan/shops` |
| Shops | One shop | `/diwan/shops/<id>` |
| Shops | Payments | `/diwan/payments` |
| Shops | Dukkan Ship | `/diwan/ship` |
| Shops | Sign-up funnel | `/diwan/funnel` |
| Shops | Staff | `/diwan/staff` |
| Shops | Settings | `/diwan/settings` |
| Support | Tickets | `/diwan/tickets`, one at `/diwan/tickets/<n>` |
| Support | Complaints | `/diwan/complaints` |
| Support | Feedback | `/diwan/feedback`, one at `/diwan/feedback/<n>` |
| Support | Activity | `/diwan/activity` |
| Support | Merchant log | `/diwan/merchant-log` |
| Content | Campaigns | `/diwan/campaigns` |
| Content | Merchant campaigns | `/diwan/merchant-campaigns` |
| Content | Announcements | `/diwan/announcements` |
| Content | Popups | `/diwan/popups` |
| Content | Themes | `/diwan/themes` |
| Content | Marketplace | `/diwan/marketplace` |
| Content | Dukkan pages | `/diwan/pages` |
| Content | Documents | `/diwan/documents` |

## 2. Main journeys

Each step names the server step behind it: what a QA test should check at that point.

### A. A new shop owner opens a store

```mermaid
flowchart LR
  A1["Signs up<br/>POST /api/auth/signup"] --> A2["1. Store identity<br/>saved: /api/store"]
  A2 --> A3["2. Customer service number<br/>saved: /api/store"]
  A3 --> A4["3. Store link<br/>/api/shop/slug"]
  A4 --> A5["4. First product<br/>saved: /api/store"]
  A5 --> A6["5. Delivery and ways to pay<br/>saved: /api/store"]
  A6 --> A7["6. Store design<br/>saved: /api/store"]
  A7 --> A8["Store is live at /&lt;store&gt;<br/>checked: store ready"]
```

### B. A customer buys

```mermaid
flowchart LR
  B1["Opens the store<br/>GET /api/public/store/&lt;link&gt;"] --> B2["Browses, searches, all products<br/>counted: /visit"]
  B2 --> B3["Opens a product<br/>counted: /visit"]
  B3 --> B4["Adds to basket<br/>kept: /cart"]
  B4 --> B5["Checkout: details, delivery or pickup, pay<br/>coupon: /coupon"]
  B5 --> B6["Places the order<br/>POST /orders: re-priced, stock taken"]
  B6 --> B7["Thank-you screen<br/>owner's words, sent with the store"]
```

### C. The owner handles the order

```mermaid
flowchart LR
  C1["New order arrives<br/>/api/notifications"] --> C2["Opens it in Orders<br/>/api/orders"]
  C2 --> C3["Contacts the customer<br/>WhatsApp or call"]
  C3 --> C4["Big order? Review first<br/>status: review"]
  C4 --> C5["Processing<br/>PATCH /api/orders/&lt;id&gt;"]
  C5 --> C6["Shipping<br/>PATCH /api/orders/&lt;id&gt;"]
  C6 --> C7["Delivered<br/>PATCH /api/orders/&lt;id&gt;"]
  C5 -.-> CX["Cancelled or refunded:<br/>stock goes back"]
```

### D. A customer leaves the basket

```mermaid
flowchart LR
  D1["Leaves without ordering<br/>kept: /cart"] --> D2["Reminder email with a link<br/>server/storeCarts.ts"]
  D2 --> D3["Opens the link ?cart=…<br/>restored: /cart"]
  D3 --> D4["Basket comes back and opens"]
  D4 --> D5["Orders (journey B)"]
```

### E. Dukkan suspends a shop

```mermaid
flowchart LR
  E1["Team suspends it in One shop<br/>/api/diwan/shops/&lt;id&gt;/status"] --> E2["Customers see 'store unavailable'<br/>404 from /api/store-exists"]
  E2 --> E3["Owner sees /suspended"]
  E3 --> E4["Owner opens a support ticket<br/>/api/tickets"]
  E4 --> E5["Team answers it in Tickets"]
```

## How it was made

- The page list is every `page.tsx` under `app/` (outside `app/api/`).
- Each server step was checked to exist under `app/api/` or `server/` before it was written down.
- The journeys are read from the code, not tested. A QA run that walks each journey is what proves they work.
