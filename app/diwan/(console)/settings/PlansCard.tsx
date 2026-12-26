"use client";

import { useEffect } from "react";
import { latin } from "@/components/digits";
import { typedCount, typedMoney } from "@/components/records";
import Link from "next/link";
import { cleanPlans, FEATURE_NAMES, FIXED_FEATURES, GRACE_DAYS_MAX, PLAN_IDS, PLAN_NAMES, type FixedFeature, type PlanId, type PlanNumber, type PlansSetting } from "@/components/plans";
import { Select } from "@/components/diwan/shopBits";
import { field, useT } from "@/components/diwan/ui";
import { type Entry, Section, useBox, useSaver } from "./parts";

/* The plans (owner, 22 Dec 2026; components/plans.ts): each one's price and limits, the first plan with each feature, the
   free start (how many orders are free, the days to choose a plan after them, and which plan's features it has) and what
   happens when "paid until" passes. A 0 takes campaigns or reminders out of that plan. The only place they are changed:
   Diwan's Plans page (the stores by plan) links here. */
const PLAN_ROWS: { k: PlanNumber; en: string; ar: string }[] = [
  { k: "price", en: "Price a month (JOD)", ar: "السعر في الشهر (د.أ)" },
  { k: "products", en: "Products", ar: "المنتجات" },
  { k: "pictureMb", en: "Room for pictures (MB)", ar: "مساحة الصور (MB)" },
  { k: "campaignEmails", en: "Campaign emails a month (0: none)", ar: "رسائل الحملات في الشهر (0: بدون)" },
  { k: "cartReminders", en: "Reminders for each cart, 0 to 3", ar: "التذكيرات لكل سلة، من 0 إلى 3" },
  { k: "reportMonths", en: "Months of reports (0: all)", ar: "أشهر التقارير (0: كلها)" },
];

type PlansTyped = { plans: Record<PlanId, Record<PlanNumber, string>>; features: Record<FixedFeature, PlanId>; freeOrders: string; chooseDays: string; fallback: PlanId; overdue: PlansSetting["overdue"]; warnDays: string; graceDays: string };

const typedPlans = (v: PlansSetting): PlansTyped => ({
  plans: Object.fromEntries(PLAN_IDS.map((p) => [p, Object.fromEntries(PLAN_ROWS.map((r) => [r.k, String(v.plans[p][r.k])]))])) as PlansTyped["plans"],
  features: v.features,
  freeOrders: String(v.freeOrders),
  chooseDays: String(v.chooseDays),
  fallback: v.fallback,
  overdue: v.overdue,
  warnDays: String(v.warnDays),
  graceDays: String(v.graceDays),
});

/* an empty box is not a 0 */
const numberIn = (s: string) => (/^\d+(\.\d+)?$/.test(s.trim()) ? Number(s.trim()) : NaN);

const graceOk = (s: string) => Number.isInteger(numberIn(s)) && numberIn(s) <= GRACE_DAYS_MAX;

