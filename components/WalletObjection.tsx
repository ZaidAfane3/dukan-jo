"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { DashboardBar } from "./DashboardBar";
import { usePrefs } from "./Prefs";
import { dateLocale } from "./content";
import { usePageTitle } from "./pageTitle";
import { merchantCall, onServer } from "./merchantApi";
import { cleanOrder, parseList, storeToday } from "./records";
import { demoActive, demoOffText } from "./demoSandbox";
import { SETTING_DEFAULTS } from "./diwan/platformSettings";
import { StatefulButton, useSaveState } from "./StatefulButton";
import { FILE_MAX, Line, money, WalletGlyph, WalletToast, X_PATH, type Lang, type WalletToastMsg } from "./walletBits";
import {
  commissionOf, hoursText, OBJECTION_NOTE_MAX, OBJECTION_REASONS, ordersText, rateText,
  type ObjectionCase, type ObjectionData, type ObjectionReason, type TapeLine,
} from "./commission";
import { Drawer, Money, OrderPanel, SumRow, xIcon } from "./OrderBoard";
import { boardCopy } from "./ordersContent";
import { serverRows, type StoreOrderRow } from "./useStoreOrders";
import { Skeleton } from "./Skeleton";
import { ratePercent, toFils } from "./storeNumbers";
import "./wallet.css";
/* the order panel's look (the Orders page's own side panel, shown here read-only) */
import "./orders.css";

/* «اعترض على العمولة»: the merchant questions Bastah's commission (the owner's process, 13 Dec 2026:
   docs/commission-objection-spec.md, its words word for word; laid out as the mock-up's objection page,
   redesign/wip/payments.js W.mobj). Its own page, /wallet/objection, not a pop-up: it is money, and money is serious
   (the owner), so a plain, auditable statement and a plain form, calm fades only.
   1 «راجع الحساب»: every order behind the commission in a table (products after discount, rate, commission, due date,
     status) with its total, where the rate comes from, commission − paid = due, and «أرقامك». He pays (back to the
     Wallet, whose pay pop-up opens) or still objects.
   2 «حدّد ما تعترض عليه»: the same table with a checkbox per order (a ticked one shows «معترض عليه»), a reason each
     («المبلغ الصحيح برأيك» for a wrong amount), a required note and an optional proof.
   3 «قبل أن ترفع اعتراضك»: what is being raised, four acknowledgments, «ارفع الاعتراض» and a confirmation in place.
   The case page «اعتراض #N»: date, orders, amount, the status track and the outcome per order. «تابع اعتراضك» on the
   Wallet and the bell's "your objection was answered" both lead here. The server checks everything again
   (app/api/wallet/objection).
   Owner, 14 Dec 2026: a click on an order (its number or its row, in any of the tables) opens that order's contents and
   details in the Orders page's own side panel (OrderBoard.tsx OrderPanel), read-only: no move, no invoice, nothing to
   change, with the order's commission and rate in a block under its summary's total (15 Dec). The steps on top are big numbered circles joined by a line
   that fills in as he goes, the current one in brand Lavender; «مستحق» under the sum has no "=", the "−" lines stay. */

type T = (ar: string, en: string) => string;
type Step = 1 | 2 | 3;
type Pick = { reason: ObjectionReason | ""; claimed: string };

/** The most orders one objection disputes: the server's limit (app/api/wallet/objection/route.ts ORDERS_MAX), so a pick
    past it is stopped here, with tooMany's words, instead of refused on sending */
const ORDERS_MAX = 100;

/** «العمولة من المبيعات» / "Commission of sales": the commission as a share of the sales, to one decimal by the one
    integer rule every Bastah percentage uses (storeNumbers ratePercent on whole fils, halves away from zero: R29, R36),
    so 0.007 of 0.400 is 1.8%, never a float's 1.7%. "—" with no sales. */
export const salesPercent = (owed: number, sales: number): string => {
  const whole = toFils(sales);
  return whole > 0 ? `${ratePercent(toFils(owed), whole).toFixed(1)}%` : "—";
};

const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, "0")).join("");
const HOUR = 3_600_000;

/** What the platform tour shows (no server has its store): the made-up store's delivered store orders (demoData.ts),
    counted as the Wallet's tour counts them (components/Wallet.tsx tourWallet) and laid out as the server lays out a real
    store's statement (server/objections.ts objectionData): every order still owing, and the period's paid ones. The tour
    raises nothing (its «تأكيد» is off). */
function tourObjection(from: string, to: string): ObjectionData {
  const c = SETTING_DEFAULTS.commission;
  const now = Date.now();
  const r3 = (n: number) => Math.round(n * 1000) / 1000;
  const inPeriod = (t: number) => {
    const d = storeToday(new Date(t));
    return d >= from && d <= to;
  };
  let orders: NonNullable<ReturnType<typeof cleanOrder>>[] = [];
  try {
    orders = parseList(localStorage.getItem("seen-orders"), cleanOrder).filter((o) => o.channel === 1 && o.status === "delivered");
  } catch {
    /* no orders: an empty statement */
  }
  const weeks = Array.from({ length: 8 }, () => 0);
  const stats = { delivered: 0, sales: 0, owed: 0, paid: 0, due: 0, weeks };
  const tape: TapeLine[] = [];
  for (const o of orders) {
    const at = o.doneAt ?? o.created;
    const base = r3(o.total - (o.delivery ?? 0));
    const fee = commissionOf(base, c.rateBp);
    const dueAt = at + c.payHours * HOUR;
    const owing = dueAt > now;
    stats.delivered += 1;
    stats.sales += base;
    stats.owed += fee;
    if (owing) stats.due += fee;
    else stats.paid += fee;
    const ago = Math.floor((now - at) / (7 * 24 * HOUR));
    if (ago >= 0 && ago < 8) weeks[7 - ago] = r3(weeks[7 - ago] + fee);
    if (owing || inPeriod(at)) tape.push({ n: o.id, at, dueAt, base, bp: c.rateBp, fee, covered: owing ? 0 : fee, state: owing ? "due" : "paid", objected: false });
  }
  tape.sort((a, b) => a.at - b.at || a.n - b.n);
  return {
    tape,
    tapeCut: 0,
    stats: { ...stats, sales: r3(stats.sales), owed: r3(stats.owed), paid: r3(stats.paid), due: r3(stats.due) },
    latest: null,
    on: true,
    reviewDays: SETTING_DEFAULTS.commission_objection.reviewDays,
    rateBp: c.rateBp,
    rateOwn: false,
  };
}

