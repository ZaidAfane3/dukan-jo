"use client";

/* The full-page form of one discount («الخصومات», DiscountsPage.tsx), with its products window and its fields */

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { type Lang } from "./content";
import { DatePicker } from "./dash/DatePicker";
import { usePrefs } from "./Prefs";
import { latin } from "./digits";
import { searchMatches } from "./foldText";
import { COUPON_MAX, typedCount, typedMoney, type Coupon, type Product } from "./records";
import { discountWords, type DiscountWords } from "./discountsContent";
import { KNOWN_CITIES, isUnlimited, salePrice, sellableStock } from "./safeOrder";
import { safeStoredImage } from "./safe";
import { useCategoryItems } from "./productFields";
import { categoryKey, categoryLabel, sameCategory } from "./storefront/categories";
import { onCategoryRenames, withRenamedCategories } from "./categoryChanges";
import { useLeaveGuard } from "./leaveGuard";
import { StatefulButton } from "./StatefulButton";
import { useBoxErrors, useSaid, useSending } from "./useSending";
import type { Outcome } from "./store/backend";
import { itemOnTop, tempId } from "./store/ops";
import { notKept } from "./store/words";
import { jod, usePublicSettings } from "./platformPublic";
import { EmptyState } from "./dash/EmptyState";
import { StackToast } from "./dash/Toast";
import type { DiscountFeature, DiscountFeatures } from "./diwan/platformSettings";
import { storeToday } from "./jordanTime";
import { currencyWord, moneyText } from "./moneyText";
import { Jod } from "./Jod";
import { btnBad, btnGhost, btnInk, CloseX, field, Head, Icon, Modal, tone } from "./discountBits";
import { details, num, toCoupon, toDraft, validate, type Draft, type Errors } from "./discountDraft";

/* «اختر المنتجات»: his products with search; the ticked ones are kept with Done */
function ProductsWindow({ w, products, chosen, onDone, onClose }: { w: DiscountWords; products: Product[]; chosen: number[]; onDone: (ids: number[]) => void; onClose: () => void }) {
  const { lang } = usePrefs();
  const [sel, setSel] = useState<number[]>(chosen);
  const [q, setQ] = useState("");
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => search.current?.focus(), []);
  const hits = products.filter((p) => searchMatches([p.name, p.nameAr, p.nameEn], q));
  return (
    <Modal labelledBy="dz-prod-t" onClose={onClose}>
      <header className="flex items-center justify-between px-[22px] pb-2.5 pt-3">
        <h2 id="dz-prod-t" className="text-[17px] font-semibold">{w.chooseProducts}</h2>
        <CloseX label={w.close} onClick={onClose} />
      </header>
      <div className="px-[22px] pb-3 pt-1">
        <input ref={search} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={w.searchProducts} aria-label={w.searchProducts} className={`${field} [&::-webkit-search-cancel-button]:hidden`} />
      </div>
      <div className={`max-h-[min(52vh,420px)] overflow-auto border-t ${tone.line}`}>
        {hits.map((p) => {
          const stock = isUnlimited(p) ? null : sellableStock(p);
          const sale = salePrice(p.price, p.sale);
          const pic = safeStoredImage(p.images?.[0]);
          const on = sel.includes(p.id);
          return (
            <label key={p.id} className={`flex cursor-pointer items-center gap-3 border-b ${tone.line} px-[22px] py-3 transition-colors duration-200 hover:bg-white ${on ? "bg-brand/[.07]" : ""}`}>
              <input type="checkbox" checked={on} onChange={() => setSel((s) => (s.includes(p.id) ? s.filter((x) => x !== p.id) : [...s, p.id]))} className="h-[17px] w-[17px] accent-dk-ink" />
              <span className="grid h-[46px] w-[46px] shrink-0 place-items-center overflow-hidden rounded-xl bg-dk-line">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {pic && <img src={pic} alt="" className="h-full w-full object-cover" />}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <b className="truncate text-sm font-semibold">{p.name}</b>
                <small className={`text-xs ${stock === 0 ? tone.bad : tone.muted}`}>
                  {stock === null ? w.always : stock > 0 ? `${w.inStock}${stock}` : w.soldOut}
                  {p.hidden ? ` · ${w.hidden}` : ""}
                </small>
              </span>
              <span className="whitespace-nowrap text-[13px] font-semibold">
                {sale !== null && <s className={`me-1.5 font-normal ${tone.muted}`}>{moneyText(p.price ?? 0)}</s>}
                <Jod n={sale ?? p.price ?? 0} lang={lang} curAs="span" />
              </span>
            </label>
          );
        })}
        {!hits.length && (
          <div className="px-[22px] py-3">
            <EmptyState compact live icon={<Icon name="prod" size={32} />} hint={w.noMatch} />
          </div>
        )}
      </div>
      <footer className={`flex items-center justify-end gap-2 border-t ${tone.line} px-[22px] pb-1.5 pt-3`}>
        <span className={`me-auto self-center text-[13px] ${tone.muted}`}>{sel.length ? `${w.chosen}${sel.length}` : ""}</span>
        <button type="button" onClick={onClose} className={btnGhost}>{w.cancel}</button>
        <button type="button" onClick={() => onDone(sel)} className={btnInk}>{w.done}</button>
      </footer>
    </Modal>
  );
}

