"use client";

/* A product's own page: its pictures, its words, its choices and "remind me when it's back". */

import { colourName, sizeOf, UNLIMITED_STOCK, visitorEmail } from "../safeOrder";
import { sendChange } from "../sendChange";
import { useSending } from "../useSending";
import { returnsTitle } from "../returnsPromise";
import type { FreeDelivery } from "../freeDeliveryStore";
import { useEffect, useRef, useState } from "react";
import { freeAsSaved, freeMissText, suggestFor } from "./Cart";
import { basketKey, basketParts, lineStock } from "./basketKeys";
import type { StoreColour } from "./useStoreData";
import type { Bi, ProductPagePart, ProductPageStyle, SectionConfig } from "./config";
import { basketMost, copy, freeWord, icons, mostWords, priceLang, priceOf, ProductImage } from "./parts";
import { categoriesOf, type StoreProduct } from "./useStoreData";
import { sizeOrder } from "../sizeOrder";
import { useWindowFocus } from "./useWindowFocus";
import { hex, mix } from "./footerColors";
import { PhotoViewer, viewerWords, zoomMark } from "./PhotoViewer";
import { isBlank } from "../safe";
import { salePercent } from "../storeNumbers";
import { PIC_SIZES } from "../picture";
import { roundFils } from "../moneyText";
import { Jod } from "../Jod";
import { CONTACT_LIMITS } from "../limits";
import { type Ctx, EVEN_COLUMNS, latinItalic, inPlace, Say, inLang, Heading, priceInk, ownWords, SIGNUP_TIMEOUT } from "./sectionBase";
import { saleTint, OldPrice, backWords, Grid } from "./ProductCard";
import { promisesReturns, perkLineWith } from "./promises";

/* ---------------- Product page ---------------- */

/* The words of the product page */
const pageWords = {
  en: {
    home: "Store", crumbs: "You are here", save: "You save", left: (n: number) => `Only ${n} left`, inStock: "In stock", always: "Always available", noPrice: "Price on request",
    qty: "Quantity", size: "Size", sizeChart: "Size chart", pickSize: "Choose a size first", colour: "Colour", pickColour: "Choose a colour first", buyNow: "Buy it now", less: "Remove one", more: "Add one more", inCart: (n: number) => `In your cart: ${n}`, total: "Total", about: "About this product", details: "Details",
    category: "Category", brand: "Brand", availability: "Availability", notes: "Description",
    freeFrom: "Free delivery on orders above", freeLeft: "Add", freeLeftEnd: "more for free delivery", freeHere: "Your order gets free delivery", ask: "Ask about this product", askText: (n: string) => `Hello, I have a question about: ${n}`, more2: "Read more", less2: "Show less",
    pickup: "Pick it up yourself", pickupD: "Collect your order from the store", picture: (i: number, n: number) => `Picture ${i} of ${n}`, prev: "Previous picture", next: "Next picture", also: "You may also like",
  },
  ar: {
    home: "المتجر", crumbs: "أنت هنا", save: "توفّر", left: (n: number) => `بقي ${n} فقط`, inStock: "متوفر", always: "متوفر دائمًا", noPrice: "السعر عند الطلب",
    qty: "الكمية", size: "المقاس", sizeChart: "جدول المقاسات", pickSize: "اختر المقاس أولًا", colour: "اللون", pickColour: "اختر اللون أولًا", buyNow: "اشترِ الآن", less: "إنقاص", more: "زيادة", inCart: (n: number) => `في سلتك: ${n}`, total: "المجموع", about: "عن المنتج", details: "التفاصيل",
    category: "التصنيف", brand: "العلامة", availability: "التوفر", notes: "الوصف",
    freeFrom: "توصيل مجاني للطلبات فوق", freeLeft: "أضف", freeLeftEnd: "بعد للحصول على توصيل مجاني", freeHere: "طلبك يحصل على توصيل مجاني", ask: "اسأل عن هذا المنتج", askText: (n: string) => `مرحبًا، عندي سؤال عن: ${n}`, more2: "اقرأ المزيد", less2: "عرض أقل",
    pickup: "استلمه بنفسك", pickupD: "استلم طلبك من المتجر", picture: (i: number, n: number) => `الصورة ${i} من ${n}`, prev: "الصورة السابقة", next: "الصورة التالية", also: "قد يعجبك أيضًا",
  },
};

/* The class names of each look of the product page (see ProductPageStyle in config.ts). Every look uses the store's own colors,
   fonts and corners through its variables, so it works with any colors the merchant picks. */
