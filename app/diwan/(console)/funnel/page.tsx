"use client";

import { useState } from "react";
import { Select } from "@/components/diwan/shopBits";
import { FunnelBars } from "@/components/diwan/overviewBits";
import { Accent, card, Loaded, PageHead, useApi, useFmt, useT } from "@/components/diwan/ui";
import { FunnelSkeleton } from "@/components/diwan/skeletons";

type Funnel = { period: string; signed_up: number; setup: number; product: number; published: number; ordered: number };

/* How far new shops get: of the shops that signed up in the period, how many reached each step. The redesign mock-up's
   funnel (html:1313, 1330): one card (760px at most) of bars that get shorter step by step, the number inside, the step's
   name beside it, filling in one after another (the same bars as on Overview, components/diwan/overviewBits.tsx). Kept
   from before, under the card: the period list, each step's share and drop-off, and the footnote. */
export default function FunnelPage() {
  const t = useT();
  const f = useFmt();
  const [period, setPeriod] = useState("30");
  const s = useApi<Funnel>(`/api/diwan/funnel?period=${period}`);
  const pct = (n: number, of: number) => (of ? `${Math.round((n / of) * 1000) / 10}%` : "—");
  const periodLine =
    period === "7" ? t("Last 7 days.", "آخر 7 أيام.") : period === "30" ? t("Last 30 days.", "آخر 30 يوماً.") : period === "90" ? t("Last 90 days.", "آخر 90 يوماً.") : t("All time.", "كل الوقت.");

  return (
    <>
      <PageHead
        title={t("Onboarding funnel", "مراحل البدء")}
        headline={
          <>
            {t("Where ", "أين ")}
            <Accent>{t("merchants stop", "يتوقف")}</Accent>
          </>
        }
        sub={periodLine}
        actions={
          /* PARITY: use <Gooey> (wip/gooey.js) */
          <Select
            label={t("Period", "الفترة")}
            value={period}
            onChange={setPeriod}
            options={[
              { value: "7", label: t("Last 7 days", "آخر 7 أيام") },
              { value: "30", label: t("Last 30 days", "آخر 30 يومًا") },
              { value: "90", label: t("Last 90 days", "آخر 90 يومًا") },
              { value: "all", label: t("All time", "كل الوقت") },
            ]}
          />
        }
      />
      <Loaded s={s} skeleton={<FunnelSkeleton />}>
        {(d) => {
          if (!d.signed_up) return <p className={`${card} max-w-[760px] text-sm text-muted`}>{t("No stores signed up in this period.", "لم يسجّل أي متجر في هذه الفترة.")}</p>;
          /* the same order as the bars: new accounts, added a product, finished setup, published, first order */
          const steps = [
            { n: d.signed_up, label: t("New accounts", "حسابات جديدة") },
            { n: d.product, label: t("Added a product", "أضافوا منتجاً") },
            { n: d.setup, label: t("Finished setup", "أكملوا التجهيز") },
            { n: d.published, label: t("Published", "نشروا المتجر") },
            { n: d.ordered, label: t("First order", "أول طلب") },
          ];
          return (
            <div className="max-w-[760px] space-y-3">
              <div className={card}>
                <FunnelBars d={d} />
              </div>
              {/* each step's share of the sign-ups and how many stopped after the step before (kept from before) */}
              <ul className="grid gap-x-4 gap-y-1 text-[12px] text-dk-muted sm:grid-cols-2">
                {steps.slice(1).map((st, i) => {
                  const prev = steps[i].n;
                  return (
                    <li key={st.label}>
                      <b className="font-semibold text-dk-ink">{st.label}</b>: {pct(st.n, d.signed_up)} {t("of sign-ups", "من التسجيلات")}
                      {" · "}
                      {prev
                        ? t(`${pct(Math.max(0, prev - st.n), prev)} stopped after the step before`, `${pct(Math.max(0, prev - st.n), prev)} توقفوا بعد المرحلة السابقة`)
                        : t("nobody reached the step before", "لم يصل أحد إلى المرحلة السابقة")}
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        }}
      </Loaded>
      <p className="mt-3 max-w-[760px] text-xs text-muted">
        {t(
          "Each step counts the stores that reached it, in whatever order they did things, so a later step can be higher than an earlier one.",
          "كل مرحلة تعد المتاجر التي وصلتها بغض النظر عن الترتيب، لذا قد تكون مرحلة لاحقة أعلى من سابقتها.",
        )}
      </p>
    </>
  );
}
