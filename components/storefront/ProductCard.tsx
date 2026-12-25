"use client";

/* A product's card, and the grid and the row that slides they stand in. */

import { colourName } from "../safeOrder";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { ProductRows } from "./config";
import { basketMost, copy, freeWord, icons, mostWords, priceLang, priceOf, ProductImage } from "./parts";
import type { StoreProduct } from "./useStoreData";
import { cardGround, dimOn, inkOn } from "./footerColors";
import { salePercent } from "../storeNumbers";
import { cardSizes } from "../picture";
import { Jod } from "../Jod";
import { type Ctx, inPlace, inkFor, surfaceInk, priceInk, ownWords, useOwn, groundInk } from "./sectionBase";

/* How light a hex color is (0 black … 1 white); below about 0.18 white text reads better on it than dark text */
const luminance = (hex: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 1;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export const card = "rounded-[var(--sf-r)] bg-white ring-1 ring-black/[0.06]";

/** Products the store picks by itself (the cover's cards, the featured row with none chosen, the deals): the ones that
    can be bought now (in stock and priced) first, sold-out or unpriced ones only after them, each in the store's order.
    Hidden products are never in the store's list. A pick the merchant made himself is kept as he made it. */
export const buyableFirst = (list: StoreProduct[]): StoreProduct[] => {
  const ok = (p: StoreProduct) => p.quantity > 0 && p.price !== null;
  return [...list.filter(ok), ...list.filter((p) => !ok(p))];
};
/** The store's own pick for a picture stack of `max` pictures (the cover's cards, in every layout): only the products that
    can be bought now while there are at least `enough` of them, so a sold-out product never stands on the cover beside
    buyable ones; too few buyable ones are topped up with the others, buyable first. */
export const buyablePick = (list: StoreProduct[], max: number, enough: number): StoreProduct[] => {
  const all = buyableFirst(list);
  const can = all.filter((p) => p.quantity > 0 && p.price !== null);
  return (can.length >= Math.min(enough, list.length) ? can : all).slice(0, max);
};

/* What a product card sits on when it has no background of its own (flat cards): the page, the tinted box of the Deals
   block, or the background the merchant gave the block */
export const CardBehind = createContext<string | undefined>(undefined);

/* A discounted price shows in his discount color, when he picked one: on what it sits on (`on`), darkened toward the text
   just as far as it still reads 4.5:1 */
export const saleTint = (ctx: Ctx, p: StoreProduct, on: string): React.CSSProperties | undefined =>
  p.sale !== null && ctx.config.theme.saleColor ? { color: inkOn(ctx.config.theme.saleColor, on, inkFor(ctx, on)) } : undefined;

/* The price before the discount, struck through: quieter than the price but easy to read. Its size (px) follows the price beside it,
   never under 13; its color is the text (never the discount color), dimmed only as far as it still reads 4.5:1 on `on`;
   its digits, cents and currency are written like the price's. */
export function OldPrice({ p, ctx, size, on }: { p: StoreProduct; ctx: Ctx; size: number; on: string }) {
  if (p.price === null || p.sale === null) return null;
  const pl = priceLang(ctx.config.theme.prices, ctx.lang);
  const px = Math.max(13, Math.round(size));
  return (
    <s
      data-old-price
      className="whitespace-nowrap font-medium tabular-nums"
      style={{ fontSize: px, color: dimOn(inkFor(ctx, on), on, 70), textDecorationThickness: px >= 20 ? 2 : 1.5, textDecorationColor: "color-mix(in srgb, currentColor 70%, transparent)" }}
    >
      <Jod n={p.price} lang={pl} curAs="span" curStyle={{ fontSize: "0.8em" }} />
    </s>
  );
}

/** The colours of a product on its card: a small round dot of each (the merchant's own colours, a thin line so white
    shows), five at most and then "+N". Each dot is a button named for its colour (pressing one with its own pictures
    shows its first picture on the card); a colour that ran out is crossed. The card's other presses keep their job. */
function ColourDots({ p, ctx, on, onPick, centered, max = 5 }: { p: StoreProduct; ctx: Ctx; on: string | null; onPick: (id: string | null) => void; centered: boolean; /* fewer beside the round "+" button, which sits at the card's corner */ max?: number }) {
  const list = p.colours ?? [];
  const shown = list.slice(0, max);
  const more = list.length - shown.length;
  const soldOut = copy[ctx.lang].soldOut;
  return (
    <div data-colour-dots="" role="group" aria-label={ctx.lang === "ar" ? "الألوان" : "Colours"} className={`mt-1.5 flex flex-nowrap items-center ${centered ? "justify-center" : ""}`}>
      {shown.map((x) => {
        const name = colourName(x, ctx.lang);
        const gone = !p.unlimited && x.quantity <= 0;
        const picked = on === x.id;
        return (
          <button
            key={x.id}
            type="button"
            aria-pressed={picked}
            aria-label={gone ? `${name} (${soldOut})` : name}
            title={name}
            onClick={(e) => {
              e.stopPropagation();
              if (ctx.design) return;
              onPick(picked ? null : x.id);
            }}
            className="relative grid h-6 w-6 shrink-0 place-items-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--sf-text)]"
          >
            <span aria-hidden className={`block h-3.5 w-3.5 rounded-full ring-1 ring-inset ring-black/20 ${picked ? "outline outline-2 outline-offset-2 outline-[var(--sf-text)]" : ""} ${gone ? "opacity-45" : ""}`} style={{ background: x.hex }} />
            {gone && <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 h-[1.5px] w-4 -translate-x-1/2 -translate-y-1/2 -rotate-45 rounded-full bg-[var(--sf-text)]" />}
          </button>
        );
      })}
      {more > 0 && <span dir="ltr" className="shrink-0 text-[11px] font-semibold text-sf-text/70">+{more}</span>}
    </div>
  );
}

/** `cols`: how many cards its row holds, so its picture is fetched in the size the card is drawn (picture.ts cardSizes) */
export function ProductCard({ p, ctx, cols = 4 }: { p: StoreProduct; ctx: Ctx; cols?: number }) {
  const c = copy[ctx.lang];
  const inBasket = ctx.qty[p.id] ?? 0;
  /* a product in colours: a dot of each under its name (five at most, then "+N"); pressing a dot that has its own
     pictures shows that colour's first picture on the card */
  const [dot, setDot] = useState<string | null>(null);
  const dotColour = dot ? p.colours?.find((x) => x.id === dot) : undefined;
  const cardP: StoreProduct = dotColour?.images?.length ? { ...p, image: dotColour.images[0], focus: undefined } : p;
  const off = salePercent(p.price, p.sale);
  const out = p.quantity <= 0;
  const k = ctx.config.cards;
  /* the product's own address, where the store has addresses (sample products have none) */
  const href = !ctx.design && ctx.openProduct && p.id > 0 ? ctx.hrefs?.product(p.id) : undefined;
  const ratio = { portrait: "aspect-[4/5]", square: "aspect-square", wide: "aspect-[4/3]" }[k.image ?? "portrait"];
  const look = {
    shadow: `${card} p-2.5 hover:shadow-[0_18px_40px_-18px_rgba(31,4,51,0.25)]`,
    outline: "rounded-[var(--sf-r)] bg-white p-2.5 ring-1 ring-black/15",
    flat: "rounded-[var(--sf-r)] bg-transparent p-0",
    pop: "rounded-[var(--sf-r2)] border-2 border-[var(--sf-text)] bg-white p-3 shadow-[5px_5px_0_var(--sf-text)]",
  }[k.style ?? "shadow"];
  const pop = k.style === "pop";
  /* what the card's words sit on: white, or what is behind the card when it has no background (the page, or a tinted box) */
  const behind = useContext(CardBehind), ownGround = useOwn("bg", "background");
  /* (Raqmi draws its cards in the color of what is behind them) */
  const cardOn = ownGround && behind && ctx.config.theme.fx?.includes("raqmi") ? behind : cardGround(k, behind ?? ctx.config.theme.background);
  /* the counter takes the add button's place under the finger, so the second press of a double tap would land on its − (or
     +) and change what was just added: for half a second after adding, those presses change nothing */
  const addedAt = useRef(0);
  const addFirst = () => { addedAt.current = Date.now(); ctx.setQty(p, 1); };
  const settledAdd = () => Date.now() - addedAt.current > 500;
  /* the add-to-cart button (or the + button) shows unless he turned it off; the product page keeps its own */
  const withAdd = k.showAdd ?? true;
  const plus = withAdd && k.add === "plus";
  const low = k.showStock && p.quantity > 0 && p.quantity <= 5;
  /* the basket holds all it can take of it: + stops, and the card says why */
  const most = basketMost(p.quantity);
  const atMost = inBasket > 0 && !out && inBasket >= most;
  const row = (k.info ?? "stack") === "row";
  /* centered: the name, the material line and the price under the picture, in the middle, the name and price in the titles font */
  const centered = k.info === "center";
  const second = k.hoverImage && !ctx.compact && !dotColour && p.images && p.images.length > 1 ? p.images[1] : "";
  /* his choice: the wide button sits on the picture and shows under the mouse, or when the keyboard reaches it */
  /* (ghosn: on a phone its button stands under the price, as nothing is over a picture without a mouse) */
  const over = k.add === "hover" && !(ctx.compact && ctx.config.theme.fx?.includes("ghosn"));
  /* the words of the add button: also on it as data-word, for a theme that writes them in its own way (globals.css attr(data-word)) */
  const addWord = out ? (ctx.openProduct && !plus ? backWords[ctx.lang].button : c.soldOut) : !plus && p.colours?.length ? (ctx.lang === "ar" ? "اختر اللون" : "Choose a colour") : !plus && p.sizes?.length ? (ctx.lang === "ar" ? "اختر المقاس" : "Choose a size") : ownWords(ctx, "addToCart") || c.add;
  const wideAdd = withAdd && !plus && (inBasket > 0 && !out ? (
          <div dir="ltr" data-sf-step="" className="mt-3 flex h-11 w-full items-center justify-between overflow-hidden rounded-[min(var(--sf-r),12px)] border-2 border-[var(--sf-text)] bg-white text-[var(--sf-text)]" style={surfaceInk(ctx, "#ffffff")}>
            <button
              type="button"
              onClick={() => (ctx.interactive || ctx.design) && settledAdd() && ctx.setQty(p, inBasket - 1)}
              aria-label={`${ctx.lang === "ar" ? "إنقاص" : "Remove one"}: ${p.name}`}
              className="grid h-full w-12 place-items-center text-xl font-bold transition hover:bg-black/[0.07] active:scale-95"
            >
              −
            </button>
            <span aria-live="polite" className="text-sm font-extrabold tabular-nums">{inBasket}</span>
            <button
              type="button"
              disabled={inBasket >= most}
              onClick={() => (ctx.interactive || ctx.design) && settledAdd() && ctx.setQty(p, inBasket + 1)}
              aria-label={`${ctx.lang === "ar" ? "زيادة" : "Add one more"}: ${p.name}`}
              className="grid h-full w-12 place-items-center text-xl font-bold transition hover:bg-black/[0.07] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
            >
              +
            </button>
          </div>
        ) : (
          /* sold out: where the store's product pages open, the button leads to the product's page and its "Remind me when it's back" */
          <button
            type="button"
            disabled={out ? !ctx.openProduct : p.price === null}
            onClick={() => (out ? ctx.openProduct?.(p.id) : (ctx.interactive || ctx.design) && addFirst())}
            aria-label={out ? (ctx.openProduct ? `${backWords[ctx.lang].button}: ${p.name}` : c.soldOut) : `${(ownWords(ctx, "addToCart") || c.add)}: ${p.name}`}
            data-sf-add=""
            data-word={addWord}
            className={`mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-[min(var(--sf-r),12px)] border text-sm font-bold transition ${
              out && !ctx.openProduct
                ? "cursor-not-allowed border-black/10 bg-black/[0.05] text-sf-text/40"
                : out
                  ? "border-black/15 text-sf-text/80 hover:border-[var(--sf-text)] active:scale-[0.98]"
                  : "border-sf-primary/50 text-[var(--sf-primarytext,var(--sf-primary))] hover:bg-[var(--sf-primary)] hover:text-[var(--sf-on)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            }`}
          >
            {!out && icons.bag}{addWord}
          </button>
        ));

  return (
    <article
      data-item={`p${p.id}`}
      onClick={(e) => {
        if (ctx.design) { e.stopPropagation(); ctx.design.select("cards"); return; }
        /* the buttons of the card (add, +, -, heart) keep their own job */
        if (!ctx.openProduct || (e.target as HTMLElement).closest("button")) return;
        /* the name and the picture are real links to the product's address: Ctrl/Cmd/Shift+click opens it in a new tab */
        const a = (e.target as HTMLElement).closest("a");
        if (a) return inPlace(e, () => ctx.openProduct?.(p.id), !!href);
        ctx.openProduct(p.id);
      }}
      className={`group relative overflow-hidden transition duration-300 hover:-translate-y-1 ${look} ${ctx.design || ctx.openProduct ? "cursor-pointer" : ""}`}
      /* its words in colors that read on the card (white), or on what is behind a flat card */
      style={groundInk(ctx, cardOn, ownGround)}
    >
      <div
        className="relative overflow-hidden"
        style={{ borderRadius: pop ? "var(--sf-ri)" : k.style === "flat" ? "var(--sf-r)" : "calc(var(--sf-r) - 8px)" }}
        onClick={(e) => {
          /* In the designer, the picture itself opens the editor for which part of it stays visible */
          if (ctx.design?.selectProduct && p.image) {
            e.stopPropagation();
            ctx.design.selectProduct(p);
          }
        }}
      >
        {href ? (
          /* the same address as the name's link, once for the screen reader (the name), so it is skipped here */
          <a href={href} tabIndex={k.showName ? -1 : undefined} aria-hidden={k.showName ? true : undefined} aria-label={k.showName ? undefined : p.name} className="block">
            {/* the picture never grows under the mouse (owner, 15 Dec): the card only lifts a little */}
            <ProductImage p={cardP} flat={pop} className={`${ratio} w-full`} sizes={cardSizes(cols)} />
          </a>
        ) : (
          <ProductImage p={cardP} flat={pop} className={`${ratio} w-full`} sizes={cardSizes(cols)} />
        )}
        {/* his choice: the second picture while the mouse is over the card (a computer only; a colour dot he pressed keeps its own) */}
        {second && (
          <span aria-hidden className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
            <ProductImage p={{ ...p, image: second, focus: undefined }} flat={pop} className="h-full w-full" sizes={cardSizes(cols)} />
          </span>
        )}
        {k.showBadge &&
          (p.badge ? (
            <span data-sf-badge="" className="absolute start-2.5 top-2.5 rounded-full bg-white px-3 py-1 text-[12px] font-semibold text-[#1c1a17] shadow-sm">{p.badge}</span>
          ) : (
            off > 0 && (
              <span data-sf-badge="sale" className="absolute start-2.5 top-2.5 rounded-full bg-[var(--sf-sale)] px-2.5 py-1 text-[11px] font-extrabold text-[var(--sf-onsale)] shadow">
                <bdi dir="ltr">-{off}%</bdi>
              </span>
            )
          ))}
        {over && wideAdd && (
          <div data-sf-over="" className={`absolute inset-x-3 bottom-3 z-10 [&>*]:!mt-0 [&>button]:border-[#1c1a17] [&>button]:bg-white [&>button]:text-[#1c1a17] ${ctx.compact || inBasket > 0 ? "" : "transition duration-200 [@media(hover:hover)]:translate-y-1.5 [@media(hover:hover)]:opacity-0 group-focus-within:!translate-y-0 group-focus-within:!opacity-100 group-hover:!translate-y-0 group-hover:!opacity-100"}`}>
            {wideAdd}
          </div>
        )}
        {/* no stock left: said on the picture, so it shows even when the add button is off */}
        {out && (
          <span data-sf-out="" className="absolute end-2.5 top-2.5 rounded-full bg-black/75 px-2.5 py-1 text-[11px] font-bold text-white shadow-sm">{c.soldOutTag}</span>
        )}
      </div>

      <div className={`relative px-1.5 pb-1.5 ${centered ? "pt-4 text-center" : "pt-3"}`}>
       {/* a big price goes under the name when beside it the name would have no room */}
       <div className={`${row ? "flex flex-wrap items-start justify-between gap-x-3" : ""} ${plus ? (inBasket > 0 && !out ? "pe-[6.75rem]" : "pe-11") : ""}`}>
        <div className={row ? "min-w-[45%] flex-1" : "min-w-0"}>
        {k.showBrand && p.brand?.trim() && <p dir="auto" className={`line-clamp-1 text-[11px] font-bold uppercase tracking-wide text-sf-text/75 ${centered ? "" : "ltr:text-left rtl:text-right"}`}>{p.brand}</p>}
        {p.category && k.showCategory && <p className="text-xs text-sf-text/75">{p.category}</p>}
        {k.showName && (centered ? (
          <h3 dir="auto" className="line-clamp-1 font-semibold" style={{ fontFamily: "var(--sf-heading)", fontSize: ctx.compact ? 18 : 22 }}>{href ? <a href={href}>{p.name}</a> : p.name}</h3>
        ) : (
          <h3 dir="auto" className={`mt-0.5 text-sm font-bold ltr:text-left rtl:text-right ${row || plus ? "line-clamp-2" : "line-clamp-1"}`}>{href ? <a href={href}>{p.name}</a> : p.name}</h3>
        ))}
        {!!p.colours?.length && (k.showColours ?? true) && <ColourDots p={p} ctx={ctx} on={dot} onPick={setDot} centered={centered} max={plus ? 3 : 5} />}
        {/* a theme's small boxes with the sizes left (Layan); he picks one on the product's page */}
        {ctx.config.theme.fx?.includes("layan") && !!p.sizes?.some((x) => x.quantity > 0) && (
          <ul data-sf-sizes="" aria-label={ctx.lang === "ar" ? "المقاسات المتوفرة" : "Sizes in stock"}>
            {p.sizes.filter((x) => x.quantity > 0).slice(0, 5).map((x) => <li key={x.name}><bdi>{x.name}</bdi></li>)}
          </ul>
        )}
        {/* the short line ("cotton · soft · light") shows on the product page, under "Features", and here only when he turned on «سطر قصير» / "Short line" */}
        {k.showShort && p.notes?.trim() && <p dir="auto" className={`mt-0.5 line-clamp-1 text-xs text-sf-text/75 ${centered ? "" : "ltr:text-left rtl:text-right"}`}><span data-sf-short="">{p.notes}</span></p>}
        {atMost ? <p role="status" className="mt-0.5 text-xs font-semibold text-amber-600">{mostWords(p.quantity, ctx.lang)}</p> : low && <p className="mt-0.5 text-xs font-semibold text-amber-600">{ctx.lang === "ar" ? `بقي ${p.quantity} فقط` : `Only ${p.quantity} left`}</p>}
        </div>
        {k.showPrice && (
          <p data-sf-price="" className={`${row ? "mt-0.5 max-w-[60%] shrink-0 justify-end" : centered ? "mt-2 justify-center" : pop ? "mt-1 w-fit" : plus ? "mt-3 w-fit" : "mt-3"} flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-start`} style={{ ...priceInk(ctx, cardOn), ...(centered ? { fontFamily: "var(--sf-heading)" } : {}) }}>
            {p.price === null ? (
              <span className="text-sm text-sf-text/55">{ctx.lang === "ar" ? "بدون سعر" : "No price"}</span>
            ) : (
              <>
                {/* the price and its currency stay together; the old price goes beside them, or under them when the card is narrow */}
                {priceOf(p) === 0 ? (
                  <span className={`whitespace-nowrap ${centered ? "text-xl font-bold" : "text-base font-extrabold"}`} style={saleTint(ctx, p, cardOn)}>{freeWord(priceLang(ctx.config.theme.prices, ctx.lang))}</span>
                ) : (
                  <Jod n={priceOf(p)} lang={priceLang(ctx.config.theme.prices, ctx.lang)} className="inline-flex items-baseline gap-1.5 whitespace-nowrap" numAs="span" numClass={centered ? "text-xl font-bold" : "text-base font-extrabold"} numStyle={saleTint(ctx, p, cardOn)} curAs="span" curClass={ctx.config.theme.fx?.length ? centered ? "text-xl font-bold" : "text-base font-extrabold" : "text-[11px] font-semibold text-sf-text/70"} curStyle={ctx.config.theme.fx?.length ? saleTint(ctx, p, cardOn) : undefined} />
                )}
                {k.showOldPrice && <OldPrice p={p} ctx={ctx} size={centered ? 16 : 14} on={cardOn} />}
              </>
            )}
          </p>
        )}
       </div>

        {/* Add to cart. Once the product is in the basket the button turns into  -  1  +  (both always round, whatever the store's corners: the option is "round +") */}
        {plus && (
          inBasket > 0 && !out ? (
            <div className="absolute bottom-2 end-1.5">
              <div dir="ltr" className="flex h-9 items-center overflow-hidden rounded-full border-2 border-[var(--sf-text)] bg-white text-sm font-extrabold text-[var(--sf-text)]" style={surfaceInk(ctx, "#ffffff")}>
              <button type="button" onClick={() => (ctx.interactive || ctx.design) && settledAdd() && ctx.setQty(p, inBasket - 1)} aria-label={`${ctx.lang === "ar" ? "إنقاص" : "Remove one"}: ${p.name}`} className="grid h-full w-8 place-items-center transition hover:bg-black/10">&minus;</button>
              <span aria-live="polite" className="min-w-[1.25rem] text-center tabular-nums">{inBasket}</span>
              <button type="button" disabled={inBasket >= most} onClick={() => (ctx.interactive || ctx.design) && settledAdd() && ctx.setQty(p, inBasket + 1)} aria-label={`${ctx.lang === "ar" ? "زيادة" : "Add one more"}: ${p.name}`} className="grid h-full w-8 place-items-center transition hover:bg-black/10 disabled:opacity-40">+</button>
            </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={out || p.price === null}
              onClick={() => (ctx.interactive || ctx.design) && addFirst()}
              data-word={addWord}
              aria-label={out ? c.soldOut : `${(ownWords(ctx, "addToCart") || c.add)}: ${p.name}`}
              className="absolute bottom-2 end-1.5 grid h-9 w-9 place-items-center rounded-full border-2 border-[var(--sf-text)] text-xl font-extrabold leading-none text-[var(--sf-text)] transition hover:scale-110 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
              /* a dark button color gets a white + so it stays visible (mid tones keep the dark +, which reads better on them).
                 With no color chosen it is Bastah's Dark (so with a white +): the old mint default made every design look
                 like Lamma, and Lamma keeps its mint because its theme sets addColor itself. */
              style={{ background: k.addColor || "#1f0433", ...(luminance(k.addColor || "#1f0433") < 0.18 ? { color: "#ffffff" } : {}) }}
            >
              +
            </button>
          )
        )}
        {!over && wideAdd}
      </div>
    </article>
  );
}

/* "Remind me when it's back" (ProductPage.tsx BackInStock); a sold-out card shows its button's words */
export const backWords = {
  en: {
    button: "Remind me when it's back",
    label: "Your email",
    send: "Send",
    sending: "Sending…",
    thanks: "Thanks! The store will let you know when it's back.",
    bad: "Enter a valid email, like name@example.com",
    error: "We couldn't save your email. Check your connection and try again.",
    slow: "Too many tries. Wait a few minutes and try again.",
    closed: "This store isn't taking requests right now.",
    back: "Good news: it's available again. Reload the page to order it.",
    gone: "The store changed this product. Reload the page to see what's available now.",
    preview: "This is a preview, so the email was not saved. Emails left on your live store are counted in Marketing > Customer notifications.",
  },
  ar: {
    button: "ذكّرني عند توفّره",
    label: "بريدك الإلكتروني",
    send: "إرسال",
    sending: "جارٍ الإرسال…",
    thanks: "شكرًا! سيخبرك المتجر عند توفّره.",
    bad: "اكتب بريدًا إلكترونيًا صحيحًا، مثل name@example.com",
    error: "تعذّر حفظ بريدك. تأكّد من اتصالك وحاول مرة أخرى.",
    slow: "محاولات كثيرة. انتظر بضع دقائق ثم حاول مرة أخرى.",
    closed: "هذا المتجر لا يستقبل الطلبات حاليًا.",
    back: "خبر جيد: المنتج متوفّر من جديد. حدّث الصفحة لتطلبه.",
    gone: "غيّر المتجر هذا المنتج. حدّث الصفحة لترى المتوفّر الآن.",
    preview: "هذه معاينة، لذلك لم يُحفظ البريد. الإيميلات التي يتركها الزوّار في متجرك المنشور تُحسب في التسويق > إشعارات العملاء.",
  },
};

/** The page of a sliding row (0 the first): at its end the last one, however little of it is left to slide. `at`: how far it
    slid, `view`: what shows, `whole`: all of it. */
export function railPage(at: number, view: number, whole: number, pages: number): number {
  if (view <= 0 || whole <= view + 4) return 0;
  return at + view >= whole - 4 ? Math.max(0, pages - 1) : Math.max(0, Math.min(pages - 1, Math.round(at / view)));
}

/* The row of products that slides: where it is, how to move it, and its two arrows (they can sit in the section's title line) */
export function useRail(count: number, cols: number, ctx: Ctx, /* a page count ("1/3") instead of the dots */ counter = false) {
  const rail = useRef<HTMLDivElement>(null);
  const animating = useRef<number | null>(null);
  const [edge, setEdge] = useState({ start: true, end: false, page: 0, pages: 0 });
  const rtl = ctx.lang === "ar";
  /* how many rows of products there are: as measured (a narrow screen holds fewer in a row than `cols`), else by the number asked for */
  const pages = edge.pages || Math.max(1, Math.ceil(count / cols));

  /* Where the row is: at its first products, at its last ones, or in between (the arrows follow) */
  const measure = () => {
    const el = rail.current;
    if (!el) return;
    const at = Math.abs(el.scrollLeft);
    /* cards at their smallest (CARD_MIN): the row holds fewer of them than `cols` */
    const card = el.firstElementChild as HTMLElement | null, gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    const least = card && !ctx.compact ? parseFloat(getComputedStyle(card).minWidth) || 0 : 0;
    const fits = card && card.offsetWidth <= least + 1 ? Math.max(1, Math.floor((el.clientWidth + gap) / (card.offsetWidth + gap))) : cols;
    setEdge({ start: at < 4, end: at + el.clientWidth >= el.scrollWidth - 4, page: railPage(at, el.clientWidth, el.scrollWidth, Math.max(1, Math.ceil(count / cols))), pages: Math.max(1, Math.ceil(count / Math.min(cols, fits))) });
  };
  useEffect(() => {
    measure();
    const el = rail.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [count, cols]); // eslint-disable-line react-hooks/exhaustive-deps

  /* One row's width at a time, with an eased glide of its own (the browser's snapping would jerk it) */
  const slide = (dir: 1 | -1) => {
    const el = rail.current;
    if (!el) return;
    if (animating.current) cancelAnimationFrame(animating.current);
    const from = el.scrollLeft;
    const max = el.scrollWidth - el.clientWidth;
    const to = Math.max(rtl ? -max : 0, Math.min(rtl ? 0 : max, from + dir * (rtl ? -1 : 1) * el.clientWidth));
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.scrollLeft = to;
      return;
    }
    const t0 = performance.now();
    el.style.scrollSnapType = "none";
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 520);
      const ease = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      el.scrollLeft = from + (to - from) * ease;
      if (k < 1) animating.current = requestAnimationFrame(step);
      else {
        animating.current = null;
        el.style.scrollSnapType = "";
      }
    };
    animating.current = requestAnimationFrame(step);
  };

  const arrow = "grid h-10 w-10 place-items-center rounded-full border-2 border-[var(--sf-text)] bg-[var(--sf-bg)] text-[var(--sf-text)] shadow-sm transition hover:scale-105 disabled:cursor-default disabled:opacity-35 disabled:hover:scale-100";
  const arrows = (
    <div className="flex shrink-0 items-center gap-2">
      <button type="button" disabled={edge.start} onClick={() => slide(-1)} aria-label={rtl ? "السابق" : "Previous"} className={arrow}>
        <span className="rotate-180">{icons.arrow}</span>
      </button>
      {/* One dot for each row of products, so a change in the number of products shown can be seen: more products, more dots */}
      {/* (too many rows for dots, as with a store's 60 products: the count, or the dots push the title out of its place) */}
      {counter || pages > (ctx.compact ? 6 : 10) ? (
        <span dir="ltr" className="min-w-[2.5rem] text-center text-sm font-bold tabular-nums text-[var(--sf-text)]" aria-hidden>{Math.min(edge.page + 1, pages)}/{pages}</span>
      ) : (
      <span className="flex items-center gap-1.5" aria-hidden>
        {Array.from({ length: pages }, (_, i) => (
          <span key={i} className="h-2 rounded-full transition-all duration-300" style={{ width: i === edge.page ? 18 : 8, background: "var(--sf-text)", opacity: i === edge.page ? 1 : 0.25 }} />
        ))}
      </span>
      )}
      <button type="button" disabled={edge.end} onClick={() => slide(1)} aria-label={rtl ? "التالي" : "Next"} className={arrow}>
        <span>{icons.arrow}</span>
      </button>
    </div>
  );
  return { rail, measure, arrows, slide, edge };
}

