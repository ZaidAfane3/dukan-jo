"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { brandName, content, dateLocale } from "./content";
import { DashboardBar } from "./DashboardBar";
import { usePrefs } from "./Prefs";
import { AnimatedNumber, RefreshButton, mulberry32 } from "./reportBits";
import { demoActive } from "./demoSandbox";
import { ordersCopy, type StatusKey } from "./ordersContent";
import { defaultStoreName, loadSetup } from "./setup";
import { rowIcons } from "./setupIcons";
import { shipServes, usePublicSettings } from "./platformPublic";
import { liveMissing, SellNeeds, sellWords, ShipDefaultNote, storeLiveNow, useSellReady } from "./ReadyToSell";
import { cleanOrder, money, parseList, typedMoney } from "./records";
import { Skeleton } from "./Skeleton";
import { latestOrders, ordersReport, percentChange, previousSpan, rangeSpan, salesFigures, salesSeries } from "./storeNumbers";
import { useStoreOrders } from "./useStoreOrders";
import { AnnouncementBanner } from "./AnnouncementBanner";
import { ThemeAccessNotice } from "./ThemeAccessNotice";
import { useStoreVisits } from "./storeVisits";
import { useCartSums } from "./storeCartsSummary";
import { dropUndos, offerUndo } from "./undo";
import { storeIsLive } from "./storefront/storage";
import { loadMaintenance, MAINTENANCE_KEY } from "./maintenance";
import { STORE_STATUS_EVENT } from "./StoreStatus";
import { onServer } from "./merchantApi";
import { lastNotReady, sendNow } from "./serverSync";
import { cleanWhy, type SellWhy } from "./sellWhy";
import { SAVED_CLOSE_MS, StatefulButton, useSaveState } from "./StatefulButton";
import { storeUrl } from "./siteAddress";
import { openStore } from "./StoreStatus";
import { usePageTitle } from "./pageTitle";
import { MERCHANT_MONEY, merchantMoney, moneyDecimals } from "./moneyText";
import { inLang, KNOWN_CITIES, type SellNeed } from "./safeOrder";
import { cleanGoalColor, GOAL_COLOR_KEY, goalHexNorm, goalHexOk } from "./goalColor";
import "./dashHome.css";

const TOTAL_TASKS = 6;

const icon = {
  viewBox: "0 0 24 24",
  className: "h-5 w-5",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

/* the mock-up's cards: white with a hairline, the abandoned carts on a soft one (no border). Each rises in on the page's
   first draw, one after another. PARITY: use the shared entrance animation (rise .7s) once it is merged. */
const card = "min-w-0 rounded-[18px] border border-fg/10 bg-card p-5";
const rise = "dh-rise";
const head = "mb-3.5 flex items-center justify-between gap-2.5";

/* A real store's home page: what Dukkan does not count yet says so, instead of showing a 0 that looks like a fact. A
   signed-in store's visitors and abandoned carts are kept by Dukkan's server (components/storeVisits.ts, storeCartsSummary.ts). */
const words = {
  en: {
    notTracked: "Not tracked yet", visitsNote: "{brand} counts the visitors of a store that is signed in and open at its link.", cartsNote: "{brand} keeps the carts customers leave on a store that is signed in and open at its link.",
    cartsFailed: "Your abandoned carts couldn't be loaded.", open: "Open order {id}", ordersWord: "orders",
    visitsViews: "{visits} visits · {views} page views",
    noVisitors: "No visitors yet", shareHint: "Share your store's link on WhatsApp or Instagram. Visitors show here within a minute.",
    /* the server leaves out the merchant's own visits (signed in on that browser), Dukkan's staff and programs */
    ownVisits: "Your own visits aren't counted",
    /* the orders (his browser's and his store's) could not be read */
    loadFailed: "Your orders couldn't be loaded. Check your connection and try again.", visitsFailed: "Your visitor numbers couldn't be loaded.", retry: "Try again",
    expected: "Orders waiting for delivery: {n} · expected {amount}",
    notCharged: "Card or CliQ test orders not counted (nothing was charged): {n}",
    testOrders: "Test orders not counted: {n} (card or CliQ, nothing charged)",
    /* the setup is done and the store is closed until he opens it (owner, 15 Dec 2026): said above the date */
    readyTitle: "Your store is ready", readySub: "It isn't open to customers yet. Open it whenever you're ready and customers can start visiting and ordering.",
    readyOpen: "Open your store", readyOpening: "Opening…", readyFailed: "Couldn't open your store. Try again.", readyNeeds: "Finish what's listed below first",
    cancel: "Cancel", minsAgo: "60 min ago", now: "Now", noPay: "Not recorded",
  },
  ar: {
    notTracked: "لا يُتتبّع بعد", visitsNote: "يحسب {brand} زوار المتجر المسجّل الدخول والمفتوح على رابطه.", cartsNote: "يحفظ {brand} السلات التي يتركها العملاء في المتجر المسجّل الدخول والمفتوح على رابطه.",
    cartsFailed: "تعذّر تحميل السلات المتروكة.", open: "فتح الطلب {id}", ordersWord: "طلبات",
    visitsViews: "{visits} زيارة · {views} مشاهدة صفحة",
    noVisitors: "لا زوار بعد", shareHint: "شارك رابط متجرك على واتساب أو إنستغرام. يظهر الزوار هنا خلال دقيقة.",
    ownVisits: "زياراتك أنت لا تُحتسب",
    loadFailed: "تعذّر تحميل طلباتك. تحقق من الاتصال وحاول مرة أخرى.", visitsFailed: "تعذّر تحميل أرقام الزوار.", retry: "حاول مرة أخرى",
    expected: "طلبات بانتظار التوصيل: {n} · المتوقَّع {amount}",
    notCharged: "طلبات تجريبية بالبطاقة أو كليك لا تُحتسب (لم يُخصم أي مبلغ): {n}",
    testOrders: "طلبات تجريبية لا تُحتسب: {n} (بطاقة أو كليك، لم يُخصم أي مبلغ)",
    readyTitle: "متجرك جاهز", readySub: "لم يُفتح للعملاء بعد. افتحه متى كنت مستعدًا ليبدأ العملاء بزيارته والطلب منه.",
    readyOpen: "افتح متجرك", readyOpening: "جارٍ الفتح…", readyFailed: "تعذّر فتح متجرك. حاول مرة أخرى.", readyNeeds: "أكمل ما في القائمة أدناه أولًا",
    cancel: "إلغاء", minsAgo: "قبل 60 د", now: "الآن", noPay: "غير مسجّلة",
  },
};

/* The setup card's track fills and its steps tick in the first time he sees it, not on every visit (the mock-up's
   "first view"). Kept in this browser only: it is a greeting, not something his other devices need to know. */
const LAUNCH_SEEN = "dukkan-launch-seen";

function launchSeenBefore(): boolean {
  try {
    const seen = localStorage.getItem(LAUNCH_SEEN) === "1";
    if (!seen) localStorage.setItem(LAUNCH_SEEN, "1");
    return seen;
  } catch {
    return true;
  }
}

/* The monthly sales goal he sets on the home page. A "seen-" key, so it is kept on the server with the rest of his store */
const GOAL_KEY = "seen-goal";

function readGoal(): number {
  try {
    return money(localStorage.getItem(GOAL_KEY)) ?? 0;
  } catch {
    return 0;
  }
}

function readGoalColor(): string {
  try {
    return cleanGoalColor(localStorage.getItem(GOAL_COLOR_KEY));
  } catch {
    return "";
  }
}

function NotTracked({ title, note }: { title: string; note: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
      <span className="grid h-20 w-20 place-items-center rounded-3xl bg-soft text-muted">
        <svg {...icon} className="h-9 w-9"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
      </span>
      <p className="mt-4 font-bold">{title}</p>
      <p className="mt-1 max-w-[16rem] text-sm text-muted">{note}</p>
    </div>
  );
}

function EmptyState({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
      <span className="grid h-20 w-20 place-items-center rounded-3xl bg-soft text-primary">
        <svg {...icon} className="h-9 w-9"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>
      </span>
      <p className="mt-4 font-bold">{title}</p>
      <p className="mt-1 max-w-[16rem] text-sm text-muted">{hint}</p>
    </div>
  );
}

/** 950 stays 950; 1,250 becomes 1.2K; 15,300 becomes 15K; 2,400,000 becomes 2.4M. Short enough for a narrow bar. */
function short(n: number): string {
  const f = (v: number, unit: string) => `${v >= 10 ? Math.round(v) : Math.round(v * 10) / 10}${unit}`;
  if (n < 1000) return String(n);
  if (n < 1_000_000) return f(n / 1000, "K");
  return f(n / 1_000_000, "M");
}

/* ---------- the month summary's figures: two-tone icons (no tile) and the change badge ---------- */

/* each figure's icon, two-tone (CLAUDE.md, Icons): `tn` is its one pale shape (dashHome.css .dh-ic) */
const KPI_ICONS: Record<"visits" | "sales" | "orders" | "avg", React.ReactNode> = {
  visits: (
    <>
      <path className="tn" stroke="none" d="M12.2 8.2a3.2 3.2 0 1 1-6.4 0a3.2 3.2 0 1 1 6.4 0ZM3.5 19.8c0-3.1 2.4-5.3 5.5-5.3s5.5 2.2 5.5 5.3Z" />
      <path d="M12.2 8.2a3.2 3.2 0 1 1-6.4 0a3.2 3.2 0 1 1 6.4 0Z" /><path d="M3.5 19.8c0-3.1 2.4-5.3 5.5-5.3s5.5 2.2 5.5 5.3" /><path d="M15.4 5.1a3.2 3.2 0 0 1 0 6.2" /><path d="M17.2 14.9c2 .7 3.3 2.5 3.3 4.9" />
    </>
  ),
  /* a banknote: net sales is money in, not the currency's letters */
  sales: (
    <>
      <path className="tn" stroke="none" d="M3.5 7.5A1.5 1.5 0 0 1 5 6h14a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 18H5a1.5 1.5 0 0 1-1.5-1.5Z" />
      <path d="M3.5 7.5A1.5 1.5 0 0 1 5 6h14a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 18H5a1.5 1.5 0 0 1-1.5-1.5Z" /><path d="M14.6 12a2.6 2.6 0 1 1-5.2 0a2.6 2.6 0 1 1 5.2 0Z" /><path d="M6.6 12h.01" /><path d="M17.4 12h.01" />
    </>
  ),
  orders: (
    <>
      <path className="tn" stroke="none" d="M12 3.2l7.8 4.3L12 11.8 4.2 7.5Z" />
      <path d="M12 3.2l7.8 4.3v9L12 20.8l-7.8-4.3v-9Z" /><path d="M4.2 7.5L12 11.8l7.8-4.3" /><path d="M12 11.8v9" /><path d="M8.1 5.35l7.8 4.3" />
    </>
  ),
  avg: (
    <>
      <path className="tn" stroke="none" d="M21 16.5a4.3 4.3 0 1 1-8.6 0a4.3 4.3 0 1 1 8.6 0Z" />
      <path d="M17 9.5v-5a1 1 0 0 0-1-1H6a1 1 0 0 0-1 1v16l2.2-1.4 2.2 1.4 1.4-.9" /><path d="M8.2 7.8h5.6" /><path d="M8.2 11.3h3" /><path d="M21 16.5a4.3 4.3 0 1 1-8.6 0a4.3 4.3 0 1 1 8.6 0Z" /><path d="M16.7 14.8v3.4" />
    </>
  ),
};

/** A figure's change from the same days of last month: an outlined badge with an arrow and the percent (no sign), green
    up and red down, read aloud as "Up 12%". None when there is no change or nothing to compare with. */
function ChangeBadge({ d, up, down }: { d: number | null; up: string; down: string }) {
  const n = d === null ? 0 : Math.round(Math.abs(d));
  if (!n || d === null) return null;
  const rise = d > 0;
  const c = rise ? "#1F7A3D" : "#B93A2B";
  return (
    <span className="dh-badge" dir="ltr" role="img" aria-label={`${rise ? up : down}${n}%`} style={{ "--kc": c } as React.CSSProperties}>
      <svg aria-hidden="true" viewBox="0 0 12 12" fill="none" stroke={c} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d={rise ? "M6 10V2M2.5 5.5L6 2l3.5 3.5" : "M6 2v8M2.5 6.5L6 10l3.5-3.5"} />
      </svg>
      <span>{n}%</span>
    </span>
  );
}

/** How an order was paid, by its logo on a small outlined tile (cash has no brand: a drawn banknote) */
function PayMark({ pay, label }: { pay?: "cliq" | "cash" | "card"; label: string }) {
  return (
    <span role="img" aria-label={label} title={label} className="inline-grid h-[22px] w-9 place-items-center overflow-hidden rounded-md border border-fg/15 bg-white">
      {pay === "cliq" || pay === "card" ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={pay === "cliq" ? "/logos/cliq-tight.png" : "/logos/visa.png"} alt="" className={`${pay === "cliq" ? "h-[70%]" : "h-[45%]"} w-auto max-w-[80%] object-contain`} />
      ) : pay === "cash" ? (
        <svg viewBox="0 0 24 24" className="h-[70%] w-auto text-emerald-700" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <rect x="2.5" y="6" width="19" height="12" rx="2" /><circle cx="12" cy="12" r="2.6" /><path d="M6 9.5v5M18 9.5v5" />
        </svg>
      ) : (
        <span className="text-[10px] font-bold text-muted">—</span>
      )}
    </span>
  );
}

