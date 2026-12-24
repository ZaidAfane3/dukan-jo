"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { brandName, content, type Lang } from "./content";
import { arCount, spanText } from "./arCount";
import { DashboardBar } from "./DashboardBar";
import { demoActive, demoOff, demoOffText } from "./demoSandbox";
import { merchantCall, onServer } from "./merchantApi";
import { usePageTitle } from "./pageTitle";
import { SITE_HOST } from "./siteAddress";
import { usePrefs } from "./Prefs";
import { usePlan } from "./planClient";
import { PlanLock } from "./PlanLock";
import { useLeaveGuard } from "./leaveGuard";
import { StatefulButton } from "./StatefulButton";
import { useSaid, useSending } from "./useSending";
import { whyRefused } from "./whyRefused";
import { CART_REMINDER_DEFAULTS } from "./diwan/platformSettings";
import type { StoreLanguage } from "./storeEnglish";
import { CART_AUTO_DEFAULT, CART_MESSAGE_MAX, cartSteps, cartTextTooLong, cleanCartText, FIRST_HOURS, fitCartAuto, laterHours, type CartAuto } from "./cartReminderRules";
import { storeToday } from "./jordanTime";
import { roundFils } from "./moneyText";

/* Marketing > Automatic reminders (owner, 16 Dec 2026: «make it تذكيرات تلقائية, not one button that sends to all, so it
   limits spam; he chooses the time and what to include, and show him what the automatic reminder email looks like»).
   The merchant turns his store's reminders of abandoned carts on (off for a new store), picks when each of the (at most
   three) reminders goes and what is in it, and sees beside the form the very email his customer gets: drawn by the
   server from the same code that sends it (POST /api/abandoned-carts/auto/preview), with a sample cart of his own
   products, in Arabic or English, on a computer's width or a phone's. The choices and their rules:
   components/cartReminderRules.ts; the sending: server/storeCarts.ts. Diwan's switch and limits (platform setting
   cart_reminders) decide how many steps he can pick and their least gap. */

type Limits = { on: boolean; max: number; gapHours: number };
type Coupon = { id: string; code: string; name: string };

