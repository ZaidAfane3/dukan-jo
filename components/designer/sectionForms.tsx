"use client";

/* The forms of the blocks that hold a list or a band: slides, tiles, banners, the words strip, colored buttons, the newsletter. */

import { useContext, useRef, useState } from "react";
import type { Lang } from "../content";
import { storeFonts, newBanner, newChip, type Banner, type DisplayFont, type Tile, type Slide, type SectionConfig } from "../storefront/config";
import { isGradient } from "../storefront/parts";
import { readPicture, type PicNote } from "./image";
import { useItemKeys } from "./itemKeys";
import { bannerAuto, bannerButtonIdle } from "./autoLook";
import { ImageCropper } from "../ImageCropper";
import { RudeNote } from "../RudeNote";
import { PicNoteLine } from "./PicNoteLine";
import { matchCategory, useStoreData } from "../storefront/useStoreData";
import { categoryOfLink, productOfLink } from "../storefront/categoryLinks";
import { Blocked, ColorPicker, Field, input, SecondsPicker, Toggle } from "./controls";
import { dc } from "./copy";
import { LinkPicker, LinkTargets, NameOpensCategory, PictureMover, pageLinkState, useCategoryList, useStoreLangs, useStoreCategories, useStorePages, useStoreProducts } from "./PageLink";
import { useTextLang } from "./translations";
import { bannerSurface, readsOn } from "../storefront/footerColors";
import { popT, hiddenWords, tilePageGoneWords, tilePageUntitledWords, itemWords, limitWords, picturesFullNote, megaWords, listB } from "./panelWords";
import { why, settingsSetter, ic, gripIcon, sizeIcon, popPastels, FromTheme, ThemeMark, IfChoices, Seg, FillPicker, StoreColorNow, PageLookNow, BlockNow, ColorChip, SubFontField, TitleLookFields, Stepper, roundBtnSm, StyleBar, ShopNow, hasWords, flagCls, openFlagged, Leads, Part, CharCount, cuttable, useAlive, Bad, PhotoPicker, themeSetting, cutFor, UsingTheme, PreviewProducts, DrawnFrame } from "./panelParts";
import { ItemList, AddLimited, ItemCard, newKey, orderBtn, StackArrows, useDragRow, ChangePicture } from "./listParts";
import { categoryTiles,picsCategory,SHOWCASE_BUTTON } from "../storefront/Banners";
import { categoryItemOf } from "../storefront/categories";
import { mayUseLook } from "../themes";

/* ------------------------------------------------------------------ */
/*  Animated pictures: his pictures and GIFs                           */
/* ------------------------------------------------------------------ */

type SlidesEl = Extract<SectionConfig, { type: "slides" }>;

