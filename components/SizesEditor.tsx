"use client";

/* The sizes of clothing and shoes with a stock for each: the product form (Products.tsx) and the setup's first product
   (Onboarding.tsx) use this one editor */

import { useEffect, useRef, useState } from "react";
import type { Lang } from "./content";
import { latin } from "./digits";
import { readPhoto } from "./designer/image";
import { keepPicture } from "./media";
import { DitherPicture } from "./DitherUpload";
import { kindWords, productsCopy, sizePresets } from "./productsContent";
import { SIZE_MAX, sizeTwice, type ProductKind } from "./safeOrder";

/* Sizes are listed biggest first (owner, 15 Dec: "45, 44 … 38, biggest on top"; letter sizes too: 3XL, 2XL, XL, L, M, S,
   XS). A size written only in digits (40, 42.5, Arabic digits too) is a number size; XXS…4XL (XXL and 2XL alike, any
   capitals or spaces) is a letter size. Number sizes move only among the places number sizes hold, letter sizes among the
   places letter sizes hold, and any other size («مقاس واحد», "One size") stays where he put it. */
const sizeNumber = (name: string): number | null => {
  const t = latin(name).trim().replace(",", ".");
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;
};
/** How big a letter size is (M is 3, each X up from M adds one, each X down takes one); null for any other name */
const letterRank = (name: string): number | null => {
  const t = latin(name).replace(/\s+/g, "").toUpperCase();
  if (t === "M") return 3;
  const m = /^(?:(\d)X|(X{0,5}))(S|L)$/.exec(t);
  if (!m) return null;
  const xs = m[1] ? Number(m[1]) : m[2].length;
  return m[3] === "S" ? 2 - xs : 4 + xs;
};
/** The order the sizes go in (indexes into `list`): number sizes and letter sizes each biggest first, the others where they are */
export function sizeOrder(list: { name: string }[]): number[] {
  const order = list.map((_, i) => i);
  for (const measure of [sizeNumber, letterRank]) {
    const at = list.map((z, i) => (measure(z.name) === null ? -1 : i)).filter((i) => i >= 0);
    /* a stable sort: two sizes of the same size keep their order */
    const bySize = [...at].sort((a, b) => (measure(list[b].name) as number) - (measure(list[a].name) as number));
    at.forEach((slot, k) => (order[slot] = bySize[k]));
  }
  return order;
}
/** The sizes in their order (the same list when nothing moves) */
export function sortSizes<T extends { name: string }>(list: T[]): T[] {
  const order = sizeOrder(list);
  return order.every((j, i) => j === i) ? list : order.map((j) => list[j]);
}

/** The sizes of a piece of clothing or a pair of shoes: one press adds a usual size, each size has its own quantity.
    Without `onChart` the size chart part is left out (setup leaves it for the Products page). `onBusy` hears when the size
    chart starts and finishes uploading, so the form waits for it before saving. */
