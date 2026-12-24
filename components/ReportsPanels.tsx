"use client";

/* «إدارة التقارير» and «إنشاء تقرير» on the Reports page (components/Reports.tsx), from the owner's
   mock-up: two side panels over the page, and the toasts they leave.

   Creating a report keeps it in his list (store/reports.ts, on his other devices too) and makes its file
   at once: a real CSV download, or the print window on a clean report page where "Save as PDF" makes the PDF; then
   «إدارة التقارير» opens with it at the top of the list. «تنزيل» in
   the list makes the file again from the numbers as they are now; «حذف» takes it out of the list. Both panels are there
   only while Diwan has report files on (platform setting reports_features.files); the server keeps no list when off. */

import { useCallback, useEffect, useRef, useState } from "react";
import { usePlan } from "./planClient";
import { cleanLine } from "./safe";
import { leaveFirst, useChanged, useLeaveGuard } from "./leaveGuard";
import { reportsCopy } from "./reportsContent";
import { downloadCsv, OFFERED_RANGES, PICKED_RANGE, printReport, reportFileName, reportPeriod, reportTable, type ReportInputs, type SavedReport } from "./reportFiles";
import { columnsOf, pickedColumns, TYPE_ORDER } from "./reportColumns";
import { ColumnPicker, ColumnSummary } from "./ReportColumnPicker";
import { hiddenColumns, inTypeOrder, pickedOnly, quickColumns, shownColumns } from "./reportPicker";
import { jordanParts, dateText } from "./jordanTime";
import type { Period } from "./storeNumbers";
import { EmptyState } from "./dash/EmptyState";
import { Select } from "./dash/Select";
import { Skeleton } from "./Skeleton";
import { ToastHost, toast as showToast } from "./dash/Toast";
import type { Outcome } from "./store/backend";
import { tempId } from "./store/item";
import { addItem, removeItem, setItem, useKind } from "./store/memory";
import { KindFailed, notKept } from "./store/words";
import { StatefulButton } from "./StatefulButton";
import { useSaid, useSending } from "./useSending";
import "./reportPanel.css";

/* the longest name a saved report may have */
const REPORT_NAME_MAX = 60;

/* The panels' icons, drawn like every Bastah icon: a Dark outline over one pale Lavender tint shape (reports.css .rp-tt) */
const FILE_D = "M14 2H8C5.79086 2 4 3.79086 4 6V18C4 20.2091 5.79086 22 8 22H16C18.2091 22 20 20.2091 20 18V8L14 2ZM14 2V5C14 6.65685 15.3431 8 17 8H20M8 13H12M8 17H16";
const FILE_TINT = "M14 2H8C5.79086 2 4 3.79086 4 6V18C4 20.2091 5.79086 22 8 22H16C18.2091 22 20 20.2091 20 18V8L14 2Z";
const DL_D = "M12 3V14M8 10L12 14L16 10M4 18V19C4 20.1046 4.89543 21 6 21H18C19.1046 21 20 20.1046 20 19V18";
const DL_TINT = "M4 18H20V19C20 20.1046 19.1046 21 18 21H6C4.89543 21 4 20.1046 4 19Z";
const TRASH_D = "M10 2H14M4 7H20M6 7H18V19C18 20.6569 16.6569 22 15 22H9C7.34315 22 6 20.6569 6 19V7ZM10 11L10 18M14 11L14 18";
const TRASH_TINT = "M6 7H18V19C18 20.6569 16.6569 22 15 22H9C7.34315 22 6 20.6569 6 19V7Z";
const EDIT_D = "M4 20H8L18.5 9.5C19.6046 8.39543 19.6046 6.60457 18.5 5.5C17.3954 4.39543 15.6046 4.39543 14.5 5.5L4 16V20ZM13 7L17 11";
const EDIT_TINT = "M4 20H8L18.5 9.5C19.6046 8.39543 19.6046 6.60457 18.5 5.5C17.3954 4.39543 15.6046 4.39543 14.5 5.5L4 16V20Z";

