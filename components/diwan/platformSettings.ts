import { latin } from "../digits";
import { cleanEmail, cleanLine, cleanLines, cleanMoney, visibleLength } from "../safe";
import { ARCHIVE_DEFAULT, archiveHoursOf, type ArchiveSetting } from "../orderArchive";

/* The platform settings Diwan can change (platform_settings rows), their starting values and the rules each value must pass.
   Plain TypeScript with no browser APIs: the settings route runs the same clean functions on every value it is sent, and the
   settings page uses the types and the starting values. A clean function gives null when the value can't be used. */

/* Bastah takes no PayPal (removed 2026-11-16): a saved setting that still has it is read without it */
export const PAY_METHODS = ["cod", "cliq", "card"] as const;
export type PayMethod = (typeof PAY_METHODS)[number];
/* note: the line shown under the way to pay at checkout, in English and Arabic (either may be empty; components/platformPublic.ts
   noteFor shows the other language when the visitor's is empty) */
export type PaymentMethods = Record<PayMethod, { on: boolean; note: Bi }>;
/** The ways the theme checkout can take a merchant's payment (it has no cash): only the ones Diwan has on are offered */
export const THEME_PAYS = ["card", "cliq"] as const satisfies readonly PayMethod[];
export type ThemePay = (typeof THEME_PAYS)[number];
/** Whether the theme checkout really takes the merchant's money. Not yet: app/api/themes/purchase only records the theme,
    its listed price and the way to pay that was picked. So Diwan shows a theme "bought" as a theme chosen, not charged,
    and never counts it as money received (Payments, Settings' ways to pay, Themes). Turn on with a real checkout. */
export const THEME_CHECKOUT_CHARGES = false;
export type Bi = { en: string; ar: string };
/* Bastah Ship, Bastah's own delivery service: its flat price per order (also what a store's customer pays for delivery), the
   cities it picks up from, the short line under the price, the points listed beside it and its delivery speeds (`levels`).
   `former`: the names its cities had before Diwan renamed them (kept by the server, never edited: formerAfter) */
export type DukkanShip = { price: number; cities: Bi[]; policy: Bi; features: Bi[]; levels: ShipLevels; rules: DeliveryRules; former?: FormerCity[] };
/* A name (English or Arabic) a city of Bastah Ship's list had before it was renamed, and the English name of that city
   now. A store keeps its pickup city as the merchant saved it (his setup, shops.pickup_city), so a renamed city must
   still be found under its old name (shipCityOf), or every store there would read "no longer picks up from" it. */
export type FormerCity = { name: string; en: string };
/* the most former names kept (the oldest go first) */
const FORMER_MAX = 120;

/* Free delivery and speeds, for every store (owner, 14 Dec 2026: "all those details should be changeable"; "own
   courier speeds optional, they fill them as they want, Bastah Ship adjustable from Diwan"). Kept with Bastah Ship's
   setting because its page edits the speeds; the own-courier part is for stores that deliver with their own courier.
   - freeChoice: a merchant chooses which speeds his free delivery covers (the Delivery page). Off: what Diwan sets in
     freeDefault holds for every store, whatever he chose (his choice is kept for when it is on again).
   - freeDefault: the speeds free delivery covers besides standard (always covered) for a store that has not chosen:
     Bastah Ship's express and same day, and a merchant's own courier options (`own`). Starts at standard only.
   - ownSpeeds: a merchant with his own courier may add his own delivery options (a name, a price and a time he writes,
     each switched on or off; safeOrder OwnSpeed). Off: his checkout offers his one fee, as before, and the server
     refuses any other option (his options stay saved for when it is on again).
   - ownMax: the most of those options one store's checkout offers (1 to LIMITS.ownSpeedsMax).
   SAMPLE values, not decided: staff change them in Diwan > Bastah Ship > Settings (safeOrder freeKeys, ownSpeeds). */
export type DeliveryRules = { freeChoice: boolean; freeDefault: { express: boolean; sameDay: boolean; own: boolean }; ownSpeeds: boolean; ownMax: number };
const RULES_DEFAULTS: DeliveryRules = { freeChoice: true, freeDefault: { express: false, sameDay: false, own: false }, ownSpeeds: true, ownMax: 4 };

/* Bastah Ship's delivery speeds (spec 13 Dec 2026, docs/ship-options-spec.md): standard (the price above, every city it
   serves, always on), express and same day. Bastah's team switches each faster one on or off and sets its price, the time
   the customer reads and the cities it runs in (English names from `cities`; null: every city Bastah Ship serves). Same
   day also has a cut-off: the hour (Jordan time, 1-23) after which it is not offered that day. A merchant then picks
   which of the ones that are on his customers can choose (his setup's shipping.speeds); the customer picks at checkout
   and the server prices it from here (components/safeOrder.ts shipSpeeds). Not decided yet (owner): every value is a
   sample staff change in Diwan. */
export const SHIP_LEVELS = ["standard", "express", "sameDay"] as const;
export type ShipLevel = (typeof SHIP_LEVELS)[number];
/** The faster speeds, the ones Diwan switches on and a merchant chooses to offer */
export const FAST_LEVELS = ["express", "sameDay"] as const satisfies readonly ShipLevel[];
export type FastLevel = (typeof FAST_LEVELS)[number];
export type ShipSpeed = { on: boolean; price: number; time: Bi; cities: string[] | null };
/* `on`: the speed choice as a whole (owner rule, 13 Dec 2026: every option can be switched off in Diwan). Off: no
   merchant sees the speeds and no customer can pick one; Bastah Ship is its one standard price, exactly as before. */
export type ShipLevels = { on: boolean; standard: { time: Bi }; express: ShipSpeed; sameDay: ShipSpeed & { cutoff: number } };
/** Each speed's name, as the merchant, the customer and Diwan read it */
export const LEVEL_NAMES: Record<ShipLevel, Bi> = {
  standard: { en: "Standard", ar: "عادي" },
  express: { en: "Express", ar: "سريع" },
  sameDay: { en: "Same day", ar: "في نفس اليوم" },
};
/* SAMPLE values, not decided (owner, 13 Dec 2026): standard in 2-3 working days; express 4.000 JOD next day in every city
   Bastah Ship serves; same day 6.000 JOD in Amman for orders before 1 pm, off until staff turn it on */
const LEVEL_DEFAULTS: ShipLevels = {
  on: true,
  standard: { time: { en: "in 2–3 working days", ar: "خلال 2–3 أيام عمل" } },
  express: { on: true, price: 4, time: { en: "next day", ar: "في اليوم التالي" }, cities: null },
  sameDay: { on: false, price: 6, time: { en: "today, for orders before 1 pm", ar: "اليوم، للطلبات قبل 1 ظهرًا" }, cities: ["Amman"], cutoff: 13 },
};
export type LegalTemplate = { title: Bi; body: Bi };
/* The return, terms and privacy pages a new store starts with (the merchant edits his own copy) */
export const LEGAL_PAGES = ["returns", "terms", "privacy"] as const;
export type LegalPage = (typeof LEGAL_PAGES)[number];
export type StoreLegalTemplates = Record<LegalPage, LegalTemplate>;
/* How a merchant reaches Bastah's own support team: shown on the suspended-store page and the website's contact lines.
   An empty field is left out wherever it would be shown. */
export type SupportContact = { phone: string; whatsapp: string; email: string };

/* Bastah's commission and the Bastah Card (components/commission.ts, server/commission.ts). Not decided yet (owner,
   12 Dec 2026): these are sample starting values staff change in Diwan, and a store can have its own rate, hours and
   grace on its Diwan page (shop_commission); the card thresholds are the same for every store (owner, 14 Dec 2026). rateBp: the commission in hundredths of a percent (250 = 2.5%) of each delivered order's products
   after the discount; payHours: the hours the merchant has to pay it, counted from the end of the store's return period
   for the order (from delivery while there is none); graceDays: the grace after it is late; silver / gold / black: the
   delivered orders each card needs (the Purple card is the start, 0). */
export type CommissionSettings = { rateBp: number; payHours: number; graceDays: number; silver: number; gold: number; black: number };
/* Where merchants pay Bastah its commission, shown on the Wallet's pay slip: the CliQ alias and the name on it, the bank
   (both languages), the account name and the IBAN */
export type CommissionPayee = { cliqAlias: string; cliqName: string; bank: Bi; accountName: string; iban: string };
/* The merchant home page's extras (components/Dashboard.tsx): goalColor = no longer used (the goal bar's colour option
   was removed, owner 16 Dec 2026; kept in the type so saved values still read);
   changeBadges = each figure of the month summary shows its change from the same days of last month (off: no badges).
   Both sample values (13 Dec 2026). */
