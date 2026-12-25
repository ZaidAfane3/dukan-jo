"use client";

/* The main cover's own forms: its size, its product cards and its backgrounds. */

import { useEffect, useRef, useState } from "react";
import type { Lang } from "../content";
import { type HeroBg, type SectionConfig } from "../storefront/config";
import { readPicture, type PicNote } from "./image";
import { useItemKeys } from "./itemKeys";
import { addPick } from "./picks";
import { HERO_PICKS_MAX } from "../storefront/config";
import { ImageCropper } from "../ImageCropper";
import { PICTURE_ACCEPT } from "../safe";
import { RudeNote } from "../RudeNote";
import { PicNoteLine } from "./PicNoteLine";
import { readProducts, useStoreLists } from "../storefront/useStoreData";
import { showSlide } from "../storefront/slideSignal";
import { Blocked, Field, input, NumberBox, SecondsPicker, Toggle } from "./controls";
import { videoOf } from "../storefront/video";
import { dc } from "./copy";
import { PictureMover } from "./PageLink";
import { heroVideoT, popT, itemWords, limitWords } from "./panelWords";
import { why, ic, sizeIcon, Seg, FillPicker, Leads, Part, CharCount, type Cropping, cuttable, useAlive, hasWords, DrawnFrame } from "./panelParts";
import { ItemList, LimitLine, ItemCard, orderBtn } from "./listParts";
import { bgBefore } from "./panels";

/** The cover's width and height in px, each with a slider and a box to type in. Linked at first: moving one moves the other
    so the cover keeps its shape; the chain between them separates them. */
