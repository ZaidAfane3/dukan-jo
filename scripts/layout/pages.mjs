/* Every page the layout check opens (scripts/check-layout.mjs), and the few it does not, with why. scripts/layout/
   pages.test.ts fails when a page under app/ is in neither list, so a new page gets its line here.

   file:  the page's file under app/ (its /en twin is `en`)
   at:    its address; {name} is filled in from the sample data (seed.mjs `names`)
   who:   "visitor" (nobody signed in), "tour" (the platform tour, /demo), "staff" (Diwan), "shopper" (a customer signed in
          to a store), or a merchant: "merchant" (a running store), "fresh" (just signed up), "gift", "suspended"
   press: how many different buttons to press, one after the other, looking at what each opens (none: only the page)
   steps: presses in an order of their own (a checkout), each looked at: [what it is, code run in the page]
   title: "own" when the tab's title is the store's or a product's own name, not Bastah's words
   to:    where the address goes on to, when it is not the page itself
   missing: true when the address answers 404 on purpose */

const click = (sel) => `(() => { const e = [...document.querySelectorAll(${JSON.stringify(sel)})].find((x) => x.checkVisibility() && !x.disabled); if (!e) throw new Error("nothing to press: " + ${JSON.stringify(sel)}); e.scrollIntoView({ block: "center" }); e.click(); })()`;
const say = (re) => `(() => { const e = [...document.querySelectorAll("button")].filter((x) => x.checkVisibility() && !x.disabled && ${re}.test(x.textContent.trim())).at(-1); if (!e) throw new Error("no button says ${re}"); e.scrollIntoView({ block: "center" }); e.click(); })()`;
const type = (values) => `(() => { for (const [id, v] of Object.entries(${JSON.stringify(values)})) { const e = document.getElementById(id); if (!e) continue; const set = Object.getOwnPropertyDescriptor(e.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, "value").set; set.call(e, v); e.dispatchEvent(new Event("input", { bubbles: true })); } })()`;

const CART = [
  ["added to the basket", say("/^(أضف|Add)/")],
  ["the basket", click("[data-open-cart]")],
  ["the checkout", say("/^(إتمام الطلب|Checkout)/")],
  ["the checkout with empty boxes", say("/^(تأكيد الطلب|Place the order)/")],
  ["the checkout filled in", type({ "co-name": "عبدالرحمن محمود الحوراني", "co-phone": "0795551234", "co-email": "a.customer.with.a.long.address@example.test", "co-address": "شارع وصفي التل، عمارة 114، الطابق الثالث" })],
];

const THEMES = ["dukkan", "mada", "atelier", "lamma"];
const HEADERS = ["button", "links", "pill"].flatMap((s) => ["start", "center", "end"].flatMap((a) => [`${s}-${a}`, `${s}-${a}-logo`]));
const store = (at, more = {}) => ({ file: "[slug]", at, who: "visitor", title: "own", ...more });
const site = (file, more = {}) => ({ file, at: `/${file}`, en: `en/${file}`, who: "visitor", press: 8, ...more });
/* the merchant's pages (app/(merchant): the folder is not in their address) */
const his = (file) => `(merchant)/${file}`;
const tour = (file, press = 40, more = {}) => ({ file: his(file), at: `/${file}`, who: "tour", press, ...more });
const diwan = (file, press = 30, more = {}) => ({ file: `diwan/(console)${file ? `/${file}` : ""}`, at: `/diwan${file ? `/${file}` : ""}`, who: "staff", press, ...more });
const DASHBOARD = ["dashboard", "delivery", "orders", "orders/archive", "orders/invoices", "orders/returns", "products", "marketing/abandoned-carts", "marketing/campaigns", "marketing/discounts", "marketing/emails", "marketing/reminders", "marketing/repurchase", "pages", "pages/mine", "reports", "settings", "settings/notifications", "store-design", "store-link", "support", "themes", "themes/mine", "wallet"];

