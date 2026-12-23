import type { Lang } from "./content";
import { ordersCopy } from "./ordersContent";
import { cleanLine } from "./safe";
import { colourName, lineColour } from "./safeOrder";

/** A product line as the page names it to the merchant (one short of stock, or pieces that could not go back) */
export type StockLine = { name: string; qty: number; size?: string; /* the colour's names */ colour?: { ar: string; en: string }; /* short because the product no longer has its size or colour */ gone?: true };

/** The lines in a server's answer, checked */
export const stockLines = (v: unknown): StockLine[] =>
  Array.isArray(v)
    ? v.flatMap((x) => (x && typeof x === "object" && typeof (x as StockLine).name === "string" && typeof (x as StockLine).qty === "number" ? [{ name: cleanLine((x as StockLine).name, 80), qty: (x as StockLine).qty, ...(typeof (x as StockLine).size === "string" ? { size: cleanLine((x as StockLine).size, 12) } : {}), ...(lineColour({ ...(x as StockLine).colour, id: "x", hex: "#000000" }) ? { colour: { ar: cleanLine((x as StockLine).colour?.ar, 24), en: cleanLine((x as StockLine).colour?.en, 24) } } : {}), ...((x as StockLine).gone === true ? { gone: true as const } : {}) }] : [])).slice(0, 20)
    : [];

/** The same product, size and colour said once, with all its pieces (several orders moved together) */
export function sumLines(lines: readonly StockLine[]): StockLine[] {
  const by = new Map<string, StockLine>();
  for (const l of lines) {
    const k = JSON.stringify([l.name, l.size ?? "", l.colour?.ar ?? "", l.colour?.en ?? ""]);
    const had = by.get(k);
    by.set(k, had ? { ...had, qty: had.qty + l.qty } : l);
  }
  return [...by.values()];
}

/** The lines named in a message: "Shirt (Size: M) ×2, Cap ×1" */
export function itemsText(lines: readonly StockLine[], lang: Lang): string {
  const o = ordersCopy[lang];
  const comma = lang === "ar" ? "، " : ", ";
  return lines
    .map((l) => {
      const extra = [l.size ? `${o.size}: ${l.size}` : "", l.colour ? `${o.colour}: ${colourName(l.colour, lang)}` : ""].filter(Boolean).join(comma);
      return `${l.name}${extra ? ` (${extra})` : ""} ×${l.qty}`;
    })
    .join(comma);
}

/** Why an order can't take its stock: the lines with too little left (add stock), and those whose size or colour the product
    no longer has (adding stock can't help) */
export const shortText = (lines: readonly StockLine[], lang: Lang): string => short(lines, lang, ordersCopy[lang].noStock, ordersCopy[lang].sizeGone);

/** The same for an Undo, which can't be tried again */
export const undoShortText = (lines: readonly StockLine[], lang: Lang): string => short(lines, lang, ordersCopy[lang].undoNoStock, ordersCopy[lang].undoSizeGone);

function short(lines: readonly StockLine[], lang: Lang, noStock: string, sizeGone: string): string {
  const said = (words: string, of: StockLine[]) => (of.length ? [words.replace("{items}", itemsText(of, lang))] : []);
  const gone = lines.filter((l) => l.gone);
  return [...said(noStock, lines.filter((l) => !l.gone)), ...said(sizeGone, gone)].join(" ") || noStock.replace("{items}", "");
}
