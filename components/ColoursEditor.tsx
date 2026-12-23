"use client";

/* A product's colours, all inside the one product (owner, 16 Dec 2026), in the product form (Products.tsx): each colour
   has its name (Arabic and English, one is enough), its swatch (a few usual colours or one of his own), optionally its own
   pictures, and its own stock: one quantity without sizes, or a quantity per size (a grid: a row per colour, a column per
   size, in the form's size order). The product's stock is all of them together (safeOrder.ts "colours"). Reorder with the
   arrows, remove with ×, at most 12.
   Less to fill (owner, 16 Dec 2026): a usual colour (quick add, or a usual swatch picked for a colour not named yet) has
   no name box, only its name as text in the dashboard's language; it still saves both its names. His own colour has a
   name box per language his store is in (owner, 18 Dec 2026: «لغة المتجر», storeEnglish.ts): ONE in a store in one
   language, in that language (an older colour named only in the other: that name; chosen once per colour, oneNameField),
   where the other language's name follows what he types unless that one already says something else (an older colour
   named in both); an Arabic and an English box in a store in both. */

import { useEffect, useRef, useState } from "react";
import type { Lang } from "./content";
import { typedCount } from "./records";
import { pictureLimitWords, type PictureLimit } from "./mediaRules";
import { COLOUR_MAX } from "./safeOrder";
import { XIcon } from "./productFields";
import { sizeMoves } from "./sizeMoves";
import { formLangs, oneNameField, STORE_LANGUAGE_WORDS, type StoreLanguage } from "./storeEnglish";

/** One colour as the form edits it. `cells`: a stock per size, in the same order as the form's sizes (Products.tsx moves
    them with the sizes); `qty`: its stock without sizes. Typed, so strings. */
export type ColourDraft = { id: string; ar: string; en: string; hex: string; qty: string; cells: string[]; images: string[] };

/** The usual colours: one press adds one with its name in both languages (his own: "+ Another colour" and the custom
    swatch). These are colours the merchant picks for his products, not Bastah's. */
export const COLOUR_PRESETS: { ar: string; en: string; hex: string }[] = [
  { ar: "أسود", en: "Black", hex: "#111111" },
  { ar: "أبيض", en: "White", hex: "#ffffff" },
  { ar: "رمادي", en: "Grey", hex: "#9ca3af" },
  { ar: "بيج", en: "Beige", hex: "#d8c3a5" },
  { ar: "بني", en: "Brown", hex: "#7b4a2d" },
  { ar: "أحمر", en: "Red", hex: "#d62828" },
  { ar: "وردي", en: "Pink", hex: "#f4a6c1" },
  { ar: "برتقالي", en: "Orange", hex: "#f08a24" },
  { ar: "أصفر", en: "Yellow", hex: "#f2c94c" },
  { ar: "أخضر", en: "Green", hex: "#2f9e44" },
  { ar: "أزرق", en: "Blue", hex: "#2f6fdb" },
  { ar: "كحلي", en: "Navy", hex: "#1d2b53" },
  { ar: "بنفسجي", en: "Purple", hex: "#7b3fbf" },
];

/** «إضافة سريعة»: only these six of them (owner, 16 Dec 2026); the swatch picker still offers them all */
const QUICK_HEX = ["#2f9e44", "#2f6fdb", "#d62828", "#111111", "#ffffff", "#7b3fbf"];
const QUICK_COLOURS = QUICK_HEX.map((h) => COLOUR_PRESETS.find((x) => x.hex === h)!);

/** A new colour's id: a few small letters and digits (safeOrder colourIdOf), never one the product already has */
export function newColourId(taken: { id: string }[]): string {
  for (;;) {
    const id = Math.random().toString(36).slice(2, 10).replace(/[^a-z0-9]/g, "");
    if (id && !taken.some((c) => c.id === id)) return id;
  }
}

