"use client";

import { useEffect, useState } from "react";
import { EmptyState } from "./dash/EmptyState";
import { content } from "./content";
import { usePrefs } from "./Prefs";
import { useKind } from "./store/memory";
import { storeAddress, storeUrl } from "./siteAddress";
import { useStoreVisits } from "./storeVisits";
import { sourceNames, type VisitCounts, type VisitStats } from "./visitStats";
import { dateText } from "./jordanTime";
import { AnimatedNumber, pointed, RefreshButton } from "./reportBits";
import { countNum } from "./arCount";
import { seen } from "./oldReportsWords";
import { Bars, HelpTip, ListPlaceholder, panel, Placeholder } from "./reportCards";

const NO_VISITS: VisitCounts = { visitors: 0, visits: 0, views: 0 };

/** No one has opened the store yet: says so, and gives the link to share */
function VisitorsEmpty() {
  const { lang } = usePrefs();
  const v = seen[lang];
  const { slug } = useKind("setup").value;
  return (
    <EmptyState
      icon="users"
      title={v.emptyTitle}
      hint={
        <>
          {v.emptyHint}
          <span className="mt-2 block text-xs">{v.ownVisits}</span>
        </>
      }
      action={
        slug ? (
          <p className="text-sm">
            <span className="text-muted">{v.shareLink}: </span>
            <a href={storeUrl(slug)} target="_blank" rel="noopener noreferrer" dir="ltr" className="font-semibold text-primary hover:underline">{storeAddress(slug)}</a>
          </p>
        ) : null
      }
    />
  );
}

