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
import { RequiredMark } from "./Required";
import { SIZE_MAX, sizeTwice, type ProductKind } from "./safeOrder";

/** The sizes of a piece of clothing or a pair of shoes: one press adds a usual size, each size has its own quantity.
    Without `onChart` the size chart part is left out (setup leaves it for the Products page). `onBusy` hears when the size
    chart starts and finishes uploading, so the form waits for it before saving. */
export function SizesEditor({ id = "p-sizes", lang, kind, sizes, onChange, chart = "", onChart, onBusy, error, inputClass }: { id?: string; lang: Lang; kind: ProductKind; sizes: { name: string; quantity: string }[]; onChange: (v: { name: string; quantity: string }[]) => void; chart?: string; onChart?: (v: string) => void; onBusy?: (busy: boolean) => void; error?: string; inputClass: string }) {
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
  const presets = (sizePresets[kind] ?? sizePresets.clothing ?? []).filter((n) => !has(n));
  /* two sizes with the same name (only capitals or spaces apart): said at once, and the form refuses to save it */
  const twice = sizeTwice(sizes);
  const total = sizes.reduce((n, z) => n + Math.max(0, Math.floor(Number(z.quantity) || 0)), 0);
  const edit = (i: number, patch: Partial<{ name: string; quantity: string }>) => onChange(sizes.map((z, j) => (j === i ? { ...z, ...patch } : z)));
  /* "Another size" puts the keyboard in the new row's name (without jumping: RevealAdded scrolls it gently into view) */
  const box = useRef<HTMLDivElement>(null);
  const focusNew = useRef(false);
  useEffect(() => {
    if (!focusNew.current) return;
    focusNew.current = false;
    box.current?.querySelector<HTMLInputElement>("[data-size-row]:last-of-type input")?.focus({ preventScroll: true });
  }, [sizes.length]);
  return (
    <div ref={box} id={id} tabIndex={-1} className="space-y-3 outline-none">
      <div>
        <p className="text-sm font-semibold">{w.sizes}<RequiredMark /></p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">{w.sizesHint}</p>
      </div>
      {presets.length > 0 && sizes.length < SIZE_MAX.count && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-muted">{w.quick}</span>
          {presets.map((n) => (
            <button key={n} type="button" onClick={() => onChange([...sizes, { name: n, quantity: "0" }])} className="h-8 min-w-[2.5rem] rounded-lg border border-fg/15 px-2.5 text-xs font-bold transition hover:border-primary hover:bg-primary/10" dir="ltr">
              {n}
            </button>
          ))}
        </div>
      )}
      {sizes.length > 0 && (
        <div className="space-y-2">
          <div className="grid grid-cols-[1fr_1fr_2.25rem] gap-2 text-xs font-semibold text-muted">
            <span>{w.sizeName}</span>
            <span>{w.sizeQty}</span>
            <span />
          </div>
          {sizes.map((z, i) => (
            <div key={i} data-size-row className="grid grid-cols-[1fr_1fr_2.25rem] items-center gap-2">
              <input value={z.name} onChange={(e) => edit(i, { name: e.target.value })} maxLength={SIZE_MAX.name} aria-label={w.sizeName} dir="auto" className={`${inputClass} h-10`} />
              <input value={z.quantity} onChange={(e) => edit(i, { quantity: latin(e.target.value).replace(/[^0-9]/g, "").slice(0, 6) })} inputMode="numeric" dir="ltr" aria-label={`${w.sizeQty} ${z.name}`} className={`${inputClass} h-10 text-start`} />
              <button type="button" onClick={() => onChange(sizes.filter((_, j) => j !== i))} aria-label={`${w.removeSize} ${z.name}`} title={w.removeSize} className="grid h-9 w-9 place-items-center rounded-lg text-muted transition hover:bg-rose-500/10 hover:text-rose-600">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
            </div>
          ))}
        </div>
      )}
      {sizes.length < SIZE_MAX.count && (
        <button type="button" onClick={() => { focusNew.current = true; onChange([...sizes, { name: "", quantity: "0" }]); }} className="text-sm font-semibold text-primary hover:underline">{w.addSize}</button>
      )}
      {sizes.length > 0 && <p className="text-xs font-semibold">{w.total}: {productsCopy[lang].pieces(total)}</p>}
      {(error || twice) && <p role="alert" className="text-xs font-semibold text-rose-600">{error || w.errSizesTwice(twice)}</p>}
      {/* the size chart: optional, a picture customers open from the product page beside the sizes */}
      {onChart && (
      <div className="rounded-xl bg-soft/70 p-3">
        <p className="text-sm font-semibold">{w.chart} <span className="text-xs font-normal text-muted">{w.optional}</span></p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">{w.chartHint}</p>
        <div className="mt-2.5">
          <DitherPicture lang={lang} bare compact fit="contain" accept="image/png,image/jpeg,image/webp" value={chart} name={w.chart} label={w.chartUpload} onFile={pickChart} onRemove={() => onChart("")} onBusy={onBusy} />
        </div>
        {chartBad && <p role="alert" className="mt-2 text-xs font-semibold text-rose-600">{w.chartBad}</p>}
      </div>
      )}
    </div>
  );
}
