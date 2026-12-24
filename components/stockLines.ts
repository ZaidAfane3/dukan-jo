/** A product line as the page names it to the merchant (one short of stock, or pieces that could not go back) */
export type StockLine = { name: string; qty: number; size?: string; /* the colour's names */ colour?: { ar: string; en: string }; /* short because the product no longer has its size or colour */ gone?: true };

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
