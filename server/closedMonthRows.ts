/* A closed month as the database keeps it: what every reader needs in closed_months.data (its figures, what is kept beside
   its files), and each report file in a row of its own (closed_month_files), so the Reports page never opens a file and a
   file never opens the others: a big store's month is several megabytes. All saved in one transaction, so a month is never
   there without its files. A month saved before the files had their own rows holds them in `data`, and is read as it was. */

import { cleanClosed, cleanFrozen, CLOSED_VERSION, type ClosedMonthData, type EndFile, type MonthKey, type PeriodEnd } from "@/components/closedMonths";
import type { FrozenFile, Lang } from "@/components/reportColumns";
import type { Steps } from "@/components/steps";
import { seal } from "./crypto";
import { pause } from "./pause";
import type { Q } from "./wallet";

/** What is read of a month: its figures alone, one file, or (left out) all of it */
export type Want = "figures" | { section: number; lang: Lang };

/* closed_months.data: the month without its files. `parts`: the files kept in rows of their own; the customers beside the
   files (aux.people) are the figures' own, kept once */
type Core = Omit<ClosedMonthData, "files" | "aux" | "ends"> & { aux: Omit<ClosedMonthData["aux"], "people">; ends?: { quarter?: Pick<PeriodEnd, "figures">; year?: Pick<PeriodEnd, "figures"> }; parts: string[] };

const LANGS = ["ar", "en"] as const;
const ENDS = ["quarter", "year"] as const;
const SECTIONS = 8;

/** A month's texts to save, sealed: `core` for closed_months.data, and each file's by its part's name */
export type PackedMonth = { core: string; files: { part: string; data: string }[] };
export function* packMonth(d: ClosedMonthData): Steps<PackedMonth> {
  const { files, aux, ends, ...rest } = d;
  const parts: [string, unknown][] = [];
  for (const lang of LANGS) files[lang].forEach((f, s) => parts.push([`${lang}:${s}`, f]));
  for (const e of ENDS) for (const lang of LANGS) ends?.[e]?.files[lang].forEach((f, s) => f && parts.push([`${e}:${lang}:${s}`, f]));
  const { people: _same, ...beside } = aux;
  const core: Core = {
    ...rest,
    aux: beside,
    ...(ends ? { ends: { ...(ends.quarter ? { quarter: { figures: ends.quarter.figures } } : {}), ...(ends.year ? { year: { figures: ends.year.figures } } : {}) } } : {}),
    parts: parts.map(([part]) => part),
  };
  const out: PackedMonth = { core: "", files: [] };
  for (const [part, f] of [["", core] as const, ...parts]) {
    const text = JSON.stringify(f);
    yield;
    const data = seal(text) as string;
    yield;
    if (part) out.files.push({ part, data });
    else out.core = data;
  }
  return out;
}

/** Saves a month's files, replacing the ones there (in the caller's transaction, after its closed_months row) */
export async function saveFiles(c: Q, accountId: string, month: MonthKey, files: PackedMonth["files"]): Promise<void> {
  await c.query(`DELETE FROM closed_month_files WHERE account_id = $1 AND month = $2`, [accountId, month]);
  for (const f of files) await c.query(`INSERT INTO closed_month_files (account_id, month, part, data) VALUES ($1, $2, $3, $4)`, [accountId, month, f.part, f.data]);
}

const parse = (v: unknown): unknown => {
  if (typeof v !== "string") return null;
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
};

const cleanCore = (v: unknown): Core | null => {
  const d = v as Partial<Core> | null;
  return d && typeof d === "object" && d.v === CLOSED_VERSION && typeof d.month === "string" && typeof d.closedAt === "number" && !!d.figures?.sum && !!d.aux && Array.isArray(d.parts) ? (d as Core) : null;
};

/** The months saved for a store, by month, each with what is wanted of it. One at a time, with a pause between. One in a
    shape no longer read, or with a wanted file missing, is not in the answer (it counts as not closed). */
export async function savedMonths(accountId: string, months: readonly MonthKey[], c: Q, want?: Want): Promise<Map<MonthKey, ClosedMonthData>> {
  const out = new Map<MonthKey, ClosedMonthData>();
  for (const month of months) {
    const { rows } = await c.query(`SELECT data FROM closed_months WHERE account_id = $1 AND month = $2`, [accountId, month]);
    await pause();
    const v = rows[0] ? parse(rows[0].data) : null;
    const d = (v && typeof v === "object" && "files" in v) ? cleanClosed(v) : await withFiles(accountId, month, cleanCore(v), c, want);
    if (d) out.set(month, d);
    await pause();
  }
  return out;
}

/* a month put together again from its row and the files wanted of it */
async function withFiles(accountId: string, month: MonthKey, core: Core | null, c: Q, want?: Want): Promise<ClosedMonthData | null> {
  if (!core) return null;
  const { parts, figures, aux, ends, ...rest } = core;
  const of = typeof want === "object" ? [`${want.lang}:${want.section}`] : LANGS.flatMap((lang) => Array.from({ length: SECTIONS }, (_, s) => `${lang}:${s}`));
  const wanted = want === "figures" ? [] : [...of, ...ENDS.flatMap((e) => of.map((p) => `${e}:${p}`)).filter((p) => parts.includes(p))];
  const got = new Map<string, unknown>();
  for (const part of wanted) {
    const { rows } = await c.query(`SELECT data FROM closed_month_files WHERE account_id = $1 AND month = $2 AND part = $3`, [accountId, month, part]);
    await pause();
    const f = rows[0] ? parse(rows[0].data) : null;
    if (!f || (/^(ar|en):/.test(part) && cleanFrozen(f)?.section !== Number(part.slice(3)))) return null;
    got.set(part, f);
    await pause();
  }
  const list = <T>(prefix: string, lang: Lang, none: T): T[] => Array.from({ length: SECTIONS }, (_, s) => (got.get(`${prefix}${lang}:${s}`) as T | undefined) ?? none);
  const { orders, ...beside } = aux;
  return {
    ...rest,
    figures,
    files: want === undefined || typeof want === "object" ? { ar: list<FrozenFile>("", "ar", undefined as never), en: list<FrozenFile>("", "en", undefined as never) } : { ar: [], en: [] },
    aux: { orders, people: figures.people, ...beside },
    ...(ends ? { ends: Object.fromEntries(ENDS.flatMap((e) => (ends[e] ? [[e, { figures: ends[e].figures, files: { ar: list<EndFile | null>(`${e}:`, "ar", null), en: list<EndFile | null>(`${e}:`, "en", null) } }]] : []))) } : {}),
  };
}

