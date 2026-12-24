"use client";

import { useState } from "react";
import { Select } from "@/components/diwan/shopBits";
import { FunnelBars } from "@/components/diwan/overviewBits";
import { Accent, Empty, card, Loaded, PageHead, useApi, useFmt, useT } from "@/components/diwan/ui";
import { FunnelSkeleton } from "@/components/diwan/skeletons";
import { ratePercent, sharesOf } from "@/components/storeNumbers";

/* how the period's new merchants heard about Bastah (app/api/diwan/funnel `heard`) */
type Heard = { on: boolean; choices: { id: string; label: { en: string; ar: string } | null; n: number }[]; skipped: number; waiting: number };
type Funnel = { period: string; signed_up: number; setup: number; product: number; published: number; ordered: number; heard: Heard };

/* How far new shops get: of the shops that signed up in the period, how many reached each step. The redesign mock-up's
   funnel (html:1313, 1330): one card (760px at most) of bars that get shorter step by step, the number inside, the step's
   name beside it, filling in one after another (the same bars as on Overview, components/diwan/overviewBits.tsx). Kept
   from before, under the card: the period list, each step's share and drop-off, and the footnote. */
export default function FunnelPage() {
  const t = useT();
  const [period, setPeriod] = useState("30");
  const s = useApi<Funnel>(`/api/diwan/funnel?period=${period}`);
  const pct = (n: number, of: number) => (of ? `${ratePercent(n, of)}%` : "-");
  const periodLine =
    period === "7" ? t("Last 7 days.", "آخر 7 أيام.") : period === "30" ? t("Last 30 days.", "آخر 30 يومًا.") : period === "90" ? t("Last 90 days.", "آخر 90 يومًا.") : t("All time.", "كل الوقت.");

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
          if (!d.signed_up) return <Empty title={t("No stores signed up in this period.", "لم يسجّل أي متجر في هذه الفترة.")} />;
          /* the same order as the bars: new accounts, added a product, finished setup, published, first order */
          const steps = [
            { n: d.signed_up, label: t("New accounts", "حسابات جديدة") },
            { n: d.product, label: t("Added a product", "أضافوا منتجًا") },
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
              <HeardCard h={d.heard} />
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

/* «كيف سمعت عن بسطة؟» (components/HeardAbout.tsx): of the same new merchants, how many picked each answer, as plain bars
   (the share is of those who answered), then how many skipped it and how many have not been asked yet. Accounts made
   before the question are not counted. Its switch and choices: Settings. */
function HeardCard({ h }: { h: Heard }) {
  const t = useT();
  const f = useFmt();
  const answered = h.choices.reduce((a, c) => a + c.n, 0);
  const shares = sharesOf(h.choices.map((c) => c.n));
  return (
    <section className={`${card} !mt-6`}>
      <h2 className="text-base font-bold">{t("How they heard about Bastah", "كيف سمعوا عن بسطة")}</h2>
      <p className="mt-0.5 text-sm text-muted">
        {h.on
          ? t("What new merchants answered after signing in. One answer each.", "ما أجاب به التجار الجدد بعد تسجيل دخولهم. إجابة واحدة لكل تاجر.")
          : t("The question is switched off in Settings: nobody is asked now.", "السؤال متوقف من الإعدادات: لا يُسأل أحد الآن.")}
      </p>
      <ul className="mt-4 space-y-2.5">
        {h.choices.map((c, i) => {
          const label = c.label ? t(c.label.en, c.label.ar) : c.id === "other" ? t("Other", "أخرى") : t(`${c.id} (removed)`, `${c.id} (محذوف)`);
          const share = answered ? c.n / answered : 0;
          return (
            <li key={c.id}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="font-semibold">{label}</span>
                <span className="tabular-nums text-muted">
                  {f.num(c.n)}
                  {answered ? ` · ${shares[i]}%` : ""}
                </span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-fg/[.06]">
                <div className="h-full rounded-full bg-brand" style={{ width: `${share * 100}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-xs text-muted">
        {t(`Skipped: ${f.num(h.skipped)} · Not answered yet: ${f.num(h.waiting)}`, `تخطّوا السؤال: ${f.num(h.skipped)} · لم يجيبوا بعد: ${f.num(h.waiting)}`)}
      </p>
    </section>
  );
}