export const colourWords: Record<Lang, {
  title: string; on: string; onHint: string; pics: string; picsHint: string; quick: string; add: string; name: string;
  swatch: string; custom: string; qty: string; up: string; down: string; remove: string; grid: string; gridHint: string; total: string;
  addPic: string; picsOf: (n: string) => string; errNone: string; errName: string; errBusy: string; stockNote: string; unlimitedNote: string; unlimitedOff: string; colour: string; off: string;
}> = {
  ar: {
    title: "ألوان المنتج",
    on: "ألوان المنتج",
    onHint: "ألوان داخل نفس المنتج، يختار العميل منها. لكل لون مخزونه.",
    pics: "صورة مختلفة لكل لون",
    picsHint: "عند اختيار اللون تظهر صوره. اللون بلا صورة يعرض صور المنتج.",
    quick: "إضافة سريعة:",
    add: "+ لون آخر",
    name: "اسم اللون",
    swatch: "اختر اللون",
    custom: "لون آخر",
    qty: "الكمية",
    up: "تحريك للأعلى",
    down: "تحريك للأسفل",
    remove: "حذف اللون",
    grid: "الكمية لكل لون ومقاس",
    gridHint: "اكتب كمية كل مقاس من كل لون. الخانة 0 تظهر للعميل «نفد».",
    total: "المجموع",
    addPic: "إضافة صورة",
    picsOf: (n) => `صور اللون ${n}`,
    errNone: "أضف لونًا واحدًا على الأقل، أو أوقف «ألوان المنتج».",
    errName: "اكتب اسمًا لكل لون.",
    errBusy: "انتظر حتى تكتمل صور الألوان.",
    stockNote: "تُحدَّد كمية كل لون في «ألوان المنتج».",
    unlimitedNote: "المخزون غير محدود، فلا كمية لكل لون.",
    unlimitedOff: "جعل المخزون غير محدود",
    colour: "اللون",
    off: "الألوان متوقفة حاليًا من إعدادات بسطة.",
  },
  en: {
    title: "Product colours",
    on: "Product colours",
    onHint: "Colours inside this one product for the customer to choose. Each colour has its own stock.",
    pics: "A different picture for each colour",
    picsHint: "Choosing a colour shows its pictures. A colour without a picture shows the product's.",
    quick: "Quick add:",
    add: "+ Another colour",
    name: "Colour name",
    swatch: "Choose the colour",
    custom: "Other colour",
    qty: "Quantity",
    up: "Move up",
    down: "Move down",
    remove: "Remove colour",
    grid: "Quantity per colour and size",
    gridHint: "Type how many of each size you have in each colour. A 0 shows to customers as sold out.",
    total: "Total",
    addPic: "Add picture",
    picsOf: (n) => `Pictures of ${n}`,
    errNone: "Add at least one colour, or turn off “Product colours”.",
    errName: "Give each colour a name.",
    errBusy: "Wait for the colour pictures to finish uploading.",
    stockNote: "Each colour's quantity is set in “Product colours”.",
    unlimitedNote: "Stock is unlimited, so colours have no quantity.",
    unlimitedOff: "Make the stock unlimited",
    colour: "Colour",
    off: "Colours are turned off in Bastah's settings for now.",
  },
};

/** The usual colour a colour is (its two names and its swatch exactly one of COLOUR_PRESETS'), or undefined: his own */
export const presetOf = (c: { ar: string; en: string; hex: string }) => COLOUR_PRESETS.find((x) => x.ar === c.ar.trim() && x.en === c.en.trim() && x.hex === c.hex.toLowerCase());

/** What typing `v` in a colour's name box for language `l` changes. In a store in both languages: that name only. In a
    store in one language (`oneLanguage`; the box's language chosen once, oneNameField): the other name follows what he
    types while it is empty or says the same, and is kept when it says something else (a usual colour whose swatch he
    changed, an older colour named in both), also while he empties the box to type a new name, so the name he types is
    never written over it (r4 PR #47: emptying «أزرق» and typing wrote "Blue…" over the English name). */
export function typedColourName(c: { ar: string; en: string }, v: string, l: Lang, oneLanguage: boolean): Partial<ColourDraft> {
  const mine = c[l];
  const twin = c[l === "ar" ? "en" : "ar"];
  return oneLanguage && (!twin.trim() || twin === mine) ? { ar: v, en: v } : { [l]: v };
}

const digits = (v: string) => typedCount(v).slice(0, 6);
const count = (v: string) => Math.max(0, Math.floor(Number(v) || 0));
/** A colour's stock as typed: its cells together (with sizes) or its quantity */
export const colourTotal = (c: ColourDraft, sized: boolean, sizeCount: number) => (sized ? c.cells.slice(0, sizeCount).reduce((n, v) => n + count(v), 0) : count(c.qty));

