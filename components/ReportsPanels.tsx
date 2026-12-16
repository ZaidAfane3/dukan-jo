"use client";

/* «إدارة التقارير» and «إنشاء تقرير» on the Reports page (components/Reports.tsx), from the mock-up's
   wip/home-products-reports.js section 14: two side panels over the page, and the toasts they leave.

   Creating a report keeps it in his list (reportFiles.ts, "seen-reports", on his other devices too) and makes its file
   at once: a real CSV download, or the print window on a clean report page where "Save as PDF" makes the PDF. «تنزيل» in
   the list makes the file again from the numbers as they are now; «حذف» takes it out of the list. Both panels are there
   only while Diwan has report files on (platform setting reports_features.files); the server keeps no list when off. */

import { useCallback, useEffect, useRef, useState } from "react";
import { cleanLine } from "./safe";
import { dateLocale } from "./content";
import { reportsCopy } from "./reportsContent";
import { downloadCsv, printReport, readReports, reportFileName, reportTable, REPORTS_KEY, writeReports, type ReportInputs, type SavedReport } from "./reportFiles";

/* The panels' icons, drawn like every Bastah icon: a Dark outline over one pale Lavender tint shape (reports.css .rp-tt) */
const FILE_D = "M14 2H8C5.79086 2 4 3.79086 4 6V18C4 20.2091 5.79086 22 8 22H16C18.2091 22 20 20.2091 20 18V8L14 2ZM14 2V5C14 6.65685 15.3431 8 17 8H20M8 13H12M8 17H16";
const FILE_TINT = "M14 2H8C5.79086 2 4 3.79086 4 6V18C4 20.2091 5.79086 22 8 22H16C18.2091 22 20 20.2091 20 18V8L14 2Z";
const DL_D = "M12 3V14M8 10L12 14L16 10M4 18V19C4 20.1046 4.89543 21 6 21H18C19.1046 21 20 20.1046 20 19V18";
const DL_TINT = "M4 18H20V19C20 20.1046 19.1046 21 18 21H6C4.89543 21 4 20.1046 4 19Z";
const TRASH_D = "M10 2H14M4 7H20M6 7H18V19C18 20.6569 16.6569 22 15 22H9C7.34315 22 6 20.6569 6 19V7ZM10 11L10 18M14 11L14 18";
const TRASH_TINT = "M6 7H18V19C18 20.6569 16.6569 22 15 22H9C7.34315 22 6 20.6569 6 19V7Z";

export function TwoTone({ d, tint, size = 20 }: { d: string; tint?: string; size?: number }) {
  return (
    <svg className="rp-tt" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {tint && <path className="tn" d={tint} />}
      <path d={d} />
    </svg>
  );
}
export const FileIcon = ({ size = 20 }: { size?: number }) => <TwoTone d={FILE_D} tint={FILE_TINT} size={size} />;

type Toast = { id: number; title: string; line: string; bad?: boolean };
export type PanelKind = "manage" | "create" | null;