/** The Visitors report of a signed-in store: five periods, a chart, where visits came from and the most viewed products */
export function VisitorsReport({ productNames }: { productNames: Map<number, string> }) {
  const { lang } = usePrefs();
  const v = seen[lang];
  const r = content[lang].reports;
  const { stats, loaded, reload } = useStoreVisits();
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"hours" | "days">("hours");
  const [hover, setHover] = useState<number | null>(null);
  const [at, setAt] = useState<Date | null>(null);
  useEffect(() => {
    if (stats) setAt(new Date());
  }, [stats]);
  const refresh = async () => {
    setBusy(true);
    await reload();
    setBusy(false);
  };

  if (loaded && stats && stats.days30.views === 0 && stats.lastHour.views === 0) return <VisitorsEmpty />;
  /* the server answered nothing usable (and there are no numbers from before): says so, with a way to ask again */
  if (loaded && !stats)
    return (
      <div role="alert" className="flex flex-col items-center rounded-2xl bg-card p-10 text-center shadow-sm ring-1 ring-fg/10">
        <p className="max-w-md text-sm text-rose-600">{v.failed}</p>
        <button type="button" onClick={() => void refresh()} disabled={busy} className="mt-4 rounded-xl border border-fg/15 px-4 py-2 text-sm font-semibold transition hover:bg-soft disabled:opacity-60">
          {v.retry}
        </button>
      </div>
    );
  const s: VisitStats | null = stats;
  /* still loading: grey blocks stand where the numbers will be, not zeros */
  const loading = !s;
  const tiles = [s?.lastHour, s?.today, s?.yesterday, s?.week, s?.days30].map((x) => x ?? NO_VISITS);
  const fading = `transition-opacity duration-300 ${busy ? "opacity-40" : ""}`;

  /* the chart: the last 24 hours by hour, or the last 30 days by day (Jordan time) */
  const hourName = (t: number) => dateText(t, lang, "time24");
  const dayName = (d: string) => dateText(d, lang, "dayMonthShort");
  const bars = mode === "hours"
    ? (s?.hours ?? []).map((h) => ({ label: hourName(h.at), visitors: h.visitors, views: h.views }))
    : (s?.days ?? []).map((d) => ({ label: dayName(d.day), visitors: d.visitors, views: d.views }));
  const peak = Math.max(...bars.map((b) => b.visitors), 1);
  const shown = bars[pointed(hover, bars.length) ?? bars.length - 1];

  /* products he deleted since are left out */
  const products = (s?.products ?? []).flatMap((p) => {
    const name = productNames.get(p.id);
    return name ? [{ label: name, value: p.views }] : [];
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card p-4 shadow-sm ring-1 ring-fg/10">
        <h3 className="flex items-start gap-2 text-sm font-bold">
          <span className="pt-px"><HelpTip info={v.help} /></span>
          {v.help.title}
        </h3>
        <div className="flex items-center gap-3">
          {loading && <span role="status" className="text-xs text-muted">{v.loading}</span>}
          {at && <span dir="ltr" className="text-xs text-muted">{v.updated} {dateText(at, lang, "timeSeconds")}</span>}
          <RefreshButton busy={busy} onClick={() => void refresh()} label={r.refresh} />
        </div>
      </div>

      {/* the last hour, today and yesterday on one row, the last 7 and 30 days under them */}
      <div className={`grid gap-6 sm:grid-cols-2 lg:grid-cols-6 ${fading}`}>
        {tiles.map((t, i) => (
          <section key={v.tiles[i]} className={`flex min-h-[11rem] flex-col rounded-2xl bg-card p-5 shadow-sm ring-1 ring-fg/10 ${i < 3 ? "lg:col-span-2" : "lg:col-span-3"} ${i === 4 ? "sm:col-span-2" : ""}`}>
            <h3 className="flex items-start gap-2 text-sm font-bold">
              <span className="pt-px"><HelpTip info={{ title: v.tiles[i], desc: v.tileHelp[i] }} /></span>
              {v.tiles[i]}
            </h3>
            {loading ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2">
                <Placeholder className="h-10 w-20" />
                <Placeholder className="h-3 w-32" />
              </div>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-1 text-center">
                <p className="dk-kpi dk-kpi-lg text-4xl text-primary"><span dir="ltr"><AnimatedNumber value={t.visitors} /></span></p>
                <p className="text-xs font-semibold text-muted">{v.visitors(t.visitors)}</p>
                <p className="mt-2 text-xs text-muted">{v.visits(t.visits)} · {v.views(t.views)}</p>
              </div>
            )}
          </section>
        ))}
      </div>

      <section className={`${panel} ${fading}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h3 className="flex items-start gap-2 text-sm font-bold">
            <span className="pt-px"><HelpTip info={v.chart} /></span>
            {v.chart.title}
          </h3>
          <div role="group" className="flex rounded-lg border border-fg/15 p-0.5 text-xs font-semibold">
            {(["hours", "days"] as const).map((m) => (
              <button key={m} type="button" aria-pressed={mode === m} onClick={() => { setMode(m); setHover(null); }} className={`rounded-md px-3 py-1.5 transition ${mode === m ? "bg-ink text-onink" : "text-muted hover:text-fg"}`}>
                {m === "hours" ? v.hours : v.days}
              </button>
            ))}
          </div>
        </div>
        {shown && (
          <div className="mt-4 rounded-xl bg-soft px-4 py-3 text-xs" dir="auto">
            <p className="font-bold">{shown.label}</p>
            <p className="mt-1 text-muted"><span className="font-semibold text-fg">{countNum(shown.visitors)}</span> {v.visitors(shown.visitors)} · {v.views(shown.views)}</p>
          </div>
        )}
        {loading && <Placeholder className="mt-4 h-36 w-full" />}
        <div dir="ltr" className={`mt-4 flex h-36 items-end gap-1 ${loading ? "hidden" : ""}`} role="img" aria-label={v.chart.title}>
          {bars.map((b, i) => (
            <button
              key={i}
              type="button"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              aria-label={`${b.label}: ${countNum(b.visitors)} ${v.visitors(b.visitors)}`}
              className={`flex-1 rounded-sm transition-all duration-500 ${hover === i ? "bg-deep" : b.visitors ? "bg-brand" : "bg-lavender-tint"}`}
              style={{ height: `${b.visitors ? Math.max((b.visitors / peak) * 100, 8) : 4}%` }}
            />
          ))}
        </div>
        {bars.length > 0 && (
          <div dir="ltr" className="mt-1.5 flex justify-between text-[11px] text-muted">
            <span>{bars[0].label}</span>
            <span>{bars[bars.length - 1].label}</span>
          </div>
        )}
      </section>

      <div className={`grid gap-6 lg:grid-cols-2 ${fading}`}>
        <section className={panel}>
          <h3 className="flex items-start gap-2 text-sm font-bold">
            <span className="pt-px"><HelpTip info={v.sources} /></span>
            {v.sources.title}
          </h3>
          <div className="mt-4 flex flex-1 flex-col">
            {loading ? <ListPlaceholder /> : <Bars rows={(s?.sources ?? []).map((x) => ({ label: sourceNames[lang][x.source], value: x.visits, shown: v.visits(x.visits) }))} />}
          </div>
        </section>
        <section className={panel}>
          <h3 className="flex items-start gap-2 text-sm font-bold">
            <span className="pt-px"><HelpTip info={v.products} /></span>
            {v.products.title}
          </h3>
          <div className="mt-4 flex flex-1 flex-col">
            {loading ? <ListPlaceholder /> : <Bars rows={products.map((x) => ({ label: x.label, value: x.value, shown: v.views(x.value) }))} />}
          </div>
        </section>
      </div>
    </div>
  );
}
