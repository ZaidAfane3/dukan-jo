"use client";

/* «تصفية»: the filter button of the orders page and of the archive, and its pop-up (the mock-up's). Within a group any
   choice matches, across groups all must. The choices are worked out from the orders the page shows (`rows`). The
   archive (`archive`) also filters by how the order ended and by when it was placed. */

import { useEffect, useRef, useState } from "react";
import { countNum } from "./arCount";
import { ammanFirst, inLang, KNOWN_CITIES } from "./safeOrder";
import { boardCopy, ordersCopy, type StatusKey } from "./ordersContent";
import { IC, PayMark, TwoTone, piecesOf, placeKey, type Row } from "./OrderBoard";
import { PAY_WORDS } from "./orderWords";

type Group = "status" | "time" | "city" | "prod" | "pay" | "pcs";
type Choices = Record<Group, Set<string>> & Record<string, Set<string>>;
/** A page's own group of choices, shown first (the return requests' state and reason): its choices and each row's own */
export type FilterSet = { key: string; title: string; choices: [string, string][]; of: (x: Row) => string };
const none = (): Choices => ({ status: new Set(), time: new Set(), city: new Set(), prod: new Set(), pay: new Set(), pcs: new Set() });
/* the statuses an archived order can have (components/orderArchive.ts) */
const ENDED = ["delivered", "cancelled", "refunded"] as const satisfies readonly StatusKey[];
/* placed in the last so many days */
const DAYS = [7, 30, 90] as const;
const pcsKey = (x: Row) => (piecesOf(x) >= 3 ? "3" : String(piecesOf(x)));

export function useOrderFilter(lang: "en" | "ar", rows: Row[], { archive = false, note, sets = [] }: { archive?: boolean; note?: string; sets?: FilterSet[] } = {}) {
  const b = boardCopy[lang];
  const o = ordersCopy[lang];
  const [of, setOf] = useState<Choices>(none);
  const [at, setAt] = useState<{ x: number; y: number; h: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);

  const n = Object.values(of).reduce((k, g) => k + g.size, 0);
  const match = (x: Row) =>
    sets.every((s) => !of[s.key]?.size || of[s.key].has(s.of(x))) &&
    (!of.status.size || of.status.has(x.deletedWhy ? "deleted" : x.status)) &&
    (!of.time.size || [...of.time].some((d) => x.created >= Date.now() - Number(d) * 86_400_000)) &&
    (!of.city.size || of.city.has(placeKey(x))) &&
    (!of.pay.size || (!!x.pay && of.pay.has(x.pay))) &&
    (!of.pcs.size || of.pcs.has(pcsKey(x))) &&
    (!of.prod.size || (x.items ?? []).some((it) => of.prod.has(it.name)));
  const toggle = (g: string, v: string) =>
    setOf((f) => {
      const next = new Set(f[g]);
      if (next.has(v)) next.delete(v);
      else next.add(v);
      return { ...f, [g]: next };
    });
  const names = (list: string[], label = (x: string) => x) => [...new Set(list.filter(Boolean))].map((x) => [x, label(x)]).sort((a, z) => a[1].localeCompare(z[1], lang));

  /* the pop-up sits under its button, inside the window; Esc or a click outside closes it */
  const place = () => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return null;
    const w = Math.min(380, window.innerWidth - 16);
    const rtl = document.documentElement.dir === "rtl";
    const x = Math.max(8, Math.min(rtl ? r.left : r.right - w, window.innerWidth - w - 8));
    return { x, y: r.bottom + 8, h: window.innerHeight - r.bottom - 20 };
  };
  useEffect(() => {
    if (!at) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!box.current?.contains(t) && !btn.current?.contains(t)) setAt(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setAt(null);
      btn.current?.focus();
    };
    const onResize = () => setAt(place());
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, [at]);

  const button = (
    <button ref={btn} type="button" className={`ob-btn ob-btn--ghost${n ? " ob-btn--onf" : ""}`} aria-haspopup="dialog" aria-expanded={!!at} onClick={() => setAt((x) => (x ? null : place()))}>
      <TwoTone {...IC.filter} size={18} />
      <span>{b.filter}</span>
      {n > 0 && <span className="ob-count">{n}</span>}
    </button>
  );
  const pop = at && (
    <div ref={box} className="ob ob-filter" role="dialog" aria-label={b.filterTitle} style={{ left: at.x, top: at.y, maxHeight: at.h }}>
      <div className="hd">
        <b>{b.filterTitle}</b>
        {n > 0 && <button type="button" className="clear" onClick={() => setOf(none())}>{b.clearAll}</button>}
      </div>
      {([
        ...sets.map((s) => [s.key, s.title, s.choices]),
        ...(archive
          ? [
              ["status", b.filterStatus, [...ENDED.map((k) => [k, o.statuses[k]]), ["deleted", o.deleted]]],
              ["time", b.filterTime, DAYS.map((d) => [String(d), b.filterDays[d]])],
            ]
          : []),
        ["city", b.city, ammanFirst(names(rows.map(placeKey), (c) => inLang(c, KNOWN_CITIES, lang)), ([c]) => c)],
        ["prod", b.product, names(rows.flatMap((x) => (x.items ?? []).map((it) => it.name)))],
        ["pay", b.payment, (["cliq", "cash", "card"] as const).map((k) => [k, PAY_WORDS[k][lang]])],
        ["pcs", b.pieces, b.pieceChoices.map((l, i) => [String(i + 1), l])],
      ] as [string, string, string[][]][]).map(([g, h, list]) => (
        <section key={g}>
          <h4>{h}</h4>
          <div className="chips">
            {list.map(([v, l]) => (
              <button key={v} type="button" className="chip" aria-pressed={!!of[g]?.has(v)} onClick={() => toggle(g, v)}>
                {g === "pay" ? <PayMark pay={v as "cliq" | "cash" | "card"} way="none" lang={lang} /> : <span dir="auto">{l}</span>}
              </button>
            ))}
          </div>
        </section>
      ))}
      <div className="ft">
        <span>{note ?? (n ? b.showing.replace("{x}", countNum(rows.filter(match).length)).replace("{y}", countNum(rows.length)) : b.allShown)}</span>
        <button type="button" className="ob-btn ob-btn--ink ob-btn--sm" onClick={() => setAt(null)}>{b.done}</button>
      </div>
    </div>
  );
  return { n, match, open: !!at, button, pop };
}
