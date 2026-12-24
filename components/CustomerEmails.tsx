"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { arCount, countNum, lettersText } from "./arCount";
import { brandName, type Lang } from "./content";
import { DashboardBar } from "./DashboardBar";
import { DashModal } from "./DashModal";
import { demoActive, demoOff, demoOffText } from "./demoSandbox";
import { hereValue } from "./pageStorage";
import { TOUR_SIGNUPS_KEY } from "./demoData";
import { askPlanHref } from "./plans";
import { usePlan } from "./planClient";
import { LockIcon, planLockWords } from "./PlanLock";
import { LengthCounter } from "./LengthCounter";
import { merchantCall, onServer } from "./merchantApi";
import {
  cleanNoticeText, NOTICE_DEFAULTS, NOTICE_MAX, NOTICE_ON_DEFAULT, NOTICE_STEPS, NOTICE_TOKENS, NOTICE_WAY_DEFAULTS, noticeStep, noticeTooLong, noticeWordsFor,
  type NoticeLong, type NoticeStep, type NoticeText, type NoticeToken,
} from "./orderNoticeRules";
import { usePageTitle } from "./pageTitle";
import { colourName } from "./safeOrder";
import { usePrefs } from "./Prefs";
import { useLeaveGuard } from "./leaveGuard";
import { StatefulButton } from "./StatefulButton";
import { useSaid, useSending } from "./useSending";
import { whyRefused } from "./whyRefused";
import { EmptyState } from "./dash/EmptyState";
import { useStoreLanguage } from "./storefront/storeLanguageNow";
import { InfoNote, marketingNotes } from "./dash/InfoNote";
import { dateText } from "./jordanTime";

/* Marketing > Customer notifications (the mock-up's «إشعارات العملاء»). On top, the emails each customer gets after each
   step of his order (components/orderNoticeRules.ts, server/orderNotices.ts, GET/PUT /api/order-notices): one card per
   step Bastah's team has on in Diwan, with its switch (flipped and saved at once) and «تعديل» / "Edit", which opens his
   own subject and message in Arabic and English.

   Under them, what visitors left on the merchant's live store (server/storeSignups.ts, GET /api/store-signups), in two
   tabs, as numbers only: never an address (owner decisions 2026-11-24: the shoppers' privacy). The mock-up has no such
   tabs; they stay here until the owner decides where they go:
   - the newsletter block: how many, how many are new, by language and by where they signed up. He writes to them with a
     campaign (Marketing > Campaigns, components/Campaigns.tsx), which reaches them without showing him who they are;
   - "Remind me when it's back" on sold-out products: how many wait, per product and size, and how many were told so
     far. Once a product is back in stock he presses "Tell them it's back" and Bastah emails them (POST
     /api/store-signups/back-in-stock); he may also clear a product's waiting list. Neither shows him who they are.
   Signed out or in the tour there is nothing to read (nothing is saved there): the tour shows the same page, with the
   steps' starting choices and words, and nothing can be switched or saved. */

type Kind = "newsletter" | "back_in_stock";
type Stats = { total: number; thisMonth: number; lastWeek: number; byLang: { ar: number; en: number }; bySource: { home: number; page: number; product: number } };
/* waiting: for a press; sending: in a batch handed to the email service whose answer isn't settled yet (finished on the
   server in a few minutes, never by another press) */
type Group = { productId: number; product: string; size: string; /* a colour asked for (server/storeSignups.ts): its names and swatch, and the size without it */ colour?: { ar: string; en: string; hex: string }; sizeShown?: string; waiting: number; sending: number; notified: number; lastAt: string | null; notifiedAt: string | null; gone: boolean; ready: boolean };
type BackStats = { waiting: number; sending: number; notified: number; products: number; groups: Group[] };
/* what the last press on one row said */
/* plan: what stopped it is his plan, so a link to it follows the words */
type Said = { tone: "ok" | "bad"; text: string; plan?: boolean };