/* ====================================================================
   The form
   ==================================================================== */

/* ---- the form's small parts (the mock-up's radio, check, money, count, chips, browse, panel) ----
   Kept outside the form, reading it through FormCtx, so React keeps the same field between keystrokes (a part made
   inside the form would be a new component on every render, and its field would lose the cursor). */
type BrowseKey = "picks" | "buyPicks" | "getPicks";
type Ctx = { d: Draft; set: <K extends keyof Draft>(k: K, v: Draft[K]) => void; err: Errors; w: DiscountWords; products: Product[]; browse: (k: BrowseKey) => void };
const FormCtx = createContext<Ctx | null>(null);
const useForm = () => useContext(FormCtx) as Ctx;
const invOf = (err: Errors, k: string) => (err[k] ? { "aria-invalid": true as const, "aria-describedby": `dz-${k}-e` } : {});

function Err({ k }: { k: string }) {
  const { err } = useForm();
  return err[k] ? <small id={`dz-${k}-e`} data-dz-err tabIndex={-1} className={`mt-[5px] block text-xs ${tone.bad}`}>{err[k]}</small> : null;
}
function L({ children, htmlFor, top = true }: { children: React.ReactNode; htmlFor?: string; top?: boolean }) {
  const cls = `mb-1.5 block text-[12.5px] ${tone.muted} ${top ? "mt-3.5" : ""}`;
  return htmlFor ? <label htmlFor={htmlFor} className={cls}>{children}</label> : <p className={cls}>{children}</p>;
}
const Hint = ({ children }: { children: React.ReactNode }) => <small className={`mt-1.5 block text-xs ${tone.muted}`}>{children}</small>;
function Radio<K extends "buyBy" | "getKind" | "cities" | "min">({ k, v, label, children }: { k: K; v: Draft[K]; label: string; children?: React.ReactNode }) {
  const { d, set } = useForm();
  return (
    <>
      <label className="flex cursor-pointer items-start gap-2.5 py-[7px] text-sm">
        <input type="radio" name={`dz-${k}`} checked={d[k] === v} onChange={() => set(k, v)} className="mt-[3px] accent-dk-ink" />
        <span>{label}</span>
      </label>
      {d[k] === v && children && <div className="ms-[26px] pb-2 pt-0.5">{children}</div>}
    </>
  );
}
function Check({ on, onChange, label, hint, children }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string; children?: React.ReactNode }) {
  return (
    <>
      <label className="flex cursor-pointer items-start gap-2.5 py-[7px] text-sm">
        <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="mt-[3px] accent-dk-ink" />
        <span>
          {label}
          {hint && <small className={`mt-0.5 block text-xs ${tone.muted}`}>{hint}</small>}
        </span>
      </label>
      {on && children && <div className="ms-[26px] pb-2 pt-0.5">{children}</div>}
    </>
  );
}
/* an amount in JOD, or a percent: the unit box after the number */
function Money({ k, unit, ph = "0.00", max = 9 }: { k: "buyAmt" | "getVal" | "cap" | "minAmt" | "value"; unit?: string; ph?: string; max?: number }) {
  const { d, set, err, w } = useForm();
  const { lang } = usePrefs();
  /* more than 3 decimals typed or pasted: 3 are kept (the fils) and he is told, never cut silently */
  const [cut, setCut] = useState(false);
  return (
    <>
      <div className="flex items-center">
        <input id={`dz-${k}`} dir="ltr" inputMode="decimal" placeholder={ph} value={d[k]} onChange={(e) => {
            setCut((typedMoney(e.target.value, 9).split(".")[1] ?? "").length > 3);
            set(k, typedMoney(e.target.value, 3).slice(0, max));
          }} {...invOf(err, k)} className={`${field} h-[42px] rounded-e-none rtl:!rounded-l-none rtl:!rounded-r-xl rtl:text-right`} />
        <span className={`grid h-[42px] place-items-center rounded-e-xl border border-s-0 border-control bg-white px-3 text-[13px] font-semibold ${tone.muted}`}>{unit ?? currencyWord(lang)}</span>
      </div>
      <Err k={k} />
      {cut && !err[k] && <Hint>{w.filsOnly}</Hint>}
    </>
  );
}
/* a whole number with − and + (never under 1) */
function Count({ k }: { k: "buyQty" | "getQty" | "perOrderN" | "minQty" | "lim" }) {
  const { d, set, err, w } = useForm();
  return (
    <>
      <div dir="ltr" className={`flex max-w-[180px] items-center rounded-xl border border-control bg-white`}>
        <button type="button" aria-label={w.less} onClick={() => set(k, String(Math.max(1, (parseInt(d[k], 10) || 0) - 1)))} className="h-10 w-10 shrink-0 text-[17px]">−</button>
        <input id={`dz-${k}`} inputMode="numeric" value={d[k]} onChange={(e) => set(k, typedCount(e.target.value).slice(0, 4))} {...invOf(err, k)} className="h-10 min-w-0 flex-1 bg-transparent px-1 text-center text-sm outline-none aria-[invalid=true]:text-dk-bad" />
        <button type="button" aria-label={w.more} onClick={() => set(k, String((parseInt(d[k], 10) || 0) + 1))} className="h-10 w-10 shrink-0 text-[17px]">+</button>
      </div>
      <Err k={k} />
    </>
  );
}
/* chips that tick on and off (categories, cities). `same`: whether a saved value is this chip's (a category saved with
   its name in the other language is still that category's chip). `keepPicked`: a value picked here always shows, ticked,
   so it can be unticked, even when it is no longer one of `items` (a category deleted or renamed in another tab, or the
   browser's list was cleared), as the product form's category picker does: a pick nobody sees is never saved unseen */