type PageSkin = {
  grid: string;
  /* around the main picture, and its shape */
  frame: string;
  ratio: string;
  thumb: string;
  thumbOn: string;
  /* the info column, the category line and the name */
  info: string;
  eyebrow: string;
  title: string;
  /* the price line, the size of the old price beside it (px), the sale label, the "you save" line */
  price: string;
  old: number;
  off: string;
  save: string;
  /* the quantity stepper and the add button */
  stepper: string;
  step: string;
  buy: string;
  added: string;
  /* «اشترِ الآن» / "Buy it now": an outlined button under the add button */
  now: string;
  /* the perks and details */
  panel: string;
  chip: string;
};
const tint = (v: string, pct: number) => `color-mix(in srgb, var(${v}) ${pct}%, transparent)`;
const pageSkins: Record<ProductPageStyle, PageSkin> = {
  classic: {
    grid: "md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] gap-10 lg:gap-14",
    frame: "overflow-hidden rounded-[var(--sf-r2)] ring-1 ring-sf-text/10",
    ratio: "aspect-[4/5]",
    thumb: "overflow-hidden rounded-[var(--sf-ri)] ring-1 ring-sf-text/10 opacity-70 hover:opacity-100",
    thumbOn: "!opacity-100 ring-2 !ring-[var(--sf-primary)]",
    info: "",
    eyebrow: "inline-flex items-center rounded-[var(--sf-pill)] bg-sf-primary/10 px-3 py-1 text-xs font-bold",
    title: "mt-3 font-extrabold leading-tight tracking-tight",
    price: "text-[34px] font-extrabold leading-none",
    old: 22,
    off: "rounded-[var(--sf-pill)] bg-[var(--sf-sale)] px-2.5 py-1 text-xs font-extrabold text-[var(--sf-onsale)]",
    save: "text-sm font-semibold",
    stepper: "h-12 rounded-[var(--sf-pill)] ring-1 ring-sf-text/20",
    step: "w-11 rounded-[var(--sf-pill)] text-xl hover:bg-sf-text/[0.07]",
    buy: "h-12 rounded-[var(--sf-pill)] bg-[var(--sf-primary)] px-6 text-[15px] font-bold text-[var(--sf-on)] shadow-[0_12px_28px_-14px_var(--sf-primary)] hover:-translate-y-0.5 hover:shadow-[0_18px_34px_-14px_var(--sf-primary)]",
    added: "h-12 rounded-[var(--sf-pill)] bg-sf-primary/10 px-5 text-sm font-bold",
    now: "h-12 rounded-[var(--sf-pill)] border-2 border-[var(--sf-text)] px-6 text-[15px] font-bold hover:bg-sf-text/[0.06]",
    panel: "rounded-[var(--sf-r2)] bg-sf-text/[0.035] p-5 ring-1 ring-sf-text/[0.07]",
    chip: "rounded-[var(--sf-pill)] bg-sf-text/[0.06] px-3 py-1 text-sm font-semibold",
  },
  editorial: {
    grid: "md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-10 lg:gap-16",
    frame: "overflow-hidden rounded-[var(--sf-ri)]",
    ratio: "aspect-[4/5]",
    thumb: "overflow-hidden rounded-[var(--sf-ri)] opacity-55 hover:opacity-100",
    thumbOn: "!opacity-100 outline outline-1 outline-offset-2 outline-[var(--sf-text)]",
    info: "",
    eyebrow: "text-[11px] font-semibold uppercase tracking-[0.28em] text-sf-text/70 rtl:tracking-normal rtl:text-xs",
    title: "mt-3 font-semibold leading-snug ltr:uppercase ltr:tracking-[0.06em] rtl:tracking-normal",
    price: "text-xl font-semibold",
    old: 16,
    off: "text-sm font-bold text-[var(--sf-saletext,var(--sf-sale))]",
    save: "text-xs font-semibold uppercase tracking-[0.18em] text-sf-text/70 rtl:tracking-normal",
    stepper: "h-14 rounded-[var(--sf-ri)] border border-[var(--sf-text)]",
    step: "w-12 text-lg hover:bg-sf-text/[0.06]",
    buy: "h-14 rounded-[var(--sf-ri)] bg-[var(--sf-primary)] px-6 text-xs font-bold uppercase tracking-[0.24em] text-[var(--sf-on)] hover:opacity-85 rtl:tracking-normal",
    added: "h-14 rounded-[var(--sf-ri)] border border-sf-text/25 px-5 text-xs font-bold uppercase tracking-[0.18em] rtl:tracking-normal",
    now: "h-14 rounded-[var(--sf-ri)] border border-[var(--sf-text)] px-6 text-xs font-bold uppercase tracking-[0.24em] hover:bg-sf-text/[0.06] rtl:tracking-normal",
    panel: "border-t border-sf-text/15",
    chip: "border border-sf-text/25 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] rounded-[var(--sf-ri)] rtl:tracking-normal rtl:text-xs",
  },
  luxe: {
    grid: "md:grid-cols-2 gap-12 lg:gap-20",
    frame: "overflow-hidden rounded-[var(--sf-ri)]",
    ratio: "aspect-[4/5]",
    thumb: "overflow-hidden rounded-[var(--sf-ri)] opacity-60 hover:opacity-100",
    thumbOn: "!opacity-100 ring-1 ring-[var(--sf-accent)] ring-offset-2 ring-offset-[var(--sf-bg)]",
    info: "text-center",
    eyebrow: "text-[17px] text-[var(--sf-accenttext,var(--sf-accent))]",
    title: "mt-2 font-light leading-[1.15]",
    price: "text-[28px] font-light",
    old: 19,
    off: "rounded-[var(--sf-pill)] border border-[var(--sf-sale)] px-2.5 py-0.5 text-[11px] font-semibold tracking-[0.12em] text-[var(--sf-saletext,var(--sf-sale))] rtl:tracking-normal rtl:text-xs",
    save: "text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--sf-accenttext,var(--sf-accent))] rtl:tracking-normal rtl:text-xs",
    stepper: "h-[52px] rounded-[var(--sf-pill)] border border-sf-text/25",
    step: "w-11 rounded-[var(--sf-pill)] text-lg font-light hover:bg-sf-text/[0.05]",
    buy: "h-[52px] rounded-[var(--sf-pill)] bg-[var(--sf-primary)] px-8 text-[13px] font-semibold uppercase tracking-[0.22em] text-[var(--sf-on)] hover:opacity-90 rtl:tracking-normal",
    added: "h-[52px] rounded-[var(--sf-pill)] border border-[var(--sf-accent)] px-6 text-[13px] font-semibold tracking-[0.08em] rtl:tracking-normal",
    now: "h-[52px] rounded-[var(--sf-pill)] border border-[var(--sf-text)] px-8 text-[13px] font-semibold uppercase tracking-[0.22em] hover:bg-sf-text/[0.06] rtl:tracking-normal",
    panel: "rounded-[var(--sf-ri)] border p-1.5",
    chip: "rounded-[var(--sf-pill)] border px-4 py-1.5 text-sm",
  },
  pop: {
    grid: "md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-10 lg:gap-14",
    frame: "overflow-hidden rounded-[var(--sf-r2)] border-2 border-[var(--sf-text)] shadow-[6px_6px_0_var(--sf-text)]",
    ratio: "aspect-square",
    thumb: "overflow-hidden rounded-[var(--sf-ri)] border-2 border-[var(--sf-text)] hover:-translate-y-0.5",
    thumbOn: "shadow-[3px_3px_0_var(--sf-text)] -translate-y-0.5",
    info: "",
    eyebrow: "inline-flex items-center rounded-[var(--sf-pill)] border-2 border-[var(--sf-text)] px-3 py-0.5 text-xs font-extrabold",
    title: "mt-3 font-extrabold leading-[1.05]",
    price: "text-[30px] font-extrabold leading-none",
    old: 20,
    off: "rounded-[var(--sf-pill)] border-2 border-[var(--sf-text)] bg-[var(--sf-sale)] px-2.5 py-0.5 text-xs font-extrabold text-[var(--sf-onsale)] -rotate-3",
    save: "text-sm font-bold",
    stepper: "h-14 rounded-[var(--sf-pill)] border-2 border-[var(--sf-text)] bg-[var(--sf-bg)] shadow-[3px_3px_0_var(--sf-text)]",
    step: "w-12 rounded-[var(--sf-pill)] text-2xl font-extrabold hover:bg-sf-text/10",
    buy: "h-14 rounded-[var(--sf-pill)] border-2 border-[var(--sf-text)] bg-[var(--sf-primary)] px-6 text-base font-extrabold text-[var(--sf-on)] shadow-[4px_4px_0_var(--sf-text)] hover:-translate-y-0.5 hover:shadow-[6px_6px_0_var(--sf-text)] active:translate-y-0.5 active:shadow-[1px_1px_0_var(--sf-text)]",
    added: "h-14 rounded-[var(--sf-pill)] border-2 border-dashed border-[var(--sf-text)] px-5 text-sm font-extrabold",
    now: "h-14 rounded-[var(--sf-pill)] border-2 border-[var(--sf-text)] bg-[var(--sf-bg)] px-6 text-base font-extrabold shadow-[4px_4px_0_var(--sf-text)] hover:-translate-y-0.5 hover:shadow-[6px_6px_0_var(--sf-text)]",
    panel: "rounded-[var(--sf-r2)] border-2 border-[var(--sf-text)] p-4",
    chip: "rounded-[var(--sf-pill)] border-2 border-[var(--sf-text)] px-3 py-1 text-sm font-bold",
  },
};

/* The notes line ("rose · musk · incense", or one note on each line) as separate notes; null when it is a sentence */
function notesList(notes?: string): string[] | null {
  const parts = (notes ?? "").split(/\s*[·•|]\s*|\n+/).map((s) => s.trim()).filter(Boolean);
  return parts.length >= 2 && parts.length <= 8 && parts.every((s) => s.length <= 28) ? parts : null;
}

/* An arrow that points the same way in both languages (the gallery's arrows sit at the left and the right whatever the language) */
const chevron = (d: string) => <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;

/* The pictures of a product: the big one, arrows and small pictures to switch when there are several. The picture stays
   still under the mouse (owner, 15 Dec); a click on it opens the pictures full screen to look closer (PhotoViewer). */
