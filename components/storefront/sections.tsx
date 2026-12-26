"use client";

import { jodText } from "../moneyText";
import { returnsTitle } from "../returnsPromise";
import { Fragment, memo, useContext, useEffect, useRef, useState } from "react";
import type { Lang } from "../content";
import { coverUnderHeader, drawnAt, drawnWhere, shopTarget, type CategoryPageConfig, type SectionConfig, type SectionMoves, type TextStyle, type StorefrontConfig } from "./config";
import { copy, fillColors, icons, isGradient, onColor, picFill, priceLang, ProductImage, priceOf } from "./parts";
import type { StoreData, StoreProduct } from "./useStoreData";
import { chosenProducts } from "./categories";
import { videoEmbed, videoOf } from "./video";
import { searchCopy } from "./search";
import { ShopTools } from "./ShopFilters";
import { categoryPageOf } from "./filters";
import { dimOn, hex, legibleOn, mix, readsOn, stopsOf } from "./footerColors";
import { initialOf } from "../safe";
import { inLang as cityIn, KNOWN_CITIES } from "../safeOrder";
import { showsRatings } from "./config";
import { Marquee } from "./Marquee";
import { itemName, itemNames } from "./moveKeys";
import { pictureProps, PIC_SIZES } from "../picture";
import { type Ctx, EVEN_COLUMNS, latinItalic, scaled, tx, pageOf, linkProps, designOpen, section, bleed, Say, inLang, Pick, SectionTitleLook, TitleOn, useTitleLook, Heading, inkFor, surfaceInk, ownWords, tileGone, type Settings, InFooter, FirstSection, useImgLoad, inPlace, useOwn, TitleLine, ItemsOwn, groundMark, groundInk, BlockOwn } from "./sectionBase";
import { type Sells, promisesReturns, perkLineWith, ribbonWords } from "./promises";
import { card, buyableFirst, CardBehind, ProductCard, useRail, cardRows, rowCols, Grid, OldPrice, cardCols } from "./ProductCard";
import { Tiles, bannerShows, Banners, Slides, categoryTiles, tilesOf, PicWords, HeadRow, BesidePhoto } from "./Banners";
import { Hero } from "./Hero";
import { Newsletter } from "./Newsletter";
import { Contact } from "./Contact";
import { Movers } from "./MoveTools";
import { blockOwn } from "./ownChoices";

/* the pieces other files take from here */
export { type Design, type Ctx, nameOpensCategory, linkProps, inLang, surfaceInk } from "./sectionBase";
export { type Sells, sellsOf, RETURN_WORDS, perkHiddenBy } from "./promises";
export { ProductPage } from "./ProductPage";
export { railPage } from "./ProductCard";
/** What a section's title sits on: an older product block's own band, else the section's background, else the page (`page`).
    The store keeps his title color only where it reads there, and the designer's warning asks the same. */
export function titleOn(s: SectionConfig, page: string): string {
  const own = (s.type === "collection" && s.settings.background) || s.bg;
  return own && stopsOf(own).length ? own : page;
}

/* An icon (or initials) in the store color on a soft tint of it (`pct`% of the store color over white): the store color
   where it reads 3:1 on that tint, otherwise the text color that reads there, with the page text's rule. A store color as
   pale as the page (or white) no longer leaves an icon that vanishes. */
const onTint = (ctx: Ctx, pct: number): React.CSSProperties => {
  const p = hex(ctx.config.theme.primary || ctx.data.color);
  if (!p) return { background: `color-mix(in srgb, var(--sf-primary) ${pct}%, white)`, color: "var(--sf-primary)" };
  const bg = mix(p, "#ffffff", pct / 100);
  return { background: bg, color: legibleOn(p, bg, inkFor(ctx, bg)) };
};

/* An empty product section, seen only by the merchant in the designer: it says what is missing, so the section never looks like it is gone.
   With `add`, a button opens the products page (in a new tab, so unsaved design changes are not lost). */
function DesignEmpty({ ctx, hint, add, quote }: { ctx: Ctx; hint: string; add?: boolean; /* a quote mark instead of the bag (for reviews) */ quote?: boolean }) {
  return (
    <div className="grid place-items-center rounded-[var(--sf-r)] border-2 border-dashed px-6 py-12 text-center" style={{ borderColor: "color-mix(in srgb, var(--sf-primary) 35%, transparent)" }}>
      <span className="grid h-20 w-20 place-items-center rounded-full" style={onTint(ctx, 9)}>
        {quote ? (
          <svg aria-hidden viewBox="0 0 32 32" className="h-9 w-9 fill-current">
            <path d="M10 8C6 9.500 4 13 4 17v7h9v-9H8c0-3 1.500-5 4-6L10 8Zm14 0c-4 1.500-6 5-6 9v7h9v-9h-5c0-3 1.500-5 4-6L24 8Z" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-9 w-9" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M5 8h14l-1 12H6L5 8Z" />
            <path d="M9 8V6a3 3 0 0 1 6 0v2" />
          </svg>
        )}
      </span>
      <p className="mt-4 max-w-sm text-sm font-semibold text-sf-text/70">{hint}</p>
      {add && (
        <a
          href="/products"
          target="_blank"
          rel="noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="mt-5 inline-flex items-center gap-2 rounded-[var(--sf-btn)] bg-[var(--sf-primary)] px-6 py-3 text-sm font-extrabold text-[var(--sf-on)] shadow-md transition hover:-translate-y-0.5"
        >
          {icons.plus}
          {copy[ctx.lang].addHere}
        </a>
      )}
      {!quote && <SampleButton ctx={ctx} />}
    </div>
  );
}

/** In the designer, while the store has no products: see the products blocks filled with sample products (a preview only) */
function SampleButton({ ctx }: { ctx: Ctx }) {
  const on = ctx.design?.sampleProducts;
  if (!on || ctx.data.products.length) return null;
  return (
    <button type="button" data-sample-on onClick={(e) => { e.stopPropagation(); on(true); }} className="mt-3 inline-flex items-center gap-1.5 rounded-full border-2 border-[color-mix(in_srgb,var(--sf-primary)_45%,transparent)] px-5 py-2 text-xs font-bold text-[var(--sf-primarytext,var(--sf-primary))] transition hover:bg-[color-mix(in_srgb,var(--sf-primary)_8%,transparent)]">
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2 12s3.500-7 10-7 10 7 10 7-3.500 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></svg>
      {ctx.lang === "ar" ? "معاينة بمنتجات تجريبية" : "Preview with sample products"}
    </button>
  );
}