const words = {
  en: {
    title: "Automatic reminders",
    eyebrow: "Marketing",
    h1: ["Automatic ", "reminders"],
    sub: "When a customer leaves a cart, Bastah emails him a reminder by itself, at the time you choose, with what you choose.",
    turnOn: "Automatic reminders",
    onHint: "On: each cart a customer leaves after typing his email gets your reminders by themselves. Only carts left after you turn them on.",
    offHint: "Off: no reminder goes out. Turn them on and save.",
    diwanOff: "Bastah has paused automatic reminders for every store for now: none goes out until they're back. You can still set yours up.",
    when: "When it goes",
    first: "First reminder (after the customer leaves his cart)",
    second: "Second reminder (after the first)",
    third: "Third reminder (after the second)",
    none: "None",
    hours: (n: number) => (n === 1 ? "1 hour" : `${n} hours`),
    days: (n: number) => (n === 1 ? "1 day" : `${n} days`),
    whenNote: (max: number, gap: number) => `A cart gets at most ${max === 1 ? "1 reminder" : `${max} reminders`}, at least ${gap === 24 ? "a day" : `${gap} hours`} apart. They stop once the customer orders or empties his cart.`,
    what: "What's in it",
    items: "The cart's products, with their pictures and prices",
    message: "A short message from you",
    messageHint: "Plain text, on top of the email.",
    messageHintBoth: "Plain text, on top of the email. Each customer gets the one in the language he shopped in. If you leave one box empty, customers in that language get the message in the other box.",
    messageAr: "In Arabic",
    messageEn: "In English",
    messagePhAr: "مثال: اخترنا لك أجمل ما عندنا، وما زالت سلتك محفوظة.",
    messagePhEn: "For example: We kept your cart for you. Come back and finish your order.",
    tooLong: `Up to ${CART_MESSAGE_MAX} characters.`,
    code: "Discount code",
    noCode: "No discount code",
    noCodes: "You have no discount code that is on right now.",
    makeCode: "Make one in Discounts",
    codeGone: "The code you picked is no longer on: the email goes without it until you pick another.",
    button: "The «Complete your order» button back to the cart",
    always: "Always",
    save: "Save",
    saveFail: "Couldn't save. Check your connection and try again.",
    problems: {
      first: "Pick when the first reminder goes.",
      second: "Pick a time for the second reminder.",
      third: "Pick a time for the third reminder, after a second one.",
      text: `Your message can be up to ${CART_MESSAGE_MAX} characters.`,
      coupon: "That discount code can't be used now. Pick another.",
      plan: "Your plan doesn't have automatic reminders, so they can't be turned on. Upgrade your plan first.",
    } as Record<string, string>,
    suspended: "Your store is suspended, so nothing can be saved.",
    loadFail: "Your reminders couldn't load. Check your connection and try again.",
    retry: "Try again",
    preview: "What your customer receives",
    previewLang: "Email language",
    desktop: "Computer",
    phone: "Phone",
    from: "From",
    subject: "Subject",
    previewNote: "A sample cart from your first products. The real email shows each customer's own cart.",
    previewFail: "The preview couldn't load. Check your connection.",
    oneLang: (l: "ar" | "en"): string => (l === "ar" ? "Your store is in Arabic only, so every customer gets the Arabic email." : "Your store is in English only, so every customer gets the English email."),
    email: "Reminders go by email only, to customers who typed their email at checkout. WhatsApp is coming soon.",
  },
  ar: {
    title: "التذكيرات التلقائية",
    eyebrow: "التسويق",
    h1: ["التذكيرات ", "التلقائية"],
    sub: "حين يترك العميل سلته، تُرسل له بسطة تذكيرًا بالبريد وحدها، في الوقت الذي تختاره وبالمحتوى الذي تختاره.",
    turnOn: "التذكيرات التلقائية",
    onHint: "مفعّلة: كل سلة يتركها عميل بعد أن يكتب بريده تصلها تذكيراتك وحدها. فقط السلات التي تُترك بعد تشغيلها.",
    offHint: "متوقفة: لا يُرسل أي تذكير. شغّلها واحفظ.",
    diwanOff: "أوقفت بسطة التذكيرات التلقائية لكل المتاجر مؤقتًا: لن يُرسل أي تذكير حتى تعود. يمكنك تجهيز تذكيراتك الآن.",
    when: "متى يُرسل",
    first: "التذكير الأول (بعد أن يترك العميل سلته)",
    second: "التذكير الثاني (بعد الأول)",
    third: "التذكير الثالث (بعد الثاني)",
    none: "بدون",
    hours: (n: number) => spanText(n, "hour", "ar"),
    days: (n: number) => spanText(n, "day", "ar"),
    whenNote: (max: number, gap: number) =>
      `تحصل السلة على ${arCount(max, { one: "تذكير واحد", two: "تذكيرين", few: "تذكيرات", many: "تذكيرًا" })} كحد أقصى، بين كل تذكيرين ${gap === 24 ? "يوم" : spanText(gap, "hour", "ar", { subject: true })} على الأقل. وتتوقف حين يكمل العميل طلبه أو يفرغ سلته.`,
    what: "ماذا تتضمن الرسالة",
    items: "منتجات السلة مع صورها وأسعارها",
    message: "رسالة قصيرة منك",
    messageHint: "نص عادي في أعلى الرسالة.",
    messageHintBoth: "نص عادي في أعلى الرسالة. يصل كل عميل النص بلغة تسوّقه. إن تركت أحد المربعين فارغًا، يصل عملاء تلك اللغة النص المكتوب في المربع الآخر.",
    messageAr: "بالعربية",
    messageEn: "بالإنجليزية",
    messagePhAr: "مثال: اخترنا لك أجمل ما عندنا، وما زالت سلتك محفوظة.",
    messagePhEn: "For example: We kept your cart for you. Come back and finish your order.",
    tooLong: `حتى ${CART_MESSAGE_MAX} حرف.`,
    code: "كود خصم",
    noCode: "بدون كود خصم",
    noCodes: "لا يوجد لديك كود خصم فعّال الآن.",
    makeCode: "أنشئ كودًا من الخصومات",
    codeGone: "الكود الذي اخترته لم يعد فعّالًا: تُرسل الرسالة بدونه حتى تختار غيره.",
    button: "زر «أكمل طلبك» الذي يعيد العميل إلى سلته",
    always: "دائمًا",
    save: "حفظ",
    saveFail: "تعذّر الحفظ. تحقّق من اتصالك وحاول مجددًا.",
    problems: {
      first: "اختر موعد التذكير الأول.",
      second: "اختر موعد التذكير الثاني.",
      third: "اختر موعد التذكير الثالث بعد تذكير ثانٍ.",
      text: `يمكن أن تصل رسالتك إلى ${CART_MESSAGE_MAX} حرف.`,
      coupon: "لا يمكن استخدام كود الخصم هذا الآن. اختر غيره.",
      plan: "باقتك لا تشمل التذكيرات التلقائية، فلا يمكن تشغيلها. رقِّ باقتك أولًا.",
    } as Record<string, string>,
    suspended: "متجرك موقوف، فلا يمكن حفظ شيء.",
    loadFail: "تعذّر تحميل تذكيراتك. تحقّق من اتصالك وحاول مجددًا.",
    retry: "حاول مجددًا",
    preview: "هكذا تصل الرسالة إلى عميلك",
    previewLang: "لغة الرسالة",
    desktop: "الحاسوب",
    phone: "الجوال",
    from: "من",
    subject: "الموضوع",
    previewNote: "سلة تجريبية من أول منتجاتك. الرسالة الحقيقية تعرض سلة كل عميل.",
    previewFail: "تعذّر تحميل المعاينة. تحقّق من اتصالك.",
    oneLang: (l: "ar" | "en"): string => (l === "ar" ? "متجرك بالعربية فقط، فيصل كل العملاء الرسالة بالعربية." : "متجرك بالإنجليزية فقط، فيصل كل العملاء الرسالة بالإنجليزية."),
    email: "التذكير بالبريد الإلكتروني فقط، للعملاء الذين كتبوا بريدهم عند الدفع. التذكير عبر واتساب قريبًا.",
  },
};
type Words = (typeof words)["en"];