export type HomeOptions = { goalColor: boolean; changeBadges: boolean };
/* Automatic reminders of abandoned carts (Marketing > Automatic reminders, server/storeCarts.ts; owner, 16 Dec 2026:
   automatic only, no button that sends to all). `on`: whether any store's reminders go out at all (off: the sweep sends
   none and the merchant's page says they are off). The limits every store's reminders keep, so no store can use them to
   flood a mailbox (all SAMPLE values, not decided by the owner):
   - max: the most reminders one cart gets (the merchant picks up to this many steps);
   - gapHours: the least time between two reminders of one cart (the merchant's later steps are never closer);
   - storeDay: the most reminders one store sends in 24 hours;
   - addressDay: the most reminders one email address gets in 24 hours, from all stores together.
   A row saved before these limits existed ({ on, remindAll }) keeps its `on` and gets the starting limits. */
export type CartReminders = { on: boolean; max: number; gapHours: number; storeDay: number; addressDay: number };
/** Cart reminders' starting values (SAMPLE, 16 Dec 2026): see CartReminders */
export const CART_REMINDER_DEFAULTS: CartReminders = { on: true, max: 3, gapHours: 24, storeDay: 100, addressDay: 3 };
/* The info pages' full-page editor (components/InfoPages.tsx), each part with its own switch in Diwan (rule: every new
   option has one, enforced by the server; a save can't add a part that is off, and a page that already had it keeps
   it stored, unused, for when it is on again: server/infoPages.ts):
   - rich: the formatting bar (headings, bold, links, lists...). Off: merchants write plain text and a store shows every
     page as plain text.
   - auto: «استخدم السياسة التلقائية» on the return, terms and privacy policies (their text follows Diwan's templates
     above). Off: the switch is not shown and every policy shows the text it has saved.
   - ownPolicies: «+ سياسة جديدة», policies of his own listed with Bastah's three. Off: the button is not shown and
     such a policy is listed as an ordinary page. */
export type InfoPagesSwitches = { rich: boolean; auto: boolean; ownPolicies: boolean };
/* The emails a store's customer gets after each step of his order (components/orderNoticeRules.ts, server/orderNotices.ts):
   each step on or off for every store (off: merchants don't see it and nothing is sent), and the most of them one store
   can send in a day (a sample value, not decided: a guard against a store emailing addresses that never ordered) */
/* `received`: the «وصلنا طلبك» email the moment the customer places his order (owner, 15 Dec 2026) */
export type OrderNotices = { received: boolean; confirmed: boolean; shipping: boolean; delivered: boolean; refund: boolean; perDay: number };
/* Whether a store's campaign emails count who opened them and who pressed their button (server/campaigns.ts). Off: new
   campaigns carry no counting, the merchant sees no Opened / Clicked numbers, and the counting links record nothing. */
export type CampaignTracking = { on: boolean };
/* The merchant Reports page's newer parts, each switched on or off by staff: activity, the «نشاط متجرك» card (orders,
   sales and visits by day and by hour; off: the card is gone and GET /api/visits leaves out the visits by hour); files,
   making and keeping reports to download as CSV or PDF («إنشاء تقرير» / «إدارة التقارير»; off: the buttons are gone and
   the server keeps no saved report list) */
export type ReportsFeatures = { activity: boolean; files: boolean };

/* The Discounts page's four kinds and its options (13 Dec 2026), each one Bastah can switch off for every store (owner's
   rule: every option has its switch in Diwan): amount off products, buy X get Y, amount off the order, free delivery;
   automatic discounts (no code), who can use one (new or returning customers), once per customer, combining discounts,
   free delivery to chosen cities, free delivery only up to a fee, and a minimum number of pieces.
   Off: merchants don't see it on the Discounts page, and a discount that uses it is not applied at any checkout (the
   cart and the server leave it out: components/discounts.ts discountAllowed). */
export const DISCOUNT_FEATURES = ["prod", "bxgy", "order", "ship", "auto", "who", "oneEach", "combine", "cities", "cap", "minQty"] as const;
export type DiscountFeature = (typeof DISCOUNT_FEATURES)[number];
export type DiscountFeatures = Record<DiscountFeature, boolean>;
/* A merchant's objection to the commission (his Wallet's «اعترض على العمولة», server/objections.ts): on = merchants can
   raise new ones (off: the Wallet shows no button and the server refuses new ones; open ones still show and staff still
   answer them); reviewDays = the working days Bastah's team usually takes to answer, told to the merchant on his case
   stub. Both sample values (owner, 13 Dec 2026). */
export type CommissionObjection = { on: boolean; reviewDays: number };
/* The limit on guessing a store's discount codes (owner, decision #36, 17 Dec 2026; server/couponGuesses.ts): only
   wrong codes count, and a right code is never refused for anyone else's guesses.
   - visitorStore: wrong codes one visitor (network address) may type in `blockHours` at one store, counted per store
     only (owner, 17 Dec 2026: "count per stores": mobile carriers put many customers behind one address);
   - visitor: the older count at every store together, no longer used (owner, 17 Dec 2026); still read and saved so
     settings saved before keep working;
   - blockHours: past visitorStore, that visitor can't try a code at that store for this many hours;
   - store: wrong codes at one store from every visitor together in 15 minutes, much higher: past it, a visitor's next
     wrong code there blocks him at that store at once (many addresses can't share out the guessing), while right codes
     still go through.
   10 wrong codes and 2 hours are the owner's numbers; the store ceiling (300, the old store-wide allowance) is a sample. */
export type CouponGuesses = { visitor: number; visitorStore: number; blockHours: number; store: number };
export const COUPON_GUESS_DEFAULTS: CouponGuesses = { visitor: 10, visitorStore: 10, blockHours: 2, store: 300 };

/* How often a store may send campaigns (server/campaigns.ts; owner, 19 Dec 2026: "we don't want him to spam his
   customers"):
   - perDay: the most campaigns one store can start in a day, Jordan time (was the fixed CAMPAIGNS_PER_DAY, 3);
   - gapDays: a customer gets at most one of the same store's campaigns in this many days. When a campaign starts,
     anyone who got (or is still getting) one of that store's campaigns that started within gapDays is left out of it
     and counted as such; the merchant sees how many, before sending and in the campaign's details. 0: no gap.
   3 and 3 are the owner's numbers. */
export type CampaignLimits = { perDay: number; gapDays: number };
export const CAMPAIGN_LIMIT_DEFAULTS: CampaignLimits = { perDay: 3, gapDays: 3 };

/* Sales tax (VAT) on a store's products (owner, 19 Dec 2026: product prices are tax-included; components/reportFacts.ts):
   - rates: the rates a merchant can choose for a product, in hundredths of a percent (1600 = 16%), each once;
   - standard: the rate a product has while he has chosen none (one of `rates`).
   Only a store registered for sales tax (its invoice settings: taxOn and a tax number) uses them: each order line keeps
   its product's rate when it is sold, so a change here only reaches lines sold after it. Jordan's general rate is 16%,
   with lower rates for some goods: SAMPLE values, to be confirmed with an accountant (owner). */
export type SalesTax = { rates: number[]; standard: number };
export const SALES_TAX_DEFAULTS: SalesTax = { rates: [1600, 1000, 800, 500, 400, 200, 100, 0], standard: 1600 };

