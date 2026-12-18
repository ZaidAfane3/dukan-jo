"use client";

import Link from "next/link";
import { DashScrollbars } from "./DashScrollbars";
import { DemoStrip } from "./DemoBoot";
import { demoActive, useDemo } from "./demoSandbox";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { brandName, content, dateLocale } from "./content";
import { DocumentRejected } from "./DocumentRejected";
import { MerchantPopup } from "./MerchantPopup";
import { StoreOpenedGreeting } from "./StoreOpenedPopup";
import { BastahLogo } from "./BastahLogo";
import {
  NOTIFICATION_TAB,
  getNotifications,
  markAllRead,
  markRead,
  notificationLink,
  onNotificationsChange,
  refreshServerNotifications,
  serverNotificationText,
  serverMode,
  type AppNotification,
} from "./notifications";
import { GlobalSearch } from "./GlobalSearch";
import { SEARCH_OPEN } from "./searchSources";
import { usePrefs } from "./Prefs";
import { ordersCopy } from "./ordersContent";
import { ProfileMenu } from "./ProfileMenu";
import { useProofs } from "./proofStatus";
import { PROOF_LINK } from "./ReadyToSell";
import { RevealAdded } from "./RevealAdded";
import { HeardAbout } from "./HeardAbout";
import { TwoStepPrompt } from "./TwoStepPrompt";
import { UndoToast } from "./UndoToast";
import { Badge, newWords } from "./Badge";
import { bellSeen as markBellSeen, countFor, tabOf, useMerchantBadges } from "./merchantBadges";
import { useTicketStream } from "./ticketStream";
import { DkIcon, type DkIconName } from "./dash/Icon";
import { Toaster } from "./dash/Toast";
import { PillGroup } from "./dash/PillGroup";
import { DESIGNER_PATH, openDesigner } from "./openDesigner";

export type Section = "home" | "pages" | "store" | "orders" | "products" | "marketing" | "reports" | "support" | "settings" | "dukkan" | "wallet";

