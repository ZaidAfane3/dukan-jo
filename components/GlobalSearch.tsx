"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { animate, useMotionValue, motion, useReducedMotion } from "framer-motion";
import { DkIcon, type DkIconName } from "./dash/Icon";
import { foldText } from "./foldText";
import { discountWords } from "./discountsContent";
import { leaveFirst } from "./leaveGuard";
import { usePrefs } from "./Prefs";
import { cleanOrder, cleanProduct, discountType, parseList, phoneDigits, productCategories, type Order } from "./records";
import { emailMatches } from "./safeEmail";
import { findStoreOrder, loadStoreOrders, readCategories, readInfoPages, SEARCH_OPEN, useStoreOrders } from "./searchSources";
import { loadSetup } from "./setup";
import { reload, useKind } from "./store/memory";
import { categorySearchNames, shownCategory, type CategoryItem } from "./storefront/categories";

/* The groups, in the order they are shown: products, orders, discounts, his own info pages, the dashboard's pages */
const GROUPS = [0, 1, 2, 3, 4] as const;
type Group = (typeof GROUPS)[number];
const ORDERS: Group = 1;
const PER_GROUP: Record<Group, number> = { 0: 5, 1: 5, 2: 4, 3: 4, 4: 6 };

type Result = { id: string; group: Group; label: string; sub?: string; href: string; icon?: DkIconName };

/* Pages of the dashboard, in the side menu's order (mock-up palItems, html:1458): these are listed as soon as the search is
   focused. The ones after `menu: false` are the app's own extra pages (not in the menu), found only by typing.
   Keywords let "pay", "invoice" or "shipping" find the right place. `icon`: the page's own two-tone icon (mock-up RI). */
