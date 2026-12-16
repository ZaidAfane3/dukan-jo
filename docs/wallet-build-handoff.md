# Wallet + Bastah commission: build handoff (WIP, 12 Dec 2026)

Branch `build-wallet-2026-12-12` (off PR #41's branch). One WIP commit; not pushed, not merged.
`npx tsc --noEmit -p .` passes. There is no lint script in package.json.

**Status: built but not verified.** The visual check is unfinished, and the money flow has never run against a
database (see "Not verified").

## What's built, file by file

### New files
- `components/commission.ts`: the shared rules.
  - Card levels: `LEVELS`, `levelOf`, `thresholdsOf`, `CLIQ_LEVEL`.
  - `commissionOf` (rate in basis points → fils) and `rateText`.
  - The Arabic counting words: `hoursText`, `daysText`, `ordersText`, `deliveredText`.
  - The `WalletData` / `WalletRow` types.
- `server/commission.ts`: the server side.
  - `storeCommission(id)`: the effective values (the store's override, else the Diwan default).
  - `deliveredCount`, `cardOf` (level, delivered, kept, cliqOpen), `cliqOpenFor`, `gatePays`.
  - `ledger()`: per-order commission and due time, with confirmed payments applied FIFO; it gives due, late and pay-by.
  - `commissionSummary` (for Diwan) and `walletOf(id, from, to)` (for the merchant page).
- `components/Wallet.tsx` and `components/wallet.css`: the merchant Wallet page. It follows the mock-up
  `Downloads/Dukkan-QA/redesign/wip/payments.js`, with its words word for word.
  - Head, plus two round buttons: the card-progress ring and «!».
  - Hero: the CSS brushed-metal Bastah Card (the shine follows the cursor; the card never moves) and its caption.
  - «شهري / يومي» switch, plus a calendar button that opens a popover with two native date fields (see the TODO below).
  - Three figures and the commission strip: badge, amount, pay by, the late part, the «ادفع العمولة» button or the
    small stamp, the timing note, and «اعرض الطلبات».
  - Ways-to-pay tiles:
    - CliQ shows a cream veil below Silver.
    - Card and Apple Pay show «قريبًا!».
    - The switch on Cash/CliQ is a link to `/delivery#ways-to-pay`, not a toggle.
  - Payments table: All / Cash / CliQ tabs, plus a "due" view; status pills use the spec colours.
  - Pay pop-up:
    - The printer and its slip (copyable rows), the proof drop zone and the notes.
    - Send sequence: dots → stamp → shrink into the button → small stamp.
  - Card pop-up: the ring, «N طلبات حتى…», and the 4-card journey.
  - «كيف تصلك أموالك» pop-up: 3 steps and the late ladder.
  - The pop-ups grow from and shrink into their button using transform/opacity only, and respect reduced motion.
- `components/walletCard.ts`: the `useWalletCard()` hook, used by Delivery's `PaysPicker` to lock CliQ below Silver.
- `app/wallet/page.tsx`, `app/wallet/loading.tsx`: the route.
- `app/api/wallet/route.ts`: GET, the wallet for `?from=&to=` (Jordan days; this month by default; at most about 400
  days).
- `app/api/wallet/card/route.ts`: GET, the short card info (delivered, level, cliqOpen, silver).
- `app/api/wallet/notice/route.ts`: POST, the merchant's "I've paid" notice.
  - The proof is required (`checkUpload`: JPEG, PNG, WebP or PDF up to 5 MB, sealed); the note is optional (≤500,
    sealed).
  - Uses an idempotency key, allows one waiting notice per store, and is refused when nothing is due.
- `app/api/diwan/shops/[id]/commission/route.ts`:
  - GET: summary, defaults, overrides and the last 20 notices.
  - PUT: overrides; empty means use the default. Needs the staff password again and writes audit `shop.commission`.
- `app/api/diwan/shops/[id]/commission/notices/[nid]/route.ts`: POST to confirm or reject. Both need the staff
  password again.
  - Confirm inserts a `payments` row with `purpose='commission'` and `notice_id`, marks the notice confirmed and
    links it back. It writes audit `shop.commission_confirm` and sends the bell notice `commissionConfirmed`.
  - Reject needs a reason (≥5 characters, sealed). It writes audit `shop.commission_reject` and sends the bell
    notice `commissionRejected` with the reason.
  - Both also email the merchant once the answer is committed (server/emailWords.ts commissionConfirmedEmail /
    commissionRejectedEmail, in his saved language, button to `/wallet`). Always sent, no switch in his notification
    settings (owner decision 2026-12-14); a failed email never undoes the answer.
- `app/api/diwan/commission-notices/route.ts`: GET, the waiting notices across stores.
- `app/api/diwan/commission-notices/[id]/file/route.ts`: GET, the proof file for staff (`fileResponse`).
- `components/diwan/ShopCommission.tsx`:
  - `ShopCommission`: the store-page section with card, delivered count, owed/paid/due/late/pay-by, an overrides
    form (commission, hours to pay, grace days; not the card thresholds), and the notices with confirm/reject forms.
  - `WaitingCommissionNotices`: the card at the top of Diwan's Payments page.

### Changed files
- `server/schema.ts`: additions only (see below).
- `components/diwan/platformSettings.ts`:
  - Types and defaults for the settings `commission` and `commission_payee`; added to `SETTING_KEYS`.
  - Not public: they are not sent from `/api/platform/settings`.
  - `cleanSetting` rules for both, plus the helpers `wholeIn`, `rateBpOf`, `okLevels`, `okIban` and their limits.
- `server/storeOrders.ts`:
  - `deliveredSet()`, used in `setStoreOrderStatus`: `delivered_at` gets now() when an order becomes delivered,
    stays while it is delivered, and is cleared when it leaves.
  - `placeStoreOrder` keeps `commission_bp` and `commission_hours` from the effective settings, and removes CliQ
    from the allowed ways to pay when the store's CliQ is not open.
  - `sellPlatform(accountId?)` gates CliQ the same way, for the store save and for Diwan's "not ready" check.
- `server/shipOrders.ts`: Bastah Ship's mark also sets `delivered_at`.
- `server/publicStore.ts`: the public store page sends its ways to pay without CliQ when CliQ isn't open.
- `app/api/store/route.ts`, `app/api/diwan/shops/[id]/route.ts`: pass the account id to `sellPlatform`.
- `app/api/diwan/shops/[id]/payments/route.ts`: optional `purpose: "commission"` on "Mark a payment as received".
- `app/diwan/(console)/shops/[id]/page.tsx`: the "This pays Bastah's commission" checkbox in the payment form (off
  by default), and the `ShopCommission` section.
- `app/diwan/(console)/settings/page.tsx`: the cards "Bastah's commission and cards" and "Where merchants pay the
  commission".
- `app/diwan/(console)/payments/page.tsx`: `WaitingCommissionNotices` at the top.
- `server/badges.ts`: Diwan's Payments red count also counts waiting notices.
- `server/notify.ts`, `components/notifications.ts`, `components/content.ts`: the kinds `commissionConfirmed` and
  `commissionRejected` (Payments tab, link `/wallet`), with Arabic and English words.
- `components/diwan/activityWords.ts`, `server/activityDetail.ts`, `components/diwan/ActivityLine.tsx`: words for
  the 3 new audit actions.
- `components/DashboardBar.tsx`: `Section` gets "wallet", plus the menu entry «المحفظة» / "Wallet" (after Reports)
  with a wallet icon.
- `components/Delivery.tsx`: `PaysPicker` greys out CliQ below Silver with «تُفتح مع البطاقة الفضية» / "Opens with
  the Silver card", linking to /wallet.
- `components/safe.ts`: "wallet" in `PAGES_ADDED_LATER`, `APP_PAGES` and `DASHBOARD_PAGES`. `app/robots.ts`:
  `/wallet` is private.

## Tables, columns and settings added (no existing row is rewritten)

- `store_orders`: the new columns are filled only by new status changes and new orders. Old rows stay NULL.
  - `delivered_at TIMESTAMPTZ`.
  - `commission_bp INTEGER`.
  - `commission_hours INTEGER`.
  - Index `store_orders_delivered`.
- `payments`: old rows stay NULL, so they don't count as commission.
  - `purpose TEXT`, with CHECK NULL or 'commission' (`payments_purpose_check`, added only if missing).
  - `notice_id BIGINT`, referencing `commission_notices`.
  - Index `payments_commission`.
- New table `shop_commission`: per-store overrides, where NULL means use the default.
  - Columns: `account_id` (PK), `rate_bp`, `pay_hours`, `grace_days`, `level_silver`, `level_gold`, `level_black`,
    `updated_by`, `updated_at`.
- New table `commission_notices`:
  - Columns: `id`, `public_id` (64 hex), `account_id`, `amount`, `note` (sealed), `file_name` (sealed), `data`
    (sealed bytes), `mime`, `bytes`, `status` (waiting/confirmed/rejected), `reason` (sealed), `payment_id`,
    `reviewed_by`, `reviewed_at`, `request_key`, `created_at`.
  - A unique index allows one waiting notice per store.
- New table `cliq_kept`: the grandfathered stores.
  - Filled once, guarded by the `start_seeds` key `cliq-kept`.
  - The insert is `INSERT … SELECT` from `shops` where `store_pays` contains `cliq`, OR (`store_pays IS NULL AND
    published`).
- Settings (platform_settings; Diwan > Settings). All are **sample values**:
  - `commission` = `{ rateBp: 250 (2.5%), payHours: 72, graceDays: 7, silver: 20, gold: 75, black: 100 }`.
  - `commission_payee` = `{ cliqAlias: "BASTAH", cliqName: "BASTAH LLC", bank: { en: "Arab Bank", ar: "البنك العربي" },
    accountName: "BASTAH LLC", iban: "JO00 0000 0000 0000 0000 0000 0000 00" }`.

## How CliQ gating and grandfathering work
- `cliqOpen` = the store's card is ≥ Silver (delivered orders ≥ the effective `silver`) OR the store is in `cliq_kept`.
- Server:
  - `placeStoreOrder` refuses CliQ when it is not open: the order fails with "invalid pay" and `choices` are sent
    back.
  - The public store sends `pays` without CliQ.
  - The store save's readiness check (`sellPlatform(id)`) does the same.
- Client: `PaysPicker` greys CliQ out. The Wallet tile shows the veil.
- Card (Visa/Mastercard) is unchanged: it is still the platform switch, so checkout still offers it if Diwan has it
  on, while the Wallet tile says "Coming soon". See decisions.

## NOT verified
- **End to end, never run against a database.** That covers: an order is delivered → the commission is due →
  the merchant sends the proof → it shows in Diwan → staff confirm → the due amount drops. DB access was refused,
  because reading `.env` and connecting with the documented local credentials were both denied by the permission
  classifier. So the schema SQL, every new route, the Diwan store-page section, the settings cards and the
  `cliq_kept` seed have been **type-checked only**.
- **Visual check.**
  - Seen: only the Arabic Wallet page as a guest (empty store, so no DB), desktop at 1440×900. Layout, card, figures,
    strip, tiles (CliQ veil, «قريبًا!») and the empty table looked right.
  - Not seen: English, the 3 pop-ups (pay, card, flow), 1366×768 fit, under 900px, the due/late states
    with real numbers, and any Diwan page.
  - One open visual question: in the Arabic screenshot the head's progress-ring button showed a **light-blue ring**.
    Computed styles were correct (grey track, orange arc, no outline), so the cause wasn't found. Check it.
- Screenshots (temporary, in the session scratchpad): `C:\Users\saadx\AppData\Local\Temp\claude\s\569677049508\scratchpad\wallet-build\wallet-ar.png`
  and `wallet-ar-full.png`.

## Known gaps / TODOs
- **No return period exists in the app** (the return policy is free text). The hours to pay start at delivery for
  every order; this is marked `TODO(return period)` in `server/commission.ts`. «في فترة الإرجاع» is supported but
  never produced.
- **Date picker:** native date fields in a popover. `TODO(date picker)` in `Wallet.tsx`: swap in the easyui Date
  Picker when it is built.
- The Wallet's ways-to-pay switches are links to Delivery options, not real toggles there.
- The "watch the level-up" replay is skipped, as the brief said.
- No email for the two new notices (bell only).
- Hand-added orders (store_data "seen-orders", written by the browser) are **not** counted for commission or the
  card.
- Old delivered orders have no `delivered_at`. Their delivery time is read as `COALESCE(delivered_at, ship_at,
  updated_at)`, which is approximate.
- `Wallet.tsx` passes `lang` into `Figures` through a small `t("ar","en")` trick; tidy it up.
- New words not in the mock-up (please approve, AR + EN):
  - The rejected-notice line «لم نتمكّن من تأكيد دفعتك الأخيرة: …» / "We couldn't confirm your last payment: …".
  - File too big «الملف أكبر من 5 ميجابايت…».
  - Send failure «لم يُرسل الإشعار…».
  - Already waiting «أرسلت إشعارًا من قبل…».
  - The load error «تعذّر تحميل المحفظة الآن…».
  - The bell words for confirmed/rejected.
  - The PaysPicker lock line (taken from the mock-up's «تُفتح مع البطاقة الفضية»).
  - All the Diwan copy.

## Owner decisions to confirm
1. **Rate snapshot per order:** an order keeps the rate and hours it had when it was placed (matches the terms). The
   alternative is always using the current values.
2. **Commission base:** products after discount, without the delivery fee. The alternative is the order total.
3. **What counts:** store orders only. Hand-added orders are left out. Card/CliQ orders count only once marked paid.
   Refunds owe nothing; cancelled orders are not listed.
4. **Paying toward commission:** payments cover the oldest due commission first (FIFO). Due = all-time owed −
   confirmed commission payments.
5. **Past the grace period** the pill still says «متأخرة · مهلة السماح», with 0 days left. Should it get its own
   wording?
6. **Grandfathering rule:** a store keeps CliQ if it chose CliQ, or never chose its ways to pay AND is published.
   Should unpublished stores with no choice saved be included too?
7. **Card checkout:** it is still offered when Diwan has card on, while the Wallet says "Coming soon". Should card be
   turned off at checkout as well?
8. **The store number** on the card and in the transfer note is the account id. Is that right?
9. **"Mark a payment as received"** has the commission checkbox off by default. Should it default to on?
10. **Confirm flow:** staff can change the confirmed amount (it defaults to the notice amount) and pick the method:
    CliQ or bank.
11. **Card thresholds:** decided (owner, 14 Dec 2026): every store has the same thresholds, set in Diwan's Settings;
    a store's page no longer sets its own, and any saved before are ignored.
12. **Menu icon:** it is single-tone like the bar's other icons, not two-tone. The page's own icons follow the
    two-tone rule.

## Exact next steps to finish
1. Get local DB access approved (`DATABASE_URL`, e.g. the README's `postgres://dukkan:pw@localhost:5432/dukkan`),
   or run on a test server.
2. Run dev. Turbopack needs a temporary `turbopack: { root: "C:/Users/saadx/Desktop" }` in `next.config.mjs`; never
   commit it, and delete `AGENTS.md` and revert `next-env.d.ts` afterwards. Then check that the schema applies
   cleanly and that `cliq_kept` was seeded once.
3. End to end:
   - Place a store order (cash) and mark it delivered.
   - The Wallet shows it as due.
   - Pay pop-up → attach a proof → send. The stamp shows and the button turns into the small stamp.
   - In Diwan, the store page shows the notice and the Payments page shows the waiting card. Confirm with the
     password: the Wallet due drops and the bell says confirmed.
   - Reject one: the reason shows on the Wallet and in the bell.
4. In Diwan > Settings, change the rate, hours and thresholds and the payee. Set a store override and clear it
   again. Check the audit lines.
5. CliQ gate: a store below Silver and not in `cliq_kept` → CliQ is hidden in checkout, refused by the API, and
   greyed out in Delivery. Grandfathered and Silver stores keep it.
6. Visual pass:
   - The Wallet in AR and EN, light and dark, at 1440 and 1366×768 (the pay pop-up must fit; the slip may scroll),
     and under 900px (the pop-up stacks).
   - All 3 pop-ups, the Diwan store page and the settings cards.
   - Fix the progress-ring blue tint.
   - Screenshot into the scratchpad `wallet-build` folder.
7. Get the owner's answers on the decisions above and the new copy; then push to the open PR and run
   `/greptile-style-review`.