const ico = {
  viewBox: "0 0 24 24",
  className: "h-5 w-5 shrink-0",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

/* the bar's icons (Diwan's preview of the dashboard draws the same ones) */
export const barIcons = {
  home: <svg {...ico}><path d="M4 11 12 4l8 7v9H4v-9ZM10 20v-6h4v6" /></svg>,
  orders: <svg {...ico}><path d="M3 4h2l2.4 11h11l2-8H6.2M9 20a1 1 0 1 0 0 .01M17 20a1 1 0 1 0 0 .01" /></svg>,
  products: <svg {...ico}><path d="M9 3h6l1 4-4 2-4-2 1-4ZM8 8c-1 4-2 8-3 13h14c-1-5-2-9-3-13" /></svg>,
  marketing: <svg {...ico}><path d="M4 10v4l12 5V5L4 10ZM8 15l1 5h3l-1-4M19 9v6" /></svg>,
  channels: <svg {...ico}><path d="M4 9 5.5 4h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6" /></svg>,
  reports: <svg {...ico}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>,
  /* the Wallet (app/wallet): a wallet with its clasp, drawn like the bar's other icons (one line, the text colour) */
  wallet: <svg {...ico}><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H17a1 1 0 0 1 1 1v2M4 7.5V17a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1H6.5A2.5 2.5 0 0 1 4 7.5ZM16 13.5h.01" /></svg>,
  apps: <svg {...ico}><rect x="4" y="4" width="6" height="6" rx="1.5" /><rect x="14" y="4" width="6" height="6" rx="1.5" /><rect x="4" y="14" width="6" height="6" rx="1.5" /><path d="M17 14v6M14 17h6" /></svg>,
  settings: <svg {...ico}><circle cx="12" cy="12" r="3" /><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3 1a7 7 0 0 0-2.1-1.2L14 3h-4l-.5 2.7a7 7 0 0 0-2.1 1.2l-2.3-1-2 3.4 2 1.5A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.5 2 3.4 2.3-1a7 7 0 0 0 2.1 1.2L10 21h4l.5-2.7a7 7 0 0 0 2.1-1.2l2.3 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.2Z" /></svg>,
  /* support tickets: a ticket (the account menu's «الدعم الفني» keeps the headset) */
  ticket: <svg {...ico}><path d="M3 9V6a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v3a3 3 0 0 0 0 6v3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-3a3 3 0 0 0 0-6ZM15 5v2M15 11v2M15 17v2" /></svg>,
  bell: <svg {...ico}><path d="M6 17V11a6 6 0 1 1 12 0v6l2 2H4l2-2ZM10 21a2 2 0 0 0 4 0" /></svg>,
  shield: <svg {...ico}><path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6l-7-3Z" /><path d="m9 12 2 2 4-4" /></svg>,
  language: <svg {...ico}><path d="M4 6h9M8.5 4v2M6 6c.5 3 2.5 5.5 5.5 7M12 6c-.5 3-3 6-7 7.5M13 20l4-9 4 9M14.4 17h5.2" /></svg>,
  doc: <svg {...ico}><path d="M6 3h9l4 4v14H6V3Z" /><path d="M15 3v4h4M9 12h6M9 16h6" /></svg>,
  receipt: <svg {...ico}><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3ZM9 8h6M9 12h6" /></svg>,
  exportIcon: <svg {...ico}><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>,
  menu: <svg {...ico}><path d="M4 7h16M4 12h16M4 17h16" /></svg>,
  palette: <svg {...ico}><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.5-.8 1.2-1.6-.4-1 .2-2 1.3-2H17a4 4 0 0 0 4-4c0-5-4-10.4-9-10.4Z" /><circle cx="7.5" cy="11" r="1" /><circle cx="10.5" cy="7" r="1" /><circle cx="15.5" cy="7.5" r="1" /></svg>,
  chevron: <svg {...ico} className="h-4 w-4 shrink-0"><path d="m15 6-6 6 6 6" /></svg>,
};
const icons = barIcons;

export type MenuEntry = {
  key: string;
  label: string;
  icon: React.ReactNode;
  href?: string;
  section?: Section;
  /* `also`: other addresses that open the same page (the old ones of a page that was merged or renamed), so the menu
     still shows it chosen there; `newTab`: opens in a new tab (the store designer: openDesigner.ts), with a ↗ beside it;
     `page`: the dashboard page that belongs to it, where it shows as the open one */
  /* `note`: what it does in one plain sentence, behind a small «!» beside it (Marketing's items, which merchants mix up) */
  sub?: { label: string; href: string | null; also?: string[]; newTab?: boolean; page?: string; note?: string }[];
};

/* a menu icon: the mock-up's two-tone Keyline drawing (html:1119-1129), 20px */
const tt = (name: DkIconName) => <DkIcon name={name} size={20} />;

/** The dashboard's side menu: its entries, their icons and links, in the mock-up's order (html:1180 DASH: Home, Orders,
    Products, Wallet, Marketing, Store, Info pages, Reports). Drawn by the bar, and by Diwan's preview of the merchant
    dashboard (components/diwan/MerchantPreview.tsx). */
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
        /* each with a «!» that says what it does (owner, 18 Dec 2026: merchants mix up abandoned carts, repurchase
           reminders and campaigns) */
        { label: ar ? "السلات المتروكة" : "Abandoned carts", href: "/marketing/abandoned-carts", also: ["/marketing/reminders"], note: ar ? "عملاء أضافوا منتجات إلى السلة وغادروا دون إتمام الطلب. نذكّرهم بإكمال الطلب نفسه." : "Customers who put products in the cart and left without ordering. They're reminded to finish that same order." },
        { label: ar ? "الخصومات" : "Discounts", href: "/marketing/discounts", also: ["/marketing/coupons", "/marketing/free-delivery"], note: ar ? "أكواد خصم وتوصيل مجاني تخفّض السعر لعملائك عند الطلب." : "Discount codes and free delivery that lower the price for your customers at checkout." },
        { label: ar ? "حملات تسويقية" : "Campaigns", href: "/marketing/campaigns", note: ar ? "رسالة واحدة تكتبها أنت وترسلها إلى عملائك مرة واحدة، مثل عرض أو منتجات جديدة." : "One message you write and send to your customers at once, like an offer or new products." },
        { label: ar ? "تذكيرات إعادة الشراء" : "Repurchase reminders", href: "/marketing/repurchase", note: ar ? "تذكير يصل تلقائيًا لمن اشترى من قبل، بعد مدة من تسليم طلبه، ليشتري مرة أخرى." : "A reminder sent by itself to customers who already bought, some time after their order arrived, so they buy again." },
        { label: ar ? "إشعارات العملاء" : "Customer notifications", href: "/marketing/emails", note: ar ? "الرسائل التلقائية عن الطلب نفسه: تأكيده وشحنه وتسليمه." : "The automatic messages about an order: it's confirmed, on its way, delivered." },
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

/* ====================================================================
   Notifications: the bell and its panel
   ==================================================================== */

/** The dark name tip under a round button of the top bar (support tickets, notifications): the same for each, shown on hover
    and keyboard focus. Its button needs the "group" class. */
function TopTip({ children, hide = false }: { children: React.ReactNode; /* while its panel is open */ hide?: boolean }) {
  return (
    <span role="tooltip" className={`pointer-events-none absolute end-0 top-full z-50 mt-2 whitespace-nowrap rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-onink opacity-0 shadow-lg transition-opacity ${hide ? "" : "group-hover:opacity-100 group-focus-visible:opacity-100"}`}>
      {children}
    </span>
  );
}

/* ====================================================================
   His own courier's proof: where it stands, always in sight while he has one
   ==================================================================== */

/* short: the tip under the mark is one line */
const proofWords = {
  en: {
    waiting: "Courier proof: waiting for Bastah's review",
    approved: "Courier proof approved",
    rejected: "Courier proof not accepted: see why",
    other: "Approved proof is for another courier",
  },
  ar: {
    waiting: "إثبات المندوب: بانتظار مراجعة بسطة",
    approved: "تمت الموافقة على إثبات المندوب",
    rejected: "لم يُقبل إثبات المندوب: اعرف السبب",
    other: "الإثبات المقبول لمندوب آخر",
  },
};
/* the newest approval he has seen (opened the Delivery page or this mark after it): the green mark then goes away. Per
   browser, by the proof's id, which no other account has. */
const PROOF_SEEN = "dukkan-proof-approved-seen";

/** A small mark beside the support tickets while he has courier proofs (proofStatus.ts, read every minute and when he
    comes back to the tab): a clock while one waits for Bastah's review, a cross when it was not accepted, a warning when
    the approval is for another courier, and a check once approved, until he has seen it. Each goes to the proofs on the
    Delivery page. Signed in only (none in the tour). */
function ProofMark() {
  const { lang } = usePrefs();
  const path = usePathname();
  const p = useProofs();
  const [seen, setSeen] = useState<string | null>(null);
  useEffect(() => {
    try {
      setSeen(localStorage.getItem(PROOF_SEEN));
    } catch {
      /* storage blocked: the check stays */
    }
  }, []);
  const newestApproved = p.docs.filter((d) => d.status === "approved").sort((a, b) => a.createdAt.localeCompare(b.createdAt)).pop()?.id ?? "";
  const markSeen = () => {
    if (!newestApproved) return;
    setSeen(newestApproved);
    try {
      localStorage.setItem(PROOF_SEEN, newestApproved);
    } catch {
      /* storage blocked */
    }
  };
  /* on the Delivery page an approval is seen there */
  const onDelivery = path === "/delivery";
  useEffect(() => {
    if (onDelivery && p.state === "approved") markSeen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onDelivery, p.state, newestApproved]);
  if (!p.read || !p.docs.length || p.state === "none") return null;
  if (p.state === "approved" && seen === newestApproved) return null;
  const tone =
    p.state === "approved" ? "text-success" : p.state === "rejected" ? "text-rose-600" : "text-amber-600";
  const icon =
    p.state === "waiting" ? <svg {...ico}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>
    : p.state === "approved" ? <svg {...ico}><circle cx="12" cy="12" r="8.5" /><path d="m8.5 12.2 2.4 2.4 4.6-4.8" /></svg>
    : p.state === "rejected" ? <svg {...ico}><circle cx="12" cy="12" r="8.5" /><path d="m9.2 9.2 5.6 5.6M14.8 9.2l-5.6 5.6" /></svg>
    : <svg {...ico}><path d="M12 4 3 19.5h18L12 4Z" /><path d="M12 10v4.5M12 17v.01" /></svg>;
  const label = proofWords[lang][p.state];
  return (
    <Link
      href={PROOF_LINK}
      data-nav-item
      aria-label={label}
      onClick={() => p.state === "approved" && markSeen()}
      className={`group relative grid h-9 w-9 place-items-center rounded-lg border border-fg/15 transition hover:bg-soft ${tone}`}
    >
      {icon}
      <TopTip>{label}</TopTip>
    </Link>
  );
}

/** One line of the bell's list, as the panel draws it */
export type BellItem = { id: string; kind: AppNotification["kind"]; read: boolean; text: string; body?: string; when: string };

/* each notification shows what it is about with its own two-tone icon (mock-up hpr.js:683-694, owner 9 Dec): an order
   bag, a cross for something refused, a wallet for money, a cart, a reply bubble, a truck, a tick, a coupon; Bastah's
   news has the megaphone */
const KIND_ICON: Record<AppNotification["kind"], DkIconName> = {
  orderPlaced: "order", orderCreated: "order", lowStock: "products", outOfStock: "products", storeBusy: "alert", contactMessage: "reply",
  documentStatus: "alert", shopSuspended: "alert", payOff: "alert", campaignStopped: "alert", twoStepOff: "alert", twoStepOn: "alert", commissionRejected: "alert", objectionAnswered: "alert",
  paymentReceived: "pay", commissionConfirmed: "pay",
  reminderSent: "cart", remindAllSent: "cart",
  ticketReplied: "reply", ticketStatus: "reply", ticketCreated: "reply", supportViewed: "reply",
  shipDelivered: "shipped", shipFailed: "shipped", shipCityGone: "shipped",
  taskDone: "done", shopReactivated: "done",
  couponCreated: "tag",
  announcement: "mega",
};

/** The bell's open panel (mock-up hpr.js section 1): its title, "mark all as read", the tabs on the gliding pill and the
    list, rows rising in one after another. Drawn by the bell, and by Diwan's preview of an announcement
    (components/diwan/MerchantPreview.tsx), so both show the same thing. */
export function BellPanel({
  lang, items, tab, setTab, unread, onMarkAll, onPick, moreHref,
  className = "absolute inset-x-3 top-full z-50 mt-3 sm:inset-x-auto sm:end-0 sm:w-[420px] sm:max-w-[92vw]",
}: {
  lang: "en" | "ar"; items: BellItem[]; tab: number; setTab: (i: number) => void; unread: number;
  onMarkAll: () => void; onPick: (id: string) => void; className?: string; moreHref?: string;
}) {
  const n = content[lang].notifications;
  return (
    <div role="dialog" aria-label={n.title} className={`${className} dk-bellpop overflow-hidden rounded-[18px] border border-dk-line bg-white text-dk-ink`}>
      <div className="flex items-center justify-between gap-3 px-5 pt-[18px]">
        <h2 className="font-display text-lg font-bold leading-tight">{n.title}</h2>
        <button type="button" onClick={onMarkAll} disabled={unread === 0} className="py-1.5 font-display text-[12.5px] font-semibold text-[rgb(var(--brand-deep))] underline-offset-[3px] enabled:hover:underline disabled:cursor-default disabled:text-dk-muted">
          {n.markAll}
        </button>
      </div>

      <div className="mx-4 mb-1.5 mt-3.5">
        <PillGroup
          variant="tabs"
          size="sm"
          aria-label={n.title}
          className="dk-bell-tabs"
          value={String(tab)}
          onChange={(v) => setTab(Number(v))}
          options={n.tabs.map((label, i) => ({ value: String(i), label }))}
        />
      </div>

      {items.length > 0 ? (
        <ul className="max-h-[min(400px,55vh)] overflow-y-auto py-1">
          {items.map((item, k) => (
            <li key={item.id} className="dk-reveal" style={{ animationDelay: `${k * 0.03}s`, animationDuration: ".45s" }}>
              <button type="button" onClick={() => onPick(item.id)} className={`flex w-full items-start gap-3 px-5 py-3 text-start transition-colors duration-200 ${item.read ? "hover:bg-dk-hover" : "bg-[rgb(var(--brand)/0.06)] hover:bg-[rgb(var(--brand)/0.11)]"}`}>
                <span className="relative mt-px grid shrink-0 place-items-center">
                  <DkIcon name={KIND_ICON[item.kind] ?? "bell"} size={22} />
                  {!item.read && <i aria-hidden className="absolute -bottom-[3px] -start-1 h-2.5 w-2.5 rounded-full bg-[rgb(var(--brand))] shadow-[0_0_0_2px_#fff]" />}
                </span>
                <span className="grid min-w-0 flex-1 gap-[3px]">
                  {item.kind === "announcement" && <em className="font-display text-[11px] font-bold not-italic leading-none tracking-[.02em] text-[rgb(var(--brand-deep))]">{n.server.announcement}</em>}
                  <b className={`break-words text-[13.5px] leading-normal ${item.read ? "font-medium" : "font-bold"}`}>{item.text}</b>
                  {item.body && <small className="whitespace-pre-line break-words text-[12.5px] leading-normal text-dk-muted">{item.body}</small>}
                  <span className="text-[11.5px] text-dk-muted">{item.when}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        /* the empty state: a 48px two-tone bell above the words (hpr.js:714) */
        <p className="m-0 grid justify-items-center gap-2.5 px-5 py-11 text-[13px] text-dk-muted">
          <DkIcon name="bell" size={48} />
          <span>{n.empty}</span>
        </p>
      )}
      {/* Bastah's guides, news and rules (Diwan's marketing pages), under the notifications they are announced in */}
      {moreHref && (
        <Link href={moreHref} className="flex w-full items-center justify-between border-t border-dk-line px-5 py-3.5 font-display text-[13px] font-semibold text-[rgb(var(--brand-deep))] transition-colors hover:bg-dk-soft">
          {lang === "ar" ? "من بسطة: كل الأدلة والأخبار" : "From Bastah: all guides and news"}
          <span aria-hidden className="rtl:-scale-x-100">→</span>
        </Link>
      )}
    </div>
  );
}

/* the newest notification of this browser's own (kept for the tab only, as they are) the bell's open panel showed */
const LOCAL_SEEN = "seen-bell-local";
const readLocalSeen = () => {
  try {
    return Number(sessionStorage.getItem(LOCAL_SEEN)) || 0;
  } catch {
    return 0;
  }
};

/** `seenAt`: the newest notification from the server the open panel showed, on any of his devices (merchantBadges.ts);
    null until it is known */
function NotificationBell({ seenAt }: { seenAt: number | null }) {
  const { lang } = usePrefs();
  const tour = useDemo();
  const n = content[lang].notifications;
  const locale = dateLocale(lang);

  const [list, setList] = useState<AppNotification[]>([]);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState(0);
  const wrapper = useRef<HTMLDivElement>(null);

  useEffect(() => {
    /* the welcome a new store gets is an announcement from Diwan now (seeded at start-up, server/schema.ts), read once */
    const sync = () => setList(getNotifications());
    sync();
    return onNotificationsChange(sync);
  }, []);

  /* Signed in: what Bastah sent this shop comes from the server, now, every minute while the page is in view, and
     each time the bell opens */
  useEffect(() => {
    if (!serverMode()) return;
    void refreshServerNotifications();
    const tick = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshServerNotifications();
    }, 60_000);
    const onShow = () => document.visibilityState === "visible" && void refreshServerNotifications();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      window.clearInterval(tick);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, []);
  useEffect(() => {
    if (open) void refreshServerNotifications();
  }, [open]);
  /* and the moment Bastah's team writes to him or solves one of his tickets (a live stream, components/ticketStream.ts;
     the minute above stays as the safety net) */
  const [live, setLive] = useState(false);
  useEffect(() => setLive(serverMode()), []);
  useTicketStream(live ? "/api/tickets/events" : null, () => void refreshServerNotifications(), { poll: false, catchUp: false });

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (wrapper.current && !wrapper.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const unread = list.filter((x) => !x.read).length;
  /* The red number: the unread notifications that came after the panel was last open. Opening it clears the number (the
     unread ones stay marked in the list until read), and only something newer brings it back. What came from the server
     is compared with the server's moment (unknown yet: not counted, rather than a number that then drops); this tab's
     own notices with this tab's. */
  const [localSeen, setLocalSeen] = useState(0);
  useEffect(() => setLocalSeen(readLocalSeen()), []);
  const fresh = list.filter((x) => !x.read && (x.at !== undefined ? seenAt !== null && x.at > seenAt : x.ts > localSeen)).length;
  /* while the panel is open, what it shows is seen: when it opens, and again when a check brings something new into it */
  useEffect(() => {
    if (!open) return;
    const newest = list.reduce((m, x) => (x.at !== undefined ? Math.max(m, x.at) : m), 0);
    if (newest) markBellSeen(newest);
    const newestHere = list.reduce((m, x) => (x.at === undefined ? Math.max(m, x.ts) : m), 0);
    if (newestHere > readLocalSeen()) {
      try {
        sessionStorage.setItem(LOCAL_SEEN, String(newestHere));
      } catch {
        /* storage blocked: cleared for this page only */
      }
      setLocalSeen(newestHere);
    }
  }, [open, list]);
  const shown = list.filter((x) => tab === 0 || NOTIFICATION_TAB[x.kind] === tab);

  const router = useRouter();
  const pick = (item: AppNotification) => {
    markRead(item.id);
    const href = notificationLink(item);
    if (!href) return;
    setOpen(false);
    /* Support is already open: it opens the ticket without loading the page again */
    if (href.startsWith("/support?") && window.location.pathname === "/support") {
      window.dispatchEvent(new CustomEvent("dukkan-open-ticket", { detail: Number(new URLSearchParams(href.slice(href.indexOf("?"))).get("ticket")) }));
      window.history.replaceState(null, "", href);
      return;
    }
    /* a notice about an item on the page already open (a stock notice while on Products): the page is not opened
       again, so it is told to open the item, as the search does (GlobalSearch go); Orders follows its address itself */
    const to = new URL(href, window.location.href);
    if (to.pathname === window.location.pathname && to.searchParams.has("open") && to.pathname !== "/orders") {
      window.history.replaceState(window.history.state, "", to.pathname + to.search + to.hash);
      window.dispatchEvent(new Event(SEARCH_OPEN));
    } else router.push(href);
  };

  const textOf = (item: AppNotification) => {
    if (!(item.kind in n.templates)) return serverNotificationText(item, lang);
    let t = n.templates[item.kind as keyof typeof n.templates].replace("{brand}", brandName(lang));
    if (item.kind === "taskDone") {
      t = t.replace("{task}", content[lang].onboarding.tasks[Number(item.params.task)]?.title ?? "");
    } else {
      for (const [k, v] of Object.entries(item.params)) t = t.replace(`{${k}}`, v);
    }
    return t;
  };

  const ago = (ts: number) => {
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
    const minutes = Math.max(1, Math.floor((Date.now() - ts) / 60000));
    if (minutes < 60) return rtf.format(-minutes, "minute");
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return rtf.format(-hours, "hour");
    return rtf.format(-Math.floor(hours / 24), "day");
  };

  return (
    /* relative only from the sm size up: on a phone the panel is placed against the whole header bar instead (the
       sticky header is its nearest placed box), from 12 px inside its one side to 12 px inside the other, like Diwan's
       phone preview of it. Hung from the bell's end, as on a computer, its 26rem (or 92% of the screen) reached past the
       screen's other side, as the bell isn't at the very end of the bar, and the title and the tabs were cut. */
    <div ref={wrapper} className="sm:relative">
      <button
        type="button"
        data-nav-item
        aria-label={fresh ? `${n.title}${lang === "ar" ? "، " : ", "}${newWords(fresh, lang)}` : n.title}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        title={n.title}
        aria-haspopup="dialog"
        /* the mock-up's round bell (html:81-90): a 38px white circle that rings when the cursor comes over it */
        className="dk-ibtn dk-bell"
      >
        <DkIcon name="bell" size={20} />
        <Badge n={fresh} corner ring="ring-white" className="dk-bell-badge" />
      </button>

      {open && (
        <BellPanel
          lang={lang}
          tab={tab}
          setTab={setTab}
          unread={unread}
          onMarkAll={markAllRead}
          moreHref={tour ? undefined : "/from-bastah"}
          onPick={(id) => {
            const item = shown.find((x) => x.id === id);
            if (item) pick(item);
          }}
          items={shown.map((item) => ({
            id: item.id,
            kind: item.kind,
            read: item.read,
            text: textOf(item),
            /* an announcement's words, or the message a visitor wrote from the store's contact form */
            body: item.kind === "announcement" ? (lang === "ar" ? item.params.bodyAr : item.params.bodyEn) : item.kind === "contactMessage" ? item.params.note : undefined,
            when: ago(item.ts),
          }))}
        />
      )}
    </div>
  );
}

/* ====================================================================
   Sidebar + header
   ==================================================================== */

/**
 * The navigation shell shared by every dashboard page: a sidebar (on the
 * right in Arabic, on the left in English) with icons and expandable
 * Marketing and Reports menus, plus a header strip with the page tabs, the
 * support tickets icon, notifications, language and theme.
 * Only pages that exist are links, the rest are shown but inactive.
 */

/* the open sidebar's width and the folded rail's (mock-up html:43, sidebar-fold.js: 268px and 76px) are in globals.css */

/** The logo at the top of the sidebar (mock-up html:46-49, :1186): Bastah's full logo on the white sidebar
    (components/BastahLogo.tsx, on light); folded, the B alone in Purple (globals.css .dk-logo). A link to the dashboard
    named "Bastah"; the drawings are hidden so it is read once. No slide-in or sheen: the brand kit allows no effect or
    animation on the logo. */
function SideLogo() {
  return (
    <a href="/dashboard" data-nav-item className="dk-logo" aria-label="Bastah">
      <BastahLogo height={40} className="dk-logo-full" hidden />
      <BastahLogo variant="mark" height={34} className="dk-logo-mark" hidden />
    </a>
  );
}

/* the address and its `view` (Info pages' Policies / Pages) a menu link stands for */
const splitHref = (href: string) => {
  const q = href.indexOf("?");
  return q < 0 ? { path: href, view: null } : { path: href.slice(0, q), view: new URLSearchParams(href.slice(q)).get("view") };
};

export function DashboardBar({
  active,
  subtabs,
  activeSub,
  action,
}: {
  active: Section;
  /** the page's own name(s); the one at activeSub names the page in the top bar's trail when the menu doesn't */
  subtabs: string[];
  activeSub: number;
  /** kept for the pages that still pass it: the top bar no longer draws page tabs (mock-up: a trail instead) */
  subHrefs?: (string | null)[];
  action?: React.ReactNode;
}) {
  const { lang } = usePrefs();
  const pathname = usePathname();
  const router = useRouter();
  /* The platform tour does not show the delivery options page */
  const [tour, setTour] = useState(false);
  useEffect(() => setTour(demoActive()), []);
  const sb = content[lang].sidebar;
  const support = content[lang].support;
  const ar = lang === "ar";

  const entries = menuEntries(lang, tour);

  /* which sub-page is open: its address, or one of its old ones; Info pages' two parts by `view` (read after the page has
     loaded: the search part of the address is not known while the server draws the page) */
  const [view, setView] = useState<string | null>(null);
  useEffect(() => setView(new URLSearchParams(window.location.search).get("view")), [pathname]);
  const subOn = (s: { href: string | null; also?: string[]; page?: string }) => {
    if (!s.href) return false;
    if (s.page && pathname === s.page) return true;
    const { path, view: v } = splitHref(s.href);
    if (path === pathname) return v === null || (view ?? "pages") === v;
    return !!s.also?.includes(pathname);
  };
  const parentOf = entries.find((e) => e.sub?.some(subOn))?.key ?? null;

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  /* the menu holding the open page starts open (mock-up renderSide: «fold open on») */
  const [openKey, setOpenKey] = useState<string | null>(parentOf ?? (["orders", "products", "marketing", "store", "pages"].includes(active) ? active : null));

  /* Folding lasts only until the next visit: every page load starts with the sidebar open (owner, 10 Dec; mock-up
     sidebar-fold.js:58-60). The page padding follows it through html[data-side]. The old remembered value is removed. */
  useEffect(() => {
    try {
      localStorage.removeItem("seen-sidebar");
    } catch {
      /* ignore */
    }
  }, []);
  useEffect(() => {
    const was = document.documentElement.dataset.side === "collapsed";
    if (was) setCollapsed(true);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.side = collapsed ? "collapsed" : "open";
  }, [collapsed]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMobileOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  /* the red numbers: what is new on Orders, Abandoned carts and Customer notifications since he last opened them, and the bell's
     moment (merchantBadges.ts). Opening one of those pages clears its number. */
  const { counts, bellSeen: seenAt, seen } = useMerchantBadges(pathname);
  const allNew = Object.values(counts).reduce((a, b) => a + (b || 0), 0);
  const sep = ar ? "، " : ", ";

  const narrow = collapsed; /* icon-only on large screens */

  /* the trail in the top bar: «بسطة / <the open page>» (mock-up renderTop, hpr.js:805-807). The menu's own name for the
     page, else the page's own name (Support, From Bastah, Store setup, Account settings…) */
  const crumb =
    entries.flatMap((e) => e.sub ?? []).find(subOn)?.label ??
    entries.find((e) => !e.sub && e.href === pathname)?.label ??
    (active === "support" ? support.title : subtabs[activeSub] ?? "");

  /* a menu row: its two-tone icon, its name (faded out when folded), its count (a red dot when folded) */
  const rowInner = (e: { icon: React.ReactNode; label: string }, total: number, chev: boolean, open = false) => (
    <>
      {e.icon}
      <span className="dk-nav-label min-w-0 flex-1 truncate">{e.label}</span>
      {!(chev && open) && <Badge n={total} label={total ? sep + newWords(total, lang) : null} className="dk-nav-badge" />}
      {chev && (
        <svg viewBox="0 0 24 24" aria-hidden className="dk-chev" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 9L12 15L18 9" />
        </svg>
      )}
    </>
  );

  return (
    <>
      {/* Sidebar (mock-up renderSide + sidebar-fold.js) */}
      <aside
        aria-label={sb.main}
        data-dash-side
        className={`dk-side fixed inset-y-0 start-0 z-40 flex w-[var(--side-w)] flex-col max-lg:w-72 ${mobileOpen ? "" : "max-lg:-translate-x-full max-lg:rtl:translate-x-full"}`}
      >
        <SideLogo />

        <nav className="dk-side-nav flex flex-1 flex-col gap-[3px] overflow-y-auto overflow-x-hidden">
          {entries.map((e) => {
            const hasSub = !!e.sub;
            const open = hasSub && openKey === e.key && !narrow;
            /* chosen: the page itself, or the menu that holds the open page */
            const isOn = hasSub ? parentOf === e.key : e.href === pathname || (!!e.section && e.section === active && !parentOf && !e.sub);
            const total = e.sub ? e.sub.reduce((sum, x) => sum + countFor(counts, x.href), 0) : countFor(counts, e.href);
            return (
              <div key={e.key} data-side-item>
                {hasSub ? (
                  <button
                    type="button"
                    aria-expanded={open}
                    title={e.label}
                    onClick={() => {
                      /* folded: the sidebar opens first, with this menu open (sidebar-fold.js:76-80) */
                      if (narrow) {
                        setCollapsed(false);
                        setOpenKey(e.key);
                        return;
                      }
                      setOpenKey((k) => (k === e.key ? null : e.key));
                    }}
                    className={`dk-nav${isOn ? " on" : ""}${open ? " open" : ""}`}
                  >
                    {rowInner(e, total, true, open)}
                  </button>
                ) : e.href ? (
                  <Link href={e.href} title={e.label} aria-current={isOn ? "page" : undefined} onClick={() => setMobileOpen(false)} className={`dk-nav${isOn ? " on" : ""}`}>
                    {rowInner(e, total, false)}
                  </Link>
                ) : (
                  <span aria-disabled="true" title={`${e.label} (${sb.soon})`} className="dk-nav cursor-not-allowed opacity-60">
                    {rowInner(e, total, false)}
                  </span>
                )}

                {hasSub && (
                  /* the sub-pages slide open and shut (.35s height, mock-up html:61-65) */
                  <div className={`dk-subs${open ? " open" : ""}`} inert={!open || undefined}>
                    <ul>
                      {e.sub!.map((s) => {
                        const subNew = countFor(counts, s.href);
                        const here = subOn(s);
                        return s.href ? (
                          <li key={s.label} className={s.note ? "relative" : undefined}>
                            <Link
                              href={s.href}
                              target={s.newTab ? "_blank" : undefined}
                              onClick={(ev) => {
                                setMobileOpen(false);
                                /* a new tab that takes this tab's place (openDesigner.ts); a blocked one opens here instead */
                                if (s.newTab && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey && ev.button === 0) {
                                  ev.preventDefault();
                                  /* PARITY: use <Toast> — «فُتح مصمّم المتجر في تبويب جديد» / "The store designer opened in a new
                                     tab", with the designer's address and ↗ (mock-up themes-account.js:28) */
                                  if (!openDesigner()) router.push(s.href!);
                                  return;
                                }
                                setView(splitHref(s.href!).view);
                                /* opening the page you are already on clears its number too */
                                const t = tabOf(s.href);
                                if (t && pathname === s.href) seen(t);
                              }}
                              aria-current={here ? "page" : undefined}
                              className={here ? "on" : ""}
                            >
                              <span className="min-w-0 flex-1">{s.label}</span>
                              {s.newTab && <span aria-hidden="true" className="flex-none opacity-70 [&_svg]:h-[15px] [&_svg]:w-[15px]">{icons.exportIcon}</span>}
                              <Badge n={subNew} label={subNew ? sep + newWords(subNew, lang) : null} />
                              {s.note && <span aria-hidden="true" className="w-6 flex-none" />}
                            </Link>
                            {s.note && <MenuNote text={s.note} label={`${s.label}: ${ar ? "ما هذا؟" : "what is this?"}`} />}
                          </li>
                        ) : (
                          <li key={s.label}>
                            <span aria-disabled="true" title={sb.soon} className="cursor-not-allowed">
                              <span className="min-w-0 flex-1 truncate opacity-60">{s.label}</span>
                              <span className="flex-none rounded-full bg-silver px-2 py-px text-[11px] font-semibold leading-4 text-fg/70">{sb.soon}</span>
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* The bottom (mock-up html:1188, sidebar-fold.js:32-40): Help (Support tickets) above Settings, a line, then the
            fold button on the far side of its own row (closing the drawer on a phone) */}
        <div className="dk-side-foot">
          <Link href="/support" title={ar ? "المساعدة" : "Help"} onClick={() => setMobileOpen(false)} aria-current={active === "support" ? "page" : undefined} className={`dk-nav${active === "support" ? " on" : ""}`}>
            {/* the headset, as at the top and in the account menu: one icon for support everywhere (owner, 16 Dec 2026) */}
            {tt("headset")}
            <span className="dk-nav-label min-w-0 flex-1 truncate">{ar ? "المساعدة" : "Help"}</span>
          </Link>
          <Link href="/settings" title={ar ? "الإعدادات" : "Settings"} onClick={() => setMobileOpen(false)} aria-current={active === "settings" ? "page" : undefined} className={`dk-nav${active === "settings" ? " on" : ""}`}>
            {tt("cog")}
            <span className="dk-nav-label min-w-0 flex-1 truncate">{ar ? "الإعدادات" : "Settings"}</span>
          </Link>
          <div className="dk-sf-row">
            {mobileOpen ? (
              <button type="button" onClick={() => setMobileOpen(false)} aria-label={sb.close} title={sb.close} className="dk-sf-btn lg:hidden">
                <svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden><path d="M7 7L17 17M17 7L7 17" /></svg>
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? (ar ? "افتح القائمة" : "Open the sidebar") : ar ? "اطوِ القائمة" : "Fold the sidebar"}
              title={collapsed ? (ar ? "افتح القائمة" : "Open the sidebar") : ar ? "اطوِ القائمة" : "Fold the sidebar"}
              aria-expanded={!collapsed}
              className="dk-sf-btn max-lg:hidden"
            >
              <DkIcon name="panelLeft" size={20} />
            </button>
          </div>
        </div>
      </aside>

      {/* Dark backdrop behind the drawer on small screens: over the header (z-35), under the drawer (z-40) */}
      {mobileOpen && <button type="button" aria-label={sb.close} onClick={() => setMobileOpen(false)} className="fixed inset-0 z-[38] bg-black/50 lg:hidden" />}

      {/* The top bar (mock-up renderTop, html:75): the trail, the search pill, then the round buttons and the account chip.
          z-35: above anything in the page (tooltips and menus there go up to z-30), so the search's list and the bar's
          menus are never covered; under the sidebar (z-40), which opens over it on a phone, and under dialogs (z-50). */}
      <header data-dash-header className="dk-top sticky top-0 z-[35]">
        <div className="flex min-h-[62px] flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3 md:flex-nowrap md:px-7">
          {/* the menu is hidden behind this button on a small screen: it carries the red number of everything new in it */}
          <button type="button" onClick={() => setMobileOpen(true)} aria-label={allNew ? sb.open + sep + newWords(allNew, lang) : sb.open} className="dk-ibtn lg:hidden">
            {icons.menu}
            <Badge n={allNew} corner ring="ring-white" />
          </button>
          <nav aria-label={ar ? "مسار الصفحة" : "Breadcrumb"} className="dk-crumbs" data-nav-item>
            <span>{brandName(lang)}</span>
            <span aria-hidden>/</span>
            <b aria-current="page">{crumb}</b>
          </nav>

          <GlobalSearch />

          <div className="flex shrink-0 items-center gap-2.5">
            {/* the courier-proof mark and the support tickets button are the app's own (owner's choice); the setup chip
                («إعداد متجرك: باقي …%») was removed on the owner's word, 16 Dec 2026 */}
            {action}
            <ProofMark />
            <Link
              href="/support"
              data-nav-item
              aria-label={support.title}
              className={`dk-ibtn group ${active === "support" ? "border-brand" : ""}`}
            >
              {tt("headset")}
              <TopTip>{support.title}</TopTip>
            </Link>
            <NotificationBell seenAt={seenAt} />
            <ProfileMenu />
          </div>
        </div>
      </header>
      {/* Outside the sticky header, so it scrolls away with the page and is there again at the top */}
      <DemoStrip />
      {/* «كيف سمعت عن بسطة؟», once per account, the first time he is signed in: before every other pop-up, the 2-step ask
          below waits for it (HeardAbout.tsx) */}
      <HeardAbout />
      {/* right after signing in or up without a 2-step code: a full page over the dashboard asking to turn it on, only as
          a page opens and never over something already started. It takes the tab's pop-up place first, before the two
          below (TwoStepPrompt.tsx) */}
      <TwoStepPrompt />
      {/* Bastah's pop-ups (Diwan: /diwan/popups): every merchant page draws this bar, so a pop-up for "any page" can show on
          any of them, and one for the home page on /dashboard */}
      <MerchantPopup />
      {/* «مبروك! متجرك مفتوح الآن», once, the first time his store is open after the setup (wherever he opened it) */}
      <StoreOpenedGreeting />
      {/* a document Bastah's team rejected: told once, with the reason (DocumentRejected.tsx) */}
      <DocumentRejected />
      <UndoToast />
      {/* the bottom-corner toasts and the new-order pop-up (components/dash/Toast.tsx) */}
      <Toaster />
      {/* the dashboard's thin gradient scrollbars, and new items scrolled into view after an "add" press */}
      <DashScrollbars />
      <RevealAdded />
    </>
  );
}

/* A Marketing item's «!»: a small round button at the end of its row; hovering or pressing it shows what the item does
   in one plain sentence, under the row (inside the menu, so nothing is cut off). Escape or a press elsewhere closes it. */
function MenuNote({ text, label }: { text: string; label: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    /* a div with its own place: the menu styles a row's spans (padding, flex), which pushed this a row down */
    <div ref={box} style={{ position: "absolute", top: 0, insetInline: 0, height: 0, padding: 0 }} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onClick={() => setOpen((o) => !o)}
        onMouseEnter={() => setOpen(true)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className={`absolute end-2 top-[7px] grid h-5 w-5 place-items-center rounded-full border text-[11px] font-bold leading-none transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${open ? "border-primary bg-primary text-white" : "border-control text-muted hover:border-primary hover:text-primary"}`}
      >
        !
      </button>
      {open && (
        <span id={id} role="tooltip" className="absolute inset-x-1 top-9 z-20 rounded-xl bg-fg px-3 py-2 text-xs font-medium leading-5 text-white shadow-lg">
          {text}
        </span>
      )}
    </div>
  );
}
