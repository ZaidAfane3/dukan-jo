"use client";

/* The sizes of clothing and shoes with a stock for each: the product form (Products.tsx) and the setup's first product
   (Onboarding.tsx) use this one editor */

import { useEffect, useRef, useState } from "react";
import type { Lang } from "./content";
import { typedCount } from "./records";
import { keptInBrowser, readPhoto } from "./designer/image";
import { imageRules, mostBytes } from "./safe";
import { keepNewPicture } from "./media";
import { pictureLimitWords, type PictureLimit } from "./mediaRules";
import { PictureDrop } from "./FileDrop";
import { kindWords, productsCopy, sizePresets } from "./productsContent";
import { SIZE_MAX, sizeName, sizeTwice, type ProductKind } from "./safeOrder";

import { sizeOrder, sortSizes } from "./sizeOrder";
export { sizeOrder, sortSizes };

/** A size as a form holds it: `from` the name it was opened with (none: he added it here) and `was` its older ones, which
    stay with the row while he renames it (safeOrder renamedSizes) */
export type SizeRow = { name: string; quantity: string; from?: string; was?: string[] };

/** The sizes of a piece of clothing or a pair of shoes: one press adds a usual size, each size has its own quantity.
    Without `onChart` the size chart part is left out (setup leaves it for the Products page). `onBusy` hears when the size
    chart starts and finishes uploading, so the form waits for it before saving. */