/* the page's two-tone icons (the icon rule: a Dark line over one Lavender-tint shape) */
const BELL = {
  tint: "M12 3C14.7614 3 17 5.23858 17 8C17 13 19 14 19 15C19 15.5523 18.5523 16 18 16H6C5.44772 16 5 15.5523 5 15C5 14 7 13 7 8C7 5.23858 9.23858 3 12 3Z",
  d: "M12 3C14.7614 3 17 5.23858 17 8C17 13 19 14 19 15C19 15.5523 18.5523 16 18 16H6C5.44772 16 5 15.5523 5 15C5 14 7 13 7 8C7 5.23858 9.23858 3 12 3ZM10.2679 20C10.6252 20.6188 11.2855 21 12 21C12.7145 21 13.3748 20.6188 13.7321 20M21 8C21 6.22 20.4722 4.48 19.4833 3M3 8C3 6.22 3.5278 4.48 4.5167 3",
};
const INFO = { tint: "M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2Z", d: "M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2ZM12 12V16M12 8V8.01" };
function Icon2({ i, size = 18 }: { i: { tint: string; d: string }; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="var(--icon-line)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
      <path d={i.tint} fill="var(--icon-tint)" stroke="none" />
      <path d={i.d} />
    </svg>
  );
}

/* a switch, as the other marketing pages draw it (CustomerEmails): Lavender track when on, white knob */
function Switch({ on, onChange, label, disabled }: { on: boolean; onChange?: () => void; label: string; disabled?: boolean }) {
  return (
    <label className={`inline-flex shrink-0 items-center ${disabled ? "cursor-not-allowed opacity-70" : "cursor-pointer"}`}>
      <input type="checkbox" role="switch" checked={on} disabled={disabled} onChange={() => onChange?.()} className="peer sr-only" aria-label={label} />
      <span aria-hidden className="relative h-[22px] w-[46px] rounded-full border border-control bg-dk-line transition-colors duration-300 peer-checked:border-transparent peer-checked:bg-ink peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary peer-checked:[&>span]:translate-x-4 rtl:peer-checked:[&>span]:-translate-x-4">
        <span className="absolute start-[1px] top-[1px] h-[18px] w-[26px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,.25)] transition-transform duration-[350ms] ease-[cubic-bezier(.34,1.56,.64,1)]" />
      </span>
    </label>
  );
}

/* a row of choices, one picked (a radio group drawn as chips) */
function Chips({ label, value, options, onPick, disabled }: { label: string; value: number; options: { v: number; name: string }[]; onPick: (v: number) => void; disabled?: boolean }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.v}
          type="button"
          role="radio"
          aria-checked={value === o.v}
          disabled={disabled}
          onClick={() => onPick(o.v)}
          className={`h-9 rounded-full border px-3.5 text-[13px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${value === o.v ? "border-transparent bg-ink text-onink" : "border-control bg-card text-fg hover:border-fg"}`}
        >
          <span dir="auto">{o.name}</span>
        </button>
      ))}
    </div>
  );
}

const same = (a: CartAuto, b: CartAuto) => JSON.stringify(a) === JSON.stringify(b);