const copy = {
  en: {
    title: "Customer notifications",
    head: { title: "Notifications ", accent: "from your store", sub: "What your customers get after each step." },
    visitors: "What visitors left on your store",
    tabs: { newsletter: "Newsletter", back_in_stock: "Back-in-stock requests" } as Record<Kind, string>,
    tabHint: {
      newsletter: "People who signed up in the newsletter block of your store.",
      back_in_stock: "Customers who asked to be told when a sold-out product (or size) is back.",
    } as Record<Kind, string>,
    privacy: "To protect your subscribers' privacy, their email addresses aren't shown. You see how many they are, and you reach them with a campaign.",
    backPrivacy: "To protect your customers' privacy, their email addresses aren't shown. When a product is back in stock, press “Tell them it's back” and Bastah emails each of them once for you, in the language they used.",
    stats: { total: "Subscribers", month: "New this month", week: "New in the last 7 days" },
    backStats: { waiting: "Waiting now", products: "Products waited for", notified: "Told so far" },
    byLang: "By language",
    bySource: "Where they signed up",
    campaign: "Send them a campaign",
    cols: { product: "Product", size: "Size", waiting: "Waiting", sending: "Being sent", notified: "Told so far", last: "Latest request", status: "Now", actions: "Actions" },
    where: { home: "Home page", page: "Info pages", product: "Product pages" },
    langs: { ar: "Arabic", en: "English" },
    allSizes: "Whole product",
    state: { ready: "In stock", sold: "Sold out", gone: "Deleted" },
    notify: "Tell them it's back",
    notifying: "Sending…",
    notifyHint: "Available once the product (or size) is in stock and shown on your store.",
    sendingNow: "We're sending these emails now. It can take a few minutes.",
    sendingAll: (n: number) => `${n === 1 ? "1 email is" : `${countNum(n)} emails are`} being sent now. It can take a few minutes, and this page updates by itself.`,
    clear: "Clear list",
    clearAsk: (n: number) => `Remove ${n === 1 ? "this 1 request" : `these ${countNum(n)} requests`}? Nobody is emailed.`,
    keep: "Keep",
    sent: (n: number, left: number) => `Sent to ${n === 1 ? "1 customer" : `${countNum(n)} customers`}.${left ? ` ${countNum(left)} still waiting: press again to send to the next ones.` : ""}`,
    stub: "Email isn't set up on this server, so nothing was sent.",
    cleared: "The waiting list was cleared.",
    fail: {
      plan: "Back-in-stock emails aren't in your plan. The waiting list stays.",
      "orders-paused": "New orders in your store are paused, so customers couldn't buy it now. Nobody was emailed and the waiting list stays. Choose or renew your plan, then tell them.",
      "sold-out": "It's still sold out (or hidden). Add stock on Products first.",
      closed: "Your store isn't open (not published or paused), so nothing was sent.",
      none: "Nobody is waiting for this any more.",
      "slow-down": "Too many emails for now. Try again later.",
      failed: "The email service didn't take these emails, so nothing was sent. Try again in a few minutes.",
      "no-sender": "Email isn't set up yet, so nothing was sent.",
      suspended: "Your store is suspended, so nothing can be sent.",
      other: "That didn't work. Check your connection and try again.",
    } as Record<string, string>,
    loading: "Loading…",
    seePlan: "See your plan",
    loadFail: "This couldn't load. Check your connection and try again.",
    retry: "Try again",
    empty: { newsletter: "No newsletter subscribers yet. They're counted here when visitors sign up on your store.", back_in_stock: "No back-in-stock requests yet. When a product or size is sold out, visitors can leave their email on its page." } as Record<Kind, string>,
    tour: "Nothing is saved in the tour. On your own store, what visitors leave is counted here.",
  },
  ar: {
    title: "إشعارات العملاء",
    head: { title: "إشعارات ", accent: "باسم متجرك", sub: "ما يصل لعملائك بعد كل خطوة." },
    visitors: "ما تركه الزوّار في متجرك",
    tabs: { newsletter: "النشرة البريدية", back_in_stock: "طلبات التذكير عند التوفّر" } as Record<Kind, string>,
    tabHint: {
      newsletter: "من اشتركوا من قسم النشرة البريدية في متجرك.",
      back_in_stock: "عملاء طلبوا أن يُخبَروا عند توفّر منتج (أو مقاس) نفدت كميته.",
    } as Record<Kind, string>,
    privacy: "حفاظًا على خصوصية المشتركين، لا تظهر عناوين بريدهم. ترى عددهم، وتصل إليهم بحملة تسويقية.",
    backPrivacy: "حفاظًا على خصوصية عملائك، لا تظهر عناوين بريدهم. عندما يتوفّر المنتج من جديد، اضغط «أخبرهم بتوفّره» وترسل بسطة لكل واحد منهم رسالة واحدة نيابةً عنك، باللغة التي استخدمها.",
    stats: { total: "المشتركون", month: "جدد هذا الشهر", week: "جدد في آخر 7 أيام" },
    backStats: { waiting: "بانتظار التوفّر الآن", products: "منتجات ينتظرونها", notified: "أُخبروا حتى الآن" },
    byLang: "حسب اللغة",
    bySource: "مكان الاشتراك",
    campaign: "أرسل لهم حملة",
    cols: { product: "المنتج", size: "المقاس", waiting: "بالانتظار", sending: "قيد الإرسال", notified: "أُخبروا", last: "آخر طلب", status: "الآن", actions: "الإجراءات" },
    where: { home: "الصفحة الرئيسية", page: "الصفحات التعريفية", product: "صفحات المنتجات" },
    langs: { ar: "العربية", en: "الإنجليزية" },
    allSizes: "المنتج كله",
    state: { ready: "متوفّر", sold: "نفدت الكمية", gone: "محذوف" },
    notify: "أخبرهم بتوفّره",
    notifying: "جارٍ الإرسال…",
    notifyHint: "يتاح عندما يتوفّر المنتج (أو المقاس) ويكون ظاهرًا في متجرك.",
    sendingNow: "نرسل هذه الإيميلات الآن. قد يستغرق ذلك بضع دقائق.",
    sendingAll: (n: number) => `${arCount(n, { one: "إيميل واحد", two: "إيميلان", few: "إيميلات", many: "إيميلًا" })} قيد الإرسال الآن. قد يستغرق ذلك بضع دقائق، وتتحدّث هذه الصفحة وحدها.`,
    clear: "مسح القائمة",
    clearAsk: (n: number) => `حذف ${n === 1 ? "هذا الطلب" : n === 2 ? "هذين الطلبين" : `هذه الطلبات (${countNum(n)})`}؟ لن يُرسل أي إيميل.`,
    keep: "إبقاء",
    sent: (n: number, left: number) => `أُرسل إلى ${arCount(n, { one: "عميل واحد", two: "عميلين", few: "عملاء", many: "عميلًا" })}.${left ? ` ما زال ${countNum(left)} بالانتظار: اضغط مرة أخرى للإرسال إلى التالين.` : ""}`,
    stub: "البريد غير مُعدّ على هذا الخادم، لذلك لم يُرسل شيء.",
    cleared: "مُسحت قائمة الانتظار.",
    fail: {
      plan: "رسائل توفّر المنتج ليست ضمن باقتك. قائمة الانتظار تبقى.",
      "orders-paused": "الطلبات الجديدة في متجرك متوقفة مؤقتًا، فلن يستطيع عملاؤك الشراء الآن. لم يُرسل شيء وقائمة الانتظار تبقى. اختر باقة أو جدّد باقتك، ثم أخبرهم.",
      "sold-out": "ما زالت كميته نافدة (أو هو مخفي). أضف كمية من صفحة المنتجات أولًا.",
      closed: "متجرك غير مفتوح (غير منشور أو متوقف مؤقتًا)، لذلك لم يُرسل شيء.",
      none: "لم يعد أحد بانتظار هذا المنتج.",
      "slow-down": "إيميلات كثيرة الآن. حاول لاحقًا.",
      failed: "لم تقبل خدمة البريد هذه الإيميلات، لذلك لم يُرسل شيء. حاول مرة أخرى بعد بضع دقائق.",
      "no-sender": "البريد غير مُعدّ بعد، لذلك لم يُرسل شيء.",
      suspended: "متجرك موقوف، لذلك لا يمكن إرسال شيء.",
      other: "لم ينجح ذلك. تأكّد من اتصالك وحاول مرة أخرى.",
    } as Record<string, string>,
    loading: "جارٍ التحميل…",
    seePlan: "شاهد باقتك",
    loadFail: "تعذّر التحميل. تأكّد من اتصالك وحاول مرة أخرى.",
    retry: "حاول مرة أخرى",
    empty: { newsletter: "لا يوجد مشتركون في النشرة البريدية بعد. يُحسبون هنا عندما يشترك الزوّار من متجرك.", back_in_stock: "لا توجد طلبات تذكير بعد. عندما تنفد كمية منتج أو مقاس، يستطيع الزوّار ترك إيميلهم في صفحته." } as Record<Kind, string>,
    tour: "لا يُحفظ شيء في الجولة. في متجرك، يُحسب هنا ما يتركه الزوّار.",
  },
};