export function SizesEditor({ id = "p-sizes", lang, kind, sizes, onChange, chart = "", onChart, onBusy, error, inputClass, bare = false, lockedQty, lockedNote, lockedSizes = false }: { /* the heading is the section's own (the product form) */ bare?: boolean; /* a product in colours: each size's stock is its colours' together (ColoursEditor.tsx), shown here and typed there */ lockedQty?: number[]; /* what the locked quantities say instead of "from Product colours below" (colours paused by Diwan: Products.tsx) */ lockedNote?: string; /* colours paused by Diwan: the stored colours keep their stock by each size's name, so the sizes themselves (names, adding, removing) are shown and not changed here either */ lockedSizes?: boolean; id?: string; lang: Lang; kind: ProductKind; sizes: SizeRow[]; onChange: (v: SizeRow[]) => void; chart?: string; onChart?: (v: string) => void; onBusy?: (busy: boolean) => void; error?: string; inputClass: string }) {
  const w = kindWords[lang];
  /* the size chart: a picture he uploads (a file that is not a picture says so) */
  const [chartBad, setChartBad] = useState<boolean | PictureLimit>(false);
  /* Reads and keeps the chosen chart; what it gives back puts it on the product.
     The form hears it is busy (onBusy) from the pick until the chart is in place, so Save waits for it. */
  const pickChart = async (f: File) => {
    setChartBad(false);
    const read = f.size <= mostBytes(imageRules.photo) ? await readPhoto(f, 1400) : null;
    /* a signed-in store keeps it on the server (components/media.ts); otherwise, or if it can't be sent now, it stays here */
    const r = read ? await keepNewPicture(read, "product") : null;
    /* no room for pictures: the chart it had stays, and the form says why */
    if (r && "problem" in r) return void setChartBad(r.problem);
    const sent = r?.url ?? null;
    /* kept in this browser (not sent): a big moving picture as its first frame, so the product can still be kept */
    const url = sent && sent === read ? await keptInBrowser(sent, { max: 1400 }) : sent;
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
  /* a change, its rows' keys, and the known sizes put in order (smallest first: sizeOrder) */
  const change = (list: SizeRow[], rowKeys: number[]) => {
    const order = sizeOrder(list);
    keys.current = order.map((j) => rowKeys[j]);
    onChange(order.map((j) => list[j]));
    return order;
  };
  /* he leaves a size's name: the box shows it as it is kept (safeOrder sizeName), and the sizes go in order */
  const leaveName = (i: number) => {
    if (lockedSizes) return;
    const name = sizeName(sizes[i]?.name);
    const list = !sizes[i] || sizes[i].name === name ? sizes : sizes.map((z, j) => (j === i ? { ...z, name } : z));
    if (list !== sizes || sortSizes(sizes) !== sizes) change(list, keys.current);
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
      {/* sizes held (lockedSizes): nothing to add, so no quick sizes */}
      {!lockedSizes && (
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <span className="me-1 text-xs text-dk-muted">{w.quick}</span>
        {/* smallest on the left in both languages, as the store's product page shows them (owner, 17 Dec 2026) */}
        <span dir="ltr" className="flex flex-wrap items-center gap-1.5">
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
        </span>
      </div>
      )}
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
            <input value={z.name} readOnly={lockedSizes} tabIndex={lockedSizes ? -1 : undefined} onChange={(e) => edit(i, { name: e.target.value })} onBlur={() => leaveName(i)} maxLength={SIZE_MAX.name} aria-label={w.sizeName} dir="auto" className={`${inputClass} h-10 ${lockedSizes ? "cursor-default !border-dk-line !bg-page !text-dk-muted" : ""}`} />
            <span className="relative block">
              <input value={lockedQty ? String(lockedQty[i] ?? 0) : z.quantity} readOnly={!!lockedQty} tabIndex={lockedQty ? -1 : undefined} onChange={(e) => edit(i, { quantity: typedCount(e.target.value).slice(0, 6) })} inputMode="numeric" dir="ltr" aria-label={`${w.sizeQty} ${z.name}`} className={`${inputClass} h-10 pe-16 text-start ${lockedQty ? "cursor-default !border-dk-line !bg-page !text-dk-muted" : ""}`} />
              {/* a named size with none left: the customer sees it as sold out */}
              {/* «نفد» once a quantity of 0 is written (not while the box is still empty), with room kept for it so it never covers the number */}
              {z.name.trim() && (lockedQty ? !((lockedQty[i] ?? 0) > 0) : z.quantity.trim() !== "" && !(Number(z.quantity) > 0)) && <em className="absolute end-2 top-1/2 -translate-y-1/2 rounded-full bg-[#fbe6e4] px-[7px] py-1 text-[10.5px] font-semibold not-italic leading-none text-[#c0362c]">{p.soldOut}</em>}
            </span>
            {lockedSizes ? <span /> : <button type="button" onClick={() => change(sizes.filter((_, j) => j !== i), keys.current.filter((_, j) => j !== i))} aria-label={`${w.removeSize} ${z.name}`} title={w.removeSize} className="grid h-8 w-8 place-items-center rounded-full border border-dk-line bg-white text-dk-muted transition hover:border-dk-ink-2 hover:text-dk-ink">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M7 7L17 17M17 7L7 17" /></svg>
            </button>}
          </div>
        ))}
      </div>
      {(error || twice) && <p role="alert" className="mt-1.5 text-[12.5px] text-[#c0362c]">{error || w.errSizesTwice(twice)}</p>}
      <div className="mt-3 flex items-center justify-between">
        {sizes.length < SIZE_MAX.count && !lockedSizes ? (
          <button type="button" onClick={() => { const order = change([...sizes, { name: "", quantity: "" }], [...keys.current, ++lastKey.current]); focusNew.current = { row: order.indexOf(sizes.length), box: 0 }; }} className="text-[12.5px] font-semibold text-primary hover:underline">{w.addSize}</button>
        ) : <span />}
        <span className="text-[12.5px] text-dk-muted">
          {w.total}: <b className="font-semibold text-dk-ink">{p.pieces(total)}</b>
          {/* in colours: the quantities are typed colour by colour, below */}
          {lockedQty && <span className="block">{lockedNote ?? (lang === "ar" ? "الكميات من «ألوان المنتج» بالأسفل." : "Quantities come from “Product colours” below.")}</span>}
        </span>
      </div>
      {/* the size chart: optional, a picture customers open from the product page beside the sizes */}
      {onChart && (
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3.5 border-t border-dk-line pt-4">
        <div className="min-w-[200px] flex-1">
          <b className="text-[13.5px] font-semibold">{w.chart} <span className="text-xs font-normal text-dk-muted">{w.optional}</span></b>
          <p className="mt-1 text-[12.5px] leading-relaxed text-dk-muted">{w.chartHint}</p>
          {chartBad && <p role="alert" className="mt-1.5 text-[12.5px] text-[#c0362c]">{chartBad === true ? w.chartBad : pictureLimitWords[lang][chartBad]}</p>}
        </div>
        {/* OWNER DECIDES (gap 11): the mock-up has a plain "Upload the chart picture" button; single pictures use FileDrop */}
        {/* a set width: the picker fills its box, so a box sized by its content would be 0 wide and nothing could be pressed */}
        <div className="w-full sm:w-56">
          <PictureDrop lang={lang} compact fit="contain" accept="image/png,image/jpeg,image/webp" value={chart} name={w.chart} label={w.chartUpload} onFile={pickChart} onRemove={() => onChart("")} onBusy={onBusy} />
        </div>
      </div>
      )}
    </div>
  );
}
