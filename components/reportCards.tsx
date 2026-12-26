"use client";

/* The cards, figures and bars the older section reports (OldReports.tsx) and the Visitors report (ReportsVisitors.tsx)
   are drawn with; the Reports page (ReportsOverview.tsx) takes its help tip from here too */

import { useState } from "react";
import { EmptyState } from "./dash/EmptyState";
import { content } from "./content";
import { usePrefs } from "./Prefs";
import { AnimatedNumber, changeTone, InfoTip, pctDecimals, RefreshButton, type HelpInfo } from "./reportBits";
import { countNum } from "./arCount";
import { PaymentMark, type PaymentMethod } from "./PaymentMethodIcon";
import { real } from "./oldReportsWords";

/** A button that opens a long list in full, and closes it again. */
export function MoreButton({ open, onClick, lang }: { open: boolean; onClick: () => void; lang: "en" | "ar" }) {
  return (
    <button type="button" onClick={onClick} aria-expanded={open} className="mt-4 text-sm font-semibold text-primary hover:underline">
      {open ? (lang === "ar" ? "عرض أقل" : "Show less") : lang === "ar" ? "عرض المزيد" : "Show more"}
    </button>
  );
}

export const SHORT_LIST = 4;

/* null: there is nothing earlier to compare with (a real store's first sales), so no percentage is made up.
   `lowerIsBetter`: a cost, where a rise is bad news (reportBits.tsx changeTone) */
export function Delta({ value, lowerIsBetter }: { value: number | null; lowerIsBetter?: boolean }) {
  const { lang } = usePrefs();
  if (value === null) {
    const none = real[lang].noCompare;
    return (
      <span title={none} aria-label={none} className="inline-flex items-center rounded-full bg-fg/10 px-2.5 py-0.5 text-[11px] font-bold text-muted">
        -
      </span>
    );
  }
  const good = changeTone(value, lowerIsBetter);
  const tone = good === "good" ? "bg-success-tint text-success" : good === "bad" ? "bg-rose-500/15 text-rose-600" : "bg-fg/10 text-muted";
  return (
    <span dir="ltr" className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${tone}`}>
      {/* no change: just 0%, no arrow pointing up or down */}
      {value !== 0 && <span aria-hidden className={value < 0 ? "rotate-180" : ""}>▲</span>}
      {Math.abs(value)}%
    </span>
  );
}

export type HelpKey = keyof (typeof content)["en"]["reports"]["help"];

/** The "?" next to a figure (reportBits.tsx InfoTip): a figure's own words, or the tour's sample page's by key */
export function HelpTip({ id, info }: { id?: HelpKey; info?: HelpInfo }) {
  const { lang } = usePrefs();
  return <InfoTip info={info ?? content[lang].reports.help[id as HelpKey]} />;
}

export const panel = "flex min-h-[15rem] flex-col rounded-2xl bg-card p-5 shadow-sm ring-1 ring-fg/10";

/** One card of a real report: its "?" and title, its refresh button, and what it shows. */
export function RealCard({ id, info, busy, refresh, wide, children }: { id: string; info: HelpInfo; busy: Partial<Record<string, boolean>>; refresh: (id: string) => void; wide?: boolean; children: React.ReactNode }) {
  const { lang } = usePrefs();
  return (
    <section className={`${panel} ${wide ? "md:col-span-2 lg:col-span-3" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="flex items-start gap-2 text-sm font-bold">
          <span className="pt-px"><HelpTip info={info} /></span>
          {info.title}
        </h3>
        <RefreshButton busy={!!busy[id]} onClick={() => refresh(id)} label={content[lang].reports.refresh} />
      </div>
      <div className={`mt-4 flex flex-1 flex-col transition-opacity duration-300 ${busy[id] ? "opacity-40" : ""}`}>{children}</div>
    </section>
  );
}

export function Stat({ delta, tone = "text-primary", children, note }: { delta?: number | null; tone?: string; children: React.ReactNode; note?: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
      {delta !== undefined && <Delta value={delta} />}
      <p className={`dk-kpi dk-kpi-lg text-4xl ${tone}`}>{children}</p>
      {note && <p className="text-xs text-muted">{note}</p>}
    </div>
  );
}

/** A rate with the two counts it comes from. */
export function Rate({ value, tone, labels, a, b }: { value: number; tone: string; labels: string[]; a: number; b: number }) {
  return (
    <div className="flex flex-1 flex-col justify-center">
      <p className={`dk-kpi dk-kpi-lg text-end text-4xl ${tone}`}><span dir="ltr"><AnimatedNumber value={value} decimals={pctDecimals(value)} />%</span></p>
      <div className="mt-4 h-3 overflow-hidden rounded-full bg-fg/10" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-brand transition-all duration-700" style={{ width: `${Math.min(value, 100)}%` }} />
      </div>
      <ul className="mt-5 space-y-3 text-sm">
        {[a, b].map((n, i) => (
          <li key={labels[i]} className="flex items-center justify-between">
            <span className="text-muted">{labels[i]}</span>
            <span className="font-bold"><AnimatedNumber value={n} /></span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Rows with a bar each; `shown` is what is written at the end of the row (the count when left out); `pay`: the row is a way
    to pay, shown by its logo. */
export function Bars({ rows }: { rows: { label: string; value: number; shown?: string; pay?: PaymentMethod }[] }) {
  const { lang } = usePrefs();
  const [open, setOpen] = useState(false);
  const max = Math.max(...rows.map((x) => x.value), 1);
  if (!rows.some((x) => x.value > 0)) return <EmptyState compact icon="reports" hint={content[lang].reports.noData} className="flex-1" />;
  return (
    <>
      <ul className="space-y-4">
        {rows.map((row, i) =>
          !open && i >= SHORT_LIST ? null : (
            <li key={`${row.label}-${i}`}>
              <div className="flex items-center justify-between gap-3 text-sm font-semibold">
                <span className="flex min-w-0 items-center gap-2.5">
                  {row.pay ? <PaymentMark method={row.pay} name={row.label} /> : <span dir="auto" className="min-w-0 truncate ltr:text-left rtl:text-right">{row.label}</span>}
                </span>
                <span className="shrink-0 text-muted">{row.shown ?? countNum(row.value)}</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-fg/10">
                <div className="h-full rounded-full bg-brand transition-all duration-700" style={{ width: `${(row.value / max) * 100}%` }} />
              </div>
            </li>
          ),
        )}
      </ul>
      {rows.length > SHORT_LIST && <MoreButton open={open} onClick={() => setOpen((v) => !v)} lang={lang} />}
    </>
  );
}

/** Nothing to show because Bastah does not count it yet (not a 0, which would look like a fact). */
export function NotTrackedPanel({ note }: { note: string }) {
  const { lang } = usePrefs();
  return (
    <EmptyState icon="clock" title={real[lang].notTracked} hint={note} />
  );
}

/** Three grey rows in place of a list of bars that is still loading */
export function ListPlaceholder() {
  return (
    <div className="space-y-4">
      {[0, 1, 2].map((i) => (
        <div key={i} className="space-y-2">
          <Placeholder className="h-3.5 w-2/5" />
          <Placeholder className="h-2 w-full" />
        </div>
      ))}
    </div>
  );
}

/** A grey block in place of a number or a list that is still loading */
export function Placeholder({ className }: { className: string }) {
  return <span aria-hidden className={`block animate-pulse rounded-lg bg-fg/10 motion-reduce:animate-none ${className}`} />;
}