export function CartAutoReminders() {
  const { lang } = usePrefs();
  const t = words[lang];
  const m = content[lang].marketing;
  usePageTitle(`${brandName(lang)} | ${t.title}`);

  const [live, setLive] = useState(false);
  const [tour, setTour] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [v, setV] = useState<CartAuto>(CART_AUTO_DEFAULT);
  const [saved, setSaved] = useState<CartAuto>(CART_AUTO_DEFAULT);
  const [limits, setLimits] = useState<Limits>({ on: CART_REMINDER_DEFAULTS.on, max: CART_REMINDER_DEFAULTS.max, gapHours: CART_REMINDER_DEFAULTS.gapHours });
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  /* the languages his store is in (server/storeEnglish.ts): the message is asked in those only */
  const [languages, setLanguages] = useState<StoreLanguage>("both");
  const [problem, setProblem] = useSaid(v);
  /* his plan has no automatic reminders (the server says) */
  const [locked, setLocked] = useState(false);
  const plan = usePlan();
  const saving = useSending();

  const read = useCallback(async () => {
    setFailed(false);
    const r = await merchantCall("/api/abandoned-carts/auto", "GET");
    if (r?.status === 200 && r.data.result === "ok" && r.data.settings) {
      const l = r.data.limits as Limits;
      /* his steps as Diwan allows them now (a step past Diwan's most has no picker on this page): what a save keeps */
      const s = fitCartAuto(r.data.settings as CartAuto, l);
      setV(s);
      setSaved(s);
      setLimits(l);
      setLocked(r.data.locked === true);
      setCoupons(Array.isArray(r.data.coupons) ? (r.data.coupons as Coupon[]) : []);
      setLanguages(r.data.languages === "ar" || r.data.languages === "en" ? r.data.languages : "both");
      setReady(true);
    } else setFailed(true);
  }, []);
  useEffect(() => {
    if (demoActive()) {
      /* the tour store's reminders are on, with a short message and its welcome code (its code discounts, as kept) */
      let list: Coupon[] = [];
      try {
        const raw: unknown = JSON.parse(localStorage.getItem("seen-coupons") ?? "[]");
        /* the ones a customer can use today: on, with a code, started and not ended */
        const today = storeToday();
        const now = (c: Record<string, unknown>) => (typeof c.start !== "string" || !c.start || c.start <= today) && (typeof c.end !== "string" || !c.end || c.end >= today);
        if (Array.isArray(raw)) list = raw.flatMap((c) => (c && typeof c === "object" && c.active === true && typeof c.code === "string" && c.code && typeof c.id === "string" && now(c) ? [{ id: c.id as string, code: c.code as string, name: typeof c.name === "string" ? c.name : "" }] : []));
      } catch {
        /* no codes to offer */
      }
      const tourAuto: CartAuto = {
        ...CART_AUTO_DEFAULT,
        on: true,
        message: true,
        text: { ar: "نسيت شيئًا جميلًا في سلتك! أكمل طلبك قبل أن تنفد الكمية.", en: "You left something lovely in your cart! Finish your order before it sells out." },
        coupon: list[0]?.id ?? "",
      };
      setCoupons(list);
      setV(tourAuto);
      setSaved(tourAuto);
      setTour(true);
      setReady(true);
      return;
    }
    const on = onServer();
    setLive(on);
    if (on) void read();
    else setReady(true);
  }, [read]);

  const set = (patch: Partial<CartAuto>) => {
    setV((x) => ({ ...x, ...patch }));
    /* a save on its way goes on: the next one waits for its answer */
    if (saving.state !== "loading") saving.reset();
  };
  const later = laterHours(limits.gapHours);
  const long = cartTextTooLong(cleanCartText(v.text));
  const codeGone = !!v.coupon && ready && live && !coupons.some((c) => c.id === v.coupon);
  const dirty = !same(v, saved);
  useLeaveGuard(live && dirty);

  const save = async () => {
    if (!live || long.length) return;
    const sent = v;
    setProblem("");
    const r = await saving.send(() => merchantCall("/api/abandoned-carts/auto", "PUT", sent), (x) => x?.status === 200 && !!x.data.settings);
    if (r === undefined) return;
    if (r?.status === 200 && r.data.settings) {
      const s = r.data.settings as CartAuto;
      /* what he changed while it was saving stays (and the page shows it unsaved); otherwise the saved settings show */
      setV((cur) => (same(cur, sent) ? s : cur));
      setSaved(s);
      return;
    }
    if (r?.status === 400) return setProblem(t.problems[String(r.data.problem)] ?? t.saveFail);
    if (r?.status === 423) return setProblem(t.suspended);
    if (r?.status === 403 && r.data.result === "plan") {
      setLocked(true);
      return setProblem(t.problems.plan);
    }
    setProblem(whyRefused(lang, r) || t.saveFail);
  };

  const box = "rounded-[18px] border border-dk-line bg-card p-5";
  const steps = cartSteps(v, limits);

  return (
    <div className="dash min-h-screen bg-page">
      <DashboardBar active="marketing" subtabs={m.tabs} subHrefs={["/marketing/abandoned-carts", "/marketing/reminders"]} activeSub={1} />

      <main data-lang-fade className="mx-auto max-w-[1720px] px-5 py-8 md:px-10">
        {/* the heading, as the other marketing pages draw it (PARITY: use PageHead) */}
        <span className="inline-flex items-center gap-2 rounded-full bg-dk-tint px-3.5 py-[7px] text-[12.5px] font-semibold leading-none text-dk-brand-ink">
          <Icon2 i={BELL} size={15} />
          {t.eyebrow}
        </span>
        <div className="mb-[22px] mt-2.5">
          <h1 className="text-[32px] font-bold leading-[1.2]">
            {t.h1[0]}
            <span className={`text-primary ${lang === "ar" ? "text-[1.12em] [font-family:var(--font-ruqaa),var(--font-sans)]" : "italic [font-family:var(--font-lp-calli),Georgia,serif]"}`}>{t.h1[1]}</span>
          </h1>
          <p className="mt-1.5 max-w-[620px] text-muted">{t.sub}</p>
        </div>

        {/* not in his plan: none goes out; he can still change them or turn them off, not on (server/storeCarts.ts) */}
        {locked && (
          <PlanLock
            lang={lang}
            feature="cartReminders"
            plan={plan?.from.cartReminders ?? null}
            text={lang === "ar" ? "لا يُرسل أي تذكير الآن. ما اخترته هنا محفوظ ويعود كما هو مع الترقية." : "No reminder goes out for now. What you chose here is kept and comes back as it is when you upgrade."}
            className="mb-5"
          />
        )}
        {failed ? (
          <div className={`${box} text-center`}>
            <p className="text-sm text-muted">{t.loadFail}</p>
            <button type="button" onClick={() => void read()} className="mt-3 inline-flex h-10 items-center rounded-full border border-control px-4 text-sm font-semibold hover:border-fg">{t.retry}</button>
          </div>
        ) : !ready ? (
          <div aria-busy="true" className="grid gap-5 lg:grid-cols-2">
            <div className="h-[560px] animate-pulse rounded-[18px] bg-dk-soft motion-reduce:animate-none" />
            <div className="h-[560px] animate-pulse rounded-[18px] bg-dk-soft motion-reduce:animate-none" />
          </div>
        ) : (
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
              className="space-y-5"
            >
              {!limits.on && (
                <p role="status" className="flex items-start gap-2.5 rounded-xl bg-dk-warn-tint px-4 py-3 text-[13px] leading-relaxed text-fg">
                  <span className="mt-0.5"><Icon2 i={INFO} /></span>
                  {t.diwanOff}
                </p>
              )}

              {/* on or off */}
              <section className={box}>
                <div className="flex items-start gap-4">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-base font-bold">{t.turnOn}</h2>
                    <p className="mt-1 text-[13px] leading-relaxed text-muted">{v.on ? t.onHint : t.offHint}</p>
                  </div>
                  <Switch on={v.on} onChange={() => set({ on: !v.on })} label={t.turnOn} disabled={locked && !v.on} />
                </div>
                <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-muted">
                  <span className="mt-px"><Icon2 i={INFO} size={16} /></span>
                  {t.email}
                </p>
              </section>

              {/* when */}
              <section className={box}>
                <h2 className="text-base font-bold">{t.when}</h2>
                <div className="mt-4 space-y-4">
                  <div>
                    <p className="mb-2 text-[13px] font-semibold">{t.first}</p>
                    <Chips label={t.first} value={v.first} options={FIRST_HOURS.map((h) => ({ v: h, name: t.hours(h) }))} onPick={(first) => set({ first })} />
                  </div>
                  {limits.max >= 2 && (
                    <div>
                      <p className="mb-2 text-[13px] font-semibold">{t.second}</p>
                      <Chips
                        label={t.second}
                        value={v.second}
                        options={[{ v: 0, name: t.none }, ...later.map((h) => ({ v: h, name: t.days(h / 24) }))]}
                        onPick={(second) => set({ second, ...(second ? {} : { third: 0 }) })}
                      />
                    </div>
                  )}
                  {limits.max >= 3 && (
                    <div>
                      <p className={`mb-2 text-[13px] font-semibold ${v.second ? "" : "text-muted"}`}>{t.third}</p>
                      <Chips label={t.third} value={v.second ? v.third : 0} disabled={!v.second} options={[{ v: 0, name: t.none }, ...later.map((h) => ({ v: h, name: t.days(h / 24) }))]} onPick={(third) => set({ third })} />
                    </div>
                  )}
                  <p className="text-xs leading-relaxed text-muted">{t.whenNote(limits.max, limits.gapHours)}</p>
                </div>
              </section>

              {/* what is in it */}
              <section className={box}>
                <h2 className="text-base font-bold">{t.what}</h2>
                <div className="mt-4 divide-y divide-dk-line">
                  <div className="flex items-center gap-4 pb-4">
                    <p className="min-w-0 flex-1 text-[13.5px] font-semibold">{t.items}</p>
                    <Switch on={v.items} onChange={() => set({ items: !v.items })} label={t.items} />
                  </div>

                  <div className="py-4">
                    <div className="flex items-center gap-4">
                      <p className="min-w-0 flex-1 text-[13.5px] font-semibold">{t.message}</p>
                      <Switch on={v.message} onChange={() => set({ message: !v.message })} label={t.message} />
                    </div>
                    {v.message && (
                      <div className="mt-3 space-y-3">
                        <p className="text-xs leading-relaxed text-muted">{languages === "both" ? t.messageHintBoth : t.messageHint}</p>
                        {(languages === "both" ? (["ar", "en"] as const) : [languages]).map((l) => {
                          const n = cleanCartText(v.text)[l].length;
                          const over = long.includes(l);
                          return (
                            <div key={l}>
                              <label htmlFor={`cart-msg-${l}`} className="mb-1.5 flex items-center justify-between text-xs font-semibold text-muted">
                                <span>{l === "ar" ? t.messageAr : t.messageEn}</span>
                                <span dir="ltr" className={over ? "text-rose-600" : ""}>{n}/{CART_MESSAGE_MAX}</span>
                              </label>
                              <textarea
                                id={`cart-msg-${l}`}
                                dir={l === "ar" ? "rtl" : "ltr"}
                                lang={l}
                                rows={3}
                                value={v.text[l]}
                                placeholder={l === "ar" ? t.messagePhAr : t.messagePhEn}
                                onChange={(e) => set({ text: { ...v.text, [l]: e.target.value } })}
                                aria-invalid={over}
                                className={`w-full resize-y rounded-xl border bg-card px-4 py-3 text-sm outline-none transition placeholder:text-muted/70 focus:ring-2 ${over ? "border-rose-500 focus:ring-rose-500/25" : "border-control focus:border-primary focus:ring-primary/25"}`}
                              />
                              {over && <p className="mt-1 text-xs text-rose-600">{t.tooLong}</p>}
                            </div>
                          );
                        })}
                        {languages !== "both" && <p className="text-xs text-muted">{t.oneLang(languages)}</p>}
                      </div>
                    )}
                  </div>

                  <div className="py-4">
                    <label htmlFor="cart-code" className="mb-2 block text-[13.5px] font-semibold">{t.code}</label>
                    {coupons.length || v.coupon ? (
                      <select
                        id="cart-code"
                        value={v.coupon}
                        onChange={(e) => set({ coupon: e.target.value })}
                        className="h-11 w-full rounded-xl border border-control bg-card px-4 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/25"
                      >
                        <option value="">{t.noCode}</option>
                        {coupons.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name ? `${c.code} · ${c.name}` : c.code}
                          </option>
                        ))}
                        {codeGone && <option value={v.coupon}>-</option>}
                      </select>
                    ) : null}
                    {codeGone && <p className="mt-1.5 text-xs text-amber-700">{t.codeGone}</p>}
                    {!coupons.length && (
                      <p className="mt-1.5 text-xs text-muted">
                        {t.noCodes}{" "}
                        <Link href="/marketing/discounts" className="font-semibold text-primary hover:underline">{t.makeCode}</Link>
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-4 pt-4">
                    <p className="min-w-0 flex-1 text-[13.5px] font-semibold">
                      {t.button}
                      <span className="ms-2 rounded-full bg-dk-tint px-2 py-0.5 text-[11px] font-bold text-dk-brand-ink">{t.always}</span>
                    </p>
                    <Switch on disabled label={t.button} />
                  </div>
                </div>
              </section>

              <div className="flex flex-wrap items-center gap-3">
                <StatefulButton
                  type="submit"
                  state={saving.state}
                  disabled={!live || long.length > 0 || (!dirty && saving.state === "idle")}
                  title={tour ? demoOffText(lang) : undefined}
                  className={`inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-ink px-6 text-sm font-semibold text-onink transition hover:bg-deep ${demoOff}`}
                >
                  {t.save}
                </StatefulButton>
                {problem && <p role="alert" className="text-sm text-rose-600">{problem}</p>}
              </div>
            </form>

            <Preview t={t} lang={lang} v={v} live={live} tour={tour} languages={languages} steps={steps.length} code={coupons.find((c) => c.id === v.coupon)?.code ?? ""} />
          </div>
        )}
      </main>
    </div>
  );
}