function Chips({ k, items, same = (a, b) => a === b, keepPicked = false }: { k: "cats" | "cityPicks"; items: [string, string][]; same?: (a: string, b: string) => boolean; keepPicked?: boolean }) {
  const { d, set } = useForm();
  const off = keepPicked ? d[k].filter((x, i) => !items.some(([v]) => same(x, v)) && d[k].findIndex((y) => same(y, x)) === i) : [];
  const all: [string, string][] = [...items, ...off.map((x): [string, string] => [x, x])];
  return (
    <>
      <div role="group" id={`dz-${k}`} className="mt-2 flex flex-wrap gap-2">
        {all.map(([v, label]) => {
          const on = d[k].some((x) => same(x, v));
          return (
            <button key={v} type="button" aria-pressed={on} onClick={() => set(k, on ? d[k].filter((x) => !same(x, v)) : [...d[k], v])} className={`rounded-full border bg-white px-3 py-1.5 text-[12.5px] text-dk-ink transition-colors duration-200 ${on ? "border-dk-ink font-semibold shadow-[inset_0_0_0_1px_rgb(var(--dark))]" : tone.line}`}>
              {on ? "✓ " : ""}
              {label}
            </button>
          );
        })}
      </div>
      <Err k={k} />
    </>
  );
}
/* «تصفّح»: the products window; the chosen ones as chips with ✕ */
function Browse({ k }: { k: BrowseKey }) {
  const { d, set, err, w, products, browse } = useForm();
  const chosen = products.filter((p) => d[k].includes(p.id));
  /* chosen before, deleted since: said, so a pick nobody sees is never saved unseen */
  const gone = d[k].filter((id) => !products.some((p) => p.id === id));
  return (
    <>
      <div className="mt-2 flex flex-col items-start gap-2">
        <button type="button" id={`dz-${k}`} onClick={() => browse(k)} {...invOf(err, k)} className={`${btnGhost} aria-[invalid=true]:border-dk-bad`}>{w.browse}</button>
        {chosen.length || gone.length ? (
          <div className="flex flex-wrap gap-2">
            {chosen.map((p) => {
              const pic = safeStoredImage(p.images?.[0]);
              return (
                <span key={p.id} className={`inline-flex items-center gap-1.5 rounded-full border ${tone.line} bg-white py-[5px] pe-2 ps-3 text-[12.5px]`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {pic && <img src={pic} alt="" className="h-[22px] w-[22px] rounded-full object-cover" />}
                  {p.name}
                  <button type="button" aria-label={`${w.remove}${p.name}`} onClick={() => set(k, d[k].filter((x) => x !== p.id))} className={`rounded-full px-1 py-0.5 text-[11px] leading-none ${tone.muted} hover:bg-dk-line hover:text-dk-ink`}>✕</button>
                </span>
              );
            })}
            {gone.length > 0 && (
              <span className={`inline-flex items-center gap-1.5 rounded-full border border-dashed ${tone.line} bg-white py-[5px] pe-2 ps-3 text-[12.5px] ${tone.muted}`}>
                {w.gonePicks(gone.length)}
                <button type="button" aria-label={`${w.remove}${w.gonePicks(gone.length)}`} onClick={() => set(k, d[k].filter((x) => !gone.includes(x)))} className={`rounded-full px-1 py-0.5 text-[11px] leading-none ${tone.muted} hover:bg-dk-line hover:text-dk-ink`}>✕</button>
              </span>
            )}
          </div>
        ) : (
          <Hint>{w.noPicks}</Hint>
        )}
      </div>
      <Err k={k} />
    </>
  );
}
const Panel = ({ title, children }: { title?: string; children: React.ReactNode }) => (
  <section className={`rounded-[28px] ${tone.soft} px-[22px] py-5`}>
    {title && <h3 className="mb-2.5 text-base font-semibold">{title}</h3>}
    {children}
  </section>
);
function Select<V extends string>({ value, onChange, options, label }: { value: V; onChange: (v: V) => void; options: [V, string][]; label?: string }) {
  return (
    <select value={value} aria-label={label} onChange={(e) => onChange(e.target.value as V)} className={`${field} h-[42px]`}>
      {options.map(([v, t]) => (
        <option key={v} value={v}>{t}</option>
      ))}
    </select>
  );
}

export function DiscountForm({ initial, list, products, features, onSave, onDelete, onClose }: { initial: Draft; list: Coupon[]; products: Product[]; features: DiscountFeatures; onSave: (c: Coupon, was: Coupon | null, id: string) => Promise<Outcome>; onDelete: (c: Coupon) => Promise<Outcome>; onClose: () => void }) {
  const { lang } = usePrefs();
  const w = discountWords[lang];
  const ship = usePublicSettings().dukkan_ship;
  const [d, setD] = useState<Draft>(initial);
  /* the discount as opened or last saved: only a change since is asked about on the way out (leaveGuard.ts) */
  const [from, setFrom] = useState<Draft>(initial);
  const key = (x: Draft) => JSON.stringify({ ...x, id: null, base: null });
  /* the id of a new one, the same for each Save of this form */
  const [newId] = useState(tempId);
  /* his other discounts: the list has this form's new one too, once it was kept and its answer was lost */
  const others = list.filter((x) => x.id !== newId);
  /* Save shows the discount reaching the server (StatefulButton.tsx); the form closes once it says it was saved */
  const form = useSending();
  const [removing, setRemoving] = useState(false);
  /* why it was not kept: goes as soon as he changes something */
  const [why, setWhy] = useSaid(d);
  const leave = useLeaveGuard(!form.saved && key(d) !== key(from), form.busy || removing);
  const close = () => leave(onClose);
  /* his categories window renamed or deleted categories (maybe in another tab): the discount open here takes the same
     names, keeping what he typed, so its Save never brings an old one back (categoryChanges.ts). The saved discount it
     was opened from (base) takes them too: the saved list has them already. */
  useEffect(() => onCategoryRenames((r) => {
    setD((x) => {
      const n = withRenamedCategories(x, "cats", r);
      const base = x.base && withRenamedCategories(x.base, "cats", r);
      return base === x.base ? n : { ...n, base };
    });
    setFrom((x) => withRenamedCategories(x, "cats", r));
  }), []);
  /* a mistake goes when its box changes, or what its rule compares it with */
  const [err, setErr] = useBoxErrors<Errors>({ ...d, code: [d.code, d.method], value: [d.value, d.vKind], getVal: [d.getVal, d.getKind], end: [d.end, d.endT, d.start, d.startT] });
  const [browsing, setBrowsing] = useState<"picks" | "buyPicks" | "getPicks" | null>(null);
  const [toast, setToast] = useState<{ title: string; sub: string } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(id);
  }, [toast]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const inv = (k: string) => invOf(err, k);
  /* a Bastah switch that is off hides its option, unless this discount already uses it (he can then take it out) */
  const shows = (k: DiscountFeature, uses: boolean) => features[k] !== false || uses;

  /* his categories (the Products page's list, and any other a product has), each once, named in his language, read again
     whenever the list changes (another tab, his categories window), so a renamed or deleted one is never offered; a discount
     keeps a category by the name products keep (categoryKey) and finds it by either of its names (sameCategory) */
  const catList = useCategoryItems(products);
  const cats = useMemo(() => catList.map((c): [string, string] => [categoryKey(c), categoryLabel(c, lang)]), [catList, lang]);
  const sameCat = (a: string, b: string) => sameCategory(a, b, catList);

  /* «كوبون خصم N» before a code is typed: N counts up with the store's discounts, newest first in the list */
  const defName = () => {
    const i = others.findIndex((x) => x.id === d.id);
    return w.defName + (i >= 0 ? others.length - i : others.length + 1);
  };

  /* the first marked field comes into view with the cursor in it, once the toast is up: as it comes in, framer-motion
     measures it and puts the page back where it was, which stops a scroll on its way */
  const toMarked = () =>
    setTimeout(() => {
      const first = document.querySelector<HTMLElement>('#dz-form [aria-invalid="true"], #dz-form [data-dz-err]');
      first?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      first?.focus?.({ preventScroll: true });
    }, 60);
  const submit = async () => {
    if (form.busy || removing) return;
    const e = validate(d, others, w);
    setErr(e);
    const keys = Object.keys(e);
    if (keys.length) {
      /* and the toast says how many need a change */
      toMarked();
      setToast({ title: w.checkTitle, sub: w.checkSub(keys.length) });
      return;
    }
    const c = toCoupon(d, lang);
    if (!c) return setWhy(notKept[lang].refused);
    const base = d.base;
    const r = await form.send(() => onSave(c, base, newId), (o) => o.result === "ok");
    if (!r) return;
    if (r.result === "ok") return form.afterSaved(onClose);
    if (r.result === "refused" && r.code === "code-taken") {
      setErr({ code: w.errDup });
      return toMarked();
    }
    /* changed elsewhere meanwhile: his own changes on what it is now, for him to check and save again */
    const now = r.result === "changed" && base ? r.items?.discounts?.[0]?.value : null;
    if (now && base) {
      setD(toDraft(itemOnTop("discounts", base, c, now), now));
      setFrom(toDraft(now));
    }
    setWhy(notKept[lang][r.result]);
  };
  const drop = async (c: Coupon) => {
    if (form.busy || removing) return;
    setRemoving(true);
    const o = await onDelete(c);
    setRemoving(false);
    if (o.result !== "ok") setWhy(notKept[lang][o.result]);
  };

  const ty = w.types[d.type];
  const showAuto = !d.next && shows("auto", d.method === "auto");
  const cityItems: [string, string][] = KNOWN_CITIES.en.map((c, i) => [c, lang === "ar" ? KNOWN_CITIES.ar[i] : c]);
  const combOn = (["prod", "order", "ship"] as const).filter((k) => d.comb[k]);

  return (
    <FormCtx.Provider value={{ d, set, err, w, products, browse: setBrowsing }}>
      <div className="mb-3 flex items-center gap-2.5">
        <button type="button" onClick={close} aria-label={w.back} className={`grid h-[38px] w-[38px] place-items-center rounded-full border ${tone.line} bg-white`}>
          {lang === "ar" ? "→" : "←"}
        </button>
        <span className={tone.muted}>{w.eyebrow}</span>
      </div>
      <Head lang={lang} eyebrow={w.eyebrow} h1={d.base ? w.editH : w.createH} />

      <div ref={form.hold} className="grid items-start gap-[22px] min-[1101px]:grid-cols-[minmax(0,1fr)_320px]">
        <form id="dz-form" noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }} className="flex min-w-0 flex-col gap-3.5">
          {/* the kind, then code or automatic */}
          <Panel title={d.next ? w.nextType.t : ty.t}>
            {showAuto && (
              <>
                <L top={false}>{w.method}</L>
                <div role="radiogroup" className={`mb-0.5 inline-flex flex-wrap gap-0.5 rounded-full bg-white/70 p-[3px]`}>
                  {(["code", "auto"] as const).map((m) => (
                    <button key={m} type="button" role="radio" aria-checked={d.method === m} onClick={() => set("method", m)} className={`rounded-full px-[13px] py-[5px] text-[12.5px] transition-colors duration-200 ${d.method === m ? "bg-white text-dk-ink shadow-[0_1px_2px_rgb(var(--dark)/.1)]" : tone.muted}`}>
                      {w.methods[m]}
                    </button>
                  ))}
                </div>
              </>
            )}
            {d.method === "code" || d.next ? (
              <>
                <div className={`mb-1.5 flex items-center justify-between ${showAuto ? "mt-3.5" : ""}`}>
                  <label htmlFor="dz-code" className={`text-[12.5px] ${tone.muted}`}>{d.next ? w.prefix : w.code}</label>
                  <button type="button" onClick={() => set("code", randomCode())} className="text-[12.5px] font-semibold text-dk-brand-ink hover:underline">{w.generate}</button>
                </div>
                <input id="dz-code" dir="ltr" maxLength={COUPON_MAX.code} autoComplete="off" spellCheck={false} placeholder="RAMADAN20" value={d.code} onChange={(e) => set("code", latin(e.target.value).toUpperCase().replace(/\s+/g, ""))} {...inv("code")} className={field} />
                <Err k="code" />
                <Hint>{d.next ? w.nextNote : w.codeHint}</Hint>
                {d.next && (
                  <>
                    <L htmlFor="dz-validDays">{w.validDays}</L>
                    <input id="dz-validDays" dir="ltr" inputMode="numeric" value={d.validDays} onChange={(e) => set("validDays", typedCount(e.target.value).slice(0, 3))} {...inv("validDays")} className={`${field} max-w-[220px]`} />
                    <Err k="validDays" />
                  </>
                )}
              </>
            ) : (
              <>
                <L htmlFor="dz-title">{w.title}</L>
                <input id="dz-title" maxLength={COUPON_MAX.name} value={d.title} onChange={(e) => set("title", e.target.value)} {...inv("title")} className={field} />
                <Err k="title" />
                <Hint>{w.titleHint}</Hint>
              </>
            )}
          </Panel>

          {/* the value: a percent or an amount; amount off products also says what it is for */}
          {(d.type === "prod" || d.type === "order") && (
            <Panel title={w.value}>
              <div className="grid grid-cols-1 items-start gap-2.5 sm:grid-cols-2">
                <Select<"pct" | "fix"> label={w.valueType} value={d.vKind} onChange={(v) => setD((x) => ({ ...x, vKind: v, value: "" }))} options={[["pct", w.pct], ["fix", w.fix]]} />
                <div>
                  <Money k="value" unit={d.vKind === "pct" ? "%" : currencyWord(lang)} ph={d.vKind === "pct" ? "10" : "0.00"} max={7} />
                </div>
              </div>
              {d.type === "prod" && (
                <>
                  <L>{w.appliesTo}</L>
                  <Select<"prods" | "cats"> label={w.appliesTo} value={d.applies} onChange={(v) => set("applies", v)} options={[["prods", w.prods], ["cats", w.cats]]} />
                  {d.applies === "cats" ? (cats.length || d.cats.length ? <Chips k="cats" items={cats} same={sameCat} keepPicked /> : <><Hint>{w.noCats}</Hint><Err k="cats" /></>) : <Browse k="picks" />}
                </>
              )}
            </Panel>
          )}

          {/* buy X get Y */}
          {d.type === "bxgy" && (
            <Panel title={w.value}>
              <h4 className="mb-1.5 text-sm font-semibold">{w.buys}</h4>
              <Radio k="buyBy" v="qty" label={w.minItems} />
              <Radio k="buyBy" v="amt" label={w.minAmount} />
              <L>{d.buyBy === "qty" ? w.qty : w.amount}</L>
              <div className="max-w-[220px]">{d.buyBy === "qty" ? <Count k="buyQty" /> : <Money k="buyAmt" />}</div>
              <L>{w.anyFrom}</L>
              <Browse k="buyPicks" />
              <hr className={`mb-3.5 mt-[18px] border-0 border-t ${tone.panelLine}`} />
              <h4 className="mb-1.5 text-sm font-semibold">{w.gets}</h4>
              <Hint>{w.getsHint}</Hint>
              <L>{w.qty}</L>
              <Count k="getQty" />
              <L>{w.anyFrom}</L>
              <Browse k="getPicks" />
              <L>{w.atValue}</L>
              <Radio k="getKind" v="pct" label={w.pct}>
                <div className="max-w-[220px]"><Money k="getVal" unit="%" ph="" max={3} /></div>
              </Radio>
              <Radio k="getKind" v="each" label={w.amountEach}>
                <div className="max-w-[220px]"><Money k="getVal" /></div>
              </Radio>
              <Radio k="getKind" v="free" label={w.free} />
              <hr className={`mb-3.5 mt-[18px] border-0 border-t ${tone.panelLine}`} />
              <Check on={d.perOrder} onChange={(v) => set("perOrder", v)} label={w.perOrder}>
                <Count k="perOrderN" />
              </Check>
            </Panel>
          )}

          {/* free delivery: the cities (Jordan only) and the fee it covers */}
          {d.type === "ship" && (
            <Panel title={w.cities}>
              <Radio k="cities" v="all" label={w.allCities} />
              {shows("cities", d.cities === "some") && (
                <Radio k="cities" v="some" label={w.someCities}>
                  <Chips k="cityPicks" items={cityItems} />
                </Radio>
              )}
              {shows("cap", d.capOn) && (
                <>
                  <L>{w.fees}</L>
                  <Check on={d.capOn} onChange={(v) => set("capOn", v)} label={w.capOn}>
                    <div className="max-w-[220px]"><Money k="cap" /></div>
                  </Check>
                </>
              )}
              {/* OWNER DECIDES: the old Free delivery page's note on Bastah Ship's fee
                  stays until he answers */}
              <p className={`mt-3 rounded-xl border ${tone.line} bg-white px-4 py-3 text-xs leading-relaxed ${tone.muted}`}>{ship.price > 0 ? FD_NOTE[lang].paid(jod(ship.price, lang)) : FD_NOTE[lang].free}</p>
            </Panel>
          )}

          {/* (not for a next-order coupon: each code is made for the customer of one order, who has ordered already) */}
          {!d.next && shows("who", d.who !== "all") && (
            <Panel title={w.who}>
              <Select<"all" | "new" | "back"> label={w.who} value={d.who} onChange={(v) => set("who", v)} options={[["all", w.whoAll], ["new", w.whoNew], ["back", w.whoBack]]} />
            </Panel>
          )}

          {d.type !== "bxgy" && (
            <Panel title={w.min}>
              <Radio k="min" v="none" label={w.minNone} />
              <Radio k="min" v="amt" label={w.minAmt}>
                <div className="max-w-[220px]"><Money k="minAmt" /></div>
                {d.type === "prod" && <Hint>{w.minChosen}</Hint>}
                {/* a fixed amount bigger than the minimum: a warning, never a block (owner, decision #52) */}
                {d.vKind === "fix" && num(d.value) > 0 && num(d.minAmt) > 0 && num(d.value) > num(d.minAmt) && <small role="status" className="mt-1.5 block text-xs text-amber-700">{w.overMin}</small>}
              </Radio>
              {shows("minQty", d.min === "qty") && (
                <Radio k="min" v="qty" label={w.minQty}>
                  <Count k="minQty" />
                </Radio>
              )}
            </Panel>
          )}

          <Panel title={w.limit}>
            <Check on={d.limOn} onChange={(v) => set("limOn", v)} label={w.limOn}>
              <Count k="lim" />
            </Check>
            {/* (not for a next-order coupon: each code is made for one customer and works once, components/discounts.ts nextCodeTerms) */}
            {!d.next && shows("oneEach", d.oneEach) && <Check on={d.oneEach} onChange={(v) => set("oneEach", v)} label={w.oneEach} hint={w.oneEachHint} />}
          </Panel>

          {shows("combine", combOn.length > 0) && (
            <Panel title={w.comb}>
              <p className="mb-2 rounded-xl bg-white px-3.5 py-3 text-[13.5px]">{combOn.length ? `${w.combWith}${combOn.map((k) => w.combNames[k]).join(lang === "ar" ? "، " : ", ")}.` : w.combNone}</p>
              {(["prod", "order", "ship"] as const).map((k) => (
                <Check key={k} on={d.comb[k]} onChange={(v) => set("comb", { ...d.comb, [k]: v })} label={w.combRows[k][0]} hint={w.combRows[k][1]} />
              ))}
            </Panel>
          )}

          {/* the dates use the shared easyui-style date picker (components/dash/DatePicker.tsx) */}
          <Panel title={w.schedule}>
            <div className="grid grid-cols-1 items-start gap-2.5 sm:grid-cols-2">
              <div>
                <L htmlFor="dz-start" top={false}>{w.start}</L>
                <DatePicker id="dz-start" min={d.base ? undefined : storeToday()} value={d.start} clearable={false} onChange={(v) => v && set("start", v)} className={field} />
              </div>
              <div>
                <L htmlFor="dz-startT" top={false}>{w.time}</L>
                <input id="dz-startT" type="time" dir="ltr" value={d.startT} onChange={(e) => set("startT", e.target.value)} className={field} />
              </div>
            </div>
            {d.endOn ? (
              <>
                <div className="mt-3 grid grid-cols-1 items-start gap-2.5 sm:grid-cols-2">
                  <div>
                    <L htmlFor="dz-end" top={false}>{w.end}</L>
                    <DatePicker id="dz-end" min={d.start} value={d.end} onChange={(v) => set("end", v)} {...inv("end")} className={field} />
                    <Err k="end" />
                  </div>
                  <div>
                    <L htmlFor="dz-endT" top={false}>{w.time}</L>
                    <input id="dz-endT" type="time" dir="ltr" value={d.endT} onChange={(e) => set("endT", e.target.value)} className={field} />
                  </div>
                </div>
                <button type="button" onClick={() => setD((x) => ({ ...x, endOn: false, end: "" }))} className="mt-3 text-[12.5px] font-semibold text-dk-brand-ink hover:underline">{w.noEnd}</button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setD((x) => ({ ...x, endOn: true }));
                  requestAnimationFrame(() => document.getElementById("dz-end")?.focus());
                }}
                className={`mt-3 rounded-full border ${tone.line} bg-white px-3.5 py-[7px] text-[12.5px] font-semibold text-dk-ink`}
              >
                + {w.setEnd}
              </button>
            )}
          </Panel>

          {d.base && (
            <div className="flex justify-start pb-2.5 pt-1">
              <button type="button" onClick={() => d.base && void drop(d.base)} className={btnBad}>{w.del}</button>
            </div>
          )}
        </form>

        {/* the summary: the name, the method, the kind and the details, with Save and Cancel (sticky beside the form) */}
        <aside className="min-[1101px]:sticky min-[1101px]:top-[70px]">
          <div className={`rounded-[28px] border ${tone.line} bg-white px-5 pb-[18px] pt-1.5 shadow-[0_1px_2px_rgb(var(--dark)/.06),0_12px_40px_-12px_rgb(var(--dark)/.18)]`}>
            <section className={`border-b ${tone.line} py-3.5`}>
              <b className="block break-all text-[15px] font-semibold">{d.method === "code" || d.next ? d.code ? <span dir="ltr">{d.code}</span> : defName() : d.title || w.noName}</b>
              <small className={`text-xs ${tone.muted}`}>{d.method === "code" || d.next ? w.methods.code : w.methods.auto}</small>
            </section>
            <section className={`border-b ${tone.line} py-3.5`}>
              <h4 className="mb-2 text-[13.5px] font-semibold">{w.type}</h4>
              <p className={`flex items-center gap-1.5 text-[13.5px] ${tone.muted}`}>
                <Icon name={d.type} size={20} />
                {d.next ? w.nextType.t : ty.t}
              </p>
            </section>
            <section className={`border-b ${tone.line} py-3.5`}>
              <h4 className="mb-2 text-[13.5px] font-semibold">{w.details}</h4>
              <ul className="grid list-disc gap-[5px] ps-[18px] text-[13px] marker:text-primary">
                {details(d, w, lang).map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </section>
            <div className="flex flex-col gap-2 pt-4">
              <StatefulButton type="button" onClick={() => void submit()} state={form.state} successText={w.saved} className={btnInk}>{w.save}</StatefulButton>
              {why && <p role="alert" className={`text-[12.5px] ${tone.bad}`}>{why}</p>}
              <button type="button" onClick={close} className={btnGhost}>{w.cancel}</button>
            </div>
          </div>
        </aside>
      </div>

      {browsing && (
        <ProductsWindow
          w={w}
          products={products}
          chosen={d[browsing]}
          onClose={() => setBrowsing(null)}
          onDone={(ids) => {
            set(browsing, ids);
            setBrowsing(null);
          }}
        />
      )}

      {/* the note in the shared toast stack (components/dash/Toast.tsx) */}
      {toast && <StackToast tone="bad" title={toast.title} sub={toast.sub} />}
    </FormCtx.Provider>
  );
}

/** A random code without look-alike characters (no 0/O, 1/I), 8 long as the mock-up's */
function randomCode(length = 8): string {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

/* OWNER DECIDES: the old Free delivery page's note on Bastah Ship's fee, word for word, until he answers */
const FD_NOTE: Record<Lang, { paid: (fee: string) => string; free: string }> = {
  en: {
    paid: (fee) => `If you deliver with Bastah Ship, the delivery fee (${fee}) of each free-delivery order is paid by you: it is deducted from the order amount that is paid out to you. The customer pays nothing for delivery.`,
    free: "Bastah Ship is free right now, so a free-delivery order costs you nothing for delivery either.",
  },
  ar: {
    paid: (fee) => `إذا كنت توصّل عبر شحن بسطة، فإن رسوم التوصيل (${fee}) لكل طلب مشمول بالتوصيل المجاني يتحمّلها المتجر: تُخصم من مبلغ الطلب المستحق لك، ولا يدفع العميل أي رسوم توصيل.`,
    free: "شحن بسطة مجاني حاليًا، لذلك لا يكلّفك الطلب المشمول بالتوصيل المجاني أي رسوم توصيل أيضًا.",
  },
};