export function TwoTone({ d, tint, size = 20 }: { d: string; tint?: string; size?: number }) {
  return (
    <svg className="rp-tt" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {tint && <path className="tn" d={tint} />}
      <path d={d} />
    </svg>
  );
}
const FileIcon = ({ size = 20 }: { size?: number }) => <TwoTone d={FILE_D} tint={FILE_TINT} size={size} />;

export type PanelKind = "manage" | "create" | null;

/* the store's first order (ms), for the years a period can be picked from; null when it has none (or its orders
   are still loading) */
function firstOrderAt(input: ReportInputs | null): number | null {
  let t = Infinity;
  for (const o of input?.orders ?? []) if (o.created > 0 && o.created < t) t = o.created;
  return Number.isFinite(t) ? t : null;
}

/** inputs: what a file is made from, now; null while the store's numbers are still loading (a file then would be empty) */
export function ReportsPanels({ open, setOpen, lang, inputs }: { open: PanelKind; setOpen: (v: PanelKind) => void; lang: "ar" | "en"; inputs: () => ReportInputs | null }) {
  const w = reportsCopy[lang].files;
  /* his plan has no costs and profit: their columns are in no file, picker or count here (reportColumns.ts PROFIT_COLUMNS) */
  const plan = usePlan();
  const noProfit = !!plan && !plan.features.reportProfit;
  const { state, shown: list } = useKind("reports");
  /* the reports whose files are being made (their download buttons wait; one each, so another's press frees none) */
  const [making, setMaking] = useState<ReadonlySet<number>>(() => new Set());
  const startMaking = (id: number) => setMaking((m) => new Set(m).add(id));
  const doneMaking = (id: number) =>
    setMaking((m) => {
      const n = new Set(m);
      n.delete(id);
      return n;
    });
  /* the report «تعديل» opened in the create panel (its type, period, format and columns), null for a new one */
  const [editing, setEditing] = useState<SavedReport | null>(null);

  /* the toasts they leave, in the shared stack (components/dash/Toast.tsx), for 3.6s */
  const toast = useCallback((title: string, line: string, bad?: boolean) => {
    showToast({ title, sub: <span dir="auto">{line}</span>, tone: bad ? "bad" : "good", duration: 3600 });
  }, []);

  /* the report's file from his numbers as they are now: the CSV downloads, the PDF opens the print window. False when
     the numbers could not be read (nothing is downloaded then) */
  const makeFile = async (r: SavedReport): Promise<boolean> => {
    const input = inputs();
    if (!input) return false;
    const table = await reportTable(r, { ...input, noProfit });
    if (!table) return false;
    if (r.format === 1) printReport(table, w.types[r.section], lang);
    else downloadCsv(table, reportFileName(r.name, "csv", lang, input.now));
    return true;
  };

  /* `id`: the form's own. The outcome when it was not kept: the form says why and stays. */
  const create = async (v: ReportChoice, id: string): Promise<Outcome> => {
    /* an edit keeps the report's id (its place in the list); no file is made, he downloads it when he wants. One deleted
       meanwhile comes back at the top, so the edit is never lost. */
    if (editing) {
      const was = await setItem("reports", editing, { ...editing, period: undefined, ...v });
      const gone = was.result === "changed" && was.items?.reports?.some((x) => !x.value);
      const kept = gone ? await addItem("reports", id, v) : was;
      if (kept.result !== "ok") {
        /* changed elsewhere meanwhile: what he has here stays, and his next save is made from the newest */
        const now = kept.result === "changed" ? kept.items?.reports?.find((x) => x.value)?.value : null;
        if (now) setEditing(now);
        return kept;
      }
      setEditing(null);
      setOpen("manage");
      toast(w.updated, v.name);
      return kept;
    }
    const kept = await addItem("reports", id, v);
    if (kept.result !== "ok") return kept;
    /* as it is kept: its id is the time it was made */
    const r = kept.items?.reports?.find((x) => x.value)?.value;
    if (r) void made(r);
    else setOpen("manage");
    return kept;
  };
  const made = async (r: SavedReport) => {
    /* he lands in «إدارة التقارير» with the new report at the top of his list (owner, 20 Dec 2026) */
    setOpen("manage");
    /* its row in the list waits while the file is made, like «تنزيل» (no second file from a press meanwhile) */
    startMaking(r.id);
    try {
      const ok = await makeFile(r);
      if (!ok) return toast(w.notMade, r.name, true);
      toast(w.saved, r.format ? w.printHint : reportFileName(r.name, "csv", lang));
    } finally {
      doneMaking(r.id);
    }
  };

  const download = async (r: SavedReport) => {
    startMaking(r.id);
    try {
      const ok = await makeFile(r);
      if (!ok) toast(w.notMade, r.name, true);
      /* the PDF's print window says the rest (as in the mock-up, no toast for it) */
      else if (!r.format) toast(w.downloaded, reportFileName(r.name, "csv", lang));
    } finally {
      doneMaking(r.id);
    }
  };

  const remove = async (r: SavedReport) => {
    const out = await removeItem("reports", r.id);
    toast(out.result === "ok" ? w.deleted : notKept[lang][out.result], r.name, out.result !== "ok");
  };

  return (
    <div className="rp-layer">
      {open && (
        <Drawer
          label={open === "manage" ? w.manageTitle : editing ? w.editTitle : w.createTitle}
          onClose={() =>
            leaveFirst(() => {
              setEditing(null);
              setOpen(null);
            })
          } closeLabel={open === "manage" ? w.close : w.cancel} bare={open === "create"}>
          {open === "manage" ? (
            <Manage
              list={list}
              state={state}
              lang={lang}
              noProfit={noProfit}
              making={making}
              onDownload={download}
              onDelete={remove}
              onEdit={(r) => {
                setEditing(r);
                setOpen("create");
              }}
              onCreate={() => {
                setEditing(null);
                setOpen("create");
              }}
            />
          ) : (
            <CreateForm
              key={editing?.id ?? "new"}
              lang={lang}
              noProfit={noProfit}
              initial={editing}
              firstAt={firstOrderAt(inputs())}
              onCancel={() =>
                leaveFirst(() => {
                  const back = !!editing;
                  setEditing(null);
                  setOpen(back ? "manage" : null);
                })
              }
              onCreate={create}
            />
          )}
        </Drawer>
      )}
      {/* the toasts: the shared stack */}
      <ToastHost />
    </div>
  );
}

