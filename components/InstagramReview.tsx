"use client";

/* «استيراد من إنستغرام»: the review step (owner, 16 Dec 2026: "I want he press on each and it shows as a big product to
   edit them"). Each picked post as the product it will become (ReviewCard: its main picture, name, price, quantity), and
   pressing one opens it big (ReviewEditor) to change it before the import: its pictures from the post (which ones and
   in what order, the first the main one), name, price, sale, quantity, description and categories. The fields are the
   Products page's own (components/productFields.tsx Lbl and CategoryPicker, StockChoice, RudeNote, products.css), so a
   product is edited the same way here as there. Save shows the stateful save, keeps it in the draft
   (components/instagramDraft.ts) and closes back to the list. Look and motion: components/instagramImport.css. */

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { arCount } from "./arCount";
import { categoryOver, CategoryPicker, Lbl, loadCategoryList, XIcon } from "./productFields";
import { leaveAsking, useLeaveGuard } from "./leaveGuard";
import { useSaveHold } from "./saveHold";
import { StatefulButton, useSaveState } from "./StatefulButton";
import { StockChoice } from "./StockChoice";
import { RudeNote } from "./RudeNote";
import { merchantMoney } from "./moneyText";
import { productsCopy } from "./productsContent";
import { cleanLine, visibleLength } from "./safe";
import { doubtfulPrice, unsurePrice } from "./instagramCaption";
import { cleanProduct, money, parseList, PRODUCT_MAX, typedCount, typedMoney, type Product } from "./records";
import type { DraftItem } from "./instagramDraft";
import { onCategoryRenames, withRenamedCategories } from "./categoryChanges";
import type { Lang } from "./content";

const words = {
  ar: {
    editHint: "اضغط للتعديل",
    edited: "معدّل",
    remove: "إزالة من الاستيراد",
    pictures: (n: number) => arCount(n, { one: "صورة واحدة", two: "صورتان", few: "صور", many: "صورة" }),
    eyebrow: "تعديل المنتج قبل الاستيراد",
    makeMain: "اجعلها الأساسية",
    earlier: "قدّمها",
    later: "أخّرها",
    unused: "صور من المنشور لا يستخدمها المنتج",
    addBack: "إضافة",
    picturesHint: "صور المنشور. الأولى هي الأساسية: اضغط صورة لتجعلها الأساسية، أو غيّر ترتيبها بالأسهم.",
    noPriceHint: "بلا سعر يُستورد المنتج مخفيًا وينتظر سعرك.",
    /* "2,500 دينار" may be 2.5 or 2500 dinars: no price is taken, he checks it (instagramCaption.ts unsurePrice) */
    checkPrice: "تحقق من السعر",
    unsureHint: (a: string, small: string, big: string) => `مكتوب في المنشور ${a}، وقد يعني ${small} دينار أو ${big} دينار. اكتب السعر الصحيح.`,
    /* another number stands where the price is, or two prices are written (instagramCaption.ts doubtfulPrice) */
    doubtHint: "في المنشور أكثر من رقم، أو رقم قد لا يكون السعر. اكتب السعر الصحيح.",
    failed: "لم يُستورد، بقي في المسودة",
  },
  en: {
    editHint: "Press to edit",
    edited: "Edited",
    remove: "Remove from the import",
    pictures: (n: number) => (n === 1 ? "1 picture" : `${n} pictures`),
    eyebrow: "Edit the product before importing",
    makeMain: "Make it the main picture",
    earlier: "Move earlier",
    later: "Move later",
    unused: "Pictures from the post the product doesn't use",
    addBack: "Add",
    picturesHint: "The post's pictures. The first is the main one: press a picture to make it the main one, or change the order with the arrows.",
    noPriceHint: "Without a price the product is imported hidden and waits for your price.",
    checkPrice: "Check the price",
    unsureHint: (a: string, small: string, big: string) => `The post says ${a}, which may mean ${small} JD or ${big} JD. Type the right price.`,
    doubtHint: "The post has more than one number, or one that may not be the price. Type the right price.",
    failed: "Not imported, still in your draft",
  },
};