export function PlansCard({ e }: { e: Entry<"plans"> }) {
  const t = useT();
  const s = useSaver("plans", e);
  /* the Plans page's link (#plans): the card is drawn after the settings load, too late for the browser's own jump */
  useEffect(() => {
    if (window.location.hash === "#plans") document.getElementById("plans")?.scrollIntoView();
  }, []);
  /* the boxes keep what is typed; the saved value changes only on Save */
  const [v, setV] = useBox(s, typedPlans);
  const next = {
    plans: Object.fromEntries(PLAN_IDS.map((p) => [p, Object.fromEntries(PLAN_ROWS.map((r) => [r.k, numberIn(v.plans[p][r.k])]))])) as PlansSetting["plans"],
    features: v.features,
    freeOrders: numberIn(v.freeOrders),
    chooseDays: numberIn(v.chooseDays),
    fallback: v.fallback,
    overdue: v.overdue,
    warnDays: numberIn(v.warnDays),
    /* its box shows only while the store pauses: hidden, a number typed wrong in it never refuses the save */
    graceDays: v.overdue !== "pause" && !graceOk(v.graceDays) ? s.fill.value.graceDays : numberIn(v.graceDays),
  };
  const bad = cleanPlans(next) === null;
  const name = (p: PlanId) => t(PLAN_NAMES[p].en, PLAN_NAMES[p].ar);
  return (
    <Section
      title={t("Plans", "الباقات")}
      sub={t(
        "Each plan's price and limits. They count at once for every store. Going over a limit never deletes anything: it only stops adding more. Change the pricing page's text too when a price changes.",
        "سعر كل باقة وحدودها. تسري فورًا على كل المتاجر. تجاوز الحد لا يحذف شيئًا أبدًا: يمنع إضافة المزيد فقط. غيّر نص صفحة الأسعار أيضًا إن تغيّر سعر.",
      )}
      s={s}
      /* a number that fails the rules is still sent, so the server refuses it and the card says so */
      onSave={() => void s.save(next)}
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr>
              <th className="py-1.5" />
              {PLAN_IDS.map((p) => (
                <th key={p} className="px-1.5 py-1.5 text-start text-xs font-semibold text-muted">{name(p)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PLAN_ROWS.map((r) => (
              <tr key={r.k}>
                <th scope="row" className="py-1.5 pe-2 text-start text-xs font-semibold text-muted">{t(r.en, r.ar)}</th>
                {PLAN_IDS.map((p) => (
                  <td key={p} className="px-1.5 py-1.5">
                    <input
                      dir="ltr"
                      type="text"
                      inputMode={r.k === "price" ? "decimal" : "numeric"}
                      className={`${field} w-full`}
                      aria-label={`${name(p)}: ${t(r.en, r.ar)}`}
                      value={v.plans[p][r.k]}
                      onChange={(x) => setV((o) => ({ ...o, plans: { ...o.plans, [p]: { ...o.plans[p], [r.k]: r.k === "price" ? typedMoney(x.target.value) : typedCount(x.target.value).slice(0, 9) } } }))}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div>
        <p className="mb-2 text-xs font-semibold text-muted">{t("Each feature starts from", "كل ميزة تبدأ من")}</p>
        <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
          {FIXED_FEATURES.map((x) => (
            <label key={x} className="flex items-center justify-between gap-3 text-sm">
              <span className="min-w-0">{t(FEATURE_NAMES[x].en, FEATURE_NAMES[x].ar)}</span>
              <Select
                label={t(FEATURE_NAMES[x].en, FEATURE_NAMES[x].ar)}
                value={v.features[x]}
                onChange={(p) => setV((o) => ({ ...o, features: { ...o.features, [x]: p as PlanId } }))}
                options={PLAN_IDS.map((p) => ({ value: p, label: name(p) }))}
              />
            </label>
          ))}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-muted">{t("Free orders for a new store", "الطلبات المجانية للمتجر الجديد")}</span>
          <input dir="ltr" type="text" inputMode="numeric" maxLength={4} className={`${field} w-full`} value={v.freeOrders} onChange={(x) => setV((o) => ({ ...o, freeOrders: latin(x.target.value) }))} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-muted">{t("Days to choose a plan after them", "أيام اختيار باقة بعدها")}</span>
          <input dir="ltr" type="text" inputMode="numeric" maxLength={3} className={`${field} w-full`} value={v.chooseDays} onChange={(x) => setV((o) => ({ ...o, chooseDays: latin(x.target.value) }))} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-muted">{t("A store with no plan has the features of", "المتجر بلا باقة له مزايا")}</span>
          <Select label={t("A store with no plan has the features of", "المتجر بلا باقة له مزايا")} className="w-full" value={v.fallback} onChange={(x) => setV((o) => ({ ...o, fallback: x as PlanId }))} options={PLAN_IDS.map((p) => ({ value: p, label: name(p) }))} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-muted">{t("When “paid until” has passed", "عند انتهاء المدة المدفوعة")}</span>
          <Select
            label={t("When “paid until” has passed", "عند انتهاء المدة المدفوعة")}
            className="w-full"
            value={v.overdue}
            onChange={(x) => setV((o) => ({ ...o, overdue: x as PlansSetting["overdue"] }))}
            options={[
              { value: "pause", label: t("Pause new orders after some days", "إيقاف الطلبات الجديدة بعد أيام") },
              { value: "notice", label: t("Lock nothing, only a notice", "لا يُقفل شيء، تنبيه فقط") },
              { value: "basic", label: t("Basic's limits until he pays", "حدود الأساسية حتى يدفع") },
            ]}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-muted">{t("Days of daily reminders before the plan ends", "أيام التذكير اليومي قبل انتهاء الباقة")}</span>
          <input dir="ltr" type="text" inputMode="numeric" maxLength={2} className={`${field} w-full`} value={v.warnDays} onChange={(x) => setV((o) => ({ ...o, warnDays: latin(x.target.value) }))} />
        </label>
        {v.overdue === "pause" && (
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-muted">{t("Days the store keeps selling after it ends", "أيام يبيع فيها المتجر بعد انتهائها")}</span>
          <input dir="ltr" type="text" inputMode="numeric" maxLength={2} className={`${field} w-full`} value={v.graceDays} onChange={(x) => setV((o) => ({ ...o, graceDays: latin(x.target.value) }))} />
        </label>
        )}
      </div>
      {bad && (
        <p className="text-xs text-red-600">
          {t("Check the numbers: whole ones (a price can have fils), and no plan with less than the one before it.", "تحقّق من الأرقام: أعداد صحيحة (السعر يقبل الفلسات)، ولا باقة أقل من التي قبلها.")}
        </p>
      )}
      <p className="text-xs text-muted">
        {t("When those days end with no plan, new customer orders pause until you give the store one.", "عند انتهاء هذه الأيام بلا باقة، تتوقف طلبات العملاء الجديدة مؤقتًا حتى تعطي المتجر باقة.")}{" "}
        <Link href="/diwan/plans" className="font-semibold text-primary hover:underline">{t("See the stores by plan", "عرض المتاجر حسب الباقة")}</Link>
      </p>
    </Section>
  );
}