export type PlatformSettings = {
  payment_methods: PaymentMethods;
  dukkan_ship: DukkanShip;
  store_legal_templates: StoreLegalTemplates;
  support_contact: SupportContact;
  /* how soon Bastah's support team usually answers a ticket, in whole hours (1 to 168, a week): the merchant Support
     page says "We usually reply within N hours." */
  support_reply_hours: number;
  commission: CommissionSettings;
  commission_payee: CommissionPayee;
  info_pages: InfoPagesSwitches;
  order_notices: OrderNotices;
  campaign_tracking: CampaignTracking;
  reports_features: ReportsFeatures;
  /* the merchant's order archive (components/orderArchive.ts): whether there is one, and the time a delivered order
     leaves the board by itself until the merchant chooses his own (hours; 0: only when he moves it) */
  order_archive: ArchiveSetting;
  discount_features: DiscountFeatures;
  commission_objection: CommissionObjection;
  coupon_guesses: CouponGuesses;
  campaign_limits: CampaignLimits;
  sales_tax: SalesTax;
  /* whether merchants can open and print an order's A4 invoice («الفاتورة» on an order, components/InvoiceSheet.tsx
     OrderInvoice). Owner's rule (13 Dec 2026): every option can be switched on and off in Diwan. Starts on. */
  invoice_printing: { on: boolean };
  /* whether a merchant's invoices carry his watermark and stamp (the two pictures of «تخصيص الفواتير», components/Invoices.tsx).
     Off: the page hides both boxes, no invoice draws them, and a save of the store's invoice settings keeps the
     watermark and stamp the server already has (server/invoiceMarks.ts). Owner's rule: every new feature has its switch
     in Diwan. Starts on. */
  invoice_marks: { on: boolean };
  /* whether a store's invoice is emailed to its customer at the order status the merchant chose («متى تُرسل الفاتورة»,
     components/Invoices.tsx; server/invoiceEmails.ts), as a link to the invoice's page. Off: the page hides that choice,
     no invoice email is sent, and the invoice links already sent open no invoice. Owner's rule: every new feature has
     its switch in Diwan. Starts on. days: how long a link opens its invoice from when the email was sent (1 to 365;
     the link carries its sending time under its signature, server/invoiceEmails.ts), read when the link is opened, so a
     change here also applies to the links already sent. */
  invoice_emails: { on: boolean; days: number };
  /* whether a merchant's dashboard pops up «طلب جديد #n» in the corner when a customer's order arrives while it is open
     (components/dash/Toast.tsx, mock-up html:199-210). Off: the order still reaches the bell and the Orders page, with no
     pop-up. Owner's rule (13 Dec 2026): every new feature can be switched on and off in Diwan. Starts on. */
  new_order_popup: { on: boolean };
  home_options: HomeOptions;
  /* The product editor's «الإشعارات» / "Alerts" section (Products.tsx): the low-stock number and how the warning reaches
     the merchant, and the back-in-stock number and how customers are told. Off: the section is hidden and the server
     keeps each product's saved alert values as they were (server/productAlerts.ts). */
  product_alerts: { on: boolean };
  cart_reminders: CartReminders;
  /* the QR code card on the merchant's Store link page (its logo switch, black or purple, PNG / SVG download). Off: the
     card is gone from the page, and the store's QR choices ("seen-store-qr") are refused by app/api/store */
  store_qr: { on: boolean };
  /* whether Bastah's own campaigns to merchants count how many were opened (Diwan's «فتح» column, the redesign mock-up
     html:1334): a tiny picture in each email reports one open per merchant, counted only, never shown as who. Off: no
     new campaign carries the picture and opens that come in are not counted. Starts on. */
  merchant_campaign_opens: { on: boolean };
  /* whether a store opens to customers by itself when its merchant finishes the setup (the designer's first save). Off
     (owner, 15 Dec 2026): it is saved closed, "ready", and opens only when he opens it himself (the home page's «افتح
     متجرك», or the account menu's switch); app/api/store PUT keeps it closed on that save whatever the page sent. On: it
     opens with that save, as it did before. */
  setup_auto_open: { on: boolean };
  /* whether a store's customer may give only an email at checkout, no phone (owner, 15 Dec 2026), for an order nobody
     delivers: pickup, or a basket of products that are not delivered (codes, services). A delivered order always needs a
     phone, whatever this says (the courier calls him). Off: every order needs a phone, the email stays optional.
     server/storeOrders.ts reads it for every order (components/safeOrder.ts checkCheckout emailOnly) */
  email_checkout: { on: boolean };
  /* The «كيف سمعت عن بسطة؟» / "How did you hear about Bastah?" pop-up a new merchant gets once, right after he is signed
     in (owner, 15 Dec 2026; components/HeardAbout.tsx). `on`: whether it is asked at all (off: nobody is asked, and the
     server refuses answers: app/api/account/heard-about). `choices`: the answers he can tap, in order, each with a fixed
     id the answers are counted by (Diwan's funnel page) and its words; `other`: an «أخرى» / "Other" choice at the end,
     with a short optional line of his own. Not decided by the owner: the starting list is a sample staff change here. */
  heard_about: HeardAboutSetting;
  /* whether merchants may get their 2-step sign-in code by WhatsApp to a phone they verified (owner, 15 Dec 2026),
     besides by email. Off: the phone is not offered in Settings or the 2-step ask, turning it on with a phone is refused
     (app/api/auth/totp/setup), and accounts that chose it get their codes by email until it is back on
     (server/twoStep.ts). Needs WhatsApp set up too (server/whatsapp.ts): without it, the phone is not offered whatever
     this says. Starts off, until WhatsApp is set up. */
  two_step_phone: { on: boolean };
  /* the most WhatsApp messages Bastah sends in a day, all stores and accounts together (server/whatsapp.ts
     sendWhatsAppCode counts every one), so nobody can run up the WhatsApp bill by asking for code after code. Past it,
     no message goes out until the day's count comes down: a 2-step code then goes to the account's email instead
     (server/twoStep.ts), as when Meta refuses one. The key keeps its first name (codes were to go by SMS before
     WhatsApp, 15 Dec 2026), so values saved under it and Diwan's activity log stay as they are. Not decided by the
     owner: the starting number is a sample staff change here. */
  sms_daily_cap: { perDay: number };
  /* The Products page's «استيراد من إنستغرام» / "Import from Instagram" (owner, 15 Dec 2026; components/InstagramImport.tsx):
     a merchant pastes his Instagram access token, sees his posts and adds them as hidden products, in one go. `on`:
     whether merchants have it at all (off: the button is gone and app/api/instagram refuses every call). `maxPosts`: the
     most posts read from his account and shown to pick from, newest first, which is also the most one import adds. Not
     decided by the owner: the starting number is a sample staff change here. */
  instagram_import: { on: boolean; maxPosts: number };
  /* The Store link page's «اربط نطاقك الخاص» / "Connect your own domain" (owner, 16 Dec 2026; components/CustomDomainCard.tsx):
     a merchant points a domain he already owns at Bastah with a CNAME record. `on`: whether merchants have it at all
     (off: the card is gone and app/api/shop/domain refuses every call with 403 "off"; domains already connected keep
     their rows). Starts on as a SAMPLE, not decided by the owner. */
  custom_domains: { on: boolean };
  /* A store's «لغة المتجر» / "Store language" (owner, 16 and 18 Dec 2026; the setup's Store identity step and the
     designer's, kept in the store design as header.storeLanguage beside header.showLanguage, components/storeEnglish.ts).
     On: a store in one language, Arabic or English (a new store: Arabic), is in it only (no language button, every visitor
     and his checkout, order page and emails in it: app/[slug], server/storeEnglish.ts), and its merchant's forms ask his
     words in it only; a store in both gets the language button and a 4-second notice that he writes every text in both.
     Off: the choice is hidden and every store is in both languages as before (the visitor's language, the language button
     as the header's own switch). Starts on. */
  store_english: { on: boolean };
  /* Product colours (owner, 16 Dec 2026; the product form's «ألوان المنتج», components/ColoursEditor.tsx): colours inside
     the one product, each with its swatch, its own pictures if he wants and its own stock (per size for clothing and
     shoes). Off: the product form hides colours, the store shows no colour and sells every product as having none
     (server/storeOrders.ts catalogOf, server/publicStore.ts), and a save keeps the colours the server has
     (server/productColours.ts): nothing saved is deleted. Starts on. */
  product_colours: { on: boolean };
  /* «القائمة الكبيرة والروابط للتصنيفات» / "Mega menu and category links" (owner, 16 Dec 2026; components/storefront/
     categoryLinks.ts, MegaMenu.tsx): a header link can be a dropdown (all the categories, or links he picks) and any link of
     the design can lead to a category. Off: the designer hides both, and every store draws such links as plain ones
     (server/publicStore.ts sends the design without them: categoryLinks.ts withoutMegaMenu); nothing saved is changed. Starts on. */
  mega_menu: { on: boolean };
  /* «الأكثر مبيعًا» / "Best selling" sort of a store's category pages and search results (owner, decision #24, 17 Dec 2026):
     the server sends each product only its place in the store's sales (1 = sold the most; server/publicStore.ts, from the
     online sales counted on each product), never how many sold, and the store reads no orders. Off: no places are sent
     and shoppers are not offered the sort. On by default (the owner chose to have it). */
  best_selling: { on: boolean };
};
/** One answer of the "How did you hear about Bastah?" pop-up: its id (a-z, 0-9 and "-", never "other" or "skip") and words */
export type HeardChoice = { id: string; en: string; ar: string };
export type HeardAboutSetting = { on: boolean; choices: HeardChoice[]; other: boolean };
/* the answers kept for the pop-up's own buttons, never a choice's id */
export const HEARD_RESERVED = ["other", "skip"] as const;
export const okHeardId = (id: unknown): id is string => typeof id === "string" && /^[a-z0-9-]{1,24}$/.test(id) && !(HEARD_RESERVED as readonly string[]).includes(id);
export type SettingKey = keyof PlatformSettings;

/* Bastah once sold domains, with a "domain_prices" setting; it no longer does, so that key is gone from here (a merchant
   may connect a domain he already owns since 16 Dec 2026: custom_domains, a switch only; buying one comes later). The same goes for "trial_days": Bastah has no plans and no free trial.
   Removed on 2026-11-16: "shipping_companies" (a list of couriers nothing outside this settings page ever read: a merchant
   names his own delivery partner), and "default_themes" and "seo_defaults", which are now set in the code
   (components/platformDefaults.ts). A row still saved under any of these keys is never read, sent or shown. */
