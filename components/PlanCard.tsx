"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { arCount, countNum } from "./arCount";
import { dateLocale, type Lang } from "./content";
import { dkBtn } from "./dash/Button";
import { Skeleton } from "./Skeleton";
import { askPlanHref, PLAN_NAMES, type MerchantPlan, type PlanAsk } from "./plans";
import { refreshPlan, usePlan, usePlanFailed } from "./planClient";
import { onServer } from "./merchantApi";
import { useDemo } from "./demoSandbox";

/* «باقتك» / "Your plan" (owner, 22 Dec 2026): in Settings, his plan, its price, how long it is paid and what he used of
   its limits; on the free start, how many of his free orders are used. Nothing is paid here: Bastah has no online
   payment, so "choose", "renew" and "upgrade" open a support ticket already written (components/Support.tsx). The same
   file has the home page's calm notice. */

const words = {
  en: {
    title: "Your plan",
    month: "JOD / month",
    since: "Since",
    until: "Paid until",
    noDate: "No date set yet",
    late: "Your plan's paid time has ended. Your store keeps working; renew when you can.",
    ending: (stops: string | null) => `Renew it so your store keeps taking orders.${stops ? ` If it isn't renewed, new orders pause on ${stops}.` : ""}`,
    lateStops: (stops: string) => `Your store still takes orders, but new ones pause on ${stops} if it isn't renewed.`,
    paused: "Your customers still see your store, but they can't place new orders. Renew your plan and orders start again. Your orders, products, design and reports stay open to you.",
    endingTitle: (left: number) => (left === 0 ? "Your plan ends today" : left === 1 ? "Your plan ends tomorrow" : `Your plan ends in ${left} days`),
    lateBasic: "Your plan's paid time has ended, so the Basic plan's limits count until you renew. Nothing you made is deleted, and your customers can keep ordering.",
    free: "Free start",
    freeUsed: (n: number, of: number) => `${countNum(n)} of ${countNum(of)} free ${of === 1 ? "order" : "orders"} used`,
    freeLine: (price: string) => `Your first orders are free. After that, plans start from ${price} JOD a month.`,
    freeDone: (price: string, until: string) => `Choose a plan by ${until}, from ${price} JOD a month. Your store keeps selling until then; after that, new orders pause.`,
    freePaused: (price: string) => `Your customers still see your store, but they can't place new orders. Choose a plan, from ${price} JOD a month, and orders start again. Your orders, products, design and reports stay open to you.`,
    pausedTitle: "New orders are paused",
    products: "Products",
    pictures: "Pictures",
    emails: "Campaign emails this month",
    noEmails: "Not in your plan",
    over: "You have more than your plan holds. Nothing is deleted; you can't add more until there is room.",
    full: "You've reached your plan's limit.",
    choose: "Choose a plan",
    renew: "Renew",
    upgrade: "Ask to upgrade",
    see: "See the plans",
    of: (a: string, b: string) => `${a} of ${b}`,
    freeTitle: "Your free orders are used",
    lateTitle: "Time to renew your plan",
    failed: "Your plan couldn't be loaded. Check your connection and try again.",
    retry: "Try again",
  },
  ar: {
    title: "باقتك",
    month: "د.أ / شهريًا",
    since: "منذ",
    until: "مدفوعة حتى",
    noDate: "لم يُحدد تاريخ بعد",
    late: "انتهت المدة المدفوعة من باقتك. متجرك يعمل كما هو؛ جدّدها حين تستطيع.",
    ending: (stops: string | null) => `جدّدها ليبقى متجرك يستقبل الطلبات.${stops ? ` إن لم تُجدَّد، تتوقف الطلبات الجديدة مؤقتًا يوم ${stops}.` : ""}`,
    lateStops: (stops: string) => `ما زال متجرك يستقبل الطلبات، لكن الجديدة تتوقف مؤقتًا يوم ${stops} إن لم تُجدَّد.`,
    paused: "ما زال عملاؤك يرون متجرك، لكن لا يمكنهم إرسال طلبات جديدة. جدّد باقتك لتعود الطلبات. تبقى طلباتك ومنتجاتك وتصميمك وتقاريرك مفتوحة لك.",
    endingTitle: (left: number) => (left === 0 ? "تنتهي باقتك اليوم" : left === 1 ? "تنتهي باقتك غدًا" : left === 2 ? "تنتهي باقتك بعد يومين" : `تنتهي باقتك بعد ${arCount(left, { one: "", two: "", few: "أيام", many: "يومًا" })}`),
    lateBasic: "انتهت المدة المدفوعة من باقتك، فتسري حدود الباقة الأساسية حتى تجدّدها. لا يُحذف شيء مما أنشأته، ويستطيع عملاؤك الطلب كالمعتاد.",
    free: "البداية المجانية",
    freeUsed: (n: number, of: number) => `استخدمت ${countNum(n)} من ${arCount(of, { one: "طلب مجاني واحد", two: "طلبين مجانيين", few: "طلبات مجانية", many: "طلبًا مجانيًا" })}`,
    freeLine: (price: string) => `أول طلباتك مجانية. بعدها تبدأ الباقات من ${price} د.أ في الشهر.`,
    freeDone: (price: string, until: string) => `اختر باقة قبل ${until}، من ${price} د.أ في الشهر. يبيع متجرك كالمعتاد حتى ذلك الحين، ثم تتوقف الطلبات الجديدة مؤقتًا.`,
    freePaused: (price: string) => `ما زال عملاؤك يرون متجرك، لكن لا يمكنهم إرسال طلبات جديدة. اختر باقة، من ${price} د.أ في الشهر، لتعود الطلبات. تبقى طلباتك ومنتجاتك وتصميمك وتقاريرك متاحة لك.`,
    pausedTitle: "الطلبات الجديدة متوقفة مؤقتًا",
    products: "المنتجات",
    pictures: "الصور",
    emails: "رسائل الحملات هذا الشهر",
    noEmails: "ليست ضمن باقتك",
    over: "لديك أكثر مما تسعه باقتك. لا يُحذف شيء، لكن لا يمكنك إضافة المزيد حتى تتوفر مساحة.",
    full: "وصلت إلى حد باقتك.",
    choose: "اختر باقة",
    renew: "جدّد",
    upgrade: "اطلب الترقية",
    see: "شاهد الباقات",
    of: (a: string, b: string) => `${a} من ${b}`,
    freeTitle: "استخدمت طلباتك المجانية",
    lateTitle: "حان وقت تجديد باقتك",
    failed: "تعذّر تحميل باقتك. تحقق من اتصالك وحاول مجددًا.",
    retry: "حاول مجددًا",
  },
};