/* Beside the form: the email as his customer gets it, drawn by the server from the choices on the page now (a moment
   after each change). The email is shown in a frame with no scripts (sandboxed), its height fitted to it. */
/* The platform tour's sample cart, as the server picks a real store's (server/storeCarts.ts previewCartAuto): its store's
   name and link, and its first two products for sale now, at their prices, with their pictures */
function tourSample(): { store: string; slug: string; items: Record<string, unknown>[]; total: number } {
  let store = "";
  let slug = "";
  let items: Record<string, unknown>[] = [];
  try {
    const setup = JSON.parse(localStorage.getItem("seen-setup") ?? "{}") as { name?: unknown; slug?: unknown };
    store = typeof setup.name === "string" ? setup.name : "";
    slug = typeof setup.slug === "string" ? setup.slug : "";
    const list: unknown = JSON.parse(localStorage.getItem("seen-products") ?? "[]");
    if (Array.isArray(list))
      items = list
        .filter((x): x is Record<string, unknown> => !!x && typeof x === "object" && !x.hidden)
        .map((x) => {
          const sizes = Array.isArray(x.sizes) ? (x.sizes as { name?: unknown; quantity?: unknown }[]) : [];
          const size = sizes.find((z) => Number(z.quantity) > 0);
          return { x, size, left: sizes.length ? (size ? 1 : 0) : Number(x.quantity) || 0 };
        })
        .filter((r) => r.left > 0)
        .slice(0, 2)
        .map(({ x, size }, i) => ({
          name: String(x.name ?? ""),
          qty: i + 1,
          price: Number(x.sale ?? x.price) || 0,
          ...(size && typeof size.name === "string" ? { size: size.name } : {}),
          ...(Array.isArray(x.images) && typeof x.images[0] === "string" ? { image: x.images[0] } : {}),
        }));
  } catch {
    /* the email's own sample lines */
  }
  const total = roundFils(items.reduce((n, it) => n + Number(it.qty) * Number(it.price), 0));
  return { store, slug, items, total };
}