export const SETTING_KEYS: SettingKey[] = ["payment_methods", "dukkan_ship", "store_legal_templates", "support_contact", "support_reply_hours", "commission", "commission_payee", "invoice_printing", "invoice_marks", "invoice_emails", "new_order_popup", "home_options", "product_alerts", "cart_reminders", "store_qr", "info_pages", "order_notices", "campaign_tracking", "reports_features", "order_archive", "discount_features", "merchant_campaign_opens", "commission_objection", "setup_auto_open", "email_checkout", "heard_about", "two_step_phone", "sms_daily_cap", "instagram_import", "custom_domains", "store_english", "product_colours", "mega_menu", "best_selling", "coupon_guesses", "campaign_limits", "sales_tax"];
/* What any visitor's page may read (GET /api/platform/settings): prices, ways to pay and texts every store shows anyway,
   whether merchants can print an order's invoice, whether a new order pops up on their dashboard, whether they can send
   cart reminders, which parts of the info pages editor and the reports page are on, and the discount switches (the
   merchant's Discounts page shows only the kinds and options that are on).
   The commission and where it is paid are not: a signed-in merchant reads his own on his Wallet (GET /api/wallet), with
   his store's own values. Bastah's support contact is public on purpose: a suspended merchant reads it without being
   signed in. The home page's switches (home_options) are only on/off for what a merchant's own home page shows. */
/* The order archive's switch and starting time are no secret: the merchant pages read them (a store's own time comes with
   its orders, GET /api/orders). Nor is the custom domains switch: the Store link page hides its card with it, nor the
   stores' English switch (the designer shows it or the header's language button by it). */
export const PUBLIC_KEYS = ["payment_methods", "dukkan_ship", "store_legal_templates", "support_contact", "support_reply_hours", "invoice_printing", "invoice_marks", "invoice_emails", "new_order_popup", "home_options", "product_alerts", "cart_reminders", "store_qr", "info_pages", "reports_features", "order_archive", "discount_features", "setup_auto_open", "email_checkout", "custom_domains", "store_english", "product_colours", "mega_menu", "best_selling", "sales_tax"] as const satisfies readonly SettingKey[];
export type PublicKey = (typeof PUBLIC_KEYS)[number];
export type PublicSettings = Pick<PlatformSettings, PublicKey>;

/* The pages every new store starts with, as they were written in the code before Diwan could change them */
const LEGAL_DEFAULTS: StoreLegalTemplates = {
  returns: {
    title: { en: "Return and exchange policy", ar: "سياسة الاستبدال والاسترجاع" },
    body: {
      en: "Return and exchange policy\n\nYou can return or exchange an item within 7 days of receiving it, as long as it is unused and in its original packaging.\n\nTo start a return, contact the store with your order number. Once we receive the item and check it, we refund the amount using the same payment method, or exchange it for another item.\n\nDelivery fees are not refunded unless the item arrived damaged or was not what you ordered.",
      ar: "سياسة الاستبدال والاسترجاع\n\nيمكنك إرجاع المنتج أو استبداله خلال 7 أيام من استلامه، بشرط أن يكون غير مستخدم وفي عبوته الأصلية.\n\nللبدء بطلب الإرجاع، تواصل مع المتجر ومعك رقم الطلب. بعد استلام المنتج وفحصه، نعيد المبلغ بنفس طريقة الدفع أو نستبدله بمنتج آخر.\n\nلا تُسترد رسوم التوصيل إلا إذا وصل المنتج تالفًا أو مختلفًا عمّا طلبته.",
    },
  },
  terms: {
    title: { en: "Terms and conditions", ar: "الشروط والأحكام" },
    body: {
      en: "Terms and conditions\n\nBy using this store and placing an order you agree to these terms.\n\nPrices are shown in Jordanian dinars. We may cancel an order if a product is unavailable or a price was shown by mistake, and in that case you are refunded in full.\n\nAll content on this store, including text, images and logos, belongs to the store and may not be used without permission.\n\nThe store may update these terms from time to time. The version published here is the one that applies.",
      ar: "الشروط والأحكام\n\nباستخدامك هذا المتجر وإتمامك طلبًا فإنك توافق على هذه الأحكام.\n\nتُعرض الأسعار بالدينار الأردني. يحق للمتجر إلغاء الطلب إذا كان المنتج غير متوفر أو عُرض بسعر خاطئ، وفي هذه الحالة يُعاد إليك المبلغ كاملًا.\n\nجميع محتويات المتجر، بما في ذلك النصوص والصور والشعارات، ملك للمتجر ولا يجوز استخدامها دون إذن.\n\nقد يحدّث المتجر هذه الأحكام من وقت لآخر، والنسخة المنشورة هنا هي المعتمدة.",
    },
  },
  privacy: {
    title: { en: "Privacy policy", ar: "سياسة الخصوصية" },
    body: {
      en: "Privacy policy\n\nWe collect only what we need to process your order: your name, phone number, email and delivery address.\n\nWe use this information to prepare and deliver your order and to contact you about it. We do not sell your personal information.\n\nYou can ask us to see, correct or delete your information at any time by contacting the store.",
      ar: "سياسة الخصوصية\n\nنجمع فقط ما نحتاجه لإتمام طلبك: اسمك ورقم جوالك وبريدك الإلكتروني وعنوان التوصيل.\n\nنستخدم هذه المعلومات لتجهيز طلبك وتوصيله والتواصل معك بشأنه. ولا نبيع بياناتك الشخصية.\n\nيمكنك في أي وقت أن تطلب الاطلاع على بياناتك أو تصحيحها أو حذفها بالتواصل مع المتجر.",
    },
  },
};

/** Used while a setting has never been saved: what the pages did before Diwan could change it, so nothing moves until staff
    save something */