/** A grid of product cards in rows of `cols`: fewer products than one row holds (one or two deals, a search with one
    result) keep the cards' usual width and sit together in the middle of the row, so it never looks half empty */
export const cardRows = (count: number, cols: number, gap: number, compact: boolean): { className: string; style: React.CSSProperties } => {
  const few = count > 0 && count < cols;
  const share = `calc((100% - ${(cols - 1) * gap}px) / ${cols} * ${count} + ${(count - 1) * gap}px)`;
  return {
    className: `grid ${few ? "mx-auto" : ""}`,
    style: {
      gap,
      gridTemplateColumns: cardCols(few ? count : cols, gap, compact),
      ...(few ? { maxWidth: compact ? share : `max(${share}, ${count} * (${CARD_MIN} + ${gap}px))` } : {}),
    },
  };
};

/* The narrowest a product card gets on a computer or a tablet: there a row holds fewer products than asked for when they do
   not fit (a tablet held upright, the filters beside the products). A theme whose cards need more room sets --sf-cardmin,
   and one that spaces the cards further apart than the row's own gap says so in --sf-cardgap (app/globals.css) */
const CARD_MIN = "var(--sf-cardmin, 120px)";

/** The columns of a row of product cards: `cols` of them, fewer where a card would get narrower than CARD_MIN. A phone keeps
    the number asked for. (The 0.1px keeps a rounded width from dropping the last column.) */