const pages: { href: string; en: string; ar: string; kw: string; icon: DkIconName; menu?: false }[] = [
  { href: "/dashboard", en: "Home", ar: "الرئيسية", kw: "dashboard summary overview ملخص لوحة التحكم", icon: "home" },
  { href: "/orders", en: "Manage orders", ar: "إدارة الطلبات", kw: "order orders sales customers manage الطلبات مبيعات عملاء", icon: "orders" },
  { href: "/orders/returns", en: "Return requests", ar: "طلبات الإرجاع", kw: "return refund money back إرجاع ارجاع مرتجع استرجاع", icon: "orders" },
  { href: "/orders/invoices", en: "Invoice customization", ar: "تخصيص الفواتير", kw: "invoice receipt bill pdf فاتورة فواتير", icon: "invoices" },
  { href: "/products", en: "Products", ar: "المنتجات", kw: "product items inventory stock price quantity مخزون سعر كمية أصناف", icon: "products" },
  { href: "/wallet", en: "Wallet", ar: "المحفظة", kw: "wallet money card payments balance محفظة بطاقة مدفوعات رصيد", icon: "card" },
  { href: "/marketing/abandoned-carts", en: "Abandoned carts", ar: "السلات المتروكة", kw: "cart marketing recover سلة تسويق", icon: "carts" },
  { href: "/marketing/discounts", en: "Discounts", ar: "الخصومات", kw: "discounts coupon discount code automatic buy get free delivery shipping marketing خصومات خصم كوبون كود تلقائي اشتر توصيل مجاني تسويق", icon: "discounts" },
  { href: "/marketing/campaigns", en: "Campaigns", ar: "حملات تسويقية", kw: "campaign email newsletter send customers sms whatsapp marketing حملة حملات بريد رسائل إرسال عملاء واتساب تسويق", icon: "campaigns" },
  { href: "/marketing/repurchase", en: "Repurchase reminders", ar: "تذكيرات إعادة الشراء", kw: "repurchase buy again reminder marketing تسويق", icon: "repurchase" },
  { href: "/marketing/emails", en: "Customer notifications", ar: "إشعارات العملاء", kw: "notifications order emails confirmed delivery delivered refund newsletter subscribers email back in stock remind sold out marketing إشعارات تأكيد الطلب توصيل استرجاع إيميلات العملاء نشرة بريدية مشتركين إيميل تذكير توفر نفدت تسويق", icon: "emails" },
  { href: "/store-design", en: "Store design", ar: "تصميم المتجر", kw: "design theme storefront colors header footer sections editor تصميم ثيم ألوان واجهة المتجر", icon: "design" },
  { href: "/store-link", en: "Store link", ar: "رابط المتجر", kw: "link address url domain رابط عنوان المتجر", icon: "storeLink" },
  { href: "/themes/mine", en: "My themes", ar: "ثيماتي", kw: "my themes bought owned ثيماتي ثيمات مشتريات", icon: "mythemes" },
  { href: "/themes", en: "Theme store", ar: "متجر الثيمات", kw: "themes templates buy store design ثيمات قوالب شراء تصميم", icon: "themestore" },
  { href: "/delivery", en: "Delivery options", ar: "خيارات التوصيل", kw: "delivery shipping courier cities pickup توصيل شحن مندوب مدن استلام", icon: "delivery" },
  { href: "/pages", en: "Policies", ar: "السياسات", kw: "info pages policy privacy terms return الصفحات التعريفية سياسة الخصوصية الشروط والأحكام الاسترجاع", icon: "policies" },
  { href: "/pages/mine", en: "Pages", ar: "الصفحات", kw: "info pages about contact صفحات الصفحات التعريفية من نحن", icon: "mypages" },
  { href: "/reports", en: "Reports", ar: "التقارير", kw: "reports analytics visits payments sales customers store performance best sellers activity csv pdf تقارير مدفوعات زيارات أداء المتجر الأكثر مبيعا نشاط", icon: "reports" },
  { href: "/marketing/reminders", en: "Automatic reminders", ar: "التذكيرات التلقائية", kw: "reminder cart email sms تذكير", icon: "repurchase", menu: false },
  { href: "/from-bastah", en: "From Bastah", ar: "من بسطة", kw: "bastah news guides rules help updates أخبار أدلة قواعد مساعدة تحديثات بسطة", icon: "mega", menu: false },
  { href: "/support", en: "Support tickets", ar: "تذاكر الدعم", kw: "support help ticket contact دعم مساعدة تذكرة", icon: "headset", menu: false },
  { href: "/settings", en: "Account settings", ar: "إعدادات الحساب", kw: "settings profile password phone email name إعدادات الملف الشخصي كلمة المرور", icon: "account", menu: false },
  { href: "/settings/notifications", en: "Notifications settings", ar: "إعدادات الإشعارات", kw: "notification email alerts إشعارات تنبيهات بريد", icon: "notifprefs", menu: false },
  { href: "/onboarding", en: "Complete store setup", ar: "إكمال إعداد المتجر", kw: "setup onboarding store link shipping identity إعداد هوية المتجر الشحن الرابط", icon: "prefs", menu: false },
];

/* the icon each kind of record shows */
const GROUP_ICON: Record<Group, DkIconName> = { 0: "products", 1: "orders", 2: "discounts", 3: "policies", 4: "link" };

const copy = {
  en: {
    ph: "Search or jump to…",
    go: "Go",
    clear: "Clear search",
    noResults: "No results",
    groups: ["Products", "Orders", "Discounts", "Your pages", "Dashboard pages"],
    none: "Nothing found for",
    noneElse: "Nothing else found for",
    hint: "Try an order number, a customer, a product, a discount code or a page name.",
    label: "Search the dashboard",
    searching: "Searching…",
    ordersFailed: "Orders couldn't be searched right now.",
    pageTypes: ["General", "Return policy", "Legal: terms or privacy"],
    draft: "Draft",
    untitled: "Untitled page",
  },
  ar: {
    ph: "ابحث أو اقفز إلى صفحة…",
    go: "اذهب",
    clear: "مسح البحث",
    noResults: "لا نتائج",
    groups: ["المنتجات", "الطلبات", "الخصومات", "صفحاتك", "صفحات لوحة التحكم"],
    none: "لا توجد نتائج لـ",
    noneElse: "لا توجد نتائج أخرى لـ",
    hint: "جرّب رقم طلب أو اسم عميل أو منتج أو كود خصم أو اسم صفحة.",
    label: "ابحث في لوحة التحكم",
    searching: "جارٍ البحث…",
    ordersFailed: "تعذّر البحث في الطلبات الآن.",
    pageTypes: ["عامة", "سياسة الاستبدال والاسترجاع", "قانونية: الأحكام أو الخصوصية"],
    draft: "مسودة",
    untitled: "صفحة بدون عنوان",
  },
};