/* the arrow that moves a picture (drawn pointing right; instagramImport.css turns it to point the way it moves) */
const Arrow = () => (
  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 6l6 6-6 6" /></svg>
);
const Pencil = () => (
  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 20h4L19 9l-4-4L4 16v4z" /><path d="M14 6l4 4" /></svg>
);
export const Tick = ({ size = 14 }: { size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
);
/* a picture whose address no longer shows: the empty picture (two-tone, the icon rule) */
const NoPic = () => (
  <span className="ig-none" aria-hidden>
    <svg viewBox="0 0 24 24" width="34" height="34" fill="none" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="16" rx="3" fill="var(--icon-tint)" stroke="none" />
      <rect x="3" y="4" width="18" height="16" rx="3" stroke="var(--icon-line)" />
      <path d="M3 16l5-5 4 4 3-3 6 6" stroke="var(--icon-line)" />
      <circle cx="16" cy="9" r="1.6" stroke="var(--icon-line)" />
    </svg>
  </span>
);

/** One of the post's pictures, on Instagram's picture servers (it shows the empty picture once its address stops working) */
export function PostPic({ src, className = "" }: { src: string | undefined; className?: string }) {
  const [bad, setBad] = useState(false);
  useEffect(() => setBad(false), [src]);
  if (!src || bad) return <NoPic />;
  // eslint-disable-next-line @next/next/no-img-element -- his own post's picture on Instagram's servers, shown before the import keeps a copy
  return <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" className={className} onError={() => setBad(true)} />;
}

/** A price as the cards show it: the sale with the price struck through, or «بدون سعر» */
export function PriceLine({ lang, price, sale }: { lang: Lang; price: string; sale: string }) {
  const p = productsCopy[lang];
  const a = money(price);
  const s = money(sale);
  if (a === null) return <span className="ig-noprice">{p.noPrice}</span>;
  const shown = s !== null && s < a ? s : a;
  return (
    <span className="ig-money">
      <span dir="ltr">{merchantMoney(shown)} <small>{p.currency}</small></span>
      {shown !== a && <s dir="ltr">{merchantMoney(a)}</s>}
    </span>
  );
}

/** A post in the review as the product it will become. `state` while importing: waiting, on its way, done (it ticks and
    flies up), failed. */
export function ReviewCard({ lang, item, index, state, busy, onOpen, onRemove }: {
  lang: Lang;
  item: DraftItem;
  index: number;
  state?: "wait" | "work" | "done" | "fail";
  busy: boolean;
  onOpen: (at: { x: number; y: number }) => void;
  onRemove: () => void;
}) {
  const w = words[lang];
  const p = productsCopy[lang];
  const kept = item.order.length;
  return (
    <li className={`ig-rwrap ${state ?? ""}`} style={{ animationDelay: state ? undefined : `${Math.min(index, 14) * 35}ms` }}>
      <button
        type="button"
        data-card={item.id}
        disabled={busy}
        className="ig-rcard"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          onOpen({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
        }}
      >
        <span className="ig-pic">
          <PostPic src={item.urls[item.order[0]]} />
          {state === "work" && <span className="pp-scan" aria-hidden />}
          {!busy && <span className="ig-edit-hint"><Pencil /> {w.editHint}</span>}
          {kept > 1 && <span className="ig-chip">{w.pictures(kept)}</span>}
        </span>
        {item.edited && !state && <span className="ig-edited"><Tick size={11} /> {w.edited}</span>}
        <span className="ig-rmeta">
          <b dir="auto">{cleanLine(item.name, PRODUCT_MAX.name) || p.untitled}</b>
          <span className="ig-rrow">
            <PriceLine lang={lang} price={item.price} sale={item.sale} />
            <span>{item.unlimited ? p.unlimitedShort : <bdi>{p.pcs(Number(item.quantity) || 0)}</bdi>}</span>
          </span>
          {money(item.price) === null && doubtfulPrice(item.description) && <span className="ig-unsure">{w.checkPrice}</span>}
          {state === "fail" && <span className="ig-failed">{w.failed}</span>}
        </span>
      </button>
      {state === "done" && <span className="ig-done-tick"><span><Tick size={24} /></span></span>}
      {!busy && (
        <button type="button" className="ig-x" onClick={onRemove} aria-label={`${w.remove}: ${item.name}`} title={w.remove}><XIcon /></button>
      )}
    </li>
  );
}

/* the editor's content kept a moment after it closes, so it shrinks away instead of vanishing (as the Products page's
   pop-ups: Products.tsx useLinger) */
function useLinger<T>(v: T | null, ms = 320): [T | null, boolean] {
  const [kept, setKept] = useState<T | null>(v);
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (v !== null) {
      setKept(v);
      const r = requestAnimationFrame(() => requestAnimationFrame(() => setOn(true)));
      return () => cancelAnimationFrame(r);
    }
    setOn(false);
    const t = setTimeout(() => setKept(null), ms);
    return () => clearTimeout(t);
  }, [v, ms]);
  return [v ?? kept, on && v !== null];
}