export const SETTING_DEFAULTS: PlatformSettings = {
  payment_methods: {
    /* the store checkout offers cash, CliQ and card, and the theme checkout card and CliQ */
    cod: { on: true, note: { en: "", ar: "" } },
    cliq: { on: true, note: { en: "", ar: "" } },
    /* off until card payments are built (owner, 14 Dec 2026): checkout would offer a card that charges nothing */
    card: { on: false, note: { en: "", ar: "" } },
  },
  dukkan_ship: {
    price: 3,
    cities: [
      { en: "Irbid", ar: "إربد" },
      { en: "Amman", ar: "عمّان" },
      { en: "Salt", ar: "السلط" },
    ],
    policy: { en: "Billed per order. No monthly fee and no contract.", ar: "تُحتسب لكل طلب. بلا اشتراك شهري ولا عقود." },
    features: [
      { en: "Pickup from your address", ar: "استلام من عنوانك" },
      { en: "Tracking for every order", ar: "تتبّع لكل طلب" },
      { en: "Flat price, no contracts", ar: "سعر ثابت بلا عقود" },
    ],
    levels: LEVEL_DEFAULTS,
    rules: RULES_DEFAULTS,
  },
  store_legal_templates: LEGAL_DEFAULTS,
  /* the email the website gave before; no phone or WhatsApp until staff write a real one (the old +962 6 000 0000 was a placeholder) */
  support_contact: { phone: "", whatsapp: "", email: "hello@bastah.store" },
  support_reply_hours: 2,
  /* SAMPLE values, not decided (owner, 12 Dec 2026): 2.5%, 72 hours to pay, 7 days' grace; Silver at 5 delivered
     orders (it opens CliQ; owner 16 Dec 2026, was 20), Gold at 75, the top card at 100 */
  commission: { rateBp: 250, payHours: 72, graceDays: 7, silver: 5, gold: 75, black: 100 },
  /* SAMPLE account details, not a real account: staff write the real ones in Diwan before launch */
  commission_payee: {
    cliqAlias: "BASTAH",
    cliqName: "BASTAH LLC",
    bank: { en: "Arab Bank", ar: "البنك العربي" },
    accountName: "BASTAH LLC",
    iban: "JO00 0000 0000 0000 0000 0000 0000 00",
  },
  /* SAMPLE default: the editor as the mock-up has it, every part on; staff can switch each off */
  info_pages: { rich: true, auto: true, ownPolicies: true },
  /* every step on (each store still chooses its own; the refund email starts off there); SAMPLE limit of 200 a day */
  order_notices: { received: true, confirmed: true, shipping: true, delivered: true, refund: true, perDay: 200 },
  campaign_tracking: { on: true },
  /* SAMPLE: both on, as the mock-up draws the page (owner decides whether they stay) */
  reports_features: { activity: true, files: true },
  /* SAMPLE values, not decided (owner, 13 Dec 2026): the archive on, delivered orders leave the board after 2 days */
  order_archive: ARCHIVE_DEFAULT,
  /* SAMPLE starting value (not decided): every kind and option of the Discounts page on */
  discount_features: { prod: true, bxgy: true, order: true, ship: true, auto: true, who: true, oneEach: true, combine: true, cities: true, cap: true, minQty: true },
  /* SAMPLE values (owner, 13 Dec 2026): objections on, answered within 3 working days */
  commission_objection: { on: true, reviewDays: 3 },
  /* SAMPLE starting value (owner, 13 Dec 2026): on */
  invoice_printing: { on: true },
  /* SAMPLE starting value (14 Dec 2026): on */
  invoice_marks: { on: true },
  /* SAMPLE starting values (14 Dec 2026): on; a link opens its invoice for 90 days (owner, 14 Dec 2026) */
  invoice_emails: { on: true, days: 90 },
  /* SAMPLE starting value (13 Dec 2026): on, as in the mock-up */
  new_order_popup: { on: true },
  /* SAMPLE values (13 Dec 2026): both on, as the owner's mock-up shows the home page */
  home_options: { goalColor: false, changeBadges: true },
  /* SAMPLE: on, as the mock-up shows the section (owner's switch in Diwan) */
  product_alerts: { on: true },
  /* SAMPLE starting values (16 Dec 2026), not decided: on; 3 reminders a cart at most, a day apart; 100 a store and 3 an
     address in 24 hours (the numbers the manual reminders had) */
  cart_reminders: CART_REMINDER_DEFAULTS,
  /* 10 wrong codes, then 2 hours (owner, 17 Dec 2026); the store ceiling is a SAMPLE */
  coupon_guesses: COUPON_GUESS_DEFAULTS,
  /* 3 campaigns a day, and one campaign a customer every 3 days (owner, 19 Dec 2026) */
  campaign_limits: CAMPAIGN_LIMIT_DEFAULTS,
  /* SAMPLE rates (19 Dec 2026): Jordan's 16% general rate as the standard; the owner confirms the list with an accountant */
  sales_tax: SALES_TAX_DEFAULTS,
  /* SAMPLE default: on, as the mock-up shows it (13 Dec 2026) */
  store_qr: { on: true },
  /* SAMPLE starting value (13 Dec 2026): on */
  merchant_campaign_opens: { on: true },
  /* off (owner, 15 Dec 2026): a store stays closed after its setup until its merchant opens it */
  setup_auto_open: { on: false },
  /* on (owner, 15 Dec 2026): a pickup or not-delivered order can be placed with an email alone */
  email_checkout: { on: true },
  /* on (owner, 15 Dec 2026); the choices are a SAMPLE starting list for Jordan, not decided */
  heard_about: {
    on: true,
    choices: [
      /* social media is one choice, not one per app (owner, 15 Dec 2026) */
      { id: "social", en: "Social media", ar: "وسائل التواصل الاجتماعي" },
      { id: "google", en: "Google search", ar: "بحث جوجل" },
      { id: "friend", en: "A friend or another store owner", ar: "صديق أو صاحب متجر آخر" },
    ],
    other: true,
  },
  /* off until WhatsApp is set up (15 Dec 2026): 2-step codes by email only */
  two_step_phone: { on: false },
  /* SAMPLE value (15 Dec 2026), not decided: 500 WhatsApp messages a day for all of Bastah */
  sms_daily_cap: { perDay: 500 },
  /* on (owner asked for it, 15 Dec 2026); 200 posts is a SAMPLE value, not decided */
  instagram_import: { on: true, maxPosts: 200 },
  /* on as a SAMPLE (16 Dec 2026), not decided: merchants can connect a domain they own */
  custom_domains: { on: true },
  /* on (owner, 16 Dec 2026): a store is Arabic only until its merchant turns English on */
  store_english: { on: true },
  /* on (owner, 16 Dec 2026): merchants can give a product colours */
  product_colours: { on: true },
  /* on (owner, 16 Dec 2026): header dropdowns and links to categories */
  mega_menu: { on: true },
  /* on (owner, decision #24, 17 Dec 2026): shoppers can sort by best selling */
  best_selling: { on: true },
};

/* The info pages a store starts with, from the legal pages' text (Diwan's templates): the return policy, the terms and the
   privacy policy, ids 1 to 3. Their "created" times are fixed, so the same starting page made in two places (a browser,
   or the copy the server keeps for a store when it goes live: server/legalPages.ts) counts as one page when the lists are
   merged (components/listMerge.ts sameMaking), not as two. */
const STARTER_MADE = Date.UTC(2026, 0, 1);
export function starterLegalPages(t: StoreLegalTemplates) {
  const list = [
    { type: 1 as const, page: t.returns },
    { type: 2 as const, page: t.terms },
    { type: 2 as const, page: t.privacy },
  ];
  return list.map(({ type, page }, i) => ({ id: i + 1, type, published: true, footer: true, title: { ...page.title }, content: { ...page.body }, created: STARTER_MADE - i * 1000 }));
}
/* Until 23 Nov 2026 (PR #21) the starting pages took the time the list was first made as their "created" time, and a
   new page could take a deleted page's id (so a page the merchant added could have id 3). A page with id 1 to 3 made
   after that is a starting page only when it carries the fixed time; one made before it can't be told apart, so it
   still counts (as it did). */
const FIXED_STARTERS_SINCE = Date.UTC(2026, 10, 23, 18, 30);
/** Which legal template a starting page (ids 1 to 3, of the matching type, made as a starting page: its "created" time)
    came from, or null for any other page. A page the merchant added himself never gets the template's text. */
export function legalTemplateOf(page: { id: number; type: number; created: number }): LegalPage | null {
  const i = page.id - 1;
  const k = (["returns", "terms", "privacy"] as const)[i];
  if (!k || page.type !== (k === "returns" ? 1 : 2)) return null;
  return page.created === STARTER_MADE - i * 1000 || page.created < FIXED_STARTERS_SINCE ? k : null;
}

/** Which of Bastah's three policies a page is: the one it was made as from its empty row (its "legal" field, since
    13 Dec 2026), or a starting page of an older store (legalTemplateOf). Null for any other page. */
export function legalOf(page: { id: number; type: number; created: number; legal?: unknown }): LegalPage | null {
  if (typeof page.legal === "string" && (LEGAL_PAGES as readonly string[]).includes(page.legal)) return page.legal as LegalPage;
  return legalTemplateOf(page);
}

/** The id, type and "created" time a policy made from its empty row gets: those of the starting page it would have been
    (so older pages and lists still know it as that policy, legalTemplateOf), unless that id is taken by another page */
export function legalStarter(k: LegalPage): { id: number; type: 1 | 2; created: number } {
  const i = LEGAL_PAGES.indexOf(k);
  return { id: i + 1, type: k === "returns" ? 1 : 2, created: STARTER_MADE - i * 1000 };
}

/* Since 13 Dec 2026 a new store's policies start empty (owner, 9 Dec; the mock-up): he fills one with «استخدم السياسة
   التلقائية» or writes it. A store that went live before then keeps the filled copy it was given (server/legalPages.ts). */
export const EMPTY_POLICIES_SINCE = Date.UTC(2026, 11, 13, 21, 0);

type ShownPage = { id: number; type: number; created: number; legal?: unknown; auto?: unknown; rich?: unknown; title: Bi; content: Bi };
/** The pages as the store shows them, by Diwan's switches: a policy with «استخدم السياسة التلقائية» on shows Diwan's
    template as it is now (its text "updates with it"), and with the formatting switched off a page shows its plain
    text. The same on the server (server/publicStore.ts) and in his own preview (storefront/useStoreData.ts). */
export function pagesForShow<P extends ShownPage>(pages: P[], templates: StoreLegalTemplates, sw: InfoPagesSwitches): P[] {
  return pages.map((p) => {
    const k = sw.auto && p.auto === true ? legalOf(p) : null;
    if (k) {
      const { rich: _r, ...rest } = p;
      return { ...rest, title: { ...templates[k].title }, content: { ...templates[k].body } } as P;
    }
    if (!sw.rich && p.rich !== undefined) {
      const { rich: _r, ...rest } = p;
      return rest as P;
    }
    return p;
  });
}

