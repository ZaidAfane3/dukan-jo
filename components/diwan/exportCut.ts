import { countNum } from "../arCount";
/* The CSV exports of Diwan (stores, payments) hold at most EXPORT_MAX rows. When more match, staff are told, never left
   with a file that looks whole. */

export const EXPORT_MAX = 20_000;

/** What to say after a file that holds `rows` of the `total` that match, or null when it holds them all */
export function cutNote(t: (en: string, ar: string) => string, rows: number, total: number): { title: string; body: string } | null {
  if (rows < EXPORT_MAX || !(total > rows)) return null;
  const n = countNum(rows);
  const of = countNum(total);
  return {
    title: t("The file is not complete", "الملف غير مكتمل"),
    body: t(
      `It holds the first ${n} rows, and ${of} match. Narrow the list with the search or the filters, then export the rest in other files.`,
      `يحوي أول ${n} صف، وعدد الصفوف المطابقة ${of}. ضيّق القائمة بالبحث أو التصفية، ثم صدّر الباقي في ملفات أخرى.`,
    ),
  };
}