export function SlidesForm({ lang, s, onChange }: { lang: Lang; s: SlidesEl; onChange: (s: SectionConfig) => void }) {
  const t = dc[lang].form;
  const slides = s.settings.slides ?? [];
  const [bad, setBad] = useState<PicNote>(null);
  const set = settingsSetter(s, onChange);
  const edit = (i: number, patch: Partial<Slide>) => set({ slides: slides.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= slides.length) return;
    const n = [...slides];
    [n[i], n[j]] = [n[j], n[i]];
    set({ slides: n });
  };
  /* the pictures just added (several can be picked at once) are cropped one after another, each in its own card; the
     slider shows each cut as he moves it. By the picture's own name, so moving it keeps its card on it. */
  const [queue, setQueue] = useState<{ key: string; src: string; before?: Pick<Tile, "image" | "pos"> }[]>([]);
  const cropping = queue[0];
  /* the section as it is now: pictures are read for a moment, and what he changed meanwhile (or another picture added)
     must not be undone by the list as it was when he picked them */
  const latest = useRef(s);
  latest.current = s;
  const alive = useAlive();
  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    const all = Array.from(files);
    const fits = all.slice(0, Math.max(0, 8 - slides.length));
    const read = await Promise.all(fits.map((f) => readPicture(f, lang)));
    if (!alive.current) return;
    const ok = read.map((r) => r.url).filter((u): u is string => !!u);
    const now = latest.current;
    const list = now.settings.slides ?? [];
    const added = ok.map((image) => ({ key: newKey(), image, link: "" })).slice(0, Math.max(0, 8 - list.length));
    /* the first refusal, else that some did not fit, else the first warning: never dropped without a word */
    setBad(read.find((r) => r.note?.tone === "error")?.note ?? (all.length > fits.length || ok.length > added.length ? picturesFullNote(lang, 8) : null) ?? read.find((r) => r.note)?.note ?? null);
    if (!added.length) return;
    const next = { ...now, settings: { ...now.settings, slides: [...list, ...added] } };
    latest.current = next;
    onChange(next);
    setQueue((q) => [...q, ...added.filter((x) => cuttable(x.image)).map((x) => ({ key: x.key, src: x.image }))]);
  };
  /* another picture in the place of one: the card keeps its link and words */
  const change = async (key: string, f: File) => {
    const r = await readPicture(f, lang);
    setBad(r.note ?? null);
    const now = latest.current;
    const old = (now.settings.slides ?? []).find((x, i) => (x.key ?? String(i)) === key);
    if (!r.url || !old) return;
    const image = r.url, own = old.key ?? newKey();
    const next = { ...now, settings: { ...now.settings, slides: (now.settings.slides ?? []).map((x) => (x === old ? { ...x, key: own, image, pos: undefined } : x)) } };
    latest.current = next;
    onChange(next);
    if (cuttable(image)) setQueue((q) => [...q.filter((c) => c.key !== own), { key: own, src: image, before: { image: old.image, pos: old.pos } }]);
  };
  /* a picture has no words of its own: it is named by where it leads (a part of the page, a page, a web address) */
  const sections = useContext(LinkTargets);
  const pages = useStorePages(useTextLang(lang));
  const leadsTo = (link: string) => {
    if (!link) return "";
    const page = /^page:(\d+)$/.exec(link);
    const name = page ? pages.find((p) => p.id === Number(page[1]))?.title : sections.find((x) => x.id === link)?.name ?? link.replace(/^https?:\/\//, "");
    return name ? `${itemWords[lang].to} ${name}` : "";
  };

  return (
    <>
      <p className="text-xs leading-relaxed text-muted">{t.slidesHint}</p>

      {slides.length > 0 && (
        <ItemList>
          {slides.map((x, i) => (
            <ItemCard
              key={x.key ?? i}
              lang={lang}
              name={leadsTo(x.link) || `${itemWords[lang].picture} ${i + 1}`}
              empty={itemWords[lang].newSlide}
              /* eslint-disable-next-line @next/next/no-img-element */
              icon={<img src={x.image} alt="" className="h-7 w-11 shrink-0 rounded-md object-cover ring-1 ring-black/10" />}
              force={!!cropping && cropping.key === x.key}
              onRemove={() => {
                setQueue((q) => q.filter((c) => c.key !== x.key));
                set({ slides: slides.filter((_, j) => j !== i) });
              }}
              removeLabel={t.removeSlide}
            >
              {cropping && cropping.key === x.key && (
                <ImageCropper
                  lang={lang}
                  src={cropping.src}
                  zoom={false}
                  shapes={["wide", "original"]}
                  out={1600}
                  type="image/jpeg"
                  onLive={(image) => edit(i, { image })}
                  onCancel={() => {
                    setQueue((q) => q.slice(1));
                    /* a picture that took another's place gives it back; one just added goes */
                    if (cropping.before) return edit(i, cropping.before);
                    set({ slides: slides.filter((_, j) => j !== i) });
                  }}
                  onDone={(image) => {
                    setQueue((q) => q.slice(1));
                    edit(i, { image });
                  }}
                />
              )}
              {cropping?.key !== x.key && <ChangePicture lang={lang} image={x.image} wide onFile={(f) => void change(x.key ?? String(i), f)} />}
              {slides.length > 1 && (
                <Field label={itemWords[lang].order}>
                  <div className="flex gap-2">
                    <button type="button" className={orderBtn} disabled={i === 0} onClick={() => move(i, -1)} aria-label={dc[lang].actions.up} title={dc[lang].actions.up}>{ic.up}{dc[lang].actions.up}</button>
                    <button type="button" className={orderBtn} disabled={i === slides.length - 1} onClick={() => move(i, 1)} aria-label={dc[lang].actions.down} title={dc[lang].actions.down}>{ic.down}{dc[lang].actions.down}</button>
                  </div>
                </Field>
              )}
              <Field label={t.slideLink}>
                <LinkPicker lang={lang} value={x.link} onChange={(link) => edit(i, { link })} label={t.slideLink} />
              </Field>
              {/* words of its own on the picture (all optional: empty shows nothing); the button needs the link above */}
              <Part lang={lang} label={popT[lang].slideOwnWords} hint={popT[lang].slideOwnWordsHint}>
                <div className="space-y-3">
                  {(["title", "text", "button"] as const).map((k) => {
                    const name = k === "title" ? popT[lang].slideTitle : k === "text" ? popT[lang].slideLine : popT[lang].slideButton;
                    const max = k === "text" ? 160 : 60;
                    return (
                      <Field key={k} label={name}>
                        <input value={x[k]?.[lang] ?? ""} onChange={(e) => edit(i, { [k]: { ...(x[k] ?? { en: "", ar: "" }), [lang]: e.target.value } })} aria-label={name} maxLength={max} className={`${input} h-10`} />
                        <CharCount value={x[k]?.[lang] ?? ""} text={x[k]} max={max} />
                        <RudeNote lang={lang} text={x[k]?.[lang]} />
                        {k === "button" && !!x.button?.[lang]?.trim() && !x.link?.trim() && <p className="mt-1 text-xs text-amber-700">{hiddenWords[lang]}</p>}
                      </Field>
                    );
                  })}
                </div>
              </Part>
              {cropping?.key !== x.key && (
                <Field label={itemWords[lang].place}>
                  <DrawnFrame id={s.id} image={x.image} at={i} usual={s.settings.ratio === "standard" ? 2 : 3}>{(frame) => <PictureMover lang={lang} image={x.image} value={x.pos} onChange={(pos) => edit(i, { pos })} fill ratio={String(frame)} radius="10px" />}</DrawnFrame>
                </Field>
              )}
            </ItemCard>
          ))}
        </ItemList>
      )}

      <AddLimited count={slides.length} max={8} label={t.addSlide} words={limitWords[lang].pictures} multiple onPick={(el) => void add(el.files).then(() => { el.value = ""; })} />
      <PicNoteLine note={bad} />
      <p className="flex items-start gap-1.5 text-xs text-muted">
        {sizeIcon}
        <span><b className="font-semibold text-fg">{t.sizeLabel}:</b> {t.slidesSpec}</span>
      </p>

      <Part lang={lang} label={t.shapeLabel}>
        <div className="grid grid-cols-2 gap-2">
          {(["wide", "standard"] as const).map((r) => (
            <button key={r} type="button" onClick={() => set({ ratio: r })} aria-pressed={s.settings.ratio === r} className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${s.settings.ratio === r ? "border-ink bg-ink text-onink [&_.text-muted]:!text-onink/80" : "border-fg/15 hover:bg-soft"}`}>
              {r === "wide" ? t.shapeWide : t.shapeStandard}
            </button>
          ))}
        </div>
      </Part>

      {slides.length > 1 && (
        <div className="space-y-3 rounded-xl bg-soft/70 p-3">
          <Toggle on={s.settings.autoplay ?? true} onChange={(autoplay) => set({ autoplay })} label={t.slidesAutoplay} />
          <Blocked when={!(s.settings.autoplay ?? true)} why={why(lang, `يعمل فقط عند تشغيل «${t.slidesAutoplay}».`, `Works only when “${t.slidesAutoplay}” is on.`)}>
            <Part lang={lang} label={t.every}>
              <SecondsPicker value={s.settings.seconds || 5} onChange={(n) => set({ seconds: n })} />
            </Part>
          </Blocked>
        </div>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Picture tiles: a row of pictures with names and links              */
/* ------------------------------------------------------------------ */

type TilesEl = Extract<SectionConfig, { type: "tiles" }>;
type BannersEl = Extract<SectionConfig, { type: "banners" }>;

/** A picture added to the row of the categories (settings.auto) made its categories tiles of their own (`row`); with that
    picture taken back and nothing else changed, the row is empty again, so it goes on following the categories. */
export const tilesWithout = (items: Tile[], i: number, row?: Tile[]): Tile[] => {
  const rest = items.filter((_, j) => j !== i);
  return row && JSON.stringify(rest) === JSON.stringify(row) ? [] : rest;
};

/* the row of pictures that follows his categories by itself */
const autoRowWords = {
  en: { hint: "This row shows your categories by itself, each with a photo of one of its products. A new category appears here on its own. You can change any picture.", back: "Use the product's photo again", lost: (n: string) => `Your picture for “${n}”, a category your store no longer has`, use: "Use it for a category", choose: "Choose a category", drop: "Remove this picture" },
  ar: { hint: "يعرض هذا الصف أقسامك تلقائيًا، ومع كل قسم صورة من أحد منتجاته. ويظهر القسم الجديد هنا وحده. ويمكنك تغيير أي صورة.", back: "ارجع إلى صورة المنتج", lost: (n: string) => `صورتك لقسم «${n}»، ولم يعد في متجرك`, use: "استخدمها لقسم آخر", choose: "اختر القسم", drop: "احذف هذه الصورة" },
};

export function TilesForm({ lang, s, onChange, text }: { lang: Lang; s: TilesEl; onChange: (s: SectionConfig) => void; text: (v: { en: string; ar: string }, set: (b: { en: string; ar: string }) => void, label: string, area?: boolean, field?: string, more?: React.ReactNode) => React.ReactNode }) {
  const t = dc[lang].form;
  const lx = dc[lang].luxe;
  const items = s.settings.items ?? [];
  /* the looks only a theme gives (no list offers them otherwise): there while the block has one, or came with it, so trying another look can be taken back */
  const usingTheme = useContext(UsingTheme);
  const cameAs = themeSetting(usingTheme, s, "style");
  const ownLooks = (["accordion", "journal", "showcase"] as const).filter((k) => s.settings.style === k || cameAs === k).map((k) => ({ key: k, label: { accordion: popT[lang].tilesAccordion, journal: popT[lang].tilesJournal, showcase: popT[lang].tilesShowcase }[k] }));
  /* they place their pictures themselves: the first two show them wide, the showcase nearly square, like the circles */
  const showcase = s.settings.style === "showcase";
  const placed = s.settings.style === "accordion" || s.settings.style === "journal" || showcase;
  const square = s.settings.style === "circles" || showcase;
  const [bad, setBad] = useState<PicNote>(null);
  /* a tile leading to a category or product the store no longer has is hidden from customers (Tiles in storefront/Banners.tsx) */
  const tileCats = useStoreCategories(lang);
  const tileList = useCategoryList();
  const tileProducts = useStoreProducts();
  /* the store's languages: a tile to a page with no title in one of them is hidden from its customers (pageLanguage.ts) */
  const storeLangs = useStoreLangs();
  const tileGone = (l?: string) => {
    const named = categoryOfLink(l);
    if (named !== null) return !matchCategory(named, tileCats, tileList);
    const pid = productOfLink(l);
    return pid !== null && !tileProducts.some((p) => p.id === pid);
  };
  const set = settingsSetter(s, onChange);
  const edit = (i: number, patch: Partial<Tile>) => set({ items: items.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= items.length) return;
    const n = [...items];
    [n[i], n[j]] = [n[j], n[i]];
    set({ items: n });
  };
  /* the pictures just added are cropped one after another, each in its own card; the tiles show each cut as he moves it */
  const [queue, setQueue] = useState<{ key: string; src: string; before?: Pick<Tile, "image" | "pos">; /* the row of the categories it was added to (tilesWithout) */ row?: Tile[] }[]>([]);
  const cropping = queue[0];
  const autoNow = useRef<Parameters<typeof categoryTiles>[0]>({ categories: [], products: [], catList: [] });
  /* the section as it is now (see SlidesForm): what he changed while the pictures were read stays */
  const latest = useRef(s);
  latest.current = s;
  const alive = useAlive();
  const add = async (files: FileList | null) => {
    if (!files) return;
    const all = Array.from(files);
    /* only the pictures that fit are read: 10 tiles in all */
    const fits = all.slice(0, Math.max(0, 10 - items.length));
    /* kept at 1600 on the long side, like the other photo blocks: a big tile is two columns wide (about 740 px on a
       computer), and 900 came out soft on sharp screens */
    const read = await Promise.all(fits.map((f) => readPicture(f, lang, { max: 1600 })));
    if (!alive.current) return;
    const ok = read.map((r) => r.url).filter((u): u is string => !!u);
    const now = latest.current;
    /* a picture added to the row of his categories comes after them: they stay, as tiles of his own */
    const row = now.settings.items?.length || !now.settings.auto || !ok.length ? undefined : categoryTiles(autoNow.current, now.settings.catPics).map((x) => {
      /* the category's name in both languages: the row itself had the visitor's */
      const c = categoryItemOf(x.label.en, tileList);
      return { ...x, key: newKey(), ...(c ? { label: { en: c.en || c.ar, ar: c.ar || c.en } } : {}), ...(now.settings.style === "showcase" ? { button: { ...SHOWCASE_BUTTON } } : {}) };
    });
    const cur = row ?? now.settings.items ?? [];
    const added = ok.map((image) => ({ key: newKey(), image, label: { en: "", ar: "" }, link: "" })).slice(0, Math.max(0, 10 - cur.length));
    /* the first refusal, else that some did not fit, else the first warning: never dropped without a word */
    setBad(read.find((r) => r.note?.tone === "error")?.note ?? (all.length > fits.length || ok.length > added.length ? picturesFullNote(lang, 10) : null) ?? read.find((r) => r.note)?.note ?? null);
    const next = { ...now, settings: { ...now.settings, items: [...cur, ...added] } };
    latest.current = next;
    onChange(next);
    setQueue((q) => [...q, ...added.filter((x) => cuttable(x.image)).map((x) => ({ key: x.key, src: x.image, row }))]);
  };
  /* another picture in the place of one: the card keeps its name, link and words */
  const change = async (key: string, f: File) => {
    const r = await readPicture(f, lang, { max: 1600 });
    setBad(r.note ?? null);
    const now = latest.current;
    const old = (now.settings.items ?? []).find((x, i) => (x.key ?? String(i)) === key);
    if (!r.url || !old) return;
    const image = r.url, own = old.key ?? newKey();
    const next = { ...now, settings: { ...now.settings, items: (now.settings.items ?? []).map((x) => (x === old ? { ...x, key: own, image, pos: undefined } : x)) } };
    latest.current = next;
    onChange(next);
    if (cuttable(image)) setQueue((q) => [...q.filter((c) => c.key !== own), { key: own, src: image, before: { image: old.image, pos: old.pos } }]);
  };
  /* the row that shows his categories by itself (settings.auto, no pictures of its own): each category with its picture,
     which he can change; the row goes on following his categories */
  const autoData = useStoreData(lang, useContext(PreviewProducts).sample);
  autoNow.current = autoData;
  const autoRow = s.settings.auto && !items.length ? categoryTiles(autoData, s.settings.catPics) : [];
  const catPics = s.settings.catPics ?? [];
  /* a picture is kept with its category's name, in either language (picsCategory) */
  const isPicOf = (x: { name: string }, name: string) => picsCategory(x.name, autoData) === name;
  /* pictures whose category is not on his list any more (kept from before it was renamed): he can give them to another */
  const lostPics = autoRow.length ? catPics.filter((x) => !picsCategory(x.name, autoData) && !categoryItemOf(x.name, tileList)) : [];
  const changeCat = async (name: string, f: File) => {
    const r = await readPicture(f, lang, { max: 1600 });
    setBad(r.note ?? null);
    if (!r.url) return;
    const now = latest.current;
    const next = { ...now, settings: { ...now.settings, catPics: [...(now.settings.catPics ?? []).filter((x) => !isPicOf(x, name)), { name, image: r.url }] } };
    latest.current = next;
    onChange(next);
  };

  return (
    <>
      {text(s.settings.title, (title) => set({ title }), t.title, false, "title", <TitleLookFields lang={lang} s={s} value={s.titleLook} onChange={(titleLook) => onChange({ ...s, titleLook })} />)}
      <p className="text-xs leading-relaxed text-muted">{autoRow.length ? autoRowWords[lang].hint : t.tilesHint}</p>

      {autoRow.length > 0 && (
        <ItemList>
          {autoRow.map((x) => (
            <ItemCard
              key={x.label.en}
              lang={lang}
              name={x.label[lang]}
              empty=""
              /* eslint-disable-next-line @next/next/no-img-element */
              icon={<img src={x.image} alt="" className="h-8 w-7 shrink-0 rounded-md object-cover ring-1 ring-black/10" />}
              onRemove={catPics.some((p) => isPicOf(p, x.label.en)) ? () => set({ catPics: catPics.filter((p) => !isPicOf(p, x.label.en)) }) : undefined}
              removeLabel={autoRowWords[lang].back}
            >
              <ChangePicture lang={lang} image={x.image} onFile={(f) => void changeCat(x.label.en, f)} />
            </ItemCard>
          ))}
          {lostPics.map((x) => (
            <ItemCard
              key={`lost:${x.name}`}
              lang={lang}
              name={x.name}
              empty=""
              /* eslint-disable-next-line @next/next/no-img-element */
              icon={<img src={x.image} alt="" className="h-8 w-7 shrink-0 rounded-md object-cover opacity-60 ring-1 ring-black/10" />}
              onRemove={() => set({ catPics: catPics.filter((p) => p !== x) })}
              removeLabel={autoRowWords[lang].drop}
              note={<p className="flex items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold leading-relaxed text-amber-800"><span aria-hidden>⚠</span>{autoRowWords[lang].lost(x.name)}</p>}
            >
              <Field label={autoRowWords[lang].use}>
                <select value="" onChange={(e) => { const name = e.target.value; if (name) set({ catPics: [...catPics.filter((p) => p !== x && !isPicOf(p, name)), { ...x, name }] }); }} aria-label={autoRowWords[lang].use} className={`${input} h-10`}>
                  <option value="">{autoRowWords[lang].choose}</option>
                  {autoRow.map((c) => <option key={c.label.en} value={c.label.en}>{c.label[lang]}</option>)}
                </select>
              </Field>
            </ItemCard>
          ))}
        </ItemList>
      )}

      {items.length > 0 && (
        <ItemList>
          {items.map((x, i) => (
            <ItemCard
              key={x.key ?? i}
              lang={lang}
              name={x.label?.[lang]?.trim() || x.label?.[lang === "ar" ? "en" : "ar"]}
              /* with no name of their own, numbered ("Picture 2"), so many look different in the list */
              empty={`${listB[lang].tileN} ${i + 1}`}
              /* eslint-disable-next-line @next/next/no-img-element */
              icon={<img src={x.image} alt="" className="h-8 w-7 shrink-0 rounded-md object-cover ring-1 ring-black/10" />}
              extra={<StackArrows lang={lang} first={i === 0} last={i === items.length - 1} onMove={(d) => move(i, d)} />}
              force={!!cropping && cropping.key === x.key}
              onRemove={() => {
                const row = queue.find((c) => c.key === x.key && !c.before)?.row;
                setQueue((q) => q.filter((c) => c.key !== x.key));
                set({ items: tilesWithout(items, i, row) });
              }}
              removeLabel={t.removeTile}
              note={(() => {
                /* its page deleted, or with no title in a language of the store: hidden from those customers */
                const st = pageLinkState(x.link, storeLangs);
                const say = st === "gone" ? tilePageGoneWords[lang] : st === "untitled-ar" || st === "untitled-en" ? tilePageUntitledWords[lang][st === "untitled-ar" ? "ar" : "en"] : "";
                return say ? <button type="button" onClick={(e) => openFlagged(e.currentTarget)} className={flagCls}><span aria-hidden>⚠</span>{say}</button> : undefined;
              })()}
            >
              {cropping && cropping.key === x.key && (
                <DrawnFrame id={s.id} image={x.image} at={i} usual={4 / 5}>{(frame) => (
                <ImageCropper
                  key={cutFor(frame)}
                  lang={lang}
                  src={cropping.src}
                  /* the picture's zoom is the slider under it (decision #62), but a logo tile has no slider under it (the logos style
                     shows the whole logo, not moved in a frame): its zoom stays here */
                  zoom={s.settings.style === "logos"}
                  /* one place picks the shape: «شكل المعرض» / "Tile style" (designer notes: the cropper asked for a shape too, and
                     the style's own frame won); the cut fits the style's frame (editorial frames are wide: the whole picture), and in
                     the classic style the frame the theme draws */
                  shapes={square ? ["square"] : s.settings.style === "editorial" || s.settings.style === "logos" || placed ? ["original"] : [cutFor(frame)]}
                  out={1600}
                  type="image/jpeg"
                  onLive={(image) => edit(i, { image })}
                  onCancel={() => {
                    setQueue((q) => q.slice(1));
                    /* a picture that took another's place gives it back; one just added goes */
                    if (cropping.before) return edit(i, cropping.before);
                    set({ items: tilesWithout(items, i, cropping.row) });
                  }}
                  onDone={(image) => {
                    setQueue((q) => q.slice(1));
                    edit(i, { image });
                  }}
                />
                )}</DrawnFrame>
              )}
              {cropping?.key !== x.key && <ChangePicture lang={lang} image={x.image} onFile={(f) => void change(x.key ?? String(i), f)} />}
              <Field label={listB[lang].tileName}>
                <input value={x.label?.[lang] ?? ""} onChange={(e) => edit(i, { label: { ...(x.label ?? { en: "", ar: "" }), [lang]: e.target.value } })} placeholder={listB[lang].tileNamePh} aria-label={t.tileLabel} maxLength={40} className={`${input} h-10`} />
                <CharCount value={x.label?.[lang] ?? ""} text={x.label} max={40} />
                <RudeNote lang={lang} text={x.label?.[lang]} />
              </Field>
              <Field label={t.tileLink}>
                <LinkPicker lang={lang} value={x.link} onChange={(link) => edit(i, { link })} label={t.tileLink} labels={[x.label?.en, x.label?.ar]} />
                {tileGone(x.link) && <p className="flex items-start gap-1.5 rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold leading-relaxed text-rose-700"><span aria-hidden>⚠</span>{megaWords[lang].gone}</p>}
                <NameOpensCategory lang={lang} labels={[x.label?.en, x.label?.ar]} link={x.link} onLink={(link) => edit(i, { link })} />
              </Field>
              {/* its own short text and button (all optional: empty shows nothing); the button needs the link above */}
              <Blocked when={s.settings.style === "logos"} why={why(lang, `لا يعمل مع «${popT[lang].tilesLogos}» (من «${lx.tilesStyle}»).`, `Doesn't work with “${popT[lang].tilesLogos}” (in “${lx.tilesStyle}”).`)}>
              {(["text", "button"] as const).map((k) => {
                const name = k === "text" ? popT[lang].slideLine : popT[lang].slideButton;
                const max = k === "text" ? 120 : 40;
                return (
                  <Field key={k} label={`${name} (${popT[lang].optional})`}>
                    <input value={x[k]?.[lang] ?? ""} onChange={(e) => edit(i, { [k]: { ...(x[k] ?? { en: "", ar: "" }), [lang]: e.target.value } })} aria-label={name} maxLength={max} className={`${input} h-10`} />
                    <CharCount value={x[k]?.[lang] ?? ""} text={x[k]} max={max} />
                    <RudeNote lang={lang} text={x[k]?.[lang]} />
                    {k === "button" && !!x.button?.[lang]?.trim() && !x.link?.trim() && <p className="mt-1 text-xs text-amber-700">{hiddenWords[lang]}</p>}
                  </Field>
                );
              })}
              </Blocked>
              {/* «صورة كبيرة»: two columns and two rows, so big and small pictures mix */}
              {!showcase && <Blocked when={s.settings.style === "circles" || s.settings.style === "logos"} why={why(lang, `لا يعمل مع «${s.settings.style === "logos" ? popT[lang].tilesLogos : popT[lang].tilesCircles}» (من «${lx.tilesStyle}»).`, `Doesn't work with “${s.settings.style === "logos" ? popT[lang].tilesLogos : popT[lang].tilesCircles}” (in “${lx.tilesStyle}”).`)}>
                <Toggle on={!!x.big} onChange={(big) => edit(i, { big: big || undefined })} label={popT[lang].tileBig} />
              </Blocked>}
              {/* drag the picture to choose which part shows in its frame (the circle, or the tall card) */}
              {cropping?.key !== x.key && s.settings.style !== "logos" && (
                <Field label={listB[lang].tilePic}>
                  <DrawnFrame id={s.id} image={x.image} at={i} usual={4 / 5}>{(frame) => (
                    <PictureMover lang={lang} image={x.image} value={x.pos} onChange={(pos) => edit(i, { pos })} fill ratio={square ? "1 / 1" : s.settings.style === "editorial" || placed ? "4 / 3" : String(frame)} radius={s.settings.style === "circles" ? "999px" : "12px"} />
                  )}</DrawnFrame>
                </Field>
              )}
              <Blocked when={s.settings.style !== "editorial"} why={why(lang, `يعمل فقط مع «${lx.tilesEditorial}» (من «${lx.tilesStyle}»).`, `Works only with “${lx.tilesEditorial}” (in “${lx.tilesStyle}”).`)} fix={{ label: why(lang, `اختر «${lx.tilesEditorial}»`, `Use “${lx.tilesEditorial}”`), run: () => set({ style: "editorial" }) }}>
                <Field label={lx.tileChip}>
                  <Seg value={x.chip ?? "light"} onChange={(chip) => edit(i, { chip })} options={[{ key: "light", label: lx.chipLight }, { key: "dark", label: lx.chipDark }]} />
                </Field>
              </Blocked>
            </ItemCard>
          ))}
        </ItemList>
      )}

      <AddLimited count={items.length} max={10} label={t.addTile} words={limitWords[lang].pictures} multiple onPick={(el) => void add(el.files).then(() => { el.value = ""; })} />
      <PicNoteLine note={bad} />
      <p className="flex items-start gap-1.5 text-xs text-muted">
        {sizeIcon}
        {/* the size that fits the shape he picked (designer notes: it said tall pictures work best even for circles) */}
        <span><b className="font-semibold text-fg">{t.sizeLabel}:</b> {square ? (lang === "ar" ? "1000 × 1000 بكسل (مربعة)" : "1000 × 1000 px (square)") : s.settings.style === "editorial" || placed ? (lang === "ar" ? "1200 × 900 بكسل (عريضة، 4 إلى 3)" : "1200 × 900 px (wide, 4 to 3)") : s.settings.style === "logos" ? (lang === "ar" ? "شعار بخلفية شفافة (PNG أو SVG)" : "A logo on a clear background (PNG or SVG)") : t.tilesSpec}</span>
      </p>

      <Part lang={lang} label={lx.tilesStyle}>
        <Seg lang={lang} value={s.settings.style ?? "classic"} onChange={(style) => set({ style })} options={[{ key: "classic", label: lx.tilesClassic }, { key: "editorial", label: lx.tilesEditorial }, { key: "circles", label: popT[lang].tilesCircles }, { key: "logos", label: popT[lang].tilesLogos }, ...ownLooks]} cols={2} />
        {s.settings.style === "logos" && <p className="mt-2 text-xs leading-relaxed text-muted">{popT[lang].tilesLogosHint}</p>}
      </Part>
      {/* where the names sit on the classic tiles: on a dark fade (as before), on a small white label, or under the picture */}
      <Blocked when={(s.settings.style ?? "classic") !== "classic"} why={why(lang, `يعمل فقط مع «${lx.tilesClassic}» (من «${lx.tilesStyle}»).`, `Works only with “${lx.tilesClassic}” (in “${lx.tilesStyle}”).`)}>
        <Part lang={lang} label={popT[lang].tileNameLook}>
          <Seg value={s.settings.nameLook ?? "shade"} cols={3} onChange={(nameLook) => set({ nameLook })} options={[{ key: "shade", label: popT[lang].nameShade }, { key: "label", label: popT[lang].nameLabel }, { key: "under", label: popT[lang].nameUnder }]} />
        </Part>
      </Blocked>
      {/* the editorial look has a «عرض الكل» / "View all" beside the title: where it leads (none chosen: every product) */}
      <Blocked when={s.settings.style !== "editorial"} why={why(lang, `غير متاح لأن «${lx.tilesStyle}» ليس «${lx.tilesEditorial}».`, `Not available because “${lx.tilesStyle}” isn't “${lx.tilesEditorial}”.`)}>
        <Part lang={lang} label={popT[lang].viewAllLeads}>
          <LinkPicker lang={lang} value={s.settings.link ?? ""} onChange={(link) => set({ link })} label={popT[lang].viewAllLeads} none={popT[lang].viewAllEvery} />
        </Part>
      </Blocked>

      {/* the looks that place their pictures themselves (a row that opens, a list of articles, the showcase) have no number per row */}
      <Blocked when={placed} why={why(lang, "هذا الشكل يرتّب الصور بطريقته، فليس له عدد في الصف.", "This look places its pictures in its own way, so it has no number per row.")}>
        <Part lang={lang} label={t.tilesPerRow}>
          <div className="flex gap-2">
            {/* 6 and 8 suit small circles; on a phone the row keeps 2 to 4 */}
            {([3, 4, 5, 6, 8] as const).map((n) => (
              <button key={n} type="button" onClick={() => set({ columns: n })} aria-pressed={s.settings.columns === n} className={`h-10 flex-1 rounded-xl border text-sm font-semibold transition ${s.settings.columns === n ? "border-ink bg-ink text-onink [&_.text-muted]:!text-onink/80" : "border-fg/15 hover:bg-soft"}`}>
                {n}
              </button>
            ))}
          </div>
        </Part>
      </Blocked>
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Promo banners: a picture with a title, text and button on top      */
/* ------------------------------------------------------------------ */