export const PAGES = [
  /* the website */
  { file: "", at: "/", en: "en", who: "visitor", press: 10 },
  ...["about", "contact", "faq", "pricing", "blog", "industries", "solutions/marketing", "solutions/payments", "solutions/shipping", "solutions/store-design", "solutions/themes"].map((f) => site(f)),
  { file: "industries/[slug]", at: "/industries/digital-products", en: "en/industries/[slug]", who: "visitor" },
  { file: "blog/[slug]", at: "/blog/ramadan-store-checklist", en: "en/blog/[slug]", who: "visitor" },
  { file: his("signup"), at: "/signup", who: "visitor", press: 10 },
  { file: his("signup"), at: "/signup?tab=login", who: "visitor", press: 10 },
  { file: "privacy", at: "/privacy", who: "visitor" },
  { file: "terms", at: "/terms", who: "visitor" },
  { file: "your-store", at: "/your-store", who: "visitor", press: 5 },

  /* the merchant's dashboard: a full store (the tour), and one that just signed up (the empty pages) */
  ...DASHBOARD.map((f) => tour(f)),
  { file: his("from-bastah"), at: "/from-bastah", who: "merchant" },
  { file: his("from-bastah/[slug]"), at: "/from-bastah/photos-0", who: "merchant" },
  { file: his("orders"), at: "/orders?tab=table", who: "tour", press: 40 },
  { file: his("design"), at: "/design", who: "tour", press: 60 },
  { file: his("design"), at: "/design?template=1", who: "staff", press: 60 },
  { file: his("store"), at: "/store", who: "tour", title: "own" },
  { file: his("preview"), at: "/preview", who: "tour", title: "own" },
  ...THEMES.map((t) => ({ file: his("store"), at: `/store?theme=${t === "dukkan" ? "bastah" : t}`, who: "visitor", title: "own" })),
  ...["onboarding", ...DASHBOARD].map((f) => ({ file: his(f), at: `/${f}`, who: "fresh", ...(f === "onboarding" ? { press: 30 } : {}) })),
  ...["dashboard", "orders", "products", "support", "orders/returns", "settings", "reports", "wallet"].map((f) => ({ file: his(f), at: `/${f}`, who: "merchant" })),
  { file: his("dashboard"), at: "/dashboard", who: "gift" },
  { file: his("suspended"), at: "/suspended", who: "suspended" },

  /* the stores */
  ...THEMES.flatMap((t) => [
    store(`/layout-${t}`, { press: 25 }),
    store(`/layout-${t}?p=90`, { press: 20 }),
    store(`/layout-${t}?p=12`, { press: 10 }),
    store(`/layout-${t}?category=عطور`, { press: 12 }),
    store(`/layout-${t}?q=xyzxyz`),
    store(`/layout-${t}?page=returns`),
    store(`/layout-${t}?p=1`, { steps: CART }),
  ]),
  ...HEADERS.map((h) => store(`/layout-${h}`, h.endsWith("start") ? { press: 6 } : {})),
  store("/layout-running?p=1", { steps: [...CART, ["the order placed", say("/^(تأكيد الطلب|Place the order)/")]], sends: true }),
  store("/layout-english", { only: "en" }),
  store("/layout-arabic", { only: "ar" }),
  store("/layout-paused"),
  store("/layout-soon"),
  store("/layout-suspended", { missing: true }),
  store("/layout-over"),
  store("/layout-nobody", { missing: true, title: undefined }),
  ...["orders", "settings"].map((t) => store(`/layout-running?account=${t}`, { who: "shopper", press: 12 })),
  store("/layout-running?account=orders", { press: 4 }),

  /* the pages an email opens */
  { file: "invoice", at: "/invoice?t={invoice}", who: "visitor", title: "own" },
  { file: "invoice", at: "/invoice?t=wrong", who: "visitor", title: "own", missing: true },
  { file: "return", at: "/return", who: "visitor", title: "own" },
  { file: "return", at: "/return{returned}", to: "/layout-running", who: "visitor", title: "own", press: 6 },
  { file: "unsubscribe", at: "/unsubscribe?t={unsub}&l={lang}", who: "visitor" },
  { file: "unsubscribe/bastah", at: "/unsubscribe/bastah?t={bastahUnsub}", who: "visitor" },

  /* Diwan */
  { file: "diwan/login", at: "/diwan/login", who: "visitor", press: 5 },
  ...["", "activity", "announcements", "campaigns", "complaints", "documents", "feedback", "funnel", "marketplace", "merchant-campaigns", "merchant-log", "pages", "payments", "plans", "popups", "settings", "ship", "shops", "staff", "themes", "tickets"].map((f) => diwan(f)),
  diwan("feedback/[number]", 20, { at: "/diwan/feedback/{feedback}" }),
  diwan("tickets/[number]", 20, { at: "/diwan/tickets/{ticket}" }),
  diwan("shops/[id]", 40, { at: "/diwan/shops/{shop}" }),
];

/** Pages under app/ the check does not open on their own, and why */
export const NOT_OPENED = {
  [his("demo")]: "it only starts the tour and goes on to /dashboard; every tour page starts from it",
};

/** What the check finds that is right as it is. page: the address starts with it (none: any page); kind: probe.mjs's word;
    at: matches the element or the words it reports. Each with its reason; never a looser measure. */
export const RIGHT_AS_IT_IS = [
  { page: "/suspended", kind: "error", at: /403 \(Forbidden\) \/api\/auth\/me/, why: "how the page learns that the store is suspended: the browser writes every 403 answer in its console" },
];

/** Buttons that leave the page or end the session: never pressed */
export const NEVER_PRESS = "^(English|العربية|EN|ع|عربي)$|log ?out|sign out|تسجيل الخروج|end the tour|إنهاء الجولة|leave the tour|print|طباعة";