function Perks({ s, ctx }: { s: Extract<SectionConfig, { type: "perks" }>["settings"]; ctx: Ctx }) {
  const imgLoad = useImgLoad();
  const perkLine = perkLineWith(ctx.sells);
  const items = (s.items ?? []).flatMap((p, i) => {
    const d = perkLine(p, ctx.lang);
    return d === null ? [] : [{ ...p, item: itemName(undefined, i), title: { [ctx.lang]: returnsTitle(p, ctx.lang) }, desc: { en: d, ar: d } }];
  });
  if (!items.length) return null;
  const ic = { truck: icons.truck, shield: icons.shield, returns: icons.returns, gift: icons.gift, clock: icons.clock, chat: icons.chat };
  /* his background (the words turn white on a dark one) and border; the box shadow takes the place of the faint ring */
  const bw = s.border === "none" ? 0 : s.border === "thick" ? 2 : s.border === "thin" ? 1 : undefined;
  /* the words of a perk: the page's colors worked out again for its card (his color, or white), as page text is */
  const perkBg = s.cardBg || "#ffffff";
  const perkInk = stopsOf(perkBg).length ? inkFor(ctx, perkBg) : onColor(fillColors(perkBg)[0] ?? perkBg);
  const ownGround = useOwn("bg", "cardBg");
  const box: React.CSSProperties = {
    ...groundInk(ctx, perkBg, ownGround),
    background: s.cardBg || undefined,
    color: perkInk,
    /* a border he picked shows: a soft shade of the store color until he gives it a color */
    boxShadow: bw !== undefined || s.borderColor ? `0 0 0 ${bw ?? 1}px ${s.borderColor || (s.border ? "color-mix(in srgb, var(--sf-primary) 40%, transparent)" : "rgba(0,0,0,0.06)")}` : undefined,
  };
  /* left and right as he sees them: in Arabic the words begin on the right, so the sides swap. On the far side the icon
     sits at that edge and the words line up toward it. */
  const rtl = ctx.lang === "ar";
  const end = (s.align === "right" && !rtl) || (s.align === "left" && rtl);
  const themed = !!ctx.config.theme.fx?.length;
  const lay = s.align === "center" ? "flex-col justify-center text-center gap-2.5 py-5" : end ? "flex-row-reverse text-end gap-3.5 py-4" : "gap-3.5 py-4";
  return (
    <section className={ctx.compact ? "px-4 pt-4" : "px-8 pt-6"}>
      {/* a theme with styles of its own (fx) draws its row on a grid (globals.css: `.grid`), whatever the count */}
      <div className={`gap-3 ${ctx.compact || themed ? "grid" : items.length > 4 ? "grid grid-cols-4" : EVEN_COLUMNS}`} style={themed && !ctx.compact ? { gridTemplateColumns: `repeat(${Math.min(items.length, 4)}, minmax(0, 1fr))` } : undefined}>
        {items.map((p, i) => {
          const inner = (
            <>
              <span data-sf-perkicon="" className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-2xl" style={onTint(ctx, 11)}>
                {p.icon === "image" && p.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img {...imgLoad} {...pictureProps(p.image, PIC_SIZES.small)} alt="" className="h-full w-full object-cover" />
                ) : (
                  ic[p.icon as keyof typeof ic] ?? icons.truck
                )}
              </span>
              <span className="min-w-0">
                <span data-sf-perktitle="" className="block text-sm font-bold">{inLang(p.title, ctx.lang)}</span>
                {/* quieter than the title, but never under 4.5:1 on the card */}
                <span data-sf-perktext="" className="block text-xs" style={{ color: dimOn(perkInk, perkBg, 65) }}>{inLang(p.desc, ctx.lang)}</span>
              </span>
            </>
          );
          /* a returns promise opens the store's return policy (pages test 18 Dec 2026) */
          const policy = promisesReturns(p) && typeof ctx.sells.returns === "number" && ctx.openPage ? ctx.sells.returns : null;
          return policy !== null ? (
            <button key={i} data-item={p.item} type="button" onClick={() => ctx.openPage?.(policy)} className={`flex w-full items-center ${lay} ${s.align === "center" || end ? "" : "text-start"} ${card} px-5 transition-opacity hover:opacity-90`} style={box}>
              {inner}
            </button>
          ) : (
            <div key={i} data-item={p.item} className={`flex items-center ${lay} ${card} px-5`} style={box}>
              {inner}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** A product collection the merchant built: the products he picked, with his name for it, up to the count he set. */
function Collection({ s, ctx }: { s: Extract<SectionConfig, { type: "collection" }>["settings"]; ctx: Ctx }) {
  /* (the theme's own band inside a block whose background he picked works its words out again too) */
  const behind = useContext(CardBehind), ownBand = useOwn("background", "bg");
  const items = collectionItems(s, ctx.data);
  if (!items.length) {
    if (!ctx.design) return null;
    return (
      <section className={section(ctx.compact)}>
        <Heading title={inLang(s.title, ctx.lang)} ctx={ctx} moreHole />
        <DesignEmpty ctx={ctx} hint={s.source === "pinned" ? (ctx.lang === "ar" ? "ثبّت منتجاتك من صفحة المنتجات لتظهر هنا" : "Pin products on the Products page to show them here") : ctx.lang === "ar" ? "اختر منتجات هذا القسم من إعداداته" : "Pick products for this section in its settings"} />
      </section>
    );
  }
  if (s.photo) return <BesidePhoto s={s} ctx={ctx} items={items} photo={s.photo} />;
  if (!s.background && ctx.config.theme.fx?.includes("masar")) return <HeadRow title={inLang(s.title, ctx.lang)} look={s} columns={s.columns} ctx={ctx} items={items} more link={s.link || undefined} />;
  const inner = (
    <>
      <Heading title={inLang(s.title, ctx.lang)} ctx={ctx} more link={s.link || undefined} />
      <Grid items={items} ctx={ctx} columns={s.columns} look={s} />
    </>
  );
  /* A band of its own color across the whole width: its text, titles and buttons take the band's text color */
  if (s.background) {
    /* his words color where it reads on the band, else the page text's rule picks one */
    const ink = s.color && isGradient(s.background) ? s.color : legibleOn(s.color || onColor(s.background), s.background, onColor(s.background));
    return (
      <section data-sf-ground={groundMark(ctx, s.background, ownBand)} className={ctx.compact ? "my-10 px-4 py-12" : "my-16 px-8 py-24"} style={{ ...(ctx.compact ? {} : bleed("2rem")), ...(ownBand ? { ...groundInk(ctx, s.background, true), ["--sf-primarytext" as string]: ink, ["--sf-accenttext" as string]: ink, ["--sf-word" as string]: ink, ["--sf-accword" as string]: ink } : {}), background: s.background, color: ink, ["--sf-text" as string]: ink, ["--sf-title" as string]: ink, ["--sf-primary" as string]: ink, /* the words of a button filled with that color: the band's own, or on a gradient (which is no color for words) ones that read there */ ["--sf-on" as string]: isGradient(s.background) ? onColor(ink) : s.background, /* the row's arrows are the band's words on the page's color: where those can't be read there, on the band's */ ...(readsOn(ink, ctx.config.theme.background) ? {} : { ["--sf-bg" as string]: stopsOf(s.background)[0] }) }}>
        {/* flat cards sit on the band he picked (a design with no theme's CSS keeps the page's color in them) */}
        <CardBehind.Provider value={ownBand ? s.background : behind}>{inner}</CardBehind.Provider>
      </section>
    );
  }
  return <section className={section(ctx.compact)}>{inner}</section>;
}

/* Example reviews, shown only while styling the store in the designer or the demo store. Never saved. One set per language, so the page never mixes them. */
const exampleReviews: Record<Lang, { name: string; text: string; stars: 1 | 2 | 3 | 4 | 5 }[]> = {
  ar: [
    { name: "خالد ع.", text: "توصيل سريع والجودة تمامًا كما في الوصف.", stars: 5 },
    { name: "ندى ح.", text: "تجربة شراء سهلة، والمنتج وصل مغلّفًا بعناية.", stars: 5 },
    { name: "عمر س.", text: "أسعار جيدة وخدمة لطيفة. سأطلب مرة أخرى.", stars: 4 },
  ],
  en: [
    { name: "Khaled A.", text: "Fast delivery and the quality is exactly as described.", stars: 5 },
    { name: "Nada H.", text: "An easy order, and the product arrived carefully wrapped.", stars: 5 },
    { name: "Omar S.", text: "Good prices and friendly service. I will order again.", stars: 4 },
  ],
};

/** One review at a time in the middle: a big pale quote mark, the words, and round initials to change it (reviews.look). */
function QuoteReviews({ shown, title, ctx }: { shown: { name: string; text: string; stars: number; city?: string }[]; title: string; ctx: Ctx }) {
  const [i, setI] = useState(0);
  const at = Math.min(i, shown.length - 1), r = shown[at];
  return (
    <section className={section(ctx.compact)}>
      {title.trim() && <Heading title={title} ctx={ctx} />}
      <figure className="mx-auto flex max-w-3xl flex-col items-center text-center">
        <svg aria-hidden viewBox="0 0 32 32" className="h-20 w-20 fill-current opacity-15" style={{ color: "var(--sf-primarytext, var(--sf-primary))" }}>
          <path d="M10 8C6 9.500 4 13 4 17v7h9v-9H8c0-3 1.500-5 4-6L10 8Zm14 0c-4 1.500-6 5-6 9v7h9v-9h-5c0-3 1.500-5 4-6L24 8Z" />
        </svg>
        <blockquote aria-live="polite" className="mt-4 leading-relaxed" style={{ fontSize: ctx.compact ? 19 : 24 }}><Say>{r.text}</Say></blockquote>
        <p className="mt-4 text-[18px] tracking-[0.2em]" role="img" aria-label={`${r.stars} / 5`} style={{ color: "#f5b301" }}>{"★".repeat(r.stars)}<span aria-hidden style={{ color: "#e5e7eb" }}>{"★".repeat(5 - r.stars)}</span></p>
        <figcaption className="mt-2 text-base font-bold"><Say>{r.name}</Say>{r.city && <span className="ms-2 font-normal opacity-65"><Say>{r.city}</Say></span>}</figcaption>
      </figure>
      {shown.length > 1 && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {shown.map((x, n) => (
            <button key={n} type="button" aria-label={x.name} aria-current={n === at} onClick={(e) => { e.stopPropagation(); setI(n); }} className={`grid h-12 w-12 place-items-center rounded-full text-base font-extrabold transition ${n === at ? "scale-125 ring-2 ring-[var(--sf-primary)]" : "opacity-60 hover:opacity-100"}`} style={onTint(ctx, 14)}>
              {initialOf(x.name) || "?"}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function Reviews({ s, ctx }: { s: Extract<SectionConfig, { type: "reviews" }>["settings"]; ctx: Ctx }) {
  /* his customers' real ratings (the ones they allowed on the store: first name and city only; the store's data, the same
     ones its empty check reads: emptyForCustomers), or the reviews he typed */
  const ratings = ctx.data.ratings ?? [];
  const real = showsRatings(s);
  const items: { name: string; text: string; stars: 1 | 2 | 3 | 4 | 5; city?: string }[] = real
    ? ratings.map((r) => ({ name: r.name, text: r.text, stars: r.stars, city: r.city ? cityIn(r.city, KNOWN_CITIES, ctx.lang) : "" }))
    : (s.items ?? []).filter((r) => r.text.trim());
  const shown: typeof items = items.length ? items : ctx.data.isDemo ? exampleReviews[ctx.lang] : [];
  const itemOf = itemNames<object>(real ? [] : s.items);
  const rail = useRef<HTMLDivElement>(null);
  if (!shown.length) {
    if (!ctx.design) return null;
    return (
      <section className={section(ctx.compact)}>
        <Heading title={inLang(s.title, ctx.lang)} ctx={ctx} />
        <DesignEmpty
          ctx={ctx}
          quote
          hint={real
            ? ctx.lang === "ar" ? "لا تقييمات لعرضها بعد. تظهر هنا حين يقيّم عملاؤك طلبًا وصلهم ويسمحون بعرض تقييمهم" : "No ratings to show yet. They show here once your customers rate a delivered order and allow it"
            : ctx.lang === "ar" ? "أضف آراء عملائك من إعدادات هذا القسم" : "Add your customers' reviews in this section's settings"}
        />
      </section>
    );
  }
  if (s.look === "quote") return <QuoteReviews shown={shown} title={inLang(s.title, ctx.lang)} ctx={ctx} />;
  const slide = (dir: 1 | -1) => {
    const el = rail.current;
    if (!el) return;
    /* In right-to-left pages scrolling goes the other way */
    el.scrollBy({ left: dir * (ctx.lang === "ar" ? -1 : 1) * el.clientWidth * 0.8, behavior: "smooth" });
  };
  /* a white button: its arrow is dark, whatever the page's text color */
  const arrow = "grid h-10 w-10 place-items-center rounded-full bg-white text-fg shadow-md ring-1 ring-black/[0.06] transition hover:scale-105";
  return (
    <section className={section(ctx.compact)}>
      <Heading
        title={inLang(s.title, ctx.lang)}
        ctx={ctx}
        right={shown.length > (ctx.compact || ctx.config.theme.fx?.includes("hattaf") /* one review at a time */ ? 1 : ctx.config.theme.fx?.includes("khatwa") /* its cards are 240px or wider: on a tablet three do not fit (globals.css hides the arrows when they do) */ ? 2 : 3) && (
          <div className="flex gap-2">
            <button type="button" onClick={() => slide(-1)} aria-label={ctx.lang === "ar" ? "السابق" : "Previous"} className={arrow}>
              <span className="rotate-180">{icons.arrow}</span>
            </button>
            <button type="button" onClick={() => slide(1)} aria-label={ctx.lang === "ar" ? "التالي" : "Next"} className={arrow}>
              <span>{icons.arrow}</span>
            </button>
          </div>
        )}
      />
      <div ref={rail} className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {shown.map((r, i) => (
          <figure key={i} data-item={itemOf(r)} dir={/[؀-ۿ]/.test(r.text) ? "rtl" : "ltr"} className={`relative shrink-0 snap-start ${card} p-6 ${ctx.compact ? "w-[85%]" : "w-[calc((100%-2rem)/3)]"}`} style={surfaceInk(ctx, "#ffffff")}>
            <svg aria-hidden viewBox="0 0 32 32" className="h-9 w-9 fill-current opacity-30" style={{ color: "var(--sf-primarytext, var(--sf-primary))" }}>
              <path d="M10 8C6 9.500 4 13 4 17v7h9v-9H8c0-3 1.500-5 4-6L10 8Zm14 0c-4 1.500-6 5-6 9v7h9v-9h-5c0-3 1.500-5 4-6L24 8Z" />
            </svg>
            <blockquote className="mt-3 text-sm leading-relaxed text-sf-text/80"><Say>{r.text}</Say></blockquote>
            <div className="mt-4 flex gap-0.5" aria-label={`${r.stars} / 5`}>
              {[1, 2, 3, 4, 5].map((n) => (
                <svg key={n} viewBox="0 0 24 24" className="h-4 w-4" fill={n <= r.stars ? "#f5b301" : "#e5e7eb"} aria-hidden>
                  <path d="m12 3 2.600 5.400 5.900.8-4.300 4.100 1 5.800L12 16.300 6.800 19.100l1-5.800L3.500 9.200l5.900-.8L12 3Z" />
                </svg>
              ))}
            </div>
            <figcaption className="mt-3 flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-full text-sm font-extrabold" style={onTint(ctx, 14)}>
                {initialOf(r.name) || "?"}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold"><Say>{r.name}</Say></span>
                {r.city && <span className="block text-xs opacity-65"><Say>{r.city}</Say></span>}
              </span>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

/** A free-text block: a title and a few paragraphs the merchant writes himself. */
function TextBlock({ id, s, ctx }: { id: string; s: Extract<SectionConfig, { type: "text" }>["settings"]; ctx: Ctx }) {
  const title = inLang(s.title, ctx.lang);
  const body = inLang(s.body, ctx.lang);
  /* with no words at all the store skips it; the designer keeps both places, each with its faint hint, so it can still be clicked */
  const empty = !title?.trim() && !body?.trim();
  if (empty && !s.image?.trim() && !ctx.design) return null;
  const center = s.align === "center";
  /* a size or color the merchant chose for one part (otherwise the look's own) */
  const sz = (k: "title" | "body" | "eyebrow" | "button", def: number) => (s.sizes?.[k] ? scaled(s.sizes[k]!, ctx.compact) : def);
  /* (for a theme: where it reads on what the words sit on, else the automatic color, as on a cover or a banner) */
  const behind = useContext(CardBehind), ownBg = useOwn("bg"), themed = !!ctx.config.theme.fx?.length;
  const base = stopsOf(behind)[0] || hex(ctx.config.theme.background), fill = hex(ctx.config.theme.primary || ctx.data.color);
  const wordsOn = s.tint && base && fill ? mix(fill, base, 0.08) : behind || ctx.config.theme.background;
  /* the button: filled with the store color, but only words on the block in these; Hadiya's question strip draws it white */
  const plainButton = !!ctx.config.theme.fx?.some((x) => x === "layan" || x === "souq" || x === "bayti" || (x === "atyab" && id === "story") || (x === "farha" && (id === "band" || id === "promo")));
  const whiteButton = id === "ask" && !!ctx.config.theme.fx?.includes("hadiya");
  /* (Raqmi fills it with a color of its own in all but one block: his color for its words stays as he picked it) */
  const buttonOn = plainButton ? wordsOn : whiteButton ? "#ffffff" : ctx.config.theme.fx?.includes("raqmi") && id !== "numbers" ? "" : fill;
  /* its words when he picked no color, or one that does not read there */
  const buttonInk = s.colors?.button && plainButton ? "var(--sf-text)" : s.colors?.button && whiteButton ? inkFor(ctx, "#ffffff") : "var(--sf-on)";
  const col = (k: "title" | "body" | "eyebrow" | "button") => {
    const c = s.colors?.[k] || undefined;
    return c && themed && !readsOn(c, k === "button" ? buttonOn : wordsOn) ? undefined : c;
  };
  /* The statement: a small Latin line, a big title, a line of text, a button and a row of short promises, all in the middle */
  if (s.style === "statement") {
    const pick = (b?: { en: string; ar: string }) => inLang(b, ctx.lang);
    const eyebrow = pick(s.eyebrow);
    /* words with nowhere to go: no button (customers and the preview alike; the designer says so on the button) */
    const button = s.link?.trim() ? pick(s.button) : "";
    const trust = (s.trust ?? []).map(pick).filter(Boolean);
    /* square, as this look draws them, until he picks a shape for the buttons */
    const btn = `inline-flex min-h-[44px] items-center px-9 py-4 text-[15px] font-bold transition hover:opacity-90 ${ctx.config.theme.buttonShape && ctx.config.theme.buttonShape !== "auto" ? "rounded-[var(--sf-btn)]" : ""}`;
    const btnStyle = { background: "var(--sf-primary)", color: col("button") || buttonInk, fontSize: s.sizes?.button || undefined };
    return (
      <section className={ctx.compact ? "px-4 pt-16" : "px-8 pt-28"}>
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-[22px] text-center">
          {eyebrow && <Pick ctx={ctx} id={id} field="eyebrow"><p dir="auto" style={{ ...latinItalic, fontSize: sz("eyebrow", 22), color: col("eyebrow") || (ownBg || s.colors?.eyebrow ? "var(--sf-accenttext, var(--sf-accent))" : "var(--sf-accent)") , ...tx(s.styles?.eyebrow) }}>{eyebrow}</p></Pick>}
          {(title || empty) && <Pick ctx={ctx} id={id} field="title" block><h2 data-sf-big="" className="font-semibold leading-tight text-[var(--sf-title)]" style={{ fontFamily: "var(--sf-heading)", fontSize: sz("title", ctx.compact ? 34 : 56), color: col("title") , ...tx(s.styles?.title) }}><PicWords text={title ?? ""} ctx={ctx} /></h2></Pick>}
          {(body || empty) && <Pick ctx={ctx} id={id} field="body" block><p data-sub className="mx-auto max-w-[560px] text-lg font-light leading-[2] text-sf-text/80" style={{ fontSize: s.sizes?.body || undefined, color: col("body") , ...tx(s.styles?.body) }}><Say>{body}</Say></p></Pick>}
          {button && (
            <Pick ctx={ctx} id={id} field="button">
              {s.link?.trim() && !ctx.design ? <a {...linkProps(s.link, ctx)} className={btn} style={btnStyle}><Say>{button}</Say></a> : <span className={btn} style={btnStyle} onClick={designOpen(s.link, ctx)}><Say>{button}</Say></span>}
            </Pick>
          )}
          {trust.length > 0 && (
            <Pick ctx={ctx} id={id} field="trust">
              <ul className={`mt-2 flex flex-wrap items-center justify-center text-sm ${ctx.compact ? "gap-x-4 gap-y-2" : "gap-x-12 gap-y-3"}`} style={{ color: "var(--sf-accenttext, var(--sf-accent))" }}>
                {trust.map((x, i) => (
                  <Fragment key={i}>
                    {i > 0 && <li aria-hidden className="text-[10px] text-[var(--sf-primarytext,var(--sf-primary))]">◆</li>}
                    <li><Say>{x}</Say></li>
                  </Fragment>
                ))}
              </ul>
            </Pick>
          )}
        </div>
      </section>
    );
  }
  /* each text is aligned by its own buttons; a block saved with the old block-wide "center" keeps it for texts with none of their own */
  const own = (k: "title" | "body"): TextStyle => ({ ...s.styles?.[k], align: s.styles?.[k]?.align ?? (center ? "center" : undefined) });
  const aligns = [own("title").align, own("body").align];
  /* the column of text sits where its texts point: in the middle, at the far side, or (as usual) at the start */
  const rtl = ctx.lang === "ar";
  const far = rtl ? "left" : "right";
  /* a line long enough for pictures between its words, in either language: Arabic says the same in fewer words, and the two
     languages of a store look the same */
  const wordy = [s.title?.en, s.title?.ar].some((x) => (x ?? "").trim().split(/\s+/).length > 5);
  /* «عرض النص» "Full": across the whole block; else (as before) a narrow column of about 42rem */
  const narrow = s.width === "full" ? "" : "max-w-2xl";
  const box = aligns.includes("center") ? `mx-auto ${narrow}` : aligns.includes(far) ? `ms-auto ${narrow}` : narrow;
  /* «صورة بجانب النص»: a picture on one side and the words with their button on the other; on a phone the picture sits on top */
  const pic = s.image?.trim() ? s.image : "";
  /* Majlis, Masar and Layan: the small line above the title (the designer has its field for them) */
  const storyFx = !!ctx.config.theme.fx?.some((x) => x === "majlis" || x === "masar" || x === "layan");
  const ownEyebrow = storyFx ? inLang(s.eyebrow, ctx.lang).trim() : "";
  /* the button shows only when it has words and somewhere to lead (the designer says so on the button) */
  const button = s.link?.trim() ? inLang(s.button, ctx.lang).trim() : "";
  const btn = "mt-6 inline-flex min-h-[44px] items-center gap-2 px-7 py-3 text-[15px] font-bold transition hover:opacity-90";
  const btnStyle = { background: "var(--sf-primary)", color: col("button") || buttonInk, fontSize: s.sizes?.button || undefined, borderRadius: ctx.config.theme.buttonShape === "slight" ? "var(--sf-btn)" : "var(--sf-pill)" };
  return (
    <section className={section(ctx.compact)}>
      <div
        className={`rounded-[var(--sf-r)] ${s.tint ? "px-6 py-9 sm:px-12" : ""} ${pic ? `grid items-center ${ctx.compact ? "gap-6" : "grid-cols-2 gap-12"}` : ""}`}
        style={s.tint ? { background: "color-mix(in srgb, var(--sf-primary) 8%, var(--sf-bg))" } : undefined}
      >
        {pic && (
          <Pick ctx={ctx} id={id} field="image" block>
            <div className={`relative aspect-[4/3] overflow-hidden rounded-[var(--sf-r)] ${!ctx.compact && s.imageSide === "end" ? "order-last" : ""}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img {...pictureProps(pic, PIC_SIZES.half)} alt="" loading="lazy" className="h-full w-full object-cover" style={picFill(s.imagePos)} />
            </div>
          </Pick>
        )}
        <div data-sf-storywords={storyFx ? "" : undefined} className={pic ? "" : box}>
          {ownEyebrow && <Pick ctx={ctx} id={id} field="eyebrow" block><p data-sf-eyebrow="" className="mb-2" style={{ fontSize: sz("eyebrow", 16), color: col("eyebrow"), ...tx(s.styles?.eyebrow) }}><Say>{ownEyebrow}</Say></p></Pick>}
          {(title || empty) && (
            <Pick ctx={ctx} id={id} field="title" block>
              <h2 className={`font-extrabold tracking-tight text-[var(--sf-title)] ${ctx.compact ? "text-xl" : "text-2xl"}`} style={{ fontSize: s.sizes?.title ? sz("title", 24) : undefined, /* a size he chose keeps lines apart by that size (the class's fixed line height let a big title run over the text under it) */ lineHeight: s.sizes?.title ? 1.2 : undefined, color: col("title") , ...tx(own("title")) }}>{aligns.includes("center") && !pic && !body && wordy ? <PicWords text={title ?? ""} ctx={ctx} /> : <Say>{title}</Say>}</h2>
            </Pick>
          )}
          {(body || empty) && (
            <Pick ctx={ctx} id={id} field="body" block>
              <div data-sub className={`${title ? "mt-3" : ""} space-y-3 text-[15px] leading-relaxed text-sf-text/75`} style={{ fontSize: s.sizes?.body || undefined, color: col("body") , ...tx(own("body")) }}>
                {body.split("\n").filter((l) => l.trim()).map((l, i) => (
                  /* Anaqa: what he writes after a tick stands beside a round tick sign */
                  <p key={i}>{l.trim().startsWith("✓") && ctx.config.theme.fx?.includes("anaqa") ? l.split("✓").filter((x) => x.trim()).map((x, n) => <span key={n} data-sf-tick="">{x.trim()}</span>) : l}</p>
                ))}
              </div>
            </Pick>
          )}
          {/* Wishah: a wide search bar under the words, which opens the store's own search in the header */}
          {id === "model" && ctx.config.theme.fx?.includes("wishah") && (
            <button type="button" data-sf-modelsearch="" onClick={() => { if (ctx.design) return; const bar = document.querySelector<HTMLInputElement>('header[data-spot="header"] input[role="combobox"]'); if (bar) bar.focus(); else document.querySelector<HTMLElement>('header[data-spot="header"] [data-search-zone] button')?.click(); }}>
              <span>{ctx.config.texts.search?.[ctx.lang]?.trim() || (ctx.lang === "ar" ? "ابحث في المتجر" : "Search the store")}</span>
              <span aria-hidden>{icons.search}</span>
            </button>
          )}
          {button && (
            <div style={{ textAlign: own("body").align ?? undefined }}>
              <Pick ctx={ctx} id={id} field="button">
                {!ctx.design ? <a data-sf-button="" {...linkProps(s.link!, ctx)} className={btn} style={btnStyle}><Say>{button}</Say></a> : <span data-sf-button="" className={btn} style={btnStyle} onClick={designOpen(s.link, ctx)}><Say>{button}</Say></span>}
              </Pick>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function Featured({ s, ctx }: { s: Extract<SectionConfig, { type: "featured" }>["settings"]; ctx: Ctx }) {
  /* "view all": every product of the section, not only the count he set (it goes once they all show) */
  const [all, setAll] = useState(false);
  const items = featuredItems(s, ctx.data, all);
  const more = all ? false : featuredItems(s, ctx.data, true).length > items.length;
  if (!items.length) {
    if (!ctx.design) return null;
    return (
      <section className={section(ctx.compact)}>
        <Heading title={inLang(s.title, ctx.lang)} ctx={ctx} moreHole />
        <DesignEmpty ctx={ctx} add hint={s.source === "pinned" ? (ctx.lang === "ar" ? "ثبّت منتجاتك من صفحة المنتجات لتظهر هنا" : "Pin products on the Products page to show them here") : s.source === "picked" ? (ctx.lang === "ar" ? "اختر منتجات هذا القسم من إعداداته" : "Pick products for this section in its settings") : ctx.lang === "ar" ? "اختر منتجات هذا القسم من إعداداته، أو ثبّت منتجاتك من صفحة المنتجات" : "Pick products in this section's settings, or pin products on the Products page"} />
      </section>
    );
  }
  if (ctx.config.theme.fx?.includes("masar")) return <HeadRow title={inLang(s.title, ctx.lang)} look={s} columns={4} ctx={ctx} items={items} more={more || !!ctx.design} onMore={() => setAll(true)} />;
  return (
    <section className={section(ctx.compact)}>
      <Heading title={inLang(s.title, ctx.lang)} ctx={ctx} more={more || !!ctx.design} onMore={() => setAll(true)} />
      <Grid items={items} ctx={ctx} columns={4} look={s} />
    </section>
  );
}

/* the Deals block's box: the store color, 8% over the page (as its style draws it) */
const dealsBox = (ctx: Ctx, on?: string): string | undefined => {
  /* `on`: the background the merchant gave the block, for a theme (its CSS can leave the box out) */
  const own = stopsOf(on)[0];
  if (own && ctx.config.theme.fx?.includes("plainOffers")) return on;
  const bg = own ?? hex(ctx.config.theme.background), primary = hex(ctx.config.theme.primary || ctx.data.color);
  return bg && primary ? mix(primary, bg, 0.08) : undefined;
};

function Discounts({ s, ctx }: { s: Extract<SectionConfig, { type: "discounts" }>["settings"]; ctx: Ctx }) {
  /* "view all": every discounted product, not only the count he set (it goes once they all show) */
  const [all, setAll] = useState(false);
  const behind = useContext(CardBehind), ownBg = useOwn("bg");
  const items = discountItems(s, ctx.data, all);
  const more = all ? false : discountItems(s, ctx.data, true).length > items.length;
  if (!items.length) {
    if (!ctx.design) return null;
    return (
      <section className={section(ctx.compact)}>
        <Heading title={inLang(s.title, ctx.lang)} ctx={ctx} moreHole />
        <DesignEmpty ctx={ctx} add hint={ctx.lang === "ar" ? "المنتجات التي لها سعر مخفّض تظهر هنا" : "Products with a discounted price show here"} />
      </section>
    );
  }
  return (
    <section className={section(ctx.compact)}>
      <div data-sf-offers="" className="rounded-[var(--sf-r)] p-5" style={{ background: "color-mix(in srgb, var(--sf-primary) 8%, var(--sf-bg))" }}>
        <Heading title={inLang(s.title, ctx.lang)} ctx={ctx} more={more || !!ctx.design} onMore={() => setAll(true)} />
        <CardBehind.Provider value={dealsBox(ctx, ownBg ? behind : undefined)}>
          <Grid items={items} ctx={ctx} columns={4} look={s} />
        </CardBehind.Provider>
      </div>
    </section>
  );
}

/** A small product row: picture, name and price, the whole of it leading to the product */
function MiniRow({ p, ctx }: { p: StoreProduct; ctx: Ctx }) {
  const pl = priceLang(ctx.config.theme.prices, ctx.lang);
  const href = !ctx.design && ctx.openProduct && p.id > 0 ? ctx.hrefs?.product(p.id) : undefined;
  const body = (
    <>
      <span className="h-[72px] w-[72px] shrink-0 overflow-hidden rounded-[8px]"><ProductImage p={p} className="h-full w-full" sizes="72px" /></span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-base font-semibold leading-snug">{p.name}</span>
        {priceOf(p) > 0 && <span className="mt-1 flex items-baseline gap-2"><bdi className="font-bold tabular-nums text-[var(--sf-primarytext,var(--sf-primary))]">{jodText(priceOf(p), pl)}</bdi><OldPrice p={p} ctx={ctx} size={13} on="#ffffff" /></span>}
      </span>
    </>
  );
  const cls = "flex w-full items-center gap-4 rounded-[10px] bg-white p-3 text-start shadow-sm transition hover:shadow-md";
  return href ? <a href={href} onClick={(e) => inPlace(e, () => ctx.openProduct?.(p.id), true)} className={cls} style={surfaceInk(ctx, "#ffffff")}>{body}</a> : <button type="button" onClick={() => !ctx.design && ctx.openProduct?.(p.id)} className={cls} style={surfaceInk(ctx, "#ffffff")}>{body}</button>;
}

/** One of the lists set side by side (products.arrange "lists"): its name, two arrows and three small rows at a time */
function MiniList({ label, items, ctx }: { label: string; items: StoreProduct[]; ctx: Ctx }) {
  const [page, setPage] = useState(0);
  const pages = Math.ceil(items.length / 3), at = Math.min(page, pages - 1);
  const arrow = "grid h-10 w-10 place-items-center rounded-full border border-[var(--sf-primary)] text-[var(--sf-primarytext,var(--sf-primary))] transition disabled:opacity-35";
  return (
    <div className="min-w-0">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="text-lg font-bold text-[var(--sf-title)]"><Say>{label}</Say></h3>
        {pages > 1 && (
          <div className="flex gap-2">
            <button type="button" disabled={at === 0} onClick={(e) => { e.stopPropagation(); setPage(at - 1); }} aria-label={ctx.lang === "ar" ? "السابق" : "Previous"} className={arrow}><span className="rotate-180">{icons.arrow}</span></button>
            <button type="button" disabled={at >= pages - 1} onClick={(e) => { e.stopPropagation(); setPage(at + 1); }} aria-label={ctx.lang === "ar" ? "التالي" : "Next"} className={arrow}><span>{icons.arrow}</span></button>
          </div>
        )}
      </div>
      <div className="grid gap-3">{items.slice(at * 3, at * 3 + 3).map((p) => <MiniRow key={p.id} p={p} ctx={ctx} />)}</div>
    </div>
  );
}

/* how many more products "Show more" brings at a time, and how many each list shows by now (and which ones "View all"
   opened): kept while the page is open, so Back from a product finds the list as long as it was */
const MORE_STEP = 24;
const moreKept = new Map<string, number>();
/* a row that opens into rows draws its cards anew, and the browser would then hold on to the button under them and carry the
   page to the end of the list: it stays where it is while the list grows, so the first new products are in view */
const keepPlace = () => {
  const page = document.documentElement.style;
  page.setProperty("overflow-anchor", "none");
  setTimeout(() => page.removeProperty("overflow-anchor"), 400);
};

function Products({ s, ctx, id }: { s: Extract<SectionConfig, { type: "products" }>["settings"]; ctx: Ctx; id: string }) {
  const c = copy[ctx.lang];
  /* the row of category buttons above the grid was taken out (showFilters is still kept in saved designs, unused) */
  /* Which products it holds: the ones he picked (in his order), the ones in his chosen categories, or all.
     A choice that matches nothing (a category emptied, every picked product deleted) shows all his products:
     this grid is where the store's links lead, so it never goes empty. A search shows its own results in place of the
     home page (SearchResults), so this grid never changes with it. */
  /* «تبويبات» / "Tabs": more lists of the same block, each with its own name and products; the visitor switches between them.
     Only the lists named in the visitor's language become tabs, and only when there are two or more (one alone: no tab row) */
  const [tabAt, setTabAt] = useState(0);
  const lists = [{ label: s.tabName, source: s.source, categories: s.categories, productIds: s.productIds }, ...(s.tabs ?? [])];
  const named = lists.filter((x) => inLang(x.label, ctx.lang).trim());
  const tabbed = named.length >= 2;
  const cur = tabbed ? named[Math.min(tabAt, named.length - 1)] : lists[0];
  const cats = (cur.categories ?? []).filter((x) => x.trim());
  /* the one rule (categories.ts chosenProducts) the categories window's delete warning reads too */
  const chosen = chosenProducts(cur, ctx.data.products, ctx.data.catList);
  /* "categories" with none left (his categories window deleted the last one, which it warned of first, or none picked
     yet) is still his choice: the designer says customers see all the products, never silently */
  const narrowed = cur.source === "picked" || cur.source === "categories";
  const all = chosen?.length ? chosen : ctx.data.products;
  /* He chose how many products the section holds; they sit in one row that slides when there are more than fit */
  /* Masar and Hattaf: "view all" beside the title shows every product of the list in place */
  const [open, setOpen] = useState(() => !ctx.design && moreKept.has(`${id}:all`));
  const openAll = () => {
    moreKept.set(`${id}:all`, 1);
    setOpen(true);
  };
  const canOpen = !!s.limit && all.length > s.limit && !!ctx.config.theme.fx?.some((x) => x === "masar" || x === "hattaf" || x === "mawja" || x === "bayti" || x === "souq" || x === "zayy");
  /* the store's main list, where every "View all" and "Shop now" leads: "Show more" under it brings the rest, so a store
     with more products than the theme shows never hides any of them */
  const main = !!s.limit && id === ctx.shop;
  const listKey = `${id}:${tabbed ? Math.min(tabAt, named.length - 1) : 0}`;
  const [added, setAdded] = useState<Record<string, number>>(() => Object.fromEntries(ctx.design ? [] : moreKept));
  const items = s.limit && !(canOpen && open) ? all.slice(0, s.limit + (main ? added[listKey] ?? 0 : 0)) : all;
  /* once he asked for more, a sliding row opens into rows: what came is in view, not off the row's end */
  const longer = (canOpen && open) || (main && !!added[listKey]);
  const look = longer ? { ...s, arrange: "rows" as const } : s;
  const grid = useRef<HTMLDivElement>(null);
  const showMore = () => {
    const from = items.length;
    keepPlace();
    const n = (added[listKey] ?? 0) + MORE_STEP;
    moreKept.set(listKey, n);
    setAdded((x) => ({ ...x, [listKey]: n }));
    /* the keyboard goes on from the first product that came */
    requestAnimationFrame(() => grid.current?.querySelectorAll("article")[from]?.querySelector<HTMLElement>("a, button")?.focus({ preventScroll: true }));
  };
  const cols = rowCols(ctx, s, s.columns);
  const railCtl = useRail(items.length, cols, ctx, !!s.edge);
  /* in the designer only: why the grid shows something else than his choice */
  const note = !ctx.design || !narrowed || !ctx.data.products.length ? "" : ctx.data.isDemo
    ? (ctx.lang === "ar" ? "تظهر منتجات تجريبية الآن، واختيارك للمنتجات ينطبق على منتجاتك الحقيقية." : "Sample products are showing now. Your choice of products applies to your real products.")
    : cur.source === "categories" && !cats.length
      ? (ctx.lang === "ar" ? "لا تصنيف مختار هنا، فيرى العملاء كل منتجاتك. اختر تصنيفًا من إعدادات هذا القسم." : "No category is chosen here, so customers see all your products. Choose one in this section's settings.")
    : !chosen?.length
      ? (ctx.lang === "ar" ? "لا يطابق اختيارك أي منتج، فيرى العملاء كل منتجاتك. غيّر الاختيار من إعدادات هذا القسم." : "Your choice matches no product, so customers see all your products. Change it in this section's settings.")
      : "";

  /* its named lists side by side; a list with no products of its own shows the store's products, as a tab does */
  if (s.arrange === "lists" && tabbed && ctx.data.products.length)
    return (
      <section className={section(ctx.compact)}>
        <Heading title={inLang(s.title, ctx.lang)} ctx={ctx} />
        <div className={ctx.compact ? "grid gap-10" : "grid gap-8"} style={ctx.compact ? undefined : { gridTemplateColumns: `repeat(${Math.min(named.length, 3)}, minmax(0, 1fr))` }}>
          {named.slice(0, 3).map((x, n) => {
            const mine = chosenProducts(x, ctx.data.products, ctx.data.catList);
            return <MiniList key={n} label={inLang(x.label, ctx.lang)} items={(mine?.length ? mine : ctx.data.products).slice(0, s.limit || 9)} ctx={ctx} />;
          })}
        </div>
      </section>
    );

  return (
    <section className={section(ctx.compact)}>
      <Heading title={inLang(s.title, ctx.lang)} ctx={ctx} more={canOpen && (!open || !!ctx.design)} onMore={canOpen ? openAll : undefined} right={items.length > cols && look.arrange !== "rows" ? railCtl.arrows : null} />
      {tabbed && (
        <div role="tablist" data-sf-tabs="" className={`-mt-1 mb-5 flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${ctx.compact ? "" : "flex-wrap"}`}>
          {named.map((x, n) => {
            const on = n === Math.min(tabAt, named.length - 1);
            return (
              <button
                key={n}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={(e) => {
                  e.stopPropagation();
                  setTabAt(n);
                }}
                className="min-h-[40px] shrink-0 whitespace-nowrap border-2 px-5 text-sm font-bold transition"
                style={{ borderRadius: "var(--sf-pill)", borderColor: on ? "var(--sf-primary)" : "color-mix(in srgb, var(--sf-text) 18%, transparent)", background: on ? "var(--sf-primary)" : "transparent", color: on ? "var(--sf-on)" : "var(--sf-text)" }}
              >
                <Say>{inLang(x.label, ctx.lang)}</Say>
              </button>
            );
          })}
        </div>
      )}
      {note && (
        <p className="mb-4 rounded-xl border-2 border-dashed px-4 py-3 text-center text-sm font-semibold text-[var(--sf-primarytext,var(--sf-primary))]" style={{ borderColor: "color-mix(in srgb, var(--sf-primary) 35%, transparent)" }}>
          {note}
        </p>
      )}

      {items.length ? (
        <div ref={grid} data-sf-list="">
          <Grid items={items} ctx={ctx} columns={s.columns} rail={railCtl} look={look} />
          {main && items.length < all.length && (
            <div data-sf-more="" className="mt-8 text-center">
              <p className="mb-3 text-sm text-sf-text/70">{ctx.lang === "ar" ? `${items.length} من ${all.length} منتجًا` : `${items.length} of ${all.length} products`}</p>
              <button type="button" onClick={(e) => { if (ctx.design) return; e.stopPropagation(); showMore(); }} className="inline-flex min-h-[48px] items-center justify-center rounded-[var(--sf-btn)] border-2 border-[var(--sf-text)] px-8 text-base font-bold text-[var(--sf-text)] transition hover:bg-[var(--sf-text)] hover:text-[var(--sf-bg,#fff)]">
                {ctx.lang === "ar" ? "عرض المزيد" : "Show more"}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid place-items-center py-16 text-center">
          <span className="grid h-24 w-24 place-items-center rounded-full" style={onTint(ctx, 9)}>
            <svg viewBox="0 0 24 24" className="h-10 w-10" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M5 8h14l-1 12H6L5 8Z" />
              <path d="M9 8V6a3 3 0 0 1 6 0v2" />
            </svg>
          </span>
          {ctx.owner ? (
            /* In the designer the dashboard opens in a new tab, so unsaved design changes are not lost */
            <a
              href="/products"
              target={ctx.design ? "_blank" : undefined}
              rel="noreferrer"
              onClick={(e) => ctx.design && e.stopPropagation()}
              className="mt-5 inline-flex items-center gap-2 rounded-[var(--sf-btn)] bg-[var(--sf-primary)] px-6 py-3 text-sm font-extrabold text-[var(--sf-on)] shadow-md transition hover:-translate-y-0.5"
            >
              {icons.plus}
              {c.addHere}
            </a>
          ) : (
            <p className="mt-4 text-sm font-semibold text-sf-text/60">{ctx.config.texts.noProducts[ctx.lang] || c.noProducts}</p>
          )}
          <SampleButton ctx={ctx} />
        </div>
      )}
    </section>
  );
}

/* ---------------- Search results: in place of the home page while the customer searches ---------------- */

/** What a search found, at the top of the store in place of its home page: a title with the search, how many products,
    every product found in a grid, and a way to clear it (the home page comes back as it was). */
export function SearchResults({ query, items, ctx, onClear, tools, perRow }: { query: string; items: StoreProduct[]; ctx: Ctx; onClear: () => void; tools?: CategoryPageConfig; perRow?: PerRow }) {
  const t = searchCopy[ctx.lang];
  const q = query.trim();
  /* nothing found: the merchant's own words (the designer's search page), else the store's */
  const none = ownWords(ctx, "searchNone") || t.none(q);
  const clearBtn = "inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-primary)]";
  return (
    <section data-search-results aria-label={t.results(q)} className={section(ctx.compact)}>
      <Heading title={t.results(q)} ctx={ctx} />
      <div className="-mt-2 mb-5 flex flex-wrap items-center justify-between gap-3">
        {/* read out as he types: how many he found, or that nothing matches */}
        {/* with results, the count is the filters' line below («2 من 9» while they narrow them) */}
        {items.length ? <span /> : <p role="status" className="sr-only">{none}</p>}
        {items.length > 0 && (
          <button type="button" onClick={onClear} className={`${clearBtn} ring-1 ring-black/[0.12] hover:ring-black/30`}>
            {icons.close}
            {t.clear}
          </button>
        )}
      </div>
      {items.length ? (
        /* the same filters and sorting as a category page (ShopFilters.tsx); one or two results sit in the middle of the
           row, like every short row of cards */
        <ShopTools key={ctx.lang} items={items} lang={ctx.lang} compact={ctx.compact} pageCat={null} cfg={tools} keepAs={ctx.design ? undefined : `q:${ctx.lang}:${q}`} perRow={perRow} catOrder={ctx.data.categories} priceLanguage={priceLang(ctx.config.theme.prices, ctx.lang)}>
          {(shown, n) => (
            <div {...shopRows(categoryPageOf(tools).rows, shown.length, n, ctx.compact)}>
              {shown.map((p) => (
                <ProductCard key={p.id} p={p} ctx={ctx} cols={n} />
              ))}
            </div>
          )}
        </ShopTools>
      ) : (
        <div className="grid place-items-center py-14 text-center">
          <span className="grid h-24 w-24 place-items-center rounded-full" style={onTint(ctx, 9)}>
            <span className="scale-[1.8]">{icons.search}</span>
          </span>
          <p aria-hidden className="mt-5 max-w-md text-base font-bold [overflow-wrap:anywhere]">{none}</p>
          <button type="button" onClick={onClear} className={`${clearBtn} mt-5 bg-[var(--sf-primary)] px-6 text-[var(--sf-on)] shadow-md hover:-translate-y-0.5`}>
            {t.clear}
          </button>
        </div>
      )}
    </section>
  );
}

/** The products a row of the category pages and the search results holds: the store's product grid's «عدد المنتجات في
    الصف» (the block "products", else the first product block on the home page), on a computer and on a phone */
export type PerRow = { columns: number; phone: number };
export function gridPerRow(sections: SectionConfig[]): PerRow | undefined {
  const all = sections.filter((s): s is Extract<SectionConfig, { type: "products" }> => s.type === "products" && s.visible);
  const grid = all.find((s) => s.id === "products") ?? all[0];
  if (!grid) return undefined;
  const c = Number(grid.settings.columns);
  const p = Number(grid.settings.phoneColumns);
  return { columns: c >= 2 && c <= 6 ? c : 4, phone: p >= 1 && p <= 3 ? p : 2 };
}

/* The products of a category page or of the search: a short row in the middle (cardRows), or from the start when the
   merchant chose so (Category page in the designer) */
const shopRows = (rows: "center" | "start", count: number, cols: number, compact: boolean) => {
  const gap = compact ? 12 : 20;
  return rows === "start" ? { className: "grid", style: { gap, gridTemplateColumns: cardCols(cols, gap, compact) } as React.CSSProperties } : cardRows(count, cols, gap, compact);
};

/** A category of the store on its own page (its address: ?category=<name>): the way back to the store, the category's
    name as the heading, how many products it has, and its products (every product in it, in the store's order), with
    the shopper's filters and sorting the merchant turned on (ShopFilters.tsx; `tools`: the design's categoryPage). */
export function CategoryPage({ name, items, ctx, onBack, tools, perRow }: { name: string; items: StoreProduct[]; ctx: Ctx; onBack: () => void; tools?: CategoryPageConfig; perRow?: PerRow }) {
  const cp = categoryPageOf(tools);
  return (
    <section data-category-page aria-label={name} className={section(ctx.compact)}>
      <button type="button" onClick={onBack} className="mb-6 inline-flex min-h-[44px] items-center gap-2 text-sm font-bold text-[var(--sf-accenttext,var(--sf-accent))] hover:underline">
        <span className="rotate-180">{icons.arrow}</span>
        {ownWords(ctx, "back") || (ctx.lang === "ar" ? "العودة إلى المتجر" : "Back to the store")}
      </button>
      {/* the page's own title: the one heading of the first level on it */}
      {/* its size and place as he set them (Category page in the designer), else the theme's; smaller on a phone */}
      {/* a big size never splits a word on a narrow screen: it shrinks to the store's width first (--sf-w,
          StorefrontTheme.tsx storeWidthVars), and only a word too long even then breaks */}
      <h1 className={`mb-2 font-extrabold leading-tight text-[var(--sf-title)] [overflow-wrap:break-word] ${cp.titleSize ? "" : ctx.compact ? "text-3xl" : "text-5xl"} ${cp.titleAlign === "center" ? "text-center" : ""}`} style={{ fontFamily: "var(--sf-heading)", ...(cp.titleSize ? { fontSize: `min(${scaled(cp.titleSize, ctx.compact)}px, calc(var(--sf-w, 100vw) * 0.12))` } : {}) }}>
        <bdi>{name}</bdi>
      </h1>
      {items.length ? (
        /* a new category (or language) starts with nothing picked */
        <ShopTools key={`${name}|${ctx.lang}`} items={items} lang={ctx.lang} compact={ctx.compact} pageCat={name} cfg={tools} keepAs={ctx.design ? undefined : `cat:${ctx.lang}:${name}`} perRow={perRow} catOrder={ctx.data.categories} priceLanguage={priceLang(ctx.config.theme.prices, ctx.lang)}>
          {(shown, cols) => (
            <div {...shopRows(cp.rows, shown.length, cols, ctx.compact)}>
              {shown.map((p) => (
                <ProductCard key={p.id} p={p} ctx={ctx} cols={cols} />
              ))}
            </div>
          )}
        </ShopTools>
      ) : (
        <p className="mb-6 text-sm font-semibold text-sf-text/65">{ownWords(ctx, "catEmpty") || (ctx.lang === "ar" ? "لا توجد منتجات في هذا التصنيف حاليًا." : "There are no products in this category right now.")}</p>
      )}
    </section>
  );
}

/* ---------------- Notes ribbon: a dark strip of short words ---------------- */

/* The words strip: the words slide across in one line, over and over (stopping while the mouse is over it), the way the add
   list promises; or they stand still, wrapping onto more lines if needed. Its size is his (big words for a bold band). */
const RIBBON_SIZE = 18;
function Ribbon({ s, ctx }: { s: Extract<SectionConfig, { type: "ribbon" }>["settings"]; ctx: Ctx }) {
  const words = ribbonWords(s.items ?? [], ctx.lang, ctx.sells);
  const [still, setStill] = useState(false);
  useEffect(() => {
    const q = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setStill(q.matches);
    on();
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  if (!words.length) {
    if (!ctx.design) return null;
    return (
      <section className={section(ctx.compact)}>
        <div className="grid h-16 place-items-center rounded-[var(--sf-r)] border-2 border-dashed border-sf-primary/40 text-sm font-semibold text-[var(--sf-primarytext,var(--sf-primary))]">
          {ctx.lang === "ar" ? "شريط الكلمات: أضف كلمات من القائمة الجانبية" : "Words strip: add words from the side panel"}
        </div>
      </section>
    );
  }
  const own = s.size ?? RIBBON_SIZE;
  /* a phone shows big words a little smaller, like the other big titles */
  const size = ctx.compact ? (own > 24 ? Math.round(own * 0.6) : Math.max(13, own - 3)) : own;
  const pad = ctx.compact ? "px-4 py-3" : size > 40 ? "px-8 py-7" : "px-8 py-5";
  const moving = s.motion !== "still" && !still;
  /* his words color where it reads on the band (or on the page, with no band color), else the page text's rule picks one */
  const color = s.color && isGradient(s.background) ? s.color : legibleOn(s.color || (s.background ? onColor(fillColors(s.background)[0] ?? s.background) : ctx.config.theme.text || "#1c1a17"), s.background || ctx.config.theme.background, inkFor(ctx, s.background || ctx.config.theme.background));
  const look: React.CSSProperties = { fontFamily: "var(--sf-heading)", fontSize: size, lineHeight: 1.25 };
  /* Majlis, and a white strip with theme.fx wordPics: a word that is the name of a category has the photo of one of its products beside it */
  const catPics = ctx.config.theme.fx?.includes("majlis") || (ctx.config.theme.fx?.includes("wordPics") && (!s.background || /^#fff(fff)?$/i.test(s.background))) ? new Map(categoryTiles(ctx.data).map((t) => [(t.label?.[ctx.lang] ?? "").trim(), t.image])) : undefined;
  if (moving) {
    const chars = words.reduce((n, w) => n + w.length + 3, 0);
    const pace = { slow: 1.6, normal: 1, fast: 0.6 }[s.speed ?? "normal"];
    /* the copies it starts with (Marquee adds what a wider screen needs). Big words take longer, so they pass at the same
       pace as small ones */
    const reps = Math.max(2, Math.ceil(60 / Math.max(1, chars)));
    const ar = ctx.lang === "ar";
    return (
      <section style={{ ...bleed(), background: s.background, color }}>
        {/* it reads in the store's direction (word 1 then word 2 from the right in Arabic) */}
        <Marquee base={reps} seconds={Math.round(Math.max(14, chars * reps * 0.45 * Math.max(1, size / RIBBON_SIZE)) * pace)} rtl={ar} dir={ar ? "rtl" : "ltr"} ribbon={!!catPics || !!ctx.config.theme.fx?.includes("khatwa")} className={`tracking-[0.06em] ${ctx.compact ? "py-3" : size > 40 ? "py-7" : "py-5"}`} style={look}>
          {() => words.map((w, i) => (
            <span key={i} className="flex items-center whitespace-nowrap">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {catPics?.has(w.trim()) && <img data-sf-ribbonpic="" {...pictureProps(catPics.get(w.trim())!, PIC_SIZES.small)} alt="" />}
              <span className="px-[0.75em]"><Say>{w}</Say></span>
              <span aria-hidden className="opacity-50">✦</span>
            </span>
          ))}
        </Marquee>
      </section>
    );
  }
  return (
    <section style={{ ...bleed(), background: s.background, color }}>
      <div data-sf-ribbon={catPics || ctx.config.theme.fx?.includes("khatwa") ? "" : undefined} className={`flex flex-wrap items-center justify-center gap-x-6 gap-y-2 tracking-[0.06em] ${pad}`} style={look}>
        {words.map((w, i) => (
          <Fragment key={i}>
            {i > 0 && <span aria-hidden className="opacity-50">✦</span>}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <span>{catPics?.has(w.trim()) && <img data-sf-ribbonpic="" {...pictureProps(catPics.get(w.trim())!, PIC_SIZES.small)} alt="" />}<Say>{w}</Say></span>
          </Fragment>
        ))}
      </div>
    </section>
  );
}

/* ---------------- Chips: colored quick links, each a little tilted ---------------- */

function Chips({ id, s, ctx }: { id: string; s: Extract<SectionConfig, { type: "chips" }>["settings"]; ctx: Ctx }) {
  /* The button being pulled (only in the designer): it follows the mouse, and the others make room as it passes over them */
  const refs = useRef<(HTMLAnchorElement | null)[]>([]);
  const grab = useRef<{ cur: number; x: number; y: number; moved: boolean } | null>(null);
  const justDragged = useRef(false);
  const [dragI, setDragI] = useState<number | null>(null);
  const [off, setOff] = useState({ x: 0, y: 0 });
  const canDrag = !!ctx.design?.reorderChips;
  /* a chip shows with words and somewhere to go (customers and the preview alike; the designer says so on the chip); `at`
     is its place in his list, so dragging one in the preview moves the right one */
  const items = (s.items ?? []).map((x, at) => ({ ...x, at })).filter((x) => inLang(x.label, ctx.lang).trim() && x.link?.trim());
  if (!items.length) {
    if (!ctx.design) return null;
    return (
      <section className={section(ctx.compact)}>
        <div className="grid h-16 place-items-center rounded-[var(--sf-r)] border-2 border-dashed border-sf-primary/40 text-sm font-semibold text-[var(--sf-primarytext,var(--sf-primary))]">
          {ctx.lang === "ar" ? "أزرار ملوّنة: أضف أزرارًا من القائمة الجانبية" : "Colored buttons: add buttons from the side panel"}
        </div>
      </section>
    );
  }
  const tilt = s.tilt === false ? [0] : [-2, 1.5, -1, 2, -1.5, 1];
  const align = { start: "justify-start", center: "justify-center", end: "justify-end" }[s.align ?? "center"];
  const size = {
    sm: ctx.compact ? "px-4 py-1.5 text-xs" : "px-5 py-2 text-sm",
    md: ctx.compact ? "px-5 py-2 text-sm" : "px-7 py-3 text-base",
    lg: ctx.compact ? "px-6 py-2.5 text-base" : "px-9 py-4 text-xl",
  }[s.size ?? "md"];
  /* A chip leads where he chose by the rules of every other link of the store (linkProps: a category, a product, a page,
     a part of the page or an address, and what is gone leads to all the products). No labels: its words never pick a
     category for it (decision #21: the chosen link always wins). In the designer a click only selects it (Ctrl/Cmd+click
     opens a page it leads to), and a click that ends a drag goes nowhere. */
  const lead = (link: string) => {
    const lp = ctx.design ? { href: "#" } : linkProps(link, ctx);
    return {
      ...lp,
      onClick: (e: React.MouseEvent) => {
        if (justDragged.current) { e.preventDefault(); justDragged.current = false; return; }
        if (ctx.design) {
          e.preventDefault();
          const to = pageOf(link);
          if (to !== null && (e.ctrlKey || e.metaKey)) ctx.design.openPage?.(to);
          return;
        }
        if ("onClick" in lp) lp.onClick?.(e);
      },
    };
  };
  return (
    <section className={section(ctx.compact)}>
      <div className={`flex flex-wrap items-center gap-3 ${align}`}>
        {items.map((x, i) => (
          <a
            key={i}
            {...lead(x.link)}
            ref={(el) => { refs.current[i] = el; }}
            onDragStart={(e) => e.preventDefault()}
            /* dragged to another place in its row, never moved freely (that left it lying on top of another button) */
            data-reorder=""
            onPointerDown={(e) => {
              if (!canDrag || e.button !== 0) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              grab.current = { cur: i, x: e.clientX, y: e.clientY, moved: false };
            }}
            onPointerMove={(e) => {
              const g = grab.current;
              const el = g && refs.current[g.cur];
              if (!g || !el) return;
              const dx = e.clientX - g.x;
              const dy = e.clientY - g.y;
              if (!g.moved && Math.hypot(dx, dy) < 5) return;
              g.moved = true;
              /* the store may be shown smaller than it is: the move is in the store's own pixels */
              const scale = el.getBoundingClientRect().width / el.offsetWidth || 1;
              setDragI(g.cur);
              setOff({ x: dx / scale, y: dy / scale });
              const over = refs.current.findIndex((r, j) => {
                if (j === g.cur || !r) return false;
                const b = r.getBoundingClientRect();
                return e.clientX >= b.left && e.clientX <= b.right && e.clientY >= b.top && e.clientY <= b.bottom;
              });
              if (over >= 0) {
                ctx.design?.reorderChips?.(id, items[g.cur].at, items[over].at);
                g.cur = over;
                g.x = e.clientX;
                g.y = e.clientY;
                setDragI(over);
                setOff({ x: 0, y: 0 });
              }
            }}
            onPointerUp={() => {
              if (grab.current?.moved) justDragged.current = true;
              grab.current = null;
              setDragI(null);
              setOff({ x: 0, y: 0 });
            }}
            onPointerCancel={() => {
              grab.current = null;
              setDragI(null);
              setOff({ x: 0, y: 0 });
            }}
            className={`border-2 border-[var(--sf-text)] font-bold text-[var(--sf-text)] ${dragI === i ? "" : "transition hover:-translate-y-0.5"} ${size} ${canDrag ? "touch-none select-none cursor-grab active:cursor-grabbing" : ""}`}
            /* the chip's words (and border) in the page text color where it reads on the chip's color, else the rule picks one */
            style={{ borderRadius: "var(--sf-pill)", background: x.color, ...surfaceInk(ctx, x.color || ctx.config.theme.background), ...(stopsOf(x.color || ctx.config.theme.background).length ? { borderColor: inkFor(ctx, x.color || ctx.config.theme.background) } : {}), transform: dragI === i ? `translate(${off.x}px, ${off.y}px) rotate(${tilt[i % tilt.length]}deg) scale(1.06)` : `rotate(${tilt[i % tilt.length]}deg)`, zIndex: dragI === i ? 30 : undefined, boxShadow: dragI === i ? "0 10px 24px rgba(0,0,0,0.25)" : undefined, position: dragI === i ? "relative" : undefined }}
          >
            <Say>{inLang(x.label, ctx.lang)}</Say>
          </a>
        ))}
      </div>
    </section>
  );
}

/* ---------------- Rows that open and close: questions and answers, a product's details ----------------
   «صفوف تُفتح وتُغلق» / "Rows that open and close". Each row is a heading the shopper presses to open its text (a real
   <details>, so it works with the keyboard and screen readers). Only the visitor's language: a row shows when its heading
   and its text are both written in it. In the designer a row he has not finished shows faded with a note. */
const faqWords = {
  en: { row: "Write a heading and its text in this element's settings", hidden: "Customers don't see this row until it has a heading and a text" },
  ar: { row: "اكتب عنوانًا ونصه في إعدادات هذا العنصر", hidden: "لا يرى العملاء هذا الصف حتى يكون له عنوان ونص" },
};

function FaqBlock({ id, s, ctx }: { id: string; s: Extract<SectionConfig, { type: "faq" }>["settings"]; ctx: Ctx }) {
  const l = ctx.lang;
  const lookStyle = useTitleLook(ctx);
  const title = inLang(s.title, l);
  const rows = (s.items ?? []).map((r) => ({ q: inLang(r.q, l), a: inLang(r.a, l) }));
  const shown = ctx.design ? rows : rows.filter((r) => r.q && r.a);
  if (!shown.length) return null;
  return (
    <section className={section(ctx.compact)}>
      <div className="mx-auto max-w-3xl">
        {title && (
          <>
            <TitleLine at="eyebrow" ctx={ctx} />
            <Pick ctx={ctx} id={id} field="title" block>
              <h2 className="mb-4 text-center font-extrabold leading-tight" style={lookStyle(30)}><Say>{title}</Say></h2>
            </Pick>
            <TitleLine at="sub" ctx={ctx} />
          </>
        )}
        <div data-sf-faq="" className="border-t border-sf-text/15">
          {shown.map((r, i) => {
            const done = !!(r.q && r.a);
            return (
              <details key={i} open={(s.firstOpen && i === 0) || undefined} className={`group border-b border-sf-text/15 ${done ? "" : "opacity-50"}`}>
                <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-4 py-3 text-start font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-text)] [&::-webkit-details-marker]:hidden">
                  <span><Say>{r.q || faqWords[l].row}</Say></span>
                  <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 transition-transform group-open:rotate-45 motion-reduce:transition-none" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
                </summary>
                <div className="whitespace-pre-line pb-4 text-sm leading-relaxed opacity-80">
                  <Say>{r.a || faqWords[l].row}</Say>
                  {!done && ctx.design && <p className="mt-2 text-xs font-semibold">{faqWords[l].hidden}</p>}
                </div>
              </details>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ---------------- Video: a YouTube or Vimeo video from its link ----------------
   «فيديو» / "Video" (storefront/video.ts). It plays by itself, muted and on a loop (quiet), or when the visitor presses
   play. A link the store can't play shows nothing to customers; the designer shows an empty frame that says so. In the
   designer the player does not take the clicks, so the block can still be picked. */
const videoWords = {
  en: { none: "Paste a YouTube or Vimeo link in this element's settings", title: "Video" },
  ar: { none: "الصق رابط فيديو من يوتيوب أو فيميو في إعدادات هذا العنصر", title: "فيديو" },
};

function VideoBlock({ id, s, ctx }: { id: string; s: Extract<SectionConfig, { type: "video" }>["settings"]; ctx: Ctx }) {
  const l = ctx.lang;
  const lookStyle = useTitleLook(ctx);
  const v = videoOf(s.link);
  /* his words in the page's language only (empty: none) */
  const title = inLang(s.title, l).trim();
  const text = inLang(s.text, l).trim();
  if (!v && !ctx.design) return null;
  const ratio = s.ratio === "tall" ? "9 / 16" : s.ratio === "standard" ? "4 / 3" : "16 / 9";
  return (
    <section className={section(ctx.compact)}>
      {(title || (ctx.design && !text)) && (
        <>
          {title && <TitleLine at="eyebrow" ctx={ctx} />}
          <Pick ctx={ctx} id={id} field="title" block>
            <h2 className="mb-2 text-center font-extrabold leading-tight" style={lookStyle(30)}><Say>{title}</Say></h2>
          </Pick>
          {title && <TitleLine at="sub" ctx={ctx} />}
        </>
      )}
      {text && (
        <Pick ctx={ctx} id={id} field="text" block>
          <p data-sub className="mx-auto mb-4 max-w-2xl whitespace-pre-line text-center text-sm opacity-75"><Say>{text}</Say></p>
        </Pick>
      )}
      <div className={`relative mx-auto w-full overflow-hidden rounded-[var(--sf-r2)] bg-sf-text/[0.06] ${s.ratio === "tall" ? "max-w-sm" : ""}`} style={{ aspectRatio: ratio }}>
        {v ? (
          <iframe
            key={`${v.site}:${v.id}:${s.quiet ? 1 : 0}`}
            src={videoEmbed(v, !!s.quiet)}
            title={title || videoWords[l].title}
            loading="lazy"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            className={`absolute inset-0 h-full w-full border-0 ${ctx.design ? "pointer-events-none" : ""}`}
          />
        ) : (
          <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm font-semibold opacity-60">
            <span className="inline-flex flex-col items-center gap-2">
              <svg viewBox="0 0 24 24" className="h-9 w-9" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m10 9 5 3-5 3z" /></svg>
              {videoWords[l].none}
            </span>
          </div>
        )}
      </div>
    </section>
  );
}


/* the room between the outline and the edge of what it marks, so the edge of his banner still shows */
const SEL_GAP = 10;

/** A whole section in the designer: a purple outline and its name appear on hover (a click selects it: Movers). They are
    drawn over the section, beside it in its block and not around it, so the block holds the section itself as on the live
    store (the themes' rules look there).
    The outline hugs what is seen of the section: its card when the section is only padding around one (the hero
    banner), or the whole band when the section paints its own background. */
function SelFrame({ on, name }: { on: boolean; name: string }) {
  const ring = useRef<HTMLSpanElement>(null);
  const [box, setBox] = useState<{ top: number; left: number; width: number; height: number; radius?: string; end: number; rtl: boolean } | null>(null);
  useEffect(() => {
    const el = ring.current?.parentElement;
    if (!el) return;
    const fit = () => {
      const sec = el.querySelector(":scope > section") as HTMLElement | null;
      if (!sec) return setBox(null);
      const cs = getComputedStyle(sec);
      const painted = cs.backgroundImage !== "none" || !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(cs.backgroundColor);
      const px = (v: string) => parseFloat(v) || 0;
      const [t, r, b, l] = painted ? [0, 0, 0, 0] : [px(cs.paddingTop), px(cs.paddingRight), px(cs.paddingBottom), px(cs.paddingLeft)];
      const card = !painted && sec.children.length === 1 ? getComputedStyle(sec.children[0]).borderTopLeftRadius : "";
      /* offsets, not screen sizes: the preview may be shown smaller than it is. a little room around what is seen, but never past the
         store's sides, which cut off what goes past them (above and below it is drawn over the next section) */
      const W = el.offsetWidth;
      const x0 = Math.max(4, sec.offsetLeft + l - SEL_GAP), x1 = Math.min(W - 4, sec.offsetLeft + sec.offsetWidth - r + SEL_GAP);
      const y0 = sec.offsetTop + t - SEL_GAP, y1 = sec.offsetTop + sec.offsetHeight - b + SEL_GAP;
      if (x1 - x0 < 20 || y1 - y0 < 20) return setBox(null);
      const roomy = x0 === sec.offsetLeft + l - SEL_GAP;
      setBox({ top: y0, left: x0, width: x1 - x0, height: y1 - y0, end: W - x1, radius: roomy && px(card) ? `calc(${card} + ${SEL_GAP}px)` : undefined, rtl: getComputedStyle(el).direction === "rtl" });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    const sec = el.querySelector(":scope > section");
    if (sec) ro.observe(sec);
    return () => ro.disconnect();
  }, []);
  const ringAt: React.CSSProperties | undefined = box ? { top: box.top, left: box.left, width: box.width, height: box.height, borderRadius: box.radius } : undefined;
  const tagAt: React.CSSProperties | undefined = box ? (box.rtl ? { top: box.top, right: box.end + 8 } : { top: box.top, left: box.left + 8 }) : undefined;
  return (
    <>
      {/* the "you are editing this" frame (Purple text) and name tag (Lavender, Dark words) are Bastah's purple;
          only the owner sees them, in the designer, and the header, footer, picked words and move/resize handles use the same purple */}
      <span ref={ring} aria-hidden style={ringAt} className={`pointer-events-none absolute z-10 ${box ? "" : "inset-1"} rounded-[var(--sf-r)] ring-2 ring-primary transition ${on ? "opacity-100" : "opacity-0 group-hover/sel:opacity-100"}`} />
      <span aria-hidden style={tagAt} className={`pointer-events-none absolute ${box ? "" : "start-3 top-0"} z-20 -translate-y-1/2 rounded-md bg-ink px-2.5 py-1 text-[11px] font-bold text-onink shadow transition ${on ? "opacity-100" : "opacity-0 group-hover/sel:opacity-100"}`}>{name}</span>
    </>
  );
}

/* ---------------- What a part holds ---------------- */
/* Shared by each part and by emptyForCustomers, so "it shows nothing" is worked out one way only */
export type PartData = Pick<StoreData, "products" | "categories" | "catList" | "isDemo" | "ratings">;
/** An older "Hand-picked products" block (now shown as Featured products, decision #38): the ones he picked, in his order;
    while styling with sample products, an empty one shows some samples. Set to "pinned", the products pinned on the
    Products page instead, like Featured products. */
function collectionItems(s: Settings<"collection">, data: PartData): StoreProduct[] {
  if (s.source === "pinned") return pinnedItems(data).slice(0, s.count);
  const picked = (s.productIds ?? []).map((id) => data.products.find((p) => p.id === id)).filter((p): p is StoreProduct => !!p);
  return (picked.length ? picked : data.isDemo ? data.products : []).slice(0, s.count);
}
/** Featured products: the ones he picked for it, in his order; none picked: the ones marked featured, those that can be
    bought now first. None of either: nothing (customers don't see the block; the designer says to pick or mark some),
    never every product under "Featured"; only the sample products of a preview fill it. `all`: every one, not only the
    count he set (its "view all"). */
function featuredItems(s: Settings<"featured">, data: PartData, all = false): StoreProduct[] {
  const picked = (s.productIds ?? []).map((id) => data.products.find((p) => p.id === id)).filter((p): p is StoreProduct => !!p);
  /* «أي المنتجات» (decision #38): only the pinned ones, or only his picks (none picked: nothing, samples while styling) */
  const list = s.source === "pinned" ? pinnedItems(data) : s.source === "picked" ? (picked.length ? picked : data.isDemo ? data.products : []) : picked.length ? picked : pinnedItems(data);
  return all ? list : list.slice(0, s.count);
}
/** The products pinned on the Products page («تثبيت المنتج» / "Feature this product"), those that can be bought now first;
    none: nothing (only the sample products of a preview fill it) */
function pinnedItems(data: PartData): StoreProduct[] {
  const featured = data.products.filter((p) => p.featured);
  return buyableFirst(featured.length ? featured : data.isDemo ? data.products : []);
}
/** Deals: the products with a discounted price, those that can be bought now first (`all`: every one, its "view all") */
function discountItems(s: Settings<"discounts">, data: PartData, all = false): StoreProduct[] {
  const list = buyableFirst(data.products.filter((p) => p.sale !== null));
  return all ? list : list.slice(0, s.count);
}

/** Whether a part of the home page shows nothing to customers: hidden, or with nothing in it (no products to show, no
    reviews, no pictures, no words...), where the designer draws a dashed place instead. The same conditions each part
    checks before drawing itself; the header leaves out a link to such a part (in the designer's preview too, which
    cannot tell it from what it draws) and the designer's link list says why. `sells`: what the store offers (sellsOf: a
    perk about paying shows only with a way to pay on, one about delivery only when it delivers). */
export function emptyForCustomers(sec: SectionConfig, data: PartData, lang: Lang, sells: Sells, /* where a button with no link leads (shopTarget, ctx.shop): "" for nowhere */ shop: string): boolean {
  if (!sec.visible) return true;
  const said = (x?: Partial<Record<Lang, string>>) => !!inLang(x, lang).trim();
  switch (sec.type) {
    case "perks": {
      const line = perkLineWith(sells);
      return !(sec.settings.items ?? []).some((p) => line(p, lang) !== null);
    }
    case "featured":
      return featuredItems(sec.settings, data).length === 0;
    case "discounts":
      return discountItems(sec.settings, data).length === 0;
    case "collection":
      return collectionItems(sec.settings, data).length === 0;
    case "slides":
      return !(sec.settings.slides ?? []).some((x) => x.image);
    case "tiles":
      return !tilesOf(sec.settings, data).some((x) => x.image && !tileGone(x.link, data));
    case "banners":
      return !(sec.settings.items ?? []).some((b) => bannerShows(b, lang, shop));
    case "reviews":
      /* real ratings: empty when the store has none to show (undefined: his own ones not known yet, not empty) */
      if (showsRatings(sec.settings)) return !data.isDemo && data.ratings !== undefined && data.ratings.length === 0;
      return !data.isDemo && !(sec.settings.items ?? []).some((r) => r.text.trim());
    case "text":
      return !said(sec.settings.title) && !said(sec.settings.body) && !sec.settings.image?.trim();
    case "ribbon":
      return ribbonWords(sec.settings.items ?? [], lang, sells).length === 0;
    case "chips":
      return !(sec.settings.items ?? []).some((x) => said(x.label) && !!x.link?.trim());
    case "faq":
      return !(sec.settings.items ?? []).some((r) => said(r.q) && said(r.a));
    case "video":
      /* no link yet, or one that is not a video it can play (VideoBlock) */
      return !videoOf(sec.settings.link);
    default:
      /* the cover, the product grid and the newsletter always show */
      return false;
  }
}

const sectionNames = {
  en: { hero: "Main cover", perks: "Store perks", featured: "Featured products", discounts: "Deals", products: "Product grid", text: "Free text", reviews: "Customer reviews", collection: "Featured products", slides: "Animated pictures", tiles: "Picture tiles", banners: "Promo banners", ribbon: "Words strip", chips: "Colored buttons", newsletter: "Newsletter", contact: "Contact form", video: "Video", faq: "Rows that open and close" },
  ar: { hero: "الغلاف الرئيسي", perks: "مزايا المتجر", featured: "منتجات مميزة", discounts: "التخفيضات", products: "شبكة المنتجات", text: "نص حر", reviews: "آراء العملاء", collection: "منتجات مميزة", slides: "صور متحركة", tiles: "مربعات الصور", banners: "بنرات ترويجية", ribbon: "شريط الكلمات", chips: "أزرار ملوّنة", newsletter: "النشرة البريدية", contact: "نموذج تواصل", video: "فيديو", faq: "صفوف تُفتح وتُغلق" },
};

/** Whether customers miss a link to this block, before the store measures what it drew: it is switched off or has nothing
    in it (emptyForCustomers), or it is drawn only as the welcome pop-up (nothing on the page to scroll to: config.ts
    drawnWhere, which only a block of the home page can be: `home`; a page's own sign-up is drawn in its place there). A
    sign-up inside the footer is drawn there, so a link to it leads there. The store (StorefrontTheme hiddenPart, with the
    screen size and what it measured) and the designer's link notes (PageLink.tsx LinkTargets, for the home page's blocks or
    a page's) both ask this, then the one rule for the link itself (categoryLinks.ts partLinkShows). */
export function partUnseen(sec: SectionConfig, data: PartData, lang: Lang, sells: Sells, shop: string, home: boolean): boolean {
  return drawnWhere(sec, home) === "popup" || emptyForCustomers(sec, data, lang, sells, shop);
}

/** Where Shop now (a button with no link) leads on the store laid out at this size (`compact`; left out: the designer's
    panels, a link written into the design, config.ts shopTarget): never a block customers see empty with these products
    and ratings. The ONE way the store (StorefrontTheme pageShop), its preview in the designer and the designer's panels
    (HomeShopNow) work it out, from the same data (PartData, ratings included). */
export function shopAt(cfg: StorefrontConfig, data: PartData, lang: Lang, sells: Sells, compact?: boolean): string {
  return shopTarget(cfg, compact, (x) => emptyForCustomers(x, data, lang, sells, ""));
}
/** Whether customers see a block of the home page as showing nothing in this language on the store laid out at this size
    (emptyForCustomers with the store's data, ratings included, and the Shop now target of that size, shopAt): the ONE
    emptiness the store's first block (config.ts firstDrawn) and the designer's checks of it share */
export function partEmptyAt(cfg: StorefrontConfig, data: PartData, lang: Lang, sells: Sells, compact: boolean): (s: SectionConfig) => boolean {
  const shop = shopAt(cfg, data, lang, sells, compact);
  return (s) => emptyForCustomers(s, data, lang, sells, shop);
}
/** Whether the store puts the see-through header over its cover (config.ts coverUnderHeader) in any language it shows
    (`langs`: an Arabic-only store's Arabic, else both) at either screen size, each with its own empty blocks (partEmptyAt):
    the designer offers the switch then, so a block empty in one language only never hides it while the store uses it */
export function coverFirstAnywhere(cfg: StorefrontConfig, data: PartData, langs: Lang[], sells: Sells): boolean {
  return langs.some((l) => [false, true].some((c) => coverUnderHeader(cfg, c, partEmptyAt(cfg, data, l, sells, c))));
}

/* the label over a block with nothing in it yet, in the designer only (renderSection) */
const emptyTag = { en: "Empty: not shown in your store", ar: "فارغ: لا يظهر في متجرك" };
/** «يظهر على» / "Show on": the marker of a block shown on one screen size only (the designer's preview and its block list) */
export const showOnWords = { en: { phone: "Phone only", computer: "Computer only" }, ar: { phone: "على الجوال فقط", computer: "على الكمبيوتر فقط" } };
/** Whether a block is drawn here: on, and at this screen size (config.ts drawnAt, the one rule every reader of blocks
    uses: the store as it lays itself out, ctx.compact; the designer draws every block that is on, marked) */
const shownHere = (s: SectionConfig, ctx: Ctx) => drawnAt(s, ctx.compact, !!ctx.design);

/** One section of the page. first: it is the first section shown, so its pictures load first (fetchPriority high) and
    pictures of the later sections wait until they come near the screen (StorefrontTheme.tsx passes it) */
export function renderSection(s: SectionConfig, ctx: Ctx, first = false, /* the home page's sections: a sign-up he put inside the footer is drawn there (footerSignups), not here */ home = false) {
  if (!shownHere(s, ctx)) return null;
  /* where it is drawn (config.ts drawnWhere): a sign-up he put inside the footer is drawn there (footerSignups), not in its
     place, in the designer too; a welcome pop-up (welcomeSignup) is not drawn in its place on the store, and the designer
     shows it there, saying so (after the page's first block: config.ts homeOrder). A page's own sign-up is in its place. */
  const where = drawnWhere(s, home);
  if (where === "footer" || (where === "popup" && !ctx.design)) return null;
  /* a block with nothing in it yet (emptyForCustomers): the store leaves it out; the designer draws it with a label that
     says so (decision #30) */
  const empty = emptyForCustomers(s, ctx.data, ctx.lang, ctx.sells, ctx.shop ?? "");
  if (empty && !ctx.design) return null;
  /* a store with no products yet: only its main products block says so (two of them said "No products" twice) */
  if (home && !ctx.design && s.type === "products" && !ctx.data.products.length && ctx.shop && s.id !== ctx.shop) return null;
  /* a block shown only on a phone or only on a computer: the designer marks it (decision #64) */
  const showOn = ctx.design && s.showOn ? showOnWords[ctx.lang][s.showOn] : "";
  if (empty || showOn || where === "popup") {
    return (
      <div key={s.id}>
        {(empty || showOn) && (
          <div className="mx-4 mt-3 flex flex-wrap gap-1.5">
            {empty && <p className="w-fit rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800">{emptyTag[ctx.lang]}</p>}
            {showOn && <p className="w-fit rounded-full bg-ink px-2.5 py-1 text-[11px] font-bold text-onink">{showOn}</p>}
          </div>
        )}
        {where === "popup" && (
          <p className="mx-4 mt-4 rounded-lg border border-dashed border-sf-text/30 px-3 py-2 text-center text-xs font-semibold opacity-80">
            {ctx.lang === "ar" ? "يراه العملاء نافذةً منبثقة بعد ثوانٍ من أول زيارة، لا في هذا المكان" : "Customers see this as a pop-up a few seconds into their first visit, not here"}
          </p>
        )}
        <SectionView s={s} ctx={ctx} first={first} />
      </div>
    );
  }
  return <SectionView key={s.id} s={s} ctx={ctx} first={first} />;
}

/** «نافذة ترحيب» / "Welcome pop-up": the first home page sign-up he set to pop up (newsletter.welcome), drawn inside the
    store's pop-up box (StorefrontTheme decides when: once per browser, a few seconds into the first visit) */
export function welcomeSignup(sections: SectionConfig[], ctx: Ctx): React.ReactNode {
  const s = sections.find((x) => shownHere(x, ctx) && drawnWhere(x, true) === "popup");
  /* the pop-up is as narrow as a phone: a theme can ask for the phone's layout in it */
  return s ? <SectionView key={s.id} s={s} ctx={ctx.config.theme.fx?.includes("popStack") ? { ...ctx, compact: true } : ctx} first={false} /> : null;
}
/** The sign-ups he put inside the footer (Newsletter «داخل تذييل الصفحة»), drawn at the top of the footer on every page */
export function footerSignups(sections: SectionConfig[], ctx: Ctx): React.ReactNode {
  const list = sections.filter((s) => shownHere(s, ctx) && drawnWhere(s, true) === "footer");
  if (!list.length) return null;
  return <InFooter.Provider value={true}>{list.map((s) => <SectionView key={s.id} s={s} ctx={ctx} first={false} />)}</InFooter.Provider>;
}

/* One section. It draws again only when its own settings or what all sections share (ctx) change, not when another section is edited. */
const SectionView = memo(function SectionView({ s, ctx, first }: { s: SectionConfig; ctx: Ctx; first: boolean }) {
  const own = blockOwn(ctx.config.theme, s);
  const ownBg = !!own.block?.split(" ").includes("bg");
  const inner = (() => {
    switch (s.type) {
      case "hero":
        return <Hero id={s.id} s={s.settings} ctx={ctx} />;
      case "perks":
        return <Perks s={s.settings} ctx={ctx} />;
      case "featured":
        return <Featured s={s.settings} ctx={ctx} />;
      case "discounts":
        return <Discounts s={s.settings} ctx={ctx} />;
      case "products":
        return <Products s={s.settings} ctx={ctx} id={s.id} />;
      case "slides":
        return <Slides s={s.settings} ctx={ctx} />;
      case "tiles":
        return <Tiles s={s.settings} ctx={ctx} />;
      case "banners":
        return <Banners s={s.settings} ctx={ctx} />;
      case "ribbon":
        return <Ribbon s={s.settings} ctx={ctx} />;
      case "chips":
        return <Chips id={s.id} s={s.settings} ctx={ctx} />;
      case "newsletter":
        return <Newsletter id={s.id} s={s.settings} ctx={ctx} />;
      case "contact":
        return <Contact id={s.id} s={s.settings} ctx={ctx} />;
      case "video":
        return <VideoBlock id={s.id} s={s.settings} ctx={ctx} />;
      case "faq":
        return <FaqBlock id={s.id} s={s.settings} ctx={ctx} />;
      case "collection":
        return <Collection s={s.settings} ctx={ctx} />;
      case "reviews":
        return <Reviews s={s.settings} ctx={ctx} />;
      case "text":
        return <TextBlock id={s.id} s={s.settings} ctx={ctx} />;
    }
  })();
  return (
    <Movers id={s.id} moves={s.type === "chips" ? rowMoves(s.moves) : s.moves} pics={s.pics} subFont={s.subFont} like={s.like} own={own.block} design={ctx.design} lang={ctx.lang} flat={s.type === "hero"}>
      <FirstSection.Provider value={first}>
        <BlockOwn.Provider value={own.block}>
        <ItemsOwn.Provider value={own.items}>
        <SectionTitleLook.Provider value={s.titleLook}><TitleOn.Provider value={titleOn(s, ctx.config.theme.background)}>
          {s.bg && stopsOf(s.bg).length ? (
            /* his background for the whole block (Section background), reaching the browser's edges like the other bands; the
               words inside take colors that read on it, and flat cards sit on it */
            <section data-band data-sf-ground={groundMark(ctx, s.bg, ownBg)} style={{ ...bleed("0px"), background: s.bg, ...groundInk(ctx, s.bg, ownBg), ["--sf-bg" as string]: stopsOf(s.bg)[0] }}>
              <CardBehind.Provider value={s.bg}>{inner}</CardBehind.Provider>
            </section>
          ) : inner}
        </TitleOn.Provider></SectionTitleLook.Provider>
        </ItemsOwn.Provider>
        </BlockOwn.Provider>
      </FirstSection.Provider>
      {ctx.design && <SelFrame on={ctx.design.selected === s.id} name={sectionNames[ctx.lang][s.type]} />}
    </Movers>
  );
});

/** The colored buttons keep to their row: a free move saved for one of them before (it left that button on top of another,
    also on the live store) is left out, so the row lines up again. */
function rowMoves(moves?: SectionMoves): SectionMoves | undefined {
  if (!moves) return moves;
  const kept = Object.fromEntries(Object.entries(moves).filter(([k]) => !/^btn[:@]/.test(k))) as SectionMoves;
  return Object.keys(kept).length ? kept : undefined;
}