/* the one way every search compares words (foldText.ts) */
const norm = foldText;

/* Saved orders and products, cleaned the same way their own pages clean them (anything broken is left out) */
function read(key: "seen-orders" | "seen-products"): Record<string, unknown>[] {
  try {
    const raw = localStorage.getItem(key);
    return (key === "seen-orders" ? parseList(raw, cleanOrder) : parseList(raw, cleanProduct)) as unknown as Record<string, unknown>[];
  } catch {
    return [];
  }
}

/** Every product he has with the text it is searched by, however many there are: only what the list shows is cut.
    `list`: his categories, so a product is found by either name of its category */
export const productIndex = (products: Record<string, unknown>[], list: CategoryItem[] = []) =>
  products
    .filter((p) => !p.deletedAt)
    .map((p) => {
      const cats = productCategories(p);
      return { id: String(p.id), name: String(p.name ?? ""), cats, hay: norm(`${p.name ?? ""}\n${p.nameAr ?? ""}\n${p.nameEn ?? ""}\n${categorySearchNames(cats, list).join("\n")}\n${p.brand ?? ""}`) };
    });

type Local = { orders: Record<string, unknown>[]; products: Record<string, unknown>[]; cats: CategoryItem[] };
const noLocal: Local = { orders: [], products: [], cats: [] };

function Spinner() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 animate-spin motion-reduce:animate-none" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
      <path d="M12 3a9 9 0 1 1-9 9" />
    </svg>
  );
}