/** The goal's bar fills from empty to where the month has reached, 0.45 s after it shows, over 1.7 s, with the money and
    the percent counting up with it (the mock-up's goal). Drawn straight into the page, not through React, so the
    whole home page is not drawn again on every frame. */
function useGoalGrow(progress: number, sales: number, run: unknown) {
  const bar = useRef<HTMLSpanElement>(null);
  const num = useRef<HTMLSpanElement>(null);
  const pct = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now() + (still ? 0 : 450);
    const ease = (x: number) => 1 - Math.pow(1 - x, 3);
    let raf = 0;
    const step = (now: number) => {
      const k = still ? 1 : Math.max(0, Math.min(1, (now - start) / 1700));
      const e = ease(k);
      if (bar.current) bar.current.style.width = `${progress * e}%`;
      if (num.current) num.current.textContent = merchantMoney(sales * e);
      if (pct.current) pct.current.textContent = `${Math.round(progress * e)}%`;
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [progress, sales, run]);
  return { bar, num, pct };
}

export function Dashboard() {
  const { lang } = usePrefs();
  const router = useRouter();
  const h = content[lang].home;
  const r = content[lang].reports;
  const cur = r.currency;
  const w = words[lang];
  const tasks = content[lang].onboarding.tasks;

  const [sample, setSample] = useState(false);
  /* In the platform tour everything is already made-up data, so the sample switch is not needed */
  const [tour, setTour] = useState(false);
  /* In the tour the latest orders are the same orders the Orders page lists */
  const [tourOrders, setTourOrders] = useState<{ n: number; name: string; city: string; pay?: "cliq" | "cash" | "card"; total: number; status: StatusKey }[]>([]);
  const [seed, setSeed] = useState(1);
  /* "Monthly" first and on when the page opens, as in the mock-up */
  const [mode, setMode] = useState<"daily" | "monthly">("monthly");
  /* the bar pointed at (or focused): its tooltip shows above it */
  const [tip, setTip] = useState<{ i: number; x: number; y: number } | null>(null);
  const stackRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  /* when each card was last refreshed by its button ("Updated at 14:05" on the button) */
  const [updated, setUpdated] = useState<Record<string, string>>({});
  /* a refresh of the summary grows its bars again */
  const [replay, setReplay] = useState(0);
  const [name, setName] = useState("");
  const [done, setDone] = useState<boolean[]>(() => Array(TOTAL_TASKS).fill(false));
  const doneCount = done.filter(Boolean).length;
  const [logo, setLogo] = useState("");
  const [launchGo, setLaunchGo] = useState(false);
  /* the saved setup was read (until then neither the setup card nor the live card shows, so neither flashes) */
  const [setupRead, setSetupRead] = useState(false);
  /* his store's link, once the setup gave it one */
  const [slug, setSlug] = useState("");
  /* closed since the setup ended, never opened (maintenance.ts `ready`): the banner above the date with «افتح متجرك» */
  const [ready, setReady] = useState(false);
  /* «افتح متجرك» on its way to the server, or the server did not keep it */
  const [opening, setOpening] = useState(false);
  const [openFailed, setOpenFailed] = useState(false);
  /* what customers can't do yet: order delivery (no delivery choice: safeOrder storeDelivery, while pickup is on) */
  const [noShipping, setNoShipping] = useState(false);
  /* whether the store can sell (safeOrder readyToSell: a way to pay that is on, and pickup or a valid delivery choice),
     and whether customers can see it now (its design saved, not taken offline). His own courier counts once Dukkan
     approved its proof, as on the server (useSellReady proof), so the list says when that is what is missing. */
  const sell = useSellReady({ proof: true });
  const [liveNow, setLiveNow] = useState(false);
  /* the store is published but taken offline (not live): said at the top, so he never forgets it is closed */
  const [paused, setPaused] = useState(false);
  /* his Dukkan Ship pickup city as saved ("" when he does not use Dukkan Ship): a city Diwan took off the list is said here
     too, not only on Delivery options (the bell tells him once) */
  const [shipCity, setShipCity] = useState("");
  const platform = usePublicSettings();
  /* Diwan's switches for this page (platform setting home_options): his own goal colour, the change badges */
  const options = platform.home_options;
  /* live with no delivery choice saved: it delivers with Dukkan Ship by default (ReadyToSell shipsByDefault) */
  const shipDefault = liveNow && sell.read && sell.shipDefault;
  /* «افتح متجرك» waits until the store can sell, by the rule the server opens a saved store with (safeOrder liveMissing) */
  const canOpen = sell.read && liveMissing(sell.missing, sell.shipDefault).length === 0;
  /* the server did not open it as not ready to sell (app/api/store PUT "not-ready", serverSync.ts lastNotReady) for
     something this page did not know of (changed on another device or in Diwan): what it said is missing */
  const [openRefused, setOpenRefused] = useState<{ missing: SellNeed[]; why?: SellWhy } | null>(null);
  const openNow = async () => {
    if (opening || !canOpen) return;
    setOpening(true);
    setOpenFailed(false);
    setOpenRefused(null);
    const before = lastNotReady();
    const ok = await openStore();
    setOpening(false);
    /* opened: the congratulations pop-up comes from the dashboard's bar (StoreOpenedPopup.tsx StoreOpenedGreeting), once */
    if (ok && !loadMaintenance().on) return;
    const r = lastNotReady();
    const missing = r !== before && Array.isArray(r.missing) ? (r.missing as unknown[]).filter((m): m is SellNeed => m === "pay" || m === "delivery" || m === "setup") : [];
    if (missing.length && missing.length === (r.missing as unknown[]).length) setOpenRefused({ missing, why: cleanWhy(r.why) });
    else setOpenFailed(true);
  };
  const [goal, setGoal] = useState(0);
  /* the goal bar's colour he typed ("" is espresso brown) */
  const [goalColor, setGoalColor] = useState("");
  const [goalOpen, setGoalOpen] = useState(false);
  /* "Save goal" shows the goal reaching the server (StatefulButton.tsx); the form closes once it says "Saved" */
  const goalSaving = useSaveState();
  const [goalText, setGoalText] = useState("");
  const [colorText, setColorText] = useState("");
  const [now, setNow] = useState<Date | null>(null);
  /* A signed-in store's visitors, from Dukkan's server (read again every minute); the tour keeps its made-up ones */
  const visitors = useStoreVisits();
  const realVisits = visitors.on && !sample ? visitors.stats : null;
  /* A signed-in store's abandoned carts this month (the month the page's other figures are for), from Dukkan's server */
  const carts = useCartSums(2);
  /* A real store's orders (his browser's and, signed in, the ones customers placed on his store: the same list the
     Orders page shows) and products: read when the page opens, every minute, when he comes back to the tab and by
     each refresh button (useStoreOrders.ts) */
  const data = useStoreOrders();
  /* before the first answer the numbers are grey blocks, not zeros that read as "no sales" */
  const numbersLoading = !sample && data.state === "loading";
  const numbersFailed = !sample && data.state === "failed";

  usePageTitle(`${brandName(lang)} | ${h.pageTitle}`);

  useEffect(() => {
    const s = loadSetup();
    setNoShipping(!s?.shipping);
    setShipCity(s?.shipping?.mode === "seen" ? s.shipping.city : "");
    setLiveNow(storeLiveNow());
    if (s) {
      setName(s.name);
      setDone(Array.from({ length: TOTAL_TASKS }, (_, i) => s.done[i] === true));
      setLogo(s.logo ?? "");
      setSlug(s.slug ?? "");
      if (s.done.filter(Boolean).length < TOTAL_TASKS && !demoActive()) setLaunchGo(!launchSeenBefore());
    } else if (!demoActive()) setLaunchGo(!launchSeenBefore());
    setSetupRead(true);
    /* In the platform tour the home page starts with its sample numbers on, so it is not empty */
    if (demoActive()) {
      setSample(true);
      setTour(true);
      try {
        const list = parseList(localStorage.getItem("seen-orders"), cleanOrder);
        setTourOrders(list.sort((a, b) => b.created - a.created).slice(0, 5).map((x) => ({ n: x.id, name: x.customer, city: x.city ?? "", pay: x.pay, total: x.total, status: x.status })));
      } catch {
        /* the sample list stays */
      }
      /* The store in the tour already has a monthly target */
      setGoal(2500);
      setNow(new Date());
    } else {
      setGoal(readGoal());
      setGoalColor(readGoalColor());
      setNow(new Date());
    }
  }, []);

  /* paused or opened from the profile menu (or in another tab): the home page follows */
  useEffect(() => {
    const read = () => {
      const m = loadMaintenance();
      setPaused(storeIsLive() && m.on);
      setReady(storeIsLive() && m.on && m.ready === true);
      setLiveNow(storeLiveNow());
    };
    read();
    const onStorage = (e: StorageEvent) => (e.key === null || e.key.endsWith(MAINTENANCE_KEY)) && read();
    window.addEventListener(STORE_STATUS_EVENT, read);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(STORE_STATUS_EVENT, read);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  /* The tour draws a fresh set of sample numbers; a real store reads its orders (and its visitors) again. Once done, the
     button's tooltip says when ("Updated at 14:05") and the summary's bars grow in again. */
  const reloadVisits = visitors.reload;
  const reloadOrders = data.reload;
  const reloadCarts = carts.reload;
  const refresh = useCallback((id: string) => {
    setBusy((b) => ({ ...b, [id]: true }));
    const finished = () => {
      const t = new Date();
      setUpdated((u) => ({ ...u, [id]: `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}` }));
      if (id === "summary") setReplay((n) => n + 1);
      setBusy((b) => ({ ...b, [id]: false }));
    };
    if (!demoActive()) {
      void Promise.all([reloadVisits(), reloadOrders(), reloadCarts()]).finally(() => {
        setNow(new Date());
        finished();
      });
      return;
    }
    window.setTimeout(() => {
      setSeed((s) => s + 1);
      finished();
    }, 900);
  }, [reloadOrders, reloadVisits, reloadCarts]);
  const refreshTitle = (id: string) => (updated[id] ? `${h.updatedAt} ${updated[id]}` : undefined);

  /* the goal as it is now, for an undo (it checks the goal was not changed again since) */
  const goalNow = useRef(0);
  useEffect(() => {
    goalNow.current = goal;
  }, [goal]);
  /* only this page shows the goal: its undo goes when it closes */
  useEffect(() => () => dropUndos("home"), []);
  /* A real store's goal is kept, so it is still there tomorrow and on his other devices */
  const putGoal = (v: number) => {
    goalNow.current = v;
    setGoal(v);
    if (tour) return;
    try {
      localStorage.setItem(GOAL_KEY, String(v));
    } catch {
      /* storage blocked: the goal lasts until the page closes */
    }
  };
  /* with an Undo that puts the goal before back */
  const keepGoal = (v: number) => {
    const was = goalNow.current;
    if (v === was) return;
    putGoal(v);
    offerUndo({
      scope: "home",
      label: (l) => (l === "ar" ? `تغيّر هدف المبيعات الشهري إلى ${v} د.أ` : `Monthly sales goal changed to ${v} JOD`),
      undo: () => {
        if (goalNow.current !== v) return false;
        putGoal(was);
      },
    });
  };
  /* the bar's colour, kept with the goal (the server keeps it only while Diwan allows a colour: app/api/store) */
  const putGoalColor = (v: string) => {
    setGoalColor(v);
    if (tour) return;
    try {
      localStorage.setItem(GOAL_COLOR_KEY, v);
    } catch {
      /* storage blocked: the colour lasts until the page closes */
    }
  };
  const openGoal = () => {
    setGoalText(goal > 0 ? String(goal) : "");
    setColorText(goalColor ? goalColor.slice(1).toUpperCase() : "");
    goalSaving.reset();
    setGoalOpen(true);
  };
  const closeGoal = () => {
    setGoalOpen(false);
    setGoalText("");
    setColorText("");
  };
  const colorBad = options.goalColor && colorText !== "" && !goalHexOk(colorText);
  const goalTyped = money(goalText) ?? 0;
  const saveGoal = () => {
    /* already saved and about to close */
    if (goalSaving.state === "success") return;
    if (!(goalTyped > 0) || colorBad) return;
    keepGoal(goalTyped);
    if (options.goalColor) putGoalColor(colorText ? goalHexNorm(colorText) : "");
    void goalSaving.run(async () => (await sendNow()) === "ok").then((ok) => {
      if (!ok) return;
      setTimeout(closeGoal, SAVED_CLOSE_MS);
    });
  };

  /* ---------- Chart data (all zero for a new store) ---------- */
  /* a real store's "today" moves on with each read of its orders (every minute), so a page left open past midnight follows */
  const today = (!sample && data.at) || now || new Date(2026, 0, 1);
  const year = today.getFullYear();
  const month = today.getMonth();
  const locale = dateLocale(lang);
  const monthYear = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(today);
  const monthLong = (m: number) => new Intl.DateTimeFormat(locale, { month: "long" }).format(new Date(year, m, 1));
  /* today, as the mock-up's pill writes it: «الجمعة 4 ديسمبر» / "Friday 4 December" (no comma) */
  const todayParts = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long" }).formatToParts(today);
  const part = (t: string) => todayParts.find((p) => p.type === t)?.value ?? "";
  const todayText = `${part("weekday")} ${part("day")} ${part("month")}`;

  const length = mode === "daily" ? new Date(year, month + 1, 0).getDate() : 12;
  const current = mode === "daily" ? today.getDate() - 1 : month;
  const rnd = mulberry32(seed * 9973 + (mode === "daily" ? 1 : 2));
  /* The tour's made-up numbers (unchanged); a real store's come from its own orders (storeNumbers.ts) */
  const real = salesSeries(data.orders, today, mode);
  const sales = sample
    ? Array.from({ length }, (_, i) => {
        const v = Math.round((mode === "daily" ? 20 + rnd() * 140 : 600 + rnd() * 2400) * 100) / 100;
        return i <= current ? v : 0;
      })
    : real.sales;
  const orders = sample ? sales.map((v) => (v ? Math.max(1, Math.round(v / (16 + rnd() * 12))) : 0)) : real.orders;
  /* A real store's figures under the chart are this month's in both views, like the title says (and the goal is a
     monthly one); the tour keeps adding up its chart */
  const thisMonth = sample ? null : salesFigures(data.orders, data.products, rangeSpan(2, today));
  /* the same days of last month (1 to 13 November beside 1 to 13 December), for each figure's change badge */
  const lastMonth = sample ? null : salesFigures(data.orders, data.products, previousSpan(2, today));
  /* the tour's figures are this month's too (the title says "This month"): in Monthly its own month's bar, in Daily its
     days added up. Adding up the whole year made them twelve times too big beside the monthly goal. */
  const sampleMonth = (list: number[]) => (mode === "monthly" ? (list[current] ?? 0) : list.reduce((x, y) => x + y, 0));
  const netSales = thisMonth ? thisMonth.sales : Math.round(sampleMonth(sales) * 100) / 100;
  /* every real order placed this month, whatever its status (as Reports counts orders): a new order shows at once. Card
     or CliQ test orders (storeNumbers.ts isTestOrder: nothing was charged) are not his orders' count (ordersReport and the
     chart leave them out): a small note says how many there were */
  const monthOrders = thisMonth ? ordersReport(data.orders, rangeSpan(2, today)) : null;
  const lastMonthOrders = thisMonth ? ordersReport(data.orders, previousSpan(2, today)) : null;
  const orderTotal = monthOrders ? monthOrders.all : sampleMonth(orders);
  const testOrders = monthOrders?.test ?? 0;
  const average = thisMonth ? thisMonth.average : orderTotal ? Math.round((netSales / orderTotal) * 100) / 100 : 0;
  const visits = sample ? Math.round(netSales * (6 + rnd() * 3)) + 1 + Math.floor(rnd() * 8) : 0;
  /* the tour's changes are made up like its numbers; a real store's compare with the same days of last month (none for
     its visitors: the server keeps their last 30 days only, not last month's) */
  const sampleChange = () => Math.round((rnd() * 30 - 10) * 10) / 10;
  const change = {
    visits: sample ? sampleChange() : null,
    sales: sample ? sampleChange() : thisMonth && lastMonth ? percentChange(thisMonth.sales, lastMonth.sales) : null,
    orders: sample ? sampleChange() : monthOrders && lastMonthOrders ? percentChange(monthOrders.all, lastMonthOrders.all) : null,
    avg: sample ? sampleChange() : thisMonth && lastMonth ? percentChange(thisMonth.average, lastMonth.average) : null,
  };
  const peak = Math.max(...sales, 1);
  const tipLabel = (i: number) => (mode === "daily" ? `${i + 1} ${monthLong(month)}` : monthLong(i));

  /* the tooltip over the bar pointed at: centred on it, kept inside the chart */
  const showTip = (i: number, el: HTMLElement) => {
    const box = stackRef.current?.getBoundingClientRect();
    if (!box) return;
    const b = el.getBoundingClientRect();
    const wTip = tipRef.current?.offsetWidth || 170;
    const x = Math.max(0, Math.min(b.left - box.left + b.width / 2 - wTip / 2, box.width - wTip));
    setTip({ i, x, y: b.top - box.top - 10 });
  };

  /* ---------- Smaller cards ---------- */
  const rndSmall = mulberry32(seed * 7717 + 3);
  const lastHour = Array.from({ length: 12 }, () => (sample ? Math.round(2 + rndSmall() * 14) : 0));
  const lastHourSum = lastHour.reduce((a, b) => a + b, 0);
  const abandoned = sample ? Math.round(6 + rndSmall() * 18) : 0;
  const waiting = sample ? Math.round(abandoned * (18 + rndSmall() * 14) * 100) / 100 : 0;
  type Row = { n: number; id?: number; name: string; city: string; pay?: "cliq" | "cash" | "card"; status: StatusKey; total: string };
  const latest: Row[] =
    tour && tourOrders.length
      ? tourOrders.map((x) => ({ ...x, total: fmt(x.total) }))
      : sample
        ? h.latestSample.map((x) => ({ ...x, total: sampleMoney(x.total) }))
        : latestOrders(data.orders, 5).map((o) => ({ id: o.id, n: o.id, name: o.customer, city: o.city ?? "", pay: o.pay, status: o.status, total: fmt(o.total) }));

  const goalProgress = goal > 0 ? Math.min((netSales / goal) * 100, 100) : 0;
  const grow = useGoalGrow(goalProgress, netSales, `${goal}-${goalOpen}`);
  const barColor = options.goalColor && goalColor ? goalColor : undefined;

  /* ---------- The setup card ---------- */
  const n = TOTAL_TASKS;
  /* where each step sits on the track (4% to 84%, the shop at the end), and the step he is on: the first not done */
  const X = (k: number) => 4 + k * (80 / (n - 1));
  const at = done.findIndex((d) => !d);
  const allDone = at < 0;
  const storeName = name || defaultStoreName(lang);
  const [titlePre, titlePost = ""] = h.setupTitle.split("{name}");

  const reveal = (delay: string) => ({ animationDelay: delay });
  const pay = ordersCopy[lang].payNames;

  return (
    <div className="dash dh min-h-screen bg-page">
      {/* PARITY: the shared top bar shows the path «دكان / الرئيسية» once it is merged */}
      <DashboardBar active="home" subtabs={[h.summaryTab]} activeSub={0} />

      <main data-lang-fade className="mx-auto max-w-[1720px] space-y-6 px-5 py-8 md:px-10">
        {/* Dukkan's announcements meant for this shop (signed in only) */}
        <AnnouncementBanner />
        {/* a paid theme in use that was never bought: the store goes back to the free theme, and this says so once */}
        <ThemeAccessNotice />

        {/* The setup card, above the greeting, until every task is done (the tour shows a store already running, so it has
            none): a dark card with the store's launch as a track of its setup tasks. Each step opens its task; the track
            fills and the done steps tick in the first time he sees it. */}
        {!tour && setupRead && doneCount < TOTAL_TASKS && (
          <section className={`dh-lc ${launchGo ? "go" : ""} ${rise}`} aria-labelledby="dh-launch">
            <div className="flex items-center justify-between gap-4">
              <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                <span className="dh-eb">{h.setupEyebrow}</span>
                <h2 id="dh-launch" className="text-lg font-semibold">
                  {titlePre}
                  <span dir="auto" className="dh-acc">{storeName}</span>
                  {titlePost}
                </h2>
              </div>
              <div className="flex shrink-0 items-center gap-2.5">
                <span className="dh-lcount"><bdi>{h.setupProgress.replace("{done}", String(doneCount)).replace("{total}", String(n))}</bdi></span>
                <a href="/onboarding" className="dh-lgo">
                  {h.setupCta} <span aria-hidden>{lang === "ar" ? "←" : "→"}</span>
                </a>
              </div>
            </div>
            <div className="dh-track" style={{ "--p": allDone ? 100 : X(at) } as React.CSSProperties} role="list">
              <i className="dh-lane" aria-hidden />
              <i className="dh-fill" aria-hidden />
              {tasks.map((t, k) => (
                /* the design is its own page; every other task opens on the setup page (Onboarding ?task=) */
                <a
                  key={k}
                  role="listitem"
                  href={k === n - 1 ? "/design" : `/onboarding?task=${k}`}
                  className={`dh-node ${done[k] ? "done" : k === at ? "cur" : ""}`}
                  style={{ "--x": X(k), "--i": k } as React.CSSProperties}
                  aria-label={`${t.title}: ${done[k] ? content[lang].onboarding.taskDone : content[lang].onboarding.taskNotDone}`}
                >
                  <span className="dh-dot">
                    <i>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d={rowIcons[k].line} />
                        {rowIcons[k].dots && <path d={rowIcons[k].dots} fill="currentColor" stroke="none" />}
                      </svg>
                    </i>
                  </span>
                  <small>{t.title}</small>
                </a>
              ))}
              {/* the shop at the end (his logo once he uploaded one), lit when every step is done */}
              <span className={`dh-shop ${allDone ? "on" : ""} ${logo ? "logo" : ""}`} aria-hidden="true">
                {logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={logo} alt="" />
                ) : (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d={rowIcons[0].line} />
                  </svg>
                )}
              </span>
            </div>
          </section>
        )}

        {/* The setup is done and the store is closed until he opens it himself (owner, 15 Dec 2026; Diwan's setup_auto_open
            off): said above the date, with «افتح متجرك», the same change as the account menu's switch (StoreStatus.tsx
            openStore, checked by the server: app/api/store PUT). Opened, the congratulations pop-up shows once
            (StoreOpenedPopup.tsx, from the dashboard's bar, wherever he opens it). What it still
            needs to sell is listed under the greeting (SellNeeds), and the button waits for it. */}
        {!tour && setupRead && ready && slug && (
          <section role="status" aria-labelledby="dh-ready" className={`${rise} flex min-w-0 flex-wrap items-center justify-between gap-4 rounded-[18px] border border-primary/30 bg-brand-mist p-5`}>
            <div className="flex min-w-0 flex-1 items-center gap-4">
              <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full bg-card ring-1 ring-primary/25" aria-hidden>
                {/* a soft ring pulsing out: it is waiting for him (still with reduced motion: dashHome.css) */}
                <i className="absolute inset-0 rounded-full border-2 border-primary/50 [animation:dh-pulse_2s_ease-out_infinite]" />
                <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="dh-ic">
                  <path className="tn" stroke="none" d="M4.5 10.5h15V20h-15Z" />
                  <path d="M3 9l1.5-5h15L21 9" /><path d="M3 9h18v1.5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0V9Z" /><path d="M4.5 13v7h15v-7" /><path d="M10 20v-4h4v4" />
                </svg>
              </span>
              <div className="min-w-0">
                <h2 id="dh-ready" className="font-bold">{w.readyTitle}</h2>
                <p className="mt-1 text-sm text-muted">{w.readySub}</p>
                {openFailed && !opening && <p role="alert" className="mt-1 text-xs font-semibold text-rose-600">{w.readyFailed}</p>}
                {/* once this page knows it too, the list under the greeting says it (and the button waits) */}
                {openRefused && !opening && canOpen && <SellNeeds lang={lang} missing={openRefused.missing} why={openRefused.why} className="mt-2" />}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void openNow()}
              disabled={opening || !canOpen}
              aria-busy={opening || undefined}
              title={!canOpen ? w.readyNeeds : undefined}
              className="dh-ink rounded-xl px-6 py-2.5 text-sm font-semibold transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
            >
              {opening ? w.readyOpening : w.readyOpen}
            </button>
          </section>
        )}
        {/* The store is not live: visitors can't see it until he makes it live again from the account menu ("not live" to
            him, never "maintenance": that is only the visitors' page) */}
        {!tour && paused && !ready && (
          <p role="status" className="flex items-start gap-2.5 rounded-xl bg-amber-500/15 px-4 py-3 text-sm font-medium text-amber-900">
            <span aria-hidden className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-amber-500" />
            <span>
              <span className="font-bold">{lang === "ar" ? "متجرك غير منشور." : "Your store isn't live."}</span>{" "}
              {lang === "ar"
                ? "لا يستطيع الزوار رؤيته أو الطلب منه. لنشره من جديد استخدم مفتاح «المتجر غير منشور» في قائمة الحساب أعلى الصفحة."
                : "Visitors can't see it or order. To make it live again, use the \"Store not live\" switch in the account menu at the top of the page."}
            </span>
          </p>
        )}

        {/* Greeting: today's date in a pill, the store's name in the script font, and the Monthly / Daily switch.
            PARITY: use <PageHead eyebrow={todayText} icon="home" title={…} accent={name} sub={h.welcomeSub} right={…} /> */}
        <div className={rise}>
          <span className="inline-flex items-center gap-2 rounded-full bg-brand-mist px-3.5 py-[7px] text-[12.5px] font-semibold text-brand-deep">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="dh-ic">
              <path className="tn" stroke="none" d="M4 9.15L12 3l8 6.15V19a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z" />
              <path d="M4 9.15L12 3l8 6.15V19a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z" /><path d="M9.5 21v-5.5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V21" />
            </svg>
            {todayText}
          </span>
          <div className="mb-1 mt-2.5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-[32px] font-bold leading-[1.2]">
                {name ? (
                  <>
                    {h.welcome.split("{name}")[0]}
                    <span dir="auto" className="dh-acc">{name}</span>
                    {h.welcome.split("{name}")[1] ?? ""}
                  </>
                ) : (
                  h.welcomeNoName
                )}
              </h1>
              <p className="mt-1.5 text-muted">{h.welcomeSub}</p>
            </div>
            {/* PARITY: use <Pill> (the gliding pill tabs) */}
            <div role="group" aria-label={h.summaryTitle.replace("{month}", monthYear)} className="inline-flex gap-0.5 rounded-full bg-soft p-[3px]">
              {(["monthly", "daily"] as const).map((m) => (
                <button key={m} type="button" aria-pressed={mode === m} onClick={() => { setMode(m); setTip(null); }} className={`rounded-full px-[13px] py-[5px] text-[12.5px] transition ${mode === m ? "bg-card text-fg shadow-sm" : "text-muted hover:text-fg"}`}>
                  {m === "daily" ? h.daily : h.monthly}
                </button>
              ))}
            </div>
          </div>
        </div>


        {/* What stops customers ordering, each with a link to fix it on Delivery options (the tour's store has both) */}
        {/* Not ready to sell: what is missing before the store can go live (the setup's own checklist), each a link to fix
            it on Delivery options. A store already live stays live (it is never taken offline for it): the same list
            then warns that customers can't complete an order, once Diwan's settings are in (a change there can cause it) */}
        {!tour && setupRead && sell.read && liveMissing(sell.missing, shipDefault).length > 0 && (!liveNow || sell.checked) && (
          <SellNeeds lang={lang} missing={liveMissing(sell.missing, shipDefault)} why={sell.why} title={liveNow ? sellWords[lang].liveNotReady : undefined} />
        )}
        {/* a live store that never chose how it delivers delivers with Dukkan Ship by default (pickup on or off): it says so
            and asks him to choose, instead of "customers can't complete an order" */}
        {!tour && setupRead && shipDefault && sell.checked && <ShipDefaultNote lang={lang} />}
        {/* Dukkan Ship no longer picks up from his saved city: he chooses another on Delivery options */}
        {!tour && setupRead && sell.checked && !shipServes(platform, shipCity) && (
          <p role="alert" className="rounded-xl bg-amber-500/15 px-4 py-2.5 text-sm font-medium text-amber-900">
            {content[lang].onboarding.shipping.cityGone.split("{city}")[0]}
            <bdi>{shipCity}</bdi>
            {content[lang].onboarding.shipping.cityGone.split("{city}")[1] ?? ""}{" "}
            <a href="/delivery" className="font-bold underline underline-offset-2">{lang === "ar" ? "خيارات التوصيل" : "Delivery options"}</a>
          </p>
        )}
        {/* not live yet, ready to sell with pickup only: delivery is not offered until he chooses how he delivers */}
        {!tour && setupRead && sell.ok && noShipping && !shipDefault && (
          <p role="status" className="rounded-xl bg-amber-500/15 px-4 py-2.5 text-sm font-medium text-amber-900">
            {lang === "ar" ? "لا يستطيع العملاء طلب التوصيل حتى تختار طريقة التوصيل." : "Customers can't order delivery until you choose how you deliver."}{" "}
            <a href="/delivery" className="font-bold underline underline-offset-2">{lang === "ar" ? "خيارات التوصيل" : "Delivery options"}</a>
          </p>
        )}

        {/* The mock-up's 12 columns: the summary at 8 with the latest orders under it, and one side column of 4 beside them
            with the last hour's visitors above the abandoned carts. grid-cols-1 on a phone: one column the screen's
            width (a grid's own column is as wide as its widest content by default, which made the page wider than the
            screen). */}
        <div className="grid grid-cols-1 items-start gap-[18px] lg:grid-cols-12">
          {/* Month summary: the chart across the card, the four figures in a row under it, the goal, then Reports */}
          <section className={`${card} ${rise} lg:col-span-8`} style={reveal(".08s")}>
            <div className={head}>
              <h2 className="text-base font-semibold">{h.summaryTitle.replace("{month}", monthYear)}</h2>
              <div className="flex items-center gap-2.5">
                <span className="text-xs text-muted">{h.monthNote}</span>
                {/* PARITY: the mock-up's refresh is a grey icon in a round outlined button (shared with Reports: reportBits
                    RefreshButton), restyled with the shared widgets */}
                <RefreshButton busy={!!busy.summary} onClick={() => refresh("summary")} label={r.refresh} title={refreshTitle("summary")} />
              </div>
            </div>

            <div ref={stackRef} className={`relative grid gap-[18px] transition-opacity duration-300 ${busy.summary ? "opacity-40" : ""}`}>
              {numbersFailed && (
                <div role="alert" className="rounded-xl bg-rose-500/10 px-4 py-3 text-sm">
                  <p className="text-rose-600">{w.loadFailed}</p>
                  <button type="button" onClick={() => refresh("summary")} disabled={!!busy.summary} className="mt-2 rounded-lg border border-fg/15 bg-card px-3 py-1.5 text-xs font-semibold transition hover:bg-soft disabled:opacity-60">{w.retry}</button>
                </div>
              )}
              {/* Chart: each day of the month (Daily) or each month of the year (Monthly), today's bar in orange. Pointed at
                  or focused, a bar shows its day, its net sales and its orders above it. */}
              {numbersLoading ? (
                <Skeleton className="h-[118px] w-full" />
              ) : (
                <div key={`${mode}-${replay}`} className="dh-bars" role="group" aria-label={h.chartLabel} onMouseLeave={() => setTip(null)}>
                  {sales.map((v, i) => (
                    <button
                      key={i}
                      type="button"
                      onMouseEnter={(e) => showTip(i, e.currentTarget)}
                      onFocus={(e) => showTip(i, e.currentTarget)}
                      onBlur={() => setTip(null)}
                      aria-label={`${tipLabel(i)}: ${fmt(v)} ${cur}, ${orders[i] ?? 0} ${w.ordersWord}`}
                      className={`${i === current ? "hi" : ""} ${v ? "" : "zero"} ${tip?.i === i ? "on" : ""}`}
                      style={{ height: `${v ? Math.max((v / peak) * 100, 6) : 4}%`, animationDelay: `${i * 0.025}s` }}
                    />
                  ))}
                </div>
              )}
              <div ref={tipRef} aria-hidden="true" className={`dh-tip ${tip ? "on" : ""}`} style={tip ? { left: tip.x, top: tip.y } : { left: 0, top: 0 }}>
                {tip && (
                  <>
                    <b>{tipLabel(tip.i)}</b>
                    <span>{h.netSales}: <b dir="ltr">{fmt(sales[tip.i] ?? 0)} {cur}</b></span>
                    <span>{h.totalOrders}: <b>{orders[tip.i] ?? 0}</b></span>
                  </>
                )}
              </div>

              {/* Totals: the month's four figures in one row, each with its two-tone icon and its change badge. As in the
                  mock-up, each takes the room its figure needs (spread across the row), so a long amount and its badge
                  stay on one line; two by two on a narrow screen. */}
              <div className="grid grid-cols-2 gap-3.5 border-t border-fg/10 pt-4 min-[900px]:flex min-[900px]:justify-between min-[900px]:gap-2.5" aria-busy={numbersLoading || undefined}>
                {([
                  /* a signed-in store: this month's visits (each day's added up); a store that is not signed in has no
                     public store to count, so it says so rather than show a 0 */
                  visitors.on && !sample
                    ? {
                        k: "visits",
                        title: h.visits,
                        value: realVisits?.month.visits ?? 0,
                        loading: !visitors.loaded,
                        failed: visitors.loaded && !realVisits,
                        /* his own visits are left out on purpose (server/storeVisits.ts): a 0 after he opened his store says why */
                        note: realVisits && realVisits.month.visits === 0 ? w.ownVisits : undefined,
                        d: change.visits,
                      }
                    : { k: "visits", title: h.visits, value: visits, text: sample ? undefined : w.notTracked, d: change.visits },
                  {
                    k: "sales",
                    title: h.netSales,
                    value: netSales,
                    money: true,
                    loading: numbersLoading,
                    failed: numbersFailed,
                    /* the same rule as Reports (storeNumbers.ts saleState): a sale is a delivered order; orders on their way
                       are shown apart, and card or CliQ test orders (nothing charged) are not counted */
                    note: thisMonth && (thisMonth.expected.orders || thisMonth.notCharged)
                      ? [
                          thisMonth.expected.orders ? w.expected.replace("{n}", String(thisMonth.expected.orders)).replace("{amount}", `${fmt(thisMonth.expected.sales)} ${cur}`) : "",
                          thisMonth.notCharged ? w.notCharged.replace("{n}", String(thisMonth.notCharged)) : "",
                        ].filter(Boolean).join("\n")
                      : undefined,
                    d: change.sales,
                  },
                  { k: "orders", title: h.orders, value: orderTotal, loading: numbersLoading, failed: numbersFailed, note: testOrders ? w.testOrders.replace("{n}", String(testOrders)) : undefined, d: change.orders },
                  { k: "avg", title: h.avgOrder, value: average, money: true, loading: numbersLoading, failed: numbersFailed, d: change.avg },
                ] as { k: keyof typeof KPI_ICONS; title: string; value: number; money?: boolean; text?: string; loading?: boolean; failed?: boolean; note?: string; d: number | null }[]).map((m) => (
                  <div key={m.k} className="flex min-w-0 items-center gap-2">
                    <span className="grid h-7 w-7 shrink-0 place-items-center">
                      <svg aria-hidden="true" viewBox="0 0 24 24" className="dh-ic block h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">{KPI_ICONS[m.k]}</svg>
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs text-muted">{m.title}</p>
                      {m.loading ? (
                        <Skeleton className="mt-1 h-7 w-24" />
                      ) : m.failed ? (
                        /* not a 0: the number is not known */
                        <p className="dk-kpi text-[22px] text-muted">—</p>
                      ) : m.text ? (
                        <p className="mt-1 text-sm font-semibold text-muted">{m.text}</p>
                      ) : (
                        <div className="flex items-center gap-1.5 whitespace-nowrap">
                          {m.money && lang === "ar" && <small className="text-xs font-medium text-muted">{cur}</small>}
                          <b dir="ltr" className="dk-kpi text-[22px] tabular-nums">
                            <AnimatedNumber value={m.value} decimals={m.money ? moneyDecimals(m.value, MERCHANT_MONEY) : 0} />
                          </b>
                          {m.money && lang === "en" && <small className="text-xs font-medium text-muted">{cur}</small>}
                          {options.changeBadges && <ChangeBadge d={m.d} up={h.up} down={h.down} />}
                        </div>
                      )}
                      {!m.loading && !m.failed && m.note && <p dir="auto" className="mt-0.5 max-w-[11rem] whitespace-pre-line text-[11px] text-muted">{m.note}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Monthly goal: the bar (espresso brown, or his own colour), the month's sales against it and the percent */}
            <div className="mt-4 border-t border-fg/10 pt-4">
              {goal > 0 && !goalOpen ? (
                <div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2.5">
                    <h2 className="text-sm font-bold">{h.goalLabel}</h2>
                    <span dir="ltr" className="text-xs text-muted"><span ref={grow.num}>{fmt(0)}</span> / {fmt(goal)} {cur}</span>
                  </div>
                  <div className="dh-meter mt-2.5" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(goalProgress)} aria-label={h.goalLabel}>
                    <span ref={grow.bar} style={{ width: 0, ...(barColor ? { background: barColor } : {}) }} />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-muted">
                    <span ref={grow.pct}>0%</span>
                    <button type="button" onClick={openGoal} className="text-[12.5px] font-semibold text-brand-deep hover:underline hover:underline-offset-[3px]">{h.goalChange}</button>
                  </div>
                </div>
              ) : goalOpen ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveGoal();
                  }}
                  /* Escape gives up a change (the saved goal stays) */
                  onKeyDown={(e) => {
                    if (e.key === "Escape" && goal > 0) {
                      e.stopPropagation();
                      closeGoal();
                    }
                  }}
                >
                  <label className="mb-2.5 block text-sm font-bold" htmlFor="goal">{h.goalLabel}</label>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative min-w-0 flex-[1_1_140px]" dir="ltr">
                      <input id="goal" autoFocus value={goalText} onChange={(e) => setGoalText(typedMoney(e.target.value))} inputMode="decimal" autoComplete="off" placeholder={cur} className="h-10 w-full rounded-xl border border-fg/15 bg-card pe-11 ps-3.5 text-sm outline-none focus:border-primary focus:ring-[3px] focus:ring-primary/20" />
                      <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted">{cur}</span>
                    </div>
                    {/* the bar's colour: a hex code (Diwan can switch this off: home_options.goalColor) */}
                    {options.goalColor && (
                      <div className="my-0.5 grid basis-full gap-1.5">
                        <label htmlFor="goal-color" className="text-[12.5px] font-semibold">{h.goalColor}</label>
                        <div className="dh-gcin relative max-w-[220px]" dir="ltr">
                          <i aria-hidden className="absolute left-2.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 rounded-md border border-fg/15" style={{ background: colorText && !colorBad ? goalHexNorm(colorText) : colorText ? "transparent" : "linear-gradient(90deg, #1b120c, #5c3f2c)" }} />
                          <span aria-hidden className="absolute left-[34px] top-1/2 -translate-y-1/2 text-[13px] font-semibold text-muted">#</span>
                          <input
                            id="goal-color"
                            value={colorText}
                            onChange={(e) => setColorText(e.target.value.replace(/[^0-9a-f#]/gi, "").replace(/(?!^)#/g, "").replace(/^#/, ""))}
                            maxLength={7}
                            autoComplete="off"
                            spellCheck={false}
                            placeholder="34251A"
                            aria-invalid={colorBad || undefined}
                            aria-describedby="goal-color-hint"
                            className="h-10 w-full rounded-xl border border-fg/15 bg-card pe-3 ps-[54px] text-sm outline-none focus:border-primary focus:ring-[3px] focus:ring-primary/20"
                          />
                        </div>
                        <small id="goal-color-hint" role={colorBad ? "alert" : undefined} className={`text-[11.5px] ${colorBad ? "text-rose-700" : "text-muted"}`}>{colorBad ? h.goalColorBad : h.goalColorHint}</small>
                      </div>
                    )}
                    <StatefulButton type="submit" state={goalSaving.state} disabled={!(goalTyped > 0) || colorBad} className="dh-ink rounded-full px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45">{h.goalSave}</StatefulButton>
                    {/* changing a saved goal can be given up: the old one stays */}
                    {goal > 0 && (
                      <button type="button" onClick={closeGoal} className="rounded-full border border-fg/15 bg-card px-3 py-1.5 text-xs font-semibold transition hover:bg-soft">
                        {w.cancel}
                      </button>
                    )}
                  </div>
                </form>
              ) : (
                <div>
                  <div className="flex items-start gap-3">
                    <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="dh-ic shrink-0">
                      <path className="tn" stroke="none" d="M4 4L19.6664 9.5285C20.1112 9.6855 20.1112 10.3145 19.6664 10.4715L4 16Z" />
                      <path d="M4 2L4 22M4 4L19.6664 9.5285C20.1112 9.6855 20.1112 10.3145 19.6664 10.4715L4 16" />
                    </svg>
                    <div>
                      <p className="text-sm font-bold">{h.goalTitle}</p>
                      <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{h.goalHint}</p>
                    </div>
                  </div>
                  <button type="button" onClick={openGoal} className="mt-3 rounded-full border border-brand/55 px-3 py-1.5 text-xs font-semibold text-brand-deep transition hover:border-brand hover:bg-brand hover:text-white">{h.goalBtn}</button>
                </div>
              )}
            </div>

            <div className="mt-3.5">
              <a href="/reports" className="dh-link">{h.viewReports}<span aria-hidden className="dh-arw">→</span></a>
            </div>
          </section>

          {/* the side column: the last hour's visitors above the abandoned carts, each at its own height */}
          <div className="grid min-w-0 content-start gap-[18px] lg:col-span-4 lg:row-span-2">
            <section className={`${card} ${rise} flex flex-col`} style={reveal(".12s")}>
              <div className="flex items-center justify-between gap-2.5">
                <p className="text-xs text-muted">{h.lastHourTitle}</p>
                {(sample || visitors.on) && <RefreshButton busy={!!busy.hour} onClick={() => refresh("hour")} label={r.refresh} title={refreshTitle("hour")} />}
              </div>
              <div className={`flex flex-1 flex-col transition-opacity duration-300 ${busy.hour ? "opacity-40" : ""}`}>
                {sample || (visitors.on && realVisits && !(realVisits.days30.views === 0 && realVisits.lastHour.views === 0)) ? (
                  (() => {
                    /* the tour's made-up hour, or a signed-in store's, in steps of 5 minutes: the newest five minutes in full
                       orange, a number over each bar (cut short to fit: its full number is its title) */
                    const steps = sample ? lastHour : (realVisits?.minutes ?? Array.from({ length: 12 }, () => 0));
                    const top = Math.max(...steps, 1);
                    const count = sample ? lastHourSum : (realVisits?.lastHour.visitors ?? 0);
                    const vv = sample ? { visits: Math.round(lastHourSum * 1.32), views: Math.round(lastHourSum * 3.5) } : { visits: realVisits?.lastHour.visits ?? 0, views: realVisits?.lastHour.views ?? 0 };
                    return (
                      <>
                        <b className="dk-kpi dk-kpi-lg mt-0.5 block text-[30px] leading-[1.1]"><AnimatedNumber value={count} /></b>
                        <p dir="auto" className="mt-0.5 text-xs text-muted">
                          {w.visitsViews.replace("{visits}", vv.visits.toLocaleString("en-US")).replace("{views}", vv.views.toLocaleString("en-US"))}
                        </p>
                        <div key={`hour-${seed}-${updated.hour ?? ""}`} className="dh-hour mt-3" role="img" aria-label={h.lastHourTitle}>
                          {steps.map((v, i) => (
                            <span key={i} title={v.toLocaleString("en-US")}>
                              <em>{short(v)}</em>
                              <i style={{ height: `${Math.max((v / top) * 78, 6)}%`, animationDelay: `${i * 0.03}s` }} />
                            </span>
                          ))}
                        </div>
                        <div dir="ltr" className="mt-1.5 flex justify-between text-[11px] text-muted">
                          <span>{w.minsAgo}</span>
                          <span>{w.now}</span>
                        </div>
                      </>
                    );
                  })()
                ) : visitors.on ? (
                  visitors.loaded && realVisits ? (
                    <EmptyState title={w.noVisitors} hint={`${w.shareHint} ${w.ownVisits}.`} />
                  ) : visitors.loaded ? (
                    <div role="alert" className="flex flex-1 flex-col items-center justify-center gap-3 py-8 text-center">
                      <p className="max-w-[16rem] text-sm text-rose-600">{w.visitsFailed}</p>
                      <button type="button" onClick={() => refresh("hour")} disabled={!!busy.hour} className="rounded-lg border border-fg/15 px-3 py-1.5 text-xs font-semibold transition hover:bg-soft disabled:opacity-60">{w.retry}</button>
                    </div>
                  ) : (
                    <div aria-busy="true" className="flex flex-1 flex-col">
                      <Skeleton className="mt-1 h-8 w-14" />
                      <Skeleton className="mt-2 h-3 w-40" />
                      <Skeleton className="mt-3 h-[74px] w-full" />
                    </div>
                  )
                ) : (
                  <NotTracked title={w.notTracked} note={w.visitsNote.replace("{brand}", brandName(lang))} />
                )}
              </div>
            </section>

            {/* Abandoned carts: the carts he can still remind (no order ended them yet) and what is waiting in them */}
            <section className={`min-w-0 rounded-[18px] bg-soft p-5 ${rise} flex flex-col`} style={reveal(".2s")}>
              <div className={head}>
                <h2 className="text-base font-semibold">{h.cartsTitle}</h2>
                {(sample || carts.on) && <RefreshButton busy={!!busy.carts} onClick={() => refresh("carts")} label={r.refresh} title={refreshTitle("carts")} />}
              </div>
              {/* the carts customers leave are kept only for a signed-in store (server/storeCarts.ts): its open carts this
                  month and what is left in them; a store kept only in this browser has none */}
              {!sample && !carts.on ? (
                <NotTracked title={w.notTracked} note={w.cartsNote.replace("{brand}", brandName(lang))} />
              ) : !sample && carts.failed && !carts.sums ? (
                <div role="alert" className="flex flex-1 flex-col items-center justify-center gap-3 py-8 text-center">
                  <p className="max-w-[16rem] text-sm text-rose-600">{w.cartsFailed}</p>
                  <button type="button" onClick={() => refresh("carts")} disabled={!!busy.carts} className="rounded-lg border border-fg/15 bg-card px-3 py-1.5 text-xs font-semibold transition hover:bg-soft disabled:opacity-60">{w.retry}</button>
                </div>
              ) : !sample && !carts.sums ? (
                <div aria-busy="true" className="flex flex-col">
                  <Skeleton className="h-10 w-14" />
                  <Skeleton className="mt-2 h-4 w-48" />
                  <Skeleton className="mt-4 h-9 w-full" />
                  <Skeleton className="mt-3 h-10 w-32 !rounded-full" />
                </div>
              ) : (
                <div className={`transition-opacity duration-300 ${busy.carts ? "opacity-40" : ""}`}>
                  <b className="dk-kpi dk-kpi-lg block text-[34px] leading-tight text-brand"><AnimatedNumber value={sample ? abandoned : (carts.sums?.open ?? 0)} /></b>
                  <p className="mb-2.5 mt-0.5 text-muted">{h.cartsToday}</p>
                  <div className="mb-3.5 flex items-baseline justify-between gap-2 border-t border-fg/10 py-2.5">
                    <span className="text-[13px] text-muted">{h.cartsWaiting}</span>
                    <b dir="ltr" className="tabular-nums">{fmt(sample ? waiting : (carts.sums?.openValue ?? 0))} {cur}</b>
                  </div>
                  {/* PARITY: the shared espresso ink button once merged (dashHome.css .dh-ink until then) */}
                  <a href="/marketing/abandoned-carts" className="dh-ink inline-flex items-center rounded-full px-4 py-[9px] text-[13px] font-semibold transition hover:-translate-y-px">{h.cartsRemind}</a>
                </div>
              )}
            </section>
          </div>

          {/* Latest orders: the newest five, each opening on the Orders page */}
          <section className={`${card} ${rise} flex flex-col lg:col-span-8`} style={reveal(".16s")}>
            <div className={head}>
              <h2 className="text-base font-semibold">{h.latestTitle}</h2>
              <div className="flex items-center gap-2.5">
                <a href="/orders" className="dh-link">{h.allOrders}<span aria-hidden className="dh-arw">→</span></a>
                <RefreshButton busy={!!busy.orders} onClick={() => refresh("orders")} label={r.refresh} title={refreshTitle("orders")} />
              </div>
            </div>
            <div className={`flex flex-1 flex-col transition-opacity duration-300 ${busy.orders ? "opacity-40" : ""}`}>
              {numbersLoading ? (
                <div aria-busy="true" className="space-y-2">
                  {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-11 w-full" />)}
                </div>
              ) : numbersFailed && !latest.length ? (
                <div role="alert" className="flex flex-1 flex-col items-center justify-center gap-3 py-8 text-center">
                  <p className="max-w-[16rem] text-sm text-rose-600">{w.loadFailed}</p>
                  <button type="button" onClick={() => refresh("orders")} disabled={!!busy.orders} className="rounded-lg border border-fg/15 px-3 py-1.5 text-xs font-semibold transition hover:bg-soft disabled:opacity-60">{w.retry}</button>
                </div>
              ) : latest.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-[13px]">
                    <thead>
                      <tr>
                        {h.cols.map((c, i) => (
                          <th key={c} scope="col" className={`border-b border-fg/10 px-1.5 py-2 text-xs font-medium text-muted ${i === 4 ? "text-end" : "text-start"}`}>{c}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {latest.map((o) => {
                        /* a real order opens on the Orders page (?open= is what the search uses too); the row is a link to it */
                        const href = o.id ? `/orders?open=${o.id}` : undefined;
                        const city = o.city ? inLang(o.city, KNOWN_CITIES, lang) : "";
                        return (
                          <tr key={o.n} onClick={href ? () => router.push(href) : undefined} className={href ? "cursor-pointer transition hover:bg-soft/60" : ""}>
                            <td className="border-b border-fg/10 px-1.5 py-[11px] text-muted">
                              {href ? <a href={href} aria-label={`${w.open.replace("{id}", String(o.n))}: ${o.name}`} onClick={(e) => e.stopPropagation()} className="hover:underline">#{o.n}</a> : `#${o.n}`}
                            </td>
                            <td className="max-w-[14rem] border-b border-fg/10 px-1.5 py-[11px]">
                              {/* the name keeps its own direction, so an Arabic name in English (and the other way) is cut at its end */}
                              <bdi dir="auto" title={o.name} className="block truncate">{o.name}</bdi>
                              {city && <div className="truncate text-[11.5px] text-muted">{city}</div>}
                            </td>
                            <td className="border-b border-fg/10 px-1.5 py-[11px]">
                              <PayMark pay={o.pay} label={o.pay ? pay[o.pay] : w.noPay} />
                            </td>
                            <td className="border-b border-fg/10 px-1.5 py-[11px]">
                              <span className={`dh-st dh-st-${o.status}`}>{ordersCopy[lang].statuses[o.status]}</span>
                            </td>
                            <td dir="ltr" className="whitespace-nowrap border-b border-fg/10 px-1.5 py-[11px] text-end rtl:text-start">{o.total} {cur}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState title={h.empty} hint={h.emptyOrders} />
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

const fmt = merchantMoney;
/* a sample order's total (written as a plain number in content.ts) as the real ones are shown */
const sampleMoney = (t: string) => (/^\d+(\.\d+)?$/.test(t) ? fmt(Number(t)) : t);