/* the free start's line: the days left (their end in Jordan time), or that new orders are paused */
const freeText = (w: (typeof words)["en"], free: NonNullable<MerchantPlan["free"]>, from: number, lang: Lang) =>
  free.paused
    ? w.freePaused(price(from))
    : free.done && free.endsAt
      ? w.freeDone(price(from), new Intl.DateTimeFormat(dateLocale(lang), { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZone: "Asia/Amman" }).format(new Date(free.endsAt)))
      : w.freeLine(price(from));

/* his plan ends soon, or ended: a title and what happens next */
function renewText(w: (typeof words)["en"], p: MerchantPlan, lang: Lang): { title: string; text: string } | null {
  const r = p.renewal;
  if (!r) return null;
  const stops = r.stopsOn && new Intl.DateTimeFormat(dateLocale(lang), { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${r.stopsOn}T00:00:00Z`));
  if (r.state === "paused") return { title: w.pausedTitle, text: w.paused };
  if (r.state === "ending") return { title: w.endingTitle(r.left), text: w.ending(stops) };
  return { title: w.lateTitle, text: stops ? w.lateStops(stops) : p.active !== p.plan ? w.lateBasic : w.late };
}

const num = (n: number) => n.toLocaleString("en-US");
/** A size in MB, or GB from a thousand up (1 MB is a million bytes, as components/mediaRules.ts counts) */
export const roomText = (bytes: number): string =>
  /* kept left to right inside an Arabic line, so "3 GB" never reads "GB 3" */
  `\u2066${bytes >= 1_000_000_000 ? `${num(Math.round(bytes / 100_000_000) / 10)} GB` : `${num(bytes > 0 && bytes < 1_000_000 ? 1 : Math.round(bytes / 1_000_000))} MB`}\u2069`;
/* a price as it is written: 9.99, 20 */
const price = (n: number) => String(n);

function Usage({ label, used, limit, text, note }: { label: string; used: number; limit: number; text: string; note?: string }) {
  const id = useId();
  const share = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[13px]">
        <span id={id} className="font-semibold">{label}</span>
        <span className="tabular-nums text-muted">{text}</span>
      </div>
      {limit > 0 && (
        <div role="meter" aria-labelledby={id} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={Math.min(used, limit)} aria-valuetext={text} className="h-2 overflow-hidden rounded-full bg-silver">
          <div className="h-full rounded-full bg-brand transition-[width] duration-700" style={{ width: `${share}%`, minWidth: used > 0 ? 8 : 0 }} />
        </div>
      )}
      {note && <p className="mt-1.5 text-xs text-muted">{note}</p>}
    </div>
  );
}

const PLAN_ICON = (
  <svg viewBox="0 0 24 24" width={22} height={22} fill="none" stroke="var(--icon-line)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
    <path d="M12 3 3.5 7.5 12 12l8.5-4.5L12 3Z" fill="var(--icon-tint)" stroke="none" />
    <path d="M12 3 3.5 7.5 12 12l8.5-4.5L12 3ZM3.5 12 12 16.5l8.5-4.5M3.5 16.5 12 21l8.5-4.5" />
  </svg>
);

/* what his one button asks for: a first plan, renewing, or the next plan up */
function mainAsk(p: MerchantPlan, w: (typeof words)["en"]): { label: string; href: string } | null {
  if (p.free) return { label: w.choose, href: askPlanHref("start", null) };
  if (p.renewal) return { label: w.renew, href: askPlanHref("renew", p.plan) };
  const more = p.more.products ?? p.more.pictureMb ?? p.more.campaignEmails;
  const about: PlanAsk = p.more.products ? "products" : p.more.pictureMb ? "pictures" : "campaignEmails";
  return more ? { label: w.upgrade, href: askPlanHref(about, more) } : null;
}

export function PlanCard({ lang, className }: { lang: Lang; className: string }) {
  const w = words[lang];
  const p = usePlan(true);
  const failed = usePlanFailed();
  const [retrying, setRetrying] = useState(false);
  const demo = useDemo();
  /* without an account there is no plan to show */
  const [shown, setShown] = useState(false);
  useEffect(() => setShown(demo || onServer()), [demo]);
  if (!shown) return null;
  const date = (d: string) => new Intl.DateTimeFormat(dateLocale(lang), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));
  const ask = p ? mainAsk(p, w) : null;
  const renew = p ? renewText(w, p, lang) : null;
  const noteOf = (used: number, limit: number) => (used > limit ? w.over : used === limit ? w.full : undefined);
  return (
    <section id="plan" aria-labelledby="plan-title" className={`${className} scroll-mt-24`}>
      <h2 id="plan-title" className="mb-5 flex items-center gap-3 text-[17px] !font-bold">
        {PLAN_ICON}
        {w.title}
      </h2>
      {!p && failed ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <span className="text-muted">{w.failed}</span>
          <button type="button" disabled={retrying} onClick={() => (setRetrying(true), void refreshPlan().finally(() => setRetrying(false)))} className={dkBtn("ghost")}>
            {w.retry}
          </button>
        </div>
      ) : !p ? (
        <Skeleton className="h-28 w-full rounded-[14px]" />
      ) : (
        <div className="grid gap-5">
          <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
            <div className="min-w-0">
              <p className="text-[22px] font-bold leading-tight">{p.free ? w.free : PLAN_NAMES[p.plan][lang]}</p>
              {p.free ? (
                <p className="mt-1 text-sm font-semibold tabular-nums">{w.freeUsed(p.free.used, p.free.total)}</p>
              ) : (
                <p className="mt-1 text-sm text-muted">
                  <span className="font-semibold tabular-nums text-fg">{price(p.price)}</span> {w.month}
                </p>
              )}
            </div>
            {!p.free && (
              <dl className="grid grid-cols-[auto_auto] gap-x-4 gap-y-1 text-[13px]">
                {p.since && (
                  <>
                    <dt className="text-muted">{w.since}</dt>
                    <dd className="font-semibold">{date(p.since)}</dd>
                  </>
                )}
                <dt className="text-muted">{w.until}</dt>
                <dd className="font-semibold">{p.paidUntil ? date(p.paidUntil) : w.noDate}</dd>
              </dl>
            )}
          </div>
          {p.free ? (
            p.free.done ? (
              <p role="status" className="rounded-[14px] bg-dk-warn-tint px-3.5 py-3 text-[13px] leading-relaxed text-fg">
                {p.free.paused && <b className="block">{w.pausedTitle}</b>}
                {freeText(w, p.free, p.fromPrice, lang)}
              </p>
            ) : (
              <p className="text-[13px] leading-relaxed text-muted">{freeText(w, p.free, p.fromPrice, lang)}</p>
            )
          ) : (
            renew && (
              <p role="status" className="rounded-[14px] bg-dk-warn-tint px-3.5 py-3 text-[13px] leading-relaxed text-fg">
                <b className="block">{renew.title}</b>
                {renew.text}
              </p>
            )
          )}
          <div className="grid gap-4">
            <Usage label={w.products} used={p.used.products} limit={p.limits.products} text={w.of(num(p.used.products), num(p.limits.products))} note={noteOf(p.used.products, p.limits.products)} />
            <Usage label={w.pictures} used={p.used.pictureBytes} limit={p.pictureBytes} text={w.of(roomText(p.used.pictureBytes), roomText(p.pictureBytes))} note={noteOf(p.used.pictureBytes, p.pictureBytes)} />
            <Usage
              label={w.emails}
              used={p.used.campaignEmails}
              limit={p.limits.campaignEmails}
              text={p.limits.campaignEmails ? w.of(num(p.used.campaignEmails), num(p.limits.campaignEmails)) : w.noEmails}
              note={p.limits.campaignEmails && p.used.campaignEmails >= p.limits.campaignEmails ? w.full : undefined}
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {ask && (
              <Link href={ask.href} className={dkBtn("ink")}>
                {ask.label}
              </Link>
            )}
            <a href={lang === "en" ? "/en/pricing" : "/pricing"} target="_blank" rel="noopener" className={dkBtn("ghost")}>
              {w.see}
            </a>
          </div>
        </div>
      )}
    </section>
  );
}

/** The home page's line about his plan: how many free orders he used; then, calmly, how long he has to choose a plan, that
    new orders are paused, or that his plan ends soon or has ended. It stays until a plan or a payment is recorded. */
export function PlanNotice({ lang }: { lang: Lang }) {
  const w = words[lang];
  const p = usePlan();
  if (!p || (!p.free && !p.renewal)) return null;
  const free = p.free;
  const renew = renewText(w, p, lang);
  if (free && !free.done)
    return (
      <Link href="/settings#plan" className="inline-flex items-center gap-2 rounded-full border border-dk-line bg-card px-3.5 py-2 text-[12.5px] font-semibold tabular-nums hover:border-fg/30">
        {PLAN_ICON}
        {w.freeUsed(free.used, free.total)}
      </Link>
    );
  return (
    <section role="status" aria-labelledby="plan-notice" className="flex min-w-0 flex-wrap items-center justify-between gap-4 rounded-[18px] border border-dk-line bg-card p-5">
      <div className="flex min-w-0 flex-1 basis-[260px] items-start gap-3.5">
        <span className="mt-0.5">{PLAN_ICON}</span>
        <div className="min-w-0">
          <h2 id="plan-notice" className="text-base font-bold">{free ? (free.paused ? w.pausedTitle : w.freeTitle) : renew?.title}</h2>
          <p className="mt-1 text-[13px] leading-relaxed text-muted">{free ? freeText(w, free, p.fromPrice, lang) : renew?.text}</p>
        </div>
      </div>
      <Link href={askPlanHref(free ? "start" : "renew", free ? null : p.plan)} className={dkBtn("ink")}>
        {free ? w.choose : w.renew}
      </Link>
    </section>
  );
}