export function GlobalSearch() {
  const { lang } = usePrefs();
  const c = copy[lang];
  const dw = discountWords[lang];
  const router = useRouter();

  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [data, setData] = useState<Local>(noLocal);
  const store = useStoreOrders();
  /* his discounts, asked for once the search is used */
  const [used, setUsed] = useState(false);
  const { shown: discounts, state: discountsRead } = useKind("discounts", used);
  /* and his pages */
  const pagesKept = useKind("pages", used).value;
  const infoPages = useMemo(() => (used ? readInfoPages() : []), [used, pagesKept]); // eslint-disable-line react-hooks/exhaustive-deps
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  /* Fresh data every time the field is focused, since orders, products, discounts and pages change on other pages. The
     store's orders start loading now (not on the first key), and the list fetched is used again for the rest of the
     visit, refreshed in the background. */
  const refresh = () => {
    setData({ orders: read("seen-orders"), products: read("seen-products"), cats: readCategories() });
    loadStoreOrders();
    setUsed(true);
    void reload(["discounts"]);
  };

  /* Every record with the text it is searched by, worked out once per load and not on every key */
  const index = useMemo(() => {
    /* the store's orders and those asked for by their number; an order kept in this browser with the same number opens
       the store's one anyway (Orders.tsx), so it is shown once */
    const storeOrders = new Map<number, Order>();
    store.orders.forEach((o) => storeOrders.set(o.id, o));
    Object.values(store.numbers).forEach((o) => typeof o === "object" && storeOrders.set(o.id, o));
    const orders = [
      ...data.orders.filter((o) => !storeOrders.has(Number(o.id))).map((o) => ({ o, store: false })),
      ...[...storeOrders.values()].map((o) => ({ o: o as unknown as Record<string, unknown>, store: true })),
    ]
      .slice(0, 1000)
      .map(({ o, store }) => ({
        key: `${store ? "s" : "l"}${o.id}`,
        id: String(o.id),
        name: String(o.customer ?? ""),
        hay: norm(`${o.customer ?? ""}\n${o.email ?? ""}`),
        /* a store order's email comes masked (components/safeEmail.ts): a whole address typed finds it by its masked form */
        email: typeof o.email === "string" ? o.email : "",
        /* kept as bare digits (no +962 or leading 0) so a phone is found however it is typed, like on the Orders page */
        phone: phoneDigits(String(o.phone ?? "")),
      }));
    const products = productIndex(data.products, data.cats);
    const coupons = discounts.map((x) => ({ x, hay: norm(`${x.code}\n${x.name}`) }));
    const pagesIndex = infoPages.map((p) => ({ p, title: norm(`${p.title.en}\n${p.title.ar}`), body: norm(`${p.content.en}\n${p.content.ar}`) }));
    return { orders, products, coupons, infoPages: pagesIndex };
  }, [data, discounts, infoPages, store.orders, store.numbers]);

  const t = norm(q);
  /* a number typed (with or without "#"): an order older than those fetched is asked for by it */
  const number = /^#?\d{1,12}$/.test(t) ? t.replace(/^#/, "") : "";
  const asked = number ? store.numbers[number] : undefined;
  /* The store's orders are still on their way, or failed: "Nothing found" is never said for them, nor for the discounts
     on their way */
  const ordersPending = store.status === "loading" || asked === "loading";
  const pending = ordersPending || discountsRead === "loading";
  const ordersFailed = store.status === "failed" || asked === "failed";

  useEffect(() => {
    if (!number || store.status !== "ready") return;
    const timer = setTimeout(() => findStoreOrder(number), 350);
    return () => clearTimeout(timer);
  }, [number, store.status, store.orders]);

  const results = useMemo<Result[]>(() => {
    /* focused, before typing: every page of the menu (mock-up html:1821-1824) */
    if (!t) return pages.filter((p) => p.menu !== false).map((p) => ({ id: p.href, group: 4 as Group, label: lang === "ar" ? p.ar : p.en, href: p.href, icon: p.icon }));
    const out: Result[] = [];
    const sym = t.startsWith("#") ? t.slice(1) : t;
    const digits = phoneDigits(t);
    const by = (b: { en: string; ar: string }) => b[lang] || b[lang === "ar" ? "en" : "ar"];

    index.products.forEach((p) => {
      if (p.hay.includes(t)) out.push({ id: `p${p.id}`, group: 0, label: p.name, sub: p.cats.map((n) => shownCategory(n, data.cats, lang)).join(lang === "ar" ? "، " : ", "), href: `/products?open=${p.id}` });
    });

    index.orders.forEach((o) => {
      if ((sym && o.id.includes(sym)) || o.hay.includes(t) || emailMatches(o.email, t) || (digits.length >= 3 && o.phone.includes(digits))) {
        out.push({ id: `o${o.key}`, group: 1, label: o.name, sub: `#${o.id}`, href: `/orders?open=${o.id}` });
      }
    });

    index.coupons.forEach(({ x, hay }) => {
      if (!hay.includes(t)) return;
      /* its code (or an automatic discount's name), with its kind under it (the Discounts page's words) */
      const name = x.method === "auto" ? x.name : x.code;
      out.push({ id: `c${x.id}`, group: 2, label: name, sub: dw.types[discountType(x)].t, href: `/marketing/discounts?open=${encodeURIComponent(x.id)}` });
    });

    /* his pages whose title matches come before those where only the text does */
    const titled = index.infoPages.filter((p) => p.title.includes(t));
    const inText = index.infoPages.filter((p) => !p.title.includes(t) && p.body.includes(t));
    [...titled, ...inText].forEach(({ p }) => {
      const kind = c.pageTypes[p.type];
      out.push({ id: `i${p.id}`, group: 3, label: by(p.title) || c.untitled, sub: p.published ? kind : `${kind} · ${c.draft}`, href: `/pages?open=${p.id}` });
    });

    /* the setup is over once every step is done: nothing to complete there (Onboarding.tsx) */
    const setupOver = loadSetup()?.done.every(Boolean) === true;
    pages.forEach((p) => {
      if (setupOver && p.href === "/onboarding") return;
      /* Customize notifications opens in the tour too: it keeps its own copy of the switches (NotificationPrefs.tsx) */
      const label = lang === "ar" ? p.ar : p.en;
      if (norm(p.en).includes(t) || norm(p.ar).includes(t) || norm(p.kw).includes(t)) out.push({ id: p.href, group: 4, label, href: p.href, icon: p.icon });
    });

    const seen: Record<Group, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 };
    return out.filter((r) => ++seen[r.group] <= PER_GROUP[r.group]);
  }, [t, index, data.cats, lang, c, dw]);

  /* The highlighted result is kept by what it is, so results arriving later (store orders) don't move it */
  const activeAt = Math.max(0, results.findIndex((r) => r.id === activeId));
  const active = results[activeAt];
  useEffect(() => setActiveId(null), [q]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      /* Ctrl/⌘ K anywhere, and «/» when not typing somewhere else (mock-up html:1460), focus the search */
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
      if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") || (e.key === "/" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey)) {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const go = (r: Result) => {
    setOpen(false);
    setQ("");
    input.current?.blur();
    /* a result on the page already open: the page is not opened again, so it is told to open the item (the Orders page
       follows its address by itself) */
    const to = new URL(r.href, window.location.href);
    if (to.pathname === window.location.pathname && to.searchParams.has("open") && to.pathname !== "/orders") {
      window.history.replaceState(window.history.state, "", to.pathname + to.search + to.hash);
      window.dispatchEvent(new Event(SEARCH_OPEN));
      return;
    }
    leaveFirst(() => router.push(r.href));
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      setOpen(false);
      input.current?.blur();
    } else if (e.key === "ArrowDown" && results.length) {
      e.preventDefault();
      setActiveId(results[(activeAt + 1) % results.length].id);
    } else if (e.key === "ArrowUp" && results.length) {
      e.preventDefault();
      setActiveId(results[(activeAt - 1 + results.length) % results.length].id);
    } else if (e.key === "Enter" && active) {
      e.preventDefault();
      go(active);
    }
  };

  /* the list shows as soon as the field is focused: the menu's pages before typing, the results after */
  const showPanel = open;
  const typed = q.trim().length > 0;
  const shown = `“${q.trim()}”`;
  /* what a screen reader hears while the results change: only the waiting, a failure and an empty answer (the rows
     showing them in the list are hidden from it, so nothing is read twice) */
  const live = !showPanel || !typed
    ? ""
    : ordersPending || (pending && !results.length)
      ? c.searching
      : results.length
        ? ordersFailed
          ? c.ordersFailed
          : ""
        : ordersFailed
          ? `${c.ordersFailed} ${c.noneElse} ${shown}`
          : c.noResults;

  /* The pill: 260px at rest; focused, it springs open up to 420px (what the bar has room for), and back when it is left
     empty (mock-up html:1806-1830, easyui IOSSearchBar's spring: stiffness 200, damping 28, mass 0.85) */
  const reduce = useReducedMotion();
  const width = useMotionValue(260);
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(max-width: 760px)");
    const f = () => setPhone(m.matches);
    f();
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  const wide = open || typed;
  useEffect(() => {
    if (phone) return;
    const room = box.current?.parentElement?.clientWidth ?? 1200;
    const to = wide ? Math.max(260, Math.min(420, room - 420)) : 260;
    if (reduce) {
      width.set(to);
      return;
    }
    const a = animate(width, to, { type: "spring", stiffness: 200, damping: 28, mass: 0.85 });
    return () => a.stop();
  }, [wide, phone, reduce, width]);

  const statusRow = (pending: boolean) => (
    <div aria-hidden className="flex items-center gap-2 px-3 py-2.5 text-xs text-muted">
      {pending && <Spinner />}
      <span>{pending ? c.searching : c.ordersFailed}</span>
    </div>
  );

  const row = (r: Result) => {
    const on = r === active;
    const isPage = r.group === 4;
    return (
      <button
        key={r.id}
        id={`gs-${r.id}`}
        type="button"
        role="option"
        tabIndex={-1}
        aria-selected={on}
        onMouseEnter={() => setActiveId(r.id)}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => go(r)}
        className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-[9px] text-start text-sm text-dk-ink transition-colors duration-200 ${on ? "bg-dk-hover" : "hover:bg-dk-hover"}`}
      >
        <DkIcon name={r.icon ?? GROUP_ICON[r.group]} size={20} />
        <span dir="auto" className="min-w-0 truncate">{r.label}</span>
        {!isPage && r.sub && (
          <span dir="auto" className="ms-auto shrink-0 text-xs text-dk-muted">{r.sub}</span>
        )}
        {isPage && <small className="ms-auto shrink-0 text-xs text-dk-muted">{c.go} ↵</small>}
      </button>
    );
  };

  return (
    <motion.div
      ref={box}
      style={phone ? undefined : { width }}
      className={`dk-isb relative ms-auto ${phone ? "order-last basis-full pb-1" : "flex-none"}${open ? " on" : ""}${typed ? " has" : ""}`}
    >
      {/* the whole pill is the target (mock-up html:1836) */}
      <div data-nav-item className="dk-isb-pill" onClick={(e) => e.target === e.currentTarget && input.current?.focus()}>
        <span className="dk-isb-ic" aria-hidden onClick={() => input.current?.focus()}>
          <DkIcon name="search" size={20} />
        </span>
        <input
          ref={input}
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => {
            refresh();
            setOpen(true);
          }}
          onBlur={() => window.setTimeout(() => document.activeElement !== input.current && setOpen(false), 0)}
          onKeyDown={onKeyDown}
          placeholder={c.ph}
          aria-label={c.label}
          role="combobox"
          aria-expanded={showPanel}
          aria-controls="global-search-list"
          aria-autocomplete="list"
          aria-activedescendant={showPanel && active ? `gs-${active.id}` : undefined}
          autoComplete="off"
          spellCheck={false}
        />
        <button
          type="button"
          tabIndex={-1}
          className="dk-isb-x"
          aria-label={c.clear}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setQ("");
            input.current?.focus();
          }}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M7 7L17 17M17 7L7 17" />
          </svg>
        </button>
        <kbd className="dk-isb-k">Ctrl K</kbd>
      </div>
      <p role="status" aria-live="polite" className="sr-only">
        {live}
      </p>

      <div id="global-search-list" role="listbox" aria-label={c.label} className="dk-isb-res">
        {!showPanel ? null : results.length === 0 ? (
          pending ? (
            <div aria-hidden className="flex items-center justify-center gap-2 px-4 py-6 text-sm text-dk-muted">
              <Spinner />
              <span>{c.searching}</span>
            </div>
          ) : (
            <div aria-hidden className="p-3.5 text-[13px] text-dk-muted">
              {ordersFailed && <p className="mb-1">{c.ordersFailed}</p>}
              {c.noResults}
            </div>
          )
        ) : !typed ? (
          results.map(row)
        ) : (
          GROUPS.map((g) => {
            const items = results.filter((r) => r.group === g);
            const waiting = g === ORDERS && (ordersPending || ordersFailed);
            if (!items.length && !waiting) return null;
            return (
              <div key={g} role="group" aria-labelledby={`gs-group-${g}`} className="py-0.5">
                {/* the app also finds orders, products, coupons and his own pages (not in the mock-up: owner's choice), under these titles */}
                <p id={`gs-group-${g}`} className="px-2.5 pb-1 pt-2 text-[11px] font-semibold text-dk-muted">
                  {c.groups[g]}
                </p>
                {items.map(row)}
                {waiting && statusRow(ordersPending)}
              </div>
            );
          })
        )}
      </div>
    </motion.div>
  );
}