export const cardCols = (cols: number, gap: number, compact: boolean) =>
  compact ? `repeat(${cols}, minmax(0, 1fr))` : `repeat(auto-fill, minmax(min(100%, max(${CARD_MIN}, (100% - ${cols - 1} * var(--sf-cardgap, ${gap}px)) / ${cols} - 0.1px)), 1fr))`;

/** How many cards a row of a product block holds: his number for a computer (none: the block's own) and for a phone (none: 2) */
export const rowCols = (ctx: Pick<Ctx, "compact">, look: ProductRows | undefined, columns: number) => (ctx.compact ? look?.phoneColumns ?? 2 : look?.columns ?? columns);

/* Products in one row of `columns`; more than fit slide sideways (or, when he chose rows, in as many rows as they need). The arrows are in the section's title line (the end of it: the left in
   Arabic) when the section gives its own `rail`, otherwise they sit just above the row. */
export function Grid({ items, ctx, columns, rail, look }: { items: StoreProduct[]; ctx: Ctx; columns: number; rail?: ReturnType<typeof useRail>; /* his choice of products per row (computer and phone) and of one sliding row or many rows */ look?: ProductRows }) {
  const cols = rowCols(ctx, look, columns);
  const gap = ctx.compact ? 12 : 20;
  const own = useRail(items.length, cols, ctx, !!look?.edge);
  const r = rail ?? own;
  /* «حتى حافة الصفحة»: the row reaches past the section's side room to the page's edge (where the row goes on), the cards
     keeping their width in the column, so the next one peeks in */
  const out = look?.edge ? `calc(${ctx.compact ? "1rem" : "2rem"} + var(--sf-gut, 0px))` : "";

  if (items.length <= cols || look?.arrange === "rows") {
    /* fewer products than the row holds (one or two deals): centered like every short row (cardRows) */
    return (
      <div {...cardRows(items.length, cols, gap, ctx.compact)}>
        {items.map((p) => (
          <ProductCard key={p.id} p={p} ctx={ctx} cols={cols} />
        ))}
      </div>
    );
  }
  /* Majlis and Khatwa: square arrows on the pictures at the row's two edges (their CSS hides the ones above the row) */
  const sideArrows = !!ctx.config.theme.fx?.some((x) => x === "majlis" || x === "khatwa");
  return (
    <div data-sf-siderail={sideArrows ? "" : undefined} style={sideArrows ? ({ "--sf-railcols": cols, "--sf-railgap": `${gap}px` } as React.CSSProperties) : undefined}>
      {sideArrows && ([-1, 1] as const).map((dir) => (
        <button key={dir} type="button" data-sf-sidearrow={dir === -1 ? "back" : "on"} disabled={dir === -1 ? r.edge.start : r.edge.end} onClick={(e) => { e.stopPropagation(); r.slide(dir); }} aria-label={dir === -1 ? (ctx.lang === "ar" ? "السابق" : "Previous") : ctx.lang === "ar" ? "التالي" : "Next"}>
          <span className={dir === -1 ? "rotate-180" : ""}>{icons.arrow}</span>
        </button>
      ))}
      {!rail && <div data-sf-railtop={sideArrows ? "" : undefined} className="mb-3 flex justify-end">{own.arrows}</div>}
      <div ref={r.rail} onScroll={r.measure} className="flex snap-x snap-mandatory overflow-x-auto pb-3 pe-2 pt-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" style={{ gap, ...(out ? { marginInlineEnd: `calc(-1 * ${out})`, paddingInlineEnd: out } : {}) }}>
        {items.map((p) => (
          <div key={p.id} className="shrink-0 snap-start" style={{ width: `calc((100% - ${out ? `${out} - ` : ""}${(cols - 1) * gap}px) / ${cols})`, minWidth: ctx.compact ? undefined : CARD_MIN }}>
            <ProductCard p={p} ctx={ctx} cols={cols} />
          </div>
        ))}
      </div>
    </div>
  );
}
