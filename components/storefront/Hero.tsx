"use client";

/* The main cover at the top of the home page. */

import { Fragment, useContext, useEffect, useMemo, useRef, useState } from "react";
import { heroTitleFamily, type HeroBg, type SectionConfig } from "./config";
import { icons, onColor, picFill, picStyle, ProductImage } from "./parts";
import { TONE_HUES } from "./NoPhoto";
import type { StoreProduct } from "./useStoreData";
import { videoEmbed, videoOf } from "./video";
import { dimOn, legibleOn, readsOn } from "./footerColors";
import { onShowSlide } from "./slideSignal";
import { pictureProps, PIC_SIZES } from "../picture";
import { type Ctx, latinItalic, ringColor, scaled, tx, WrittenPrice, HeroBtn, bleed, Say, ownButton, inLang, Pick, ownKept, inkFor, accentFor, surfaceInk, useBeforePaint, FitTitle, FirstSection, LATER_IMG, useImgLoad } from "./sectionBase";
import { heroLine } from "./promises";
import { buyablePick } from "./ProductCard";

/* A previous or next button of the hero's backgrounds. Previous sits at the start of the reading direction, next at the end. */
function HeroArrow({ dir, ctx, go }: { dir: 1 | -1; ctx: Ctx; go: (dir: 1 | -1) => void }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        go(dir);
      }}
      aria-label={dir === -1 ? (ctx.lang === "ar" ? "السابق" : "Previous") : ctx.lang === "ar" ? "التالي" : "Next"}
      className="grid h-9 w-9 place-items-center rounded-full bg-white/85 text-fg shadow-md backdrop-blur transition hover:scale-105 hover:bg-white"
    >
      <span className={dir === -1 ? "rotate-180" : ""}>{icons.arrow}</span>
    </button>
  );
}

