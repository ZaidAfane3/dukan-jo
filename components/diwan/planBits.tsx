"use client";

import { arFew, arManyAt, countNum } from "../arCount";
import { PLAN_NAMES, type FreeStart, type PlanId, type PlanState } from "../plans";
import { Badge, useFmt, useT } from "./ui";

/* What Diwan's pages say of a store's plan (components/plans.ts): the Plans page, the Stores list, a store's page. */

export const PLAN_STATE_WORDS: Record<PlanState, { en: string; ar: string }> = {
  free: { en: "Free start", ar: "بداية مجانية" },
  choosing: { en: "Choosing a plan", ar: "يختار باقة" },
  paused: { en: "Orders paused", ar: "الطلبات متوقفة" },
  ...PLAN_NAMES,
  ending: { en: "Ending soon", ar: "تنتهي قريبًا" },
  overdue: { en: "Past the paid date", ar: "انتهت مدتها المدفوعة" },
};

type T = ReturnType<typeof useT>;

/** How long until a moment, short: "2 days left", «بقي يومان», "5 hours left" */
export function timeLeftText(t: T, iso: string | null): string {
  if (!iso) return t("Not started", "لم تبدأ");
  const hours = Math.max(1, Math.ceil((new Date(iso).getTime() - Date.now()) / 3_600_000));
  const n = hours >= 24 ? Math.floor(hours / 24) : hours;
  const few = arFew(n);
  return hours >= 24
    ? t(n === 1 ? "1 day left" : `${countNum(n)} days left`, n === 1 ? "بقي يوم" : n === 2 ? "بقي يومان" : few ? `بقي ${countNum(n)} أيام` : `بقي ${countNum(n)} ${arManyAt(n, "يومًا")}`)
    : t(n === 1 ? "1 hour left" : `${n} hours left`, n === 1 ? "بقيت ساعة" : n === 2 ? "بقيت ساعتان" : few ? `بقي ${n} ساعات` : `بقي ${n} ساعة`);
}

/** A store's plan in a table's cell: its name and last paid day, or where it is on the free start */
export function PlanCell({ plan, free, paidUntil, overdue }: { plan: PlanId | null; free: FreeStart | null; paidUntil: string | null; overdue: boolean }) {
  const t = useT();
  const f = useFmt();
  if (plan)
    return (
      <>
        {t(PLAN_NAMES[plan].en, PLAN_NAMES[plan].ar)}
        {paidUntil && (
          <p className={`mt-0.5 text-xs ${overdue ? "font-semibold text-dk-bad" : "text-dk-muted"}`}>
            {overdue ? t("Ended", "انتهت") : t("Until", "حتى")} {f.date(paidUntil)}
          </p>
        )}
      </>
    );
  return (
    <>
      {free?.paused ? <Badge tone="red">{t("Orders paused", "الطلبات متوقفة")}</Badge> : free?.done ? <Badge tone="amber">{timeLeftText(t, free.endsAt)}</Badge> : <span className="text-dk-muted">{t("Free start", "بداية مجانية")}</span>}
      {free && (
        <p className="mt-0.5 text-xs text-dk-muted">
          {t(`${f.num(free.used)} of ${f.num(free.total)} free orders`, `${f.num(free.used)} من ${f.count(free.total, ["order", "orders"], { one: "طلب مجاني واحد", two: "طلبين مجانيين", few: "طلبات مجانية", many: "طلبًا مجانيًا" })}`)}
        </p>
      )}
    </>
  );
}