/** «3 أيام عمل» / "3 working days" */
function workDays(n: number, lang: Lang): string {
  if (lang !== "ar") return `${n} working ${n === 1 ? "day" : "days"}`;
  const r = n % 100;
  return n === 1 ? "يوم عمل واحد" : n === 2 ? "يومَي عمل" : r >= 3 && r <= 10 ? `${n} أيام عمل` : `${n} يوم عمل`;
}
function reasonWords(t: T, r: ObjectionReason): string {
  return {
    cancelled: t("الطلب أُلغي", "Order was cancelled"),
    returned: t("الطلب أُرجع", "Order was returned"),
    not_delivered: t("لم يُسلَّم", "Not delivered"),
    wrong_amount: t("المبلغ غير صحيح", "Wrong amount"),
    other: t("سبب آخر", "Other"),
  }[r];
}
/** The status pill's words: the Wallet's own (components/Wallet.tsx stateWords) */
function stateWords(t: T, lang: Lang, x: TapeLine, now: number): string {
  switch (x.state) {
    case "paid":
      return t("مدفوعة", "Paid");
    case "due":
      return `${t("مستحقة · باقٍ ", "Due · ")}${hoursText(Math.max(1, Math.ceil((x.dueAt - now) / HOUR)), lang)}${t("", " left")}`;
    case "late":
      /* past its grace period: never "in the grace period" (R24) */
      return x.graceEnded ? t("متأخرة · انتهت مهلة السماح", "Late · grace ended") : t("متأخرة · مهلة السماح", "Late · grace period");
    case "held":
      return t("معترض عليه", "Disputed");
    case "waived":
      return t("أُلغيت العمولة", "Commission waived");
  }
}