export function Hero({ id, s: given, ctx }: { id: string; s: Extract<SectionConfig, { type: "hero" }>["settings"]; ctx: Ctx }) {
  const imgLoad = useImgLoad();
  /* the page's first block: an edge-to-edge cover here gets extra room at its top under a see-through header (--sf-over) */
  const firstBlock = useContext(FirstSection);
  /* the default cover line without its delivery promise, for a store that does not deliver (heroLine) */
  const delivers = ctx.sells.delivers;
  const s = useMemo(() => {
    const subtitle = heroLine(given.subtitle, delivers);
    return subtitle === given.subtitle ? given : { ...given, subtitle };
  }, [given, delivers]);
  /* the products he picked for the cards, in his order. Never picked: the first ones. Picked and then all taken off: no cards
     (the designer shows a dashed place for them) */
  const chosen = Array.isArray(s.cardIds);
  const picked = (s.cardIds ?? []).map((pid) => ctx.data.products.find((p) => p.id === pid)).filter((p): p is StoreProduct => !!p);
  /* one big picture needs one buyable product; a fan or a row needs two to look like a stack */
  const enough = (s.cardLook?.arrange ?? "fan") === "single" ? 1 : 2;
  const real = chosen ? picked.slice(0, 3) : buyablePick(ctx.data.products, 3, enough);
  /* With no products yet, empty cards keep the banner from looking bare: three shades of the store's own colour (NoPhoto.tsx
     StoreToneContext; the hues only pick the shade). The one big picture is not drawn empty on the store: it is a bare card
     floating on the cover; the designer still shows its place */
  const tiles: StoreProduct[] = real.length || chosen || (enough === 1 && !ctx.design) ? real : [TONE_HUES[0], TONE_HUES[2], TONE_HUES[1]].map((hue, i) => ({ id: -i - 1, name: "", category: "", price: null, sale: null, featured: false, quantity: 0, hue }));
  const primary = ctx.config.theme.primary || ctx.data.color;
  const bgs = s.backgrounds?.length ? s.backgrounds : [{ kind: "color" as const, color: "", image: "" }];
  const [shown, setShown] = useState(0);
  const [paused, setPaused] = useState(false);
  const idx = shown % bgs.length;
  const seconds = Math.max(2, s.seconds || 5);
  const run = (s.autoplay ?? true) && bgs.length > 1;
  /* Pictures with words of their own: the words' place keeps the height of the tallest words shown so far, so the cover
     doesn't get shorter and taller again from one picture to the next (designer notes); it starts again when the words,
     their sizes, the language or the screen change */
  const wordsBox = useRef<HTMLDivElement>(null);
  const steadySig = JSON.stringify([ctx.lang, ctx.compact, s.title, s.subtitle, s.button, s.eyebrow, s.sizes, s.height, s.textPos, bgs.map((b) => [b.title, b.subtitle, b.button, b.textPos])]);
  const tallest = useRef({ sig: "", h: 0 });
  if (tallest.current.sig !== steadySig) tallest.current = { sig: steadySig, h: 0 };
  const [, grew] = useState(0);
  useBeforePaint(() => {
    const el = wordsBox.current;
    if (!el || bgs.length < 2) return;
    const h = el.offsetHeight;
    if (h > tallest.current.h + 1) {
      tallest.current.h = h;
      grew((n) => n + 1);
    }
  });
  /* The size of a text of the hero: the one he set with + and -, or the theme's own */
  const sz = (key: "title" | "subtitle" | "eyebrow" | "price" | "detail" | "button", def: number) => scaled(s.sizes?.[key] ?? def, ctx.compact);
  /* His own color for one text, where it reads on what that text sits on (`on`: a color, a gradient, or "" for a picture);
     one that vanishes there (the same color as the cover, or too close) gives way to the automatic color */
  const colorOn = (key: keyof NonNullable<typeof s.colors>, on: string) => {
    const c = s.colors?.[key];
    return c && ownKept(c, on) ? c : undefined;
  };
  const pageBg = ctx.config.theme.background;
  /* the page's text color as the store draws it (an automatic one where his vanishes on the background) */
  const pageInk = legibleOn(ctx.config.theme.text, pageBg);
  /* the most lines the title takes before it is made smaller (see FitTitle) */
  const titleLines = ctx.compact ? 5 : 4;
  /* A button's words: in this language, else the other one, like every text of the store (a cover written only in Arabic
     keeps its button in English). Empty in both (or only spaces): no button, never an empty pill; the designer keeps a
     faint place to click for the main one. */
  const btnText = (b?: { en: string; ar: string }) => inLang(b, ctx.lang).trim();
  /* A button shows only with somewhere to go, like a header link: the main one leads to the products when he never chose
     (a cleared choice too); the second one needs its own, or it is hidden, to customers and in the preview alike (the
     designer says so on the button's settings). */
  const link1 = s.link?.trim() || ctx.shop || "";
  const button1 = link1 ? btnText(s.button) : "";
  const button2 = s.link2?.trim() ? btnText(s.button2) : "";

  /* The backgrounds change by themselves, one after the other, in the order the merchant set. */
  useEffect(() => {
    if (!run || paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => {
      if (!document.hidden) setShown((v) => v + 1);
    }, seconds * 1000);
    return () => clearInterval(t);
    /* `shown` is here so that using the arrows or dots starts a fresh countdown */
  }, [run, paused, seconds, bgs.length, shown]);

  const go = (dir: 1 | -1) => setShown((v) => (v % bgs.length + dir + bgs.length) % bgs.length);

  /* in the designer: the slide he is changing shows, and stays a while before the others slide on again */
  const editing = !!ctx.design;
  useEffect(() => {
    if (!editing) return;
    let rest: ReturnType<typeof setTimeout> | undefined;
    const off = onShowSlide(id, (i) => {
      setShown(i);
      setPaused(true);
      clearTimeout(rest);
      rest = setTimeout(() => setPaused(false), 8000);
    });
    return () => { off(); clearTimeout(rest); };
  }, [editing, id]);

  /* The pop layout: a sticker chip, a heavy title with one colored word, two chunky buttons, and a collage (a blob, an arch photo,
     a tilted photo and a round sticker). Without photos the collage shows flat colored shapes. */
  if (s.layout === "pop") {
    const l = ctx.lang;
    const pick = (b?: { en: string; ar: string }) => inLang(b, l);
    const ink = "var(--sf-text)";
    const pc = s.popColors ?? {};
    const accentC = pc.accent || "#f2457f";
    const blobC = pc.blob || "#c9b6ff";
    const stickerC = pc.sticker || "#ffe36e";
    const eyebrow = pick(s.eyebrow);
    const sticker = pick(s.sticker);
    const accentWords = pick(s.accentWord).split(/\s+/).filter(Boolean);
    const words = inLang(s.title, l).split(/\s+/).filter(Boolean);
    const open = (field: string) => (ctx.design ? (e: React.MouseEvent) => { e.stopPropagation(); ctx.design!.select(id, field); } : undefined);
    const btn = "inline-flex items-center border-2 px-8 py-3.5 font-bold transition hover:-translate-y-0.5";
    return (
      <section className={ctx.compact ? "px-4 pt-6" : "px-8 pt-10"}>
        <div className={`grid items-center gap-8 ${ctx.compact ? "" : "md:grid-cols-2"}`}>
          <div className={`flex flex-col gap-5 ${ctx.compact ? "items-center text-center" : "items-start"}`}>
            {eyebrow && (
              <Pick ctx={ctx} id={id} field="eyebrow">
                <span className="inline-block rounded-full border-2 px-3.5 py-1 text-xs font-bold" style={{ background: stickerC, borderColor: ink, color: colorOn("eyebrow", stickerC) || inkFor(ctx, stickerC) }}><Say>{eyebrow}</Say></span>
              </Pick>
            )}
            <Pick ctx={ctx} id={id} field="title" block>
              <FitTitle size={sz("title", 80)} lines={titleLines} className="font-extrabold tracking-[-0.01em]" style={{ fontFamily: s.titleFont ? heroTitleFamily(s.titleFont) : "var(--sf-heading)", lineHeight: 1.02, color: colorOn("title", pageBg) || "var(--sf-title)" , ...tx(s.styles?.title) }}>
                {/* The words wrap like a sentence, so a short title takes two lines instead of one word per line */}
                {words.map((w, i) => (
                  <Fragment key={i}>
                    {i > 0 && " "}
                    <span style={accentWords.includes(w) && readsOn(accentC, pageBg) ? { color: accentC } : undefined}>{w}</span>
                  </Fragment>
                ))}
              </FitTitle>
            </Pick>
            <Pick ctx={ctx} id={id} field="subtitle" block>
              <p data-sub className="max-w-md whitespace-pre-line font-medium leading-[1.7]" style={{ fontSize: sz("subtitle", 20), color: colorOn("subtitle", pageBg) , ...tx(s.styles?.subtitle) }}><Say>{inLang(s.subtitle, l)}</Say></p>
            </Pick>
            <div className={`flex flex-wrap items-center gap-3 ${ctx.compact ? "justify-center" : ""}`}>
              <Pick ctx={ctx} id={id} field="button">
                {button1 && <HeroBtn ctx={ctx} link={link1} style={{ fontSize: sz("button", 16), background: ink, borderColor: ink, color: colorOn("button", pageInk) || "var(--sf-bg)", boxShadow: `4px 4px 0 ${accentC}`, borderRadius: "var(--sf-btn)" }} className={btn}><Say>{button1}</Say></HeroBtn>}
              </Pick>
              {button2 && (
                <Pick ctx={ctx} id={id} field="button2">
                  <HeroBtn ctx={ctx} link={s.link2} style={{ fontSize: sz("button", 16), background: "#ffffff", borderColor: ink, color: inkFor(ctx, "#ffffff"), borderRadius: "var(--sf-btn)" }} className={btn}><Say>{button2}</Say></HeroBtn>
                </Pick>
              )}
            </div>
          </div>

          <div dir="ltr" className="relative mx-auto aspect-[1.05/1] w-full max-w-[34rem]">
            <span aria-hidden className="absolute inset-[5%] border-2" style={{ background: blobC, borderColor: ink, borderRadius: "58% 42% 55% 45% / 50% 55% 45% 50%" }} />
            <div onClick={open("photo")} className={`absolute right-[7%] top-[9%] w-[47%] overflow-hidden border-2 bg-[#ece4dc] ${ctx.design ? "cursor-pointer" : ""}`} style={{ aspectRatio: "3/4", borderColor: ink, borderRadius: "999px 999px var(--sf-ri) var(--sf-ri)" }}>
              {s.photo && (
                // eslint-disable-next-line @next/next/no-img-element
                <img {...imgLoad} {...pictureProps(s.photo, PIC_SIZES.card)} alt="" className="h-full w-full object-cover" style={picStyle(s.photoPos)} />
              )}
            </div>
            <div onClick={open("photo2")} className={`absolute bottom-[8%] left-[6%] w-[38%] overflow-hidden border-2 ${ctx.design ? "cursor-pointer" : ""}`} style={{ aspectRatio: "3/4", background: "#bfe36a", borderColor: ink, borderRadius: "var(--sf-ri)", transform: "rotate(-7deg)" }}>
              {s.photo2 && (
                // eslint-disable-next-line @next/next/no-img-element
                <img {...imgLoad} {...pictureProps(s.photo2, PIC_SIZES.card)} alt="" className="h-full w-full object-cover" style={picStyle(s.photo2Pos)} />
              )}
            </div>
            {sticker && (
              <div onClick={open("sticker")} className={`absolute left-[3%] top-[3%] grid w-[21%] place-items-center rounded-full border-2 text-center font-extrabold leading-tight ${ctx.design ? "cursor-pointer" : ""}`} style={{ aspectRatio: "1", background: stickerC, borderColor: ink, color: inkFor(ctx, stickerC), transform: "rotate(-10deg)", whiteSpace: "pre-line", fontSize: ctx.compact ? 12 : 18 }}>
                <Say>{sticker}</Say>
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }

  /* The orbit layout: a small Latin line, a title whose marked words are in the accent color, two square buttons, and a round photo
     in three thin rings with a small price tag over its edge */
  if (s.layout === "orbit") {
    const l = ctx.lang;
    const pick = (b?: { en: string; ar: string }) => inLang(b, l);
    const pc = s.popColors ?? {};
    const gold = pc.accent || "var(--sf-primary)";
    /* the accent as a color, and as words on the page: kept where it reads there, else the page text's rule picks one */
    const goldHex = pc.accent || primary;
    const goldInk = legibleOn(goldHex, pageBg, pageInk);
    /* the price tag's color and its words (the page's background color, where that reads on the tag) */
    const tagBg = pc.sticker || "#f2eee6";
    const tagInk = legibleOn(pageBg, tagBg, inkFor(ctx, tagBg));
    const kicker = pick(s.eyebrow);
    const label = pick(s.size);
    const accentWords = pick(s.accentWord).split(/\s+/).filter(Boolean);
    const lines = inLang(s.title, l).split("\n");
    const open = (field: string) => (ctx.design ? (e: React.MouseEvent) => { e.stopPropagation(); ctx.design!.select(id, field); } : undefined);
    /* square, as this look draws them, until he picks a shape for the buttons */
    const btn = `inline-flex min-h-[44px] items-center px-9 py-4 text-[15px] font-bold transition hover:opacity-90 ${ctx.config.theme.buttonShape && ctx.config.theme.buttonShape !== "auto" ? "rounded-[var(--sf-btn)]" : ""}`;
    return (
      <section className={ctx.compact ? "px-4 pt-10" : "px-8 pt-[72px]"}>
        <div className={`grid items-center ${ctx.compact ? "gap-14" : "gap-[72px] md:grid-cols-2"}`}>
          <div className={`flex flex-col gap-6 ${ctx.compact ? "items-center text-center" : "items-start"}`}>
            {kicker && (
              <Pick ctx={ctx} id={id} field="eyebrow">
                <p dir="auto" style={{ ...latinItalic, fontSize: sz("eyebrow", 22), color: colorOn("eyebrow", pageBg) || accentFor(ctx, pageBg) , ...tx(s.styles?.eyebrow) }}>{kicker}</p>
              </Pick>
            )}
            <Pick ctx={ctx} id={id} field="title" block>
              <FitTitle size={sz("title", 80)} lines={titleLines} className="font-semibold" style={{ fontFamily: s.titleFont ? heroTitleFamily(s.titleFont) : "var(--sf-heading)", lineHeight: 1.15, color: colorOn("title", pageBg) || "var(--sf-title)" , ...tx(s.styles?.title) }}>
                {lines.map((line, i) => (
                  <span key={i} className="block">
                    {line.split(/\s+/).filter(Boolean).map((w, j) => (
                      <Fragment key={j}>
                        {j > 0 && " "}
                        <span style={accentWords.includes(w) && readsOn(goldHex, pageBg) ? { color: gold } : undefined}>{w}</span>
                      </Fragment>
                    ))}
                  </span>
                ))}
              </FitTitle>
            </Pick>
            <Pick ctx={ctx} id={id} field="subtitle" block>
              <p data-sub className="max-w-[420px] whitespace-pre-line font-light" style={{ fontSize: sz("subtitle", 18), lineHeight: 2, color: colorOn("subtitle", pageBg) || "color-mix(in srgb, var(--sf-text) 80%, var(--sf-bg))" , ...tx(s.styles?.subtitle) }}><Say>{inLang(s.subtitle, l)}</Say></p>
            </Pick>
            <div className={`flex flex-wrap items-center gap-4 ${ctx.compact ? "justify-center" : ""}`}>
              <Pick ctx={ctx} id={id} field="button">
                {button1 && <HeroBtn ctx={ctx} link={link1} className={btn} style={{ fontSize: sz("button", 15), background: gold, color: colorOn("button", goldHex) || legibleOn(pageBg, goldHex, onColor(goldHex)) }}><Say>{button1}</Say></HeroBtn>}
              </Pick>
              {button2 && (
                <Pick ctx={ctx} id={id} field="button2">
                  <HeroBtn ctx={ctx} link={s.link2} className={btn} style={{ fontSize: sz("button", 15), border: `1px solid ${gold}`, color: goldInk }}><Say>{button2}</Say></HeroBtn>
                </Pick>
              )}
            </div>
          </div>

          <div className="relative mx-auto w-full" style={{ maxWidth: ctx.compact ? 300 : 520, padding: ctx.compact ? 26 : 40 }}>
            <div className="relative aspect-square w-full">
              <span aria-hidden className="pointer-events-none absolute rounded-full" style={{ inset: ctx.compact ? -26 : -40, border: "1px dashed color-mix(in srgb, var(--sf-primary) 20%, transparent)" }} />
              <span aria-hidden className="pointer-events-none absolute rounded-full" style={{ inset: -16, border: `1px solid ${ringColor}` }} />
              <div onClick={open("photo")} className={`absolute inset-0 overflow-hidden rounded-full ${ctx.design ? "cursor-pointer" : ""}`} style={{ outline: `1px solid ${ringColor}`, outlineOffset: 8, background: "color-mix(in srgb, var(--sf-text) 6%, var(--sf-bg))" }}>
                {s.photo && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img {...imgLoad} {...pictureProps(s.photo, PIC_SIZES.half)} alt={label || pick(s.title)} className="h-full w-full object-cover" style={picFill(s.photoPos)} />
                )}
              </div>
              {(label || s.price) && (
                <div onClick={open("price")} className={`absolute bottom-[4%] start-[-6%] px-5 py-3.5 ${ctx.design ? "cursor-pointer" : ""}`} style={{ background: tagBg, color: tagInk }}>
                  {label && <p className="text-xs" style={{ color: dimOn(tagInk, tagBg, 60) }}><Say>{label}</Say></p>}
                  {s.price && <p className="font-bold" style={{ fontFamily: "var(--sf-heading)", fontSize: sz("price", 20) }}><WrittenPrice text={s.price} ctx={ctx} /></p>}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    );
  }

  /* The split layout: a big photo on one side and the text on the other. The text panel has its own color (or the first
     background color), and can hold an eyebrow, a price with its size, and a second button. */
  if (s.layout === "split") {
    const l = ctx.lang;
    const pick = (b?: { en: string; ar: string }) => inLang(b, l);
    const panel = s.panelColor || (bgs[0].kind === "color" ? bgs[0].color || primary : primary);
    const light = onColor(panel) !== "#ffffff";
    /* his own button color: on a dark panel, and in a theme from the store on a light one too, where it can be told from the panel */
    const own = ownButton(ctx);
    const picked = own && (!light || (ctx.config.theme.fx?.length && readsOn(own.background, panel))) ? own : null;
    const photoFirst = (s.photoSide ?? "start") === "start";
    /* no photo of its own: the first cover picture he uploaded (a cover switched to this layout before the designer
       carried it over) */
    const firstPic = bgs.find((b) => b.kind === "image" && b.image);
    const photo = s.photo || firstPic?.image || "";
    const photoPos = s.photo ? s.photoPos : firstPic?.pos;
    const full = !!s.fullWidth;
    const eyebrow = pick(s.eyebrow);
    const size = pick(s.size);
    const head = { fontFamily: "var(--sf-heading)" };
    /* the white button's words are Bastah's Royal purple (the designer shows the same color as "Automatic", elementForm.tsx autoColor) */
    const solid = light ? "bg-[var(--sf-primary)] text-[var(--sf-on)]" : "bg-white text-royal";
    return (
      <section className={full ? "" : ctx.compact ? "px-4 pt-4" : "px-8 pt-6"}>
        <div
          className={`grid overflow-hidden ${full ? "" : "rounded-[var(--sf-r)]"} ${ctx.compact ? "" : photoFirst ? "md:grid-cols-[1.15fr_1fr]" : "md:grid-cols-[1fr_1.15fr]"}`}
          /* the words take the page's colors where they read on the panel, else the page text's rule picks them (a light
             panel on a dark page gets dark words) */
          style={{ background: panel, color: light ? "var(--sf-text)" : "#ffffff", ...surfaceInk(ctx, panel), ...(full && !ctx.compact ? bleed() : {}) }}
        >
          <div className={`relative overflow-hidden ${ctx.compact ? "aspect-[4/3]" : full ? "min-h-[720px]" : "min-h-[26rem]"} ${photoFirst ? "" : "md:order-2"}`}>
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img {...imgLoad} {...pictureProps(photo, PIC_SIZES.half)} alt="" className="absolute inset-0 h-full w-full object-cover" style={picFill(photoPos)} />
            ) : (
              <span className="absolute inset-0 grid place-items-center bg-black/10 px-6 text-center text-sm font-semibold opacity-80">
                {ctx.design ? (l === "ar" ? "أضف صورة الغلاف من القائمة الجانبية" : "Add the cover photo from the side panel") : ""}
              </span>
            )}
          </div>
          {/* reaching the page edges, the words still end at the content's column (the photo goes to the edge) */}
          <div className={`flex flex-col justify-center ${ctx.compact ? "items-center gap-4 px-6 py-10 text-center" : full ? "gap-7 px-16 py-20" : "gap-5 px-12 py-12"}`} style={full && !ctx.compact ? { [photoFirst ? "paddingInlineEnd" : "paddingInlineStart"]: "calc(4rem + var(--sf-gut, 0px))" } : undefined}>
            {eyebrow && (
              <Pick ctx={ctx} id={id} field="eyebrow" block>
                <p className="font-bold leading-[1.2]" style={{ ...head, fontSize: sz("eyebrow", 34), color: colorOn("eyebrow", panel) || (light ? "var(--sf-accenttext, var(--sf-accent))" : "currentColor") , ...tx(s.styles?.eyebrow) }}><Say>{eyebrow}</Say></p>
              </Pick>
            )}
            <Pick ctx={ctx} id={id} field="title" block>
              <FitTitle size={sz("title", full ? 100 : 48)} lines={titleLines} className="whitespace-pre-line font-bold leading-none tracking-[-0.01em]" style={{ ...head, fontFamily: heroTitleFamily(s.titleFont), color: colorOn("title", panel) , ...tx(s.styles?.title) }}><Say>{pick(s.title)}</Say></FitTitle>
            </Pick>
            <Pick ctx={ctx} id={id} field="subtitle" block>
              <p data-sub className="max-w-[460px] whitespace-pre-line font-medium leading-[1.7] opacity-85" style={{ fontSize: sz("subtitle", full ? 24 : 15), color: colorOn("subtitle", panel) , ...tx(s.styles?.subtitle) }}><Say>{pick(s.subtitle)}</Say></p>
            </Pick>
            {(s.price || size) && (
              <p className="flex items-baseline gap-2.5">
                {s.price && <span className="font-bold" style={{ ...head, fontSize: sz("price", 26), color: colorOn("price", panel) }}><WrittenPrice text={s.price} ctx={ctx} /></span>}
                {size && <span className="opacity-60" style={{ fontSize: sz("detail", 13), color: colorOn("detail", panel) }}><Say>{size}</Say></span>}
              </p>
            )}
            <div className={`flex flex-wrap items-center gap-3 ${ctx.compact ? "justify-center" : ""}`}>
              <Pick ctx={ctx} id={id} field="button">
                {button1 && <HeroBtn ctx={ctx} link={link1} style={{ fontSize: sz("button", 15), borderRadius: "var(--sf-btn)", ...(picked ? { background: picked.background, color: colorOn("button", picked.background) || picked.color } : { color: colorOn("button", light ? primary : "#ffffff") }) }} className={`inline-flex items-center gap-2 px-9 py-4 font-semibold shadow-md transition hover:-translate-y-0.5 ${picked ? "" : solid}`}>
                  <Say>{button1}</Say>
                </HeroBtn>}
              </Pick>
              {button2 && (
                <Pick ctx={ctx} id={id} field="button2">
                  <HeroBtn ctx={ctx} link={s.link2} style={{ fontSize: sz("button", 15), color: colorOn("button", panel), borderRadius: "var(--sf-btn)" }} className="inline-flex items-center gap-2 border border-current px-[30px] py-[15px] font-medium transition hover:-translate-y-0.5">
                    <Say>{button2}</Say>
                  </HeroBtn>
                </Pick>
              )}
            </div>
          </div>
        </div>
      </section>
    );
  }

  const current = bgs[idx];
  /* a picture or a video that plays has its own dark fade: the words are white on it */
  const pictured = (b: HeroBg) => (b.kind === "image" && !!b.image) || (b.kind === "video" && !!videoOf(b.video));
  const heroOn = pictured(current) ? "#ffffff" : onColor(current.color || primary);
  /* a cover of a plain color, with no picture: a theme's button of plain words takes the color of the cover's words */
  const themedCover = !!ctx.config.theme.fx?.length && !pictured(current) && !!current.color;
  /* what the words sit on now: the picture's color ("" for a picture or video, which has its own dark fade) */
  const slideBg = pictured(current) ? "" : current.color || primary;
  /* the words of the picture that shows now, or the cover's main words where it has none */
  /* in the visitor's language (the picture's own, then the cover's); none: no words, never the other language's */
  const own = (b: { en: string; ar: string } | undefined, main: { en: string; ar: string }) => inLang(b, ctx.lang) || inLang(main, ctx.lang);
  const slideLink = current.link?.trim() || link1;
  const words = { title: own(current.title, s.title), subtitle: own(current.subtitle, s.subtitle), button: slideLink ? (own(current.button, s.button) || "").trim() : "", link: slideLink };
  const changes = bgs.some((b) => inLang(b.title, ctx.lang).trim() || inLang(b.subtitle, ctx.lang).trim() || inLang(b.button, ctx.lang).trim());
  const slideColor = (c: string) => c || primary;
  /* where the words sit (the middle by default, or at the bottom), how tall the cover is, and whether it reaches the page edges */
  /* a picture can put the words in a spot of its own (none: the cover's spot) */
  const pos = current.textPos ?? s.textPos ?? "center";
  /* «تظليل الصور» / "Darken the pictures": off, a picture or video shows as it is, with no dark fade over it (the words keep
     the colors he gave them; white by default) */
  const shade = s.shade ?? true;
  /* under a see-through header (--sf-over: its height, 0px without one) the top of his own picture or video is darker too, or the
     header's white words and icons vanish on a light one, also with the shade off (Souq ships it so); the pictures a theme comes with are dark enough there, and Nada has its own fade (globals.css) */
  const headFade = s.fullWidth && firstBlock && !ctx.config.theme.fx?.includes("nada") ? "linear-gradient(to bottom, rgb(0 0 0 / 0.5), rgb(0 0 0 / 0.45) var(--sf-over, 0px), transparent calc(var(--sf-over, 0px) * 1.8))" : "";
  /* "middle" (a theme's covers): in the exact middle, both ways */
  const low = pos !== "center" && pos !== "middle";
  const mid = pos === "bottom-center" || pos === "middle";
  /* a cover of normal height is only as tall as its words, so words "at the bottom" get some room to sink into (see min-h below) */
  /* the size he gave the cover in px; on a phone it keeps 70% of its height */
  const boxW = !s.fullWidth ? s.box?.width : undefined;
  const boxH = s.box?.height ? Math.round(s.box.height * (ctx.compact ? 0.7 : 1)) : undefined;
  const tall = s.height === "tall" && !boxH;
  const full = !!s.fullWidth;
  const l = ctx.lang;
  /* the small line above the title (empty: none); letter-spaced, but only lightly for Arabic so its letters stay joined */
  const eyebrow = inLang(s.eyebrow, l).trim();
  return (
    <section className={full ? "" : ctx.compact ? "px-4 pt-4" : "px-8 pt-6"}>
      <div
        className={`relative isolate flex flex-col overflow-hidden transition-colors duration-700 ${full ? "" : "rounded-[var(--sf-r)]"} ${low ? "justify-end" : "justify-center"} ${tall ? (ctx.compact ? "min-h-[520px]" : "min-h-[720px]") : low && !boxH ? (ctx.compact ? "min-h-[420px]" : "min-h-[580px]") : ""} ${ctx.compact ? "px-6 py-9" : tall || full ? "px-14 py-14" : "px-10 py-11"} ${bgs.length > 1 ? "pb-16" : ""}`}
        style={{ color: heroOn, ...(themedCover ? { ["--sf-word" as string]: heroOn } : {}), ...(boxW ? { maxWidth: boxW, marginInline: "auto" } : {}), ...(boxH ? { minHeight: boxH } : {}), ...(full && !ctx.compact ? bleed("3.5rem") : {}), /* the see-through header sits over the cover's top (StorefrontTheme sets --sf-over to its height, decision #15): the words move down by as much, so nothing hides under it */ ...(full && firstBlock ? { paddingTop: `calc(${ctx.compact ? "2.25rem" : "3.5rem"} + var(--sf-over, 0px))` } : {}) }}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        {/* The backgrounds, stacked: the current one is visible and the others fade in and out. Only the first is fetched
            with the section (first in line when it is the page's top); the others are not seen until later. */}
        {bgs.map((b, i) => (
          <span
            key={i}
            aria-hidden
            className={`absolute inset-0 -z-20 overflow-hidden transition-opacity duration-700 ${pictured(b) || b.color ? "" : "sf-hero-drift"}`}
            style={{
              opacity: i === idx ? 1 : 0,
              ...(b.kind === "video" ? { containerType: "size" } : {}),
              /* no color and no picture: the store color drifting slowly into Lavender and the pale Lavender tint and
                 back (globals.css sf-hero-drift; still for a visitor who asked for less motion) */
              background: pictured(b) ? (b.kind === "video" ? "#000" : undefined) : b.color ? b.color : `linear-gradient(120deg, ${slideColor(b.color)}, color-mix(in srgb, ${slideColor(b.color)} 72%, #ae72ff) 35%, color-mix(in srgb, ${slideColor(b.color)} 62%, #dcc6ff) 65%, ${slideColor(b.color)})`,
            }}
          >
            {b.kind === "video" && pictured(b) && (
              <>
                {/* the video fills the cover like a picture (cut at the sides or top and bottom), muted, on a loop, and takes
                    no clicks or keys: it is a background */}
                <iframe
                  src={videoEmbed(videoOf(b.video)!, true)}
                  title=""
                  tabIndex={-1}
                  loading={i === 0 ? "eager" : "lazy"}
                  allow="autoplay; encrypted-media"
                  referrerPolicy="strict-origin-when-cross-origin"
                  className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 border-0"
                  style={{ width: "max(100cqw, 177.78cqh)", height: "max(100cqh, 56.25cqw)" }}
                />
                {/* a moving picture changes under the words, so its fade is deeper than a still picture's */}
                {shade && <span className="absolute inset-0" style={{ background: low ? "linear-gradient(to top, rgb(0 0 0 / 0.75), rgb(0 0 0 / 0.4) 45%, rgb(0 0 0 / 0.2))" : "linear-gradient(to top, rgb(0 0 0 / 0.62), rgb(0 0 0 / 0.38))" }} />}
                {headFade && <span data-sf-headfade="" className="absolute inset-0" style={{ background: headFade }} />}
              </>
            )}
            {b.kind === "image" && b.image && (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img {...(i === 0 ? imgLoad : LATER_IMG)} {...pictureProps(b.image, PIC_SIZES.full)} alt="" className="h-full w-full object-cover" style={picFill(b.pos)} />
                {/* a dark fade keeps the words readable; it is deepest on the side where the words sit */}
                {shade && <span className="absolute inset-0" style={{ background: low ? "linear-gradient(to top, rgb(0 0 0 / 0.65), rgb(0 0 0 / 0.25) 45%, rgb(0 0 0 / 0.05))" : "linear-gradient(to top, rgb(0 0 0 / 0.5), rgb(0 0 0 / 0.2))" }} />}
                {headFade && !b.image?.startsWith("/demo/") && <span data-sf-headfade="" className="absolute inset-0" style={{ background: headFade }} />}
              </>
            )}
          </span>
        ))}
        {/* the two soft circles belong to the usual cover; a tall, edge-to-edge or bottom-text cover stays clean */}
        {/* «دوائر خفيفة» / "Soft circles": he can take them off (default on) */}
        {!tall && !full && !low && (s.orbs ?? true) && (
          <>
            <span aria-hidden className="sf-orb-a absolute -end-16 -top-20 -z-10 h-72 w-72 rounded-full bg-white/10" />
            <span aria-hidden className="sf-orb-b absolute -bottom-24 start-1/3 -z-10 h-64 w-64 rounded-full bg-white/10" />
          </>
        )}

        <div ref={wordsBox} className={`flex justify-between gap-8 ${low && !((ctx.compact || mid) && ctx.config.theme.fx?.includes("evenWords")) ? "items-end" : "items-center"} ${ctx.compact || mid ? "flex-col text-center" : ""}`} style={changes && tallest.current.h ? { minHeight: tallest.current.h } : undefined}>
          {/* when the pictures have words of their own, the words fade in again with each picture */}
          <div key={changes ? idx : "same"} className={`${ctx.compact ? "" : mid ? "mx-auto max-w-2xl" : tall || full ? "max-w-xl" : "max-w-md"} ${changes ? "animate-[fadeIn_0.6s_ease]" : ""}`}>
            {eyebrow && <Pick ctx={ctx} id={id} field="eyebrow" block><p className={`mb-3 font-bold opacity-90 ${/[؀-ۿ]/.test(eyebrow) ? "tracking-[0.04em]" : "uppercase tracking-[0.18em]"}`} style={{ fontSize: sz("eyebrow", 13), color: colorOn("eyebrow", slideBg) , ...tx(s.styles?.eyebrow) }}><Say>{eyebrow}</Say></p></Pick>}
            <Pick ctx={ctx} id={id} field="title" block><FitTitle size={sz("title", tall ? 56 : 36)} lines={titleLines} className="whitespace-pre-line font-extrabold leading-[1.1] tracking-tight" style={{ fontFamily: s.titleFont ? heroTitleFamily(s.titleFont) : "var(--sf-heading)", color: colorOn("title", slideBg) , ...tx(s.styles?.title) }}>{ctx.config.theme.fx?.includes("accentCover") && inLang(s.accentWord, ctx.lang).trim() && words.title.includes(inLang(s.accentWord, ctx.lang).trim()) ? <bdi>{words.title.split(inLang(s.accentWord, ctx.lang).trim())[0]}<span style={{ color: "var(--sf-accent)" }}>{inLang(s.accentWord, ctx.lang).trim()}</span>{words.title.split(inLang(s.accentWord, ctx.lang).trim()).slice(1).join(inLang(s.accentWord, ctx.lang).trim())}</bdi> : <Say>{words.title}</Say>}</FitTitle></Pick>
            <Pick ctx={ctx} id={id} field="subtitle" block><p data-sub className="mt-4 whitespace-pre-line leading-relaxed opacity-85" style={{ fontSize: sz("subtitle", tall ? 17 : 15), color: colorOn("subtitle", slideBg) , ...tx(s.styles?.subtitle) }}><Say>{words.subtitle}</Say></p></Pick>
            <div className={`mt-7 flex flex-wrap items-center gap-3 ${ctx.compact || mid ? "justify-center" : ""}`}>
              <Pick ctx={ctx} id={id} field="button">{words.button && <HeroBtn ctx={ctx} link={words.link} style={{ fontSize: sz("button", 14), borderRadius: "var(--sf-btn)", ...(ownButton(ctx) ? { background: ownButton(ctx)!.background, color: colorOn("button", ownButton(ctx)!.background) || ownButton(ctx)!.color } : { color: colorOn("button", "#ffffff") }) }} className={`inline-flex items-center gap-2 px-6 py-3 font-extrabold shadow-lg transition hover:-translate-y-0.5 ${ownButton(ctx) ? "" : "bg-white text-royal"}`}>
                <Say>{words.button}</Say>
                {icons.arrow}
              </HeroBtn>}</Pick>
              {/* a second button, outlined, next to the main one */}
              {button2 && (
                <Pick ctx={ctx} id={id} field="button2">
                  <HeroBtn ctx={ctx} link={s.link2} style={{ fontSize: sz("button", 14), color: colorOn("button", slideBg), borderRadius: "var(--sf-btn)" }} className="inline-flex items-center gap-2 border-2 border-current px-6 py-[10px] font-extrabold transition hover:-translate-y-0.5 hover:bg-white/10">
                    <Say>{button2}</Say>
                  </HeroBtn>
                </Pick>
              )}
            </div>
          </div>

          {/* the product cards stay beside the words, except when the words sit in the bottom middle */}
          {/* the cards beside the words move together, as one picture he can slide sideways */}
          {/* he took off every product he had picked: no cards in the store; in the designer, a dashed place that opens the pick */}
          {!ctx.compact && !mid && (s.showCards ?? true) && tiles.length === 0 && ctx.design && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                ctx.design!.select(id, "cards");
              }}
              className="grid h-56 w-72 shrink-0 place-items-center rounded-2xl border-2 border-dashed px-6 text-center text-sm font-semibold opacity-80 transition hover:opacity-100"
              style={{ borderColor: "color-mix(in srgb, currentColor 45%, transparent)" }}
            >
              {ctx.lang === "ar" ? "اختر منتجات للبطاقات" : "Pick products for the cards"}
            </button>
          )}
          {!ctx.compact && !mid && (s.showCards ?? true) && tiles.length > 0 && <div data-move className="shrink-0">{(() => {
            /* how the merchant styled these cards: fanned, in a row or one big picture; framed or not; the picture shape; the name under it */
            const look = s.cardLook ?? {};
            const arrange = look.arrange ?? "fan";
            /* the white frame around each card was taken out: the pictures stand on their own */
            const bare = true;
            const round = look.shape === "round";
            const named = look.showName ?? true;
            const pic = `${look.shape === "square" || round ? "aspect-square" : "aspect-[4/5]"} w-full ${round ? "rounded-full" : bare ? "rounded-2xl" : "rounded-xl"} ${bare ? "shadow-2xl" : ""}`;
            const shown = arrange === "single" ? tiles.slice(0, 1) : tiles;
            /* fanned cards overlap, so only the front one carries a name, on a dark pill when unframed since it sits over the card behind */
            const one = (p: StoreProduct, withName = named, pill = false) => (
              <>
                <ProductImage p={p} className={pic} />
                {withName && (p.name ? <p dir="auto" className={`mt-2 line-clamp-1 px-1 text-[11px] font-bold ${bare ? "text-center" : "text-fg ltr:text-left rtl:text-right"}`}>{pill ? <span className="rounded-full bg-black/55 px-2 py-0.5 text-white">{p.name}</span> : p.name}</p> : <span className={`mt-2 block h-2 w-16 rounded-full ${bare ? "mx-auto bg-white/30" : "bg-black/10"}`} />)}
              </>
            );
            const frame = bare ? "" : "rounded-2xl bg-white p-2 shadow-2xl";
            if (arrange === "fan")
              return (
                <div className="relative h-56 w-72 shrink-0" style={{ perspective: 900 }}>
                  {shown.map((p, i) => (
                    <div
                      key={p.id}
                      data-move-item
                      className={`absolute w-36 ${frame}`}
                      style={{ insetInlineStart: `${i * 52}px`, top: `${i === 1 ? 0 : 36}px`, transform: `rotateY(${(i - 1) * -10}deg) rotate(${(i - 1) * 4}deg)`, zIndex: i === 1 ? 2 : 1 }}
                    >
                      {one(p, named && i === Math.min(1, shown.length - 1), bare)}
                    </div>
                  ))}
                </div>
              );
            return (
              <div className="flex shrink-0 items-end gap-3">
                {shown.map((p) => (
                  <div key={p.id} data-move-item className={`${arrange === "single" ? "w-56" : "w-28"} ${frame}`}>
                    {one(p)}
                  </div>
                ))}
              </div>
            );
          })()}</div>}
        </div>

        {/* Previous and next sit at the bottom on both sides of the dots, below the words, so they never cover them.
            A visitor never has to wait for the next background. Only they take a click, never the bar's empty part, which
            can lie over the cover's own button. */}
        {bgs.length > 1 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 z-10 flex items-center justify-center gap-3 [&>*]:pointer-events-auto">
            <HeroArrow dir={-1} ctx={ctx} go={go} />
            <div className="flex items-center gap-1.5">
              {bgs.map((b, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`${i + 1} / ${bgs.length}`}
                  aria-current={i === idx}
                  onClick={(e) => {
                    e.stopPropagation();
                    setShown(i);
                  }}
                  className={`h-2 rounded-full bg-current transition-all ${i === idx ? "w-6 opacity-90" : "w-2 opacity-40"}`}
                >
                  {/* Majlis: each mark is a small copy of its picture */}
                  {b.kind === "image" && b.image && ctx.config.theme.fx?.includes("majlis") && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img data-sf-heromark="" {...pictureProps(b.image, PIC_SIZES.small)} alt="" />
                  )}
                </button>
              ))}
            </div>
            <HeroArrow dir={1} ctx={ctx} go={go} />
          </div>
        )}
      </div>
    </section>
  );
}