export const LIMITS = {
  city: 40, note: 200,
  /* the most sales tax rates Diwan can offer merchants (SalesTax.rates) */
  taxRates: 12,
  shipPrice: 100, shipCities: 30, shipTime: 60,
  /* the most own-courier delivery options Diwan can let one store offer (DeliveryRules.ownMax) */
  ownSpeedsMax: 8, shipPolicy: 200, shipFeatures: 8, shipFeature: 80, legalTitle: 80, legalBody: 6000,
  supportNumber: 20, supportEmail: 120,
  replyHoursMin: 1, replyHoursMax: 168,
  /* the commission: at most 50% (5000 hundredths of a percent), 1 hour to 30 days to pay, up to 90 days' grace, and a
     card at most 100,000 delivered orders away */
  rateBpMax: 5000, payHoursMin: 1, payHoursMax: 720, graceDaysMax: 90, levelMax: 100_000,
  payeeLine: 80, cliqAlias: 40, iban: 42,
  /* a store's order emails in a day: 1 to 100,000 */
  noticesPerDayMax: 100_000,
  /* the WhatsApp messages Bastah sends in a day, all together: 1 to 100,000 */
  smsPerDayMax: 100_000,
  /* the working days an objection usually takes to answer: 1 to 30 */
  reviewDaysMax: 30,
  /* the days an emailed invoice link keeps opening its invoice: 1 to 365 */
  invoiceLinkDaysMax: 365,
  /* the "How did you hear about Bastah?" pop-up: at most 12 choices of 40 letters, and his own words with «أخرى» at most
     120 letters */
  heardChoices: 12, heardChoice: 40, heardNote: 120,
  /* the most Instagram posts read and imported at a time: 1 to 1,000 */
  instagramPostsMax: 1_000,
  /* cart reminders: at most 3 a cart (the merchant's page has three steps), 24 hours to 7 days apart (the page's later
     steps start at 1 day), up to 10,000 a store and 20 an address in 24 hours */
  cartRemindMax: 3, cartGapHoursMin: 24, cartGapHoursMax: 168, cartStoreDayMax: 10_000, cartAddressDayMax: 20,
  /* coupon guessing: 1 to 1,000 wrong codes a visitor, 1 to 72 hours blocked, 1 to 100,000 a store in 15 minutes */
  couponWrongMax: 1_000, couponBlockHoursMax: 72, couponStoreMax: 100_000,
  /* store campaigns: 1 to 20 a day, and 0 (no gap) to 60 days between two to the same customer */
  campaignsPerDayMax: 20, campaignGapDaysMax: 60,
};

/** A whole number from `min` to `max`, typed or sent as a number (Arabic digits too), or null */
export function wholeIn(v: unknown, min: number, max: number): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && /^\s*\d{1,9}\s*$/.test(latin(v)) ? Number(latin(v)) : NaN;
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

/** A commission rate typed as a percent ("2.5", "2,5", "٢٫٥": at most two decimals) in hundredths of a percent (250), or null */
export function rateBpOf(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? wholeIn(Math.round(v * 100), 0, LIMITS.rateBpMax) : null;
  if (typeof v !== "string") return null;
  const t = latin(v).trim().replace(/[٫,]/g, ".");
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(t)) return null;
  return wholeIn(Math.round(Number(t) * 100), 0, LIMITS.rateBpMax);
}

/** The three card thresholds in order (Silver below Gold below Black), or null */
export function okLevels(silver: number, gold: number, black: number): boolean {
  return silver >= 1 && silver < gold && gold < black && black <= LIMITS.levelMax;
}

/** An IBAN as staff write it: letters, digits and spaces, 15 to 34 letters and digits; kept as written (upper case) */
export function okIban(v: string): boolean {
  const t = v.replace(/\s+/g, "");
  return /^[A-Za-z]{2}\d{2}[A-Za-z0-9]{11,30}$/.test(t);
}

/** A support phone or WhatsApp number as staff write it: empty, or 8 to 15 digits with only spaces, dashes, brackets and
    a leading + around them. Kept as written, so it shows the way staff spaced it. */
export function okSupportNumber(v: string): boolean {
  const t = latin(v).trim();
  if (!t) return true;
  const digits = t.replace(/\D/g, "").length;
  return /^\+?[\d\s\-()]+$/.test(t) && digits >= 8 && digits <= 15;
}

/** A support email: empty, or one that looks like an address */
export const okSupportEmail = (v: string): boolean => !v.trim() || !!cleanEmail(v);

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);

/* English and Arabic of one line, both written (null when either is missing) */
function biLine(v: unknown, max: number): Bi | null {
  if (!isObj(v)) return null;
  const en = cleanLine(v.en, max);
  const ar = cleanLine(v.ar, max);
  return visibleLength(en) && visibleLength(ar) ? { en, ar } : null;
}

/* A list of English and Arabic lines: null when one of them is half written or there are too many */
function biList(v: unknown, maxItems: number, max: number): Bi[] | null {
  if (!Array.isArray(v) || v.length > maxItems) return null;
  const out: Bi[] = [];
  for (const x of v) {
    const b = biLine(x, max);
    if (!b) return null;
    if (!out.some((y) => y.en.toLowerCase() === b.en.toLowerCase())) out.push(b);
  }
  return out;
}

/* One faster speed as saved: switched on or off, its price, its time in both languages, and its cities (English names of
   Bastah Ship's own `served` cities; null: all of them). A city Bastah Ship no longer serves is dropped, never refused:
   the Cities card saves the list on its own, and taking a city off must not stop that save. null: unusable. */
function speedOf(v: unknown, served: Bi[]): ShipSpeed | null {
  if (!isObj(v) || typeof v.on !== "boolean") return null;
  const p = cleanMoney(typeof v.price === "number" ? String(v.price) : v.price, LIMITS.shipPrice);
  const time = biLine(v.time, LIMITS.shipTime);
  if (p === "" || !time) return null;
  if (v.cities !== null && !Array.isArray(v.cities)) return null;
  const cities = Array.isArray(v.cities) ? served.filter((c) => (v.cities as unknown[]).some((x) => x === c.en || x === c.ar)).map((c) => c.en) : null;
  return { on: v.on, price: Number(p), time, cities };
}

/** A dukkan_ship value about to be saved (`v`, as sent or merged, not yet cleaned) with the faster speeds' cities
    following the cities of this save (`moves`: cityMoves from `was`, the value saved before): each name a speed holds is
    looked up in `was` (its name then in either language, or one it had before a rename: shipCityOf) and replaced by the
    English name that city has now. So a speed keeps running in a city renamed in place, deleted and written again under
    the same Arabic name, or renamed while a Speeds draft was open (speedOf drops a name no longer on the list). A city
    taken off keeps its old name, which speedOf then drops. Anything else is left as it is, for cleanSetting to judge. */
export function followSpeedCities(v: unknown, was: DukkanShip, moves: { from: Bi; to: Bi | null }[]): unknown {
  if (!isObj(v) || !isObj(v.levels)) return v;
  const name = (x: unknown) => {
    if (typeof x !== "string") return x;
    const old = shipCityOf(was, x);
    const to = old && moves.find((m) => m.from.en === old.en)?.to;
    return to ? to.en : x;
  };
  const move = (s: unknown) => (isObj(s) && Array.isArray(s.cities) ? { ...s, cities: s.cities.map(name) } : s);
  return { ...v, levels: { ...v.levels, express: move(v.levels.express), sameDay: move(v.levels.sameDay) } };
}

/* The former names of a dukkan_ship value: only those of a city still on the list and not the name of a city on it now
   (a city named so again is that city); one name once, the newest kept. Anything unusable is left out, never refused. */
function formerOf(v: unknown, cities: Bi[]): FormerCity[] {
  if (!Array.isArray(v)) return [];
  const out: FormerCity[] = [];
  for (const x of v.slice().reverse()) {
    if (!isObj(x)) continue;
    const name = cleanLine(x.name, LIMITS.city);
    const en = cleanLine(x.en, LIMITS.city);
    if (!visibleLength(name) || !cities.some((c) => c.en === en) || cities.some((c) => c.en === name || c.ar === name)) continue;
    if (!out.some((y) => y.name === name)) out.push({ name, en });
    if (out.length >= FORMER_MAX) break;
  }
  return out.reverse();
}

/** The city of Bastah Ship's list a saved pickup city is (its name now in either language, or a name it had before
    Diwan renamed it), or undefined when the list no longer has it. "" is no city. */
export function shipCityOf(v: Pick<DukkanShip, "cities" | "former">, name: string): Bi | undefined {
  if (!name) return undefined;
  const now = v.cities.find((c) => c.en === name || c.ar === name);
  if (now) return now;
  const en = v.former?.find((f) => f.name === name)?.en;
  return en === undefined ? undefined : v.cities.find((c) => c.en === en);
}

/** What each city of a save's `before` list became in its `after` list: the same English name, a rename the Cities card
    sent (`renamed`: English name before → after), or the same Arabic name (its English name changed); `to` null: taken
    off the list */
export function cityMoves(before: Bi[], after: Bi[], renamed: ReadonlyMap<string, string>): { from: Bi; to: Bi | null }[] {
  return before.map((from) => {
    const ren = renamed.get(from.en);
    const to = after.find((c) => c.en === from.en) ?? (ren !== undefined ? after.find((c) => c.en === ren) : undefined) ?? after.find((c) => c.ar === from.ar) ?? null;
    return { from, to };
  });
}

/** The former names after a save (`moves`: cityMoves): the ones kept before, following their city if it was renamed now
    (dropped with a city taken off), and each name a renamed city had in this save, in either language */
