"use client";

/* The report file's columns in «إنشاء تقرير» (components/ReportsPanels.tsx CreateForm): the owner's pick of 20 Dec 2026,
   IDEA 2 «مجموعات جاهزة وأقسام» / "Ready-made sets + groups" of Downloads/Dukkan-QA/column-picker-ideas.html, as he
   trimmed it the same day (no ready-made cards: a new report simply starts with the type's «نظرة سريعة» / Quick look
   columns switched on): the type's columns in folding sections with a switch each (the app's Switch) and a plain on/off
   switch per section, a «؟» beside every column that says what it counts (reportColumnsContent.ts), and the dark bar at
   the bottom that always says what the file will hold.
   Rules in reportPicker.ts; styles in reportPanel.css ("the column picker"). */

import { useEffect, useId, useRef, useState } from "react";
import { Switch } from "./dash/Switch";
import { toast } from "./dash/Toast";
import { InfoTip } from "./reportBits";
import { columnsOf } from "./reportColumns";
import { columnHelp, groupName } from "./reportColumnsContent";
import { groupOn, groupsOf, pickedOnly, withColumn, withGroup, type GroupKey } from "./reportPicker";
import { reportsCopy } from "./reportsContent";

/* the sections' icons, two-tone like every Bastah icon (reports.css .rp-tt: a Dark line over one Lavender-tint shape) */
const GROUP_ICONS: Record<GroupKey, React.ReactNode> = {
  money: (<><rect className="tn" x="9" y="9" width="6" height="6" rx="3" /><rect x="2.5" y="6" width="19" height="12" rx="2.5" /><circle cx="12" cy="12" r="2.8" /><path d="M6 9.5v.01M18 14.5v.01" /></>),
  orders: (<><path className="tn" d="M12 3.2 20 7.5 12 11.8 4 7.5z" /><path d="M12 3.2 20 7.5v9L12 20.8 4 16.5v-9z" /><path d="M4 7.5 12 11.8 20 7.5M12 11.8v9" /></>),
  pay: (<><rect className="tn" x="3" y="8.5" width="18" height="3.5" /><rect x="3" y="5.5" width="18" height="13" rx="2.5" /><path d="M3 9h18M7 15h3" /></>),
  costs: (<><path className="tn" d="M4 19V15l4.5-4 3.5 2.5L20 7v12z" /><path d="M4 15l4.5-4 3.5 2.5L20 7" /><path d="M15.5 7H20v4.5M4 4v15.5h16.5" /></>),
  tax: (<><path className="tn" d="M6 3.5h12v17l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4z" /><path d="M6 3.5h12v17l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4z" /><path d="M9.5 13.5l5-5M9.6 8.8v.01M14.4 13.2v.01" /></>),
  stock: (<><rect className="tn" x="5" y="12" width="6.5" height="6.5" rx="1" /><rect x="5" y="12" width="6.5" height="6.5" rx="1" /><rect x="12.5" y="12" width="6.5" height="6.5" rx="1" /><rect x="8.7" y="5" width="6.5" height="7" rx="1" /><path d="M3 18.5h18" /></>),
  visits: (<><circle className="tn" cx="12" cy="12" r="3.6" /><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3.6" /></>),
  details: (<><path className="tn" d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3-8.7 8.7z" /><path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3-8.7 8.7z" /><circle cx="8" cy="8" r="1.4" /></>),
};
const Icon = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <svg className={`rp-tt ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {children}
  </svg>
);

/* how long a section takes to fold (reportPanel.css .rp-grp-b), after which its switches leave the page */
const FOLD_MS = 340;
const reduced = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** section: the report type (saved section number); columns: the ones in the file now, in the type's order; noProfit: his
    plan has no costs and profit, so those columns are not offered */
export function ColumnPicker({ lang, section, columns, noProfit, onChange }: { lang: "ar" | "en"; section: number; columns: string[]; noProfit?: boolean; onChange: (next: string[]) => void }) {
  const w = reportsCopy[lang].files.picker;
  const uid = useId();
  const offered = columnsOf(section);
  const nameOf = (id: string) => {
    const c = offered.find((x) => x.id === id);
    return c ? (lang === "ar" ? c.ar : c.en) : id;
  };
  const groups = groupsOf(section, noProfit);
  const have = new Set(columns);

  /* the open sections (all closed at first, owner 20 Dec 2026: a short list of names and counts) and the ones on the
     page: a closing one stays until it has folded, a closed one's switches are not drawn */
  const [open, setOpen] = useState<Set<GroupKey>>(() => new Set());
  const [shown, setShown] = useState<Set<GroupKey>>(() => new Set());
  const timers = useRef(new Map<GroupKey, number>());
  useEffect(() => {
    const t = timers.current;
    return () => t.forEach((id) => window.clearTimeout(id));
  }, []);
  const fold = (k: GroupKey, to: boolean) => {
    window.clearTimeout(timers.current.get(k));
    setOpen((s) => {
      const n = new Set(s);
      if (to) n.add(k);
      else n.delete(k);
      return n;
    });
    if (to) setShown((s) => new Set(s).add(k));
    else
      timers.current.set(
        k,
        window.setTimeout(() => setShown((s) => {
          const n = new Set(s);
          n.delete(k);
          return n;
        }), reduced() ? 0 : FOLD_MS),
      );
  };

  /* a change that would leave the file with no column is refused, and says so */
  const pick = (next: string[] | null) => {
    if (next) onChange(next);
    else toast({ title: w.needOne, tone: "bad", duration: 2400 });
  };

  return (
    <div className="rp-pick">
      <h3 className="rp-pick-t">{w.title}</h3>
      <div className="rp-grps">
        {groups.map((g) => {
          const isOpen = open.has(g.key);
          const n = g.ids.filter((id) => have.has(id)).length;
          const name = groupName(g.key, lang);
          return (
            <div key={g.key} className={`rp-grp${isOpen ? " is-open" : ""}`} data-g={g.key}>
              <div className="rp-grp-h">
                <button type="button" className="rp-grp-t" aria-expanded={isOpen} aria-controls={`${uid}-${g.key}`} onClick={() => fold(g.key, !isOpen)}>
                  <Icon className="rp-grp-i">{GROUP_ICONS[g.key]}</Icon>
                  <span className="rp-grp-nm">
                    <b>{name}</b>
                    <span>{w.inGroup(n, g.ids.length)}</span>
                  </span>
                  <svg className="rp-grp-chev" viewBox="0 0 24 24" aria-hidden><path d="M6 9l6 6 6-6" /></svg>
                </button>
                <Switch checked={groupOn(section, columns, g.key, noProfit)} onCheckedChange={(v) => pick(withGroup(section, columns, g.key, v, noProfit))} aria-label={w.groupAll(name)} />
              </div>
              <div className="rp-grp-b" id={`${uid}-${g.key}`} inert={!isOpen}>
                <div className="rp-grp-in">
                  {shown.has(g.key) && (
                    <div className="rp-opts">
                      {g.ids.map((id) => {
                        const sid = `${uid}-c-${id}`;
                        const label = nameOf(id);
                        return (
                          <label key={id} htmlFor={sid} className={`rp-opt${have.has(id) ? " is-on" : ""}`}>
                            <span className="rp-opt-nm">{label}</span>
                            <InfoTip align="end" info={{ title: label, desc: columnHelp(section, id, lang) }} />
                            <Switch id={sid} checked={have.has(id)} onCheckedChange={(v) => pick(withColumn(section, columns, id, v))} aria-label={label} />
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** The bar that always says what the file will hold: how many columns and their names (owner, 20 Dec 2026: no "CSV ·
    20 rows, one per day" in it). It floats just above «إنشاء تقرير» the whole time the panel scrolls, see-through so
    what is under it shows (reportPanel.css .rp-sum) */
export function ColumnSummary({ lang, section, columns }: { lang: "ar" | "en"; section: number; columns: string[] }) {
  const w = reportsCopy[lang].files.picker;
  const offered = columnsOf(section);
  const nameOf = (id: string) => {
    const c = offered.find((x) => x.id === id);
    return c ? (lang === "ar" ? c.ar : c.en) : id;
  };
  /* the columns he picked: a day file's «اليوم» is in the file but not in the bar (owner, 20 Dec 2026) */
  const picked = pickedOnly(section, columns);
  /* the count in the bar grows for a moment when it changes (not when the panel opens) */
  const countRef = useRef<HTMLElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const el = countRef.current;
    if (!el || reduced()) return;
    el.classList.remove("is-bump");
    void el.offsetWidth;
    el.classList.add("is-bump");
  }, [picked.length]);

  return (
    <div className="rp-sum-dock">
      <div className="rp-sum">
        <span className="rp-sum-n">
          <b ref={countRef}>{picked.length}</b>
          <span>{w.inFile(picked.length)}</span>
        </span>
        <span className="rp-sum-c" aria-hidden>
          {picked.map((id) => (
            <span key={id}>{nameOf(id)}</span>
          ))}
        </span>
      </div>
    </div>
  );
}