function Gallery({ p, ctx, look }: { p: StoreProduct; ctx: Ctx; look: ProductPageStyle }) {
  const s = pageSkins[look];
  const w = pageWords[ctx.lang];
  const pics = p.images ?? (p.image ? [p.image] : []);
  const [at, setAt] = useState(0);
  /* the full-screen pictures, open on this picture (not in the designer, where a click picks what to edit) */
  const [viewer, setViewer] = useState<number | null>(null);
  useEffect(() => {
    setAt(0);
    setViewer(null);
  }, [p.id]);
  const i = Math.min(at, Math.max(0, pics.length - 1));
  /* the point the merchant chose to keep visible belongs to the main picture only */
  const pic = (n: number): StoreProduct => (pics.length ? { ...p, image: pics[n], focus: pics[n] === p.image ? p.focus : undefined } : p);
  const many = pics.length > 1;
  const go = (d: number) => setAt((i + d + pics.length) % pics.length);
  const arrow = `absolute top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center bg-[var(--sf-bg)] text-[var(--sf-text)] shadow-md transition hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--sf-text)] ${look === "pop" ? "rounded-full border-2 border-[var(--sf-text)] shadow-[2px_2px_0_var(--sf-text)]" : look === "editorial" ? "rounded-[var(--sf-ri)]" : "rounded-full"}`;
  /* the editorial look puts the small pictures in a column beside the big one on a wide screen */
  const side = look === "editorial" && !ctx.compact && many;
  const thumbs = many && (
    <div role="group" aria-label={w.picture(i + 1, pics.length)} className={side ? "flex w-16 shrink-0 flex-col gap-2.5" : `mt-3 flex gap-2.5 overflow-x-auto pb-1 ${/* in the middle while they fit; more of them slide from the first one */ look === "luxe" ? "[&>:first-child]:ms-auto [&>:last-child]:me-auto" : ""}`}>
      {pics.map((src, n) => (
        <button key={src + n} type="button" onClick={() => setAt(n)} aria-label={w.picture(n + 1, pics.length)} aria-pressed={n === i} className={`shrink-0 transition ${side ? "w-16" : "w-16 sm:w-[72px]"} ${s.thumb} ${n === i ? s.thumbOn : ""}`}>
          <ProductImage p={{ ...pic(n), name: "" }} flat={look === "pop"} className={s.ratio} sizes={PIC_SIZES.small} />
        </button>
      ))}
    </div>
  );
  const main = (
    <div className={`relative ${s.frame}`}>
      {/* the picture the page is about: fetched at once, ahead of the small ones (ProductPhoto priority); its box keeps
          the look's aspect ratio, so nothing moves when it arrives. With a real photo it is a button that opens it full screen. */}
      {pics.length && !ctx.design ? (
        <button type="button" onClick={() => setViewer(i)} aria-label={`${viewerWords[ctx.lang].open}: ${w.picture(i + 1, pics.length)}`} aria-haspopup="dialog" className="group/open relative block w-full cursor-zoom-in overflow-hidden focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[var(--sf-text)]">
          <ProductImage p={pic(i)} flat={look === "pop"} className={`${s.ratio} w-full`} priority sizes={PIC_SIZES.zoom} />
          <span aria-hidden className="absolute end-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-[var(--sf-bg)] text-[var(--sf-text)] opacity-90 shadow-md transition-opacity group-hover/open:opacity-100">{zoomMark}</span>
        </button>
      ) : (
        <ProductImage p={pic(i)} flat={look === "pop"} className={`${s.ratio} w-full`} priority sizes={PIC_SIZES.zoom} />
      )}
      {many && (
        <>
          <button type="button" onClick={() => go(ctx.lang === "ar" ? 1 : -1)} aria-label={ctx.lang === "ar" ? w.next : w.prev} className={`${arrow} left-3`}>{chevron("M15 6l-6 6 6 6")}</button>
          <button type="button" onClick={() => go(ctx.lang === "ar" ? -1 : 1)} aria-label={ctx.lang === "ar" ? w.prev : w.next} className={`${arrow} right-3`}>{chevron("M9 6l6 6-6 6")}</button>
          <span dir="ltr" className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/55 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-white">{i + 1} / {pics.length}</span>
        </>
      )}
    </div>
  );
  /* closed, the page shows the picture he was looking at last */
  const full = viewer !== null && <PhotoViewer pics={pics} start={viewer} name={p.name} lang={ctx.lang} onClose={(n) => { setAt(n); setViewer(null); }} />;
  /* min-w-0: many small pictures slide in their row, they never make the page wider than a phone */
  return side ? <div className="flex min-w-0 items-start gap-3">{thumbs}<div className="min-w-0 flex-1">{main}</div>{full}</div> : <div className="min-w-0">{main}{thumbs}{full}</div>;
}

/* ---------------- "Remind me when it's back": a sold-out product, or a sold-out size of it ----------------
   On the public store the email goes to Bastah's server for the merchant (POST /api/public/store/<link>/back-in-stock,
   server/storeSignups.ts), counted for the merchant in Marketing > Customer notifications (he never sees the address). Once it is
   back he presses "Tell them it's back" there and Bastah emails the visitor once. Nothing is
   kept in his browser. In the merchant's preview, the designer and the tour it answers as on the store and keeps
   nothing. */