export function formerAfter(before: DukkanShip, after: Bi[], moves: { from: Bi; to: Bi | null }[]): FormerCity[] {
  const target = (en: string) => moves.find((m) => m.from.en === en)?.to?.en ?? null;
  const kept = (before.former ?? []).flatMap((f) => {
    const en = target(f.en);
    return en === null ? [] : [{ name: f.name, en }];
  });
  const added = moves.flatMap(({ from, to }) => (to ? [from.en, from.ar].filter((n) => n !== to.en && n !== to.ar).map((name) => ({ name, en: to.en })) : []));
  return formerOf([...kept, ...added], after);
}

/** The faster speeds a Bastah Ship value has switched on with no city at all: such a speed would stop everywhere while
    merchants still offer it, so the server refuses any save that leaves one, whatever the save changed (a city taken
    off or renamed by another staff member while a Speeds draft was open, a speed switched on again with none, ...) */
export function speedsWithoutCity(v: DukkanShip): FastLevel[] {
  if (!v.levels.on) return [];
  return FAST_LEVELS.filter((k) => {
    const cities = v.levels[k].cities;
    return v.levels[k].on && cities !== null && cities.length === 0;
  });
}

/* The delivery speeds of a dukkan_ship value. Saved before speeds existed (no `levels`): the sample ones, so an older
   setting still reads and nothing a store offers changes (a merchant offers only standard until he picks more). */
function levelsOf(v: unknown, served: Bi[]): ShipLevels | null {
  if (v === undefined) return { ...LEVEL_DEFAULTS, express: { ...LEVEL_DEFAULTS.express }, sameDay: { ...LEVEL_DEFAULTS.sameDay, cities: speedOf(LEVEL_DEFAULTS.sameDay, served)?.cities ?? [] } };
  if (!isObj(v) || typeof v.on !== "boolean" || !isObj(v.standard) || !isObj(v.sameDay)) return null;
  const time = biLine(v.standard.time, LIMITS.shipTime);
  const express = speedOf(v.express, served);
  const sameDay = speedOf(v.sameDay, served);
  /* a whole hour from 1 am to 11 pm (0 would mean never) */
  const cutoff = wholeIn(v.sameDay.cutoff, 1, 23);
  if (!time || !express || !sameDay || cutoff === null) return null;
  return { on: v.on, standard: { time }, express, sameDay: { ...sameDay, cutoff } };
}

/* The free delivery and own-courier rules of a dukkan_ship value. Saved before they existed (no `rules`): the starting
   ones, so nothing a store offers changes. Anything that is not true/false or a whole number in range: null (refused). */
function rulesOf(v: unknown): DeliveryRules | null {
  const d = RULES_DEFAULTS;
  if (v === undefined) return { ...d, freeDefault: { ...d.freeDefault } };
  if (!isObj(v)) return null;
  const fd = v.freeDefault === undefined ? {} : v.freeDefault;
  if (!isObj(fd)) return null;
  /* each one missing (saved before it existed) keeps its starting value; one of the wrong kind refuses the whole */
  const bool = (x: unknown, def: boolean) => (x === undefined ? def : typeof x === "boolean" ? x : null);
  const out = {
    freeChoice: bool(v.freeChoice, d.freeChoice),
    freeDefault: { express: bool(fd.express, d.freeDefault.express), sameDay: bool(fd.sameDay, d.freeDefault.sameDay), own: bool(fd.own, d.freeDefault.own) },
    ownSpeeds: bool(v.ownSpeeds, d.ownSpeeds),
    ownMax: v.ownMax === undefined ? d.ownMax : wholeIn(v.ownMax, 1, LIMITS.ownSpeedsMax),
  };
  if (out.freeChoice === null || out.ownSpeeds === null || out.ownMax === null || Object.values(out.freeDefault).some((x) => x === null)) return null;
  return out as DeliveryRules;
}

/* A checkout note: { en, ar }, each one optional. Before 2026-11-17 it was one plain string; such a saved note still reads,
   put in the box of the language it is written in (Arabic letters: Arabic), so nothing staff wrote is lost and the page
   shows it in both languages until staff write the other one. */
function payNoteOf(v: unknown): Bi {
  if (typeof v === "string") {
    const t = cleanLine(v, LIMITS.note);
    return /[؀-ۿ]/.test(t) ? { en: "", ar: t } : { en: t, ar: "" };
  }
  if (!isObj(v)) return { en: "", ar: "" };
  return { en: cleanLine(v.en ?? "", LIMITS.note), ar: cleanLine(v.ar ?? "", LIMITS.note) };
}

