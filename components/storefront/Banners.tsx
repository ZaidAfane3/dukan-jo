"use client";

/* The blocks made of his pictures: tiles, banners and slides. */

import { useContext, Fragment, useEffect, useRef, useState } from "react";
import type { Lang } from "../content";
import { displayFamily, headingFamily, Tile, ProductRows, type SectionConfig } from "./config";
import { icons, onColor, picFill, picStyle } from "./parts";
import { fitTitle } from "./titleFit";
import { bannerInk, bannerSurface, hex, readsOn, stopsOf } from "./footerColors";
import { bannerPics } from "./config";
import { itemNames } from "./moveKeys";
import { gridSizes, pictureProps, PIC_SIZES } from "../picture";
import { type Ctx, ringColor, scaled, tx, pageOf, linkProps, designOpen, section, Say, ownButton, inLang, Heading, ownKept, inkFor, accentFor, surfaceInk, tileGone, type Settings, useImgLoad, inkOnFill, bleed, SectionTitleLook, useOwn, linkCategory, ItemsOwn, groundMark, groundInk } from "./sectionBase";
import { matchCategory,nestCategories,menuCategories,categoriesOf,inCategory } from "./categories";
import { categoryLink } from "./categoryLinks";
import { rowCols,useRail,Grid,CardBehind } from "./ProductCard";
import { StoreProduct,StoreData } from "./useStoreData";

/** Picked products with the row's arrows in the title line, beside "view all" (Masar) */
export function HeadRow({ title, look, columns, ctx, items, more, link, onMore }: { title: string; look: ProductRows; columns: number; ctx: Ctx; items: StoreProduct[]; more: boolean; link?: string; onMore?: () => void }) {
  const cols = rowCols(ctx, look, columns);
  const rail = useRail(items.length, cols, ctx, !!look.edge);
  return (
    <section className={section(ctx.compact)}>
      <Heading title={title} ctx={ctx} more={more} link={link} onMore={onMore} right={items.length > cols && look.arrange !== "rows" ? rail.arrows : null} />
      <Grid items={items} ctx={ctx} columns={columns} look={look} rail={rail} />
    </section>
  );
}

/** Picked products beside a picture on half the width, edge to edge, its words and button at the bottom (collection.photo):
    the first card lies a little over the picture. On a phone the picture comes first. */
export function BesidePhoto({ s, ctx, items, photo }: { s: Extract<SectionConfig, { type: "collection" }>["settings"]; ctx: Ctx; items: StoreProduct[]; photo: string }) {
  const imgLoad = useImgLoad();
  /* words with nowhere to go: no button (customers and the preview alike; the designer says so on the button) */
  const button = s.photoLink?.trim() ? inLang(s.photoButton, ctx.lang).trim() : "";
  const cls = "mt-4 inline-flex min-h-[44px] w-fit items-center gap-2 bg-[var(--sf-primary)] px-6 text-sm font-bold text-[var(--sf-on)]";
  const title = inLang(s.title, ctx.lang), after = s.photoSide === "end" && !ctx.compact;
  /* Mawja: the row's prices and buttons take the color of its title */
  const behind = useContext(CardBehind), ownBand = useOwn("background", "bg");
  const mawja = !!ctx.config.theme.fx?.includes("mawja"), tint = useContext(SectionTitleLook)?.color;
  const own = mawja && tint && readsOn(tint, ctx.config.theme.background) ? ({ "--sf-primary": tint, "--sf-primarytext": tint, "--sf-on": inkOnFill(ctx.config.theme, tint) } as React.CSSProperties) : {};
  return (
    <section data-sf-band="" data-sf-ground={s.background ? groundMark(ctx, s.background, ownBand) : undefined} data-sf-tint={mawja && tint ? "" : undefined} style={{ ...bleed(), background: s.background || undefined, ...(s.background ? groundInk(ctx, s.background, ownBand) : {}), ...own }}>
      <div className={ctx.compact ? "" : "grid grid-cols-2 items-stretch"}>
        <div className={`group relative isolate overflow-hidden ${after ? "order-2" : ""} ${ctx.compact ? "h-[380px]" : "min-h-[560px]"}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img data-sf-pic="" {...imgLoad} {...pictureProps(photo, PIC_SIZES.half)} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" />
          <div className={`flex h-full flex-col justify-end bg-gradient-to-t from-black/70 via-black/20 to-transparent text-white ${ctx.compact ? "p-6" : after ? "p-12 ps-20" : "p-12 pe-20"}`}>
            {inLang(s.photoTitle, ctx.lang).trim() && <h2 className="font-extrabold leading-tight" style={{ fontFamily: "var(--sf-heading)", fontSize: ctx.compact ? 26 : 34 }}><Say>{inLang(s.photoTitle, ctx.lang)}</Say></h2>}
            {inLang(s.photoText, ctx.lang).trim() && <p className="mt-2 max-w-md text-base leading-relaxed opacity-90"><Say>{inLang(s.photoText, ctx.lang)}</Say></p>}
            {button && (s.photoLink && !ctx.design ? <a {...linkProps(s.photoLink, ctx)} data-sf-button="" className={cls} style={{ borderRadius: "var(--sf-btn)" }}><Say>{button}</Say>{icons.arrow}</a> : <span data-sf-button="" className={cls} style={{ borderRadius: "var(--sf-btn)" }} onClick={designOpen(s.photoLink, ctx)}><Say>{button}</Say>{icons.arrow}</span>)}
          </div>
        </div>
        <div data-sf-beside={ctx.compact ? undefined : after ? "end" : "start"} className={`relative z-10 min-w-0 self-center ${ctx.compact ? "px-4 pb-8 pt-5" : after ? "-me-10 py-10" : "-ms-10 py-10"}`} style={ctx.compact ? undefined : { [after ? "paddingInlineStart" : "paddingInlineEnd"]: "calc(2rem + var(--sf-gut, 0px))" }}>
          {title.trim() && <div className={ctx.compact ? "" : after ? "pe-14" : "ps-14"}><Heading title={title} ctx={ctx} more={mawja} link={s.link || undefined} /></div>}
          <CardBehind.Provider value={ownBand && s.background ? s.background : behind}><Grid items={items} ctx={ctx} columns={s.columns} look={s} /></CardBehind.Provider>
        </div>
      </div>
    </section>
  );
}

/** The button of a collection in the showcase while he wrote none of his own (his categories shown by themselves) */
export const SHOWCASE_BUTTON = { en: "Shop collection", ar: "تسوّق المجموعة" };

/* the small pictures of the open collection: one of each of its products, then their other colors, four at most */
function showcasePics(x: Tile, ctx: Ctx): { id: number; name: string; image: string }[] {
  const cat = tileCategory(x, ctx);
  if (cat === null) return [];
  const mine = ctx.data.products.filter((p) => inCategory(p, cat, ctx.data.catList));
  const all = [...mine.map((p) => ({ id: p.id, name: p.name, image: p.image })), ...mine.flatMap((p) => (p.colours ?? []).map((k) => ({ id: p.id, name: p.name, image: k.images?.[0] })))];
  const seen = new Set<string>();
  return all.filter((p): p is { id: number; name: string; image: string } => !!p.image && !seen.has(p.image) && !!seen.add(p.image)).slice(0, 4);
}

/** The collections as big words, one open: a few of its products, its text and its button under the words, and its big picture
    beside them (under the words on a phone, so a press shows at once). */
function ShowcaseTiles({ list, title, own, ctx }: { list: Tile[]; title: string; /* his own tiles, not his categories shown by themselves */ own: boolean; ctx: Ctx }) {
  const imgLoad = useImgLoad();
  const [open, setOpen] = useState(0);
  const at = Math.min(open, list.length - 1);
  const x = list[at];
  const labels = [x.label?.en, x.label?.ar];
  const line = inLang(x.text, ctx.lang).trim();
  const button = x.link?.trim() ? inLang(x.button, ctx.lang).trim() || (own ? "" : SHOWCASE_BUTTON[ctx.lang]) : "";
  const btn = "mt-6 inline-flex min-h-[48px] w-fit items-center bg-[var(--sf-primary)] px-8 text-[15px] font-bold text-[var(--sf-on)] transition hover:opacity-85";
  const thumb = "block aspect-square w-[100px] min-w-0 overflow-hidden rounded-[6px] bg-sf-text/[0.08]";
  const pics = showcasePics(x, ctx);
  const size = ctx.compact ? (list.length > 5 ? 22 : 28) : list.length > 6 ? 26 : 40;
  /* every picture is there from the start, so the next one is ready when it is pressed */
  const photos = list.map((p, n) => (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img key={n} data-sf-pic={n === at ? "" : undefined} {...imgLoad} {...pictureProps(p.image, PIC_SIZES.half)} alt="" loading="lazy" aria-hidden={n !== at} className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 motion-reduce:transition-none ${n === at ? "" : "!opacity-0"}`} style={picFill(p.pos)} />
  ));
  const frame = "relative block aspect-[768/787] w-full overflow-hidden rounded-[var(--sf-r)] bg-sf-text/[0.06]";
  const photo = x.link?.trim() && !ctx.design ? <a {...linkProps(x.link, ctx, labels)} data-sf-showphoto="" aria-label={inLang(x.label, ctx.lang)} className={frame}>{photos}</a> : <div data-sf-showphoto="" className={frame} onClick={designOpen(x.link, ctx)}>{photos}</div>;
  return (
    <section className={section(ctx.compact)}>
      <div data-sf-showcase="" className={ctx.compact ? "" : "grid grid-cols-2 items-center gap-10 px-[min(50px,3%)]"}>
        <div className="min-w-0">
          {title && <Heading title={title} ctx={ctx} />}
          <div role="tablist" aria-orientation="vertical" aria-label={title || undefined} className={`flex flex-col items-start ${ctx.compact ? "gap-1" : "gap-3"}`}>
            {list.map((t, n) => (
              <button key={n} type="button" role="tab" aria-selected={n === at} onClick={(e) => { e.stopPropagation(); setOpen(n); }} className={`min-h-[44px] max-w-full border-b-2 text-start font-bold leading-[1.2] transition-colors [overflow-wrap:anywhere] hover:!text-[var(--sf-text)] ${n === at ? "border-current" : "border-transparent"}`} style={{ fontFamily: "var(--sf-heading)", fontSize: ctx.compact ? size : `min(${size}px, calc(var(--sf-w) * ${size / 1100}))`, color: n === at ? "var(--sf-text)" : "color-mix(in srgb, var(--sf-text) 58%, var(--sf-bg))" }}>
                <Say>{inLang(t.label, ctx.lang)}</Say>
              </button>
            ))}
          </div>
          {ctx.compact && <div className="mt-5">{photo}</div>}
          <div role="tabpanel" aria-label={inLang(x.label, ctx.lang)}>
            {pics.length > 0 && (
              <div data-sf-showpics="" className={`flex gap-1 ${ctx.compact ? "mt-4" : "mt-6"}`}>
                {pics.map((p) => {
                  /* eslint-disable-next-line @next/next/no-img-element */
                  const img = <img {...pictureProps(p.image, PIC_SIZES.small)} alt="" loading="lazy" className="h-full w-full object-cover" />;
                  return ctx.design ? <span key={p.image} className={thumb}>{img}</span> : <a key={p.image} {...linkProps(`product:${p.id}`, ctx)} aria-label={p.name} className={`${thumb} transition hover:opacity-80`}>{img}</a>;
                })}
              </div>
            )}
            <p className="mt-6 max-w-[300px] text-[15px] leading-[1.6] text-sf-text/75 empty:hidden">{line ? <Say>{line}</Say> : tileCount(x, ctx)}</p>
            {button && (ctx.design ? <span className={btn} style={{ borderRadius: "var(--sf-btn)" }} onClick={designOpen(x.link, ctx)}><Say>{button}</Say></span> : <a {...linkProps(x.link, ctx, labels)} data-sf-button="" className={btn} style={{ borderRadius: "var(--sf-btn)" }}><Say>{button}</Say></a>)}
          </div>
        </div>
        {!ctx.compact && photo}
      </div>
    </section>
  );
}