function BackInStock({ p, size, colour = null, ctx, buttonClass }: { p: StoreProduct; size: string | null; /* a colour's id (a product in colours) */ colour?: string | null; ctx: Ctx; buttonClass: string }) {
  const w = backWords[ctx.lang];
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [bad, setBad] = useState(false);
  /* (the email box is held while it goes: the answer is about what is in it) */
  const form = useSending();
  const [done, setDone] = useState(false);
  const [note, setNote] = useState<"" | "error" | "slow" | "closed" | "back" | "gone" | "preview">("");
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) field.current?.focus();
  }, [open]);
  if (done)
    return (
      <div role="status" className="w-full text-sm font-semibold">
        <p className="inline-flex items-center gap-2">{icons.check}{w.thanks}</p>
        {note === "preview" && <p className="mt-1 text-xs font-normal opacity-70">{w.preview}</p>}
      </div>
    );
  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex min-w-[12rem] flex-1 items-center justify-center gap-2 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-text)] ${buttonClass}`}
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
        {w.button}
      </button>
    );
  const id = `back-${p.id}`;
  return (
    <form
      ref={form.hold}
      noValidate
      className="w-full"
      onSubmit={async (e) => {
        e.preventDefault();
        if (form.busy) return;
        const clean = visitorEmail(email);
        setBad(!clean);
        setNote("");
        if (!clean) return;
        const to = ctx.signupTo;
        /* the merchant's preview, the designer or the tour: answered as on the store, nothing kept anywhere */
        if (!to) {
          setNote("preview");
          setDone(true);
          return;
        }
        const r = await form.send(() => sendChange(`/api/public/store/${encodeURIComponent(to.slug)}/back-in-stock`, "POST", { email: clean, lang: ctx.lang, product: p.id, ...(size ? { size } : {}), ...(colour ? { colour } : {}) }, { wait: SIGNUP_TIMEOUT }));
        if (!r) return;
        const j = r.data as { result?: string } | null;
        if (r.ok && j?.result === "ok") return setDone(true);
        if (r.status === 400 && j?.result === "invalid") return setBad(true);
        setNote(r.status === 429 ? "slow" : j?.result === "in-stock" ? "back" : j?.result === "gone" ? "gone" : r.status === 409 || r.status === 404 ? "closed" : "error");
      }}
    >
      <label htmlFor={id} className="mb-2 block text-sm font-bold">{w.label}</label>
      <div className="flex flex-wrap gap-2">
        <input
          ref={field}
          id={id}
          type="email"
          dir="ltr"
          autoComplete="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setBad(false);
            setNote("");
          }}
          maxLength={CONTACT_LIMITS.email}
          aria-invalid={bad}
          placeholder="name@example.com"
          className="h-12 min-w-[12rem] flex-1 border-2 border-black/15 bg-white px-4 text-sm text-[#1c1a17] outline-none transition placeholder:text-[#1c1a17]/45 focus:border-[var(--sf-text)]"
          style={{ borderRadius: "min(var(--sf-r), 12px)" }}
        />
        <button type="submit" disabled={form.busy} aria-busy={form.busy} data-save-state="" className={`inline-flex shrink-0 items-center justify-center gap-2 transition disabled:cursor-wait disabled:opacity-70 ${buttonClass}`}>
          {form.busy ? w.sending : w.send}
        </button>
      </div>
      {bad && <p role="alert" className="mt-2 text-xs font-semibold text-rose-600">{w.bad}</p>}
      {note && <p role="alert" className="mt-2 text-xs font-semibold">{w[note]}</p>}
    </form>
  );
}

/** The page of one product: its pictures, name, price, stock and the way to buy it, then what the merchant wrote about it and other products.
    It has four looks (classic, editorial, luxe, pop); a theme picks one and the merchant can switch it in the designer. */
/* «مشاركة» / "Share" (product page; the merchant can switch it off in the designer): the phone's own share sheet where
   there is one, otherwise the page's address is copied and it says so for a moment. Not in the designer (nothing to share). */
function ShareButton({ name, ctx, className = "" }: { name: string; ctx: Ctx; className?: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);
  const ar = ctx.lang === "ar";
  const share = async () => {
    if (ctx.design || !ctx.interactive) return;
    const url = window.location.href;
    if (typeof navigator.share === "function") {
      try { await navigator.share({ title: name, url }); } catch { /* he closed the sheet */ }
      return;
    }
    try { await navigator.clipboard.writeText(url); setCopied(true); } catch { /* no clipboard: nothing to say */ }
  };
  return (
    <button type="button" onClick={share} className={`inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold underline-offset-4 transition hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--sf-text)] ${className}`}>
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="6" r="2.5" /><circle cx="18" cy="18" r="2.5" /><path d="m8.2 10.8 7.6-3.6M8.2 13.2l7.6 3.6" /></svg>
      <span aria-live="polite">{copied ? (ar ? "تم نسخ الرابط" : "Link copied") : ar ? "مشاركة" : "Share"}</span>
    </button>
  );
}

export function ProductPage({ p, ctx, onBack, look = "classic", fd, pickup = false, sections, ask, buyNow, hide = [], few }: {
  p: StoreProduct; ctx: Ctx; onBack: () => void; look?: ProductPageStyle; fd?: FreeDelivery; pickup?: boolean;
  /* «بقي N فقط» / "Only N left" at this many or fewer (productPage.few; none: 5; 0: never) */
  few?: number;
  /* the parts of the page the merchant switched off in the designer */
  hide?: ProductPagePart[];
  /* the store's sections: the promises of its perks section (delivery, returns...) show on the page too, in the merchant's own words */
  sections?: SectionConfig[];
  /* the store's WhatsApp chat: a button asks about this product there */
  ask?: string;
  /* the «اشترِ الآن» / "Buy it now" button is on (productPage.buyNow), with his own words for it (empty: the store's) */
  buyNow?: Bi;
}) {
  const c = copy[ctx.lang];
  const w = pageWords[ctx.lang];
  const s = pageSkins[look] ?? pageSkins.classic;
  const luxe = look === "luxe", pop = look === "pop", editorial = look === "editorial";
  const pl = priceLang(ctx.config.theme.prices, ctx.lang);
  /* clothing and shoes: the customer picks a size, and the stock and the basket are that size's */
  const sized = !!p.sizes?.length;
  const [picked, setSize] = useState<string | null>(null);
  /* (one the merchant renamed since he picked it is that size under its name now) */
  const size = picked && (sizeOf(p.sizes ?? [], picked)?.name ?? picked);
  /* a product in colours: the customer picks a colour (the first one that has stock is chosen when the page opens), and
     the pictures, the stock, the sold-out sizes and the basket are that colour's */
  const coloured = !!p.colours?.length;
  const firstColour = (x: StoreProduct) => (x.colours?.find((c) => x.unlimited || c.quantity > 0) ?? x.colours?.[0])?.id ?? null;
  const [colour, setColour] = useState<string | null>(() => firstColour(p));
  const chosen = coloured ? p.colours?.find((c) => c.id === colour) : undefined;
  /* the size chart, opened over the page */
  const [chartOpen, setChartOpen] = useState(false);
  const chartBtn = useRef<HTMLButtonElement>(null);
  const closeChart = () => setChartOpen(false);
  const chartBox = useRef<HTMLDivElement>(null);
  const chartClose = useRef<HTMLButtonElement>(null);
  useWindowFocus(chartOpen && !!p.sizeChart, chartBox, closeChart, { first: chartClose, still: !!ctx.design });
  const sizeLeft = chosen ? (!sized || size ? lineStock(p, size, chosen.id) : chosen.quantity) : sized && size ? p.sizes?.find((z) => z.name === size)?.quantity ?? 0 : p.quantity;
  const out = chosen || (sized && size) ? sizeLeft <= 0 : p.quantity <= 0;
  const unlimited = !sized && (!!p.unlimited || p.quantity >= UNLIMITED_STOCK);
  /* «بقي N فقط» / "Only N left": at his number or fewer (productPage.few; none: 5; 0: never), from the stock he keeps */
  const fewAt = few ?? 5;
  const low = !out && !unlimited && fewAt > 0 && sizeLeft <= fewAt;
  /* a colour that has none left (of the size chosen): its swatch is crossed out */
  const colourGone = (c: StoreColour) => (sized ? (size ? (c.sizes?.[size] ?? 0) : c.quantity) <= 0 : !unlimited && c.quantity <= 0);
  const inBasket = (sized && !size) || (coloured && !chosen) ? 0 : ctx.qty[basketKey(p.id, size, chosen?.id)] ?? 0;
  /* how many to add: chosen before adding; once it is in the basket the same buttons change the basket */
  const [pick, setPick] = useState(1);
  const [more, setMore] = useState(false);
  /* a product that is not delivered to an address (a code, a service: safeOrder productShips) promises no delivery */
  const perkLine = perkLineWith(p.noShip ? { ...ctx.sells, delivers: false } : ctx.sells);
  useEffect(() => { setPick(1); setMore(false); setSize(null); setColour(firstColour(p)); }, [p.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setPick(1), [picked, colour]);
  const count = inBasket > 0 ? inBasket : pick;
  /* the stepper stops at what the basket takes: the stock (of that size), or with no limit one order's most (999) */
  const most = basketMost(sizeLeft);
  const setCount = (n: number) => (inBasket > 0 ? ctx.setQty(p, n, size ?? undefined, chosen?.id) : setPick(Math.max(1, Math.min(Math.max(1, most), n))));
  /* a product in sizes waits for its size before it can be added, one in colours for its colour */
  const needColour = coloured && !chosen;
  const needSize = (sized && !size) || needColour;
  const now = priceOf(p);
  const off = salePercent(p.price, p.sale);
  const saved = p.sale !== null && p.price ? p.price - p.sale : 0;
  const amount = (n: number) => <Jod n={n} lang={pl} curAs="span" />;
  /* suggestions: the same category first, then featured products, then the rest */
  const others = suggestFor(ctx.data.products, [p], 4);

  /* the pictures shown: the colour chosen's own when it has some (the gallery starts again on its first), else the product's */
  const own = chosen?.images?.length ? chosen.images : null;
  const shownP: StoreProduct = own ? { ...p, image: own[0], images: own, focus: undefined } : p;
  const galleryKey = own ? `c-${chosen?.id}` : "all";
  const notes = notesList(p.notes);
  const lead = notes ? "" : p.notes ?? "";
  const about = p.description ?? "";
  const long = about.length > 360 || about.split("\n").length > 6;
  /* the free delivery offer follows what is already in the basket */
  /* (kept to the fils, as the cart and the server test it) */
  const basket = roundFils(Object.entries(ctx.qty).reduce((t, [key, n]) => {
    const x = ctx.data.products.find((y) => String(y.id) === basketParts(key).id);
    return t + (x ? n * priceOf(x) : 0);
  }, 0));
  /* open: a page the promise opens (a returns promise: the store's return policy) */
  const perks: { icon: React.ReactNode; t: React.ReactNode; d?: React.ReactNode; bar?: number; open?: number }[] = [];
  /* free delivery is only promised by a store that delivers to a door, on a product it delivers */
  if (fd?.on && ctx.sells.delivers && !p.noShip) {
    /* (no amount that gets it: why, or nothing: components/discounts.ts moreForFree) */
    const { left, from, miss } = ctx.free ?? freeAsSaved(fd, basket);
    const said = (n: number) => <Jod n={n} lang={pl} curAs="span" />;
    const offer = from === null ? undefined : <>{w.freeFrom} {said(from)}</>;
    if (basket <= 0) {
      if (offer) perks.push({ icon: icons.truck, t: offer });
    } else if (miss) perks.push({ icon: icons.truck, t: freeMissText(miss, ctx.lang) });
    else if (left === 0) perks.push({ icon: icons.truck, t: w.freeHere, bar: 1 });
    else if (left !== null) perks.push({ icon: icons.truck, t: <>{w.freeLeft} {said(left)} {w.freeLeftEnd}</>, d: offer, bar: basket / (basket + left) });
  }
  if (pickup && !p.noShip) perks.push({ icon: icons.pin, t: w.pickup, d: w.pickupD });
  const promises = sections?.find((x): x is Extract<SectionConfig, { type: "perks" }> => x.type === "perks" && x.visible)?.settings.items ?? [];
  const perkIcon = { truck: icons.truck, shield: icons.shield, returns: icons.returns, gift: icons.gift, clock: icons.clock, chat: icons.chat };
  for (const x of promises.slice(0, 4)) {
    const t = returnsTitle(x, ctx.lang);
    if (isBlank(t)) continue;
    /* the payment and delivery promises follow what the store offers (see perkLineWith) */
    const d = perkLine(x, ctx.lang);
    if (d === null) continue;
    const open = promisesReturns(x) && typeof ctx.sells.returns === "number" && ctx.openPage ? ctx.sells.returns : undefined;
    // eslint-disable-next-line @next/next/no-img-element
    perks.push({ icon: x.icon === "image" && x.image ? <img src={x.image} alt="" className="h-5 w-5 object-contain" /> : perkIcon[x.icon as keyof typeof perkIcon] ?? icons.truck, t, d: d || undefined, ...(open !== undefined ? { open } : {}) });
  }
  /* only a WhatsApp chat gets the product's name written in the message */
  const askHref = ask ? (/wa\.me\//i.test(ask) ? `${ask}${ask.includes("?") ? "&" : "?"}text=${encodeURIComponent(w.askText(p.name))}` : ask) : "";
  const details = [
    p.brand ? [w.brand, p.brand] : null,
    p.category ? [w.category, categoriesOf(p).join(ctx.lang === "ar" ? "، " : ", ")] : null,
    [w.availability, out ? c.soldOut : low ? w.left(sizeLeft) : unlimited ? w.always : w.inStock],
  ].filter(Boolean) as [string, string][];
  /* a long name gets a smaller title, so it never fills the whole column */
  const titleSize = Math.round({ classic: [28, 40], editorial: [24, 32], luxe: [32, 50], pop: [32, 48] }[look][ctx.compact ? 0 : 1] * (p.name.length > 60 ? 0.62 : p.name.length > 32 ? 0.78 : 1));
  const chipTints = ["--sf-primary", "--sf-accent", "--sf-sale"];

  const eyebrow = (p.category || p.brand || p.badge) && (
    <div className={`flex flex-wrap items-center gap-2 ${luxe ? "justify-center" : ""}`}>
      {(p.brand || p.category) && (
        <span className={s.eyebrow} style={luxe ? latinItalic : pop ? { background: tint("--sf-accent", 22) } : undefined}>
          {[p.brand, p.category].filter(Boolean).join(editorial ? " / " : " · ")}
        </span>
      )}
      {p.badge && (
        <span className={pop ? "rotate-2 rounded-[var(--sf-pill)] border-2 border-[var(--sf-text)] bg-[var(--sf-primary)] px-3 py-0.5 text-xs font-extrabold text-[var(--sf-on)] shadow-[2px_2px_0_var(--sf-text)]" : editorial ? "border border-[var(--sf-text)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.2em] rtl:tracking-normal rtl:text-xs" : luxe ? "text-[11px] font-semibold uppercase tracking-[0.24em] text-sf-text/70 rtl:tracking-normal rtl:text-xs" : "rounded-[var(--sf-pill)] bg-[var(--sf-primary)] px-3 py-1 text-xs font-bold text-[var(--sf-on)]"}>
          {luxe && (p.brand || p.category) ? <span aria-hidden className="me-2 text-[var(--sf-accenttext,var(--sf-accent))]">·</span> : null}{p.badge}
        </span>
      )}
    </div>
  );

  /* what the price sits on: the page, or in the pop look its pill of the accent color (20% over the page) */
  const pageBg = hex(ctx.config.theme.background);
  const accentHex = hex(ctx.config.theme.accent || ctx.config.theme.primary || ctx.data.color);
  const priceOn = pop && pageBg && accentHex ? mix(accentHex, pageBg, 0.2) : ctx.config.theme.background;
  const priceStyle = { ...saleTint(ctx, p, ctx.config.theme.background), ...(luxe ? { fontFamily: "var(--sf-heading)" } : {}) };
  const price = p.price === null ? (
    <p className="text-base font-semibold text-sf-text/72">{w.noPrice}</p>
  ) : (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 ${luxe ? "justify-center" : ""}`}>
      <span
        className={`inline-flex items-baseline gap-1.5 ${pop ? "rounded-[var(--sf-pill)] border-2 border-[var(--sf-text)] px-4 py-2 shadow-[3px_3px_0_var(--sf-text)]" : ""}`}
        style={{ ...priceInk(ctx, priceOn), ...(pop ? { background: tint("--sf-accent", 20) } : {}) }}
      >
        {now === 0 ? (
          <span className={s.price} style={priceStyle}>{freeWord(pl)}</span>
        ) : (
          <Jod n={now} lang={pl} className="inline-flex items-baseline gap-1.5" numAs="span" numClass={s.price} numStyle={priceStyle} curAs="span" curClass={`text-sm font-semibold ${pop ? "text-[var(--sf-text)]" : "opacity-70"}`} />
        )}
      </span>
      <OldPrice p={p} ctx={ctx} size={s.old} on={ctx.config.theme.background} />
      {off > 0 && <span dir="ltr" className={s.off}>-{off}%</span>}
    </div>
  );

  const stock = (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm font-semibold ${luxe ? "justify-center" : ""} ${editorial ? "text-xs uppercase tracking-[0.16em] rtl:tracking-normal" : ""}`}>
      <span className="inline-flex items-center gap-2">
        <span aria-hidden className={`h-2 w-2 rounded-full ${out ? "bg-rose-500" : low ? "bg-amber-500" : "bg-emerald-500"} ${!out && !low ? "shadow-[0_0_0_4px_rgba(16,185,129,0.18)]" : ""}`} />
        {out ? c.soldOut : low ? w.left(sizeLeft) : unlimited ? w.always : w.inStock}
      </span>
      {/* a few left: five small bars, as many filled as there are pieces */}
      {low && (
        <span aria-hidden className="inline-flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => <span key={n} className={`h-1.5 w-4 rounded-full ${n <= sizeLeft ? "bg-amber-500" : "bg-sf-text/15"}`} />)}
        </span>
      )}
    </div>
  );

  const step = `grid h-full place-items-center leading-none transition active:scale-90 disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--sf-text)] ${s.step}`;
  /* theme.fx buyPair, buyStack, buyRow (globals.css): how the count and the two buttons stand */
  const buyShape = ctx.config.theme.fx?.some((x) => x === "buyPair" || x === "buyStack" || x === "buyRow");
  const buy = (
    <div data-sf-buyrow="" className={`flex flex-wrap items-stretch gap-3 ${luxe ? "justify-center" : ""}`}>
      {/* what the count comes to: hidden unless a theme shows it (globals.css) */}
      {!out && p.price !== null && now > 0 && <p data-sf-buytotal="" className="hidden"><span>{ctx.lang === "ar" ? "السعر" : "Price"}</span><span>{amount(now * count)}</span></p>}
      {!out && p.price !== null && (
        <div dir="ltr" role="group" data-sf-pageqty="" aria-label={w.qty} className={`inline-flex shrink-0 items-center ${s.stepper}`}>
          <button type="button" className={step} disabled={inBasket === 0 && pick <= 1} onClick={() => setCount(count - 1)} aria-label={`${w.less}: ${p.name}`}>−</button>
          <span aria-live="polite" className="min-w-[2.5rem] text-center text-base font-extrabold tabular-nums">{count}</span>
          <button type="button" className={step} disabled={count >= most} onClick={() => setCount(count + 1)} aria-label={`${w.more}: ${p.name}`}>+</button>
        </div>
      )}
      {!out && p.price !== null && !needSize && count >= most && <p role="status" className="w-full text-xs font-semibold text-amber-600">{mostWords(sizeLeft, ctx.lang)}</p>}
      {out ? (
        /* sold out (or the size chosen is): the visitor can leave an email to hear when it is back */
        <BackInStock key={`${p.id}|${size ?? ""}|${chosen?.id ?? ""}`} p={p} size={size} colour={chosen?.id ?? null} ctx={ctx} buttonClass={s.buy} />
      ) : inBasket > 0 ? (
        <div role="status" data-sf-pagein="" className={`flex min-w-[12rem] flex-1 flex-wrap content-center items-center justify-center gap-x-2 text-center leading-tight ${s.added}`}>
          <span className="inline-flex items-center gap-1.5">{icons.check}{w.inCart(inBasket)}</span>
          <span className="opacity-70">· {w.total} {amount(now * inBasket)}</span>
        </div>
      ) : (
        <button
          type="button"
          data-sf-pageadd=""
          disabled={out || p.price === null || needSize}
          onClick={() => ctx.setQty(p, pick, size ?? undefined, chosen?.id)}
          className={`inline-flex min-w-[12rem] flex-1 items-center justify-center gap-2 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-text)] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none ${s.buy}`}
        >
          {icons.bag}
          {out ? c.soldOut : needColour ? w.pickColour : needSize ? w.pickSize : (ownWords(ctx, "addToCart") || c.add)}
          {!out && !needSize && p.price !== null && (pick > 1 || ctx.config.theme.fx?.includes("wahj")) && <span className="opacity-80">· {amount(now * pick)}</span>}
        </button>
      )}
      {/* «اشترِ الآن» / "Buy it now": straight to the checkout with this product alone (as many as chosen, or as in the
          basket), the basket kept as it is. In the designer it shows but does nothing. */}
      {buyNow && !out && p.price !== null && (
        <button
          type="button"
          data-sf-buynow=""
          disabled={needSize}
          onClick={() => ctx.buyNow?.(p, count, size ?? undefined, chosen?.id)}
          className={`inline-flex w-full items-center justify-center gap-2 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-text)] disabled:cursor-not-allowed disabled:border-dashed disabled:opacity-35 ${s.now}`}
        >
          {buyShape && <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden><path d="M4 8.5h15a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.500 18V8l12-3.500v4M20.500 12H16a2 2 0 0 0 0 4h4.500" /></svg>}
          {inLang(buyNow, ctx.lang) || w.buyNow}
        </button>
      )}
    </div>
  );

  /* the sizes, each a button; a size that ran out is crossed out: chosen, it offers "Remind me when it's back" */
  const sizePicker = sized && (
    <div className={luxe ? "text-center" : ""}>
      <div className={`mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 ${luxe ? "justify-center" : "justify-between"}`}>
        <p className={editorial || luxe ? "text-[11px] font-semibold uppercase tracking-[0.24em] text-sf-text/70 rtl:tracking-normal rtl:text-xs" : "text-sm font-bold"}>
          {w.size}{size ? <span className="font-normal opacity-70">: <bdi>{size}</bdi></span> : null}
        </p>
        {p.sizeChart && (
          <button ref={chartBtn} type="button" onClick={() => setChartOpen(true)} className="inline-flex items-center gap-1.5 text-sm font-semibold underline underline-offset-4 transition hover:opacity-70">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3 8h18v8H3zM7 8v3M11 8v4M15 8v3M19 8v4" /></svg>
            {w.sizeChart}
          </button>
        )}
      </div>
      {/* the sizes read small to big from the left (XS → XL, 38 → 46), in Arabic too (owner, 16 Dec 2026: they showed XL → XS).
          The dashboard's list keeps them smallest first too (sizeOrder, owner 17 Dec 2026), and an older product saved
          biggest first is put in that order here; a size with no measure («صغير»، "One size") stays where the merchant
          put it. In Arabic the row still starts at the right edge */}
      <div role="radiogroup" aria-label={w.size} dir="ltr" className={`flex flex-wrap gap-2 ${luxe ? "justify-center" : "rtl:justify-end"}`}>
        {sizeOrder(p.sizes ?? [], true).map((j) => (p.sizes ?? [])[j]).map((z) => {
          /* with a colour chosen, a size is sold out when that colour has none of it */
          const gone = (chosen ? chosen.sizes?.[z.name] ?? 0 : z.quantity) <= 0;
          const on = size === z.name;
          return (
            <button
              key={z.name}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setSize(z.name)}
              title={gone ? c.soldOut : undefined}
              className={`min-h-[44px] min-w-[3rem] border-2 px-3 text-sm font-bold transition ${gone ? (on ? "line-through" : "line-through opacity-40") : ""} ${on ? "border-[var(--sf-text)] bg-[var(--sf-text)] text-[var(--sf-bg)]" : "border-black/15 hover:border-[var(--sf-text)]"}`}
              style={{ borderRadius: pop ? "var(--sf-pill)" : "min(var(--sf-r), 12px)" }}
            >
              <bdi>{z.name}</bdi>
              {gone && <span className="sr-only"> ({c.soldOut})</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
  /* the chart over the page: a press outside it, its close button or Escape closes it. Drawn at the end of the page, not in
     the column of the sizes: that column stays in place while he scrolls (sticky), and what is inside one can't show above
     the store's header. */
  const sizeChart = sized && chartOpen && p.sizeChart && (
    <div ref={chartBox} role="dialog" aria-modal="true" aria-label={w.sizeChart} tabIndex={-1} onClick={closeChart} className="fixed inset-0 z-[80] grid place-items-center bg-black/60 p-4 outline-none">
      <div onClick={(e) => e.stopPropagation()} className="relative max-h-full w-full max-w-3xl overflow-auto rounded-2xl bg-white p-3 shadow-2xl">
        <div className="mb-2 flex items-center justify-between gap-4 px-1">
          <p className="text-sm font-bold text-[#1c1a17]">{w.sizeChart}</p>
          <button ref={chartClose} type="button" onClick={closeChart} aria-label={c.close} className="grid h-9 w-9 place-items-center rounded-full text-[#1c1a17] transition hover:bg-black/[0.06]">{icons.close}</button>
        </div>
        {/* a box of a set shape (the chart fits inside it), so the dialog does not jump when the picture arrives */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.sizeChart} alt={w.sizeChart} width={1200} height={900} decoding="async" className="mx-auto aspect-[4/3] h-auto max-h-[75vh] w-full rounded-lg object-contain" />
      </div>
    </div>
  );

  /* the colours, round swatches (the merchant's own colours); the one chosen is ringed and named above them. A colour that
     ran out (of the size chosen) is crossed out: chosen, it offers "Remind me when it's back". Arrow keys move between
     them, as in any group of radio buttons. */
  const colourList = p.colours ?? [];
  const colourPicker = coloured && (
    <div className={luxe ? "text-center" : ""}>
      <p className={`mb-2 ${editorial || luxe ? "text-[11px] font-semibold uppercase tracking-[0.24em] text-sf-text/70 rtl:tracking-normal rtl:text-xs" : "text-sm font-bold"}`}>
        {w.colour}{chosen ? <span className="font-normal opacity-70 normal-case tracking-normal">: <bdi>{colourName(chosen, ctx.lang)}</bdi></span> : null}
      </p>
      <div
        role="radiogroup"
        aria-label={w.colour}
        className={`flex flex-wrap gap-1.5 ${luxe ? "justify-center" : ""}`}
        onKeyDown={(e) => {
          const step = e.key === "ArrowDown" || e.key === (ctx.lang === "ar" ? "ArrowLeft" : "ArrowRight") ? 1 : e.key === "ArrowUp" || e.key === (ctx.lang === "ar" ? "ArrowRight" : "ArrowLeft") ? -1 : 0;
          if (!step) return;
          e.preventDefault();
          const at = Math.max(0, colourList.findIndex((c) => c.id === colour));
          const next = colourList[(at + step + colourList.length) % colourList.length];
          setColour(next.id);
          (e.currentTarget.querySelector(`[data-colour="${next.id}"]`) as HTMLElement | null)?.focus();
        }}
      >
        {colourList.map((x) => {
          const on = x.id === colour;
          const gone = colourGone(x);
          const name = colourName(x, ctx.lang);
          return (
            <button
              key={x.id}
              type="button"
              role="radio"
              data-colour={x.id}
              aria-checked={on}
              tabIndex={on || (!chosen && x === colourList[0]) ? 0 : -1}
              aria-label={gone ? `${name} (${c.soldOut})` : name}
              title={gone ? `${name}: ${c.soldOut}` : name}
              onClick={() => setColour(x.id)}
              className={`relative grid h-11 w-11 place-items-center rounded-full border-2 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-text)] ${on ? "border-[var(--sf-text)]" : "border-transparent hover:border-sf-text/30"}`}
            >
              {/* the merchant's own colour, with a thin line so white and very light colours still show */}
              <span aria-hidden className={`h-8 w-8 rounded-full ring-1 ring-inset ring-black/15 ${gone && !on ? "opacity-45" : ""}`} style={{ background: x.hex }} />
              {gone && <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 h-[2px] w-9 -translate-x-1/2 -translate-y-1/2 -rotate-45 rounded-full bg-[var(--sf-text)]" />}
            </button>
          );
        })}
      </div>
    </div>
  );

  const notesChips = notes && (
    <div className={luxe ? "text-center" : ""}>
      <p className={`mb-2 ${editorial || luxe ? "text-[11px] font-semibold uppercase tracking-[0.24em] text-sf-text/70 rtl:tracking-normal rtl:text-xs" : "text-sm font-bold"}`}>{w.notes}</p>
      <ul className={`flex flex-wrap gap-2 ${luxe ? "justify-center" : ""}`}>
        {notes.map((n, i) => (
          <li key={n + i} className={s.chip} style={luxe ? { borderColor: tint("--sf-accent", 45) } : pop ? { background: tint(chipTints[i % 3], 22) } : undefined}>{n}</li>
        ))}
      </ul>
    </div>
  );

  /* three promises sit side by side, each with its icon above; two or four make two columns */
  const perkCols = ctx.compact ? 1 : perks.length === 3 || perks.length > 4 ? 3 : perks.length > 1 ? 2 : 1;
  const perkList = perks.length > 0 && (
    <ul className={`grid ${editorial ? "gap-x-6 gap-y-4" : "gap-3"}`} style={{ gridTemplateColumns: `repeat(${perkCols}, minmax(0, 1fr))` }}>
      {perks.map((x, i) => (
        <li key={i} className={`flex gap-3 ${perkCols === 3 ? `flex-col ${luxe ? "items-center text-center" : "items-start text-start"}` : "items-start text-start"} ${pop ? "rounded-[var(--sf-r2)] border-2 border-[var(--sf-text)] p-3" : luxe || editorial ? "" : "rounded-[var(--sf-r2)] bg-sf-text/[0.035] p-3.5 ring-1 ring-sf-text/[0.07]"}`}>
          <span
            aria-hidden
            className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${pop ? "border-2 border-[var(--sf-text)]" : ""} ${luxe ? "text-[var(--sf-accenttext,var(--sf-accent))]" : ""}`}
            style={pop ? { background: tint(chipTints[i % 3], 25) } : luxe ? { boxShadow: `inset 0 0 0 1px ${tint("--sf-accent", 45)}` } : { background: tint("--sf-primary", 12) }}
          >
            {x.icon}
          </span>
          <span className="min-w-0 flex-1 text-sm leading-snug">
            {x.open !== undefined ? (
              <button type="button" onClick={() => ctx.openPage?.(x.open as number)} className="block text-start font-bold underline decoration-sf-text/30 underline-offset-4 hover:decoration-sf-text"><Say>{x.t}</Say></button>
            ) : (
              <span className="block font-bold"><Say>{x.t}</Say></span>
            )}
            {x.d && <span className="mt-0.5 block text-[13px] text-sf-text/72"><Say>{x.d}</Say></span>}
            {x.bar !== undefined && (
              <span aria-hidden className="mt-2 block h-1.5 overflow-hidden rounded-full bg-sf-text/10">
                <span className="block h-full rounded-full bg-[var(--sf-primary)] transition-[width] duration-500" style={{ width: `${Math.round(Math.min(1, x.bar) * 100)}%` }} />
              </span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );

  const aboutText = about && (
    <div>
      <p dir="auto" className={`whitespace-pre-line ${luxe ? "text-center" : "ltr:text-left rtl:text-right"} text-[15px] text-sf-text/80 [overflow-wrap:anywhere] ${luxe ? "leading-8" : "leading-relaxed"} ${long && !more ? "line-clamp-6" : ""}`}>{about}</p>
      {long && (
        <button type="button" onClick={() => setMore((v) => !v)} aria-expanded={more} className="mt-2 text-sm font-bold underline underline-offset-4 hover:opacity-70">
          {more ? w.less2 : w.more2}
        </button>
      )}
    </div>
  );

  const detailRows = (
    <dl className={luxe ? `${EVEN_COLUMNS} gap-4 text-center` : "divide-y divide-sf-text/10 text-sm"}>
      {details.map(([k, v]) => (
        <div key={k} className={luxe ? "" : "flex items-baseline justify-between gap-4 py-2.5 first:pt-0 last:pb-0"}>
          <dt className={luxe ? "text-[11px] font-semibold uppercase tracking-[0.22em] text-[var(--sf-accenttext,var(--sf-accent))] rtl:tracking-normal rtl:text-xs" : "shrink-0 text-sf-text/70"}>{k}</dt>
          <dd className={`min-w-0 font-semibold [overflow-wrap:anywhere] ${luxe ? "mt-1 text-sm" : "text-end"}`}>{v}</dd>
        </div>
      ))}
    </dl>
  );

  /* The editorial look folds the longer parts into rows with a thin line between them; the others show them as blocks */
  const fold = (title: string, body: React.ReactNode, open = false) => (
    <details open={open} className="group border-b border-sf-text/15">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-xs font-bold uppercase tracking-[0.22em] [&::-webkit-details-marker]:hidden rtl:tracking-normal">
        {title}
        <span aria-hidden className="text-lg font-light leading-none transition group-open:rotate-45">+</span>
      </summary>
      <div className="pb-5">{body}</div>
    </details>
  );

  return (
    <section className={ctx.compact ? "px-4 pb-10 pt-5" : "px-8 pb-16 pt-8"}>
      <div className="mx-auto max-w-6xl">
        <nav aria-label={w.crumbs} className={`flex min-w-0 items-center gap-2 text-sm ${luxe ? "justify-center" : ""} ${editorial ? "text-[11px] uppercase tracking-[0.2em] rtl:tracking-normal rtl:text-xs" : ""}`}>
          <button
            type="button"
            onClick={onBack}
            className={`inline-flex shrink-0 items-center gap-1.5 font-bold [text-transform:inherit] transition hover:opacity-70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-text)] ${pop ? "rounded-[var(--sf-pill)] border-2 border-[var(--sf-text)] px-3 py-1" : ""}`}
          >
            <span className="rotate-180">{icons.arrow}</span>
            {w.home}
          </button>
          {p.category && (
            <>
              <span aria-hidden className="text-sf-text/35">/</span>
              {/* the category leads to its own page (the address the product's breadcrumb gives search engines: jsonLd.tsx) */}
              {ctx.openCategory && !ctx.design ? (
                <a href={ctx.hrefs?.category(p.category) ?? "#"} onClick={(e) => inPlace(e, () => ctx.openCategory?.(p.category), !!ctx.hrefs?.category(p.category))} dir="auto" className="max-w-[40%] shrink-0 truncate text-sf-text/70 transition hover:opacity-70 ltr:text-left rtl:text-right">{p.category}</a>
              ) : (
                <span dir="auto" className="max-w-[40%] shrink-0 truncate text-sf-text/70 ltr:text-left rtl:text-right">{p.category}</span>
              )}
            </>
          )}
          <span aria-hidden className="text-sf-text/35">/</span>
          <span aria-current="page" dir="auto" className="min-w-0 truncate text-sf-text/70 ltr:text-left rtl:text-right">{p.name}</span>
        </nav>

        <div className={`mt-5 grid items-start ${ctx.compact ? "gap-7" : s.grid}`}>
          {luxe ? (
            <div className="min-w-0 rounded-[var(--sf-r2)] border p-2.5 sm:p-3" style={{ borderColor: tint("--sf-accent", 40) }}>
              <Gallery key={galleryKey} p={shownP} ctx={ctx} look={look} />
            </div>
          ) : (
            <Gallery key={galleryKey} p={shownP} ctx={ctx} look={look} />
          )}

          <div className={`min-w-0 ${ctx.compact ? "" : "md:sticky md:top-[calc(var(--sf-head,0px)+1.5rem)]"} ${s.info}`}>
            {eyebrow}
            <h1 className={`${s.title} text-[var(--sf-title)] [overflow-wrap:anywhere]`} style={{ fontFamily: "var(--sf-heading)", fontSize: titleSize }}>
              <Say>{p.name}</Say>
            </h1>
            {lead && <p className={`mt-2 text-sf-text/72 ${luxe ? "text-[15px]" : "text-base"} [overflow-wrap:anywhere]`} style={luxe ? latinItalic : undefined}><Say>{lead}</Say></p>}
            {luxe && (
              <div aria-hidden className="mt-5 flex items-center justify-center gap-3 text-[var(--sf-accenttext,var(--sf-accent))]">
                <span className="h-px w-12 bg-current opacity-50" />
                <span className="text-xs">✦</span>
                <span className="h-px w-12 bg-current opacity-50" />
              </div>
            )}

            <div className={`mt-5 space-y-2 ${editorial ? "border-y border-sf-text/15 py-5" : ""}`}>
              {price}
              {saved > 0 && <p className={s.save} style={pop || look === "classic" ? { color: "var(--sf-saletext, var(--sf-sale))" } : undefined}>{w.save} {amount(saved)}</p>}
            </div>

            <div className="mt-4">{stock}</div>
            {notesChips && <div className="mt-6">{notesChips}</div>}
            {colourPicker && <div className="mt-6">{colourPicker}</div>}
            {sizePicker && <div className={colourPicker ? "mt-5" : "mt-6"}>{sizePicker}</div>}
            <div className="mt-6">{buy}</div>
            {((askHref && !hide.includes("ask")) || !hide.includes("share")) && (
              <div className={`mt-3 flex flex-wrap items-center gap-x-6 ${luxe ? "justify-center" : ""}`}>
                {askHref && !hide.includes("ask") && (
                  <a href={askHref} target="_blank" rel="noreferrer" className={`inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold underline-offset-4 transition hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--sf-text)] ${editorial ? "text-xs uppercase tracking-[0.18em] rtl:tracking-normal" : ""}`}>
                    {icons.whatsapp}
                    {w.ask}
                    <span className="sr-only">({copy[ctx.lang].newTab})</span>
                  </a>
                )}
                {!hide.includes("share") && <ShareButton name={p.name} ctx={ctx} className={editorial ? "text-xs uppercase tracking-[0.18em] rtl:tracking-normal" : ""} />}
              </div>
            )}
            {perkList && !hide.includes("perks") && <div className={editorial ? "mt-6 border-t border-sf-text/15 pt-6" : "mt-6"}>{perkList}</div>}

            {editorial ? (
              <div className="mt-8 border-t border-sf-text/15">
                {aboutText && fold(w.about, aboutText, true)}
                {fold(w.details, detailRows, !aboutText)}
              </div>
            ) : luxe ? (
              <>
                {aboutText && <div className="mx-auto mt-8 max-w-md">{aboutText}</div>}
                <div className={`mt-8 ${s.panel}`} style={{ borderColor: tint("--sf-accent", 45) }}>
                  <div className="rounded-[var(--sf-ri)] border px-5 py-5" style={{ borderColor: tint("--sf-accent", 25) }}>{detailRows}</div>
                </div>
              </>
            ) : (
              <>
                {aboutText && (
                  <div className="mt-8">
                    <h2 className={`mb-2 ${pop ? "text-lg font-extrabold" : "text-base font-bold"}`} style={{ fontFamily: "var(--sf-heading)" }}>{w.about}</h2>
                    {aboutText}
                  </div>
                )}
                <div className={`mt-6 ${s.panel}`}>{detailRows}</div>
              </>
            )}
          </div>
        </div>

        {others.length > 0 && !hide.includes("also") && (
          <div className={`${ctx.compact ? "mt-12" : "mt-20"} ${editorial ? "border-t border-sf-text/15 pt-10" : ""}`}>
            <Heading title={w.also} ctx={ctx} />
            <Grid items={others} ctx={ctx} columns={4} />
          </div>
        )}
      </div>
      {sizeChart}
    </section>
  );
}
