"use client";

/* The blocks made of his pictures: tiles, banners and slides. */

import { useEffect, useState } from "react";
import type { Lang } from "../content";
import { displayFamily, headingFamily, type SectionConfig } from "./config";
import { icons, onColor, picFill, picStyle } from "./parts";
import { fitTitle } from "./titleFit";
import { bannerInk, bannerSurface, hex, readsOn, stopsOf } from "./footerColors";
import { bannerPics } from "./config";
import { itemNames } from "./moveKeys";
import { gridSizes, pictureProps, PIC_SIZES } from "../picture";
import { type Ctx, ringColor, scaled, tx, pageOf, linkProps, designOpen, section, Say, ownButton, inLang, Heading, ownKept, inkFor, accentFor, surfaceInk, tileGone, type Settings, useImgLoad } from "./sectionBase";

/** Animated pictures: his own pictures or GIFs, one at a time, with arrows, dots and optional links. */
/* ---------------- Picture tiles ---------------- */

export function Tiles({ s, ctx }: { s: Extract<SectionConfig, { type: "tiles" }>["settings"]; ctx: Ctx }) {
  const imgLoad = useImgLoad();
  /* a tile that leads to a category or a product the store no longer has is left out for customers (tileGone; the
     designer still shows it, and its link picker marks it) */
  const list = (s.items ?? []).filter((x) => x.image && (ctx.design || !tileGone(x.link, ctx.data)));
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
  /* On a phone the row keeps 2 to 4 pictures (more columns on the computer, more on the phone) so each stays easy to tap */
  const want = s.columns || 4;
  const cols = Math.min(ctx.compact ? (want >= 8 ? 4 : want >= 5 ? 3 : 2) : want, list.length);
  /* many pictures in a row: tighter gaps and a smaller name */
  const dense = ctx.compact ? cols >= 3 : cols >= 6;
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
        <div className={`grid ${dense ? "gap-x-3 gap-y-6" : ctx.compact ? "gap-x-6 gap-y-8" : "gap-8"}`} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {list.map((x, n) => {
            const label = inLang(x.label, ctx.lang);
            const body = (
              <div className={`group flex flex-col items-center ${dense ? "px-1" : "px-3"}`}>
                <div className="aspect-square w-full overflow-hidden rounded-full" style={{ outline: `1px solid ${ringColor}`, outlineOffset: dense ? 4 : 8 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img {...imgLoad} {...pictureProps(x.image, gridSizes(cols))} alt={label} className="h-full w-full object-cover" style={picFill(x.pos)} />
                </div>
                {label && <span className={`${dense ? "mt-3" : "mt-5"} text-center`} style={{ fontFamily: "var(--sf-heading)", fontSize: dense ? (ctx.compact ? 13 : 16) : ctx.compact ? 18 : 22 }}><Say>{label}</Say></span>}
                {/* its own short text and button under the name (empty: none; a button needs a link) */}
                {inLang(x.text, ctx.lang).trim() && <span className={`mt-1 text-center leading-snug text-sf-text/75 ${dense ? "line-clamp-2 text-[11px]" : "line-clamp-3 text-sm"}`}><Say>{inLang(x.text, ctx.lang).trim()}</Say></span>}
                {x.link?.trim() && inLang(x.button, ctx.lang).trim() && <span className={`mt-2 inline-flex items-center gap-1 font-bold text-[var(--sf-primarytext,var(--sf-primary))] ${dense ? "text-[11px]" : "text-sm"}`}><Say>{inLang(x.button, ctx.lang).trim()}</Say>{icons.arrow}</span>}
              </div>
            );
            return x.link && !ctx.design ? <a key={n} data-item={itemOf(x)} {...linkProps(x.link, ctx, [x.label?.en, x.label?.ar])} className="block">{body}</a> : <div key={n} data-item={itemOf(x)} onClick={designOpen(x.link, ctx)}>{body}</div>;
          })}
        </div>
      </section>
    );
  }
  /* «شكل الاسم» / "Name look" (classic tiles): on a dark fade over the picture (default), on a small white label, or under the picture */
  const look = editorial ? "shade" : s.nameLook ?? "shade";
  /* a big tile takes two columns and two rows (only when the row has room for it) */
  const bigOk = cols >= 3 || (ctx.compact && cols >= 2);
  return (
    <section className={`relative isolate ${section(ctx.compact)}`}>
      {title && <Heading title={title} ctx={ctx} more={editorial} link={s.link || undefined} />}
      <div className={`grid ${dense ? "gap-3" : editorial ? "gap-5" : "gap-4"}`} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridAutoFlow: "row dense" }}>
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
          const frame = `group relative overflow-hidden bg-black/5 ${editorial ? `rounded-[4px] ${ctx.compact ? (big ? "h-[420px]" : "h-[200px]") : big ? "h-[540px]" : "h-[260px]"}` : "aspect-[4/5] rounded-[var(--sf-r)]"}`;
          const words = (onPic: boolean) => (
            <>
              <span className={`line-clamp-2 break-words ${big && !dense ? "text-lg" : ""}`}><Say>{label}</Say></span>
              {line && <span className={`mt-1 block font-normal leading-snug ${onPic ? "opacity-90" : "text-sf-text/75"} ${dense && !big ? "line-clamp-2 text-[11px]" : "line-clamp-3 text-xs"}`}><Say>{line}</Say></span>}
              {onPic && btn}
            </>
          );
          const pic = (
            <div className={frame}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img {...imgLoad} {...pictureProps(x.image, gridSizes(cols, big ? 2 : 1))} alt={label} className="h-full w-full object-cover" style={picFill(x.pos)} />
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
                  <span className={`absolute bottom-3 start-3 max-w-[calc(100%-1.5rem)] rounded-[10px] bg-white text-black shadow-sm ${dense ? "px-2.5 py-1.5 text-xs" : "px-3.5 py-2 text-sm"} font-bold`}>
                    {words(false)}
                    {textBtn(true)}
                  </span>
                ) : (
                  <span className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent font-bold text-white ${dense ? "px-2 pb-2 pt-8 text-xs" : "px-4 pb-3 pt-10 text-sm"}`}>{words(true)}</span>
                ))}
            </div>
          );
          /* the name under the picture: no fade over it */
          const body = look === "under" && (label || line || button) ? (
            <div>
              {pic}
              <div className={`${dense ? "mt-2 text-xs" : "mt-3 text-sm"} font-bold`}>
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
  const imgLoad = useImgLoad();
  /* the designer keeps every banner, so he can click one to fill it in */
  const list = (s.items ?? []).filter((b) => ctx.design || bannerShows(b, ctx.lang, ctx.shop ?? ""));
  const itemOf = itemNames(s.items);
  if (!list.length) {
    if (!ctx.design) return null;
    return (
      <section className={section(ctx.compact)}>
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
  /* (it takes part in the banner's height, so a banner too short for its words grows and the panel is never cut) */
  const corner = { "top-start": "m-6 self-start justify-self-start", "top-end": "m-6 self-start justify-self-end", "bottom-start": "m-6 self-end justify-self-start", "bottom-end": "m-6 self-end justify-self-end", center: "my-6 place-self-center text-center" };
  return (
    <section className={section(ctx.compact)}>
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
          const sizeClass = tall ? (ctx.compact ? "h-[420px]" : "h-[600px]") : ctx.compact ? "aspect-[4/3]" : ratio;
          const photo = b.image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img {...imgLoad} {...pictureProps(b.image, bannerSizes)} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" style={picStyle(b.pos)} />
          );
          const shell = `relative isolate overflow-hidden rounded-[var(--sf-r)] [container-type:inline-size] ${sizeClass}`;
          /* no picture (or he removed his): the default Bastah look, in the store's own color, whatever theme is on */
          const plain = ctx.data.color || "#ae72ff";
          /* it fades into the Lavender tint #dcc6ff; bannerSurface in footerColors.ts mirrors this */
          const bg = { background: b.image ? "#000" : `linear-gradient(135deg, ${plain}, color-mix(in srgb, ${plain} 60%, #dcc6ff))` };
          /* his own colors for the words, where they read on what the words sit on; one that vanishes there gives way to the usual color */
          const surface = bannerSurface(b, primary, ctx.data.color);
          /* the banner's own words color (the panel's, or white), where it reads there; else the page text's rule picks one */
          const words = bannerInk(b, primary, ctx.data.color);
          /* the store's accent as words on a frosted panel: kept where it reads on what the panel really shows, else the page text's rule */
          const accentWords = b.accent || !rich ? accent : accentFor(ctx, surface);
          const ownC = (c?: string) => (c && ownKept(c, surface) ? c : undefined);
          /* a filled button keeps white words unless they vanish on his button color */
          const onBtn = (c?: string) => (c && !readsOn("#ffffff", c) ? onColor(c) : "#ffffff");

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
              <div key={n} data-item={itemOf(b)} className={`relative flex items-center justify-between gap-4 overflow-hidden [container-type:inline-size] ${ctx.compact ? "min-h-[220px] p-5" : "min-h-[300px] p-8"}`} style={{ background: cardBg, color: ink, ...surfaceInk(ctx, cardBg), border: `2px solid ${ink}`, borderRadius: "var(--sf-r2)", gridColumn: cardMode && !ctx.compact && list.length % 2 === 1 && n === list.length - 1 ? "1 / -1" : undefined }}>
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
                              width: many ? (ctx.compact ? `min(5.5rem, calc((50cqi + ${(items.length - 1) * 1.25}rem) / ${items.length}))` : "11rem") : "100%",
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
                      <div dir="ltr" className="flex w-full items-center justify-between gap-6">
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
            const panelStyle = { ...(customPanel ? { background: `color-mix(in srgb, ${b.panelColor} 72%, transparent)` } : {}), color: words };
            const btn = `mt-5 inline-flex w-fit items-center rounded-[var(--sf-btn)] px-6 py-2.5 text-sm font-semibold transition hover:-translate-y-0.5 ${b.buttonStyle === "outline" ? "border" : "text-white"}`;
            /* an outline button in his color where it reads on the panel (else the panel's words color); a filled one keeps readable words */
            const accentHex = hex(b.accent) || hex(ctx.config.theme.accent || primary);
            const btnStyle = b.buttonStyle === "outline" ? (b.accent && !ownC(b.accent) ? { color: "inherit", borderColor: "currentColor" } : { color: accentWords, borderColor: accentWords }) : { background: accent, color: b.accent ? onBtn(b.accent) : accentHex ? onColor(accentHex) : "#ffffff" };
            return (
              /* (overflow-clip, not hidden, where the browser knows it: a box with a set shape grows with what is in it only while it can't scroll) */
              <div key={n} data-item={itemOf(b)} className={`grid grid-cols-[minmax(0,1fr)] ${shell} supports-[overflow:clip]:overflow-clip ${tall ? (ctx.compact ? "!h-auto min-h-[420px]" : "!h-auto min-h-[600px]") : ""}`} style={bg}>
                {photo}
                <div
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
          const plainBtnStyle: React.CSSProperties | undefined = !own ? { borderRadius: "var(--sf-btn)", ...(ob ?? {}) } : b.buttonStyle === "outline" ? (ownC(b.accent) ? { borderRadius: "var(--sf-btn)", borderColor: b.accent, color: b.accent } : { borderRadius: "var(--sf-btn)", borderColor: "currentColor" }) : { borderRadius: "var(--sf-btn)", background: b.accent, color: onColor(b.accent!) };
          return (
            /* (it grows with its words too, as the panel's banner above) */
            <div key={n} data-item={itemOf(b)} className={`grid grid-cols-[minmax(0,1fr)] ${shell} supports-[overflow:clip]:overflow-clip ${tall ? (ctx.compact ? "!h-auto min-h-[420px]" : "!h-auto min-h-[600px]") : ""}`} style={bg}>
              {photo}
              <span aria-hidden className={`absolute inset-0 -z-10 ${middle ? "bg-black/40" : "bg-gradient-to-t from-black/65 via-black/15 to-transparent"}`} />
              <div className={`flex flex-col p-6 ${middle ? "items-center justify-center text-center" : "justify-end"}`} style={{ color: words }}>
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
            <div key={n} data-item={itemOf(x)} className="relative col-start-1 row-start-1 flex min-w-0 flex-col justify-end transition-opacity duration-700" style={{ opacity: n === idx ? 1 : 0, pointerEvents: n === idx ? undefined : "none" }} aria-hidden={n !== idx} inert={n !== idx}>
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
                  <div className={`pointer-events-none relative w-full pt-6 text-white ${ctx.compact ? /* clear of the arrows */ (list.length > 1 ? "px-14 pb-9" : "px-5 pb-9") : "max-w-xl px-14 pb-12"}`}>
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
                className={`${arrow} ${dir === -1 ? "start-3" : "end-3"}`}
              >
                <span className={dir === -1 ? "rotate-180" : ""}>{icons.arrow}</span>
              </button>
            ))}
            <div className="absolute inset-x-0 bottom-3 z-10 flex justify-center gap-1.5">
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