export function ColoursEditor({ lang, languages = "both", colours, onChange, sizes, sized, unlimited, pics, error, addPhoto, onBusy }: {
  lang: Lang;
  /* the languages his store is in (its «لغة المتجر» / "Store language": storeEnglish.ts): his own colour's name is asked
     in those (one box in a store in one language, an Arabic and an English box in a store in both) */
  languages?: StoreLanguage;
  colours: ColourDraft[];
  onChange: (next: ColourDraft[]) => void;
  /* the form's sizes, in its order (their names head the grid's columns) */
  sizes: { name: string }[];
  sized: boolean;
  unlimited: boolean;
  /* each colour has its own pictures */
  pics: boolean;
  error?: string;
  /* the product form's own picture upload (Products.tsx onePhoto: the server, or a small picture kept in this browser) */
  addPhoto: (f: File) => Promise<string | { limit: PictureLimit } | null>;
  /* how many colour pictures are still on their way: Save waits for them */
  onBusy: (n: number) => void;
}) {
  const w = colourWords[lang];
  const [picker, setPicker] = useState<string | null>(null);
  const [pending, setPending] = useState<Record<string, number>>({});
  const [picBad, setPicBad] = useState<string | null>(null);
  /* why, when the store has no room for pictures (or none today) */
  const [picLimit, setPicLimit] = useState<PictureLimit | null>(null);
  const files = useRef<Record<string, HTMLInputElement | null>>({});
  /* always the latest list, for pictures that finish after other changes */
  const latest = useRef(colours);
  latest.current = colours;
  /* the pictures on their way, counted here too, so Save's count is told outside React's state updates */
  const pendingNow = useRef<Record<string, number>>({});
  /* this editor is still on screen: a picture that finishes after it closed (colours off, the editor closed, the kind
     changed, another product opened: Products.tsx opens each product in a new one) is dropped, and Save stops waiting */
  const alive = useRef(true);
  const busyOut = useRef(onBusy);
  busyOut.current = onBusy;
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      pendingNow.current = {};
      busyOut.current(0);
    };
  }, []);
  const edit = (id: string, patch: Partial<ColourDraft>) => onChange(colours.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const named = (c: ColourDraft) => (lang === "ar" ? c.ar || c.en : c.en || c.ar) || w.colour;
  /* the name boxes of his own colour: one per language his store is in (the dashboard's first) */
  const nameLangs = formLangs(languages, lang);
  /* a store in one language: which name its one box edits on each colour, chosen once per colour (oneNameField, as the
     categories window does), and again only if the store's language changes while the form is open */
  const pins = useRef({ languages, map: new Map<string, "ar" | "en">() });
  if (pins.current.languages !== languages) pins.current = { languages, map: new Map() };
  /* the language each name box of a colour edits: its own in a store in both; the pinned one in a store in one */
  const boxLang = (c: ColourDraft, l: Lang): Lang => (nameLangs.length > 1 ? l : oneNameField(pins.current.map, nameLangs[0], c));
  const typeName = (c: ColourDraft, v: string, l: Lang) => edit(c.id, typedColourName(c, v, l, nameLangs.length === 1));
  const add = (preset?: { ar: string; en: string; hex: string }) => {
    if (colours.length >= COLOUR_MAX.count) return;
    const c: ColourDraft = { id: newColourId(colours), ar: preset?.ar ?? "", en: preset?.en ?? "", hex: preset?.hex ?? "#888888", qty: "", cells: sizes.map(() => ""), images: [] };
    onChange([...colours, c]);
    /* the new colour's first box gets the keyboard: its name, or (a usual colour, named already) its quantity */
    requestAnimationFrame(() => (document.querySelector<HTMLInputElement>(`[data-colour-row="${c.id}"] input[data-first]`) ?? document.querySelector<HTMLInputElement>(`[data-colour-row="${c.id}"] input`))?.focus({ preventScroll: true }));
  };
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= colours.length) return;
    const next = [...colours];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const has = (hex: string) => colours.some((c) => c.hex === hex);
  /* pictures of one colour: sent like the product's own, as many as still fit (6 a colour) */
  const pickPics = async (id: string, list: FileList | null) => {
    const c = colours.find((x) => x.id === id);
    if (!c || !list?.length) return;
    const room = Math.max(0, COLOUR_MAX.pictures - c.images.length - (pendingNow.current[id] ?? 0));
    const take = Array.from(list).slice(0, room);
    if (!take.length) return;
    setPicBad(null);
    const busy = (n: number) => {
      if (!alive.current) return;
      const next = { ...pendingNow.current, [id]: Math.max(0, (pendingNow.current[id] ?? 0) + n) };
      pendingNow.current = next;
      setPending(next);
      onBusy(Object.values(next).reduce((a, b) => a + b, 0));
    };
    busy(take.length);
    const made = await Promise.all(take.map((f) => addPhoto(f).catch(() => null))).finally(() => busy(-take.length));
    /* the editor closed while they uploaded: they belong to nothing on screen now */
    if (!alive.current) return;
    const ok = made.filter((u): u is string => typeof u === "string");
    setPicLimit(made.find((u): u is { limit: PictureLimit } => !!u && typeof u === "object")?.limit ?? null);
    if (ok.length < take.length || take.length < list.length) setPicBad(id);
    const now = latest.current;
    if (!now.some((x) => x.id === id)) return;
    const next = now.map((x) => (x.id === id ? { ...x, images: [...x.images, ...ok].slice(0, COLOUR_MAX.pictures) } : x));
    /* kept here at once: another colour's pictures may finish before the page draws these */
    latest.current = next;
    onChange(next);
  };
  const sizeCount = sizes.length;
  const named0 = sizes.map((z) => z.name.trim());

  return (
    <div id="p-colours" tabIndex={-1} className="outline-none">
      {/* the usual colours: one press adds one with its name (one already added is tinted and can't be pressed again) */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <span className="me-1 text-xs text-dk-muted">{w.quick}</span>
        {QUICK_COLOURS.map((x) => {
          const used = has(x.hex);
          const name = lang === "ar" ? x.ar : x.en;
          return (
            <button
              key={x.hex}
              type="button"
              disabled={used || colours.length >= COLOUR_MAX.count}
              aria-pressed={used}
              onClick={() => add(x)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors duration-200 ${used ? "cursor-default border-transparent bg-dk-tint text-dk-brand-ink" : "border-dk-line bg-white text-dk-ink-2 hover:border-dk-ink-2"}`}
            >
              <span aria-hidden className="h-3 w-3 rounded-full border border-control" style={{ background: x.hex }} />
              {name}
            </button>
          );
        })}
      </div>

      {colours.length > 0 && (
        <div className="mt-3.5 grid gap-3">
          {colours.map((c, i) => {
            const preset = presetOf(c);
            return (
            <div key={c.id} data-colour-row={c.id} className="animate-[ppin_.3s_cubic-bezier(.22,1,.36,1)] rounded-2xl border border-dk-line p-3">
              <div className="flex flex-wrap items-center gap-2">
                {/* the swatch: opens the usual colours and his own colour */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setPicker((v) => (v === c.id ? null : c.id))}
                    aria-expanded={picker === c.id}
                    aria-label={`${w.swatch}: ${named(c)}`}
                    title={w.swatch}
                    className="grid h-10 w-10 place-items-center rounded-full border border-control bg-white transition hover:border-dk-ink-2"
                  >
                    <span aria-hidden className="h-7 w-7 rounded-full border border-control" style={{ background: c.hex }} />
                  </button>
                  {picker === c.id && (
                    <div role="dialog" aria-label={w.swatch} onKeyDown={(e) => e.key === "Escape" && (e.preventDefault(), e.stopPropagation(), setPicker(null))} className="absolute start-0 top-12 z-20 w-[244px] rounded-2xl border border-dk-line bg-white p-3 shadow-xl">
                      <div className="grid grid-cols-7 gap-1.5">
                        {COLOUR_PRESETS.map((x) => (
                          <button
                            key={x.hex}
                            type="button"
                            aria-label={lang === "ar" ? x.ar : x.en}
                            aria-pressed={c.hex === x.hex}
                            title={lang === "ar" ? x.ar : x.en}
                            onClick={() => {
                              /* a usual colour, or his own with no name yet, becomes this usual colour (both its names);
                                 his own named colour only takes the swatch */
                              edit(c.id, { hex: x.hex, ...(presetOf(c) || !(c.ar.trim() || c.en.trim()) ? { ar: x.ar, en: x.en } : {}) });
                              setPicker(null);
                            }}
                            className={`h-7 w-7 rounded-full border ${c.hex === x.hex ? "border-2 border-fg" : "border-control"}`}
                            style={{ background: x.hex }}
                          />
                        ))}
                      </div>
                      <label className="mt-3 flex items-center justify-between gap-2 text-xs font-semibold text-dk-ink-2">
                        {w.custom}
                        <input type="color" value={c.hex} onChange={(e) => edit(c.id, { hex: e.target.value.toLowerCase() })} className="h-8 w-14 cursor-pointer rounded-lg border border-control bg-white p-0.5" />
                      </label>
                    </div>
                  )}
                </div>
                {/* a usual colour: its name as text; his own: a name box in each of his store's languages */}
                {preset ? (
                  <span className="block h-10 min-w-[110px] flex-1 truncate px-3 text-sm font-semibold leading-10 text-dk-ink">{lang === "ar" ? preset.ar : preset.en}</span>
                ) : (
                  nameLangs.map((box, n) => {
                    const l = boxLang(c, box);
                    return (
                    <input
                      key={box}
                      data-first={n === 0 ? "" : undefined}
                      value={c[l]}
                      onChange={(e) => typeName(c, e.target.value, l)}
                      maxLength={COLOUR_MAX.name}
                      placeholder={nameLangs.length > 1 ? `${w.name} (${STORE_LANGUAGE_WORDS[lang].options[l]})` : w.name}
                      aria-label={`${w.name}${nameLangs.length > 1 ? ` (${STORE_LANGUAGE_WORDS[lang].options[l]})` : ""} (${i + 1})`}
                      dir={l === "ar" ? "rtl" : "ltr"}
                      lang={l}
                      className="pp-field h-10 min-w-[110px] flex-1"
                    />
                    );
                  })
                )}
                {/* without sizes: its own quantity (none while the stock is unlimited) */}
                {!sized && !unlimited && (
                  <span className="relative block w-[150px]">
                    <input data-first={preset ? "" : undefined} value={c.qty} onChange={(e) => edit(c.id, { qty: digits(e.target.value) })} inputMode="numeric" dir="ltr" placeholder={w.qty} aria-label={`${w.qty}: ${named(c)}`} className="pp-field h-10 pe-16 text-start" />
                    {(c.ar.trim() || c.en.trim()) && c.qty.trim() !== "" && !(Number(c.qty) > 0) && <em className="absolute end-2 top-1/2 -translate-y-1/2 rounded-full bg-[#fbe6e4] px-[7px] py-1 text-[10.5px] font-semibold not-italic leading-none text-[#c0362c]">{lang === "ar" ? "نفد" : "Sold out"}</em>}
                  </span>
                )}
                <div className="ms-auto flex items-center gap-1">
                  <button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`${w.up}: ${named(c)}`} title={w.up} className="grid h-8 w-8 place-items-center rounded-full border border-dk-line bg-white text-dk-muted transition hover:border-dk-ink-2 hover:text-dk-ink disabled:opacity-35">
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 15l6-6 6 6" /></svg>
                  </button>
                  <button type="button" disabled={i === colours.length - 1} onClick={() => move(i, 1)} aria-label={`${w.down}: ${named(c)}`} title={w.down} className="grid h-8 w-8 place-items-center rounded-full border border-dk-line bg-white text-dk-muted transition hover:border-dk-ink-2 hover:text-dk-ink disabled:opacity-35">
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9l6 6 6-6" /></svg>
                  </button>
                  <button type="button" onClick={() => onChange(colours.filter((x) => x.id !== c.id))} aria-label={`${w.remove}: ${named(c)}`} title={w.remove} className="grid h-8 w-8 place-items-center rounded-full border border-dk-line bg-white text-dk-muted transition hover:border-dk-ink-2 hover:text-dk-ink">
                    <XIcon />
                  </button>
                </div>
              </div>
              {/* its own pictures: the product form's upload, 6 at most; none: the product's pictures show */}
              {pics && (
                <div className="mt-2.5">
                  <div role="group" aria-label={w.picsOf(named(c))} className="flex flex-wrap gap-2">
                    {c.images.map((u) => (
                      <div key={u} className="pp-img h-16 w-16 shrink-0">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={u} alt="" />
                        <button type="button" className="pp-imx !opacity-100" onClick={() => edit(c.id, { images: c.images.filter((x) => x !== u) })} aria-label={`${w.remove}: ${w.picsOf(named(c))}`} title={w.remove}><XIcon /></button>
                      </div>
                    ))}
                    {Array.from({ length: pending[c.id] ?? 0 }, (_, k) => (
                      <div key={`up${k}`} className="pp-img up h-16 w-16 shrink-0"><span className="pp-scan" aria-hidden /></div>
                    ))}
                    {c.images.length + (pending[c.id] ?? 0) < COLOUR_MAX.pictures && (
                      <button type="button" onClick={() => files.current[c.id]?.click()} className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl border border-dashed border-control bg-white text-center text-[10.5px] font-semibold leading-tight text-dk-ink-2 transition hover:border-dk-ink-2">
                        <span>
                          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="mx-auto" style={{ stroke: "var(--icon-line)" }}><path d="M4 18H20V19C20 20.1046 19.1046 21 18 21H6C4.89543 21 4 20.1046 4 19Z" style={{ fill: "var(--icon-tint)", stroke: "none" }} /><path d="M12 14V3M8 7L12 3L16 7M4 18V19C4 20.1046 4.89543 21 6 21H18C19.1046 21 20 20.1046 20 19V18" /></svg>
                          {w.addPic}
                        </span>
                      </button>
                    )}
                  </div>
                  <input ref={(el) => { files.current[c.id] = el; }} type="file" multiple accept="image/png,image/jpeg,image/webp" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { void pickPics(c.id, e.target.files); e.target.value = ""; }} />
                  {picBad === c.id && <p role="alert" className="pp-err">{picLimit ? pictureLimitWords[lang][picLimit] : lang === "ar" ? "تعذّر رفع بعض الصور. استخدم صور PNG أو JPG أو WebP بحجم أصغر." : "Some pictures couldn't be added. Use PNG, JPG or WebP pictures of a smaller size."}</p>}
                </div>
              )}
            </div>
            );
          })}
        </div>
      )}

      {colours.length < COLOUR_MAX.count && (
        <button type="button" onClick={() => add()} className="mt-3 text-[12.5px] font-semibold text-primary hover:underline">{w.add}</button>
      )}

      {/* clothing and shoes: a quantity for each size of each colour (rows: colours; columns: the sizes, in the form's order) */}
      {sized && colours.length > 0 && sizeCount > 0 && (
        <div className="mt-4 border-t border-dk-line pt-4">
          <b className="text-[13.5px] font-semibold">{w.grid}</b>
          <p className="mt-1 text-[12.5px] leading-relaxed text-dk-muted">{w.gridHint}</p>
          <div className="mt-3 overflow-x-auto pb-1">
            <table className="border-separate border-spacing-1.5 text-[12.5px]">
              <thead>
                <tr>
                  <th scope="col" className="sr-only">{w.colour}</th>
                  {named0.map((n, k) => (
                    <th key={k} scope="col" className="min-w-[64px] px-1 text-center font-semibold text-dk-muted" dir="auto">{n || "-"}</th>
                  ))}
                  <th scope="col" className="px-1 text-center font-semibold text-dk-muted">{w.total}</th>
                </tr>
              </thead>
              <tbody>
                {colours.map((c) => (
                  <tr key={c.id}>
                    <th scope="row" className="whitespace-nowrap pe-2 text-start font-semibold">
                      <span className="inline-flex items-center gap-1.5">
                        <span aria-hidden className="h-3.5 w-3.5 rounded-full border border-control" style={{ background: c.hex }} />
                        <bdi>{named(c)}</bdi>
                      </span>
                    </th>
                    {named0.map((n, k) => {
                      const v = c.cells[k] ?? "";
                      const none = !(Number(v) > 0);
                      return (
                        <td key={k}>
                          <input
                            value={v}
                            onChange={(e) => {
                              const cells = sizes.map((_, j) => c.cells[j] ?? "");
                              cells[k] = digits(e.target.value);
                              edit(c.id, { cells });
                            }}
                            inputMode="numeric"
                            dir="ltr"
                            placeholder="0"
                            aria-label={`${w.qty}: ${named(c)}, ${n}`}
                            className={`pp-field h-9 w-16 px-2 text-center ${none ? "!border-[#e8b4af] !bg-[#fdf3f2]" : ""}`}
                          />
                        </td>
                      );
                    })}
                    <td className="px-1 text-center font-semibold" dir="ltr">{colourTotal(c, true, sizeCount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {error && <p role="alert" className="pp-err">{error}</p>}
    </div>
  );
}

/** The form's colour stock cells moved with its sizes: `prev` the sizes before a change, `next` after (SizesEditor keeps
    each untouched size the same object, changes one in place, adds at the end of its list and sorts by moving them), so
    each next size takes the cells of the size it was. A new size starts empty. */
export function moveCells(colours: ColourDraft[], prev: object[], next: object[]): ColourDraft[] {
  const at = sizeMoves(prev, next);
  if (at.every((v, j) => v === j) && prev.length === next.length) return colours;
  return colours.map((c) => ({ ...c, cells: at.map((i) => (i >= 0 ? c.cells[i] ?? "" : "")) }));
}
