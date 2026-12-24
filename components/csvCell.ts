/* One cell of every CSV file Bastah makes: the merchant's reports (reportFiles.ts) and Diwan's lists (diwan/ui.tsx).
   Names in them are typed by strangers, and a program may cut the file at another mark than the comma: Excel uses the
   computer's own list separator, a semicolon on Arabic Windows. So a formula is looked for at the start of the cell and
   at every place inside it where such a program would start a new one. */

/* the start of a cell inside this one, when the file is cut at ; or a tab or a line, with the quotes and spaces before
   what it says */
const INNER_FORMULA = /([;\t\r\n][" \u00a0]*)(?=[=+\-@])/g;

/** The value as a CSV cell: what starts like a formula (= + - @, a tab or a return) and is no number gets a ' before it,
    so it shows and never runs; in quotes when it holds a mark some program cuts at (, ; tab or a new line), a quote, or
    spaces at its ends */
export function csvCell(v: string | number | null | undefined): string {
  let s = (v == null ? "" : String(v)).replace(INNER_FORMULA, "$1'");
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",;\t\r\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