function Preview({ t, lang, v, live, tour, languages, steps, code }: { t: Words; lang: Lang; v: CartAuto; live: boolean; tour: boolean; languages: StoreLanguage; steps: number; code: string }) {
  const [picked, setPlang] = useState<"ar" | "en">(lang);
  /* a store in one language: its customers get the email in it, so the preview shows that one (no choice) */
  const plang = languages === "both" ? picked : languages;
  const [wide, setWide] = useState(true);
  const [mail, setMail] = useState<{ subject: string; from: string; html: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [height, setHeight] = useState(900);
  const asking = useRef(0);
  const frame = useRef<HTMLIFrameElement>(null);
  /* what the email depends on (the timing only changes how many reminders its last line promises) */
  const key = useMemo(() => JSON.stringify({ v: { ...v, on: false }, plang, steps }), [v, plang, steps]);

  useEffect(() => {
    if (!live) return;
    const n = ++asking.current;
    setBusy(true);
    const id = window.setTimeout(async () => {
      /* (`fresh`: it only draws; counted as a change it would let go of the key of a save whose answer was lost) */
      const r = await merchantCall("/api/abandoned-carts/auto/preview", "POST", { settings: v, lang: plang }, { fresh: true });
      if (n !== asking.current) return;
      setBusy(false);
      if (r?.status === 200 && typeof r.data.html === "string") {
        setMail({ subject: String(r.data.subject ?? ""), from: String(r.data.from ?? ""), html: r.data.html });
        setFailed(false);
      } else if (r?.status !== 400) setFailed(true);
    }, 350);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, live]);

  /* the platform tour: no server has its store, so the page draws the email itself, with the very code the server sends
     it with (loaded only in the tour) */
  useEffect(() => {
    if (!tour) return;
    let gone = false;
    void Promise.all([import("@/server/emailWords"), import("@/server/emailLayout")]).then(([{ reminderEmail }, { htmlOf }]) => {
      if (gone) return;
      const s = tourSample();
      const email = reminderEmail(plang, { store: s.store, slug: s.slug, url: `https://${SITE_HOST}/${s.slug}`, items: s.items, total: s.total, auto: v, code, max: steps });
      setMail({ subject: email.subject, from: s.store, html: htmlOf(email).split(`https://${SITE_HOST}/`).join("/") });
    });
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tour, code]);

  /* the frame as tall as the email in it */
  const fit = () => {
    const doc = frame.current?.contentDocument;
    if (doc?.documentElement) setHeight(Math.max(300, doc.documentElement.scrollHeight));
  };
  useEffect(() => {
    /* again once the width has finished changing (its 300 ms transition): a narrower email is taller */
    const ids = [60, 420].map((ms) => window.setTimeout(fit, ms));
    return () => ids.forEach((id) => window.clearTimeout(id));
  }, [wide, mail]);

  const seg = (on: boolean) => `h-8 rounded-full px-3.5 text-[12.5px] font-semibold transition ${on ? "bg-card text-fg shadow-[0_1px_2px_rgb(var(--dark)/.1)]" : "text-muted hover:text-fg"}`;
  return (
    <aside className="rounded-[18px] border border-dk-line bg-card p-5 lg:sticky lg:top-6" aria-label={t.preview}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold">{t.preview}</h2>
        <div className="flex flex-wrap gap-2">
          {languages === "both" && (
            <div role="radiogroup" aria-label={t.previewLang} className="inline-flex gap-0.5 rounded-full bg-dk-soft p-[3px]">
              <button type="button" role="radio" aria-checked={plang === "ar"} onClick={() => setPlang("ar")} className={seg(plang === "ar")}>العربية</button>
              <button type="button" role="radio" aria-checked={plang === "en"} onClick={() => setPlang("en")} className={seg(plang === "en")}>English</button>
            </div>
          )}
          <div role="radiogroup" aria-label={`${t.desktop} / ${t.phone}`} className="inline-flex gap-0.5 rounded-full bg-dk-soft p-[3px]">
            <button type="button" role="radio" aria-checked={wide} onClick={() => setWide(true)} className={seg(wide)}>{t.desktop}</button>
            <button type="button" role="radio" aria-checked={!wide} onClick={() => setWide(false)} className={seg(!wide)}>{t.phone}</button>
          </div>
        </div>
      </div>
      {languages !== "both" && <p className="mt-2 text-xs text-muted">{t.oneLang(languages)}</p>}

      {!live && !tour ? (
        <p className="mt-6 rounded-xl bg-dk-soft px-4 py-10 text-center text-sm text-muted">{t.previewFail}</p>
      ) : failed && !mail ? (
        <p role="alert" className="mt-6 rounded-xl bg-dk-soft px-4 py-10 text-center text-sm text-muted">{t.previewFail}</p>
      ) : (
        <>
          {/* the envelope: who it is from and its subject, as a mail app lists it */}
          <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 rounded-xl bg-dk-soft px-4 py-3 text-[13px]">
            <dt className="text-muted">{t.from}</dt>
            <dd className="truncate font-semibold"><bdi className="cut-end">{mail?.from ?? ""}</bdi></dd>
            <dt className="text-muted">{t.subject}</dt>
            <dd className="truncate font-semibold" dir={plang === "ar" ? "rtl" : "ltr"}>{mail?.subject ?? ""}</dd>
          </dl>
          <div className={`mt-3 overflow-hidden rounded-xl border border-dk-line bg-page transition-opacity ${busy && mail ? "opacity-60" : ""}`}>
            <div className="mx-auto transition-[max-width] duration-300" style={{ maxWidth: wide ? 680 : 375 }}>
              {mail ? (
                <iframe
                  ref={frame}
                  title={t.preview}
                  sandbox="allow-same-origin"
                  srcDoc={mail.html}
                  onLoad={fit}
                  className="block w-full border-0"
                  style={{ height }}
                />
              ) : (
                <div aria-busy="true" className="h-[700px] animate-pulse bg-dk-soft motion-reduce:animate-none" />
              )}
            </div>
          </div>
          <p className="mt-3 text-xs text-muted">{t.previewNote}</p>
          {failed && <p role="alert" className="mt-1 text-xs text-rose-600">{t.previewFail}</p>}
        </>
      )}
    </aside>
  );
}
