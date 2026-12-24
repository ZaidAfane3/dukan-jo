import { cleanLine } from "../safe";
import { cleanPeriod, type Period } from "../storeNumbers";
import type { ListRule, Row } from "./kinds";

/* THE REPORTS HE MADE («إنشاء تقرير»): each one's choices, as they are saved. What is in its file: reportColumns.ts and
   reportFiles.ts. Kept only while Diwan has report files on and his plan has them (server/store/rules/reports.ts). */

/** How many kinds of report there are (reportColumns.ts FILES) */
export const REPORT_TYPES = 8;
/** The periods, by the number a saved report keeps: 2 this month, 3 any month, 4 any quarter, 5 any year. 0 and 1 (the
    last 7 and 30 days) and 6 (a custom range) are no longer offered: files cover whole months only, and a report saved
    with one reads as "this month". */
export const REPORT_RANGES = 7;
/** The periods a new report can have, in the picker's order */
export const OFFERED_RANGES: readonly number[] = [2, 3, 4, 5];
/** The first of the periods that keep their month, quarter or year in `period` */
export const PICKED_RANGE = 3;
const THIS_MONTH_RANGE = 2;
/* the most columns a report keeps (every type has fewer) */
const COLUMNS_MAX = 40;
/** The kinds of period the picked ranges keep, in their order (3 to 5) */
const PICKED_KINDS: readonly Period["kind"][] = ["month", "quarter", "year"];

/** A report he made: its name, what it reports (0 Sales, 1 Orders, 2 Customers, 3 Visitors, 4 Abandoned carts,
    5 Payments, 6 Inventory, 7 Order lines: components/reportColumns.ts FILES; one of a type no longer made is left out), the period
    (2 this month; 3 any month, 4 any quarter, 5 any year, kept with its `period`), the file (0 CSV, 1 PDF) and the columns he ticked (their ids; left out on a report saved before
    the picker, which keeps the columns its file had then). id: when it was made (ms), which also names it in the list.
    Every day is a Jordan day. */
export type SavedReport = { id: number; name: string; section: number; range: number; format: number; period?: Period; columns?: string[] };

const whole = (v: unknown, max: number) => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v < max ? v : null);

/** A report's saved columns, cleaned: the ids, each a short word, at most COLUMNS_MAX; undefined when none were saved */
function savedColumns(v: unknown): string[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const ids = v.filter((x): x is string => typeof x === "string" && /^[A-Za-z][A-Za-z0-9]{0,30}$/.test(x)).slice(0, COLUMNS_MAX);
  return ids.length ? Array.from(new Set(ids)) : undefined;
}

/** A saved report, or null for one that can't be read */
export function cleanReport(r: Row): SavedReport | null {
  const name = cleanLine(r.name, 60);
  const section = whole(r.section, REPORT_TYPES);
  const kept = whole(r.range, REPORT_RANGES);
  /* the last 7 or 30 days or a custom range (no longer offered): this month */
  const range = kept !== null && !OFFERED_RANGES.includes(kept) ? THIS_MONTH_RANGE : kept;
  const format = whole(r.format, 2) ?? 0;
  if (typeof r.id !== "number" || !Number.isSafeInteger(r.id) || name.length < 2 || section === null || range === null) return null;
  /* a picked period keeps its month, quarter, year or days, of the kind its range names */
  const period = range >= PICKED_RANGE ? cleanPeriod(r.period) : null;
  if (range >= PICKED_RANGE && period?.kind !== PICKED_KINDS[range - PICKED_RANGE]) return null;
  const columns = savedColumns(r.columns);
  return { id: r.id, name, section, range, format, ...(period ? { period } : {}), ...(columns ? { columns } : {}) };
}

/** The list for LISTS, the newest first. The columns are its type's own, so they go together. A report's id is the time it
    was made, which its file is dated by. */
export const reportList: ListRule<SavedReport> = {
  key: "seen-reports",
  clean: cleanReport,
  groups: [["name"], ["section", "columns"], ["range", "period"], ["format"]],
  newId(rows, now) {
    const taken = new Set(rows.map((r) => r.id));
    let id = now;
    while (taken.has(id)) id++;
    return id;
  },
  most: 50,
};
