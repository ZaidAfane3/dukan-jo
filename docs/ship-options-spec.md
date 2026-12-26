# Bastah Ship: delivery speed options (standard, express, same day), spec 13 Dec 2026

Owner: "I want options for Bastah shipping, express etc."

## What exists now
Bastah Ship is one service: Diwan sets one price and the cities it serves (platform setting `dukkan_ship`), a store that
uses Bastah Ship offers it at checkout, the fee is charged, Diwan > Bastah Ship lists the orders to deliver.

## What to build
Bastah Ship gets **service levels**, each one switched on/off, priced and timed by Bastah's team in Diwan:
| key | Arabic | English | sample price | sample time | rule |
|---|---|---|---|---|---|
| standard | «عادي» | "Standard" | the current price | «خلال 2–3 أيام عمل» / "in 2–3 working days" | always on, every served city |
| express | «سريع» | "Express" | 4.000 | «في اليوم التالي» / "next day" | on, its own cities (default: all served cities) |
| sameDay | «في نفس اليوم» | "Same day" | 6.000 | «اليوم، للطلبات قبل 1 ظهرًا» / "today, for orders before 1 pm" | off by default; cut-off hour; its own cities (default: Amman only) |
All prices, times, cut-off and cities are **Diwan settings with sample values** (owner rule: undecided values live in
Diwan with a sample default, never hard-coded). Keep the existing `dukkan_ship.price`/`cities` working as "standard" (no
data migration that rewrites saved values; read old shape, default the new fields).

- **Diwan > Settings / Bastah Ship page**: one row per level (switch, price, time text AR+EN, cities chips, cut-off for
  same day). Staff password like other money settings if that page already asks for it; audit line on change.
- **Merchant > Delivery (Bastah Ship chosen)**: «سرعات التوصيل» / "Delivery speeds": a card in words for each level Bastah
  has on, with its price, time and cities, only to read: every store offers them all and a merchant can't switch one off
  (owner, 22 Dec 2026).
- **Checkout (public store, components/storefront/Cart.tsx)**: when the address city has more than one level, the customer picks:
  radio cards «عادي · 3.000 د.أ · خلال 2–3 أيام عمل» etc. Same day shows only before the cut-off (Jordan time) and in its
  cities; express/same day only in their cities. Free delivery: always the standard speed (owner,
  22 Dec 2026, below).
  The server re-checks everything (level on, city allowed, cut-off) and prices from settings, never
  from the browser; refused with `choices` like the other checkout refusals.
- **Order**: keep `ship_level` and the fee on the order; the merchant's order page and the customer's confirmation show
  the level («سريع»). Diwan > Bastah Ship orders list shows a level badge and can filter/sort by it (same day first).
- Own-courier stores: their own options (decided 14 Dec 2026, below).

## Owner decisions to park
1. Sample prices/times above.
2. Free delivery: standard only, or also discounts the faster levels? **Decided 22 Dec 2026** (owner: "free
   orders with bastah ship is always the normal speed"): standard only, nothing to set. His own courier's options can
   still be covered: the merchant ticks them, or Diwan's default (`dukkan_ship.rules.freeDefault.own`) holds; checkout
   and server use safeOrder freeKeys/freeCovers.
3. Own courier: speed options too? **Decided 14 Dec 2026** (owner: "optional, they have one and they fill it as they
   want, but Bastah Ship is adjustable from Diwan"): a merchant with his own courier may add his own options on the
   Delivery page («خيارات توصيل إضافية»): a name and a time in Arabic and English, a price, on/off, and whether his
   free delivery covers it. Standard (his fee) always stays. Saved as `shipping.options`; the checkout offers the ones
   that are on (safeOrder ownSpeeds) and the server accepts and prices only those (orders keep it in
   `store_orders.ship_speed`). Diwan switch «سرعات المندوب الخاص» (`dukkan_ship.rules.ownSpeeds`, on) and the most
   options per store (`rules.ownMax`, sample 4). Bastah Ship's speeds stay Diwan's.
4. Same day off by default.