export function ObjectionPage() {
  const { lang } = usePrefs();
  const t: T = useCallback((ar, en) => (lang === "ar" ? ar : en), [lang]);
  usePageTitle(t("اعترض على العمولة", "Question this commission"));
  const loc = dateLocale(lang);
  const ids = useId();
  const short = (ms: number) => new Date(ms).toLocaleDateString(loc, { day: "numeric", month: "long", timeZone: "Asia/Amman" });
  const long = (ms: number) => new Date(ms).toLocaleDateString(loc, { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Amman" });
  /* money as the Wallet writes it: «د.أ 3.00» */
  const jod = (n: number) => (
    <>
      {t("د.أ", "JOD")} <span dir="ltr">{money(n)}</span>
    </>
  );
  /* «تعترض على 2 طلب · 4.00 د.أ» (the spec's words) */
  const objecting = (n: number, amount: number) =>
    lang === "ar" ? `تعترض على ${n} طلب · ${money(amount)} د.أ` : `Objecting to ${n} ${n === 1 ? "order" : "orders"} · ${money(amount)} JOD`;

  const [data, setData] = useState<ObjectionData | null>(null);
  /* the platform tour: its made-up statement, and nothing is raised */
  const [tour, setTour] = useState(false);
  useEffect(() => setTour(demoActive()), []);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(0);
  /* a fresh objection after an answered one: the steps instead of the last case */
  const [anew, setAnew] = useState(false);
  const [step, setStep] = useState<Step>(1);
  const [picks, setPicks] = useState<Map<number, Pick>>(new Map());
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState("");
  const [over, setOver] = useState(false);
  const [acks, setAcks] = useState([false, false, false, false]);
  const [confirming, setConfirming] = useState(false);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState("");
  /* the toast after raising: its line and the case number under it */
  const [toast, setToast] = useState<WalletToastMsg | null>(null);
  /* «ارفع الاعتراض» pressed before the four statements were ticked: the unticked ones are outlined */
  const [needAcks, setNeedAcks] = useState(false);
  const raiseBtn = useRef<HTMLButtonElement>(null);
  const send = useSaveState();
  /* one key per objection: a resend after a lost answer is the same case (the server's idempotency) */
  const key = useRef("");
  const head = useRef<HTMLHeadingElement>(null);
  /* the order whose details are open (its number), and the orders already read once (GET /api/orders?number=: the
     same order the Orders page opens from a link) */
  const [peek, setPeek] = useState<{ n: number; state: "loading" | "ready" | "failed" } | null>(null);
  const seen = useRef(new Map<number, StoreOrderRow>());
  const peekN = useRef(0);
  const openOrder = useCallback(async (n: number) => {
    peekN.current = n;
    if (seen.current.has(n)) return setPeek({ n, state: "ready" });
    /* the panel opens once the order is in; only a slow answer shows it loading first (so it doesn't slide in twice) */
    const slow = window.setTimeout(() => peekN.current === n && setPeek({ n, state: "loading" }), 250);
    const r = onServer() ? await merchantCall(`/api/orders?number=${n}`, "GET") : null;
    window.clearTimeout(slow);
    /* the tour: the order from its own made-up orders */
    const own = demoActive() ? parseList(localStorage.getItem("seen-orders"), cleanOrder).find((o) => o.id === n) : undefined;
    const row: StoreOrderRow | undefined = own ? { ...own, channel: 1 } : r?.status === 200 ? serverRows(r.data.orders)[0] : undefined;
    if (row) seen.current.set(n, row);
    /* closed, or another order opened meanwhile: this answer is kept for later, not shown */
    if (peekN.current === n) setPeek({ n, state: row ? "ready" : "failed" });
  }, []);
  const closeOrder = useCallback(() => {
    peekN.current = 0;
    setPeek(null);
  }, []);
  /* a row opens its order, unless the click was on its own control (the checkbox and its cell, the number's button) */
  const rowOpen = (n: number) => (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("input, button, a, label, select, .ck")) return;
    void openOrder(n);
  };

  const load = useCallback(async () => {
    setFailed(false);
    const today = storeToday();
    if (demoActive()) {
      setNow(Date.now());
      setData(tourObjection(`${today.slice(0, 7)}-01`, today));
      return;
    }
    /* the statement: every order still owing, and the ones delivered this month */
    const r = await merchantCall(`/api/wallet/objection?from=${today.slice(0, 7)}-01&to=${today}`, "GET");
    if (r?.status === 200 && r.data.objection) {
      setNow(Date.now());
      setData(r.data.objection as ObjectionData);
    } else setFailed(true);
  }, []);
  useEffect(() => {
    if (!key.current) key.current = newKey();
    if (onServer() || demoActive()) void load();
    else setFailed(true);
  }, [load]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  /* a new step (or the case) starts at the top, its heading focused for keyboard and screen reader users */
  const latest = data?.latest ?? null;
  const showCase = !!latest && (latest.status === "open" || !anew);
  const loaded = !!data;
  useEffect(() => {
    if (!loaded) return;
    head.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [step, showCase, loaded]);

  const lines = useMemo(() => data?.tape ?? [], [data]);
  const totals = useMemo(() => {
    const sales = lines.reduce((n, x) => n + x.base, 0);
    const all = lines.reduce((n, x) => n + x.fee, 0);
    const paid = lines.reduce((n, x) => n + x.covered, 0);
    const held = lines.filter((x) => x.state === "held").reduce((n, x) => n + x.fee - x.covered, 0);
    return { sales, all, paid, held, due: Math.max(0, all - paid - held) };
  }, [lines]);
  const flagged = lines.filter((x) => picks.has(x.n));
  const flaggedAmount = flagged.reduce((n, x) => n + x.fee, 0);
  const flaggable = (x: TapeLine) => !x.objected && x.fee > 0;
  /* «you can object to at most 100 orders in one objection» (the page's limit, or the one the server answered) */
  const tooMany = (max: number) =>
    `${t("يمكنك الاعتراض على ", "You can object to at most ")}${ordersText(max, lang)}${t(" كحد أقصى في الاعتراض الواحد.", " in one objection.")}`;

  const toggle = (n: number, on: boolean) => {
    /* one more past the limit: not picked, and he is told why */
    if (on && !picks.has(n) && picks.size >= ORDERS_MAX) return setError(tooMany(ORDERS_MAX));
    setError("");
    setPicks((m) => {
      const next = new Map(m);
      if (on) next.set(n, next.get(n) ?? { reason: "", claimed: "" });
      else next.delete(n);
      return next;
    });
  };
  /* a reason or amount picked: the old "pick a reason" line goes, as the mock-up clears it */
  const setPick = (n: number, p: Partial<Pick>) => (setError(""), setPicks((m) => new Map(m).set(n, { ...(m.get(n) as Pick), ...p })));

  const takeFile = (f: File | null | undefined) => {
    if (!f) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type) && f.type !== "application/pdf") return setError(t("الإثبات صورة أو PDF فقط.", "The proof must be an image or a PDF."));
    if (f.size > FILE_MAX) return setError(t("الملف أكبر من 5 MB.", "The file is over 5 MB."));
    setError("");
    setFile(f);
    setUrl(/^image\//.test(f.type) ? URL.createObjectURL(f) : "");
  };
  const claimOk = (v: string) => /^\d{1,7}([.,٫]\d{1,3})?$/.test(v.trim());
  const claimNum = (v: string) => Number(v.trim().replace(/[,٫]/, ".")) || 0;

  const next2 = () => {
    setTried(true);
    if (!flagged.length) return setError("");
    if (flagged.some((x) => !picks.get(x.n)?.reason)) return setError(t("اختر سببًا لكل طلب.", "Pick a reason for each order."));
    if (flagged.some((x) => picks.get(x.n)?.reason === "wrong_amount" && !claimOk(picks.get(x.n)?.claimed ?? "")))
      return setError(t("اكتب المبلغ الصحيح برأيك.", "Write the right amount, in your view."));
    /* the explanation is required; only the proof is optional (owner, 14 Dec 2026) */
    if (!note.trim()) return setError(t("اشرح لنا سبب اعتراضك.", "Tell us why you're objecting."));
    setError("");
    setTried(false);
    setStep(3);
  };
  const goStep = (k: Step) => {
    setError("");
    setTried(false);
    setConfirming(false);
    setStep(k);
  };

  const raise = async () => {
    if (send.state === "loading" || demoActive()) return;
    setError("");
    send.start();
    const proof = file
      ? await new Promise<string>((res) => {
          const r = new FileReader();
          r.onload = () => res(String(r.result).replace(/^data:[^,]*,/, ""));
          r.onerror = () => res("");
          r.readAsDataURL(file);
        })
      : undefined;
    const r = await merchantCall("/api/wallet/objection", "POST", {
      orders: flagged.map((x) => {
        const p = picks.get(x.n) as Pick;
        return { n: x.n, reason: p.reason, ...(p.reason === "wrong_amount" ? { claimed: p.claimed.trim().replace(/[,٫]/, ".") } : {}) };
      }),
      note,
      ...(file ? { data: proof, type: file.type, name: file.name } : {}),
      agreed: true,
      key: key.current,
    });
    if (!r || r.status !== 200) {
      send.finish(false);
      const why = r?.data?.result;
      const gone = Array.isArray(r?.data?.orders) ? (r?.data?.orders as unknown[]).map(Number).filter((n) => Number.isInteger(n)) : [];
      const nums = gone.map((n) => `#${n}`).join(t("، ", ", "));
      /* picked orders that no longer carry commission (refunded in another tab, delivery undone): taken out of his picks,
         the statement loaded again, and he is back on the step where he picks, told which ones went */
      if (why === "invalid" && gone.length) {
        setPicks((m) => {
          const next = new Map(m);
          for (const n of gone) next.delete(n);
          return next;
        });
        setConfirming(false);
        setStep(2);
        setError(
          `${t("لم تعد هذه الطلبات عليها عمولة (أُرجعت أو لم تعد مُسلَّمة)، فأزلناها من اعتراضك: ", "These orders no longer carry commission (refunded or no longer delivered), so we took them out of your objection: ")}${nums}`,
        );
        void load();
        return;
      }
      /* more orders than one objection takes (the server's limit, if it ever differs from the page's): back to picking */
      if (why === "too-many-orders") {
        setConfirming(false);
        setStep(2);
        setError(tooMany(Number(r?.data?.max) || ORDERS_MAX));
        return;
      }
      setError(
        why === "off"
          ? t("الاعتراض على العمولة متوقف الآن.", "Objections to the commission are off right now.")
          : why === "open"
            ? t("لديك اعتراض مفتوح بالفعل.", "You already have an open objection.")
            : why === "objected"
              ? `${t("اعترضت على بعض هذه الطلبات من قبل: ", "You objected to some of these orders before: ")}${nums}`
              : why === "invalid" && r?.data?.fields?.includes?.("file")
                ? t("الإثبات صورة أو PDF فقط.", "The proof must be an image or a PDF.")
                : why === "too-many-tries"
                  ? t("محاولات كثيرة. انتظر بضع دقائق ثم حاول مجددًا.", "Too many tries. Wait a few minutes and try again.")
                  : why === "storage-full"
                    ? t("لا تستطيع بسطة استقبال ملفات جديدة الآن. حاول لاحقًا، أو ارفع الاعتراض دون إثبات.", "Bastah can't take new files right now. Try again later, or raise it without the proof.")
                    : t("لم يُرفع الاعتراض. تحقّق من الاتصال وحاول مجددًا.", "The objection wasn't raised. Check your connection and try again."),
      );
      return;
    }
    send.finish(true);
    const n = Number(r.data.objection?.n);
    /* "Raised" on the button first, then the case page (from the server: its number and lines) and the toast */
    send.afterSaved(() => {
      key.current = newKey();
      setAnew(false);
      setConfirming(false);
      setPicks(new Map());
      setNote("");
      setFile(null);
      setUrl("");
      setAcks([false, false, false, false]);
      setStep(1);
      setToast({ title: t("رُفع الاعتراض", "Objection raised"), sub: `${t("اعتراض ", "Objection ")}#${n}` });
      window.setTimeout(() => setToast(null), 3600);
      void load();
    });
  };

  const stepNames = [t("راجع الحساب", "Check the math"), t("حدّد ما تعترض عليه", "Mark what you object to"), t("قبل أن ترفع اعتراضك", "Before you raise it")];
  const acksText = [
    t("راجعت الطلبات والأرقام أعلاه", "I checked the orders and numbers above"),
    t("أفهم أن الطلبات التي لا أعترض عليها تبقى مستحقة في موعدها", "I understand the orders I don't object to stay due on time"),
    t(
      "أفهم أن مهلة الدفع للطلبات المعترض عليها تتوقف حتى يردّ فريق بسطة، وتعود إذا رُفض الاعتراض",
      "I understand the time to pay the disputed orders stops until Bastah's team answers, and starts again if the objection is turned down",
    ),
    t("أؤكد أن ما أرسلته صحيح، وأن الاعتراض غير الصحيح قد يؤثّر على بطاقتي", "I confirm what I sent is true, and that a false objection may affect my card"),
  ];
  /* the rate kept on the orders listed: one rate for all, or each its own (an order keeps the rate it was placed at) */
  const rates = [...new Set(lines.map((x) => x.bp))];
  const rate = rateText(rates.length === 1 ? rates[0] : data?.rateBp ?? 0);
  const s = data?.stats;
  const canObject = !!data?.on && lines.some(flaggable);
  const allAcked = acks.every(Boolean);

  /* an order's number: opens its details (the row around it does too, for the mouse) */
  const orderBtn = (n: number) => (
    <button type="button" className="on" aria-haspopup="dialog" title={t("اعرض تفاصيل الطلب", "See the order's details")} onClick={() => void openOrder(n)}>
      <bdi dir="ltr">#{n}</bdi>
    </button>
  );

  /* in the order's panel: Bastah's commission on it, as the statement counts it, and its rate, as their own block under
     the order summary's total (owner, 15 Dec 2026): it is not in the total, so the receipt lines above still add up */
  const feeRow = (n: number) => {
    const x = lines.find((l) => l.n === n);
    const c = latest?.lines.find((l) => l.n === n);
    if (!x && !c) return null;
    return (
      <>
        <b className="text-[13px] font-semibold">{t("عمولة بسطة", "Bastah's commission")}</b>
        {x && <SumRow label={t("النسبة", "Rate")}><bdi dir="ltr">{rateText(x.bp)}%</bdi></SumRow>}
        <SumRow label={t("العمولة", "Commission")}><Money n={x ? x.fee : (c as NonNullable<typeof c>).fee} lang={lang} /></SumRow>
      </>
    );
  };
  /* and under its delivery: when it was placed and delivered, and the commission's status (the panel's own rows) */
  const feeBox = (n: number, row: StoreOrderRow) => {
    const x = lines.find((l) => l.n === n);
    const fact = (k: React.ReactNode, v: React.ReactNode) => (
      <div className="ob-row">
        <span>{k}</span>
        <b>{v}</b>
      </div>
    );
    if (!(row.created > 0) && !x) return null;
    return (
      <>
        <h3 className="ob-h3">{t("عمولة بسطة على هذا الطلب", "Bastah's commission on this order")}</h3>
        <div className="ob-soft ob-box">
          {row.created > 0 && fact(t("تاريخ الطلب", "Ordered"), long(row.created))}
          {x && fact(t("تاريخ التسليم", "Delivered"), long(x.at))}
          {x && fact(t("الحالة", "Status"), <span className={`wl-pill ${x.state}`}>{stateWords(t, lang, x, now)}</span>)}
        </div>
      </>
    );
  };

  /* the statement: the same table in step 1 (to read) and step 2 (a checkbox per order) */
  /* every order still owing is always on it; past the server's cap (server/objections.ts TAPE_MAX) only the period's
     older paid ones are left out, and a line under it says how many */
  const cut = data?.tapeCut ?? 0;
  const statement = (pick: boolean) => (
    <>
      <div className="wl-otw">
        <table className="wl-ot">
          <caption className="sr-only">{t("قبل أن تعترض، هذا كل ما حسبناه", "Before you object, here is everything we counted")}</caption>
          <thead>
            <tr>
              {pick && (
                <th scope="col" className="ck">
                  <span className="sr-only">{t("اعترض", "Object")}</span>
                </th>
              )}
              <th scope="col">{t("رقم الطلب", "Order")}</th>
              <th scope="col">{t("تاريخ التسليم", "Delivered")}</th>
              <th scope="col" className="end">{t("المنتجات بعد الخصم", "Products after discount")}</th>
              <th scope="col" className="end">{t("النسبة", "Rate")}</th>
              <th scope="col" className="end">{t("العمولة", "Commission")}</th>
              <th scope="col">{t("تاريخ الاستحقاق", "Due date")}</th>
              <th scope="col">{t("الحالة", "Status")}</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((x) => {
              const on = pick && picks.has(x.n);
              return (
                <tr key={x.n} className={on ? "sel clk" : "clk"} onClick={rowOpen(x.n)}>
                  {pick && (
                    <td className="ck">
                      <input
                        type="checkbox"
                        checked={on}
                        disabled={!flaggable(x)}
                        aria-label={`${t("اعترض على الطلب ", "Object to order ")}#${x.n}`}
                        title={x.objected ? t("اعترضت على هذا الطلب من قبل", "You objected to this order before") : undefined}
                        onChange={(e) => toggle(x.n, e.target.checked)}
                      />
                    </td>
                  )}
                  <td>{orderBtn(x.n)}</td>
                  <td>{short(x.at)}</td>
                  <td className="b end">{jod(x.base)}</td>
                  <td className="end">
                    <bdi dir="ltr">{rateText(x.bp)}%</bdi>
                  </td>
                  <td className="b end">
                    {x.was !== undefined && (
                      <>
                        <s className="font-normal text-muted">{jod(x.was)}</s>{" "}
                      </>
                    )}
                    {jod(x.fee)}
                  </td>
                  <td>{x.state === "held" ? "—" : short(x.dueAt)}</td>
                  <td className="st">
                    <span className={`wl-pill ${x.state}`}>{stateWords(t, lang, x, now)}</span>
                    {on && <span className="wl-otag wl-obfade">{t("معترض عليه", "Disputed")}</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={pick ? 3 : 2}>{t("المجموع", "Total")}</td>
              <td className="b end">{jod(totals.sales)}</td>
              <td />
              <td className="b end">{jod(totals.all)}</td>
              <td colSpan={2} />
            </tr>
          </tfoot>
        </table>
      </div>
      {cut > 0 && (
        <p className="mt-3 text-xs font-medium text-muted">
          {lang === "ar"
            ? `لا يظهر هنا ${ordersText(cut, "ar")} من أوائل هذه الفترة لا عمولة باقية عليها، ولا هي في المجموع. كل طلب عليه عمولة لم تُدفع ظاهر في الجدول.`
            : `${ordersText(cut, "en")} from earlier in this period, with nothing left to pay, ${cut === 1 ? "isn't" : "aren't"} shown here or in the total. Every order with commission still to pay is in the table.`}
        </p>
      )}
    </>
  );

  const backLink = (
    <Link href="/wallet" className="wl-back">
      <span aria-hidden>{lang === "ar" ? "→" : "←"}</span> {t("المحفظة", "Wallet")}
    </Link>
  );
  const pageHead = (title: React.ReactNode, sub?: React.ReactNode) => (
    <div className="wl-head">
      <div>
        {/* PARITY: use PageHead */}
        <p className="wl-eyebrow">
          <WalletGlyph />
          {t("المحفظة", "Wallet")}
        </p>
        <h1 ref={head} tabIndex={-1} className="wl-title outline-none">
          {title}
        </h1>
        {sub && <div className="wl-sub">{sub}</div>}
      </div>
      {backLink}
    </div>
  );

  return (
    <div className="dash min-h-screen bg-page">
      <DashboardBar active="wallet" subtabs={[t("المحفظة", "Wallet")]} activeSub={0} />
      <main data-lang-fade className="wl mx-auto max-w-[1720px] space-y-6 px-5 py-8 md:px-10">
        {failed && !data && (
          <>
            {pageHead(t("اعترض على العمولة", "Question this commission"))}
            <p role="alert" className="rounded-xl bg-amber-500/15 px-4 py-3 text-sm font-medium text-amber-900">
              {t("تعذّر تحميل الحساب الآن.", "The math couldn't load right now.")}{" "}
              {onServer() && (
                <button type="button" className="font-bold underline underline-offset-2" onClick={() => void load()}>
                  {t("حاول مجددًا", "Try again")}
                </button>
              )}
            </p>
          </>
        )}
        {!data ? (
          !failed && <div className="wl-panel h-[420px] animate-pulse" aria-busy="true" />
        ) : showCase && latest ? (
          <>
            {pageHead(
              <>
                {t("اعتراض ", "Objection ")}
                <bdi dir="ltr">#{latest.n}</bdi>
              </>,
              /* plain grey under the title here, as the mock-up's case page (the amber pill is the Wallet strip's) */
              latest.status === "open" ? (
                <>
                  {t("اعتراض قيد المراجعة · ", "Objection under review · ")}
                  <bdi dir="ltr">#{latest.n}</bdi>
                </>
              ) : undefined,
            )}
            <CaseView t={t} c={latest} reviewDays={data.reviewDays} long={long} jod={jod} orderBtn={orderBtn} rowOpen={rowOpen} />
            {data.on && latest.status === "answered" && lines.some(flaggable) && (
              <div className="wl-oacts">
                <span />
                <button type="button" className="wl-ghost" onClick={() => setAnew(true)}>
                  {t("اعترض على العمولة", "Question this commission")}
                </button>
              </div>
            )}
          </>
        ) : !data.on ? (
          <>
            {pageHead(t("اعترض على العمولة", "Question this commission"))}
            <p className="wl-sub">{t("الاعتراض على العمولة متوقف الآن.", "Objections to the commission are off right now.")}</p>
          </>
        ) : (
          <>
            {pageHead(t("اعترض على العمولة", "Question this commission"))}
            <div className="wl-panel wl-ostepw">
              <Steps label={t("الخطوات", "Steps")} names={stepNames} at={step} word={(k) => t(`الخطوة ${k}`, `Step ${k}`)} />
            </div>

            {step === 1 && (
              <Fragment key="s1">
                <section className="wl-panel wl-ob wl-obfade" aria-labelledby={`${ids}-1`}>
                  <h2 id={`${ids}-1`}>{t("قبل أن تعترض، هذا كل ما حسبناه", "Before you object, here is everything we counted")}</h2>
                  {lines.length ? statement(false) : <p className="sub">{t("لا طلبات عليها عمولة الآن.", "No orders with commission right now.")}</p>}
                  <div className="wl-ounder">
                    <div className="wl-orate">
                      <h3>{t("من أين تأتي النسبة", "Where the rate comes from")}</h3>
                      <p>
                        {t(
                          rates.length > 1
                            ? "العمولة = نسبة كل طلب (في الجدول) من قيمة منتجاته بعد الخصم، في كل طلب مُسلَّم، بدون رسوم التوصيل. لا تُحسب الطلبات الملغاة أو المستردة."
                            : `العمولة = نسبة ‎${rate}٪ من قيمة المنتجات بعد الخصم في كل طلب مُسلَّم، بدون رسوم التوصيل. لا تُحسب الطلبات الملغاة أو المستردة.`,
                          rates.length > 1
                            ? "Commission = each order's own rate (in the table) of its products after discount, for each delivered order, without the delivery fee. Cancelled and refunded orders aren't counted."
                            : `Commission = ${rate}% of each delivered order's products after discount, without the delivery fee. Cancelled and refunded orders aren't counted.`,
                        )}
                      </p>
                      <p>
                        {t(
                          "النسبة من إعدادات بسطة لمتجرك وقت وصول الطلب، وتُحفظ فيه، فلا يغيّرها تعديل لاحق.",
                          "The rate comes from Bastah's settings for your store when the order comes in, and is saved on it, so a later change doesn't touch it.",
                        )}
                      </p>
                    </div>
                    <dl className="wl-osum">
                      <div>
                        <dt>{t("العمولة", "Commission")}</dt>
                        <dd>{jod(totals.all)}</dd>
                      </div>
                      <div>
                        <dt>{t("− مدفوع", "− Paid")}</dt>
                        <dd>{jod(totals.paid)}</dd>
                      </div>
                      {totals.held > 0 && (
                        <div>
                          <dt>{t("− معترض عليه", "− Disputed")}</dt>
                          <dd>{jod(totals.held)}</dd>
                        </div>
                      )}
                      <div className="due">
                        <dt>{t("مستحق", "Due")}</dt>
                        <dd>{jod(totals.due)}</dd>
                      </div>
                    </dl>
                  </div>
                </section>

                {s && (
                  <section className="wl-panel wl-ob wl-obfade" aria-labelledby={`${ids}-n`}>
                    <h2 id={`${ids}-n`}>{t("أرقامك", "Your numbers")}</h2>
                    <dl className="wl-okpis">
                      <div>
                        <dt>{t("طلبات مُسلَّمة", "Delivered orders")}</dt>
                        <dd>
                          <bdi dir="ltr">{s.delivered.toLocaleString("en-US")}</bdi>
                        </dd>
                      </div>
                      <div>
                        <dt>{t("مبيعات صفحة متجرك", "Sales through your store page")}</dt>
                        <dd>{jod(s.sales)}</dd>
                      </div>
                      <div>
                        <dt>{t("العمولة من المبيعات", "Commission of sales")}</dt>
                        <dd>
                          <bdi dir="ltr">{salesPercent(s.owed, s.sales)}</bdi>
                        </dd>
                      </div>
                      <div>
                        <dt>{t("عمولة مدفوعة", "Commission paid")}</dt>
                        <dd>{jod(s.paid)}</dd>
                      </div>
                      <div>
                        <dt>{t("مستحق الآن", "Due now")}</dt>
                        <dd>{jod(s.due)}</dd>
                      </div>
                    </dl>
                  </section>
                )}

                <div className="wl-oacts">
                  <span />
                  <div className="two">
                    {canObject && (
                      <button type="button" className="wl-ghost" onClick={() => goStep(2)}>
                        {t("ما زلت أعترض", "I still object")}
                      </button>
                    )}
                    {/* back to the Wallet, where the pay pop-up opens (when something is due and no receipt is waiting) */}
                    <Link href={totals.due > 0 ? "/wallet?pay=1" : "/wallet"} className="wl-obtn">
                      {t("الأرقام صحيحة، سأدفع", "The numbers are right, I'll pay")}
                    </Link>
                  </div>
                </div>
              </Fragment>
            )}

            {step === 2 && (
              <Fragment key="s2">
                <section className="wl-panel wl-ob wl-obfade" aria-labelledby={`${ids}-2`}>
                  <h2 id={`${ids}-2`}>{t("حدّد ما تعترض عليه", "Mark what you object to")}</h2>
                  {statement(true)}
                  {flagged.length === 0 ? (
                    <p className={`wl-ohint${tried ? " bad" : ""}`} role={tried ? "alert" : undefined}>
                      {t("اختر من الجدول الطلبات التي تعترض عليها، طلبًا واحدًا على الأقل.", "Choose the orders you object to in the table, at least one.")}
                    </p>
                  ) : (
                    <div className="wl-owhy">
                      {flagged.map((x) => {
                        const p = picks.get(x.n) as Pick;
                        const bad = tried && (!p.reason || (p.reason === "wrong_amount" && !claimOk(p.claimed)));
                        return (
                          <div key={x.n} className={`wl-owrow${bad ? " bad" : ""}`}>
                            <span className="wn">
                              <b dir="ltr">#{x.n}</b>
                              <span>{jod(x.fee)}</span>
                            </span>
                            <label className="wf">
                              <span>{t("السبب", "Reason")}</span>
                              <select className="wl-ofield" value={p.reason} onChange={(e) => setPick(x.n, { reason: e.target.value as ObjectionReason | "" })}>
                                <option value="">{t("اختر السبب", "Choose a reason")}</option>
                                {OBJECTION_REASONS.map((r) => (
                                  <option key={r} value={r}>
                                    {reasonWords(t, r)}
                                  </option>
                                ))}
                              </select>
                            </label>
                            {p.reason === "wrong_amount" && (
                              <label className="wf">
                                <span>{t("المبلغ الصحيح برأيك", "The right amount, in your view")}</span>
                                <span className="amt">
                                  <input
                                    className="wl-ofield"
                                    inputMode="decimal"
                                    dir="ltr"
                                    maxLength={11}
                                    value={p.claimed}
                                    onChange={(e) => setPick(x.n, { claimed: e.target.value.replace(/[^\d.,٫٠-٩]/g, "") })}
                                  />
                                  <small>{t("د.أ", "JOD")}</small>
                                </span>
                              </label>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <div className="wl-omore">
                    <div>
                      <label className="wl-olbl" htmlFor={`${ids}-note`}>
                        {t("اشرح لنا", "Tell us more")}
                      </label>
                      <div className="wl-otaw">
                        <textarea id={`${ids}-note`} className="wl-ta" maxLength={OBJECTION_NOTE_MAX} dir="auto" required aria-invalid={tried && !note.trim()} value={note} onChange={(e) => (setError(""), setNote(e.target.value))} />
                        <small dir="ltr">
                          {note.length}/{OBJECTION_NOTE_MAX}
                        </small>
                      </div>
                    </div>
                    <div>
                      <span className="wl-olbl">{t("أرفق إثباتًا", "Attach proof")}</span>
                      {file ? (
                        <div className="wl-chip">
                          {url ? <img src={url} alt="" /> : <span className="wl-pdf">PDF</span>}
                          <span>
                            <bdi>{file.name}</bdi>
                            <small>{t("أرفق إثباتًا", "Attach proof")}</small>
                          </span>
                          <button type="button" className="wl-hb" aria-label={t("إزالة الملف", "Remove the file")} onClick={() => (setFile(null), setUrl(""))}>
                            <Line d={X_PATH} size={13} />
                          </button>
                        </div>
                      ) : (
                        <label
                          className={`wl-drop sm${over ? " over" : ""}`}
                          onDragOver={(e) => (e.preventDefault(), setOver(true))}
                          onDragLeave={() => setOver(false)}
                          onDrop={(e) => {
                            e.preventDefault();
                            setOver(false);
                            takeFile(e.dataTransfer.files?.[0]);
                          }}
                        >
                          <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" onChange={(e) => takeFile(e.target.files?.[0])} />
                          <Line d="M12 15V4M7.5 8.5L12 4l4.5 4.5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" size={22} width={1.6} />
                          <span>
                            <b>
                              {t("أرفق إثباتًا", "Attach proof")} <small>{t("(اختياري)", "(optional)")}</small>
                            </b>
                            <small>{t("صورة أو PDF حتى 5 MB، أو اسحبه إلى هنا", "An image or a PDF up to 5 MB, or drop it here")}</small>
                          </span>
                          <span className="browse" aria-hidden>
                            {t("تصفّح", "Browse")}
                          </span>
                        </label>
                      )}
                    </div>
                  </div>
                  {error && (
                    <p className="wl-err" role="alert">
                      {error}
                    </p>
                  )}
                  <p className="wl-olive" aria-live="polite">
                    {flagged.length ? objecting(flagged.length, flaggedAmount) : ""}
                  </p>
                </section>
                <div className="wl-oacts">
                  <button type="button" className="wl-ghost" onClick={() => goStep(1)}>
                    {t("رجوع", "Back")}
                  </button>
                  <button type="button" className="wl-obtn" onClick={next2}>
                    {t("التالي", "Next")}
                  </button>
                </div>
              </Fragment>
            )}

            {step === 3 && (
              <Fragment key="s3">
                <section className="wl-panel wl-ob wl-obfade" aria-labelledby={`${ids}-3`}>
                  <h2 id={`${ids}-3`}>{t("قبل أن ترفع اعتراضك", "Before you raise it")}</h2>
                  <div className="wl-otw">
                    <table className="wl-ot sm">
                      <thead>
                        <tr>
                          <th scope="col">{t("رقم الطلب", "Order")}</th>
                          <th scope="col">{t("السبب", "Reason")}</th>
                          <th scope="col" className="end">{t("المبلغ الصحيح برأيك", "The right amount, in your view")}</th>
                          <th scope="col" className="end">{t("العمولة", "Commission")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {flagged.map((x) => {
                          const p = picks.get(x.n) as Pick;
                          return (
                            <tr key={x.n} className="clk" onClick={rowOpen(x.n)}>
                              <td className="b">{orderBtn(x.n)}</td>
                              <td>{p.reason ? reasonWords(t, p.reason) : ""}</td>
                              <td className="b end">{p.reason === "wrong_amount" ? jod(claimNum(p.claimed)) : "—"}</td>
                              <td className="b end">{jod(x.fee)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {note.trim() && (
                    <p className="wl-onote" dir="auto">
                      {note.trim()}
                    </p>
                  )}
                  {file && (
                    <p className="wl-ofile">
                      {t("إثبات: ", "Proof: ")}
                      <bdi>{file.name}</bdi>
                    </p>
                  )}
                  <ul className="wl-acks">
                    {acksText.map((a, i) => (
                      <li key={i}>
                        <label className={needAcks && !acks[i] ? "need" : undefined}>
                          <input type="checkbox" checked={acks[i]} disabled={confirming} onChange={(e) => setAcks((o) => o.map((v, k) => (k === i ? e.target.checked : v)))} />
                          <span>{a}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                  {error && (
                    <p className="wl-err" role="alert">
                      {error}
                    </p>
                  )}
                  {confirming ? (
                    <div className="wl-confirm wl-obfade" role="group" aria-labelledby={`${ids}-c`}>
                      <p id={`${ids}-c`}>
                        <b>{t("ارفع الاعتراض؟", "Raise the objection?")}</b> {objecting(flagged.length, flaggedAmount)}
                      </p>
                      <div className="two">
                        <button
                          type="button"
                          className="wl-ghost"
                          disabled={send.state === "loading" || send.state === "success"}
                          onClick={() => {
                            setConfirming(false);
                            /* back to «ارفع الاعتراض», where he was */
                            requestAnimationFrame(() => raiseBtn.current?.focus({ preventScroll: true }));
                          }}
                        >
                          {t("إلغاء", "Cancel")}
                        </button>
                        <StatefulButton
                          type="button"
                          className="wl-obtn"
                          state={send.state}
                          loadingText={t("جارٍ الرفع", "Raising")}
                          successText={t("رُفع", "Raised")}
                          autoFocus
                          disabled={tour}
                          title={tour ? demoOffText(lang) : undefined}
                          onClick={() => void raise()}
                        >
                          {t("تأكيد", "Confirm")}
                        </StatefulButton>
                      </div>
                    </div>
                  ) : (
                    <div className="wl-oraise">
                      <button
                        ref={raiseBtn}
                        type="button"
                        className="wl-obtn"
                        aria-disabled={!allAcked}
                        aria-describedby={allAcked ? undefined : `${ids}-need`}
                        onClick={() => {
                          if (!allAcked) return setNeedAcks(true);
                          setError("");
                          setNeedAcks(false);
                          setConfirming(true);
                        }}
                      >
                        {t("ارفع الاعتراض", "Raise the objection")}
                      </button>
                      {!allAcked && <small id={`${ids}-need`}>{t("أكّد العبارات الأربع أولًا.", "Confirm the four statements first.")}</small>}
                    </div>
                  )}
                </section>
                <div className="wl-oacts">
                  <button type="button" className="wl-ghost" disabled={send.state === "loading"} onClick={() => goStep(2)}>
                    {t("رجوع", "Back")}
                  </button>
                  <span />
                </div>
              </Fragment>
            )}
          </>
        )}
      </main>
      {/* in .wl for the Wallet's colours (its status pills), as the toast below */}
      {peek && (
        <div className="wl">
          {peek.state === "ready" && seen.current.get(peek.n) ? (
            /* the Orders page's own panel, read-only (no move, no invoice), with this order's commission under its delivery */
            <OrderPanel row={seen.current.get(peek.n) as StoreOrderRow} lang={lang} onClose={closeOrder} below={feeRow(peek.n)} extras={feeBox(peek.n, seen.current.get(peek.n) as StoreOrderRow)} />
          ) : (
            <Drawer label={`${boardCopy[lang].order} #${peek.n}`} onClose={closeOrder}>
              <header>
                <span className="ob-av" aria-hidden>
                  #
                </span>
                <b>
                  {boardCopy[lang].order} <bdi dir="ltr">#{peek.n}</bdi>
                </b>
                <span className="flex-1" />
                <button type="button" className="ob-x" onClick={closeOrder} aria-label={boardCopy[lang].close} data-autofocus>
                  {xIcon}
                </button>
              </header>
              <div className="body">
                {peek.state === "failed" ? (
                  <p role="alert" className="rounded-xl bg-amber-500/15 px-4 py-3 text-sm font-medium text-amber-900">
                    {t("تعذّر فتح الطلب الآن.", "The order couldn't open right now.")}{" "}
                    {onServer() && (
                      <button type="button" className="font-bold underline underline-offset-2" onClick={() => void openOrder(peek.n)}>
                        {t("حاول مجددًا", "Try again")}
                      </button>
                    )}
                  </p>
                ) : (
                  <div className="grid gap-3" aria-busy="true">
                    <Skeleton className="h-16" />
                    <Skeleton className="h-11" />
                    <Skeleton className="h-11" />
                    <Skeleton className="h-28" />
                  </div>
                )}
              </div>
            </Drawer>
          )}
        </div>
      )}
      {/* PARITY: use Toast */}
      <WalletToast msg={toast} />
    </div>
  );
}

const Tick = ({ size = 13 }: { size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden>
    <path d="M5 12.5l4.2 4L19 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** The steps (and the case's track): a big numbered circle each, joined by a line that fills in up to where he is (a
    gentle sweep when he moves on), the name under it. Done: Dark with a tick; now: brand Lavender with a soft ring;
    still to come: soft. `at` is the current step (1-based); past the last one, every step is done and the last is the
    current. `word`: the small "Step 1" over each name (the steps on top; the case's track has none). */
function Steps({ label, names, at, word, small = false }: { label: string; names: string[]; at: number; word?: (k: number) => string; small?: boolean }) {
  const last = Math.min(at, names.length);
  return (
    <ol className={`wl-steps${small ? " sm" : ""}`} aria-label={label} style={{ "--k": names.length } as React.CSSProperties}>
      {names.map((name, i) => {
        const st = i + 1 < at ? "done" : i + 1 === at ? "cur" : "";
        return (
          <li key={name} className={st} aria-current={i + 1 === last ? "step" : undefined}>
            <span className="n" aria-hidden>
              {st === "done" ? <Tick size={small ? 15 : 18} /> : i + 1}
            </span>
            <span className="l">
              {word && <small>{word(i + 1)}</small>}
              <b>{name}</b>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/* ---------- «اعتراض #N»: the case page ---------- */
function CaseView({ t, c, reviewDays, long, jod, orderBtn, rowOpen }: {
  t: T; c: ObjectionCase; reviewDays: number; long: (ms: number) => string; jod: (n: number) => React.ReactNode;
  /* an order's number and its row: both open its details */
  orderBtn: (n: number) => React.ReactNode; rowOpen: (n: number) => (e: React.MouseEvent) => void;
}) {
  const answered = c.status === "answered";
  const steps = [t("استلمنا اعتراضك", "We got your objection"), t("قيد المراجعة", "Under review"), t("الرد", "Answer")];
  return (
    <section className="wl-panel wl-ob wl-obfade">
      <div className="wl-ocase">
        <dl className="wl-ofacts">
          <div>
            <dt>{t("التاريخ", "Date")}</dt>
            <dd>{long(c.at)}</dd>
          </div>
          <div>
            <dt>{t("الطلبات", "Orders")}</dt>
            <dd>
              <bdi dir="ltr">{c.lines.map((l) => `#${l.n}`).join(", ")}</bdi>
            </dd>
          </div>
          <div>
            <dt>{t("المبلغ", "Amount")}</dt>
            <dd>{jod(c.amount)}</dd>
          </div>
        </dl>
        {/* answered: every step done, «الرد» the current one; open: received done, «قيد المراجعة» now */}
        <Steps small label={t("حالة الاعتراض", "Where your objection stands")} names={steps} at={answered ? steps.length + 1 : 2} />
      </div>
      {answered ? (
        c.answer && (
          <p className="wl-onote">
            <b>{t("رد فريق بسطة", "Bastah's answer")}</b>
            <br />
            <bdi>{c.answer}</bdi>
          </p>
        )
      ) : (
        <p className="wl-osla">
          {t(
            `يردّ فريق بسطة عادةً خلال ${workDays(reviewDays, "ar")}. ستصلك النتيجة في الإشعارات وهنا.`,
            `Bastah's team usually answers within ${workDays(reviewDays, "en")}. You'll get the result in your notifications and here.`,
          )}
        </p>
      )}
      <div className="wl-otw">
        <table className="wl-ot sm">
          <thead>
            <tr>
              <th scope="col">{t("رقم الطلب", "Order")}</th>
              <th scope="col">{t("السبب", "Reason")}</th>
              <th scope="col" className="end">{t("المبلغ الصحيح برأيك", "The right amount, in your view")}</th>
              <th scope="col" className="end">{t("حساب بسطة", "Bastah's count")}</th>
              <th scope="col">{t("النتيجة", "Outcome")}</th>
            </tr>
          </thead>
          <tbody>
            {c.lines.map((l) => (
              <tr key={l.n} className="clk" onClick={rowOpen(l.n)}>
                <td className="b">{orderBtn(l.n)}</td>
                <td>{reasonWords(t, l.reason)}</td>
                <td className="b end">{l.reason === "wrong_amount" && l.claimed !== null ? jod(l.claimed) : "—"}</td>
                <td className="b end">{jod(l.fee)}</td>
                <td>
                  {!l.decision ? (
                    <span className="wl-pill held">{t("قيد المراجعة", "Under review")}</span>
                  ) : (
                    <span className={`wl-pill ${l.decision === "keep" ? "late" : "paid"}`}>
                      {l.decision === "waive" ? (
                        t("أُلغيت العمولة", "Commission waived")
                      ) : l.decision === "correct" ? (
                        <>
                          {t("صُحّح المبلغ إلى ", "Corrected to ")}
                          {jod(l.corrected ?? 0)}
                        </>
                      ) : (
                        t("تبقى كما هي", "Kept as it is")
                      )}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {c.note && (
        <p className="wl-onote" dir="auto">
          {c.note}
        </p>
      )}
      {c.file && (
        <p className="wl-ofile">
          {t("إثبات: ", "Proof: ")}
          <bdi>{c.file}</bdi>
        </p>
      )}
    </section>
  );
}