/** inputs: what a file is made from, now; null while the store's numbers are still loading (a file then would be empty) */
export function ReportsPanels({ open, setOpen, lang, inputs }: { open: PanelKind; setOpen: (v: PanelKind) => void; lang: "ar" | "en"; inputs: () => ReportInputs | null }) {
  const w = reportsCopy[lang].files;
  const [list, setList] = useState<SavedReport[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  /* the report whose file is being made (its download button waits) */
  const [making, setMaking] = useState<number | null>(null);

  /* the list as kept now: read when a panel opens and when another tab (or the server's copy) changes it */
  useEffect(() => {
    setList(readReports());
    const onStorage = (e: StorageEvent) => e.key === REPORTS_KEY && setList(readReports());
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [open]);

  const toast = useCallback((title: string, line: string, bad?: boolean) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, title, line, bad }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3600);
  }, []);

  /* the report's file from his numbers as they are now: the CSV downloads, the PDF opens the print window. False when
     the numbers could not be read (nothing is downloaded then) */
  const makeFile = async (r: SavedReport): Promise<boolean> => {
    const input = inputs();
    if (!input) return false;
    const table = await reportTable(r, input);
    if (!table) return false;
    if (r.format === 1) printReport(table, w.types[r.section], lang);
    else downloadCsv(table, reportFileName(r.name, "csv", lang, input.now));
    return true;
  };

  const create = async (v: { name: string; section: number; range: number; format: number }) => {
    const r: SavedReport = { id: Date.now(), ...v };
    const next = [r, ...readReports()];
    writeReports(next);
    setList(readReports());
    setOpen(null);
    const ok = await makeFile(r);
    if (!ok) return toast(w.notMade, r.name, true);
    toast(w.saved, r.format ? w.printHint : reportFileName(r.name, "csv", lang));
  };

  const download = async (r: SavedReport) => {
    setMaking(r.id);
    try {
      const ok = await makeFile(r);
      if (!ok) toast(w.notMade, r.name, true);
      /* the PDF's print window says the rest (as in the mock-up, no toast for it) */
      else if (!r.format) toast(w.downloaded, reportFileName(r.name, "csv", lang));
    } finally {
      setMaking(null);
    }
  };

  const remove = (r: SavedReport) => {
    writeReports(readReports().filter((x) => x.id !== r.id));
    setList(readReports());
    toast(w.deleted, r.name);
  };

  return (
    <div className="rp-layer">
      {open && (
        <Drawer label={open === "manage" ? w.manageTitle : w.createTitle} onClose={() => setOpen(null)} closeLabel={open === "manage" ? w.close : w.cancel}>
          {open === "manage" ? (
            <Manage list={list} lang={lang} making={making} onDownload={download} onDelete={remove} onCreate={() => setOpen("create")} />
          ) : (
            <CreateForm lang={lang} onCancel={() => setOpen(null)} onCreate={create} />
          )}
        </Drawer>
      )}
      {/* PARITY: use the shared toasts */}
      <div className="rp-toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`rp-toast${t.bad ? " bad" : ""}`}>
            <span className="ic" aria-hidden>{t.bad ? "!" : "✓"}</span>
            <div>
              <b>{t.title}</b>
              <div dir="auto">{t.line}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* A side panel: slides in from the end side over a dimmed page; Esc, the ✕ or a tap on the page closes it, and the
   focus goes back to the button that opened it */
function Drawer({ label, onClose, closeLabel, children }: { label: string; onClose: () => void; closeLabel: string; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  /* the latest close, so the keys listener and the focus it gives back are set up once per opening */
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const keys = (e: KeyboardEvent) => {
      if (e.key === "Escape") return close.current();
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
        <header>
          <FileIcon size={22} />
          <b>{label}</b>
          <span style={{ flex: 1 }} />
          <button type="button" className="rp-x" onClick={onClose} aria-label={closeLabel}>
            ✕
          </button>
        </header>
        {children}
      </div>
    </>
  );
}

function Manage({ list, lang, making, onDownload, onDelete, onCreate }: { list: SavedReport[]; lang: "ar" | "en"; making: number | null; onDownload: (r: SavedReport) => void; onDelete: (r: SavedReport) => void; onCreate: () => void }) {
  const w = reportsCopy[lang].files;
  const day = (t: number) => new Date(t).toLocaleDateString(dateLocale(lang), { day: "numeric", month: "short", year: "numeric" });
  return (
    <>
      <div className="body">
        {list.length ? (
          <ul className="rp-rl">
            {list.map((r) => (
              <li key={r.id}>
                <span className="rp-fi">{r.format ? "PDF" : "CSV"}</span>
                <span className="rp-rlm">
                  <b dir="auto">{r.name}</b>
                  <small>
                    {w.types[r.section]} · {w.ranges[r.range]} · {day(r.id)}
                  </small>
                </span>
                <button type="button" className="rp-ri" onClick={() => onDownload(r)} disabled={making === r.id} aria-label={`${w.download} ${r.name}`} title={w.download}>
                  <TwoTone d={DL_D} tint={DL_TINT} />
                </button>
                <button type="button" className="rp-ri rp-rdel" onClick={() => onDelete(r)} aria-label={`${w.remove} ${r.name}`} title={w.remove}>
                  <TwoTone d={TRASH_D} tint={TRASH_TINT} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="rp-rempty">
            <FileIcon size={48} />
            <b>{w.empty}</b>
            <p>{w.emptyHint}</p>
          </div>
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

function CreateForm({ lang, onCancel, onCreate }: { lang: "ar" | "en"; onCancel: () => void; onCreate: (v: { name: string; section: number; range: number; format: number }) => void }) {
  const w = reportsCopy[lang].files;
  /* the mock-up's starting values: the first type, the last 30 days, a CSV */
  const [name, setName] = useState("");
  const [section, setSection] = useState(0);
  const [range, setRange] = useState(1);
  const [format, setFormat] = useState(0);
  const [bad, setBad] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  /* the name is the first thing he types: it has the focus as the panel opens */
  useEffect(() => {
    const t = window.setTimeout(() => input.current?.focus(), 60);
    return () => window.clearTimeout(t);
  }, []);
  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = cleanLine(name.replace(/\s+/g, " "), 60);
    if (clean.length < 2) {
      setBad(true);
      input.current?.focus();
      return;
    }
    onCreate({ name: clean, section, range, format });
  };
  /* the format cards move with the arrow keys, like any radio group */
  const fmtKeys = (e: React.KeyboardEvent) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    const next = format ? 0 : 1;
    setFormat(next);
    (e.currentTarget.querySelectorAll("button")[next] as HTMLButtonElement | undefined)?.focus();
  };
  return (
    <form onSubmit={submit} noValidate className="contents">
      <div className="body">
        <label className="rp-label" htmlFor="rp-name">{w.name}</label>
        <input
          ref={input}
          id="rp-name"
          className={`rp-field${bad ? " bad" : ""}`}
          value={name}
          maxLength={60}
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
        <div className="rp-r2">
          <div>
            <label className="rp-label" htmlFor="rp-type">{w.type}</label>
            {/* PARITY: use Gooey (the dark gooey menu) */}
            <select id="rp-type" className="rp-field" value={section} onChange={(e) => setSection(Number(e.target.value))}>
              {w.types.map((t, i) => (
                <option key={t} value={i}>{t}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="rp-label" htmlFor="rp-range">{w.period}</label>
            {/* PARITY: use Gooey (the dark gooey menu) */}
            <select id="rp-range" className="rp-field" value={range} onChange={(e) => setRange(Number(e.target.value))}>
              {w.ranges.map((t, i) => (
                <option key={t} value={i}>{t}</option>
              ))}
            </select>
          </div>
        </div>
        <p className="rp-label" id="rp-fmt-l">{w.format}</p>
        {/* PARITY: use Pill (the gliding pill between the two cards) */}
        <div className="rp-fmt" role="radiogroup" aria-labelledby="rp-fmt-l" onKeyDown={fmtKeys}>
          {w.formats.map((f, i) => (
            <button key={f} type="button" role="radio" aria-checked={format === i} tabIndex={format === i ? 0 : -1} onClick={() => setFormat(i)}>
              <span className="rp-fi">{i ? "PDF" : "CSV"}</span>
              <b>{f}</b>
              <small>{w.formatHints[i]}</small>
            </button>
          ))}
        </div>
      </div>
      <footer>
        <button type="button" className="rp-btn rp-btn--ghost" onClick={onCancel}>
          {w.cancel}
        </button>
        <button type="submit" className="rp-btn rp-btn--ink">
          {w.createTitle}
        </button>
      </footer>
    </form>
  );
}