/* A side panel: slides in from the end side over a dimmed page; Esc, the ✕ or a tap on the page closes it, and the
   focus goes back to the button that opened it. bare: the panel draws its own header (the create panel, CreateForm) */
function Drawer({ label, onClose, closeLabel, bare, children }: { label: string; onClose: () => void; closeLabel: string; bare?: boolean; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  /* the latest close, so the keys listener and the focus it gives back are set up once per opening */
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const keys = (e: KeyboardEvent) => {
      /* (one a dropdown's list inside already used closes only that list) */
      if (e.key === "Escape") return e.defaultPrevented ? undefined : close.current();
      /* the focus stays inside the panel */
      if (e.key !== "Tab" || !box.current) return;
      const all = Array.from(box.current.querySelectorAll<HTMLElement>("button:not(:disabled), input, select, [tabindex='0']"));
      if (!all.length) return;
      const first = all[0];
      const last = all[all.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", keys);
    return () => {
      document.removeEventListener("keydown", keys);
      opener?.focus?.();
    };
  }, []);
  return (
    <>
      <div className="rp-scrim" onClick={onClose} aria-hidden />
      <div ref={box} className="rp-drawer" role="dialog" aria-modal="true" aria-label={label}>
        {!bare && (
          <header>
            <FileIcon size={22} />
            <b>{label}</b>
            <span style={{ flex: 1 }} />
            <button type="button" className="rp-x" onClick={onClose} aria-label={closeLabel}>
              ✕
            </button>
          </header>
        )}
        {children}
      </div>
    </>
  );
}

/** The day a saved report was made, as the Manage list shows it: the Jordan day (the file's own "Created" line), whatever
    time zone the browser is set to */
export const savedReportDay = (t: number, lang: "ar" | "en") =>
  dateText(t, lang, "dayShort");

function Manage({ list, state, lang, noProfit, making, onDownload, onDelete, onEdit, onCreate }: { list: SavedReport[]; state: "loading" | "ready" | "failed"; lang: "ar" | "en"; noProfit: boolean; making: ReadonlySet<number>; onDownload: (r: SavedReport) => void; onDelete: (r: SavedReport) => void; onEdit: (r: SavedReport) => void; onCreate: () => void }) {
  const w = reportsCopy[lang].files;
  const day = (t: number) => savedReportDay(t, lang);
  /* how many of the columns offered now the report has (a hidden step-1 column it keeps is not counted), as the create
     panel's bar counts them: a day file's «اليوم» is not one he picks (reportPicker.ts pickedOnly) */
  const columnsLine = (r: SavedReport) => {
    const offered = pickedOnly(r.section, columnsOf(r.section, noProfit).map((c) => c.id));
    const picked = shownColumns(r.section, pickedColumns(r.section, r.columns), noProfit);
    return w.columnsLine(offered.filter((id) => picked.includes(id)).length, offered.length);
  };
  return (
    <>
      <div className="body">
        {state === "failed" ? (
          <KindFailed lang={lang} kinds={["reports"]} />
        ) : state === "loading" ? (
          <Skeleton className="h-16 w-full" />
        ) : list.length ? (
          <ul className="rp-rl">
            {list.map((r) => (
              <li key={r.id}>
                <span className="rp-fi">{r.format ? "PDF" : "CSV"}</span>
                <span className="rp-rlm">
                  <b><bdi className="cut-end">{r.name}</bdi></b>
                  <small>
                    {w.types[r.section]} · {r.range < PICKED_RANGE ? w.ranges[r.range] : reportsCopy[lang].periodName(reportPeriod(r))} · {columnsLine(r)} · {day(r.id)}
                  </small>
                </span>
                <button type="button" className="rp-ri" onClick={() => onDownload(r)} disabled={making.has(r.id)} aria-label={`${w.download} ${r.name}`} title={w.download}>
                  <TwoTone d={DL_D} tint={DL_TINT} />
                </button>
                <button type="button" className="rp-ri" onClick={() => onEdit(r)} aria-label={`${w.edit} ${r.name}`} title={w.edit}>
                  <TwoTone d={EDIT_D} tint={EDIT_TINT} />
                </button>
                <button type="button" className="rp-ri rp-rdel" onClick={() => onDelete(r)} aria-label={`${w.remove} ${r.name}`} title={w.remove}>
                  <TwoTone d={TRASH_D} tint={TRASH_TINT} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState compact icon={<FileIcon size={32} />} title={w.empty} hint={w.emptyHint} />
        )}
      </div>
      <footer>
        <button type="button" className="rp-btn rp-btn--ink" onClick={onCreate}>
          + {w.createTitle}
        </button>
      </footer>
    </>
  );
}

/* «إنشاء تقرير»: the owner's spec of 18 Dec 2026 (styles in reportPanel.css).
   Solid file icons on the two format cards, and a live preview under the form: a spreadsheet for CSV, a printed page
   for PDF, showing the name, the type and the period as he fills them in. The drawings' hex colours are the spec's own
   (it fixes them), as are the grey placeholder bars: decoration, never figures. */

const FILE_SHAPE = "M4 1 H27 L39 13 V46 a3 3 0 0 1 -3 3 H4 a3 3 0 0 1 -3 -3 V4 a3 3 0 0 1 3 -3 Z";
const FILE_FOLD = "M27 1 L39 13 H30 a3 3 0 0 1 -3 -3 Z";
function FormatIcon({ pdf, className }: { pdf: boolean; className: string }) {
  return (
    <svg className={className} viewBox="0 0 40 50" aria-hidden="true">
      <path d={FILE_SHAPE} fill={pdf ? "#B42318" : "#1B6E37"} />
      <path d={FILE_FOLD} fill="#FFFFFF" fillOpacity="0.38" />
      {pdf ? (
        <path d="M7 14 H24 M7 19 H26 M7 24 H18" fill="none" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
      ) : (
        <path d="M7 13 H26 V25 H7 Z M7 19 H26 M13.3 13 V25 M19.6 13 V25" fill="none" stroke="#FFFFFF" strokeWidth="1.5" strokeLinejoin="round" />
      )}
      <text x="20" y="42.5" textAnchor="middle" direction="ltr" fontFamily="Readex Pro, system-ui, sans-serif" fontSize="10" fontWeight="700" fill="#FFFFFF">
        {pdf ? "PDF" : "CSV"}
      </text>
    </svg>
  );
}

/* the preview's grey cells: widths as in the spec (the sheet's rows, the page's chart bars and table rows) */
const SHEET_ROWS = [
  [70, 55, 60, 45], [80, 40, 55, 35], [65, 50, 45, 40], [75, 35, 60, 30], [60, 45, 50, 45],
  [85, 40, 40, 35], [70, 55, 55, 30], [65, 35, 45, 40], [75, 45, 50, 35],
];
const BARS = [38, 52, 44, 70, 58, 84, 66, 92, 74, 60];
const TABLE_ROWS = [[70, 60, 55], [80, 50, 60], [65, 45, 50], [75, 55, 45], [60, 40, 55]];
const TABLE_FLEX = [3, 2, 2];
const css = (v: Record<string, string | number>) => v as React.CSSProperties;

/* the CSV / PDF choice: format 0 = CSV, 1 = PDF (what he had chosen is what's saved, as before) */
const PDF = 1;

/** What the form gives: the report's name, type, period (a picked one with its month, quarter or year), file and
    the columns he ticked */
type ReportChoice = { name: string; section: number; range: number; format: number; period?: Period; columns: string[] };

function CreateForm({ lang, noProfit, initial, onCancel, onCreate, firstAt }: { lang: "ar" | "en"; noProfit: boolean; initial: SavedReport | null; onCancel: () => void; onCreate: (v: ReportChoice, id: string) => Promise<Outcome>; firstAt: number | null }) {
  const w = reportsCopy[lang].files;
  /* the starting values: the first type, this month, a CSV; editing: the report's own (a period no longer offered is
     read as this month) */
  const [name, setName] = useState(initial?.name ?? "");
  const [section, setSection] = useState(initial?.section ?? 0);
  const [range, setRange] = useState(initial && OFFERED_RANGES.includes(initial.range) ? initial.range : OFFERED_RANGES[0]);
  /* any month, quarter or year (Jordan time): from the store's first order's year to this one, none in the future */
  const now = Date.now();
  const today = jordanParts(now);
  const firstYear = jordanParts(firstAt ?? now).y;
  const kept = initial?.period;
  const years = Array.from({ length: Math.max(1, today.y - Math.min(firstYear, kept && "year" in kept ? kept.year : today.y) + 1) }, (_, i) => today.y - i);
  const [year, setYear] = useState(kept && "year" in kept ? kept.year : today.y);
  const [month, setMonth] = useState(kept?.kind === "month" ? kept.month : today.m);
  const [quarter, setQuarter] = useState(kept?.kind === "quarter" ? kept.quarter : Math.ceil(today.m / 3));
  const lastMonth = year === today.y ? today.m : 12;
  const lastQuarter = year === today.y ? Math.ceil(today.m / 3) : 4;
  /* the period the picked range keeps (3 any month, 4 any quarter, 5 any year); null: this month, which keeps none */
  const picked: Period | null =
    range === PICKED_RANGE
      ? { kind: "month", year, month: Math.min(month, lastMonth) }
      : range === PICKED_RANGE + 1
        ? { kind: "quarter", year, quarter: Math.min(quarter, lastQuarter) }
        : range === PICKED_RANGE + 2
          ? { kind: "year", year }
          : null;
  const [format, setFormat] = useState(initial?.format ?? 0);
  /* the columns in the file: a new report starts on the type's «نظرة سريعة» / Quick look columns, an edited one on its
     own (an older report with none saved: the columns its file had), a day file's day always in (reportPicker.ts) */
  const [columns, setColumns] = useState<string[]>(() => (initial ? inTypeOrder(initial.section, pickedColumns(initial.section, initial.columns)) : quickColumns(0, noProfit)));
  /* what the picker and the file have (`shown`), and the ones he had ticked that his plan hides: kept with the report */
  const shown = shownColumns(section, columns, noProfit);
  const hidden = hiddenColumns(section, columns, noProfit);
  /* the columns he had ticked for each type he left, so going back to it finds them as they were (owner, 22 Dec 2026) */
  const left = useRef<Record<number, string[]>>({});
  const [bad, setBad] = useState(false);
  const form = useSending();
  const [id] = useState(tempId);
  const [why, setWhy] = useSaid([name, section, picked ?? range, format, columns]);
  useLeaveGuard(useChanged([name, section, picked ?? range, format, columns]) && !form.saved, form.busy);
  const input = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLElement>(null);
  const playTimer = useRef<number | undefined>(undefined);
  /* the name is the first thing he types: it has the focus as the panel opens */
  useEffect(() => {
    const t = window.setTimeout(() => input.current?.focus(), 60);
    return () => window.clearTimeout(t);
  }, []);
  /* the spec's rpPlay: the preview rises in (about 1 s) as the panel opens and each time the format changes; nothing
     with reduced motion. "is-playing" is set here, outside React's className, and taken off after 1.3 s */
  useEffect(() => {
    const el = root.current;
    if (!el || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    el.classList.remove("is-playing");
    void el.getBoundingClientRect();
    el.classList.add("is-playing");
    window.clearTimeout(playTimer.current);
    playTimer.current = window.setTimeout(() => el.classList.remove("is-playing"), 1300);
  }, [format]);
  useEffect(() => () => window.clearTimeout(playTimer.current), []);
  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = cleanLine(name.replace(/\s+/g, " "), REPORT_NAME_MAX);
    if (clean.length < 2) {
      setBad(true);
      input.current?.focus();
      return;
    }
    /* the picker never leaves the file with none (reportPicker.ts); its columns as the type offers them now */
    /* (a report of hidden columns only, left as it was: his own choice, not the Quick look ones standing in for it) */
    const mine = columns.length > hidden.length && pickedOnly(section, columns).length > hidden.length;
    const ticked = inTypeOrder(section, initial && !mine ? columns : [...shown, ...(initial ? hidden : [])]);
    if (!pickedOnly(section, ticked).length) return showToast({ title: w.picker.needOne, tone: "bad", duration: 2400 });
    /* a fixed period keeps no `period` (an edit from a picked one to a fixed one drops it) */
    const r = await form.send(() => onCreate({ name: clean, section, range, format, ...(range >= PICKED_RANGE && picked ? { period: picked } : {}), columns: ticked }, id), (x) => x.result === "ok");
    if (r && r.result !== "ok") setWhy(notKept[lang][r.result]);
  };
  const typed = name.trim();
  const meta = `${w.types[section]} · ${range >= PICKED_RANGE && picked ? reportsCopy[lang].periodName(picked) : w.ranges[range]}`;
  const yearField = (
    <label className="rp-field">
      <span className="rp-label">{w.pickYear}</span>
      <select className="rp-select" value={year} onChange={(e) => setYear(Number(e.target.value))}>
        {years.map((y) => (
          <option key={y} value={y}>{y}</option>
        ))}
      </select>
    </label>
  );
  const pdf = format === PDF;
  return (
    <section ref={root} className={`rp rp-cr${pdf ? " is-pdf" : ""}`} dir={lang === "ar" ? "rtl" : "ltr"} lang={lang} aria-labelledby="rp-title">
      <form onSubmit={submit} noValidate className="contents">
        <header className="rp-head">
          <svg className="rp-head-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" /><path d="M14 2v4a2 2 0 0 0 2 2h4" /><path d="M8 13h8" /><path d="M8 17h5" /></svg>
          <h2 className="rp-title" id="rp-title">{initial ? w.editTitle : w.createTitle}</h2>
          <button className="rp-close" type="button" aria-label={w.cancel} onClick={onCancel}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg>
          </button>
        </header>
        <div className="rp-body">
          <div className="rp-form">
            <div className="rp-field">
              <label className="rp-label" htmlFor="rp-name">{w.name}</label>
              <input
                ref={input}
                id="rp-name"
                className={`rp-input${bad ? " bad" : ""}`}
                type="text"
                value={name}
                maxLength={REPORT_NAME_MAX}
                placeholder={w.placeholder}
                aria-invalid={bad}
                aria-describedby={bad ? "rp-name-err" : undefined}
                onChange={(e) => {
                  setName(e.target.value);
                  setBad(false);
                }}
              />
              {bad && (
                <p id="rp-name-err" className="rp-err" role="alert">
                  {w.nameError}
                </p>
              )}
            </div>
            <div className="rp-row">
              <div className="rp-field">
                <span className="rp-label" id="rp-type-l">{w.type}</span>
                <Select
                  id="rp-type"
                  className="w-full"
                  aria-labelledby="rp-type-l"
                  value={String(section)}
                  onChange={(v) => {
                    const next = Number(v);
                    if (next === section) return;
                    left.current[section] = columns;
                    setSection(next);
                    /* another type has other columns: the ones he left it with, else its Quick look */
                    setColumns(left.current[next] ?? quickColumns(next, noProfit));
                  }}
                  options={TYPE_ORDER.map((i) => ({ value: String(i), label: w.types[i] }))}
                />
              </div>
              <div className="rp-field">
                <span className="rp-label" id="rp-range-l">{w.period}</span>
                <Select id="rp-range" className="w-full" aria-labelledby="rp-range-l" value={String(range)} onChange={(v) => setRange(Number(v))} options={OFFERED_RANGES.map((i) => ({ value: String(i), label: w.ranges[i] }))} />
              </div>
            </div>
            {/* the month, quarter or year of a picked period (Jordan time) */}
            {range === PICKED_RANGE && (
              <div className="rp-row">
                <label className="rp-field">
                  <span className="rp-label">{w.pickMonth}</span>
                  <select className="rp-select" value={Math.min(month, lastMonth)} onChange={(e) => setMonth(Number(e.target.value))}>
                    {Array.from({ length: lastMonth }, (_, i) => i + 1).map((m) => (
                      <option key={m} value={m}>{reportsCopy[lang].monthName(m)}</option>
                    ))}
                  </select>
                </label>
                {yearField}
              </div>
            )}
            {range === PICKED_RANGE + 1 && (
              <div className="rp-row">
                <label className="rp-field">
                  <span className="rp-label">{w.pickQuarter}</span>
                  <select className="rp-select" value={Math.min(quarter, lastQuarter)} onChange={(e) => setQuarter(Number(e.target.value))}>
                    {Array.from({ length: lastQuarter }, (_, i) => i + 1).map((q) => (
                      <option key={q} value={q}>{reportsCopy[lang].quarterName(q)}</option>
                    ))}
                  </select>
                </label>
                {yearField}
              </div>
            )}
            {range === PICKED_RANGE + 2 && <div className="rp-row">{yearField}</div>}
            <fieldset className="rp-field rp-fmt-field">
              <legend className="rp-label">{w.format}</legend>
              <div className="rp-formats">
                {w.formats.map((f, i) => (
                  <label key={f} className={`rp-format${format === i ? " is-on" : ""}`}>
                    <input type="radio" name="rp-format" value={i} checked={format === i} onChange={() => setFormat(i)} />
                    <FormatIcon pdf={i === PDF} className="rp-file" />
                    <span className="rp-format-name" dir="ltr">{f}</span>
                    <span className="rp-radio" />
                  </label>
                ))}
              </div>
              {/* a picture of the file: only while the pointer is on a format (that format's), then it slips away (owner,
                  20 Dec 2026: no drawing taking room under the columns) */}
                <div className="rp-preview" aria-hidden="true">
                  <div className="rp-sheet">
                    <div className="rp-doc-bar">
                      <FormatIcon pdf={false} className="rp-doc-icon" />
                      <span className="rp-doc-name" dir="auto">{typed}</span>
                      <span className="rp-doc-meta">{meta}</span>
                    </div>
                    <div className="rp-grid">
                      <div className="rp-grid-row rp-grid-letters"><b /><span>A</span><span>B</span><span>C</span><span>D</span></div>
                      {SHEET_ROWS.map((row, r) => (
                        <div key={r} className={`rp-grid-row${r ? "" : " rp-grid-head"} rp-step`} style={css({ "--i": r })}>
                          <b>{r + 1}</b>
                          {row.map((v, c) => (
                            <span key={c}><i style={css({ "--w": `${v}%` })} /></span>
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="rp-page">
                    <div className="rp-page-top">
                      <div className="rp-page-titles">
                        <span className="rp-doc-name" dir="auto">{typed}</span>
                        <span className="rp-doc-meta">{meta}</span>
                      </div>
                      <FormatIcon pdf className="rp-doc-icon" />
                    </div>
                    <div className="rp-chart">
                      {BARS.map((h, i) => (
                        <i key={i} style={css({ "--h": `${h}%`, "--i": i })} />
                      ))}
                    </div>
                    <div className="rp-table">
                      {TABLE_ROWS.map((row, r) => (
                        <div key={r} className={`rp-table-row rp-step${r ? "" : " rp-table-head"}`} style={css({ "--i": r + 6 })}>
                          {row.map((v, c) => (
                            <span key={c} style={css({ "--f": TABLE_FLEX[c] })}><i style={css({ "--w": `${v}%` })} /></span>
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
            </fieldset>
            {/* the file's columns: sections with switches, a new report on its Quick look columns (owner, 20 Dec 2026: IDEA 2, no ready-made sets) */}
            <ColumnPicker key={section} lang={lang} section={section} columns={shown} noProfit={noProfit} onChange={(next) => setColumns([...next, ...hidden])} />
          </div>
          {/* what the file will hold: always in view, just above «إنشاء تقرير» (owner, 20 Dec 2026) */}
          <ColumnSummary key={section} lang={lang} section={section} columns={shown} />
          {why && <p className="rp-err" role="alert">{why}</p>}
        </div>
        <footer className="rp-foot">
          <StatefulButton className="rp-create" type="submit" state={form.state}>{initial ? w.saveEdit : w.createTitle}</StatefulButton>
          <button className="rp-cancel" type="button" onClick={onCancel}>{w.cancel}</button>
        </footer>
      </form>
    </section>
  );
}