export function SizesEditor({ id = "p-sizes", lang, kind, sizes, onChange, chart = "", onChart, onBusy, error, inputClass, bare = false, lockedQty }: { /* the heading is the section's own (the product form) */ bare?: boolean; /* a product in colours: each size's stock is its colours' together (ColoursEditor.tsx), shown here and typed there */ lockedQty?: number[]; id?: string; lang: Lang; kind: ProductKind; sizes: { name: string; quantity: string }[]; onChange: (v: { name: string; quantity: string }[]) => void; chart?: string; onChart?: (v: string) => void; onBusy?: (busy: boolean) => void; error?: string; inputClass: string }) {
  const w = kindWords[lang];
  /* the size chart: a picture he uploads (a file that is not a picture says so) */
  const [chartBad, setChartBad] = useState(false);
  /* Reads and keeps the chosen chart while the dither scan shows it arriving; what it gives back puts it on the product.
     The form hears it is busy (onBusy) from the pick until the chart is in place, so Save waits for it. */
  const pickChart = async (f: File) => {
    setChartBad(false);
    const read = f.size <= 8_000_000 ? await readPhoto(f, 1400) : null;
    /* a signed-in store keeps it on the server (components/media.ts); otherwise, or if it can't be sent now, it stays here */
    const url = read ? await keepPicture(read, "product") : null;
    setChartBad(!url);
    if (!url) return;
    return () => onChart?.(url);
  };
  const has = (n: string) => sizes.some((z) => z.name.trim().toLowerCase() === n.toLowerCase());
  /* every usual size stays in the row: one already added is tinted and can't be pressed again (the mock-up) */
  const presets = sizePresets[kind] ?? sizePresets.clothing ?? [];
  /* two sizes with the same name (only capitals or spaces apart): said at once, and the form refuses to save it */
  const twice = sizeTwice(sizes);
  const total = lockedQty ? lockedQty.reduce((n, q) => n + q, 0) : sizes.reduce((n, z) => n + Math.max(0, Math.floor(Number(z.quantity) || 0)), 0);
  const edit = (i: number, patch: Partial<{ name: string; quantity: string }>) => onChange(sizes.map((z, j) => (j === i ? { ...z, ...patch } : z)));
  /* each row keeps its own key while the sizes are put in order, so a row moves with its size (and the keyboard stays in
     the box he is in); a list changed from outside (another kind) gets new ones */
  const keys = useRef<number[]>([]);
  const lastKey = useRef(0);
  if (keys.current.length !== sizes.length) keys.current = sizes.map(() => ++lastKey.current);
  /* a change, its rows' keys, and the number sizes put in order (biggest first) */
  const change = (list: { name: string; quantity: string }[], rowKeys: number[]) => {
    const order = sizeOrder(list);
    keys.current = order.map((j) => rowKeys[j]);
    onChange(order.map((j) => list[j]));
    return order;
  };
  /* a new row puts the keyboard in it: "Another size" in its name, a quick size in its quantity (it has its name), at
     whatever place the order gave it */
  const box = useRef<HTMLDivElement>(null);
  const focusNew = useRef<{ row: number; box: 0 | 1 } | null>(null);
  useEffect(() => {
    const f = focusNew.current;
    if (!f) return;
    focusNew.current = null;
    box.current?.querySelectorAll("[data-size-row]")[f.row]?.querySelectorAll<HTMLInputElement>("input")[f.box]?.focus({ preventScroll: true });
  }, [sizes]);
  const p = productsCopy[lang];
  return (
    <div ref={box} id={id} tabIndex={-1} className="outline-none">
      <div>
        {!bare && <p className="text-sm font-semibold">{w.sizes}</p>}
        <p className="mt-1 text-[12.5px] leading-relaxed text-dk-muted">{w.sizesHint}</p>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <span className="me-1 text-xs text-dk-muted">{w.quick}</span>
        {presets.map((n) => {
          const used = has(n);
          return (
            <button
              key={n}
              type="button"
              disabled={used || sizes.length >= SIZE_MAX.count}
              aria-pressed={used}
              onClick={() => { const order = change([...sizes, { name: n, quantity: "" }], [...keys.current, ++lastKey.current]); focusNew.current = { row: order.indexOf(sizes.length), box: 1 }; }}
              className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors duration-200 ${used ? "cursor-default border-transparent bg-dk-tint text-dk-brand-ink" : "border-dk-line bg-white text-dk-ink-2 hover:border-dk-ink-2"}`}
              dir="ltr"
            >
              {n}
            </button>
          );
        })}
      </div>
      {sizes.length > 0 && (
        <div className="mb-1.5 mt-3.5 grid grid-cols-[minmax(0,1fr)_minmax(0,150px)_32px] gap-2 text-[11.5px] text-dk-muted max-sm:grid-cols-[minmax(0,1fr)_minmax(0,110px)_32px]">
          <span>{w.sizeName}</span>
          <span>{w.sizeQty}</span>
          <span />
        </div>
      )}
      <div className="grid gap-2">
        {sizes.map((z, i) => (
          <div key={keys.current[i]} data-size-row className="grid animate-[ppin_.3s_cubic-bezier(.22,1,.36,1)] grid-cols-[minmax(0,1fr)_minmax(0,150px)_32px] items-center gap-2 max-sm:grid-cols-[minmax(0,1fr)_minmax(0,110px)_32px]">
            <input value={z.name} onChange={(e) => edit(i, { name: e.target.value })} onBlur={() => sortSizes(sizes) !== sizes && change(sizes, keys.current)} maxLength={SIZE_MAX.name} aria-label={w.sizeName} dir="auto" className={`${inputClass} h-10`} />
            <span className="relative block">
              <input value={lockedQty ? String(lockedQty[i] ?? 0) : z.quantity} readOnly={!!lockedQty} tabIndex={lockedQty ? -1 : undefined} onChange={(e) => edit(i, { quantity: latin(e.target.value).replace(/[^0-9]/g, "").slice(0, 6) })} inputMode="numeric" dir="ltr" aria-label={`${w.sizeQty} ${z.name}`} className={`${inputClass} h-10 text-start ${lockedQty ? "cursor-default !border-dk-line !bg-page !text-dk-muted" : ""}`} />
              {/* a named size with none left: the customer sees it as sold out */}
              {z.name.trim() && !(Number(lockedQty ? lockedQty[i] : z.quantity) > 0) && <em className="absolute end-2 top-1/2 -translate-y-1/2 rounded-full bg-[#fbe6e4] px-[7px] py-1 text-[10.5px] font-semibold not-italic leading-none text-[#c0362c]">{p.soldOut}</em>}
            </span>
            <button type="button" onClick={() => change(sizes.filter((_, j) => j !== i), keys.current.filter((_, j) => j !== i))} aria-label={`${w.removeSize} ${z.name}`} title={w.removeSize} className="grid h-8 w-8 place-items-center rounded-full border border-dk-line bg-white text-dk-muted transition hover:border-dk-ink-2 hover:text-dk-ink">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M7 7L17 17M17 7L7 17" /></svg>
            </button>
          </div>
        ))}
      </div>
      {(error || twice) && <p role="alert" className="mt-1.5 text-[12.5px] text-[#c0362c]">{error || w.errSizesTwice(twice)}</p>}
      <div className="mt-3 flex items-center justify-between">
        {sizes.length < SIZE_MAX.count ? (
          <button type="button" onClick={() => { const order = change([...sizes, { name: "", quantity: "" }], [...keys.current, ++lastKey.current]); focusNew.current = { row: order.indexOf(sizes.length), box: 0 }; }} className="text-[12.5px] font-semibold text-primary hover:underline">{w.addSize}</button>
        ) : <span />}
        <span className="text-[12.5px] text-dk-muted">
          {w.total}: <b dir="ltr" className="font-semibold text-dk-ink">{total}</b> {p.piecesWord}
          {/* in colours: the quantities are typed colour by colour, below */}
          {lockedQty && <span className="block">{lang === "ar" ? "الكميات من «ألوان المنتج» بالأسفل." : "Quantities come from “Product colours” below."}</span>}
        </span>
      </div>
      {/* the size chart: optional, a picture customers open from the product page beside the sizes */}
      {onChart && (
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3.5 border-t border-dk-line pt-4">
        <div className="min-w-[200px] flex-1">
          <b className="text-[13.5px] font-semibold">{w.chart} <span className="text-xs font-normal text-dk-muted">{w.optional}</span></b>
          <p className="mt-1 text-[12.5px] leading-relaxed text-dk-muted">{w.chartHint}</p>
          {chartBad && <p role="alert" className="mt-1.5 text-[12.5px] text-[#c0362c]">{w.chartBad}</p>}
        </div>
        {/* OWNER DECIDES (gap 11): the mock-up has a plain "Upload the chart picture" button; single pictures use DitherUpload */}
        {/* a set width: the picker fills its box, so a box sized by its content would be 0 wide and nothing could be pressed */}
        <div className="w-full sm:w-56">
          <DitherPicture lang={lang} bare compact fit="contain" accept="image/png,image/jpeg,image/webp" value={chart} name={w.chart} label={w.chartUpload} onFile={pickChart} onRemove={() => onChart("")} onBusy={onBusy} />
        </div>
      </div>
      )}
    </div>
  );
}