/** Checks one setting against its rules (null when the value can't be used) */
export function cleanSetting(key: SettingKey, v: unknown): PlatformSettings[SettingKey] | null {
  switch (key) {
    case "payment_methods": {
      if (!isObj(v)) return null;
      const out = {} as PaymentMethods;
      for (const m of PAY_METHODS) {
        const x = v[m];
        if (!isObj(x) || typeof x.on !== "boolean") return null;
        out[m] = { on: x.on, note: payNoteOf(x.note) };
      }
      return out;
    }

    case "dukkan_ship": {
      if (!isObj(v)) return null;
      const p = cleanMoney(typeof v.price === "number" ? String(v.price) : v.price, LIMITS.shipPrice);
      const cities = biList(v.cities, LIMITS.shipCities, LIMITS.city);
      const features = biList(v.features, LIMITS.shipFeatures, LIMITS.shipFeature);
      /* a pickup city has to be offered, or no store could choose Bastah Ship */
      if (p === "" || !cities?.length || !features || !isObj(v.policy)) return null;
      const levels = levelsOf(v.levels, cities);
      const rules = rulesOf(v.rules);
      if (!levels || !rules) return null;
      const former = formerOf(v.former, cities);
      return { price: Number(p), cities, features, policy: { en: cleanLine(v.policy.en, LIMITS.shipPolicy), ar: cleanLine(v.policy.ar, LIMITS.shipPolicy) }, levels, rules, ...(former.length ? { former } : {}) };
    }

    case "store_legal_templates": {
      if (!isObj(v)) return null;
      const out = {} as StoreLegalTemplates;
      for (const k of LEGAL_PAGES) {
        const x = v[k];
        if (!isObj(x)) return null;
        const title = biLine(x.title, LIMITS.legalTitle);
        if (!title || !isObj(x.body)) return null;
        const body = { en: cleanLines(x.body.en, LIMITS.legalBody), ar: cleanLines(x.body.ar, LIMITS.legalBody) };
        if (visibleLength(body.en) < 3 || visibleLength(body.ar) < 3) return null;
        out[k] = { title, body };
      }
      return out;
    }

    case "support_contact": {
      if (!isObj(v)) return null;
      /* a number with letters in it or a half-written email is refused, never saved cut down to something else */
      const line = (x: unknown, max: number) => (typeof x === "string" && x.trim().length > max ? null : cleanLine(latin(typeof x === "string" ? x : ""), max));
      const phone = line(v.phone, LIMITS.supportNumber);
      const whatsapp = line(v.whatsapp, LIMITS.supportNumber);
      const email = line(v.email, LIMITS.supportEmail);
      if (phone === null || whatsapp === null || email === null) return null;
      if (!okSupportNumber(phone) || !okSupportNumber(whatsapp) || !okSupportEmail(email)) return null;
      return { phone, whatsapp, email: email ? cleanEmail(email) : "" };
    }

    case "support_reply_hours": {
      /* a whole number of hours, 1 to 168 (written in Arabic digits too); anything else is refused, never rounded */
      const n = typeof v === "number" ? v : typeof v === "string" && /^\s*\d{1,3}\s*$/.test(latin(v)) ? Number(latin(v)) : NaN;
      return Number.isInteger(n) && n >= LIMITS.replyHoursMin && n <= LIMITS.replyHoursMax ? n : null;
    }

    case "commission": {
      /* each a whole number in its range (the rate in hundredths of a percent), the cards in order; anything else is
         refused, never rounded or cut */
      if (!isObj(v)) return null;
      const rateBp = wholeIn(v.rateBp, 0, LIMITS.rateBpMax);
      const payHours = wholeIn(v.payHours, LIMITS.payHoursMin, LIMITS.payHoursMax);
      const graceDays = wholeIn(v.graceDays, 0, LIMITS.graceDaysMax);
      const silver = wholeIn(v.silver, 1, LIMITS.levelMax);
      const gold = wholeIn(v.gold, 1, LIMITS.levelMax);
      const black = wholeIn(v.black, 1, LIMITS.levelMax);
      if (rateBp === null || payHours === null || graceDays === null || silver === null || gold === null || black === null) return null;
      if (!okLevels(silver, gold, black)) return null;
      return { rateBp, payHours, graceDays, silver, gold, black };
    }

    case "info_pages": {
      if (!isObj(v) || typeof v.rich !== "boolean" || typeof v.auto !== "boolean" || typeof v.ownPolicies !== "boolean") return null;
      return { rich: v.rich, auto: v.auto, ownPolicies: v.ownPolicies };
    }

    case "commission_payee": {
      /* every line written (the slip shows each one), the IBAN in its shape; too long is refused, never cut */
      if (!isObj(v) || !isObj(v.bank)) return null;
      const line = (x: unknown, max: number) => (typeof x === "string" && x.trim() && x.replace(/\s+/g, " ").trim().length <= max ? cleanLine(x, max) : null);
      const cliqAlias = line(v.cliqAlias, LIMITS.cliqAlias);
      const cliqName = line(v.cliqName, LIMITS.payeeLine);
      const accountName = line(v.accountName, LIMITS.payeeLine);
      const bankEn = line(v.bank.en, LIMITS.payeeLine);
      const bankAr = line(v.bank.ar, LIMITS.payeeLine);
      const iban = line(typeof v.iban === "string" ? latin(v.iban).toUpperCase() : v.iban, LIMITS.iban);
      if (!cliqAlias || !cliqName || !accountName || !bankEn || !bankAr || !iban || !okIban(iban)) return null;
      return { cliqAlias, cliqName, bank: { en: bankEn, ar: bankAr }, accountName, iban };
    }

    case "commission_objection": {
      /* on or off, and a whole number of working days from 1 to 30; anything else is refused, never rounded */
      if (!isObj(v) || typeof v.on !== "boolean") return null;
      const reviewDays = wholeIn(v.reviewDays, 1, LIMITS.reviewDaysMax);
      return reviewDays === null ? null : { on: v.on, reviewDays };
    }
    case "discount_features": {
      /* each switch on or off; one missing (a value saved before it existed) keeps its starting value */
      if (!isObj(v)) return null;
      const out = { ...SETTING_DEFAULTS.discount_features };
      for (const k of DISCOUNT_FEATURES) {
        if (v[k] === undefined) continue;
        if (typeof v[k] !== "boolean") return null;
        out[k] = v[k] as boolean;
      }
      return out;
    }
    case "order_archive": {
      /* the switch and one of the times a merchant can choose (components/orderArchive.ts ARCHIVE_HOURS) */
      if (!isObj(v) || typeof v.on !== "boolean") return null;
      const hours = archiveHoursOf(v.hours);
      return hours === null ? null : { on: v.on, hours };
    }
    case "reports_features": {
      if (!isObj(v) || typeof v.activity !== "boolean" || typeof v.files !== "boolean") return null;
      return { activity: v.activity, files: v.files };
    }
    case "order_notices": {
      /* four switches and a whole number; anything else is refused, never guessed */
      if (!isObj(v)) return null;
      const perDay = wholeIn(v.perDay, 1, LIMITS.noticesPerDayMax);
      /* (a row saved before the «وصلنا طلبك» email existed has no `received`: it starts on, the owner's default) */
      const received = v.received === undefined ? true : v.received;
      const steps = [received, v.confirmed, v.shipping, v.delivered, v.refund];
      if (perDay === null || steps.some((x) => typeof x !== "boolean")) return null;
      return { received: received as boolean, confirmed: v.confirmed as boolean, shipping: v.shipping as boolean, delivered: v.delivered as boolean, refund: v.refund as boolean, perDay };
    }

    case "instagram_import": {
      /* the switch and a whole number; anything else is refused, never rounded */
      if (!isObj(v) || typeof v.on !== "boolean") return null;
      const maxPosts = wholeIn(v.maxPosts, 1, LIMITS.instagramPostsMax);
      return maxPosts === null ? null : { on: v.on, maxPosts };
    }

    case "sms_daily_cap": {
      /* a whole number; anything else is refused, never rounded */
      if (!isObj(v)) return null;
      const perDay = wholeIn(v.perDay, 1, LIMITS.smsPerDayMax);
      return perDay === null ? null : { perDay };
    }

    case "campaign_tracking":
    case "invoice_emails": {
      /* the switch and a whole number of days; a row saved before the days existed (only the switch) keeps its switch
         and gets the starting days, anything else wrong is refused */
      if (!isObj(v) || typeof v.on !== "boolean") return null;
      const days = v.days === undefined ? SETTING_DEFAULTS.invoice_emails.days : wholeIn(v.days, 1, LIMITS.invoiceLinkDaysMax);
      return days === null ? null : { on: v.on, days };
    }
    case "invoice_printing":
    case "invoice_marks":
    case "merchant_campaign_opens":
    case "new_order_popup":
    case "product_alerts":
    case "store_qr":
    case "setup_auto_open":
    case "email_checkout":
    case "two_step_phone":
    case "custom_domains":
    case "store_english":
    case "product_colours":
    case "mega_menu":
    case "best_selling":
      return isObj(v) && typeof v.on === "boolean" ? { on: v.on } : null;
    case "heard_about": {
      /* the switch, 1 to 12 choices each with its own id and both languages, and the «أخرى» switch; a choice with one
         language missing or two with the same id is refused, never saved half written */
      if (!isObj(v) || typeof v.on !== "boolean" || !Array.isArray(v.choices)) return null;
      const other = v.other === undefined ? true : v.other;
      if (typeof other !== "boolean" || v.choices.length < 1 || v.choices.length > LIMITS.heardChoices) return null;
      const choices: HeardChoice[] = [];
      for (const x of v.choices) {
        if (!isObj(x) || !okHeardId(x.id) || choices.some((c) => c.id === x.id)) return null;
        const words = biLine(x, LIMITS.heardChoice);
        if (!words) return null;
        choices.push({ id: x.id, ...words });
      }
      return { on: v.on, choices, other };
    }
    case "home_options": {
      /* two on/off switches; anything that is not true or false is refused */
      if (!isObj(v) || typeof v.goalColor !== "boolean" || typeof v.changeBadges !== "boolean") return null;
      return { goalColor: v.goalColor, changeBadges: v.changeBadges };
    }
    case "coupon_guesses": {
      /* four whole numbers; one left out takes its starting value, one sent and wrong is refused, never rounded */
      if (!isObj(v)) return null;
      const num = (k: keyof CouponGuesses, max: number) => (v[k] === undefined ? COUPON_GUESS_DEFAULTS[k] : wholeIn(v[k], 1, max));
      const visitor = num("visitor", LIMITS.couponWrongMax);
      const visitorStore = num("visitorStore", LIMITS.couponWrongMax);
      const blockHours = num("blockHours", LIMITS.couponBlockHoursMax);
      const store = num("store", LIMITS.couponStoreMax);
      if (visitor === null || visitorStore === null || blockHours === null || store === null) return null;
      return { visitor, visitorStore, blockHours, store };
    }
    case "sales_tax": {
      /* 1 to LIMITS.taxRates rates, each a whole number of hundredths of a percent from 0 to 10000 (100%), none twice, and
         the standard one among them; anything else is refused, never rounded */
      if (!isObj(v) || !Array.isArray(v.rates) || v.rates.length < 1 || v.rates.length > LIMITS.taxRates) return null;
      const rates: number[] = [];
      for (const r of v.rates) {
        const bp = wholeIn(r, 0, 10_000);
        if (bp === null || rates.includes(bp)) return null;
        rates.push(bp);
      }
      const standard = wholeIn(v.standard, 0, 10_000);
      return standard === null || !rates.includes(standard) ? null : { rates, standard };
    }
    case "campaign_limits": {
      /* two whole numbers; one left out takes its starting value, one sent and wrong is refused, never rounded */
      if (!isObj(v)) return null;
      const perDay = v.perDay === undefined ? CAMPAIGN_LIMIT_DEFAULTS.perDay : wholeIn(v.perDay, 1, LIMITS.campaignsPerDayMax);
      const gapDays = v.gapDays === undefined ? CAMPAIGN_LIMIT_DEFAULTS.gapDays : wholeIn(v.gapDays, 0, LIMITS.campaignGapDaysMax);
      return perDay === null || gapDays === null ? null : { perDay, gapDays };
    }
    case "cart_reminders": {
      if (!isObj(v) || typeof v.on !== "boolean") return null;
      /* a number left out (a row saved before the limits existed) takes its starting value; one sent and wrong is refused */
      const num = (k: "max" | "gapHours" | "storeDay" | "addressDay", min: number, max: number) => (v[k] === undefined ? CART_REMINDER_DEFAULTS[k] : wholeIn(v[k], min, max));
      const max = num("max", 1, LIMITS.cartRemindMax);
      const gapHours = num("gapHours", LIMITS.cartGapHoursMin, LIMITS.cartGapHoursMax);
      const storeDay = num("storeDay", 1, LIMITS.cartStoreDayMax);
      const addressDay = num("addressDay", 1, LIMITS.cartAddressDayMax);
      if (max === null || gapHours === null || storeDay === null || addressDay === null) return null;
      return { on: v.on, max, gapHours, storeDay, addressDay };
    }
  }
  return null;
}