export function BannersForm({ lang, s, onChange }: { lang: Lang; s: BannersEl; onChange: (s: SectionConfig) => void }) {
  const { look } = useContext(BlockNow);
  /* what each banner's words sit on, as the store draws it, so a color that vanishes there is warned about */
  const page = useContext(PageLookNow);
  const storeColor = useContext(StoreColorNow);
  const t = dc[lang].form;
  const lx = dc[lang].luxe;
  const items = s.settings.items ?? [];
  const keys = useItemKeys(items);
  /* a banner's extra pictures are plain addresses, so their rows keep keys of their own (by the banner's key) */
  const picKeys = useRef(new Map<number, string[]>());
  const picKeysOf = (banner: number, n: number) => {
    const row = picKeys.current.get(banner) ?? [];
    while (row.length < n) row.push(newKey());
    row.length = n;
    picKeys.current.set(banner, row);
    return row;
  };
  const set = (next: Banner[]) => onChange({ ...s, settings: { ...s.settings, items: next } });
  const shopNow = useContext(ShopNow);
  /* the banner's display fonts, named as in the store's one font list */
  const fontName = (k: DisplayFont) => storeFonts.find((f) => f.key === k)?.name[lang] ?? k;
  const fonts: { key: DisplayFont; label: string }[] = [{ key: "default", label: lx.fontDefault }, { key: "ruqaa", label: fontName("ruqaa") }, { key: "lemonada", label: fontName("lemonada") }, { key: "amiri", label: fontName("amiri") }];
  const edit = (i: number, patch: Partial<Banner>) => set(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  /* The "color card" look has no frosted panel, outline button or fixed height: those fields belong to the photo look only */
  const anyPhoto = items.some((x) => x.variant !== "card");
  const bi = (i: number, k: "title" | "text" | "button" | "eyebrow", v: string) => edit(i, { [k]: { ...(items[i][k] ?? { en: "", ar: "" }), [lang]: v } } as Partial<Banner>);
  /* the photo look, and the color card of the Lamma theme and of the free Jawhar */
  const using = useContext(UsingTheme);
  const cardOf = using === "jawhar" || !mayUseLook("lamma") ? "jawhar" : "lamma";
  /* banners a theme lays out as one picture wall (globals.css): Mawja's three, and the two beside Raneen's cover */
  const oneHeight = (using === "mawja" && (s.like ?? s.id) === "trio") || (using === "raneen" && (s.like ?? s.id) === "sides");
  /* a banner with no panel that its theme draws in a place of its own (Wahj's and Mawja's pairs): that place is a choice
     too, so it is shown as picked and can be picked again */
  const theirs = (themeSetting(using, s, "items") as Banner[] | undefined)?.map((x): Banner["position"] => ((x.panel ?? "none") === "none" && x.position !== "center" && x.position !== "bottom-start" ? x.position : undefined));
  const ownPlace = (i: number) => (theirs?.includes(items[i].position) ? items[i].position : theirs?.[i]);
  const variants = [{ key: "photo" as const, label: popT[lang].variantPhoto }, { key: "card" as const, label: popT[lang].variantCard, theme: cardOf }];

  return (
    <>
      <p className="text-xs leading-relaxed text-muted">{t.bannersHint}</p>
      <Blocked when={!anyPhoto || oneHeight} why={oneHeight ? why(lang, "في هذا الثيم ارتفاع هذه البنرات من ترتيبها معًا، فلا يتغيّر وحده.", "In this theme these banners get their height from how they sit together, so it doesn't change on its own.") : why(lang, `يعمل فقط عندما يكون «${popT[lang].bannerVariant}» في بنر واحد على الأقل «${popT[lang].variantPhoto}».`, `Works only when at least one banner has “${popT[lang].bannerVariant}” set to “${popT[lang].variantPhoto}”.`)}>
      <Part lang={lang} label={lx.bannerHeight}>
        <Seg value={s.settings.height ?? "normal"} onChange={(height) => onChange({ ...s, settings: { ...s.settings, height } })} options={[{ key: "normal", label: lx.heightNormal }, { key: "tall", label: lx.heightTall }]} />
      </Part>
      </Blocked>
      <ItemList>
      {items.map((x, i) => (
        <ItemCard
          key={keys[i]}
          lang={lang}
          /* a new banner's sample title («مجموعة جديدة») would name every new one the same: those are numbered ("Banner 2"), like the tiles */
          name={((b) => (b.trim() && !Object.values(newBanner().title).includes(b.trim()) ? b : ""))(x.title?.[lang]?.trim() || x.title?.[lang === "ar" ? "en" : "ar"] || "") || undefined}
          empty={`${listB[lang].bannerN} ${i + 1}`}
          icon={<span aria-hidden className="h-6 w-6 shrink-0 rounded-md ring-1 ring-black/10" style={{ background: x.variant === "card" ? x.bg || page.primary : x.image ? `center / cover url(${x.image})` : "linear-gradient(135deg, #7a3ea1, #2f6fde)" }} />}
          onRemove={() => set(items.filter((_, j) => j !== i))}
          removeLabel={t.removeBanner}
          note={hasWords(x.button) && !x.link?.trim() && !shopNow ? <button type="button" onClick={(e) => openFlagged(e.currentTarget)} className={flagCls}><span aria-hidden>⚠</span>{hiddenWords[lang]}</button> : undefined}
        >
          <IfChoices value={x.variant ?? "photo"} options={variants}>
            <Part lang={lang} label={popT[lang].bannerVariant}>
              <Seg lang={lang} value={x.variant ?? "photo"} onChange={(variant) => edit(i, { variant })} options={variants} />
            </Part>
          </IfChoices>
          {x.variant === "card" && (
            <FromTheme.Provider value="lamma">
              <Part lang={lang} label={popT[lang].cardColor}>
                <FillPicker lang={lang} value={x.bg ?? ""} fallback={page.primary} onChange={(bg) => edit(i, { bg })} label={popT[lang].cardColor} list={popPastels} />
              </Part>
              <div className="space-y-3">
                <p className="flex items-center gap-1 text-sm font-semibold">{popT[lang].morePics}<ThemeMark lang={lang} theme="lamma" /></p>
                <p className="text-xs leading-relaxed text-muted">{popT[lang].morePicsHint}</p>
                {(x.images ?? []).map((img, k, all) => (
                  <div key={picKeysOf(keys[i], all.length)[k]} className="space-y-2 rounded-xl border border-fg/10 p-2.5">
                    <PhotoPicker lang={lang} value={img} onChange={(v) => edit(i, { images: (x.images ?? []).map((y, j) => (j === k ? v : y)), imagesPos: (x.imagesPos ?? []).map((y, j) => (j === k ? undefined : y)) })} max={1200} />
                    <PictureMover lang={lang} image={img} value={x.imagesPos?.[k]} onChange={(pos) => edit(i, { imagesPos: Array.from({ length: Math.max(k + 1, (x.imagesPos ?? []).length) }, (_, j) => (j === k ? pos : x.imagesPos?.[j])) })} fill ratio="3 / 4" radius="14px" />
                    <button type="button" onClick={() => { picKeys.current.get(keys[i])?.splice(k, 1); edit(i, { images: (x.images ?? []).filter((_, j) => j !== k), imagesPos: (x.imagesPos ?? []).filter((_, j) => j !== k) }); }} className="text-xs font-semibold text-rose-600 hover:underline">{popT[lang].removePic}</button>
                  </div>
                ))}
                <AddLimited compact count={(x.images ?? []).length} max={3} label={popT[lang].addPic} words={limitWords[lang].pictures} onAdd={() => edit(i, { images: [...(x.images ?? []), ""] })} />
              </div>
                      <Part lang={lang} label={popT[lang].shape}>
                <Seg value={x.shape ?? "arch"} onChange={(shape) => edit(i, { shape })} options={[{ key: "arch", label: popT[lang].shapeArch }, { key: "tilt", label: popT[lang].shapeTilt }]} />
              </Part>
            </FromTheme.Provider>
          )}
          <Field label={listB[lang].bannerPic}>
            <div className="space-y-3">
              <PhotoPicker lang={lang} value={x.image} onChange={(image) => edit(i, { image, pos: undefined })} max={1600} />
              <DrawnFrame id={s.id} image={x.image} at={i} usual={x.variant === "card" ? 3 / 4 : 16 / 9}>{(frame) => <PictureMover lang={lang} image={x.image} value={x.pos} onChange={(pos) => edit(i, { pos })} ratio={String(x.variant === "card" ? 3 / 4 : frame)} radius={x.variant === "card" ? (x.shape === "tilt" ? "20px" : "999px 999px 20px 20px") : "12px"} />}</DrawnFrame>
            </div>
          </Field>
          {/* every part of the banner on its own: its box, and its own options behind the ▾ */}
          <div className="divide-y divide-fg/10 [&>*]:py-4">
            <Part lang={lang} label={t.bannerTitle} more={
              <>
                <StyleBar lang={lang} value={x.styles?.title} onChange={(v) => edit(i, { styles: { ...(x.styles ?? {}), title: v } })} boldNow drawn={{ id: s.id, words: x.title?.[lang] }} />
                <Field label={lx.bannerFont}>
                  <Seg value={x.font ?? "default"} onChange={(font) => edit(i, { font })} options={fonts} />
                </Field>
                <Stepper lang={lang} label={lx.titleSize} value={x.titleSize ?? (x.variant === "card" ? 64 : 84)} auto={x.titleSize === undefined} min={20} max={200} onChange={(titleSize) => edit(i, { titleSize })} onReset={() => edit(i, { titleSize: undefined })} />
                <ColorChip lang={lang} label={lx.bannerTitleColor} value={x.titleColor} auto={bannerAuto(x, look, storeColor, "words")} onChange={(titleColor) => edit(i, { titleColor })} onReset={() => edit(i, { titleColor: undefined })} on={bannerSurface(x, page.primary, storeColor)} />
              </>
            }>
              <input value={x.title?.[lang] ?? ""} onChange={(e) => bi(i, "title", e.target.value)} placeholder={listB[lang].bannerTitlePh} aria-label={t.bannerTitle} maxLength={60} className={`${input} h-10`} />
              <CharCount value={x.title?.[lang] ?? ""} text={x.title} max={60} />
              <RudeNote lang={lang} text={x.title?.[lang]} />
            </Part>
            <Part lang={lang} label={t.bannerText} more={
              <>
                <StyleBar lang={lang} value={x.styles?.text} onChange={(v) => edit(i, { styles: { ...(x.styles ?? {}), text: v } })} boldNow={false} drawn={{ id: s.id, words: x.text?.[lang] }} />
                <Field label={lx.bannerTextFont}>
                  <Seg value={x.textFont ?? "default"} onChange={(textFont) => edit(i, { textFont })} options={fonts} />
                </Field>
                <Stepper lang={lang} label={lx.textSize} value={x.textSize ?? (x.textFont && x.textFont !== "default" ? 20 : 15)} auto={x.textSize === undefined} min={10} max={60} onChange={(textSize) => edit(i, { textSize })} onReset={() => edit(i, { textSize: undefined })} />
                <ColorChip lang={lang} label={lx.bannerTextColor} value={x.textColor} auto={bannerAuto(x, look, storeColor, "words")} onChange={(textColor) => edit(i, { textColor })} onReset={() => edit(i, { textColor: undefined })} on={bannerSurface(x, page.primary, storeColor)} />
              </>
            }>
              <textarea value={x.text?.[lang] ?? ""} onChange={(e) => bi(i, "text", e.target.value)} placeholder={listB[lang].bannerTextPh} aria-label={t.bannerText} rows={2} maxLength={140} className={`${input} resize-none py-2.5`} />
              <CharCount value={x.text?.[lang] ?? ""} text={x.text} max={140} />
              <RudeNote lang={lang} text={x.text?.[lang]} />
            </Part>
            <Part lang={lang} label={lx.bannerEyebrow} more={
              <>
                <StyleBar lang={lang} value={x.styles?.eyebrow} onChange={(v) => edit(i, { styles: { ...(x.styles ?? {}), eyebrow: v } })} boldNow drawn={{ id: s.id, words: x.eyebrow?.[lang] }} />
                {(x.variant === "card" || (x.panel !== "light" && x.panel !== "dark")) && <Stepper lang={lang} label={popT[lang].eyebrowSize} value={x.eyebrowSize ?? (x.variant === "card" ? 24 : 13)} auto={x.eyebrowSize === undefined} min={10} max={60} onChange={(eyebrowSize) => edit(i, { eyebrowSize })} onReset={() => edit(i, { eyebrowSize: undefined })} />}
                <ColorChip lang={lang} label={lx.bannerEyebrowColor} value={x.eyebrowColor} auto={bannerAuto(x, look, storeColor, "eyebrow")} onChange={(eyebrowColor) => edit(i, { eyebrowColor })} onReset={() => edit(i, { eyebrowColor: undefined })} on={bannerSurface(x, page.primary, storeColor)} />
              </>
            }>
              <input value={x.eyebrow?.[lang] ?? ""} onChange={(e) => bi(i, "eyebrow", e.target.value)} placeholder={listB[lang].bannerEyebrowPh} aria-label={lx.bannerEyebrow} maxLength={40} className={`${input} h-10`} />
              <CharCount value={x.eyebrow?.[lang] ?? ""} text={x.eyebrow} max={40} />
              <RudeNote lang={lang} text={x.eyebrow?.[lang]} />
            </Part>
            <Part lang={lang} label={t.bannerButton} flag={hasWords(x.button) && !x.link?.trim() && !shopNow ? hiddenWords[lang] : undefined} more={
              <>
                <Blocked when={bannerButtonIdle(x).color === "place"} why={why(lang, `يعمل فقط مع خلفية من «${lx.bannerPanel}»، أو عندما يكون «${popT[lang].heroTextPos}» «${popT[lang].bannerCenter}».`, `Works only with a “${lx.bannerPanel}”, or with “${popT[lang].heroTextPos}” set to “${popT[lang].bannerCenter}”.`)}>
                <div className="space-y-3">
                <Blocked when={["card", "color"].includes(bannerButtonIdle(x).style)} why={bannerButtonIdle(x).style === "card" ? why(lang, `يعمل فقط مع «${popT[lang].variantPhoto}» (من «${popT[lang].bannerVariant}»).`, `Works only with “${popT[lang].variantPhoto}” (in “${popT[lang].bannerVariant}”).`) : why(lang, `يعمل بعد أن تختار «${lx.bannerButtonColor}».`, `Works once you choose a “${lx.bannerButtonColor}”.`)}>
                  <Field label={lx.bannerButtonStyle}>
                    <Seg value={x.buttonStyle ?? "filled"} onChange={(buttonStyle) => edit(i, { buttonStyle })} options={[{ key: "filled", label: lx.btnFilled }, { key: "outline", label: lx.btnOutline }]} />
                  </Field>
                </Blocked>
                <ColorChip lang={lang} label={lx.bannerButtonColor} value={x.accent} auto={bannerAuto(x, look, storeColor, "button")} onChange={(accent) => edit(i, { accent })} onReset={() => edit(i, { accent: undefined })} on={x.variant !== "card" && x.buttonStyle === "outline" ? bannerSurface(x, page.primary, storeColor) : undefined} />
                </div>
                </Blocked>
              </>
            }>
              <input value={x.button?.[lang] ?? ""} onChange={(e) => bi(i, "button", e.target.value)} placeholder={listB[lang].bannerButtonPh} aria-label={t.bannerButton} maxLength={30} className={`${input} h-10`} />
              <CharCount value={x.button?.[lang] ?? ""} text={x.button} max={30} />
              <RudeNote lang={lang} text={x.button?.[lang]} />
              {/* no link of his: all the products, as the cover's button (decision #39), and the picker says so */}
              <Leads lang={lang} label={t.bannerLink} value={x.link?.trim() || shopNow} onChange={(link) => edit(i, { link })} words={x.button} />
            </Part>
            <Blocked when={x.variant === "card"} why={why(lang, `يعمل فقط مع «${popT[lang].variantPhoto}» (من «${popT[lang].bannerVariant}»).`, `Works only with “${popT[lang].variantPhoto}” (in “${popT[lang].bannerVariant}”).`)}>
              <div className="space-y-3">
                <Part lang={lang} label={lx.bannerPanel}>
                  <Seg value={x.panel ?? "none"} cols={3} onChange={(panel) => edit(i, { panel })} options={[{ key: "none", label: lx.panelNone }, { key: "light", label: lx.panelLight }, { key: "dark", label: lx.panelDark }]} />
                </Part>
                <Blocked when={!(x.panel === "light" || x.panel === "dark")} why={why(lang, `لا يعمل مع «${lx.panelNone}» (من «${lx.bannerPanel}»).`, `Doesn't work with “${lx.panelNone}” (in “${lx.bannerPanel}”).`)}>
                  <div className="space-y-3">
                    <Part lang={lang} label={lx.bannerPanelColor}>
                      <ColorPicker value={x.panelColor || (x.panel === "dark" ? "#12100d" : "#fff5f8")} onChange={(panelColor) => edit(i, { panelColor })} label={lx.bannerPanelColor} bad={dc[lang].identity.hexBad} list={["#ffffff", "#f4efe6", "#1f0433", "#ae72ff", "#b03a5b"]} />
                      {x.panelColor && (
                        <button type="button" onClick={() => edit(i, { panelColor: "" })} className="mt-2 text-sm font-semibold text-primary hover:underline">{lx.bannerPanelAuto}</button>
                      )}
                    </Part>
                    <Part lang={lang} label={lx.bannerPosition}>
                      <Seg value={x.position ?? "top-start"} onChange={(position) => edit(i, { position })} options={[{ key: "top-start", label: lx.posTopStart }, { key: "top-end", label: lx.posTopEnd }, { key: "bottom-start", label: lx.posBottomStart }, { key: "bottom-end", label: lx.posBottomEnd }, { key: "center", label: popT[lang].bannerCenter }]} />
                    </Part>
                  </div>
                </Blocked>
                {/* with no panel the words sit at the bottom of the picture, or in the middle */}
                <Blocked when={(x.panel ?? "none") !== "none"} why={why(lang, `يعمل فقط مع «${lx.panelNone}» (من «${lx.bannerPanel}»).`, `Works only with “${lx.panelNone}” (in “${lx.bannerPanel}”).`)}>
                  <Part lang={lang} label={popT[lang].heroTextPos}>
                    <Seg value={x.position === "center" || (x.position && ownPlace(i) === x.position) ? x.position : "bottom-start"} onChange={(position) => edit(i, { position })} options={[{ key: "bottom-start", label: lx.posBottomStart }, { key: "center", label: popT[lang].bannerCenter }, ...(ownPlace(i) ? [{ key: ownPlace(i)!, label: popT[lang].bannerThemePlace }] : [])]} />
                  </Part>
                </Blocked>
              </div>
            </Blocked>
          </div>
        </ItemCard>
      ))}
      </ItemList>

      {/* up to 12 (what a saved design keeps); three sit in a row and the rest go on the next rows */}
      <AddLimited count={items.length} max={12} label={t.addBanner} words={limitWords[lang].banners} onAdd={() => set([...items, { ...newBanner(), variant: items[items.length - 1]?.variant }])} />
      <p className="flex items-start gap-1.5 text-xs text-muted">
        {sizeIcon}
        <span><b className="font-semibold text-fg">{t.sizeLabel}:</b> {t.bannersSpec}</span>
      </p>
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Notes ribbon: a dark strip of short words                          */
/* ------------------------------------------------------------------ */

type RibbonEl = Extract<SectionConfig, { type: "ribbon" }>;

export function RibbonForm({ lang, s, onChange }: { lang: Lang; s: RibbonEl; onChange: (s: SectionConfig) => void }) {
  const lx = dc[lang].luxe;
  const items = s.settings.items ?? [];
  const set = settingsSetter(s, onChange);
  return (
    <>
      <p className="text-xs leading-relaxed text-muted">{lx.ribbonHint}</p>
      <ol className="space-y-2">
        {items.map((w, i) => (
          <li key={i} className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <input value={w[lang] ?? ""} onChange={(e) => set({ items: items.map((x, j) => (j === i ? { ...x, [lang]: e.target.value } : x)) })} placeholder={lx.ribbonWord} aria-label={lx.ribbonWord} maxLength={120} className={`${input} h-10`} />
              <CharCount value={w[lang] ?? ""} text={w} max={120} />
              <RudeNote lang={lang} text={w[lang]} />
            </div>
            <button type="button" className={`${roundBtnSm} mt-1.5 hover:!text-rose-600`} onClick={() => set({ items: items.filter((_, j) => j !== i) })} aria-label={lx.ribbonRemove} title={lx.ribbonRemove}>{ic.trash}</button>
          </li>
        ))}
      </ol>
      <AddLimited count={items.length} max={12} label={lx.ribbonAdd} words={limitWords[lang].words} onAdd={() => set({ items: [...items, { en: "", ar: "" }] })} />
      <Part lang={lang} label={lx.ribbonMotion}>
        <Seg lang={lang} value={s.settings.motion ?? "move"} onChange={(motion) => set({ motion })} options={[{ key: "move", label: lx.ribbonMove }, { key: "still", label: lx.ribbonStill }]} />
        <p className="mt-1.5 text-xs text-muted">{s.settings.motion === "still" ? lx.ribbonStillHint : lx.ribbonMoveHint}</p>
      </Part>
      <Blocked when={s.settings.motion === "still"} why={why(lang, `يعمل فقط مع «${lx.ribbonMove}» (من «${lx.ribbonMotion}»).`, `Works only with “${lx.ribbonMove}” (in “${lx.ribbonMotion}”).`)}>
        <Part lang={lang} label={lx.ribbonSpeed}>
          <Seg lang={lang} value={s.settings.speed ?? "normal"} onChange={(speed) => set({ speed })} cols={3} options={[{ key: "slow", label: lx.ribbonSlow }, { key: "normal", label: lx.ribbonNormal }, { key: "fast", label: lx.ribbonFast }]} />
        </Part>
      </Blocked>
      <Stepper lang={lang} label={lx.ribbonSize} value={s.settings.size ?? 18} auto={s.settings.size === undefined} min={12} max={120} onChange={(size) => set({ size })} onReset={() => set({ size: undefined })} />
      <Part lang={lang} label={lx.ribbonBg}>
        <FillPicker lang={lang} value={s.settings.background} fallback="#1f0433" onChange={(background) => set({ background })} label={lx.ribbonBg} list={["#1f0433", "#3c1c54", "#ffffff"]} />
      </Part>
      <Part lang={lang} label={lx.ribbonText}>
        <ColorPicker value={s.settings.color} onChange={(color) => set({ color })} label={lx.ribbonText} bad={dc[lang].identity.hexBad} list={["#dcc6ff", "#ffffff", "#c9a46a", "#1f0433"]} />
        {/* hard to read on his band: one color gives way to an automatic one, a gradient keeps his (decision #23) */}
        <Bad show={!!s.settings.color && !!s.settings.background && !readsOn(s.settings.color, s.settings.background)} text={isGradient(s.settings.background) ? popT[lang].lowContrastKept : popT[lang].lowContrast} />
      </Part>
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Colored chips                                                      */
/* ------------------------------------------------------------------ */

type ChipsEl = Extract<SectionConfig, { type: "chips" }>;

export function ChipsForm({ lang, s, onChange }: { lang: Lang; s: ChipsEl; onChange: (s: SectionConfig) => void }) {
  const pp = popT[lang];
  const t = dc[lang];
  const items = s.settings.items ?? [];
  const [handle, setHandle] = useState<number | null>(null);
  const set = (next: ChipsEl["settings"]["items"]) => onChange({ ...s, settings: { ...s.settings, items: next } });
  const setRule = settingsSetter(s, onChange);
  const edit = (i: number, patch: Partial<ChipsEl["settings"]["items"][number]>) => set(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  /* Moves the button at `from` to the place `to` */
  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length || from === to) return;
    const next = [...items];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x);
    set(next);
  };
  const dragRow = useDragRow(move, handle, setHandle);
  return (
    <>
      <p className="text-xs leading-relaxed text-muted">{pp.chipsHint}</p>
      <p className="text-xs leading-relaxed text-muted">{pp.chipMove}</p>
      <ItemList>
      {items.map((x, i) => (
        <div
          key={x.key ?? i}
          {...dragRow(i)}
        >
          <ItemCard
            lang={lang}
            name={x.label[lang]?.trim() || x.label[lang === "ar" ? "en" : "ar"]}
            empty={listB[lang].newChip}
            icon={<span aria-hidden className="h-5 w-5 shrink-0 rounded-full ring-1 ring-black/10" style={{ background: x.color }} />}
            extra={
              <span aria-hidden title={t.actions.drag} onMouseDown={() => setHandle(i)} onMouseUp={() => setHandle(null)} className="-ms-1 grid h-7 w-6 shrink-0 cursor-grab place-items-center text-muted/70 active:cursor-grabbing">
                {gripIcon}
              </span>
            }
            onRemove={() => set(items.filter((_, j) => j !== i))}
            removeLabel={pp.chipRemove}
            note={hasWords(x.label) && !x.link?.trim() ? <button type="button" onClick={(e) => openFlagged(e.currentTarget)} className={flagCls}><span aria-hidden>⚠</span>{hiddenWords[lang]}</button> : undefined}
          >
            <Field label={pp.chipLabel}>
              <input value={x.label[lang] ?? ""} onChange={(e) => edit(i, { label: { ...x.label, [lang]: e.target.value } })} placeholder={listB[lang].chipPh} aria-label={pp.chipLabel} maxLength={24} className={`${input} h-10`} />
              <CharCount value={x.label[lang] ?? ""} text={x.label} max={24} />
              <RudeNote lang={lang} text={x.label[lang]} />
            </Field>
            <Part lang={lang} label={pp.chipColor}>
              <ColorPicker value={x.color} onChange={(color) => edit(i, { color })} label={pp.chipColor} bad={dc[lang].identity.hexBad} list={popPastels} />
            </Part>
            <Part lang={lang} label={pp.chipLink} flag={hasWords(x.label) && !x.link?.trim() ? hiddenWords[lang] : undefined}>
              <div data-leads={hasWords(x.label) && !x.link?.trim() ? "hidden" : undefined}>
                <LinkPicker lang={lang} value={x.link} onChange={(link) => edit(i, { link })} label={pp.chipLink} />
              </div>
            </Part>
          </ItemCard>
        </div>
      ))}
      </ItemList>
      <AddLimited count={items.length} max={8} label={pp.chipAdd} words={limitWords[lang].buttons} onAdd={() => set([...items, newChip(items.length, newKey())])} />

      <div className="space-y-3 rounded-xl bg-soft/70 p-3">
        <p className="text-sm font-semibold">{pp.chipRules}</p>
        <Part lang={lang} label={pp.chipAlign}>
          <Seg value={s.settings.align ?? "center"} cols={3} onChange={(align) => setRule({ align })} options={[{ key: "start", label: pp.alStart }, { key: "center", label: pp.alCenter }, { key: "end", label: pp.alEnd }]} />
        </Part>
        <Part lang={lang} label={pp.chipSize}>
          <Seg value={s.settings.size ?? "md"} cols={3} onChange={(size) => setRule({ size })} options={[{ key: "sm", label: pp.szS }, { key: "md", label: pp.szM }, { key: "lg", label: pp.szL }]} />
        </Part>
        <Toggle on={s.settings.tilt !== false} onChange={(tilt) => setRule({ tilt })} label={pp.chipTilt} />
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Newsletter                                                         */
/* ------------------------------------------------------------------ */

type NewsEl = Extract<SectionConfig, { type: "newsletter" }>;

/* The newsletter block inside the footer */
const footSignT = {
  ar: { on: "داخل تذييل الصفحة", hint: "يظهر صندوق الاشتراك أعلى تذييل الصفحة في كل صفحات المتجر، بدل مكانه في الصفحة الرئيسية.", footerColors: "ألوان التذييل", welcome: "نافذة ترحيب عند أول زيارة", welcomeHint: "يظهر صندوق الاشتراك نافذةً منبثقة بعد ثوانٍ من أول زيارة للعميل (مرة واحدة)، بدل مكانه في الصفحة الرئيسية." },
  en: { on: "Inside the footer", hint: "The sign-up box shows at the top of the footer on every page of the store, instead of its place on the home page.", footerColors: "The footer's colors", welcome: "Welcome pop-up on a first visit", welcomeHint: "The sign-up box pops up a few seconds into a customer's first visit (once), instead of its place on the home page." },
} as const;
export function NewsletterForm({ lang, s, home, onChange, text }: { lang: Lang; s: NewsEl; /* a block of the home page: only there can it sit inside the footer or pop up (config.ts drawnWhere) */ home: boolean; onChange: (s: SectionConfig) => void; text: (v: { en: string; ar: string }, set: (b: { en: string; ar: string }) => void, label: string, area?: boolean, field?: string, more?: React.ReactNode) => React.ReactNode }) {
  const pp = popT[lang];
  const set = settingsSetter(s, onChange);
  const st = s.settings;
  /* inside the footer as the store draws it: a page's own sign-up never is (it is drawn in its place there) */
  const inFoot = home && !!st.inFooter;
  return (
    <>
      <p className="text-xs leading-relaxed text-muted">{pp.nHint}</p>
      {/* «داخل تذييل الصفحة» and «نافذة ترحيب»: only for a sign-up of the home page (they do nothing on a page's blocks) */}
      {/* «داخل تذييل الصفحة»: the block moves to the top of the footer, in the footer's colors at first */}
      {home && <div>
        <Toggle on={!!st.inFooter} onChange={(on) => set(on ? { inFooter: true, welcome: false, background: "" } : { inFooter: false, background: st.background || "#2b1b47" })} label={footSignT[lang].on} />
        <p className="mt-1 text-xs leading-relaxed text-muted">{footSignT[lang].hint}</p>
      </div>}
      {/* «نافذة ترحيب»: the block pops up once on a shopper's first visit instead of sitting on the home page */}
      {home && <div>
        <Toggle on={!!st.welcome} onChange={(on) => set(on ? { welcome: true, inFooter: false, background: st.background || "#2b1b47" } : { welcome: false })} label={footSignT[lang].welcome} />
        <p className="mt-1 text-xs leading-relaxed text-muted">{footSignT[lang].welcomeHint}</p>
      </div>}
      {text(st.title, (title) => set({ title }), pp.nTitle, false, "title")}
      {/* the store colours the word only where the title has it as typed: say so when it doesn't (designer notes) */}
      {text(st.accentWord, (accentWord) => set({ accentWord }), pp.nAccent, false, undefined, (st.accentWord?.[lang] ?? "").trim() && !(st.title?.[lang] ?? "").includes((st.accentWord?.[lang] ?? "").trim()) ? (
        <p role="status" className="text-xs font-semibold text-amber-700">{lang === "ar" ? "هذه الكلمة ليست في العنوان، فلا يتلوّن شيء. اكتبها كما هي في العنوان." : "This word isn't in the title, so nothing is coloured. Type it as it is in the title."}</p>
      ) : undefined)}
      {/* a sentence, not a name: a text box like the other paragraphs (the 60-letter line cut it mid-word: "...special of") */}
      {text(st.text, (t) => set({ text: t }), pp.nText, true, "text", <SubFontField lang={lang} value={s.subFont} onChange={(subFont) => onChange({ ...s, subFont })} />)}
      {text(st.button, (button) => set({ button }), pp.nButton)}
      {text(st.placeholder, (placeholder) => set({ placeholder }), pp.nPlaceholder)}
      {text(st.thanks, (thanks) => set({ thanks }), pp.nThanks, true)}
      <Part lang={lang} label={pp.nBg}>
        <div className="space-y-3">
          {inFoot && <Seg value={st.background ? "own" : "footer"} onChange={(k) => set({ background: k === "footer" ? "" : "#2b1b47" })} options={[{ key: "footer", label: footSignT[lang].footerColors }, { key: "own", label: pp.pickColor }]} />}
          {(!inFoot || !!st.background) && <FillPicker lang={lang} value={st.background} fallback="#2b1b47" onChange={(background) => set({ background })} label={pp.nBg} list={["#2b1b47", "#ae72ff", "#ffffff"]} />}
        </div>
      </Part>
      <Part lang={lang} label={pp.nAccentColor}>
        <ColorPicker value={st.accent} onChange={(accent) => set({ accent })} label={pp.nAccentColor} bad={dc[lang].identity.hexBad} list={["#ffe36e", "#ff8fb1", "#9eec98", "#c9b6ff", "#ffffff"]} />
        {/* hard to read on his band: one color gives way to an automatic one, a gradient keeps his (decision #23) */}
        <Bad show={!!st.accent && !!st.background && !readsOn(st.accent, st.background)} text={isGradient(st.background) ? popT[lang].lowContrastKept : popT[lang].lowContrast} />
      </Part>
      <Part lang={lang} label={pp.nAfter}>
        <Seg value={st.after ?? "message"} onChange={(after) => set({ after })} options={[{ key: "message", label: pp.nAfterMsg }, { key: "link", label: pp.nAfterLink }, { key: "popup", label: pp.nAfterPop }]} cols={1} />
      </Part>
      {st.after === "link" && <LinkPicker lang={lang} value={st.link ?? ""} onChange={(link) => set({ link })} label={pp.nAfter} />}
      {st.after === "popup" && (() => {
        const pop = st.popup ?? { title: { en: "You are in!", ar: "شكرًا لانضمامك!" }, text: st.thanks, button: { en: "Great", ar: "تمام" }, background: "#ffffff", accent: st.buttonColor };
        const setPop = (patch: Partial<typeof pop>) => set({ popup: { ...pop, ...patch } });
        return (
          <div className="space-y-4 rounded-xl bg-soft/70 p-3">
            <p className="text-xs leading-relaxed text-muted">{pp.popHint}</p>
            {text(pop.title, (title) => setPop({ title }), pp.popTitle, false, "popup")}
            {text(pop.text, (t) => setPop({ text: t }), pp.popText, true, "popup", <SubFontField lang={lang} value={pop.textFont} onChange={(textFont) => setPop({ textFont })} />)}
            {text(pop.button, (button) => setPop({ button }), pp.popButton, false, "popup")}
            <Part lang={lang} label={pp.popBg} field="popup">
              <FillPicker lang={lang} value={pop.background} fallback="#ffffff" onChange={(background) => setPop({ background })} label={pp.popBg} list={["#ffffff", "#dcc6ff", "#ffe36e", "#2b1b47"]} />
            </Part>
            <Part lang={lang} label={pp.popAccent} field="popup">
              <ColorPicker value={pop.accent} onChange={(accent) => setPop({ accent })} label={pp.popAccent} bad={dc[lang].identity.hexBad} list={["#ffe36e", "#ff8fb1", "#9eec98", "#c9b6ff", "#ffffff"]} />
            </Part>
            <Part lang={lang} label={pp.popPic} field="popup">
              <PhotoPicker lang={lang} value={pop.image ?? ""} onChange={(image) => setPop({ image, imagePos: undefined })} max={1000} />
              <PictureMover lang={lang} image={pop.image ?? ""} value={pop.imagePos} onChange={(imagePos) => setPop({ imagePos })} fill ratio="12 / 5" radius="12px" />
            </Part>
          </div>
        );
      })()}
      <SubscribersBox lang={lang} />
      <Part lang={lang} label={pp.nButtonColor}>
        <ColorPicker value={st.buttonColor} onChange={(buttonColor) => set({ buttonColor })} label={pp.nButtonColor} bad={dc[lang].identity.hexBad} list={["#ffe36e", "#ff8fb1", "#ae72ff", "#ffffff"]} />
      </Part>
    </>
  );
}

/* Where the emails left in the newsletter block are: the merchant's list on Bastah's server (Marketing > Customer
   emails), opened in a new tab so the designer stays as it is */
function SubscribersBox({ lang }: { lang: Lang }) {
  const pp = popT[lang];
  return (
    <div className="space-y-2 rounded-xl bg-soft/70 p-3">
      <p className="text-sm font-semibold">{pp.nSubs}</p>
      <p className="text-xs leading-relaxed text-muted">{pp.nSubsHint}</p>
      <a href="/marketing/emails" target="_blank" rel="noreferrer" className="inline-block text-sm font-semibold text-primary hover:underline">{pp.nSubsOpen}</a>
    </div>
  );
}
