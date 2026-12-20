import { content } from "./content";
import { ordersCopy } from "./ordersContent";
import { DkIcon, type DkIconName } from "./dash/Icon";
import { DESIGNER_PATH } from "./openDesigner";

/* The dashboard side menu's own list: its entries, their order, names and icons. Kept apart from DashboardBar.tsx so the
   pictures of the menu (Diwan's preview of the dashboard, the landing page's dashboard row: components/DashMenuPicture.tsx)
   read the very same list without loading the whole bar. */

export type Section = "home" | "pages" | "store" | "orders" | "products" | "marketing" | "reports" | "support" | "settings" | "dukkan" | "wallet";

export type MenuEntry = {
  key: string;
  label: string;
  icon: React.ReactNode;
  href?: string;
  section?: Section;
  /* `also`: other addresses that open the same page (the old ones of a page that was merged or renamed), so the menu
     still shows it chosen there; `newTab`: opens in a new tab (the store designer: openDesigner.ts), with a ↗ beside it;
     `page`: the dashboard page that belongs to it, where it shows as the open one */
  sub?: { label: string; href: string | null; also?: string[]; newTab?: boolean; page?: string }[];
};

/* a menu icon: the mock-up's two-tone Keyline drawing (html:1119-1129), 20px */
export const tt = (name: DkIconName) => <DkIcon name={name} size={20} />;

/** The dashboard's side menu: its entries, their icons and links, in the mock-up's order (html:1180 DASH: Home, Orders,
    Products, Wallet, Marketing, Store, Info pages, Reports). Drawn by the bar, and by Diwan's preview of the merchant
    dashboard (components/diwan/MerchantPreview.tsx) and by the landing page's picture of the menu (components/DashMenuPicture.tsx). */
export function menuEntries(lang: "en" | "ar", tour = false): MenuEntry[] {
  const nav = content[lang].onboarding.nav;
  const ar = lang === "ar";
  return [
    { key: "home", label: nav[1], icon: tt("home"), href: "/dashboard", section: "home" },
    {
      key: "orders",
      label: nav[2],
      icon: tt("orders"),
      section: "orders",
      sub: ordersCopy[lang].menu.map((label, i) => ({ label, href: ["/orders", "/orders/invoices"][i] })),
    },
    /* Products folds into its list and SKU, which is shown but can't be opened yet («قريبًا» beside it; owner, 18 Dec 2026) */
    {
      key: "products",
      label: nav[3],
      icon: tt("products"),
      section: "products",
      sub: [
        { label: ar ? "كل المنتجات" : "All products", href: "/products" },
        { label: "SKU", href: null },
      ],
    },
    /* the store's money: sales by way to pay, Bastah's commission and the Bastah Card (components/Wallet.tsx). It folds
       into the wallet and Returns, which is shown but can't be opened yet («قريبًا» beside it, like SKU; owner, 18 Dec
       2026) */
    {
      key: "wallet",
      label: ar ? "المحفظة" : "Wallet",
      icon: tt("card"),
      section: "wallet",
      sub: [
        { label: ar ? "المحفظة" : "Wallet", href: "/wallet", also: ["/wallet/objection"] },
        { label: ar ? "المرتجعات" : "Returns", href: null },
      ],
    },
    {
      key: "marketing",
      label: nav[4],
      icon: tt("marketing"),
      section: "marketing",
      /* the mock-up's five (13 Dec): Discounts takes the place of Coupons and Free delivery, and Customer notifications
         the place of Customer emails. Discounts lives at /marketing/discounts; the old Coupons and Free
         delivery addresses forward there and show Discounts chosen. */
      sub: [
        { label: ar ? "السلات المتروكة" : "Abandoned carts", href: "/marketing/abandoned-carts", also: ["/marketing/reminders"] },
        { label: ar ? "الخصومات" : "Discounts", href: "/marketing/discounts", also: ["/marketing/coupons", "/marketing/free-delivery"] },
        { label: ar ? "حملات تسويقية" : "Campaigns", href: "/marketing/campaigns" },
        { label: ar ? "تذكيرات إعادة الشراء" : "Repurchase reminders", href: "/marketing/repurchase" },
        { label: ar ? "إشعارات العملاء" : "Customer notifications", href: "/marketing/emails" },
      ],
    },
    {
      key: "store",
      label: ar ? "المتجر" : "Store",
      icon: tt("store"),
      section: "store",
      sub: [
        /* the designer opens in a new tab and the dashboard stays (mock-up themes-account.js:257, 271-274); its own
           dashboard page is /store-design (components/StoreDesign.tsx) */
        { label: ar ? "تصميم المتجر" : "Store design", href: DESIGNER_PATH, newTab: true, page: "/store-design" },
        { label: ar ? "رابط المتجر" : "Store link", href: "/store-link" },
        { label: ar ? "ثيماتي" : "My themes", href: "/themes/mine" },
        { label: ar ? "متجر الثيمات" : "Theme store", href: "/themes" },
        ...(tour ? [] : [{ label: ar ? "خيارات التوصيل" : "Delivery options", href: "/delivery" }]),
      ],
    },
    /* Info pages folds into its two screens, as the mock-up has them (html:1180): Bastah's policies and his own (/pages),
       and his other pages (/pages/mine) */
    {
      key: "pages",
      label: ar ? "الصفحات التعريفية" : "Info pages",
      icon: tt("pages"),
      section: "pages",
      sub: [
        { label: ar ? "السياسات" : "Policies", href: "/pages" },
        { label: ar ? "الصفحات" : "Pages", href: "/pages/mine" },
      ],
    },
    /* Bastah's guides and news (/from-bastah) open from the bell's panel and the profile menu, not from here */
    { key: "reports", label: nav[6], icon: tt("reports"), href: "/reports", section: "reports" },
  ];
}

/** The menu's bottom (mock-up html:1188, sidebar-fold.js:32-40): Help (Support tickets) above Settings. The headset, as at
    the top and in the account menu: one icon for support everywhere (owner, 16 Dec 2026). */
export function menuFoot(lang: "en" | "ar"): (MenuEntry & { href: string })[] {
  const ar = lang === "ar";
  return [
    { key: "help", label: ar ? "المساعدة" : "Help", icon: tt("headset"), href: "/support", section: "support" },
    { key: "settings", label: ar ? "الإعدادات" : "Settings", icon: tt("cog"), href: "/settings", section: "settings" },
  ];
}