type CoverBox = { width?: number; height?: number; unlinked?: boolean };
const COVER = { w: [320, 1600], h: [160, 900] } as const;
export function CoverSize({ lang, box, tall, full, onChange }: { lang: Lang; box?: CoverBox; tall: boolean; full: boolean; onChange: (b: CoverBox | undefined) => void }) {
  const pp = popT[lang];
  /* before he changes anything: about the size the cover has on its own */
  const w = box?.width ?? 1200;
  const h = box?.height ?? (tall ? 720 : 300);
  const linked = !box?.unlinked;
  const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.round(Math.min(hi, Math.max(lo, v)));
  /* the shape when he started typing in a box: each number typed is scaled from it, so passing through "45" on the way to
     "450" never bends the shape (a width or height stopped at its end would otherwise change it for good) */
  const start = useRef<{ w: number; h: number } | null>(null);
  const setW = (v: number) => { const b = start.current ?? { w, h }; onChange({ ...box, width: clamp(v, COVER.w), height: linked ? clamp((b.h * v) / b.w, COVER.h) : h }); };
  const setH = (v: number) => { const b = start.current ?? { w, h }; onChange({ ...box, height: clamp(v, COVER.h), width: linked ? clamp((b.w * v) / b.h, COVER.w) : w }); };
  const row = (label: string, value: number, range: readonly [number, number], set: (v: number) => void, off = false) => (
    <div className={off ? "opacity-50" : ""}>
      <div className="mb-1.5 flex items-center justify-between gap-2 text-sm font-semibold">
        <span>{label}</span>
        <span dir="ltr" className="flex items-center gap-1 text-xs text-muted">
          {off ? (
            <span className="inline-flex h-8 w-20 items-center justify-end rounded-lg border border-control px-2 text-sm text-fg">{value}</span>
          ) : (
            <span onBlur={() => (start.current = null)} className="contents">
              <NumberBox value={value} min={range[0]} max={range[1]} onChange={set} onFocus={() => (start.current = { w, h })} label={label} className="h-8 w-20 rounded-lg border border-control bg-transparent px-2 text-end text-sm text-fg outline-none focus:border-primary" />
            </span>
          )}
          px
        </span>
      </div>
      <input type="range" min={range[0]} max={range[1]} step={10} value={value} disabled={off} onChange={(e) => set(Number(e.target.value))} aria-label={label} className="h-1.5 w-full cursor-pointer accent-[rgb(var(--primary))]" />
      <p dir="ltr" className="mt-1 text-end text-[11px] text-muted">{range[0]} - {range[1]} px</p>
    </div>
  );
  return (
    <div className="space-y-2">
      {/* edge to edge, the cover is as wide as the page */}
      {row(pp.sizeW, w, COVER.w, setW, full)}
      <div className="flex items-center gap-2">
        <span className="h-px flex-1 bg-fg/10" />
        <button type="button" onClick={() => onChange({ ...box, unlinked: linked })} aria-pressed={linked} title={linked ? pp.sizeLinked : pp.sizeUnlinked} aria-label={linked ? pp.sizeLinked : pp.sizeUnlinked} className={`grid h-8 w-8 place-items-center rounded-full border transition ${linked ? "border-ink bg-ink text-onink" : "border-fg/15 text-muted hover:text-fg"}`}>
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            {linked ? <><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.5 1.5" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.5-1.5" /></> : <><path d="M15 7h2a5 5 0 0 1 0 10h-2M9 17H7A5 5 0 0 1 7 7h2" /></>}
          </svg>
        </button>
        <span className="h-px flex-1 bg-fg/10" />
      </div>
      {row(pp.sizeH, h, COVER.h, setH)}
      <p className="text-xs text-muted">{linked ? pp.sizeLinked : pp.sizeUnlinked}</p>
      {box && (box.width || box.height) && (
        <button type="button" onClick={() => onChange(undefined)} className="text-xs font-semibold text-primary hover:underline">{pp.sizeAuto}</button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Hero banner backgrounds: add, order, and set how they change       */
/* ------------------------------------------------------------------ */

type HeroSettings = Extract<SectionConfig, { type: "hero" }>["settings"];

/** Which products stand on the cards beside the cover's text (up to 3, in his order) */
/* `ids` undefined: never picked, so the cards show the first products. Picked and then all taken off: no cards. */
export function HeroCards({ lang, ids, onChange }: { lang: Lang; ids?: number[]; onChange: (ids: number[] | undefined) => void }) {
  const w = popT[lang];
  const lists = useStoreLists();
  const [products, setProducts] = useState<{ id: number; name: string; category: string }[]>([]);
  useEffect(() => setProducts(readProducts(true)), [lists]);
  /* a picked product he hid or that is out of the list for now stays picked (the store skips it and shows the next one, up
     to 3: Hero.tsx), so it comes back when he shows it again; only the shown ones count toward the 3. When it
     comes back with 3 others picked, the store shows the first 3 in his order: the ones after them are marked as not shown. */
  const shownIds = (ids ?? []).filter((id) => products.some((p) => p.id === id));
  const on = shownIds.slice(0, 3);
  const extra = shownIds.slice(3);
  const all = ids ?? [];
  const toggle = (id: number) => onChange(shownIds.includes(id) ? all.filter((x) => x !== id) : on.length >= 3 ? all : addPick(all, shownIds, id, HERO_PICKS_MAX));
  return (
    <Part lang={lang} label={w.cardsPick} hint={w.cardsHint} field="cards">
      {products.length === 0 ? (
        <div className="rounded-xl bg-soft px-4 py-4 text-sm text-muted">
          <p>{dc[lang].form.collectionNone}</p>
          <a href="/products" target="_blank" rel="noreferrer" className="mt-2 inline-block font-semibold text-primary hover:underline">{dc[lang].form.addProducts}</a>
        </div>
      ) : (
        <>
          <p className="mb-2 text-xs font-semibold text-primary">{on.length} / 3 {w.cardsPicked}</p>
          {ids && on.length === 0 && (
            <div className="mb-2 rounded-lg border border-dashed border-primary/40 bg-primary/5 px-3 py-2 text-xs text-muted">
              <p>{w.cardsNone}</p>
              <button type="button" onClick={() => onChange(undefined)} className="mt-1 font-semibold text-primary hover:underline">{w.cardsAuto}</button>
            </div>
          )}
          <ul className="max-h-64 divide-y divide-fg/10 overflow-y-auto rounded-xl border border-fg/10">
            {products.map((p) => {
              const order = on.indexOf(p.id);
              const over = extra.includes(p.id);
              const full = order < 0 && !over && on.length >= 3;
              return (
                <li key={p.id}>
                  <label className={`flex items-center gap-3 px-3 py-2.5 text-sm transition ${full ? "cursor-not-allowed opacity-45" : "cursor-pointer hover:bg-fg/[0.04]"}`}>
                    <input type="checkbox" checked={order >= 0 || over} disabled={full} onChange={() => toggle(p.id)} className="peer sr-only" />
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md border border-control bg-card text-xs font-bold text-transparent transition peer-checked:border-ink peer-checked:bg-ink peer-checked:text-onink peer-focus-visible:ring-2 peer-focus-visible:ring-primary/40">{order >= 0 ? order + 1 : over ? "-" : ""}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{p.name}</span>
                      {p.category && <span className="block truncate text-xs text-muted">{p.category}</span>}
                      {over && <span className="mt-0.5 block text-[11px] font-semibold leading-snug text-amber-800">{w.cardsExtra}</span>}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Part>
  );
}
/* the cover's pictures run out before its backgrounds do: colors can still be added */
/* (one limit, said one way: up to 6 backgrounds, of which up to n pictures; designer notes: "4 pictures" beside "5/6") */
const coverPicsFull = { en: (n: number) => `Up to ${n} of the 6 backgrounds can be pictures, so the picture button is off. You can still add colors.`, ar: (n: number) => `يمكن أن تكون ${n} فقط من الخلفيات الست صورًا، لذلك زر الصور متوقف. ويمكنك إضافة ألوان.` };

/* the one background a cover with none has (the store color): always the same object, so its card keeps its key */
/* a tall cover (most themes have one) shows far more of the picture than the usual low one */
const tallCoverSize = { en: "1600 × 1000 px (wider than tall). Phones show the middle, so keep the important part there.", ar: "1600 × 1000 بكسل (أعرض من طولها). يظهر وسطها على الهاتف، فاجعل الجزء المهم هناك." };

const NO_BG: HeroBg = { kind: "color", color: "", image: "" };

export function HeroBackgrounds({ lang, id, settings, onChange }: { lang: Lang; id: string; settings: HeroSettings; onChange: (s: HeroSettings) => void }) {
  const t = dc[lang].form;
  const list: HeroBg[] = settings.backgrounds?.length ? settings.backgrounds : [NO_BG];
  const [bad, setBad] = useState<PicNote>(null);
  const set = (backgrounds: HeroBg[]) => onChange({ ...settings, backgrounds });
  /* each card keeps its own key, so the card that is open stays with its background when one is moved or removed */
  const keys = useItemKeys(list);
  /* the slide he changes is the one the preview shows */
  const edit = (i: number, patch: Partial<HeroBg>) => {
    set(list.map((b, j) => (j === i ? { ...b, ...patch } : b)));
    showSlide(id, i);
  };
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    const n = [...list];
    [n[i], n[j]] = [n[j], n[i]];
    set(n);
  };
  const photos = list.filter((b) => b.kind === "image").length;
  /* the picture just chosen is cropped in its own card; the cover shows each cut as he moves it */
  const [crop, setCrop] = useState<Cropping | null>(null);
  /* where that card is now (it may have moved): -1 once it is gone */
  const cropAt = !crop ? -1 : crop.key === undefined ? crop.i : keys.indexOf(crop.key);
  useEffect(() => {
    if (crop && crop.key === undefined && keys[crop.i] !== undefined) setCrop({ ...crop, key: keys[crop.i] });
  }, [crop, keys]);
  /* a video just added opens at once, ready for its link */
  const [newVideo, setNewVideo] = useState<number | null>(null);

  /* the cover as it is now: a picture is read for a moment, and what he changed meanwhile must stay (see SlidesForm) */
  const latest = useRef(settings);
  latest.current = settings;
  const keysNow = useRef(keys);
  keysNow.current = keys;
  const alive = useAlive();
  /* the newest file picked for a card wins, whichever is read first */
  const picks = useRef<Record<number, number>>({});
  /* a picture so small it would look blurry on the cover waits for him to say he wants it anyway (designer notes: a 20 × 20
     picture was used at once) */
  const [held, setHeld] = useState<{ url: string; key?: number } | null>(null);
  /* `key`: the card it was picked in (none: a new background) */
  const pickPhoto = async (file: File | undefined, key?: number) => {
    if (!file) return;
    const pick = key === undefined ? 0 : (picks.current[key] = (picks.current[key] ?? 0) + 1);
    const { url, note } = await readPicture(file, lang);
    if (!alive.current || (key !== undefined && picks.current[key] !== pick)) return;
    setBad(note);
    setHeld(null);
    if (!url) return;
    if (note?.tone === "warn") return setHeld({ url, key });
    takePhoto(url, key);
  };
  const takePhoto = (url: string, key?: number) => {
    const now = latest.current;
    const cur: HeroBg[] = now.backgrounds?.length ? now.backgrounds : [NO_BG];
    /* the first picture he adds takes the place of a lone plain color, or of the picture the theme came with: visitors would
       see that one first, and it is not his */
    if (key === undefined && cur.length === 1 && ((cur[0].kind === "color" && !hasWords(cur[0].title) && !hasWords(cur[0].subtitle)) || (cur[0].kind === "image" && (!cur[0].image || cur[0].image.startsWith("/demo/"))))) {
      const was = cur[0];
      const next = { ...now, backgrounds: [{ ...cur[0], kind: "image" as const, image: url, pos: undefined }] };
      latest.current = next;
      onChange(next);
      showSlide(id, 0);
      if (cuttable(url)) setCrop({ key: keysNow.current[0], i: 0, src: url, before: bgBefore(was) });
      return;
    }
    const i = key === undefined ? cur.length : keysNow.current.indexOf(key);
    /* its background was removed meanwhile, or others filled the list */
    if (i < 0) return;
    if (key === undefined && (cur.length >= 6 || cur.filter((b) => b.kind === "image").length >= 4)) return setBad({ tone: "warn", text: cur.length >= 6 ? limitWords[lang].backgrounds.full(6) : coverPicsFull[lang](4) });
    const old = key === undefined ? undefined : cur[i];
    const backgrounds: HeroBg[] = old ? cur.map((b, j) => (j === i ? { ...b, image: url, pos: undefined } : b)) : [...cur, { kind: "image", color: "", image: url }];
    const next = { ...now, backgrounds };
    latest.current = next;
    onChange(next);
    showSlide(id, i);
    if (cuttable(url)) setCrop({ key, i, src: url, before: old ? bgBefore(old) : null });
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted">{t.backgroundsHint}</p>

      {/* each background folds up under its own title (or what it is: a picture, a color, the store color), with a look at it */}
      <ItemList>
        {list.map((b, i) => (
          /* touching a slide's card shows that slide in the preview */
          <div key={keys[i]} onClickCapture={() => showSlide(id, i)} onFocusCapture={() => showSlide(id, i)}>
          <ItemCard
            lang={lang}
            name={b.title?.[lang]?.trim() || `${b.kind === "image" ? t.bgPictureN : b.kind === "video" ? heroVideoT[lang].name : b.color ? t.bgColor : t.bgStoreColor} ${i + 1}`}
            empty={`${t.bgPictureN} ${i + 1}`}
            icon={
              <span
                aria-hidden
                className="h-7 w-11 shrink-0 rounded-md ring-1 ring-black/10"
                style={{ background: b.kind === "image" && b.image ? `center / cover url(${b.image})` : b.kind === "video" ? "rgb(31 4 51)" : b.color || `linear-gradient(120deg, ${draftColor}, color-mix(in srgb, ${draftColor} 62%, #dcc6ff))` }}
              >
                {b.kind === "video" && <svg viewBox="0 0 44 28" className="h-full w-full" aria-hidden><path d="M18 9l9 5-9 5z" fill="#fff" /></svg>}
              </span>
            }
            force={cropAt === i || newVideo === i}
            onRemove={list.length > 1 ? () => { if (cropAt === i) setCrop(null); setNewVideo(null); set(list.filter((_, j) => j !== i)); } : undefined}
            removeLabel={t.removeBg}
          >
            {list.length > 1 && (
              <Field label={itemWords[lang].order}>
                <div className="flex gap-2">
                  <button type="button" className={orderBtn} disabled={i === 0} onClick={() => move(i, -1)} aria-label={dc[lang].actions.up} title={dc[lang].actions.up}>{ic.up}{dc[lang].actions.up}</button>
                  <button type="button" className={orderBtn} disabled={i === list.length - 1} onClick={() => move(i, 1)} aria-label={dc[lang].actions.down} title={dc[lang].actions.down}>{ic.down}{dc[lang].actions.down}</button>
                </div>
              </Field>
            )}
            {b.kind === "video" ? (
              <Field label={heroVideoT[lang].link} error={(b.video ?? "").trim() && !videoOf(b.video) ? heroVideoT[lang].bad : undefined} hint={heroVideoT[lang].hint}>
                <input value={b.video ?? ""} onChange={(e) => edit(i, { video: e.target.value })} placeholder="https://www.youtube.com/watch?v=…" dir="ltr" inputMode="url" maxLength={300} className={`${input} h-11`} />
              </Field>
            ) : b.kind === "color" ? (
              <Field label={t.bgColor}>
                <div className="space-y-2">
                  <FillPicker lang={lang} value={b.color} fallback={draftColor} onChange={(color) => edit(i, { color })} label={t.bgColor} list={bgSwatches} />
                  {b.color && (
                    <button type="button" onClick={() => edit(i, { color: "" })} className="text-sm font-semibold text-primary hover:underline">
                      {t.useStoreColor}
                    </button>
                  )}
                </div>
              </Field>
            ) : (
              <Field label={t.bgPicture}>
                {crop && cropAt === i ? (
                  <ImageCropper
                    lang={lang}
                    src={crop.src}
                    zoom={false}
                    /* the whole picture first: a theme's cover is often tall, and a wide cut of it lost most of the photo */
                    shapes={["original", "wide"]}
                    out={1600}
                    type="image/jpeg"
                    onLive={(image) => edit(i, { image })}
                    onCancel={() => {
                      setCrop(null);
                      if (crop.before) edit(i, crop.before);
                      else set(list.filter((_, j) => j !== i));
                    }}
                    onDone={(image) => {
                      setCrop(null);
                      edit(i, { image });
                    }}
                  />
                ) : (
                  <div className="space-y-3">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-primary/60 px-4 py-2 text-sm font-semibold text-primary transition hover:bg-primary/5 focus-within:ring-2 focus-within:ring-primary/40">
                      <input type="file" accept={PICTURE_ACCEPT} className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void pickPhoto(f, keys[i]); }} />
                      {b.image ? ic.swap : ic.plus}
                      {t.ups.cover[b.image ? 1 : 0]}
                      {!b.image && <span className="text-xs font-normal text-muted">({(settings.height === "tall" ? tallCoverSize[lang] : t.sizes.banner).split(" (")[0]})</span>}
                    </label>
                    {b.image && <DrawnFrame id={id} image={b.image} at={i} usual={16 / 7}>{(frame) => <PictureMover lang={lang} image={b.image} value={b.pos} onChange={(pos) => edit(i, { pos })} fill ratio={String(frame)} radius="12px" />}</DrawnFrame>}
                  </div>
                )}
              </Field>
            )}
            {list.length > 1 && (
              <Part lang={lang} label={popT[lang].slideWords} hint={popT[lang].slideWordsHint}>
                <div className="space-y-3">
                  {(["title", "subtitle", "button"] as const).map((k) => {
                    const name = k === "title" ? popT[lang].slideTitle : k === "subtitle" ? popT[lang].slideText : popT[lang].slideButton;
                    return (
                      <Field key={k} label={name}>
                        {/* empty: the cover's main words show, so they are the example */}
                        <input value={b[k]?.[lang] ?? ""} onChange={(e) => edit(i, { [k]: { ...(b[k] ?? { en: "", ar: "" }), [lang]: e.target.value } })} placeholder={settings[k][lang] ? `${itemWords[lang].like} ${settings[k][lang]}` : undefined} aria-label={name} maxLength={k === "subtitle" ? 140 : 60} className={`${input} h-10`} />
                        <CharCount value={b[k]?.[lang] ?? ""} text={b[k]} max={k === "subtitle" ? 140 : 60} />
                        <RudeNote lang={lang} text={b[k]?.[lang]} />
                      </Field>
                    );
                  })}
                  <Leads lang={lang} label={popT[lang].slideLeads} value={b.link ?? ""} onChange={(link) => edit(i, { link })} warn={false} />
                  {/* where the words sit while this one shows (none: the cover's own spot) */}
                  <Field label={popT[lang].slidePos}>
                    <Seg value={b.textPos ?? "same"} cols={2} onChange={(v) => edit(i, { textPos: v === "same" ? undefined : v })} options={[{ key: "same", label: popT[lang].slidePosSame }, { key: "center", label: popT[lang].textPosCenter }, { key: "middle", label: popT[lang].textPosMiddle }, { key: "bottom-start", label: popT[lang].textPosBottomStart }, { key: "bottom-center", label: popT[lang].textPosBottomCenter }]} />
                  </Field>
                </div>
              </Part>
            )}
          </ItemCard>
          </div>
        ))}
      </ItemList>

      {/* up to 6 backgrounds, of which 4 pictures: a button that can't add more stays, switched off, and the line under says why */}
      <div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={list.length >= 6} onClick={() => { set([...list, { kind: "color", color: nextColor(list), image: "" }]); showSlide(id, list.length); }} className="flex items-center gap-2 rounded-xl border border-dashed border-primary/60 px-4 py-2.5 text-sm font-semibold text-primary transition hover:bg-primary/5 disabled:cursor-not-allowed disabled:border-fg/20 disabled:text-muted disabled:hover:bg-transparent">
            {ic.plus}
            {t.addColor}
          </button>
          {/* a YouTube or Vimeo video behind the cover's words */}
          <button type="button" disabled={list.length >= 6} onClick={() => { set([...list, { kind: "video", color: "", image: "", video: "" }]); setNewVideo(list.length); showSlide(id, list.length); }} className="flex items-center gap-2 rounded-xl border border-dashed border-primary/60 px-4 py-2.5 text-sm font-semibold text-primary transition hover:bg-primary/5 disabled:cursor-not-allowed disabled:border-fg/20 disabled:text-muted disabled:hover:bg-transparent">
            {ic.plus}
            {heroVideoT[lang].add}
          </button>
          {list.length < 6 && photos < 4 ? (
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-primary/60 px-4 py-2.5 text-sm font-semibold text-primary transition hover:bg-primary/5 focus-within:ring-2 focus-within:ring-primary/40">
              <input type="file" accept={PICTURE_ACCEPT} className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void pickPhoto(f); }} />
              {ic.plus}
              {t.addPicture}
            </label>
          ) : (
            <button type="button" disabled className="flex cursor-not-allowed items-center gap-2 rounded-xl border border-dashed border-fg/20 px-4 py-2.5 text-sm font-semibold text-muted">
              {ic.plus}
              {t.addPicture}
            </button>
          )}
        </div>
        <LimitLine count={list.length} max={6} words={limitWords[lang].backgrounds} note={photos >= 4 ? coverPicsFull[lang](4) : undefined} />
      </div>
      <PicNoteLine note={bad} />
      {held && (
        <div className="-mt-2 flex flex-wrap gap-3 text-xs font-semibold">
          <button type="button" onClick={() => { setHeld(null); setBad(null); takePhoto(held.url, held.key); }} className="text-primary underline underline-offset-2 hover:no-underline">{lang === "ar" ? "استخدمها رغم ذلك" : "Use it anyway"}</button>
          <button type="button" onClick={() => { setHeld(null); setBad(null); }} className="text-muted underline underline-offset-2 hover:no-underline">{lang === "ar" ? "لا، سأختار صورة أخرى" : "No, I'll pick another"}</button>
        </div>
      )}
      <p className="flex items-start gap-1.5 text-xs text-muted">
        {sizeIcon}
        <span><b className="font-semibold text-fg">{t.sizeLabel}:</b> {settings.height === "tall" ? tallCoverSize[lang] : t.sizes.banner}</span>
      </p>
      <p className="text-xs text-muted">{t.picturesNote}</p>

      {list.length > 1 && (
        <div className="space-y-3 rounded-xl bg-soft/70 p-3">
          <Toggle on={settings.autoplay ?? true} onChange={(autoplay) => onChange({ ...settings, autoplay })} label={t.autoplay} />
          <Blocked when={!(settings.autoplay ?? true)} why={why(lang, `يعمل فقط عند تشغيل «${t.autoplay}».`, `Works only when “${t.autoplay}” is on.`)}>
            <Field label={t.every}>
              <SecondsPicker value={settings.seconds || 5} onChange={(n) => onChange({ ...settings, seconds: n })} />
            </Field>
          </Blocked>
        </div>
      )}
    </div>
  );
}

const draftColor = "#ae72ff";
/* Dark second, so "Add color" after the Lavender slide gives a Dark one (merchant colour choices, owner 16 Dec 2026) */
const bgSwatches = ["#ae72ff", "#1f0433", "#2e7d32", "#2f6fde", "#d9534f"];
/* a new color slide takes the first color of the list that no other slide has yet (an empty color is the store color) */
const nextColor = (list: HeroBg[]) => {
  const used = list.filter((b) => b.kind === "color").map((b) => (b.color || draftColor).toLowerCase());
  return bgSwatches.find((c) => !used.includes(c)) ?? bgSwatches[list.length % bgSwatches.length];
};