type Errors = { name?: string; price?: string; sale?: string; images?: string; quantity?: string };

/** The big editor of one draft product. `item` null: closed (it shrinks back toward `origin`, the card pressed).
    `onSave` keeps it in the draft (false: the browser's storage refused it); then "Saved" shows a moment and it closes. */
export function ReviewEditor({ lang, item, origin, onSave, onClose }: { lang: Lang; item: DraftItem | null; origin: { x: number; y: number } | null; onSave: (it: DraftItem) => boolean; onClose: () => void }) {
  const [shown, on] = useLinger(item);
  const sheet = useRef<HTMLDivElement>(null);
  const [f, setF] = useState<DraftItem | null>(item);
  const [errors, setErrors] = useState<Errors>({});
  const saving = useSaveState();
  /* nothing typed while it saves, or as it closes, is lost: the fields wait */
  const hold = useSaveHold<HTMLFormElement>(saving.state === "loading" || saving.state === "success");
  /* his products (for the categories they use), read once as the editor opens */
  const [products, setProducts] = useState<Product[]>([]);
  const [typedCat, setTypedCat] = useState("");
  const w = words[lang];
  const p = productsCopy[lang];

  useEffect(() => {
    if (!item) return;
    setF(item);
    setErrors({});
    saving.reset();
    setTypedCat("");
    try {
      setProducts(parseList(localStorage.getItem("seen-products"), cleanProduct));
    } catch {
      setProducts([]);
    }
    requestAnimationFrame(() => document.getElementById("ig-name")?.focus({ preventScroll: true }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id]);
  /* his categories window renamed or deleted categories (maybe in another tab): the product open here takes the same
     names, keeping what he typed, and the names his products use are read again (categoryChanges.ts) */
  useEffect(() => onCategoryRenames((r) => {
    /* (the post as opened, which it is compared with for unsaved changes, is the review's own: InstagramImport.tsx renames it) */
    setF((x) => x && withRenamedCategories(x, "categories", r));
    try {
      setProducts(parseList(localStorage.getItem("seen-products"), cleanProduct));
    } catch {
      /* storage blocked: the names stay as read */
    }
  }), []);

  /* it grows out of the card pressed (and shrinks back into it) */
  useLayoutEffect(() => {
    const el = sheet.current;
    if (!el || !origin) return;
    el.style.transformOrigin = `${origin.x - el.offsetLeft}px ${origin.y - el.offsetTop}px`;
  }, [shown, origin]);

  /* the post's price may be dinars or fils ("2,500 دينار"): the price hint says both, so he types the right one */
  const unsure = unsurePrice((item ?? f)?.description ?? "");
  const doubtful = doubtfulPrice((item ?? f)?.description ?? "");
  /* a category typed but not added with its button still counts, as in the Products page */
  const typed = cleanLine(typedCat, 30);
  const categories = f && typed && !f.categories.includes(typed) && f.categories.length < PRODUCT_MAX.categories ? [...f.categories, typed] : f?.categories ?? [];
  const dirty = !!item && !!f && JSON.stringify({ ...f, categories, edited: false }) !== JSON.stringify({ ...item, edited: false });
  const leave = useLeaveGuard(dirty && saving.state !== "success", saving.state === "loading");
  const tryClose = () => leave(onClose);

  const save = () => {
    if (!f || saving.state === "loading" || saving.state === "success") return;
    const next: Errors = {};
    const price = f.price.trim() === "" ? null : money(f.price);
    if (visibleLength(cleanLine(f.name, PRODUCT_MAX.name)) < 2) next.name = p.errName;
    if (!f.order.length) next.images = p.errImages;
    if (f.price.trim() !== "" && price === null) next.price = p.errPrice;
    if (f.sale.trim() !== "") {
      const sale = money(f.sale);
      if (price === null || sale === null || !(sale < price)) next.sale = p.errSale;
    }
    if (!f.unlimited && f.quantity.trim() === "") next.quantity = p.errQuantity;
    setErrors(next);
    /* a category typed with no room for it: the picker says so under its box, and nothing typed is lost */
    if (categoryOver(f.categories, typedCat, loadCategoryList(products))) return document.getElementById("p-category")?.focus();
    const first = (["name", "images", "price", "sale", "quantity"] as const).find((k) => next[k]);
    if (first) {
      const el = document.getElementById(first === "images" ? "ig-pics" : first === "quantity" ? "ig-qty" : `ig-${first}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      setTimeout(() => el?.focus({ preventScroll: true }), 300);
      return;
    }
    const done = { ...f, categories, name: cleanLine(f.name, PRODUCT_MAX.name), edited: true };
    saving.start();
    const ok = onSave(done);
    saving.finish(ok);
    if (ok) saving.afterSaved(onClose);
  };

  /* Escape closes this editor only (asking first when there are changes), not the import behind it; Ctrl+S saves */
  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      /* the question is open: the key is its own (LeaveAsk.tsx) */
      if (leaveAsking()) return;
      if (e.key === "Escape") {
        e.stopPropagation();
        tryClose();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        e.stopPropagation();
        save();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  const set = <K extends keyof DraftItem>(k: K, v: DraftItem[K]) => setF((cur) => (cur ? { ...cur, [k]: v } : cur));
  const unused = useMemo(() => (f ? f.urls.map((_, i) => i).filter((i) => !f.order.includes(i)) : []), [f]);
  if (!shown || !f) return null;

  const move = (at: number, to: number) => {
    const o = [...f.order];
    const [x] = o.splice(at, 1);
    o.splice(Math.max(0, Math.min(o.length, to)), 0, x);
    set("order", o);
  };

  return (
    /* its own layer over the page (not inside the import pop-up's scrolling body), with the Products page's look (.pp-ov) */
    createPortal(
    <div className={`pp-ov ig-ov ${on ? "on" : ""}`} onMouseDown={(e) => e.target === e.currentTarget && tryClose()}>
      <div ref={sheet} role="dialog" aria-modal="true" aria-labelledby="ig-ed-title" className="ig-sheet">
        <div className="ig-shead">
          <div>
            <span className="pp-eyebrow star">{w.eyebrow}</span>
            <h2 id="ig-ed-title" dir="auto">{cleanLine(f.name, PRODUCT_MAX.name) || p.untitled}</h2>
          </div>
          <span className="pp-tag">{p.hiddenTag}</span>
          <button type="button" onClick={tryClose} aria-label={p.cancel} title={p.cancel} className="pp-ib"><XIcon /></button>
        </div>

        <form ref={hold} className="ig-sbody" noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
          {/* the pictures: the main one big, the rest under it to pick, order and remove; the post's others to add back */}
          <div className="ig-gal">
            <div className="ig-main">
              <PostPic key={f.order[0] ?? -1} src={f.urls[f.order[0]]} />
            </div>
            <div>
              <Lbl required>{p.images}</Lbl>
              <p className="pp-hint">{w.picturesHint}</p>
            </div>
            <div id="ig-pics" tabIndex={-1} role="group" aria-label={p.images} className="ig-thumbs">
              {f.order.map((i, at) => (
                <div key={i} className={`ig-th ${at === 0 ? "first" : ""}`}>
                  <button type="button" className="pick" onClick={() => move(at, 0)} aria-label={at === 0 ? p.primary : w.makeMain} title={at === 0 ? undefined : w.makeMain}>
                    <PostPic src={f.urls[i]} />
                  </button>
                  {at === 0 && <span className="pp-main">{p.primary}</span>}
                  <button type="button" className="pp-imx" onClick={() => { set("order", f.order.filter((x) => x !== i)); if (errors.images) setErrors((x) => ({ ...x, images: undefined })); }} aria-label={p.removeImage} title={p.removeImage}><XIcon /></button>
                  {at > 0 && <button type="button" className="ig-mv prev" onClick={() => move(at, at - 1)} aria-label={w.earlier} title={w.earlier}><Arrow /></button>}
                  {at < f.order.length - 1 && <button type="button" className="ig-mv next" onClick={() => move(at, at + 1)} aria-label={w.later} title={w.later}><Arrow /></button>}
                </div>
              ))}
            </div>
            {errors.images && <p role="alert" className="pp-err">{errors.images}</p>}
            {unused.length > 0 && (
              <>
                <p className="ig-sub">{w.unused}</p>
                <div className="ig-thumbs">
                  {unused.map((i) => (
                    <div key={i} className="ig-th unused">
                      <PostPic src={f.urls[i]} />
                      <button type="button" className="ig-add" onClick={() => { set("order", [...f.order, i]); setErrors((x) => ({ ...x, images: undefined })); }}>
                        <i aria-hidden>+</i>
                        {w.addBack}
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* the product's fields, as in the Products page's editor */}
          <div className="ig-fields">
            <div className="pp-f">
              <Lbl id="ig-name" required>{p.name}</Lbl>
              <input id="ig-name" aria-invalid={!!errors.name} value={f.name} onChange={(e) => { set("name", e.target.value); if (errors.name) setErrors((x) => ({ ...x, name: undefined })); }} placeholder={p.namePh} maxLength={PRODUCT_MAX.name} dir="auto" className={`pp-field ${errors.name ? "bad" : ""}`} />
              {errors.name && <p role="alert" className="pp-err">{errors.name}</p>}
              <RudeNote lang={lang} text={f.name} />
            </div>
            <div className="pp-2">
              <div className="pp-f">
                <Lbl id="ig-price">{p.price}</Lbl>
                <span className="pp-suf" dir="ltr">
                  <input id="ig-price" aria-invalid={!!errors.price} dir="ltr" inputMode="decimal" value={f.price} onChange={(e) => { set("price", typedMoney(e.target.value)); if (errors.price || errors.sale) setErrors((x) => ({ ...x, price: undefined, sale: undefined })); }} className={`pp-field ${errors.price ? "bad" : ""}`} />
                  <i>{p.currency}</i>
                </span>
                {errors.price ? <p role="alert" className="pp-err">{errors.price}</p> : f.price.trim() === "" && <p className="pp-hint">{unsure ? w.unsureHint(unsure, String(Number(unsure.replace(",", "."))), unsure.replace(",", "")) : doubtful ? w.doubtHint : w.noPriceHint}</p>}
              </div>
              <div className="pp-f">
                <Lbl id="ig-sale">{p.sale}</Lbl>
                <span className="pp-suf" dir="ltr">
                  <input id="ig-sale" aria-invalid={!!errors.sale} dir="ltr" inputMode="decimal" value={f.sale} onChange={(e) => { set("sale", typedMoney(e.target.value)); if (errors.sale) setErrors((x) => ({ ...x, sale: undefined })); }} className={`pp-field ${errors.sale ? "bad" : ""}`} />
                  <i>{p.currency}</i>
                </span>
                {errors.sale ? <p role="alert" className="pp-err">{errors.sale}</p> : <p className="pp-hint">{p.saleHint}</p>}
              </div>
            </div>
            <div className="pp-f">
              <span className="pp-lb">{p.stock}</span>
              <StockChoice
                lang={lang}
                unlimited={f.unlimited}
                quantity={f.quantity}
                onUnlimited={(v) => { set("unlimited", v); if (errors.quantity) setErrors((x) => ({ ...x, quantity: undefined })); if (!v) requestAnimationFrame(() => document.getElementById("ig-qty")?.focus()); }}
                onQuantity={(v) => { set("quantity", typedCount(v)); if (errors.quantity) setErrors((x) => ({ ...x, quantity: undefined })); }}
                inputId="ig-qty"
                inputClass={`pp-field ${errors.quantity ? "bad" : ""}`}
                error={errors.quantity}
                required
                unit={p.piece}
                hint={p.quantityHint}
              />
            </div>
            <div className="pp-f">
              <span className="pp-lb">{p.category} <span className="pp-opt">{p.optional}</span></span>
              <CategoryPicker lang={lang} value={f.categories} products={products} words={p} onChange={(v) => set("categories", v)} onTyped={setTypedCat} />
              <RudeNote lang={lang} text={f.categories.join(" ")} />
            </div>
            <div className="pp-f">
              <Lbl id="ig-desc">{p.description}</Lbl>
              <textarea id="ig-desc" value={f.description} onChange={(e) => set("description", e.target.value)} placeholder={p.descriptionPh} rows={6} maxLength={PRODUCT_MAX.description} dir="auto" className="pp-field" />
              <RudeNote lang={lang} text={f.description} />
            </div>
          </div>
          <button type="submit" hidden aria-hidden tabIndex={-1} />
        </form>

        <div className="ig-sfoot">
          <span className="pp-reqn">{p.requiredNote}</span>
          <span className="flex-1" />
          <button type="button" onClick={tryClose} className="pp-btn pp-btn--ghost">{p.cancel}</button>
          <StatefulButton type="button" onClick={save} state={saving.state} aria-busy={saving.state === "loading"} className="pp-btn pp-btn--ink pp-save">{p.save}</StatefulButton>
        </div>
      </div>
    </div>,
    document.body,
    )
  );
}