const card = "rounded-2xl bg-card p-5 shadow-sm ring-1 ring-fg/10";
const KINDS: Kind[] = ["newsletter", "back_in_stock"];
/* the tour, and a store with no subscribers: the same page with zeros */
const NO_STATS: Stats = { total: 0, thisMonth: 0, lastWeek: 0, byLang: { ar: 0, en: 0 }, bySource: { home: 0, page: 0, product: 0 } };
const NO_BACK: BackStats = { waiting: 0, sending: 0, notified: 0, products: 0, groups: [] };

const dateOf = (iso: string, lang: Lang) =>
  dateText(iso, lang, "dayShort");

/* one row of the back-in-stock list: a product and the size asked for */
const keyOf = (g: Pick<Group, "productId" | "size">) => `${g.productId}|${g.size}`;

export function CustomerEmails() {
  const { lang } = usePrefs();
  const c = copy[lang];
  usePageTitle(`${brandName(lang)} | ${c.title}`);
  const [kind, setKind] = useState<Kind>("newsletter");
  /* null until known: signed in and not in the tour */
  const [live, setLive] = useState<boolean | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [back, setBack] = useState<BackStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  /* the row asked about before clearing, the row being sent or cleared, and what each row's last press said */
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<Record<string, Said>>({});
  /* the answer of an older read (another tab chosen meanwhile) is dropped */
  const reading = useRef(0);

  /* the platform tour's made-up sign-ups (demoData.ts: numbers only), shown without the row actions */
  const [tourData, setTourData] = useState<{ newsletter: Stats; back: BackStats } | null>(null);
  useEffect(() => {
    setLive(onServer());
    if (!demoActive()) return;
    try {
      const v = JSON.parse(hereValue(TOUR_SIGNUPS_KEY) ?? "null") as { newsletter?: Stats; back?: BackStats } | null;
      if (v?.newsletter && v.back && Array.isArray(v.back.groups)) setTourData({ newsletter: v.newsletter, back: v.back });
    } catch {
      /* the zeros stay */
    }
  }, []);

  /* gives the back-in-stock numbers it read (null: none, or an older read) */
  const read = useCallback(async (k: Kind, quiet = false): Promise<BackStats | null> => {
    const n = ++reading.current;
    if (!quiet) {
      setLoading(true);
      setFailed(false);
      setAsking(null);
    }
    const r = await merchantCall(`/api/store-signups?kind=${k}`, "GET");
    if (n !== reading.current) return null;
    setLoading(false);
    const ok = r?.status === 200 && r.data.result === "ok" && r.data.stats;
    if (k === "newsletter") {
      if (ok) setStats(r.data.stats as Stats);
      else if (!quiet) {
        setStats(null);
        setFailed(true);
      }
      return null;
    }
    if (ok && Array.isArray(r.data.stats.groups)) {
      setBack(r.data.stats as BackStats);
      return r.data.stats as BackStats;
    }
    if (!quiet) {
      setBack(null);
      setFailed(true);
    }
    return null;
  }, []);

  useEffect(() => {
    if (live) {
      setSaid({});
      void read(kind);
    }
  }, [live, kind, read]);

  const failText = (r: { status: number; data: Record<string, any> } | null) => c.fail[String(r?.data?.result ?? "")] ?? (whyRefused(lang, r) || c.fail.other);

  /* while some emails are being sent, the numbers are read again now and then: the server finishes them by itself */
  const sendingNow = kind === "back_in_stock" && !!live && (back?.sending ?? 0) > 0;
  useEffect(() => {
    if (!sendingNow) return;
    const t = window.setInterval(() => void read("back_in_stock", true), 30_000);
    return () => window.clearInterval(t);
  }, [sendingNow, read]);

  /* "Tell them it's back": Bastah emails them; the page reads the numbers again after */
  const plan = usePlan();
  const notify = async (g: Group) => {
    const k = keyOf(g);
    if (busy) return;
    setBusy(k);
    setAsking(null);
    const r = await merchantCall(`/api/store-signups/back-in-stock`, "POST", { product: g.productId, size: g.size });
    setBusy(null);
    const ok = r?.status === 200 && r.data.result === "ok";
    /* "sending": the email service gave no clear answer (or nobody waits but some are being sent): the server finishes
       them in a few minutes, so it is no failure of his and pressing again changes nothing */
    const sending = r?.data?.result === "sending";
    const text = (s: Said) => setSaid((x) => ({ ...x, [k]: s }));
    text(ok ? { tone: "ok", text: r.data.stub ? c.stub : c.sent(Number(r.data.sent) || 0, Number(r.data.left) || 0) } : sending ? { tone: "ok", text: c.sendingNow } : { tone: "bad", text: failText(r), plan: r?.data?.result === "orders-paused" });
    const fresh = await read("back_in_stock", true);
    /* no answer in time (the press may still be going on the server): what the numbers say now, not "your connection" */
    if (!r && (fresh?.groups.find((x) => keyOf(x) === k)?.sending ?? 0) > 0) text({ tone: "ok", text: c.sendingNow });
  };

  const clear = async (g: Group) => {
    const k = keyOf(g);
    if (busy) return;
    setBusy(k);
    const r = await merchantCall(`/api/store-signups/back-in-stock`, "DELETE", { product: g.productId, size: g.size });
    setBusy(null);
    setAsking(null);
    const ok = r?.status === 200 && r.data.result === "ok";
    setSaid((x) => ({ ...x, [k]: ok ? { tone: "ok", text: c.cleared } : { tone: "bad", text: failText(r) } }));
    void read("back_in_stock", true);
  };

  const th = "px-4 py-3 text-start text-xs font-bold text-muted";
  const td = "px-4 py-3.5 text-sm align-middle";
  const num = (n: number) => countNum(n);

  const tiles = (list: [string, number][]) => (
    <dl className="grid gap-3 sm:grid-cols-3">
      {list.map(([k, v]) => (
        <div key={k} className="rounded-xl border border-fg/10 px-4 py-3">
          <dt className="text-xs font-semibold text-muted">{k}</dt>
          <dd className="mt-1 text-2xl font-extrabold tabular-nums">{num(v)}</dd>
        </div>
      ))}
    </dl>
  );

  /* the newsletter: its numbers, and the way to write to them */
  const newsletter = (s: Stats) => (
    <div className="mt-5 space-y-4">
      <p className="rounded-xl bg-soft/70 px-4 py-3 text-sm leading-relaxed">{c.privacy}</p>
      {s.total === 0 && live && <EmptyState compact icon="mail" hint={c.empty.newsletter} />}
      {tiles([
        [c.stats.total, s.total],
        [c.stats.month, s.thisMonth],
        [c.stats.week, s.lastWeek],
      ])}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-fg/10 px-4 py-3">
          <p className="text-xs font-semibold text-muted">{c.byLang}</p>
          <ul className="mt-2 space-y-1 text-sm">
            {(["ar", "en"] as const).map((l) => (
              <li key={l} className="flex justify-between gap-3"><span>{c.langs[l]}</span><span className="font-semibold tabular-nums">{num(s.byLang[l])}</span></li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-fg/10 px-4 py-3">
          <p className="text-xs font-semibold text-muted">{c.bySource}</p>
          <ul className="mt-2 space-y-1 text-sm">
            {(["home", "page", "product"] as const).map((w) => (
              <li key={w} className="flex justify-between gap-3"><span>{c.where[w]}</span><span className="font-semibold tabular-nums">{num(s.bySource[w])}</span></li>
            ))}
          </ul>
        </div>
      </div>
      <Link href="/marketing/campaigns" className="inline-flex h-11 items-center rounded-xl bg-ink px-5 text-sm font-semibold text-onink transition hover:bg-deep">
        {c.campaign}
      </Link>
    </div>
  );

  /* what a product (and size) is now, as the server read it */
  const stateOf = (g: Group) => (g.gone ? c.state.gone : g.ready ? c.state.ready : c.state.sold);

  /* back in stock: the numbers, and per product and size how many wait, with the two actions */
  const backInStock = (s: BackStats) => (
    <div className="mt-5 space-y-4">
      <p className="rounded-xl bg-soft/70 px-4 py-3 text-sm leading-relaxed">{c.backPrivacy}</p>
      {tiles([
        [c.backStats.waiting, s.waiting],
        [c.backStats.products, s.products],
        [c.backStats.notified, s.notified],
      ])}
      {s.sending > 0 && <p role="status" className="rounded-xl bg-primary/10 px-4 py-3 text-sm leading-relaxed text-primary">{c.sendingAll(s.sending)}</p>}
      {s.groups.length === 0 ? (
        live && <EmptyState compact icon="bellRing" hint={c.empty.back_in_stock} />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-fg/10">
          <table className="w-full min-w-[860px] border-collapse">
            <thead className="bg-soft/60">
              <tr>
                <th className={th}>{c.cols.product}</th>
                <th className={th}>{c.cols.size}</th>
                <th className={th}>{c.cols.waiting}</th>
                <th className={th}>{c.cols.sending}</th>
                <th className={th}>{c.cols.notified}</th>
                <th className={th}>{c.cols.last}</th>
                <th className={th}>{c.cols.status}</th>
                <th className={th}><span className="sr-only">{c.cols.actions}</span></th>
              </tr>
            </thead>
            <tbody>
              {s.groups.map((g) => {
                const k = keyOf(g);
                /* "being sent" is dropped once the server finished them (the numbers read again say so) */
                const note = said[k]?.text === c.sendingNow && g.sending === 0 ? undefined : said[k];
                return (
                  <tr key={k} className="border-t border-fg/10">
                    <td className={`${td} font-medium`}><bdi>{g.product || `#${g.productId}`}</bdi></td>
                    <td className={td}>
                      {(g.sizeShown ?? g.size) ? <bdi>{g.sizeShown ?? g.size}</bdi> : !g.colour && <span className="text-muted">{c.allSizes}</span>}
                      {/* a colour: its swatch (the merchant's own colour, so its hex) and its name */}
                      {g.colour && (
                        <span className="ms-1.5 inline-flex items-center gap-1 align-middle">
                          <span aria-hidden className="inline-block h-3 w-3 rounded-full border border-control" style={{ background: g.colour.hex }} />
                          <bdi>{colourName(g.colour, lang)}</bdi>
                        </span>
                      )}
                    </td>
                    <td className={`${td} font-semibold tabular-nums`}>{num(g.waiting)}</td>
                    <td className={`${td} tabular-nums ${g.sending ? "font-semibold text-primary" : "text-muted"}`}>{num(g.sending)}</td>
                    <td className={`${td} tabular-nums text-muted`}>{num(g.notified)}</td>
                    <td className={`${td} whitespace-nowrap text-muted`}>{g.lastAt ? dateOf(g.lastAt, lang) : "-"}</td>
                    <td className={td}>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${g.ready ? "bg-success-tint text-success" : "bg-fg/5 text-muted"}`}>{stateOf(g)}</span>
                    </td>
                    <td className={`${td} text-end`}>
                      {live && g.waiting > 0 &&
                        (asking === k ? (
                          <span className="inline-flex flex-wrap items-center justify-end gap-2">
                            <span className="text-xs font-semibold">{c.clearAsk(g.waiting)}</span>
                            <button type="button" disabled={busy === k} onClick={() => void clear(g)} className="h-9 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-60">{c.clear}</button>
                            <button type="button" disabled={busy === k} onClick={() => setAsking(null)} className="h-9 rounded-lg border border-fg/20 px-3 text-xs font-semibold transition hover:bg-soft">{c.keep}</button>
                          </span>
                        ) : (
                          <span className="inline-flex flex-wrap items-center justify-end gap-2">
                            {plan && !plan.features.backInStock ? (
                              <Link href={askPlanHref("backInStock", plan.from.backInStock)} title={planLockWords[lang].title("backInStock", plan.from.backInStock)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-dk-line px-3 text-xs font-semibold">
                                <LockIcon size={16} />
                                {planLockWords[lang].chip(plan.from.backInStock)}
                              </Link>
                            ) : (
                            <button
                              type="button"
                              disabled={!g.ready || !!busy}
                              title={g.ready ? undefined : c.notifyHint}
                              onClick={() => void notify(g)}
                              className="h-9 rounded-lg bg-ink px-3 text-xs font-semibold text-onink transition enabled:hover:bg-deep disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {busy === k ? c.notifying : c.notify}
                            </button>
                            )}
                            <button type="button" disabled={!!busy} onClick={() => setAsking(k)} className="h-9 rounded-lg px-3 text-xs font-semibold text-rose-600 transition hover:bg-rose-600/10 disabled:opacity-50">{c.clear}</button>
                          </span>
                        ))}
                      {/* all of this row's people are in a batch being sent: nothing for a press to do until it settles */}
                      {g.waiting === 0 && g.sending > 0 && (
                        <button type="button" disabled title={c.sendingNow} className="h-9 cursor-not-allowed rounded-lg bg-ink px-3 text-xs font-semibold text-onink opacity-50">
                          {c.notify}
                        </button>
                      )}
                      {!g.ready && g.waiting > 0 && !g.gone && <p className="mt-1 text-xs text-muted">{c.notifyHint}</p>}
                      {g.sending > 0 && note?.text !== c.sendingNow && <p className="mt-1 text-xs text-primary">{c.sendingNow}</p>}
                      {note && <p role={note.tone === "bad" ? "alert" : "status"} className={`mt-1 text-xs ${note.tone === "bad" ? "text-rose-600" : "text-success"}`}>{note.text}{note.plan && <> <Link href="/settings#plan" className="font-semibold text-primary hover:underline">{c.seePlan}</Link></>}</p>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );

  return (
    <div className="dash min-h-screen bg-page">
      <DashboardBar active="marketing" subtabs={[c.title]} activeSub={0} />
      <main data-lang-fade className="mx-auto max-w-[1720px] space-y-5 px-5 py-8 md:px-10">
        {/* PARITY: use PageHead (the shared page head being built on build-shared-2026-12-13); the head drawn here for now */}
        <header className="motion-safe:animate-[rise_.7s_cubic-bezier(.22,1,.36,1)_both]">
          <span className="inline-flex items-center gap-2 rounded-full bg-dk-tint px-3.5 py-[7px] text-[12.5px] font-semibold leading-none text-dk-brand-ink">
            {mailIcon}
            {c.title}
          </span>
          <h1 className="mt-2.5 text-[32px] font-bold leading-[1.2] tracking-[-0.01em] text-dk-ink">
            {c.head.title}
            <span className={accent(lang)}>{c.head.accent}</span>
            <InfoNote title={marketingNotes.emails.title[lang]} text={marketingNotes.emails[lang]} />
          </h1>
          <p className="mt-1.5 max-w-[620px] text-muted">{c.head.sub}</p>
        </header>

        <OrderNotices lang={lang} live={live} />

        <section className={card}>
          <h2 className="mb-3 text-base font-bold">{c.visitors}</h2>
          <div role="tablist" aria-label={c.visitors} className="flex flex-wrap gap-2">
            {KINDS.map((k) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={kind === k}
                onClick={() => setKind(k)}
                className={`h-10 rounded-xl px-4 text-sm font-semibold transition ${kind === k ? "bg-ink text-onink" : "border border-fg/15 hover:bg-soft"}`}
              >
                {c.tabs[k]}
              </button>
            ))}
          </div>

          <div role="tabpanel" aria-label={c.tabs[kind]} className="mt-4">
            <p className="text-sm text-muted">{c.tabHint[kind]}</p>

            {live === false && tourData ? (
              kind === "newsletter" ? newsletter(tourData.newsletter) : backInStock(tourData.back)
            ) : live === false ? (
              <>
                <p className="mt-5 rounded-xl border border-dashed border-fg/20 px-4 py-6 text-center text-sm text-muted">{c.tour}</p>
                {kind === "newsletter" ? newsletter(NO_STATS) : backInStock(NO_BACK)}
              </>
            ) : live === null || loading ? (
              <p className="mt-5 py-6 text-center text-sm text-muted" aria-live="polite">{c.loading}</p>
            ) : failed ? (
              <div className="mt-5 py-6 text-center">
                <p role="alert" className="text-sm text-rose-600">{c.loadFail}</p>
                <button type="button" onClick={() => void read(kind)} className="mt-3 h-10 rounded-xl border border-fg/20 px-4 text-sm font-semibold transition hover:bg-soft">{c.retry}</button>
              </div>
            ) : kind === "newsletter" ? (
              newsletter(stats ?? NO_STATS)
            ) : (
              backInStock(back ?? NO_BACK)
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

/* ---------------- the head's pieces ---------------- */

/* the purple script words at the end of a page title (the mock-up's .accent): Aref Ruqaa in Arabic, Amiri italic in English.
   PARITY: use PageHead, which carries this */
const accent = (lang: Lang) =>
  lang === "ar" ? "font-[family-name:var(--font-ruqaa)] text-[1.12em] font-bold text-primary" : "font-[family-name:var(--font-lp-calli)] font-bold italic text-primary";

/* two-tone icons (--icon-line, one --icon-tint shape, no tile): the page's envelope in its chip, a document on each card */
const mailIcon = (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="var(--icon-line)" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
    <path d="M5 4H19C20.6569 4 22 5.34315 22 7V17C22 18.6569 20.6569 20 19 20H5C3.34315 20 2 18.6569 2 17V7C2 5.34315 3.34315 4 5 4Z" fill="var(--icon-tint)" stroke="none" />
    <path d="M5 4H19C20.6569 4 22 5.34315 22 7V17C22 18.6569 20.6569 20 19 20H5C3.34315 20 2 18.6569 2 17V7C2 5.34315 3.34315 4 5 4ZM2 7L11.2929 11C11.7154 11.2817 12.2846 11.2817 12.7071 11L22 7" />
  </svg>
);
const docIcon = (
  <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="var(--icon-line)" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="block">
    <path d="M4 5C4 3.34315 5.34315 2 7 2H17C18.6569 2 20 3.34315 20 5V20L16 22L12 20L8 22L4 20V5Z" fill="var(--icon-tint)" stroke="none" />
    <path d="M8 9H12M8 13H16M4 5C4 3.34315 5.34315 2 7 2H17C18.6569 2 20 3.34315 20 5V20L16 22L12 20L8 22L4 20V5Z" />
  </svg>
);

/* ---------------- the order emails ---------------- */

type Notice = { step: NoticeStep; on: boolean; text: NoticeText };
const EMPTY_TEXT: NoticeText = { ar: { subject: "", body: "" }, en: { subject: "", body: "" } };

const noticeCopy = {
  en: {
    names: { received: "Order received", confirmed: "Order confirmed", shipping: "Out for delivery", delivered: "Delivered + review", refund: "Refund" } as Record<NoticeStep, string>,
    list: "Emails after each step of an order",
    edit: "Edit",
    on: (n: string) => `${n}: send this email`,
    loading: "Loading…",
    loadFail: "The notifications couldn't load. Check your connection and try again.",
    retry: "Try again",
    flipFail: (n: string) => `“${n}” couldn't be changed. Check your connection and try again.`,
    off: "Bastah turned this email off for now, so it can't be changed.",
    editor: {
      title: (n: string) => `Edit: ${n}`,
      intro: "Each customer gets this email in the language they ordered in. Leave a box empty to send the starting words.",
      ar: "In Arabic",
      en: "In English",
      subject: "Subject",
      body: "Message",
      tokens: "Filled in for each order:",
      token: { name: "Customer's name", order: "Order number", store: "Store name" } as Record<NoticeToken, string>,
      frame: "Under your message the email adds the order's number and total, and a button to your store.",
      other: "The starting words shown are for orders you deliver. An order picked up from the store, or with nothing to deliver, starts with these instead (what you write yourself goes to every order):",
      pickup: "Picked up from the store",
      none: "Nothing to deliver",
      reset: "Use the starting words",
      save: "Save",
      cancel: "Cancel",
      close: "Close",
      long: (n: number) => `Up to ${countNum(n)} characters.`,
      fail: "It couldn't be saved. Check your connection and try again.",
      tour: "Nothing is saved in the tour.",
    },
  },
  ar: {
    names: { received: "وصلنا طلبك", confirmed: "تأكيد الطلب", shipping: "خرج للتوصيل", delivered: "تم التوصيل + تقييم", refund: "استرجاع المبلغ" } as Record<NoticeStep, string>,
    list: "الإيميلات بعد كل خطوة في الطلب",
    edit: "تعديل",
    on: (n: string) => `${n}: أرسل هذا الإيميل`,
    loading: "جارٍ التحميل…",
    loadFail: "تعذّر تحميل الإشعارات. تأكّد من اتصالك وحاول مرة أخرى.",
    retry: "حاول مرة أخرى",
    flipFail: (n: string) => `تعذّر تغيير «${n}». تأكّد من اتصالك وحاول مرة أخرى.`,
    off: "أوقفت بسطة هذا الإيميل حاليًا، لذلك لا يمكن تغييره.",
    editor: {
      title: (n: string) => `تعديل: ${n}`,
      intro: "يصل هذا الإيميل لكل عميل باللغة التي طلب بها. اترك الخانة فارغة لتُرسل الكلمات المبدئية.",
      ar: "بالعربية",
      en: "بالإنجليزية",
      subject: "عنوان الإيميل",
      body: "الرسالة",
      tokens: "تُملأ لكل طلب:",
      token: { name: "اسم العميل", order: "رقم الطلب", store: "اسم المتجر" } as Record<NoticeToken, string>,
      frame: "تحت رسالتك يضيف الإيميل رقم الطلب ومجموعه، وزرًّا إلى متجرك.",
      other: "الكلمات المبدئية الظاهرة هي للطلبات التي توصّلها. أما الطلب الذي يُستلم من المتجر أو لا يحتاج توصيلًا، فتُرسل له هذه بدلًا منها (وما تكتبه أنت يصل لكل الطلبات):",
      pickup: "استلام من المتجر",
      none: "لا يحتاج توصيلًا",
      reset: "استخدم الكلمات المبدئية",
      save: "حفظ",
      cancel: "إلغاء",
      close: "إغلاق",
      long: (n: number) => `حتى ${lettersText(n)}.`,
      fail: "تعذّر الحفظ. تأكّد من اتصالك وحاول مرة أخرى.",
      tour: "لا يُحفظ شيء في الجولة.",
    },
  },
};
type NoticeCopy = (typeof noticeCopy)["en"];

/* the tour (and signed out): every step with its starting choice and words; nothing is saved */
const TOUR_NOTICES: Notice[] = NOTICE_STEPS.map((step) => ({ step, on: NOTICE_ON_DEFAULT[step], text: EMPTY_TEXT }));

const noticesOf = (v: unknown): Notice[] | null =>
  Array.isArray(v)
    ? v.flatMap((x) => {
        const step = noticeStep(x?.step);
        return step ? [{ step, on: x.on === true, text: cleanNoticeText(x.text) }] : [];
      })
    : null;

/* The five cards in one row (one under the other below 1100px, as the mock-up): the document icon, the step's name,
   «تعديل →» and its switch. A switch saves at once; when the save fails it goes back and the line under the cards says
   so. A step Bastah's team has off in Diwan isn't sent by the server, so it has no card. */
function OrderNotices({ lang, live }: { lang: Lang; live: boolean | null }) {
  const c = noticeCopy[lang];
  const [list, setList] = useState<Notice[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [flipping, setFlipping] = useState<NoticeStep | null>(null);
  const [problem, setProblem] = useState("");
  const [editing, setEditing] = useState<Notice | null>(null);

  const read = useCallback(async () => {
    setFailed(false);
    const r = await merchantCall("/api/order-notices", "GET");
    const got = r?.status === 200 ? noticesOf(r.data.notices) : null;
    if (got) setList(got);
    else setFailed(true);
  }, []);
  useEffect(() => {
    if (live === false) setList(TOUR_NOTICES);
    else if (live) void read();
  }, [live, read]);

  const flip = async (n: Notice) => {
    if (!live || flipping) return;
    const on = !n.on;
    setProblem("");
    setFlipping(n.step);
    setList((l) => l && l.map((x) => (x.step === n.step ? { ...x, on } : x)));
    const r = await merchantCall("/api/order-notices", "PUT", { step: n.step, on });
    setFlipping(null);
    if (r?.status === 200 && r.data.notice) return;
    /* not kept: back as it was, and why */
    setList((l) => l && l.map((x) => (x.step === n.step ? { ...x, on: n.on } : x)));
    if (r?.status === 403 && r.data.result === "off") {
      setProblem(c.off);
      void read();
    } else setProblem((r && whyRefused(lang, r)) || c.flipFail(c.names[n.step]));
  };

  if (live && failed && !list)
    return (
      <div className="py-6 text-center">
        <p role="alert" className="text-sm text-rose-600">{c.loadFail}</p>
        <button type="button" onClick={() => void read()} className="mt-3 h-10 rounded-xl border border-fg/20 px-4 text-sm font-semibold transition hover:bg-soft">{c.retry}</button>
      </div>
    );
  if (!list)
    return (
      <div className="grid gap-[18px] min-[1100px]:grid-cols-5" role="status" aria-label={c.loading}>
        {NOTICE_STEPS.map((k) => <div key={k} className="h-[148px] animate-pulse rounded-[18px] bg-fg/[0.06] motion-reduce:animate-none" />)}
      </div>
    );
  if (!list.length) return null;
  return (
    <section aria-label={c.list}>
      <div className="grid gap-[18px] min-[1100px]:grid-cols-5">
        {list.map((n, i) => (
          <article
            key={n.step}
            style={{ animationDelay: `${i * 0.05}s` }}
            className="rounded-[18px] border border-dk-line bg-white p-5 transition-[box-shadow,transform] duration-[350ms] ease-[cubic-bezier(.22,1,.36,1)] hover:-translate-y-[3px] hover:shadow-[0_1px_2px_rgb(var(--dark)/.06),0_12px_40px_-12px_rgb(var(--dark)/.18)] motion-safe:animate-[rise_.7s_cubic-bezier(.22,1,.36,1)_both]"
          >
            {docIcon}
            <h3 className="mb-2 mt-3 font-bold text-dk-ink">{c.names[n.step]}</h3>
            <div className="flex items-center justify-between gap-3">
              {/* the mock-up's link: its underline grows from the reading start and its arrow nudges forward on hover */}
              <button
                type="button"
                onClick={() => setEditing(n)}
                className="group relative inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand-deep after:absolute after:inset-x-0 after:-bottom-[3px] after:h-0.5 after:origin-left after:scale-x-0 after:bg-brand after:transition-transform after:duration-[450ms] after:ease-[cubic-bezier(.22,1,.36,1)] hover:after:scale-x-100 rtl:after:origin-right"
              >
                <span>{c.edit}</span>
                <span aria-hidden className="inline-block transition-transform duration-300 ease-[cubic-bezier(.22,1,.36,1)] group-hover:translate-x-1 rtl:-scale-x-100 rtl:group-hover:-translate-x-1">→</span>
              </button>
              {/* PARITY: use GlassSwitch (the shared switch being built on build-shared-2026-12-13); the dashboard's
                  current switch for now, in the Lavender, size and pill knob the mock-up shows (its glass switch: 46×22) */}
              <label className={`relative inline-flex ${live ? "cursor-pointer" : "cursor-not-allowed opacity-60"}`} title={live ? undefined : demoOffText(lang)}>
                <input
                  type="checkbox"
                  role="switch"
                  checked={n.on}
                  disabled={!live || flipping === n.step}
                  onChange={() => void flip(n)}
                  className="peer sr-only"
                  aria-label={c.on(c.names[n.step])}
                />
                <span aria-hidden className="relative h-[22px] w-[46px] rounded-full bg-dk-line transition-colors duration-300 peer-checked:bg-ink peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary peer-checked:[&>span]:translate-x-4 rtl:peer-checked:[&>span]:-translate-x-4">
                  <span className="absolute start-[2px] top-[2px] h-[18px] w-[26px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,.25)] transition-transform duration-[350ms] ease-[cubic-bezier(.34,1.56,.64,1)]" />
                </span>
              </label>
            </div>
          </article>
        ))}
      </div>
      {/* PARITY: use Toast (the shared toasts being built on build-shared-2026-12-13) */}
      {problem && <p role="alert" className="mt-3 text-sm text-rose-600">{problem}</p>}
      {editing && (
        <NoticeEditor
          c={c}
          lang={lang}
          notice={editing}
          tour={!live}
          onClose={() => setEditing(null)}
          onSaved={(x) => setList((l) => l && l.map((y) => (y.step === x.step ? x : y)))}
          onOff={() => void read()}
        />
      )}
    </section>
  );
}

/* «تعديل»: his own subject and message for one step, in Arabic and in English side by side (each box shows the starting
   words until he writes his own). The words filled in for each order are added at the cursor of the box last used. Save
   shows the save reaching the server (StatefulButton.tsx) and closes once it says Saved. */
function NoticeEditor({ c, lang, notice, tour, onClose, onSaved, onOff }: {
  c: NoticeCopy; lang: Lang; notice: Notice; tour: boolean; onClose: () => void; onSaved: (n: Notice) => void; onOff: () => void;
}) {
  const e = c.editor;
  /* the languages his store is in (its «لغة المتجر» / "Store language": storeEnglish.ts): only their boxes; one not shown
     keeps its saved words, and his customers get the email in the store's language */
  const storeLang = useStoreLanguage();
  const langs: ("ar" | "en")[] = storeLang === "both" ? ["ar", "en"] : [storeLang];
  const [text, setText] = useState<NoticeText>(notice.text);
  const [long, setLong] = useState<NoticeLong[]>([]);
  const [problem, setProblem] = useSaid(text);
  const form = useSending(notice.step);
  /* the box a word goes into, and where its cursor was */
  const last = useRef<{ lang: "ar" | "en"; field: "subject" | "body"; at: number } | null>(null);
  const boxes = useRef<Record<string, HTMLInputElement | HTMLTextAreaElement | null>>({});
  const isLong = (l: "ar" | "en", f: "subject" | "body") => long.some((x) => x.lang === l && x.field === f);
  const sending = form.state === "loading";
  /* on its way, or saved and about to close: nothing changes, or it would be lost */
  const held = form.busy;
  const leave = useLeaveGuard(!tour && !form.saved && JSON.stringify(text) !== JSON.stringify(notice.text), sending);
  const close = () => leave(onClose);

  /* as they would be kept, so the counter says the same length as the limit (noticeTooLong) */
  const kept = cleanNoticeText(text);
  const set = (l: "ar" | "en", f: "subject" | "body", v: string) => {
    setText((t) => ({ ...t, [l]: { ...t[l], [f]: v } }));
    setLong((x) => x.filter((y) => !(y.lang === l && y.field === f)));
    form.reset();
  };
  const note = (l: "ar" | "en", f: "subject" | "body", el: HTMLInputElement | HTMLTextAreaElement) => {
    last.current = { lang: l, field: f, at: el.selectionStart ?? el.value.length };
  };
  const addWord = (k: NoticeToken) => {
    const first = langs.includes(lang) ? lang : langs[0];
    const at = last.current ?? { lang: first, field: "body" as const, at: text[first].body.length };
    const word = NOTICE_TOKENS[k][at.lang];
    const cur = text[at.lang][at.field] || NOTICE_DEFAULTS[notice.step][at.lang][at.field];
    const pos = Math.min(at.at, cur.length);
    set(at.lang, at.field, cur.slice(0, pos) + word + cur.slice(pos));
    last.current = { ...at, at: pos + word.length };
    const box = boxes.current[`${at.lang}-${at.field}`];
    requestAnimationFrame(() => {
      box?.focus();
      box?.setSelectionRange(pos + word.length, pos + word.length);
    });
  };

  const save = async () => {
    if (held) return;
    const t = cleanNoticeText(text);
    const over = noticeTooLong(t);
    setLong(over);
    setProblem("");
    if (over.length || tour) return;
    const r = await form.send(() => merchantCall("/api/order-notices", "PUT", { step: notice.step, text: t }), (x) => x?.status === 200 && !!x.data.notice);
    if (r === undefined) return;
    if (r?.status === 200 && r.data.notice) {
      const saved: Notice = { step: notice.step, on: r.data.notice.on === true, text: cleanNoticeText(r.data.notice.text) };
      setText(saved.text);
      onSaved(saved);
      return form.afterSaved(onClose);
    }
    /* Bastah's team switched this step off: his words stay here, the cards behind are read again */
    if (r?.status === 403 && r.data.result === "off") {
      setProblem(c.off);
      return onOff();
    }
    if (r?.status === 400 && Array.isArray(r.data.long)) return setLong(r.data.long as NoticeLong[]);
    setProblem(whyRefused(lang, r) || e.fail);
  };

  const field = "w-full rounded-xl border border-control bg-card px-4 text-sm outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/25";
  const bad = "!border-rose-500 focus:!ring-rose-500/25";
  const footer = (
    <>
      <StatefulButton type="button" onClick={() => void save()} state={form.state} disabled={tour} title={tour ? demoOffText(lang) : undefined} className={`inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-ink px-5 text-sm font-semibold text-onink transition hover:bg-deep ${demoOff}`}>
        {e.save}
      </StatefulButton>
      <button type="button" onClick={close} disabled={sending} className="inline-flex h-11 items-center rounded-xl border border-fg/20 px-4 text-sm font-semibold transition hover:bg-soft disabled:cursor-not-allowed disabled:opacity-40">{e.cancel}</button>
      <button
        type="button"
        onClick={() => {
          setText(EMPTY_TEXT);
          setLong([]);
          form.reset();
        }}
        disabled={tour || held}
        className={`ms-auto px-2 text-sm font-semibold text-primary hover:underline max-sm:ms-0 ${demoOff}`}
      >
        {e.reset}
      </button>
    </>
  );
  return (
    <DashModal title={e.title(c.names[notice.step])} onClose={close} locked={sending} footer={footer} labelId="notice-editor-title" closeLabel={e.close} wide={langs.length > 1}>
      <div className="space-y-4">
        <p className="text-sm text-muted">{e.intro}</p>
        {tour && <p className="rounded-xl bg-primary/10 px-4 py-3 text-sm text-primary">{e.tour}</p>}
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-semibold">{e.tokens}</span>
          {(Object.keys(NOTICE_TOKENS) as NoticeToken[]).map((k) => (
            <button key={k} type="button" disabled={tour || held} onClick={() => addWord(k)} className={`rounded-full border border-dk-line bg-white px-3 py-1 text-[12.5px] transition hover:border-primary ${demoOff}`}>
              {e.token[k]}
            </button>
          ))}
        </div>
        <div className={`grid gap-5 ${langs.length > 1 ? "md:grid-cols-2" : ""}`}>
          {langs.map((l) => (
            <fieldset key={l} dir={l === "ar" ? "rtl" : "ltr"} lang={l} className="space-y-3">
              <legend className="mb-1 text-sm font-bold">{e[l]}</legend>
              <div>
                <label htmlFor={`notice-${l}-subject`} className="mb-1.5 block text-xs font-semibold text-muted">{e.subject}</label>
                <input
                  id={`notice-${l}-subject`}
                  ref={(el) => void (boxes.current[`${l}-subject`] = el)}
                  value={text[l].subject}
                  placeholder={NOTICE_DEFAULTS[notice.step][l].subject}
                  maxLength={NOTICE_MAX.subject * 2}
                  disabled={tour}
                  readOnly={held}
                  onChange={(x) => set(l, "subject", x.target.value)}
                  onSelect={(x) => note(l, "subject", x.currentTarget)}
                  onFocus={(x) => note(l, "subject", x.currentTarget)}
                  aria-invalid={isLong(l, "subject")}
                  className={`${field} h-11 ${isLong(l, "subject") ? bad : ""}`}
                />
                {isLong(l, "subject") ? <p className="mt-1 text-xs text-rose-600">{e.long(NOTICE_MAX.subject)}</p> : <LengthCounter value={text[l].subject} count={kept[l].subject.length} max={NOTICE_MAX.subject} lang={lang} hideMessage />}
              </div>
              <div>
                <label htmlFor={`notice-${l}-body`} className="mb-1.5 block text-xs font-semibold text-muted">{e.body}</label>
                <textarea
                  id={`notice-${l}-body`}
                  ref={(el) => void (boxes.current[`${l}-body`] = el)}
                  rows={6}
                  value={text[l].body}
                  placeholder={NOTICE_DEFAULTS[notice.step][l].body}
                  maxLength={NOTICE_MAX.body * 2}
                  disabled={tour}
                  readOnly={held}
                  onChange={(x) => set(l, "body", x.target.value)}
                  onSelect={(x) => note(l, "body", x.currentTarget)}
                  onFocus={(x) => note(l, "body", x.currentTarget)}
                  aria-invalid={isLong(l, "body")}
                  className={`${field} h-auto resize-y py-3 leading-relaxed ${isLong(l, "body") ? bad : ""}`}
                />
                {isLong(l, "body") ? <p className="mt-1 text-xs text-rose-600">{e.long(NOTICE_MAX.body)}</p> : <LengthCounter value={text[l].body} count={kept[l].body.length} max={NOTICE_MAX.body} lang={lang} hideMessage />}
              </div>
            </fieldset>
          ))}
        </div>
        {/* the starting words an order nobody delivers gets for this step, while a box is still left to them */}
        {NOTICE_WAY_DEFAULTS.pickup[notice.step] && langs.some((l) => !kept[l].subject || !kept[l].body) && (
          <div className="space-y-2 rounded-xl bg-soft px-4 py-3 text-xs text-muted">
            <p>{e.other}</p>
            {(["pickup", "none"] as const).map((way) =>
              langs.map((l) => {
                const w = noticeWordsFor(notice.step, kept, l, way);
                return (
                  <div key={`${way}-${l}`}>
                    <p className="font-semibold">{e[way]}{langs.length > 1 ? ` (${e[l]})` : ""}</p>
                    <p dir={l === "ar" ? "rtl" : "ltr"} lang={l} className="whitespace-pre-line">{w.subject}{"\n"}{w.body}</p>
                  </div>
                );
              }),
            )}
          </div>
        )}
        <p className="text-xs text-muted">{e.frame}</p>
        {problem && <p role="alert" className="text-sm text-rose-600">{problem}</p>}
      </div>
    </DashModal>
  );
}
