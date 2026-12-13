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

/** The sizes of a piece of clothing or a pair of shoes: one press adds a usual size, each size has its own quantity.
    Without `onChart` the size chart part is left out (setup leaves it for the Products page). `onBusy` hears when the size
    chart starts and finishes uploading, so the form waits for it before saving. */
export function SizesEditor({ id = "p-sizes", lang, kind, sizes, onChange, chart = "", onChart, onBusy, error, inputClass, bare = false }: { /* the heading is the section's own (the product form) */ bare?: boolean; id?: string; lang: Lang; kind: ProductKind; sizes: { name: string; quantity: string }[]; onChange: (v: { name: string; quantity: string }[]) => void; chart?: string; onChart?: (v: string) => void; onBusy?: (busy: boolean) => void; error?: string; inputClass: string }) {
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
  const total = sizes.reduce((n, z) => n + Math.max(0, Math.floor(Number(z.quantity) || 0)), 0);
  const edit = (i: number, patch: Partial<{ name: string; quantity: string }>) => onChange(sizes.map((z, j) => (j === i ? { ...z, ...patch } : z)));
  /* a new row puts the keyboard in it: "Another size" in its name, a quick size in its quantity (it has its name) */
  const box = useRef<HTMLDivElement>(null);
  const focusNew = useRef<"" | "name" | "qty">("");
  useEffect(() => {
    if (!focusNew.current) return;
    const at = focusNew.current === "name" ? 0 : 1;
    focusNew.current = "";
    box.current?.querySelectorAll<HTMLInputElement>("[data-size-row]:last-of-type input")[at]?.focus({ preventScroll: true });
  }, [sizes.length]);
  const p = productsCopy[lang];
  return (
    <div ref={box} id={id} tabIndex={-1} className="outline-none">
      <div>
        {!bare && <p className="text-sm font-semibold">{w.sizes}</p>}
        <p className="mt-1 text-[12.5px] leading-relaxed text-[#6e5f52]">{w.sizesHint}</p>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <span className="me-1 text-xs text-[#6e5f52]">{w.quick}</span>
        {presets.map((n) => {
          const used = has(n);
          return (
            <button
              key={n}
              type="button"
              disabled={used || sizes.length >= SIZE_MAX.count}
              aria-pressed={used}
              onClick={() => { focusNew.current = "qty"; onChange([...sizes, { name: n, quantity: "" }]); }}
              className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors duration-200 ${used ? "cursor-default border-transparent bg-[#fdebdc] text-[#8f4512]" : "border-[#ebe4da] bg-white text-[#34251a] hover:border-[#34251a]"}`}
              dir="ltr"
            >
              {n}
            </button>
          );
        })}
      </div>
      {sizes.length > 0 && (
        <div className="mb-1.5 mt-3.5 grid grid-cols-[minmax(0,1fr)_minmax(0,150px)_32px] gap-2 text-[11.5px] text-[#6e5f52] max-sm:grid-cols-[minmax(0,1fr)_minmax(0,110px)_32px]">
          <span>{w.sizeName}</span>
          <span>{w.sizeQty}</span>
          <span />
        </div>
      )}
      <div className="grid gap-2">
        {sizes.map((z, i) => (
          <div key={i} data-size-row className="grid animate-[ppin_.3s_cubic-bezier(.22,1,.36,1)] grid-cols-[minmax(0,1fr)_minmax(0,150px)_32px] items-center gap-2 max-sm:grid-cols-[minmax(0,1fr)_minmax(0,110px)_32px]">
            <input value={z.name} onChange={(e) => edit(i, { name: e.target.value })} maxLength={SIZE_MAX.name} aria-label={w.sizeName} dir="auto" className={`${inputClass} h-10`} />
            <span className="relative block">
              <input value={z.quantity} onChange={(e) => edit(i, { quantity: latin(e.target.value).replace(/[^0-9]/g, "").slice(0, 6) })} inputMode="numeric" dir="ltr" aria-label={`${w.sizeQty} ${z.name}`} className={`${inputClass} h-10 text-start`} />
              {/* a named size with none left: the customer sees it as sold out */}
              {z.name.trim() && !(Number(z.quantity) > 0) && <em className="absolute end-2 top-1/2 -translate-y-1/2 rounded-full bg-[#fbe6e4] px-[7px] py-1 text-[10.5px] font-semibold not-italic leading-none text-[#c0362c]">{p.soldOut}</em>}
            </span>
            <button type="button" onClick={() => onChange(sizes.filter((_, j) => j !== i))} aria-label={`${w.removeSize} ${z.name}`} title={w.removeSize} className="grid h-8 w-8 place-items-center rounded-full border border-[#ebe4da] bg-white text-[#6e5f52] transition hover:border-[#34251a] hover:text-[#1b120c]">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M7 7L17 17M17 7L7 17" /></svg>
            </button>
          </div>
        ))}
      </div>
      {(error || twice) && <p role="alert" className="mt-1.5 text-[12.5px] text-[#c0362c]">{error || w.errSizesTwice(twice)}</p>}
      <div className="mt-3 flex items-center justify-between">
        {sizes.length < SIZE_MAX.count ? (
          <button type="button" onClick={() => { focusNew.current = "name"; onChange([...sizes, { name: "", quantity: "" }]); }} className="text-[12.5px] font-semibold text-[#c4621c] hover:underline">{w.addSize}</button>
        ) : <span />}
        <span className="text-[12.5px] text-[#6e5f52]">{w.total}: <b dir="ltr" className="font-semibold text-[#1b120c]">{total}</b> {p.piecesWord}</span>
      </div>
      {/* the size chart: optional, a picture customers open from the product page beside the sizes */}
      {onChart && (
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3.5 border-t border-[#ebe4da] pt-4">
        <div className="min-w-[200px] flex-1">
          <b className="text-[13.5px] font-semibold">{w.chart} <span className="text-xs font-normal text-[#6e5f52]">{w.optional}</span></b>
          <p className="mt-1 text-[12.5px] leading-relaxed text-[#6e5f52]">{w.chartHint}</p>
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