/** Pictures side by side, one open with its words and button, the others narrow with the name written upward; the one under
    the mouse (or pressed) opens. On a phone they lie one under the other. */
function AccordionTiles({ list, title, ctx }: { list: Tile[]; title: string; ctx: Ctx }) {
  const imgLoad = useImgLoad();
  const [open, setOpen] = useState(0);
  const at = Math.min(open, list.length - 1);
  return (
    <section className={section(ctx.compact)}>
      {title && <Heading title={title} ctx={ctx} />}
      {/* on a phone each picture after the fourth adds its own height, so the closed ones stay tall enough to press */}
      <div className={`flex ${ctx.compact ? "h-[560px] flex-col gap-2" : "h-[590px] gap-0 overflow-hidden rounded-[12px]"}`} style={ctx.compact && list.length > 4 ? { height: 560 + (list.length - 4) * 80 } : undefined}>
        {list.map((x, n) => {
          const on = n === at;
          const label = inLang(x.label, ctx.lang), line = inLang(x.text, ctx.lang).trim(), button = x.link?.trim() ? inLang(x.button, ctx.lang).trim() : "";
          const cls = "mt-4 inline-flex min-h-[44px] w-fit items-center gap-2 bg-[var(--sf-primary)] px-6 text-sm font-bold text-[var(--sf-on)]";
          return (
            <div key={n} onMouseEnter={() => !ctx.compact && setOpen(n)} className={`relative isolate min-h-0 min-w-0 basis-0 overflow-hidden transition-[flex-grow] duration-500 motion-reduce:transition-none ${ctx.compact ? "rounded-[12px]" : ""}`} style={{ flexGrow: on ? 4.2 : 1 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img {...imgLoad} {...pictureProps(x.image, PIC_SIZES.half)} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" style={picFill(x.pos)} />
              <span aria-hidden className={`absolute inset-0 -z-10 ${on ? "bg-gradient-to-t from-black/70 via-black/15 to-black/30" : "bg-black/45"}`} />
              {on ? (
                <div className="flex h-full flex-col justify-end p-7 text-white">
                  <h3 className="font-extrabold leading-tight" style={{ fontFamily: "var(--sf-heading)", fontSize: ctx.compact ? 22 : 30 }}><Say>{label}</Say></h3>
                  {line && <p className="mt-2 max-w-md text-sm leading-relaxed opacity-90"><Say>{line}</Say></p>}
                  {button && (ctx.design ? <span className={cls} style={{ borderRadius: "var(--sf-btn)" }} onClick={designOpen(x.link, ctx)}><Say>{button}</Say></span> : <a {...linkProps(x.link, ctx, [x.label?.en, x.label?.ar])} data-sf-button="" className={cls} style={{ borderRadius: "var(--sf-btn)" }}><Say>{button}</Say></a>)}
                </div>
              ) : (
                <button type="button" aria-label={label} onClick={(e) => { e.stopPropagation(); setOpen(n); }} onFocus={() => setOpen(n)} className={`flex h-full w-full text-white ${ctx.compact ? "items-center px-6 text-start" : "items-start justify-center pt-8"}`}>
                  <span className="truncate text-lg font-bold" style={ctx.compact ? undefined : { writingMode: "vertical-rl", rotate: "180deg", maxHeight: "80%" }}><Say>{label}</Say></span>
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** One big picture with its words on it beside a list of the others (a store's articles): each with its small line, its name
    and a thin rule. */
function JournalTiles({ list, title, ctx }: { list: Tile[]; title: string; ctx: Ctx }) {
  const imgLoad = useImgLoad();
  const [first, ...rest] = list;
  const words = (x: Tile) => ({ label: inLang(x.label, ctx.lang), line: inLang(x.text, ctx.lang).trim(), button: x.link?.trim() ? inLang(x.button, ctx.lang).trim() : "" });
  const w = words(first);
  const big = (
    <div className={`group relative isolate flex flex-col justify-end overflow-hidden rounded-[12px] p-7 text-white ${ctx.compact ? "h-[380px]" : "h-[520px]"}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img data-sf-pic="" {...imgLoad} {...pictureProps(first.image, PIC_SIZES.half)} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" style={picFill(first.pos)} />
      <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
      <h3 className="font-extrabold leading-tight" style={{ fontFamily: "var(--sf-heading)", fontSize: ctx.compact ? 22 : 30 }}><Say>{w.label}</Say></h3>
      {w.line && <p className="mt-2 max-w-lg text-sm leading-relaxed opacity-90"><Say>{w.line}</Say></p>}
      {w.button && <span data-sf-button="" className="mt-4 inline-flex min-h-[44px] w-fit items-center bg-[var(--sf-primary)] px-6 text-sm font-bold text-[var(--sf-on)]" style={{ borderRadius: "var(--sf-btn)" }}><Say>{w.button}</Say></span>}
    </div>
  );
  const go = (x: Tile, body: React.ReactNode, key?: number) => (x.link && !ctx.design ? <a key={key} {...linkProps(x.link, ctx, [x.label?.en, x.label?.ar])} className="block transition hover:opacity-85">{body}</a> : <div key={key} onClick={designOpen(x.link, ctx)}>{body}</div>);
  return (
    <section className={section(ctx.compact)}>
      {title && <Heading title={title} ctx={ctx} />}
      <div className={ctx.compact || !rest.length ? "grid gap-6" : "grid grid-cols-[3fr_2fr] items-center gap-10"}>
        {go(first, big)}
        {rest.length > 0 && (
          <div>
            {rest.map((x, n) => { const t = words(x); return go(x, (
              <div className={`border-b py-5 ${n === 0 ? "border-[var(--sf-primary)]" : "border-sf-text/15"}`}>
                {t.line && <p className="text-sm text-sf-text/70"><Say>{t.line}</Say></p>}
                <h3 className="mt-1 text-xl font-bold leading-snug"><Say>{t.label}</Say></h3>
              </div>
            ), n); })}
          </div>
        )}
      </div>
    </section>
  );
}

/** Animated pictures: his own pictures or GIFs, one at a time, with arrows, dots and optional links. */
/* ---------------- Picture tiles ---------------- */

/** The category a picture of settings.catPics is for, by the name kept with it, in either language (it was kept in the
    dashboard's language, and a visitor may read the other): the store's name for it now, null when the store has it no more */
export const picsCategory = (name: string, data: Pick<StoreData, "categories" | "catList">) => matchCategory(name, data.categories, data.catList);

/** The store's categories as picture tiles (settings.auto): each main category that has a product with a photo, with its first
    such photo (one no tile before it shows, where there is one: a product can be in several categories), up to eight. One category alone is no choice: nothing then. */
export function categoryTiles(data: Pick<StoreData, "categories" | "products" | "catList">, own?: { name: string; image: string }[]): Tile[] {
  const used = new Set<string>();
  const list = nestCategories(menuCategories(data.categories), data.catList ?? []).flatMap((g): Tile[] => {
    const pics = data.products.flatMap((p) => (p.image && categoriesOf(p).some((c) => c === g.name || g.subs.includes(c)) ? [p.image] : []));
    /* the picture he chose for this category in the designer comes first (settings.catPics) */
    const pic = own?.find((x) => x.image && picsCategory(x.name, data) === g.name)?.image ?? pics.find((x) => !used.has(x)) ?? pics[0];
    if (pic) used.add(pic);
    return pic ? [{ image: pic, label: { en: g.name, ar: g.name }, link: categoryLink(g.name) }] : [];
  });
  return list.length > 1 ? list.slice(0, 8) : [];
}

/** The tiles of a block: his own, or with settings.auto and none of his the store's categories. The block and the check that
    leaves an empty one out (emptyForCustomers) both read them here. */
export const tilesOf = (s: Extract<SectionConfig, { type: "tiles" }>["settings"], data: Pick<StoreData, "categories" | "products" | "catList">): Tile[] => (s.auto && !s.items?.length ? categoryTiles(data, s.catPics) : s.items ?? []);

/* the category a tile leads to, if any (in the designer and a small preview a tile opens nothing, but it shows as on the live store) */
const tileCategory = (x: Tile, ctx: Ctx) => linkCategory([x.label?.en, x.label?.ar], x.link, ctx.design || !ctx.openCategory ? { ...ctx, design: undefined, openCategory: () => {} } : ctx);

/* how many products the category of a tile has (theme.fx tileCount); a tile that leads elsewhere, or an empty category, says nothing */
function tileCount(x: Tile, ctx: Ctx): React.ReactNode {
  if (!ctx.config.theme.fx?.includes("tileCount")) return null;
  const cat = tileCategory(x, ctx);
  const n = cat === null ? 0 : ctx.data.products.filter((p) => inCategory(p, cat)).length;
  if (!n) return null;
  const words = ctx.lang === "en" ? `${n} ${n === 1 ? "product" : "products"}` : n === 1 ? "منتج واحد" : n === 2 ? "منتجان" : `${n} ${n % 100 >= 3 && n % 100 <= 10 ? "منتجات" : "منتجًا"}`;
  return <span data-sf-count="">{words}</span>;
}

/* a few of the store's own product pictures, small and round, for a big line of words or a words strip (theme.fx wordPics);
   none with fewer than two pictures */
function wordPics(ctx: Ctx): React.ReactNode[] {
  if (!ctx.config.theme.fx?.includes("wordPics")) return [];
  const all = [...new Set(ctx.data.products.map((p) => p.image).filter((x): x is string => !!x))];
  if (all.length < 2) return [];
  const take = all.length < 4 ? all : [0, 1, 2].map((i) => all[Math.floor((i * all.length) / 3)]);
  /* eslint-disable-next-line @next/next/no-img-element */
  return take.map((src) => <img key={src} data-sf-wordpic="" {...pictureProps(src, PIC_SIZES.small)} alt="" loading="lazy" />);
}

/** A big line with those pictures between its words, evenly spread; plain words when there are none */
export function PicWords({ text, ctx }: { text: string; ctx: Ctx }) {
  const pics = wordPics(ctx);
  const words = text.trim().split(/\s+/);
  if (!pics.length || words.length < pics.length + 1) return <Say>{text}</Say>;
  const cuts = pics.map((_, i) => Math.max(i + 1, Math.round(((i + 1) * words.length) / (pics.length + 0.5))));
  return (
    <bdi>
      {words.map((w, i) => (
        <Fragment key={i}>
          {w}{" "}
          {cuts.includes(i + 1) && <>{pics[cuts.indexOf(i + 1)]}{" "}</>}
        </Fragment>
      ))}
    </bdi>
  );
}

/** Animated pictures: his own pictures or GIFs, one at a time, with arrows, dots and optional links. */
/* ---------------- Picture tiles ---------------- */

export function Tiles({ s, ctx }: { s: Extract<SectionConfig, { type: "tiles" }>["settings"]; ctx: Ctx }) {
  const imgLoad = useImgLoad();
  const rail = useRef<HTMLDivElement>(null);
  const titleAt = useContext(SectionTitleLook)?.align;
  /* a tile that leads to a category or a product the store no longer has is left out for customers (tileGone; the
     designer still shows it, and its link picker marks it) */
  const list = tilesOf(s, ctx.data).filter((x) => x.image && (ctx.design || !tileGone(x.link, ctx.data)));
  const itemOf = itemNames(s.items);
  const title = inLang(s.title, ctx.lang);
  const editorial = s.style === "editorial";
  if (!list.length) {
    /* Only the merchant, in the designer, sees where the pictures will go */
    if (!ctx.design) return null;
    return (
      <section className={section(ctx.compact)}>
        <div className="grid aspect-[4/1] place-items-center rounded-[var(--sf-r)] border-2 border-dashed border-sf-primary/40 text-sm font-semibold text-[var(--sf-primarytext,var(--sf-primary))]">
          {ctx.lang === "ar" ? "مربعات الصور: أضف صورك من القائمة الجانبية" : "Picture tiles: add your pictures from the side panel"}
        </div>
      </section>
    );
  }
  if (s.style === "accordion") return <AccordionTiles list={list} title={title} ctx={ctx} />;
  if (s.style === "journal") return <JournalTiles list={list} title={title} ctx={ctx} />;
  if (s.style === "showcase") return <ShowcaseTiles list={list} title={title} own={!!s.items?.length} ctx={ctx} />;
  /* On a phone the row keeps 2 to 4 pictures (more columns on the computer, more on the phone) so each stays easy to tap */
  const want = s.columns || 4;
  const cols = Math.min(ctx.compact ? (want >= 8 ? 4 : want >= 5 ? 3 : 2) : want, list.length);
  /* many pictures in a row: tighter gaps and a smaller name */
  const dense = ctx.compact ? cols >= 3 : cols >= 6;
  /* the store's own categories (settings.auto), fewer than the row holds: they keep a normal size on a computer, where two of
     them would each take half the page; in the middle under a centered title or none, else at the title's side */
  const room = Math.min(want, 4);
  const few: React.CSSProperties | undefined = s.auto && !s.items?.length && !ctx.compact && cols < room ? { width: `${(cols / room) * 100}%`, ...(!title.trim() || titleAt === "center" ? { marginInline: "auto" } : {}) } : undefined;
  /* «شعارات» / "Logos": a row of brand or partner logos, each shown whole (never cut), all the same height, in the middle;
     the name is only the logo's description for screen readers */
  if (s.style === "logos") {
    return (
      <section className={section(ctx.compact)}>
        {title && <Heading title={title} ctx={ctx} />}
        <ul className={`flex flex-wrap items-center justify-center ${ctx.compact ? "gap-x-8 gap-y-6" : "gap-x-14 gap-y-8"}`}>
          {list.map((x, n) => {
            const label = inLang(x.label, ctx.lang);
            /* eslint-disable-next-line @next/next/no-img-element */
            const img = <img {...imgLoad} {...pictureProps(x.image, PIC_SIZES.small)} alt={label} className={`w-auto max-w-[180px] object-contain ${ctx.compact ? "h-10" : dense ? "h-12" : "h-16"}`} />;
            return (
              <li key={n} data-item={itemOf(x)}>
                {x.link && !ctx.design ? <a {...linkProps(x.link, ctx, [x.label?.en, x.label?.ar])} className="block transition hover:opacity-75">{img}</a> : <div onClick={designOpen(x.link, ctx)}>{img}</div>}
              </li>
            );
          })}
        </ul>
      </section>
    );
  }
  /* Circles: round pictures, each in a thin ring of the store color, with the name under it */
  if (s.style === "circles") {
    return (
      <section className={section(ctx.compact)}>
        {title && <Heading title={title} ctx={ctx} />}
        <div className={`grid ${dense ? "gap-x-3 gap-y-6" : ctx.compact ? "gap-x-6 gap-y-8" : "gap-8"}`} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, ...few }}>
          {list.map((x, n) => {
            const label = inLang(x.label, ctx.lang);
            const body = (
              <div className={`group flex flex-col items-center ${dense ? "px-1" : "px-3"}`}>
                <div className="aspect-square w-full overflow-hidden rounded-full" style={{ outline: `1px solid ${ringColor}`, outlineOffset: dense ? 4 : 8 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img data-sf-pic="" {...imgLoad} {...pictureProps(x.image, gridSizes(cols))} alt={label} className="h-full w-full object-cover" style={picFill(x.pos)} />
                </div>
                {label && <span className={`${dense ? "mt-3" : "mt-5"} text-center`} style={{ fontFamily: "var(--sf-heading)", fontSize: fitWord(dense ? (ctx.compact ? 13 : 16) : ctx.compact ? 18 : 22, label) }}><Say>{label}</Say>{tileCount(x, ctx)}</span>}
                {/* its own short text and button under the name (empty: none; a button needs a link) */}
                {inLang(x.text, ctx.lang).trim() && <span className={`mt-1 text-center leading-snug text-sf-text/75 ${dense ? "line-clamp-2 text-[11px]" : "line-clamp-3 text-sm"}`}><Say>{inLang(x.text, ctx.lang).trim()}</Say></span>}
                {x.link?.trim() && inLang(x.button, ctx.lang).trim() && <span className={`mt-2 inline-flex items-center gap-1 font-bold text-[var(--sf-primarytext,var(--sf-primary))] ${dense ? "text-[11px]" : "text-sm"}`}><Say>{inLang(x.button, ctx.lang).trim()}</Say>{icons.arrow}</span>}
              </div>
            );
            return x.link && !ctx.design ? <a key={n} data-item={itemOf(x)} {...linkProps(x.link, ctx, [x.label?.en, x.label?.ar])} className="block [container-type:inline-size]">{body}</a> : <div key={n} data-item={itemOf(x)} onClick={designOpen(x.link, ctx)} className="[container-type:inline-size]">{body}</div>;
          })}
        </div>
      </section>
    );
  }
  /* «شكل الاسم» / "Name look" (classic tiles): on a dark fade over the picture (default), on a small white label, or under the picture */
  const look = editorial ? "shade" : s.nameLook ?? "shade";
  /* a big tile takes two columns and two rows (only when the row has room for it) */
  const bigOk = cols >= 3 || (ctx.compact && cols >= 2);
  /* Masar: the store's categories at three in a row are wide rows, each picture with its words beside it */
  const wideRows = !!s.auto && want === 3 && look === "under" && !ctx.compact && !!ctx.config.theme.fx?.includes("masar");
  const slides =((look === "label" && !!ctx.config.theme.fx?.includes("hadiya")) || (!editorial && !!ctx.config.theme.fx?.includes("tileRail"))) && list.length > (ctx.compact ? 2 : 4);
  return (
    <section className={`relative isolate ${section(ctx.compact)}`}>
      {/* Majlis and Masar: "view all" beside the title of the store's own categories */}
      {title && <Heading title={title} ctx={ctx} more={editorial || (!!s.auto && !!ctx.config.theme.fx?.some((x) => x === "majlis" || x === "masar" || x === "mawja"))} link={s.link || undefined} />}
      {/* a theme's category cards that slide (Hadiya): one row with an arrow at each side, a little of the next card in view */}
      {slides && ([-1, 1] as const).map((dir) => (
        <button key={dir} type="button" data-sf-tilearrow={dir === -1 ? "back" : "on"} onClick={() => rail.current?.scrollBy({ left: dir * (ctx.lang === "ar" ? -1 : 1) * rail.current.clientWidth * 0.6, behavior: "smooth" })} aria-label={dir === -1 ? (ctx.lang === "ar" ? "السابق" : "Previous") : ctx.lang === "ar" ? "التالي" : "Next"}>
          <span className={dir === -1 ? "rotate-180" : ""}>{icons.arrow}</span>
        </button>
      ))}
      <div ref={rail} data-sf-tilerail={slides ? "" : undefined} data-sf-widerows={wideRows ? "" : undefined} className={`grid ${dense ? "gap-3" : editorial ? "gap-5" : "gap-4"}`} style={slides ? ({ "--sf-tilecols": cols } as React.CSSProperties) : { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridAutoFlow: "row dense", ...few }}>
        {list.map((x, n) => {
          const label = inLang(x.label, ctx.lang);
          /* its own short text and button (empty: none; a button needs a link) */
          const line = inLang(x.text, ctx.lang).trim();
          const button = x.link?.trim() ? inLang(x.button, ctx.lang).trim() : "";
          const big = !!x.big && bigOk;
          const dark = x.chip === "dark";
          const btn = button ? (
            <span className={`mt-2 inline-flex items-center gap-1.5 bg-white px-3.5 py-1.5 font-extrabold text-black ${dense && !big ? "text-[11px]" : "text-xs"}`} style={{ borderRadius: "var(--sf-pill)" }}><Say>{button}</Say>{icons.arrow}</span>
          ) : null;
          /* off the picture the button is words with an arrow: on the small white label in the label's dark ink, underlined (the
             white pill above vanished on it), under the picture in the store color as the page shows it */
          const textBtn = (onLabel: boolean) => button ? <span className={`mt-1.5 inline-flex items-center gap-1 ${onLabel ? "font-extrabold underline underline-offset-2" : "text-[var(--sf-primarytext,var(--sf-primary))]"} ${dense && !big ? "text-[11px]" : "text-xs"}`}><Say>{button}</Say>{icons.arrow}</span> : null;
          /* a big tile keeps the same shape, twice as big (the two rows beside it fill its height) */
          const leaf = look === "under" && !!ctx.config.theme.fx?.includes("leafTiles");
          const frame = leaf ? "sf-leaf group relative aspect-square overflow-hidden" : `group relative overflow-hidden bg-black/5 ${editorial ? `rounded-[4px] ${ctx.compact ? (big ? "h-[420px]" : "h-[200px]") : big ? "h-[540px]" : "h-[260px]"}` : "aspect-[4/5] rounded-[var(--sf-r)]"}`;
          const words = (onPic: boolean) => (
            <>
              <span className={`line-clamp-2 break-words ${big && !dense ? "text-lg" : ""}`}><Say>{label}</Say></span>
              {line && <span className={`mt-1 block font-normal leading-snug ${onPic ? "opacity-90" : "text-sf-text/75"} ${dense && !big ? "line-clamp-2 text-[11px]" : "line-clamp-3 text-xs"}`}><Say>{line}</Say></span>}
              {tileCount(x, ctx)}
              {onPic && btn}
            </>
          );
          const pic = (
            <div className={frame}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img data-sf-pic="" {...imgLoad} {...pictureProps(x.image, gridSizes(cols, big || wideRows ? 2 : 1))} alt={label} className="h-full w-full object-cover" style={picFill(x.pos)} />
              {(label || line || btn) && look !== "under" &&
                (editorial ? (
                  <span
                    /* a long name keeps to two lines, so it never covers the picture (designer notes: 8 per row, 40 letters) */
                    className={`absolute start-3 top-3 max-w-[calc(100%-1.5rem)] rounded-[10px] px-3.5 py-1.5 backdrop-blur-[6px] ${dark ? "bg-[rgba(18,14,11,.55)] text-white" : "bg-[rgba(255,250,246,.7)] text-[#1c1a17]"}`}
                    style={{ fontFamily: "var(--sf-heading)" }}
                  >
                    {label && <span className={`line-clamp-2 break-words font-light ${dense ? "text-sm" : ctx.compact ? "text-lg" : "text-[22px]"}`}><Say>{label}</Say></span>}
                    {line && <span className={`mt-0.5 block leading-snug ${dense ? "line-clamp-2 text-[11px]" : "line-clamp-3 text-xs"}`}><Say>{line}</Say></span>}
                    {btn}
                  </span>
                ) : look === "label" ? (
                  /* a small white label at the bottom of the picture */
                  <span data-sf-label="" className={`absolute bottom-3 start-3 max-w-[calc(100%-1.5rem)] rounded-[10px] bg-white text-black shadow-sm ${dense ? "px-2.5 py-1.5 text-xs" : "px-3.5 py-2 text-sm"} font-bold`}>
                    {words(false)}
                    {textBtn(true)}
                  </span>
                ) : (
                  <span data-sf-shade="" className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent font-bold text-white ${dense ? "px-2 pb-2 pt-8 text-xs" : "px-4 pb-3 pt-10 text-sm"}`}>{words(true)}</span>
                ))}
            </div>
          );
          /* the name under the picture: no fade over it */
          const body = look === "under" && (label || line || button) ? (
            <div>
              {pic}
              <div className={leaf ? `mt-3 text-center ${dense ? "text-sm" : "text-xl"}` : `${dense ? "mt-2 text-xs" : "mt-3 text-sm"} font-bold`}>
                {words(false)}
                {textBtn(false)}
              </div>
            </div>
          ) : pic;
          const span: React.CSSProperties | undefined = big ? { gridColumn: "span 2", gridRow: "span 2" } : undefined;
          return x.link && !ctx.design ? (
            <a key={n} data-item={itemOf(x)} {...linkProps(x.link, ctx, [x.label?.en, x.label?.ar])} className="block" style={span}>
              {body}
            </a>
          ) : (
            <div key={n} data-item={itemOf(x)} style={span} onClick={designOpen(x.link, ctx)}>{body}</div>
          );
        })}
      </div>
    </section>
  );
}

/** A tile's name never larger than its longest word has room for (the tile is the container) */
const fitWord = (px: number, name: string) => `min(${px}px, ${Math.round(180 / Math.max(1, ...name.split(/\s+/).map((w) => w.length)))}cqi)`;

/* ---------------- Promo banners: text and a button laid over a picture ---------------- */

/* A banner title's size: the size he chose, made smaller only when the banner (or its panel) is too narrow for it (two or
   three side by side, or a phone), so words are never cut at the edge or broken in the middle (titleFit.ts fitTitle). */
const titleWrap: React.CSSProperties = { overflowWrap: "normal", wordBreak: "normal", hyphens: "manual" };

/** Whether a promo banner shows anything in this language: a picture, or words (its button only with somewhere to go).
    One with neither (its words written in the other language only) is left out for customers, and a block with none
    that shows is empty for them (emptyForCustomers uses this too, so the header drops its link to the block).
    `shop`: where a button with no link of his leads (ctx.shop: the products part drawn now, shopTarget), "" for none. */
export function bannerShows(b: Settings<"banners">["items"][number], lang: Lang, shop: string): boolean {
  const said = (x?: Partial<Record<Lang, string>>) => !!inLang(x, lang).trim();
  /* a button with no link of his leads to all the products (Banners), so its words show it only when there are some to
     lead to: with none, Banners leaves the button out, and words on a button that is not drawn show nothing */
  return !!b.image || !!b.images?.some(Boolean) || said(b.title) || said(b.text) || said(b.eyebrow) || (said(b.button) && !!(b.link?.trim() || shop));
}

export function Banners({ s, ctx }: { s: Extract<SectionConfig, { type: "banners" }>["settings"]; ctx: Ctx }) {
  const itemsOwn = useContext(ItemsOwn);
  const imgLoad = useImgLoad();
  /* the designer keeps every banner, so he can click one to fill it in */
  const list = (s.items ?? []).filter((b) => ctx.design || bannerShows(b, ctx.lang, ctx.shop ?? ""));
  const itemOf = itemNames(s.items);
  if (!list.length) {
    if (!ctx.design) return null;
    return (
      <section data-sf-banners="" className={section(ctx.compact)}>
        <div className="grid aspect-[3/1] place-items-center rounded-[var(--sf-r)] border-2 border-dashed border-sf-primary/40 text-sm font-semibold text-[var(--sf-primarytext,var(--sf-primary))]">
          {ctx.lang === "ar" ? "بنرات ترويجية: أضف بنرًا من القائمة الجانبية" : "Promo banners: add a banner from the side panel"}
        </div>
      </section>
    );
  }
  /* Color cards sit two by two (an odd last one takes the whole row); photo banners sit up to three in a row */
  const cardMode = list.every((b) => b.variant === "card");
  const cols = ctx.compact ? 1 : cardMode ? 2 : Math.min(list.length, 3);
  /* how wide a banner's photo is on a computer (one, two or three in a row); a phone's are the screen's width */
  const wide = cardMode ? 2 : Math.min(list.length, 3);
  const bannerSizes = wide === 1 ? PIC_SIZES.full : wide === 2 ? PIC_SIZES.half : "(min-width: 768px) 400px, 100vw";
  const ratio = list.length === 1 ? "aspect-[21/9]" : list.length === 2 ? "aspect-[4/3]" : "aspect-[4/5]";
  const tall = s.height === "tall";
  const primary = ctx.config.theme.primary || ctx.data.color;
  /* where the text panel of a photo banner sits: a corner, or the middle ("center" puts it in the middle, text centered) */
  const corner = { "top-start": "m-6 mb-1 self-start justify-self-start", "top-end": "m-6 mb-1 self-start justify-self-end", "bottom-start": "m-6 mt-1 self-end justify-self-start", "bottom-end": "m-6 mt-1 self-end justify-self-end", center: "my-2 self-center justify-self-center text-center" };
  return (
    <section data-sf-banners="" className={section(ctx.compact)}>
      <div className="grid gap-5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {list.map((b, n) => {
          const pickText = (v?: { en: string; ar: string }) => inLang(v, ctx.lang);
          const title = pickText(b.title);
          const text = pickText(b.text);
          /* a button he gave no link leads to all the products, as the cover's does (decision #39); only a store with no
             products part has nowhere for it, and leaves it out (the designer says so on the banner) */
          const link = b.link?.trim() || ctx.shop || "";
          /* its words pick a category only for a link he chose (linkCategory), never for the products it falls back to */
          const named = b.link?.trim() ? [b.title?.en, b.title?.ar] : undefined;
          const button = link ? pickText(b.button) : "";
          const eyebrow = pickText(b.eyebrow);
          const go = link && !ctx.design;
          const dgo = ctx.design && pageOf(link) !== null ? (e: React.MouseEvent) => { if (e.ctrlKey || e.metaKey) ctx.design?.openPage?.(pageOf(link)!); } : undefined;
          const rich = b.panel === "light" || b.panel === "dark";
          const accent = b.accent || "var(--sf-accent)";
          const sizeClass = tall ? (ctx.compact ? "h-[420px] min-h-min" : "h-[600px] min-h-min") : ctx.compact ? "aspect-[4/3]" : ratio;
          const photo = b.image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img data-sf-pic="" {...imgLoad} {...pictureProps(b.image, bannerSizes)} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" style={picStyle(b.pos)} />
          );
          /* words that need more room than the shape has make the banner taller, they are never cut (clip, not hidden: a hidden box with a shape does not grow) */
          const shell = `relative isolate w-full min-w-0 overflow-hidden rounded-[var(--sf-r)] [container-type:inline-size] supports-[overflow:clip]:overflow-clip ${sizeClass}`;
          /* no picture (or he removed his): the default Bastah look, in the store's own color, whatever theme is on */
          const plain = ctx.data.color || "#ae72ff";
          /* it fades into the Lavender tint #dcc6ff; bannerSurface in footerColors.ts mirrors this */
          const bg = { background: b.image ? "#000" : `linear-gradient(135deg, ${plain}, color-mix(in srgb, ${plain} 60%, #dcc6ff))` };
          /* his own colors for the words, where they read on what the words sit on; one that vanishes there gives way to the usual color */
          const surface = bannerSurface(b, primary, ctx.data.color);
          /* the banner's own words color (the panel's, or white), where it reads there; else the page text's rule picks one */
          const words = bannerInk(b, primary, ctx.data.color);
          /* the store's accent as words on a frosted panel: kept where it reads on what the panel really shows, else the page text's rule */
          const themed = !!ctx.config.theme.fx?.length;
          /* a theme's banner with its words over the picture's dark fade (Mawja draws its pictures with no fade) */
          const faded = themed && !surface && !ctx.config.theme.fx?.includes("mawja");
          const accentWords = b.accent || !(rich || (themed && !readsOn(hex(primary), surface))) ? accent : accentFor(ctx, surface);
          const ownC = (c?: string) => (c && ownKept(c, surface) ? c : undefined);
          /* a filled button keeps white words unless they vanish on his button color */
          const onBtn = (c?: string) => (c && !readsOn("#ffffff", c) ? inkOnFill(ctx.config.theme, c) : "#ffffff");

          if (b.variant === "card") {
            /* A card of one color: the small line, the title and a dark button, with the picture in an arch or tilted. Its
               words (and lines) are the page's text color where that reads on the card, else the page text's rule picks
               one: the light words of a dark page never land on a pastel card. */
            const cardBg = b.bg || primary;
            const ink = stopsOf(cardBg).length ? inkFor(ctx, cardBg) : "var(--sf-text)";
            const dark = b.accent || ink;
            const shape = b.shape ?? "arch";
            const arrow = ctx.lang === "ar" ? "\u2190" : "\u2192";
            const pillStyle = { background: dark, color: b.accent ? onBtn(b.accent) : hex(ink) ? onColor(ink) : "#ffffff" };
            const pill = "mt-5 inline-flex w-fit items-center gap-1 rounded-full px-5 py-2 text-sm font-bold transition hover:-translate-y-0.5";
            return (
              <div key={n} data-item={itemOf(b)} data-sf-own={itemsOwn?.[s.items.indexOf(b)]} className={`relative flex items-center justify-between gap-4 overflow-hidden [container-type:inline-size] ${ctx.compact ? "min-h-[220px] p-5" : "min-h-[300px] p-8"}`} style={{ background: cardBg, color: ink, ...surfaceInk(ctx, cardBg), border: `2px solid ${ink}`, borderRadius: "var(--sf-r2)", gridColumn: cardMode && !ctx.compact && list.length % 2 === 1 && n === list.length - 1 ? "1 / -1" : undefined }}>
                {(() => {
                  const pics = bannerPics(b);
                  /* Three or more pictures on a wide screen: some at the left end, the text in the middle, the rest at the right end */
                  const spread = pics.length >= 3 && !ctx.compact;
                  const many = pics.length > 1;
                  const tilts = [-6, 5, -4, 6];
                  const textBlock = (
                    <div className={`min-w-0 ${spread ? "text-center" : ""}`}>
                      {eyebrow && (
                        <p className={`flex items-center gap-2 font-extrabold ${spread ? "justify-center" : ""}`} style={{ color: ownC(b.eyebrowColor) || ink, fontSize: scaled(b.eyebrowSize ?? 24, ctx.compact), fontFamily: b.textFont && b.textFont !== "default" ? displayFamily[b.textFont] : undefined , ...tx(b.styles?.eyebrow) }}>
                          <Say>{eyebrow}</Say>
                        </p>
                      )}
                      {title && <h3 className="mt-1 font-extrabold leading-none" style={{ fontFamily: b.font && b.font !== "default" ? displayFamily[b.font] : "var(--sf-heading)", color: ownC(b.titleColor) || ink, fontSize: fitTitle(scaled(b.titleSize ?? 64, ctx.compact), 9, title), ...titleWrap, ...tx(b.styles?.title) }}><Say>{title}</Say></h3>}
                      {text && <p className="mt-2 leading-relaxed" style={{ color: ownC(b.textColor) || ink, fontSize: b.textSize ?? 15, fontFamily: b.textFont && b.textFont !== "default" ? displayFamily[b.textFont] : undefined , ...tx(b.styles?.text) }}><Say>{text}</Say></p>}
                      {button &&
                        (go ? (
                          <a {...linkProps(link, ctx, named)} className={pill} style={pillStyle}><Say>{button}</Say> {arrow}</a>
                        ) : (
                          <span className={pill} style={pillStyle} onClick={dgo}><Say>{button}</Say> {arrow}</span>
                        ))}
                    </div>
                  );
                  /* A group of pictures: they overlap a little and each one is tilted its own way (the first one keeps the card's shape) */
                  const group = (items: typeof pics, from: number) => (
                    <div className="flex shrink-0 items-center" style={{ width: many ? undefined : ctx.compact ? "36%" : "min(38%, 14rem)" }}>
                      {items.map(({ src, pos }, j) => {
                        const k = from + j;
                        return (
                          <div
                            key={k}
                            className="shrink-0 overflow-hidden"
                            style={{
                              /* on a phone the group takes half of the card at most, however many pictures it has: the words keep the rest */
                              width: many ? (ctx.compact ? `min(5.5rem, calc((50cqi + ${(items.length - 1) * 1.25}rem) / ${items.length}))` : `clamp(3.5rem, (100cqi - 14rem) / ${pics.length}, 11rem)`) : "100%", /* (a narrow card keeps room for its words) */
                              aspectRatio: "3/4",
                              border: `2px solid ${ink}`,
                              borderRadius: k === 0 && shape === "arch" ? "999px 999px var(--sf-ri) var(--sf-ri)" : "var(--sf-ri)",
                              transform: k === 0 ? (shape === "tilt" || many ? `rotate(${tilts[0]}deg)` : undefined) : `rotate(${tilts[k % tilts.length]}deg)`,
                              marginInlineStart: j === 0 ? 0 : ctx.compact ? "-1.25rem" : "-2.25rem",
                              zIndex: k + 1,
                              background: src ? "#000" : "rgba(255,255,255,0.55)",
                            }}
                          >
                            {src && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img {...imgLoad} {...pictureProps(src, PIC_SIZES.card)} alt="" className="h-full w-full object-cover" style={k === 0 ? picStyle(pos) : picFill(pos)} />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                  if (spread) {
                    const left = Math.ceil(pics.length / 2);
                    return (
                      <div dir="ltr" className="flex w-full items-center justify-between gap-6 [@container(max-width:28rem)]:flex-col">
                        {group(pics.slice(0, left), 0)}
                        <div dir={ctx.lang === "ar" ? "rtl" : "ltr"}>{textBlock}</div>
                        {group(pics.slice(left), left)}
                      </div>
                    );
                  }
                  return (
                    <>
                      {textBlock}
                      {group(pics, 0)}
                    </>
                  );
                })()}
              </div>
            );
          }

          if (rich) {
            /* The text sits on a frosted panel in a corner, so the product in the picture is never covered */
            const dark = b.panel === "dark";
            const family = displayFamily[b.font ?? "default"];
            const small = displayFamily[b.textFont ?? "default"];
            const customPanel = !!b.panelColor && /^#[0-9a-f]{6}$/i.test(b.panelColor);
            const panelStyle = { ...(customPanel ? { background: `color-mix(in srgb, ${b.panelColor} var(--sf-panelmix, 72%), transparent)` } : {}), color: words };
            const btn = `mt-5 inline-flex w-fit items-center rounded-[var(--sf-btn)] px-6 py-2.5 text-sm font-semibold transition hover:-translate-y-0.5 ${b.buttonStyle === "outline" ? "border" : "text-white"}`;
            /* an outline button in his color where it reads on the panel (else the panel's words color); a filled one keeps readable words */
            const accentHex = hex(b.accent) || hex(ctx.config.theme.accent || primary);
            const btnStyle = b.buttonStyle === "outline" ? ((faded ? !b.accent || readsOn("#ffffff", b.accent) : b.accent && !ownC(b.accent)) /* (a theme's dark button color as an outline over a picture under its dark fade: the banner's words color) */ ? { color: "inherit", borderColor: "currentColor" } : { color: accentWords, borderColor: accentWords }) : { background: accent, color: b.accent ? onBtn(b.accent) : accentHex ? onColor(accentHex) : "#ffffff" };
            return (
              <div key={n} data-item={itemOf(b)} data-sf-own={itemsOwn?.[s.items.indexOf(b)]} className={`grid grid-cols-[minmax(0,1fr)] ${shell}`} style={bg}>
                {photo}
                <div
                  data-sf-textpanel=""
                  className={`max-w-[min(80%,24rem)] rounded-[22px] px-8 py-7 backdrop-blur-[8px] ${corner[b.position ?? "top-start"]} ${customPanel ? "" : dark ? "bg-[rgba(18,14,11,.55)]" : "bg-[rgba(255,245,248,.72)]"}`}
                  style={panelStyle}
                >
                  {eyebrow && <p className="text-xs tracking-wide" style={{ fontFamily: small, color: ownC(b.eyebrowColor) || (b.accent && !ownC(b.accent) ? "inherit" : accentWords), fontSize: b.textSize ? Math.round(b.textSize * 0.8) : b.textFont && b.textFont !== "default" ? 20 : undefined , ...tx(b.styles?.eyebrow) }}><Say>{eyebrow}</Say></p>}
                  {title && (
                    <h3 className="mt-1 leading-tight" style={{ fontFamily: family, fontWeight: 700, color: ownC(b.titleColor) || "inherit", fontSize: fitTitle(scaled(b.titleSize ?? 84, ctx.compact), 10, title, "panel", b.font && b.font !== "default" ? family : headingFamily(ctx.config.theme)), ...titleWrap, overflowWrap: "break-word", ...tx(b.styles?.title) }}>
                      <Say>{title}</Say>
                    </h3>
                  )}
                  {text && <p className="mt-2 leading-relaxed" style={{ fontFamily: small, color: ownC(b.textColor), fontSize: b.textSize ?? (b.textFont && b.textFont !== "default" ? 20 : 15) , ...tx(b.styles?.text) }}><Say>{text}</Say></p>}
                  {button &&
                    (go ? (
                      <a {...linkProps(link, ctx, named)} className={btn} style={btnStyle}>
                        <Say>{button}</Say>
                      </a>
                    ) : (
                      <span className={btn} style={btnStyle} onClick={dgo}>
                        <Say>{button}</Say>
                      </span>
                    ))}
                </div>
              </div>
            );
          }

          /* "center": the words sit in the middle of the picture, on an even dark fade, with the small line above the title and
             the button in the banner's own color (white when none is set); its corners follow the store's corner setting */
          const middle = b.position === "center";
          const own = middle && !!b.accent;
          /* a white button takes the store's own button color when he set one (ownButton); every corner follows the buttons' shape */
          const ob = own ? null : ownButton(ctx);
          const plainBtn = `mt-4 inline-flex w-fit items-center gap-2 px-5 py-2.5 text-sm font-extrabold shadow-lg ${own && b.buttonStyle === "outline" ? "border-2" : own || ob ? "" : "bg-white text-royal"}`;
          const plainBtnStyle: React.CSSProperties | undefined = !own ? { borderRadius: "var(--sf-btn)", ...(ob ?? {}) } : b.buttonStyle === "outline" ? (ownC(b.accent) && !(faded && readsOn("#ffffff", b.accent)) ? { borderRadius: "var(--sf-btn)", borderColor: b.accent, color: b.accent } : { borderRadius: "var(--sf-btn)", borderColor: "currentColor" }) : { borderRadius: "var(--sf-btn)", background: b.accent, color: inkOnFill(ctx.config.theme, b.accent!) };
          return (
            <div key={n} data-item={itemOf(b)} data-sf-own={itemsOwn?.[s.items.indexOf(b)]} className={shell} style={bg}>
              {photo}
              <span aria-hidden className={`absolute inset-0 -z-10 ${middle ? "bg-black/40" : "bg-gradient-to-t from-black/65 via-black/15 to-transparent"}`} />
              <div data-sf-mid={middle ? "" : undefined} className={`flex min-h-full flex-col p-6 ${middle ? "items-center justify-center text-center" : "justify-end"}`} style={{ color: words }}>
                {/* the small line above the title, in every text place (it showed only in the middle before) */}
                {eyebrow && <p className={`mb-2 font-bold drop-shadow ${/[؀-ۿ]/.test(eyebrow) ? "" : "uppercase tracking-[0.18em]"}`} style={{ color: ownC(b.eyebrowColor) || "inherit", fontSize: b.eyebrowSize ? scaled(b.eyebrowSize, ctx.compact) : 13, fontFamily: b.textFont && b.textFont !== "default" ? displayFamily[b.textFont] : undefined, ...tx(b.styles?.eyebrow) }}><Say>{eyebrow}</Say></p>}
                {title && <h3 className="font-extrabold leading-tight drop-shadow" style={{ fontFamily: displayFamily[b.font ?? "default"], color: ownC(b.titleColor) || "inherit", fontSize: fitTitle(scaled(b.titleSize ?? 84, ctx.compact), 13, title, "banner", b.font && b.font !== "default" ? displayFamily[b.font] : headingFamily(ctx.config.theme)), ...titleWrap, overflowWrap: "break-word", ...tx(b.styles?.title) }}><Say>{title}</Say></h3>}
                {/* his text color, size, font and look as the panel sets them (they were left out here: the box said one color, the
                    banner showed white) */}
                {text && <p className={`mt-1.5 max-w-[85%] leading-relaxed ${b.textSize ? "" : "text-sm"} ${ownC(b.textColor) ? "" : "opacity-90"} ${middle ? "drop-shadow" : ""}`} style={{ color: ownC(b.textColor), fontSize: b.textSize, fontFamily: b.textFont && b.textFont !== "default" ? displayFamily[b.textFont] : undefined, ...tx(b.styles?.text) }}><Say>{text}</Say></p>}
                {button &&
                  (go ? (
                    <a {...linkProps(link, ctx, named)} className={`${plainBtn} transition hover:-translate-y-0.5`} style={plainBtnStyle}>
                      <Say>{button}</Say>
                      {icons.arrow}
                    </a>
                  ) : (
                    <span className={plainBtn} style={plainBtnStyle} onClick={dgo}>
                      <Say>{button}</Say>
                      {icons.arrow}
                    </span>
                  ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function Slides({ s, ctx }: { s: Extract<SectionConfig, { type: "slides" }>["settings"]; ctx: Ctx }) {
  const imgLoad = useImgLoad();
  const list = (s.slides ?? []).filter((x) => x.image);
  const itemOf = itemNames(s.slides);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const idx = list.length ? i % list.length : 0;
  const seconds = Math.max(2, s.seconds || 5);
  const run = (s.autoplay ?? true) && list.length > 1;
  useEffect(() => {
    if (!run || paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => {
      if (!document.hidden) setI((v) => v + 1);
    }, seconds * 1000);
    return () => clearInterval(t);
  }, [run, paused, seconds, list.length, i]);
  const go = (dir: 1 | -1) => setI((v) => (v % list.length + dir + list.length) % list.length);

  if (!list.length) {
    /* Only the merchant, in the designer, sees where the pictures will go */
    if (!ctx.design) return null;
    return (
      <section className={section(ctx.compact)}>
        <div className="grid aspect-[3/1] place-items-center rounded-[var(--sf-r)] border-2 border-dashed border-sf-primary/40 text-sm font-semibold text-[var(--sf-primarytext,var(--sf-primary))]">
          {ctx.lang === "ar" ? "صور متحركة: أضف صورك أو ملفات GIF من القائمة الجانبية" : "Animated pictures: add your pictures or GIFs from the side panel"}
        </div>
      </section>
    );
  }

  /* a picture's own words (title, a line, a button), in the visitor's language only; a button needs somewhere to lead */
  const wordsOf = (x: (typeof list)[number]) => {
    const title = inLang(x.title, ctx.lang).trim();
    const text = inLang(x.text, ctx.lang).trim();
    const button = x.link?.trim() ? inLang(x.button, ctx.lang).trim() : "";
    return title || text || button ? { title, text, button } : null;
  };
  const worded = list.some((x) => wordsOf(x));
  /* on a phone a wide strip has no room for words: it grows taller when a picture has some */
  const ratio = ctx.compact ? (worded ? "aspect-[4/3]" : "aspect-[16/9]") : s.ratio === "standard" ? "aspect-[2/1]" : "aspect-[3/1]";
  /* the pictures lie on each other in one grid cell, their words in its flow: long words make the block taller, they are never cut */
  const arrow = "absolute top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-fg shadow-md backdrop-blur transition hover:scale-105 hover:bg-white";
  return (
    <section className={section(ctx.compact)}>
      {/* (the pictures lie in one grid place, and the box is clipped, not hidden, where the browser knows it: it grows when a
          picture's words are taller than its shape, as the promo banners do, and a title is never cut off) */}
      <div className={`relative isolate grid grid-cols-[minmax(0,1fr)] overflow-hidden rounded-[var(--sf-r)] bg-black/5 supports-[overflow:clip]:overflow-clip ${ratio}`} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} /* reached with the keyboard: the picture stays while he is on it */ onFocus={(e) => { if (e.target.matches(":focus-visible")) setPaused(true); }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setPaused(false); }}>
        {list.map((x, n) => {
          const img = (
            // eslint-disable-next-line @next/next/no-img-element
            <img {...imgLoad} {...pictureProps(x.image, PIC_SIZES.full)} alt="" className="absolute inset-0 h-full w-full object-cover" style={picFill(x.pos)} />
          );
          const w = wordsOf(x);
          /* with a button, the button leads (the picture itself is not a second link) */
          const whole = x.link && !ctx.design && !w?.button;
          return (
            /* only the picture shown takes a press or the keyboard (inert): the others lie over it, unseen */
            <div key={n} data-item={itemOf(x)} className="relative col-start-1 row-start-1 grid min-w-0 grid-cols-1 transition-opacity duration-700" style={{ opacity: n === idx ? 1 : 0, pointerEvents: n === idx ? undefined : "none" }} aria-hidden={n !== idx} inert={n !== idx}>
              {whole ? (
                <a {...linkProps(x.link, ctx)} className="absolute inset-0 block" tabIndex={n === idx ? 0 : -1}>
                  {img}
                </a>
              ) : (
                img
              )}
              {w && (
                <>
                  {/* a soft dark fade under the words so they read on any picture */}
                  <span aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent" />
                  <div data-sf-slidewords="" className={`pointer-events-none relative self-end pt-6 text-white ${ctx.compact ? /* clear of the arrows */ (list.length > 1 ? "px-14 pb-9" : "px-5 pb-9") : "max-w-xl px-14 pb-12"}`}>
                    {w.title && <h3 className={`font-extrabold leading-tight ${ctx.compact ? "text-xl" : "text-3xl"}`} style={{ fontFamily: "var(--sf-heading)" }}><Say>{w.title}</Say></h3>}
                    {w.text && <p className={`mt-2 leading-relaxed opacity-90 ${ctx.compact ? "text-sm" : "text-base"}`}><Say>{w.text}</Say></p>}
                    {w.button && (
                      x.link && !ctx.design ? (
                        <a {...linkProps(x.link, ctx)} tabIndex={n === idx ? 0 : -1} className={`${n === idx ? "pointer-events-auto" : ""} mt-4 inline-flex min-h-[44px] items-center gap-2 bg-white px-6 py-2.5 text-sm font-extrabold text-black transition hover:-translate-y-0.5`} style={{ borderRadius: "var(--sf-pill)" }}><Say>{w.button}</Say>{icons.arrow}</a>
                      ) : (
                        <span className={`${n === idx ? "pointer-events-auto" : ""} mt-4 inline-flex min-h-[44px] items-center gap-2 bg-white px-6 py-2.5 text-sm font-extrabold text-black`} style={{ borderRadius: "var(--sf-pill)" }} onClick={designOpen(x.link, ctx)}><Say>{w.button}</Say>{icons.arrow}</span>
                      )
                    )}
                  </div>
                </>
              )}
            </div>
          );
        })}
        {list.length > 1 && (
          <>
            {([-1, 1] as const).map((dir) => (
              <button
                key={dir}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  go(dir);
                }}
                aria-label={dir === -1 ? (ctx.lang === "ar" ? "السابق" : "Previous") : ctx.lang === "ar" ? "التالي" : "Next"}
                data-sf-slidearrow=""
                className={`${arrow} ${dir === -1 ? "start-3" : "end-3"}`}
              >
                <span className={dir === -1 ? "rotate-180" : ""}>{icons.arrow}</span>
              </button>
            ))}
            <div className="pointer-events-none absolute inset-x-0 bottom-3 z-10 flex justify-center gap-1.5 [&>*]:pointer-events-auto">
              {list.map((_, n) => (
                <button
                  key={n}
                  type="button"
                  aria-label={`${n + 1} / ${list.length}`}
                  aria-current={n === idx}
                  onClick={(e) => {
                    e.stopPropagation();
                    setI(n);
                  }}
                  className={`h-2 rounded-full bg-white shadow transition-all ${n === idx ? "w-6 opacity-95" : "w-2 opacity-60"}`}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
