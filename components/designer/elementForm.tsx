"use client";

/* The form of one block of the page. */

import { useContext, useEffect, useRef, useState } from "react";
import type { Lang } from "../content";
import { newPerk, FAQ_ROWS_MAX, type FaqRow, HERO_TITLE_MAX, HERO_TITLE_MIN, type Perk, type Review, type PerkIcon, type SectionConfig, type TextStyle } from "../storefront/config";
import { showsRatings } from "../storefront/config";
import { icons as storeIcons, isGradient, onColor } from "../storefront/parts";
import { useItemKeys } from "./itemKeys";
import { heroAuto, heroSizes } from "./autoLook";
import { ROW_PICKS_MAX } from "../storefront/config";
import { RudeNote } from "../RudeNote";
import { useStoreData } from "../storefront/useStoreData";
import { useSpotWhile } from "../storefront/spotSignal";
import { Blocked, Field, input, Toggle } from "./controls";
import { videoOf } from "../storefront/video";
import { DeleteAsk } from "./DeleteAsk";
import { dc, sampleTexts } from "./copy";
import { PictureMover } from "./PageLink";
import { inView, useTextLang } from "./translations";
import { perkHiddenBy, sellsOf } from "../storefront/sections";
import { carryMoves, drawnBlock } from "../storefront/moveKeys";
import { usePublicSettings } from "../platformPublic";
import { noText, faqT, videoT, contactT, popT, hiddenWords, itemWords, limitWords } from "./panelWords";
import { why, settingsSetter, ic, FromTheme, Seg, FillPicker, TextColorNow, StoreColorNow, PageLookNow, BlockNow, ColorChip, SubFontField, TitleLookFields, Stepper, roundBtn, StyleBar, ButtonHiddenNote, MoreButton, ShopNow, hasWords, flagCls, openFlagged, Leads, PartFocus, PartFlat, SpotScope, Part, LineBox, CharCount, PreviewProducts, UploadBox, FontGrid, PhotoPicker, withNumbers, themeTextColor, themeSetting, UsingTheme, DrawnFrame, colorReset } from "./panelParts";
import { ItemList, AddLimited, ItemCard, orderBtn } from "./listParts";
import { CoverSize, HeroCards, HeroBackgrounds } from "./coverForms";
import { GridProducts, GridTabs, featuredSource, WhichProducts, ProductsPageNote, ProductChecklist, ProductRowsFields, CollectionForm } from "./productForms";
import { SlidesForm, TilesForm, BannersForm, RibbonForm, ChipsForm, NewsletterForm } from "./sectionForms";

/* a review with no words: the store leaves it out (sections.tsx Reviews) */
const emptyReview = { en: "Customers don't see this review until you write it.", ar: "لا يرى العملاء هذا الرأي حتى تكتبه." };

/* the row of a block with nothing in it yet: customers don't see it until it has something (emptyForCustomers) */
export const emptyRow = {
  en: { hidden: "Hidden", tag: "Empty: not shown in your store", why: "Nothing in this block yet, so the store leaves it out. Open it to fill it." },
  ar: { hidden: "مخفي", tag: "فارغ: لا يظهر في متجرك", why: "لا شيء في هذا العنصر بعد، لذلك لا يظهر في المتجر. افتحه لتملأه." },
};

/** Puts the cursor in a field of the side panel once it can take it (its part may still be sliding open) */
export function focusField(field: string) {
  let tries = 0;
  const tick = () => {
    const el = document.querySelector(`[data-field="${field}"]`) as HTMLElement | null;
    if (el && !el.closest("[inert]")) {
      el.focus();
      if (document.activeElement === el) return el.scrollIntoView({ block: "nearest" });
    }
    if (++tries < 25) setTimeout(tick, 60);
  };
  setTimeout(tick, 60);
}

/* ------------------------------------------------------------------ */

/* The words of a block's own background (every kind of block) */
const sectionBgT = {
  ar: { title: "خلفية القسم", hint: "لون خلف هذا القسم كله من الحافة إلى الحافة. يتغيّر لون الكلام فيه تلقائيًا ليبقى واضحًا.", none: "بدون (خلفية الصفحة)" },
  en: { title: "Section background", hint: "A color behind this whole block, from edge to edge. The words in it change color by themselves so they stay readable.", none: "None (the page's)" },
} as const;
export function ElementForm({ lang, section, home, focusField, nonce, onBack, onChange: keep, onDelete }: { lang: Lang; section: SectionConfig; /* a block of the home page (not a page's own) */ home: boolean; focusField?: string; nonce: number; onBack: () => void; onChange: (s: SectionConfig) => void; onDelete: () => void }) {
  const t = dc[lang];
  /* The delete button at the bottom of the form asks once before it deletes */
  const [asking, setAsking] = useState(false);
  const askBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    /* The question opens at the very bottom: bring it into view so he does not have to look for it */
    if (asking) askBox.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [asking]);
  const s = section;
  /* what he moved in the block goes with its item when the list changes (moveKeys.ts) */
  const onChange = (next: SectionConfig) => keep(carryMoves(s, next, next.moves || next.pics ? drawnBlock(s.id) : null));
  /* the preview brings this block into view (it is already outlined as the selected one); its parts point at their own texts */
  useSpotWhile({ key: `sec:${s.id}`, label: t.elements[s.type], ring: false });

  /* Opened by clicking a part of the store: put the cursor in that part's field. */
  useEffect(() => {
    if (!focusField) return;
    const id = setTimeout(() => (document.querySelector(`[data-field="${focusField}"]`) as HTMLElement | null)?.focus(), 60);
    return () => clearTimeout(id);
  }, [focusField, nonce, section.id]);
  const text = (v: { en: string; ar: string }, set: (b: { en: string; ar: string }) => void, label: string, area = false, field?: string, more?: React.ReactNode, extra?: React.ReactNode, flag?: string) => (
    <Part lang={lang} label={label} more={more} field={field} flag={flag} preview={v[lang]?.trim() ? (v[lang].trim().length > 24 ? `${v[lang].trim().slice(0, 24)}…` : v[lang].trim()) : undefined}>
      {area ? (
        <textarea data-field={field} value={v[lang]} onChange={(e) => set({ ...v, [lang]: e.target.value })} rows={area ? 6 : 3} maxLength={600} className={`${input} resize-y py-3`} />
      ) : (
        <LineBox key={lang} field={field} value={v[lang] ?? ""} onChange={(x) => set({ ...v, [lang]: x })} />
      )}
      <CharCount value={v[lang] ?? ""} text={v} max={area ? 600 : 60} />
      <RudeNote lang={lang} text={v[lang]} />
      {extra}
    </Part>
  );

  /* the title's own size, color and font, for the sections whose title is the usual section heading */
  const titleLook = <TitleLookFields lang={lang} s={s} value={s.titleLook} onChange={(titleLook) => onChange({ ...s, titleLook })} />;
  const perksStoreColor = useContext(StoreColorNow);
  const usingTheme = useContext(UsingTheme);
  /* what the store offers (a way to pay, delivery to a door): a perk promising what it doesn't is left out for customers */
  const perksSells = sellsOf(usePublicSettings(), useStoreData(lang, useContext(PreviewProducts).sample));
  const shopNow = useContext(ShopNow);
  /* the language the boxes write (translations.ts TextLang): ready-made words (the Text block's samples) are written in
     the boxes' terms through inView, like typed words */
  const textLang = useTextLang(lang);
  const page = useContext(PageLookNow);
  const pageText = useContext(TextColorNow);
  const perkKeys = useItemKeys(s.type === "perks" ? s.settings.items ?? [] : []);
  const { look } = useContext(BlockNow);
  const faqKeys = useItemKeys(s.type === "faq" ? s.settings.items ?? [] : []);
  const reviewKeys = useItemKeys(s.type === "reviews" ? s.settings.items ?? [] : []);
  const trustKeys = useItemKeys(s.type === "text" ? s.settings.trust ?? [] : []);
  const subFont = <SubFontField lang={lang} value={s.subFont} onChange={(subFont) => onChange({ ...s, subFont })} />;
  let body: React.ReactNode;
  if (s.type === "hero") {
    const split = s.settings.layout === "split";
    const full = !!s.settings.fullWidth;
    const pop = s.settings.layout === "pop";
    const orbit = s.settings.layout === "orbit";
    const pp = popT[lang];
    const defaults = { ...heroSizes(s.settings), ...(split || pop || orbit ? {} : { eyebrow: 13 }) };
    const setPop = (patch: Partial<NonNullable<typeof s.settings.popColors>>) => onChange({ ...s, settings: { ...s.settings, popColors: { ...(s.settings.popColors ?? {}), ...patch } } });
    type HeroKey = keyof typeof defaults;
    const setSize = (key: HeroKey, v: number | undefined) => onChange({ ...s, settings: { ...s.settings, sizes: { ...(s.settings.sizes ?? {}), [key]: v } } });
    const stepper = (key: HeroKey) => (
      <Stepper lang={lang} label={t.luxe.textSize} value={s.settings.sizes?.[key] ?? defaults[key]} auto={s.settings.sizes?.[key] === undefined} onChange={(v) => setSize(key, v)} onReset={() => setSize(key, undefined)} min={key === "title" ? HERO_TITLE_MIN : undefined} max={key === "title" ? HERO_TITLE_MAX : undefined} />
    );
    const setColor = (key: HeroKey, v: string | undefined) => onChange({ ...s, settings: { ...s.settings, colors: { ...(s.settings.colors ?? {}), [key]: v } } });
    /* the color the preview draws when none is chosen, so the box shows it next to "Auto" (autoLook.ts) */
    const autoColor = (key: HeroKey) => heroAuto(s.settings, look, key);
    /* what each text sits on (as the store draws it), so a chosen color that vanishes there is warned about: the page in the pop
       and orbit layouts, the text panel in the split one, every colored picture of the cover (a photo has its own dark fade) */
    const bgsNow = s.settings.backgrounds?.length ? s.settings.backgrounds : [{ kind: "color" as const, color: "", image: "" }];
    const slideBgs = bgsNow.filter((b) => !(b.kind === "image" && b.image) && !(b.kind === "video" && videoOf(b.video))).map((b) => b.color || page.primary);
    const panelBg = s.settings.panelColor || (bgsNow[0].kind === "color" ? bgsNow[0].color || page.primary : page.primary);
    const second = !!s.settings.button2?.[lang]?.trim();
    const sitsOn = (key: HeroKey): string[] =>
      pop ? [key === "eyebrow" ? s.settings.popColors?.sticker || "#ffe36e" : key === "button" ? pageText : page.bg]
      : orbit ? [key === "button" ? s.settings.popColors?.accent || page.primary : page.bg]
      : split ? (key === "button" ? [onColor(panelBg) !== "#ffffff" ? page.primary : look.button || "#ffffff", ...(second ? [panelBg] : [])] : [panelBg])
      : key === "button" ? [look.button || "#ffffff", ...(second ? slideBgs : [])] : slideBgs;
    const colorChip = (key: HeroKey) => (
      <ColorChip lang={lang} label={t.luxe.textColor} value={s.settings.colors?.[key]} auto={autoColor(key)} onChange={(v) => setColor(key, v)} onReset={colorReset(s.settings.colors?.[key], themeTextColor(usingTheme, s, key), (v) => setColor(key, v))} on={sitsOn(key)} />
    );
    /* the size and color of one part, opened with the ▾ beside its name */
    const setStyle = (key: "title" | "subtitle" | "eyebrow", v: TextStyle) => onChange({ ...s, settings: { ...s.settings, styles: { ...(s.settings.styles ?? {}), [key]: v } } });
    const more = (key: HeroKey) => (
      <>
        {(key === "title" || key === "subtitle" || key === "eyebrow") && <StyleBar lang={lang} value={s.settings.styles?.[key]} onChange={(v) => setStyle(key, v)} boldNow={key !== "subtitle"} drawn={{ id: s.id, field: key }} alignNow={(s.settings.layout ?? "banner") === "banner" && s.settings.textPos === "bottom-center" ? "center" : lang === "ar" ? "right" : "left"} />}
        {stepper(key)}
        {colorChip(key)}
      </>
    );
    const fontGrid = (
      <div className="space-y-2">
        <p className="text-xs font-semibold text-fg/80">{t.luxe.titleFont}</p>
        <FontGrid lang={lang} value={s.settings.titleFont} onChange={(k) => onChange({ ...s, settings: { ...s.settings, titleFont: k ?? "" } })} first={t.luxe.fontDefault} />
      </div>
    );
    const set = settingsSetter(s, onChange);
    const link2 = <Leads lang={lang} label={popT[lang].button2Leads} value={s.settings.link2 ?? ""} onChange={(link2) => set({ link2 })} words={s.settings.button2} />;
    const photoField = (label: string, ratio: string, radius: string, max: number, fill = false, hint?: string) => (
      <Part lang={lang} label={label} hint={hint}>
        <div data-field="photo" className="space-y-3">
          <PhotoPicker lang={lang} value={s.settings.photo ?? ""} onChange={(photo) => set({ photo, photoPos: undefined })} max={max} />
          <DrawnFrame id={s.id} image={s.settings.photo ?? ""} usual={4 / 5}>{(frame) => <PictureMover lang={lang} image={s.settings.photo ?? ""} value={s.settings.photoPos} onChange={(photoPos) => set({ photoPos })} ratio={split ? String(frame) : ratio} radius={radius} fill={fill} />}</DrawnFrame>
        </div>
      </Part>
    );
    body = (
      <>
        {text(s.settings.title, (title) => set({ title }), t.form.title, false, "title", <>{more("title")}{fontGrid}</>)}
        {text(s.settings.subtitle, (subtitle) => set({ subtitle }), t.form.subtitle, true, "subtitle", <>{more("subtitle")}{subFont}</>)}
        <Part lang={lang} label={lang === "ar" ? "الأزرار" : "Buttons"} more={more("button")} field="button" also={["button2"]} preview={s.settings.button[lang]?.trim() || undefined} flag={hasWords(s.settings.button2) && !s.settings.link2?.trim() ? hiddenWords[lang] : undefined}>
          <span className="mb-1.5 block text-xs font-semibold">{t.form.button}</span>
          <input data-field="button" aria-label={t.form.button} value={s.settings.button[lang]} onChange={(e) => set({ button: { ...s.settings.button, [lang]: e.target.value } })} maxLength={60} className={`${input} h-11`} />
          <CharCount value={s.settings.button[lang] ?? ""} text={s.settings.button} max={60} />
          <RudeNote lang={lang} text={s.settings.button[lang]} />
          {!s.settings.button[lang]?.trim() && <ButtonHiddenNote lang={lang} />}
          <Leads lang={lang} label={popT[lang].buttonLeads} value={s.settings.link?.trim() || shopNow} onChange={(link) => set({ link })} />
          <MoreButton lang={lang} value={s.settings.button2 ?? noText} onChange={(button2) => set({ button2 })} onRemove={() => set({ button2: undefined, link2: undefined })}>{link2}</MoreButton>
        </Part>
        {/* the round-photo layout came with a theme that was removed: it is offered only to a design that already uses it */}
        <Part lang={lang} label={t.form.heroLayout} hint={t.form.coverMove}>
          <Seg lang={lang} value={s.settings.layout ?? "banner"} onChange={(layout) => {
            /* a layout with its own photo starts with the cover pictures he already uploaded (designer notes: "Photo beside
               text" asked for a picture again) */
            const pics = (s.settings.backgrounds ?? []).filter((b) => b.kind === "image" && b.image);
            const carry: Partial<typeof s.settings> = {};
            if (layout !== "banner" && !s.settings.photo && pics[0]) Object.assign(carry, { photo: pics[0].image, photoPos: pics[0].pos });
            if (layout === "pop" && !s.settings.photo2 && pics[1]) Object.assign(carry, { photo2: pics[1].image, photo2Pos: pics[1].pos });
            set({ layout, ...carry });
          }} options={[{ key: "banner", label: t.form.layoutBanner }, { key: "split", label: t.form.layoutSplit }, { key: "pop", label: pp.layoutPop, theme: "lamma" }, ...(orbit ? [{ key: "orbit" as const, label: pp.layoutOrbit }] : [])]} />
        </Part>
        {!split && !pop && !orbit && text(s.settings.eyebrow ?? noText, (eyebrow) => set({ eyebrow }), t.luxe.heroEyebrow, false, "eyebrow", more("eyebrow"))}
        {split && (
          <>
            {photoField(t.form.heroPhoto, "4 / 5", "12px", 1600, true, t.form.heroPhotoHint)}
            <Part lang={lang} label={t.form.heroPhotoSide}>
              <Seg value={s.settings.photoSide ?? "start"} onChange={(photoSide) => set({ photoSide })} options={[{ key: "start", label: t.form.sideStart }, { key: "end", label: t.form.sideEnd }]} />
            </Part>
            {text(s.settings.eyebrow ?? noText, (eyebrow) => set({ eyebrow }), t.luxe.heroEyebrow, false, "eyebrow", more("eyebrow"))}
            <Part lang={lang} label={t.luxe.heroPrice} more={more("price")}>
              <input data-field="price" value={s.settings.price ?? ""} onChange={(e) => set({ price: e.target.value })} maxLength={60} className={`${input} h-11`} />
            </Part>
            {text(s.settings.size ?? noText, (size) => set({ size }), t.luxe.heroSize, false, "size", more("detail"))}
          </>
        )}
        {pop && (
          <FromTheme.Provider value="lamma">
            {text(s.settings.eyebrow ?? noText, (eyebrow) => set({ eyebrow }), pp.chip, false, "eyebrow", colorChip("eyebrow"))}
            <Part lang={lang} label={pp.accentWord} hint={pp.accentWordHint} more={<ColorChip lang={lang} label={pp.colorAccent} value={s.settings.popColors?.accent} auto="#f2457f" onChange={(accent) => setPop({ accent })} onReset={() => setPop({ accent: undefined })} on={page.bg} />}>
              <input data-field="accentWord" value={(s.settings.accentWord ?? noText)[lang]} onChange={(e) => set({ accentWord: { ...(s.settings.accentWord ?? noText), [lang]: e.target.value } })} maxLength={30} className={`${input} h-11`} />
              <CharCount value={(s.settings.accentWord ?? noText)[lang] ?? ""} text={(s.settings.accentWord ?? noText)} max={30} />
            </Part>
            <Part lang={lang} label={pp.sticker} more={<ColorChip lang={lang} label={pp.colorSticker} value={s.settings.popColors?.sticker} auto="#ffe36e" onChange={(sticker) => setPop({ sticker })} onReset={() => setPop({ sticker: undefined })} />}>
              <textarea data-field="sticker" value={(s.settings.sticker ?? noText)[lang]} onChange={(e) => set({ sticker: { ...(s.settings.sticker ?? noText), [lang]: e.target.value } })} rows={2} maxLength={30} className={`${input} resize-none py-2.5`} />
              <CharCount value={(s.settings.sticker ?? noText)[lang] ?? ""} text={(s.settings.sticker ?? noText)} max={30} />
              <RudeNote lang={lang} text={(s.settings.sticker ?? noText)[lang]} />
            </Part>
            {photoField(pp.photo1, "3 / 4", "999px 999px 26px 26px", 1200)}
            <Part lang={lang} label={pp.photo2}>
              <div data-field="photo2" className="space-y-3"><PhotoPicker lang={lang} value={s.settings.photo2 ?? ""} onChange={(photo2) => set({ photo2, photo2Pos: undefined })} max={1200} /><PictureMover lang={lang} image={s.settings.photo2 ?? ""} value={s.settings.photo2Pos} onChange={(photo2Pos) => set({ photo2Pos })} ratio="3 / 4" radius="22px" /></div>
            </Part>
            <ColorChip lang={lang} label={pp.colorBlob} value={s.settings.popColors?.blob} auto="#c9b6ff" onChange={(blob) => setPop({ blob })} onReset={() => setPop({ blob: undefined })} />
          </FromTheme.Provider>
        )}
        {orbit && (
          <>
            {text(s.settings.eyebrow ?? noText, (eyebrow) => set({ eyebrow }), pp.kickerLatin, false, "eyebrow", more("eyebrow"))}
            <Part lang={lang} label={pp.accentWord} hint={pp.accentWordHint} more={<ColorChip lang={lang} label={pp.colorGold} value={s.settings.popColors?.accent} auto={page.primary} onChange={(accent) => setPop({ accent })} onReset={() => setPop({ accent: undefined })} on={page.bg} />}>
              <input data-field="accentWord" value={(s.settings.accentWord ?? noText)[lang]} onChange={(e) => set({ accentWord: { ...(s.settings.accentWord ?? noText), [lang]: e.target.value } })} maxLength={40} className={`${input} h-11`} />
              <CharCount value={(s.settings.accentWord ?? noText)[lang] ?? ""} text={(s.settings.accentWord ?? noText)} max={40} />
            </Part>
            {photoField(pp.photo1, "1 / 1", "999px", 1400, true)}
            {text(s.settings.size ?? noText, (size) => set({ size }), pp.tagLabel, false, "size", <ColorChip lang={lang} label={pp.colorTag} value={s.settings.popColors?.sticker || "#f2eee6"} onChange={(sticker) => setPop({ sticker })} onReset={() => setPop({ sticker: undefined })} />)}
            <Part lang={lang} label={pp.tagPrice}>
              <input data-field="price" value={s.settings.price ?? ""} onChange={(e) => set({ price: e.target.value })} maxLength={30} className={`${input} h-11`} />
            </Part>
          </>
        )}
        {/* The backgrounds and the product cards belong to the plain banner. In the photo-beside-text layout the panel color above is the color. */}
        {!split && !pop && !orbit && (
          <Part lang={lang} label={t.form.backgrounds}>
            <HeroBackgrounds lang={lang} id={s.id} settings={s.settings} onChange={(settings) => onChange({ ...s, settings })} />
          </Part>
        )}
        {/* the plain banner: where the words sit, how big it is and edge to edge. With another layout they stay, greyed out, saying why */}
        {(() => {
          const notBanner = split || pop || orbit;
          const onlyBanner = why(lang, `يعمل فقط مع «${t.form.layoutBanner}» (من «${t.form.heroLayout}»).`, `Works only with “${t.form.layoutBanner}” (in “${t.form.heroLayout}”).`);
          const bottomMid = s.settings.textPos === "bottom-center";
          const cardsWhy = notBanner ? onlyBanner : bottomMid ? why(lang, `لا يعمل مع «${pp.textPosBottomCenter}» (من «${pp.heroTextPos}»).`, `Doesn't work with “${pp.textPosBottomCenter}” (in “${pp.heroTextPos}”).`) : "";
          return (
            <>
              <Blocked when={notBanner} why={onlyBanner}>
                <Part lang={lang} label={pp.heroTextPos} hint={pp.textPosHint}>
                  <Seg value={s.settings.textPos ?? "center"} cols={2} onChange={(textPos) => set({ textPos })} options={[{ key: "center", label: pp.textPosCenter }, { key: "middle", label: pp.textPosMiddle }, { key: "bottom-start", label: pp.textPosBottomStart }, { key: "bottom-center", label: pp.textPosBottomCenter }]} />
                </Part>
              </Blocked>
              <Blocked when={notBanner} why={onlyBanner}>
                <Part lang={lang} label={pp.heroSize}>
                  <CoverSize lang={lang} box={s.settings.box} tall={s.settings.height === "tall"} full={!!s.settings.fullWidth} onChange={(box) => set({ box })} />
                </Part>
              </Blocked>
              <Blocked when={pop || orbit} why={why(lang, `لا يعمل مع «${pop ? pp.layoutPop : pp.layoutOrbit}» (من «${t.form.heroLayout}»).`, `Doesn't work with “${pop ? pp.layoutPop : pp.layoutOrbit}” (in “${t.form.heroLayout}”).`)}>
                <Toggle on={full} onChange={(fullWidth) => set({ fullWidth })} label={pp.heroFullWidth} />
              </Blocked>
              {/* the dark fade over the pictures, and the two soft circles of the usual cover (only a normal-height cover with
                  its words at the side or in the middle, not edge to edge: the same test as the storefront's Hero) */}
              <Blocked when={notBanner} why={onlyBanner}>
                <div>
                  <Toggle on={s.settings.shade ?? true} onChange={(shade) => set({ shade })} label={pp.heroShade} />
                  {!(s.settings.shade ?? true) && <p className="mt-1 text-xs leading-relaxed text-muted">{pp.heroShadeHint}</p>}
                </div>
              </Blocked>
              <Blocked when={notBanner || s.settings.height === "tall" || full || !["center", "middle"].includes(s.settings.textPos ?? "center")} why={notBanner ? onlyBanner : why(lang, "يعمل فقط مع غلاف بارتفاع عادي، ليس بعرض الصفحة، والنص ليس في الأسفل.", "Works only on a normal-height cover, not full page width, with the text not at the bottom.")}>
                <Toggle on={s.settings.orbs ?? true} onChange={(orbs) => set({ orbs })} label={pp.heroOrbs} />
              </Blocked>
              {/* the product cards show only on the plain banner with its words at the side (the same test as the storefront's Hero) */}
              <Blocked when={notBanner || bottomMid} why={cardsWhy}>
                <Toggle on={s.settings.showCards ?? true} onChange={(showCards) => set({ showCards })} label={t.form.showCards} />
              </Blocked>
            </>
          );
        })()}
        {/* the cards' own settings: under their switch (greyed out with it when it can't apply), greyed out while the switch is off */}
        {!split && !pop && !orbit && s.settings.textPos !== "bottom-center" && (
          <Blocked when={!(s.settings.showCards ?? true)} why={why(lang, `يعمل فقط عند تشغيل «${t.form.showCards}».`, `Works only when “${t.form.showCards}” is on.`)}>
            {/* everything about the product cards beside the words, in one place (how they sit and their frame were taken
                out: he moves the cards himself in the preview) */}
            <Part lang={lang} label={pp.productsCard} field="cards">
              <div className="space-y-4">
                <p className="text-xs leading-relaxed text-muted">{lang === "ar" ? "تظهر البطاقات على الشاشات العريضة، لا على الهاتف." : "The cards show on wide screens, not on phones."}</p>
                <HeroCards lang={lang} ids={s.settings.cardIds} onChange={(cardIds) => set({ cardIds })} />
                <Part lang={lang} label={t.form.cardsShape}>
                  <Seg value={s.settings.cardLook?.shape ?? "portrait"} cols={3} onChange={(shape) => set({ cardLook: { ...s.settings.cardLook, shape } })} options={[{ key: "portrait", label: t.form.shapePortrait }, { key: "square", label: t.form.shapeSquare }, { key: "round", label: t.form.shapeRound }]} />
                </Part>
                <Toggle on={s.settings.cardLook?.showName ?? true} onChange={(showName) => set({ cardLook: { ...s.settings.cardLook, showName } })} label={t.form.cardsName} />
              </div>
            </Part>
          </Blocked>
        )}
      </>
    );
  } else if (s.type === "featured" || s.type === "discounts") {
    /* the title and how many, both shown open; Featured products also has its products to pick */
    body = (
      <PartFlat.Provider value={true}>
        {s.type === "featured" ? (
          /* «أي المنتجات» (decision #38): the pinned ones (where to pin them), or his own picks */
          <WhichProducts lang={lang} value={featuredSource(s.settings)} onChange={(source) => onChange({ ...s, settings: { ...s.settings, source } })}>
            <ProductChecklist lang={lang} ids={s.settings.productIds ?? []} onChange={(productIds) => onChange({ ...s, settings: { ...s.settings, productIds, source: "picked" } })} max={ROW_PICKS_MAX} hint={t.form.featuredHint} empty={t.form.collectionEmpty} shows={{ n: s.settings.count, label: t.form.count }} />
          </WhichProducts>
        ) : (
          <ProductsPageNote lang={lang} kind={s.type} />
        )}
        {text(s.settings.title, (title) => onChange({ ...s, settings: { ...s.settings, title } } as SectionConfig), t.form.title, false, "title", titleLook)}
        <Part lang={lang} label={t.form.count}>
          <div className="flex gap-2">
            {withNumbers([2, 4, 6, 8, 12, 18, 24], s.settings.count, themeSetting(usingTheme, s, "count")).map((n) => (
              <button key={n} type="button" onClick={() => onChange({ ...s, settings: { ...s.settings, count: n } } as SectionConfig)} aria-pressed={s.settings.count === n} className={`h-10 flex-1 rounded-xl border text-sm font-semibold transition ${s.settings.count === n ? "border-ink bg-ink text-onink [&_.text-muted]:!text-onink/80" : "border-fg/15 hover:bg-soft"}`}>
                {n}
              </button>
            ))}
          </div>
        </Part>
        <ProductRowsFields lang={lang} value={s.settings} onChange={(patch) => onChange({ ...s, settings: { ...s.settings, ...patch } } as SectionConfig)} />
      </PartFlat.Provider>
    );
  } else if (s.type === "products") {
    body = (
      <>
        {text(s.settings.title, (title) => onChange({ ...s, settings: { ...s.settings, title } }), t.form.title, false, "title", titleLook)}
        <GridProducts lang={lang} s={s} onChange={onChange} />
        <GridTabs lang={lang} s={s} onChange={onChange} />
        <ProductRowsFields lang={lang} value={s.settings} base={s.settings.columns} onChange={(patch) => onChange({ ...s, settings: { ...s.settings, ...patch } } as SectionConfig)} />
        <Part lang={lang} label={t.luxe.limit}>
          <Seg value={String(s.settings.limit ?? 0)} cols={3} onChange={(v) => onChange({ ...s, settings: { ...s.settings, limit: Number(v) } })} options={withNumbers([0, 4, 8, 12, 18, 24], s.settings.limit, themeSetting(usingTheme, s, "limit")).map((n) => ({ key: String(n), label: n === 0 ? t.luxe.limitAll : String(n) }))} />
        </Part>
      </>
    );
  } else if (s.type === "slides") {
    body = <SlidesForm lang={lang} s={s} onChange={onChange} />;
  } else if (s.type === "tiles") {
    body = <TilesForm lang={lang} s={s} onChange={onChange} text={text} />;
  } else if (s.type === "banners") {
    body = <BannersForm lang={lang} s={s} onChange={onChange} />;
  } else if (s.type === "ribbon") {
    body = <RibbonForm lang={lang} s={s} onChange={onChange} />;
  } else if (s.type === "chips") {
    body = <ChipsForm lang={lang} s={s} onChange={onChange} />;
  } else if (s.type === "newsletter") {
    body = <NewsletterForm lang={lang} s={s} home={home} onChange={onChange} text={text} />;
  } else if (s.type === "faq") {
    /* «صفوف تُفتح وتُغلق» / "Rows that open and close": the rows fold up under their headings, in his language only */
    const fw = faqT[lang];
    const items = s.settings.items ?? [];
    const setItems = (next: FaqRow[]) => onChange({ ...s, settings: { ...s.settings, items: next } });
    const setRow = (i: number, k: "q" | "a", v: string) => setItems(items.map((r, j) => (j === i ? { ...r, [k]: { ...(r[k] ?? { en: "", ar: "" }), [lang]: v } } : r)));
    const move = (i: number, d: -1 | 1) => { const next = [...items]; const [x] = next.splice(i, 1); next.splice(i + d, 0, x); setItems(next); };
    body = (
      <>
        <p className="rounded-xl bg-soft px-4 py-3 text-xs leading-relaxed text-muted">{fw.hint}</p>
        {text(s.settings.title, (title) => onChange({ ...s, settings: { ...s.settings, title } }), fw.title, false, "title", titleLook)}
        <Toggle on={!!s.settings.firstOpen} onChange={(firstOpen) => onChange({ ...s, settings: { ...s.settings, firstOpen } })} label={fw.firstOpen} />
        <ItemList>
          {items.map((r, i) => (
            <ItemCard
              key={faqKeys[i]}
              lang={lang}
              name={r.q?.[lang] ?? ""}
              empty={fw.newRow}
              onRemove={() => setItems(items.filter((_, j) => j !== i))}
              removeLabel={fw.remove}
              note={!(r.q?.[lang]?.trim() && r.a?.[lang]?.trim()) ? <button type="button" onClick={(e) => openFlagged(e.currentTarget)} className={flagCls}><span aria-hidden>⚠</span>{fw.notShown}</button> : undefined}
            >
              {items.length > 1 && (
                <Field label={itemWords[lang].order}>
                  <div className="flex gap-2">
                    <button type="button" className={orderBtn} disabled={i === 0} onClick={() => move(i, -1)} aria-label={dc[lang].actions.up} title={dc[lang].actions.up}>{ic.up}{dc[lang].actions.up}</button>
                    <button type="button" className={orderBtn} disabled={i === items.length - 1} onClick={() => move(i, 1)} aria-label={dc[lang].actions.down} title={dc[lang].actions.down}>{ic.down}{dc[lang].actions.down}</button>
                  </div>
                </Field>
              )}
              <Field label={fw.q}>
                <input value={r.q?.[lang] ?? ""} onChange={(e) => setRow(i, "q", e.target.value)} placeholder={fw.qPh} maxLength={200} className={`${input} h-10`} />
                <CharCount value={r.q?.[lang] ?? ""} text={r.q} max={200} />
                <RudeNote lang={lang} text={r.q?.[lang] ?? ""} />
              </Field>
              <Field label={fw.a}>
                <textarea value={r.a?.[lang] ?? ""} onChange={(e) => setRow(i, "a", e.target.value)} placeholder={fw.aPh} rows={4} maxLength={2000} className={`${input} resize-y py-2.5`} />
                <CharCount value={r.a?.[lang] ?? ""} text={r.a} max={2000} />
                <RudeNote lang={lang} text={r.a?.[lang] ?? ""} />
              </Field>
            </ItemCard>
          ))}
        </ItemList>
        <AddLimited count={items.length} filled={items.filter((r) => r.q?.[lang]?.trim() && r.a?.[lang]?.trim()).length} max={FAQ_ROWS_MAX} label={fw.add} words={limitWords[lang].items} onAdd={() => setItems([...items, { q: { en: "", ar: "" }, a: { en: "", ar: "" } }])} />
      </>
    );
  } else if (s.type === "video") {
    const set = settingsSetter(s, onChange);
    const vw = videoT[lang];
    const link = s.settings.link ?? "";
    body = (
      <>
        <p className="text-xs leading-relaxed text-muted">{vw.hint}</p>
        <Field label={vw.link} error={link.trim() && !videoOf(link) ? vw.bad : undefined} hint={vw.linkHint}>
          <input value={link} onChange={(e) => set({ link: e.target.value })} placeholder="https://www.youtube.com/watch?v=…" dir="ltr" inputMode="url" maxLength={300} className={`${input} h-11`} />
        </Field>
        <Part lang={lang} label={vw.play}>
          <Seg value={s.settings.quiet ? "quiet" : "press"} cols={1} onChange={(v) => set({ quiet: v === "quiet" })} options={[{ key: "press", label: vw.press }, { key: "quiet", label: vw.quiet }]} />
        </Part>
        <Part lang={lang} label={vw.ratio}>
          <Seg value={s.settings.ratio ?? "wide"} cols={3} onChange={(ratio) => set({ ratio })} options={[{ key: "wide", label: vw.wide }, { key: "standard", label: vw.standard }, { key: "tall", label: vw.tall }]} />
        </Part>
        {text(s.settings.title, (title) => set({ title }), t.form.title, false, "title", titleLook)}
        {text(s.settings.text, (v) => set({ text: v }), vw.text, true, "text")}
      </>
    );
  } else if (s.type === "contact") {
    const set = settingsSetter(s, onChange);
    const cw = contactT[lang];
    body = (
      <>
        <p className="text-xs leading-relaxed text-muted">{cw.hint}</p>
        {text(s.settings.title, (title) => set({ title }), t.form.title, false, "title", titleLook)}
        {text(s.settings.text, (v) => set({ text: v }), cw.text, true, "text")}
        <Toggle on={s.settings.phone !== false} onChange={(phone) => set({ phone })} label={cw.phone} />
        {text(s.settings.button, (button) => set({ button }), t.form.button)}
        {text(s.settings.thanks, (thanks) => set({ thanks }), cw.thanks, true)}
      </>
    );
  } else if (s.type === "collection") {
    body = <CollectionForm lang={lang} s={s} onChange={onChange} text={text} />;
  } else if (s.type === "reviews") {
    const items = s.settings.items ?? [];
    /* any change to his typed reviews saves that the block shows them (source "typed"): a block saved before he could choose
       has no source, and its guess (showsRatings) would turn it to the real ratings the moment its last review is emptied */
    const setItems = (next: Review[]) => onChange({ ...s, settings: { ...s.settings, items: next, source: "typed" } });
    const setItem = (i: number, patch: Partial<Review>) => setItems(items.map((r, j) => (j === i ? { ...r, ...patch } : r)));
    /* his customers' real ratings, or reviews he types (his typed ones are kept while the ratings show) */
    const real = showsRatings(s.settings);
    body = (
      <>
        {text(s.settings.title, (title) => onChange({ ...s, settings: { ...s.settings, title } }), t.form.title, false, "title", titleLook)}
        <Part lang={lang} label={t.form.reviewsFrom}>
          <Seg lang={lang} value={real ? "ratings" : "typed"} onChange={(source) => onChange({ ...s, settings: { ...s.settings, source } })} options={[{ key: "ratings", label: t.form.reviewsRatings }, { key: "typed", label: t.form.reviewsTyped }]} />
        </Part>
        <p className="rounded-xl bg-soft px-4 py-3 text-xs leading-relaxed text-muted">{real ? t.form.reviewsRatingsHint : t.form.reviewsHint}</p>
        {!real && (<>
        {/* each review folds up under the customer's name, with its stars beside it */}
        <ItemList>
          {items.map((r, i) => (
            <ItemCard
              key={reviewKeys[i]}
              lang={lang}
              name={r.name}
              empty={itemWords[lang].newReview}
              icon={<span aria-hidden className="flex h-7 shrink-0 items-center gap-0.5 rounded-lg bg-lavender-wash px-1.5 text-xs font-bold text-primary">★{r.stars}</span>}
              onRemove={() => setItems(items.filter((_, j) => j !== i))}
              removeLabel={t.form.removeReview}
              note={!r.text.trim() ? <button type="button" onClick={(e) => openFlagged(e.currentTarget)} className={flagCls}><span aria-hidden>⚠</span>{emptyReview[lang]}</button> : undefined}
            >
              <Field label={t.form.reviewName}>
                <input value={r.name} onChange={(e) => setItem(i, { name: e.target.value })} placeholder={itemWords[lang].reviewNamePh} aria-label={t.form.reviewName} maxLength={40} className={`${input} h-10`} />
                <CharCount value={r.name} max={40} />
                <RudeNote lang={lang} text={r.name} />
              </Field>
              <Field label={t.form.reviewText}>
                <textarea value={r.text} onChange={(e) => setItem(i, { text: e.target.value })} placeholder={itemWords[lang].reviewTextPh} aria-label={t.form.reviewText} rows={3} maxLength={240} className={`${input} resize-none py-2.5`} />
                <CharCount value={r.text} max={240} />
                <RudeNote lang={lang} text={r.text} />
              </Field>
              <Field label={t.form.reviewStars}>
                <div className="flex items-center gap-1" role="group" aria-label={t.form.reviewStars}>
                  {([1, 2, 3, 4, 5] as const).map((n) => (
                    <button key={n} type="button" onClick={() => setItem(i, { stars: n })} aria-label={`${n}`} aria-pressed={r.stars === n} className="p-0.5">
                      <svg viewBox="0 0 24 24" className="h-6 w-6" fill={n <= r.stars ? "#f5b301" : "#d1d5db"} aria-hidden>
                        <path d="m12 3 2.600 5.400 5.900.8-4.300 4.100 1 5.800L12 16.300 6.800 19.100l1-5.800L3.500 9.200l5.900-.8L12 3Z" />
                      </svg>
                    </button>
                  ))}
                </div>
              </Field>
            </ItemCard>
          ))}
        </ItemList>
        <AddLimited count={items.length} filled={items.filter((r) => r.text.trim()).length} max={12} label={t.form.addReview} words={limitWords[lang].reviews} onAdd={() => setItems([...items, { name: "", text: "", stars: 5 }])} />
        </>)}
      </>
    );
  } else if (s.type === "text") {
    const set = settingsSetter(s, onChange);
    const statement = s.settings.style === "statement";
    type TextKey = "title" | "body" | "eyebrow" | "button";
    const defaults: Record<TextKey, number> = { title: statement ? 56 : 24, body: statement ? 18 : 15, eyebrow: 22, button: 15 };
    /* one alignment per text: a block saved with the old block-wide "center" shows it on the texts that have none of their own, and the
       first change writes it into each text, so pressing a button again really goes back to the usual start */
    const oldCenter = !statement && s.settings.align === "center";
    const shownStyle = (k: Exclude<TextKey, "button">) => (oldCenter && (k === "title" || k === "body") ? { ...s.settings.styles?.[k], align: s.settings.styles?.[k]?.align ?? ("center" as const) } : s.settings.styles?.[k]);
    const setStyle = (k: Exclude<TextKey, "button">, v: TextStyle) => {
      const styles = { ...(s.settings.styles ?? {}) };
      if (oldCenter) for (const f of ["title", "body"] as const) styles[f] = { ...styles[f], align: styles[f]?.align ?? "center" };
      set({ styles: { ...styles, [k]: v }, ...(oldCenter ? { align: "start" as const } : {}) });
    };
    const more = (k: TextKey) => (
      <>
        {k !== "button" && <StyleBar lang={lang} value={shownStyle(k)} onChange={(v) => setStyle(k as Exclude<TextKey, "button">, v)} boldNow={k === "title"} drawn={{ id: s.id, field: k }} />}
        <Stepper lang={lang} label={t.luxe.textSize} value={s.settings.sizes?.[k] ?? defaults[k]} auto={s.settings.sizes?.[k] === undefined} onChange={(v) => set({ sizes: { ...(s.settings.sizes ?? {}), [k]: v } })} onReset={() => set({ sizes: { ...(s.settings.sizes ?? {}), [k]: undefined } })} />
        <ColorChip lang={lang} label={t.luxe.textColor} value={s.settings.colors?.[k]} auto={k === "title" ? look.title : k === "eyebrow" ? look.accent : k === "button" ? onColor(look.primary) : look.text} onChange={(v) => set({ colors: { ...(s.settings.colors ?? {}), [k]: v } })} onReset={colorReset(s.settings.colors?.[k], themeTextColor(usingTheme, s, k), (v) => set({ colors: { ...(s.settings.colors ?? {}), [k]: v } }))} />
      </>
    );
    body = (
      <>
        {text(s.settings.title, (title) => set({ title }), t.form.title, false, "title", more("title"))}
        {text(s.settings.body, (b) => set({ body: b }), t.form.body, true, "body", <>{more("body")}{subFont}</>)}
        {/* The centered statement came with a theme that was removed: a design that already uses it keeps it, and can go back to the plain one */}
        {s.settings.style === "statement" && <Part lang={lang} label={popT[lang].textStyle}>
          <Seg lang={lang} value={s.settings.style ?? "plain"} onChange={(style) => set({ style })} options={[{ key: "plain", label: popT[lang].textPlain }, { key: "statement", label: popT[lang].textStatement }]} />
        </Part>}
        {s.settings.style === "statement" && (
          <>
            {text(s.settings.eyebrow ?? noText, (eyebrow) => set({ eyebrow }), popT[lang].textEyebrow, false, "eyebrow", more("eyebrow"))}
            {text(s.settings.button ?? noText, (button) => set({ button }), popT[lang].textButton, false, "button", more("button"), <Leads lang={lang} label={popT[lang].textLeads} value={s.settings.link ?? ""} onChange={(link) => set({ link })} words={s.settings.button} />, hasWords(s.settings.button) && !s.settings.link?.trim() ? hiddenWords[lang] : undefined)}
            <Part lang={lang} label={popT[lang].trustTitle}>
              <div data-field="trust" className="space-y-3.5">
                <ItemList>
                  {(s.settings.trust ?? []).map((x, i) => (
                    <ItemCard
                      key={trustKeys[i]}
                      lang={lang}
                      name={x[lang]?.trim() || x[lang === "ar" ? "en" : "ar"]}
                      empty={itemWords[lang].newPromise}
                      onRemove={() => set({ trust: (s.settings.trust ?? []).filter((_, j) => j !== i) })}
                      removeLabel={popT[lang].trustRemove}
                    >
                      <Field label={itemWords[lang].promise}>
                        <input value={x[lang] ?? ""} onChange={(e) => set({ trust: (s.settings.trust ?? []).map((y, j) => (j === i ? { ...y, [lang]: e.target.value } : y)) })} placeholder={itemWords[lang].promisePh} maxLength={40} aria-label={popT[lang].trustTitle} className={`${input} h-10`} />
                        <CharCount value={x[lang] ?? ""} text={x} max={40} />
                        <RudeNote lang={lang} text={x[lang]} />
                      </Field>
                    </ItemCard>
                  ))}
                </ItemList>
                <AddLimited compact count={(s.settings.trust ?? []).length} max={5} label={popT[lang].trustAdd} words={limitWords[lang].promises} onAdd={() => set({ trust: [...(s.settings.trust ?? []), { en: "", ar: "" }] })} />
              </div>
            </Part>
          </>
        )}
        {/* the plain look: a button under the words, and a picture beside them (none: words only) */}
        {s.settings.style !== "statement" && (
          <>
            {/* these themes draw a small line above the title (sections.tsx TextBlock) */}
            {(usingTheme === "majlis" || usingTheme === "masar" || usingTheme === "layan") && text(s.settings.eyebrow ?? noText, (eyebrow) => set({ eyebrow }), popT[lang].textEyebrow, false, "eyebrow", more("eyebrow"))}
            {text(s.settings.button ?? noText, (button) => set({ button }), popT[lang].textButton, false, "button", more("button"), <Leads lang={lang} label={popT[lang].textLeads} value={s.settings.link ?? ""} onChange={(link) => set({ link })} words={s.settings.button} />, hasWords(s.settings.button) && !s.settings.link?.trim() ? hiddenWords[lang] : undefined)}
            <Part lang={lang} label={popT[lang].textPic} hint={popT[lang].textPicHint} field="image">
              <div className="space-y-3">
                <PhotoPicker lang={lang} value={s.settings.image ?? ""} onChange={(image) => set({ image: image || undefined, imagePos: undefined })} max={1600} />
                <DrawnFrame id={s.id} image={s.settings.image ?? ""} usual={4 / 3}>{(frame) => <PictureMover lang={lang} image={s.settings.image ?? ""} value={s.settings.imagePos} onChange={(imagePos) => set({ imagePos })} fill ratio={String(frame)} radius="12px" />}</DrawnFrame>
                {s.settings.image && (
                  <Field label={popT[lang].textPicSide}>
                    <Seg value={s.settings.imageSide ?? "start"} onChange={(imageSide) => set({ imageSide })} options={[{ key: "start", label: popT[lang].textPicStart }, { key: "end", label: popT[lang].textPicEnd }]} />
                  </Field>
                )}
              </div>
            </Part>
            {/* «عرض النص»: the words in a narrow column (easier to read, as before) or across the whole block; with a picture
                beside them they take their half, so there is no choice to make (decision #60) */}
            {!s.settings.image && (
              <Part lang={lang} label={popT[lang].textWidth}>
                <Seg value={s.settings.width ?? "narrow"} onChange={(width) => set({ width })} options={[{ key: "narrow", label: popT[lang].textNarrow }, { key: "full", label: popT[lang].textFull }]} />
              </Part>
            )}
          </>
        )}
        <Blocked when={s.settings.style === "statement"} why={why(lang, `لا يعمل مع «${popT[lang].textStatement}» (من «${popT[lang].textStyle}»).`, `Doesn't work with “${popT[lang].textStatement}” (in “${popT[lang].textStyle}”).`)}>
          <Toggle on={s.settings.tint} onChange={(tint) => set({ tint })} label={t.form.tint} />
        </Blocked>
        <Part lang={lang} label={t.form.samples} hint={t.form.samplesHint}>
          <ul className="space-y-2">
            {sampleTexts.map((x) => (
              <li key={x.name.en}>
                <button type="button" onClick={() => set({ title: inView(x.title, lang, textLang), body: inView(x.body, lang, textLang) })} className="w-full rounded-xl border border-fg/15 px-4 py-2.5 text-start text-sm font-semibold transition hover:border-primary hover:bg-primary/5">
                  {x.name[lang]}
                </button>
              </li>
            ))}
          </ul>
        </Part>
      </>
    );
  } else if (s.type === "perks") {
    const items = s.settings.items ?? [];
    const storeColor = perksStoreColor;
    const setItem = (i: number, patch: Partial<Perk>) => onChange({ ...s, settings: { ...s.settings, items: items.map((p, j) => (j === i ? { ...p, ...patch } : p)) } });
    body = (
      <>
        <p className="text-sm font-bold text-black">{popT[lang].perks}</p>
        {/* each perk folds up on its own: its icon and name in the row, everything else inside */}
        <ItemList>
          {items.map((p, i) => (
            <ItemCard
              key={perkKeys[i]}
              lang={lang}
              name={p.title[lang]?.trim() || p.title[lang === "ar" ? "en" : "ar"]}
              empty={popT[lang].perkNew}
              icon={<span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-lg bg-primary/10 text-primary [&_svg]:h-4 [&_svg]:w-4">{p.icon === "image" && p.image ? <img src={p.image} alt="" className="h-full w-full object-cover" /> : storeIcons[p.icon as PerkIcon]}</span>}
              onRemove={() => onChange({ ...s, settings: { ...s.settings, items: items.filter((_, j) => j !== i) } })}
              note={(() => {
                /* the preview and the live store leave this perk out: said on its card, seen while it is closed too */
                const why = perkHiddenBy(p, lang, perksSells);
                if (!why) return null;
                const words = why === "words"
                  ? lang === "ar" ? "لا يراه العملاء: ليس له عنوان ولا نص بهذه اللغة. اكتب أحدهما ليظهر." : "Customers don't see it: it has no title or text in this language. Write one to show it."
                  : why === "returns"
                  ? lang === "ar" ? "لا يراه العملاء: ليس في متجرك سياسة استبدال واسترجاع ظاهرة. أظهرها من «السياسات» ليظهر." : "Customers don't see it: your store has no visible return and exchange policy. Make it visible in “Policies” to show it."
                  : why === "asks"
                  ? lang === "ar" ? "لا يراه العملاء: طلبات الإرجاع متوقفة في متجرك. فعّلها من إعدادات الإرجاع ليظهر." : "Customers don't see it: return requests are off in your store. Turn them on in the return settings to show it."
                  : why === "delivery"
                  ? lang === "ar" ? "لا يراه العملاء: متجرك لا يوصّل الطلبات إلى البيت. فعّل التوصيل من «خيارات التوصيل» ليظهر." : "Customers don't see it: your store doesn't deliver to the door. Turn on delivery in “Delivery options” to show it."
                  : lang === "ar" ? "لا يراه العملاء: لا توجد طريقة دفع مفعّلة في متجرك. فعّل طريقة دفع ليظهر." : "Customers don't see it: no way to pay is on in your store. Turn one on to show it.";
                return <p className="text-xs font-semibold text-amber-800">{words}</p>;
              })()}
            >
              {/* the words first, each with its name and an example; the icon under them */}
              <Field label={t.form.title}>
                <input value={p.title[lang]} onChange={(e) => setItem(i, { title: { ...p.title, [lang]: e.target.value } })} placeholder={popT[lang].perkTitlePh} aria-label={t.form.itemTitle} maxLength={60} className={`${input} h-10`} />
                <CharCount value={p.title[lang] ?? ""} text={p.title} max={60} />
                <RudeNote lang={lang} text={p.title[lang]} />
              </Field>
              <Field label={t.form.subtitle}>
                <textarea value={p.desc[lang]} onChange={(e) => setItem(i, { desc: { ...p.desc, [lang]: e.target.value } })} placeholder={popT[lang].perkSubPh} aria-label={t.form.subtitle} maxLength={160} rows={2} className={`${input} resize-none py-2.5`} />
                <CharCount value={p.desc[lang] ?? ""} text={p.desc} max={160} />
                <RudeNote lang={lang} text={p.desc[lang]} />
              </Field>
              <Field label={popT[lang].perkIcon}>
                <IconChoice lang={lang} value={p.icon} image={p.image} onPick={(icon) => setItem(i, { icon })} onImage={(image) => setItem(i, { icon: "image", image })} onBack={(was) => setItem(i, was)} />
              </Field>
            </ItemCard>
          ))}
        </ItemList>
        <AddLimited count={items.length} max={4} label={t.form.addItem} words={limitWords[lang].items} onAdd={() => onChange({ ...s, settings: { ...s.settings, items: [...items, newPerk()] } })} />
        <Part lang={lang} label={popT[lang].perksLook}>
          <div className="space-y-4">
            <Field label={t.form.align}>
              {/* left, middle or right as he sees them (in Arabic the row reads from the right, so Right comes first); an older "start" is the side the words begin on */}
              <Seg
                cols={3}
                value={s.settings.align === "center" || s.settings.align === "left" || s.settings.align === "right" ? s.settings.align : lang === "ar" ? "right" : "left"}
                onChange={(align) => onChange({ ...s, settings: { ...s.settings, align } })}
                options={(lang === "ar" ? (["right", "center", "left"] as const) : (["left", "center", "right"] as const)).map((k) => ({ key: k, label: { left: lang === "ar" ? "يسار" : "Left", center: lang === "ar" ? "وسط" : "Center", right: lang === "ar" ? "يمين" : "Right" }[k] }))}
              />
            </Field>
            <Field label={popT[lang].perksBg}>
              <FillPicker lang={lang} value={s.settings.cardBg ?? ""} fallback="#ffffff" onChange={(cardBg) => onChange({ ...s, settings: { ...s.settings, cardBg: cardBg || undefined } })} label={popT[lang].perksBg} list={["#ffffff", "#f5f4f6", "#dcc6ff", "#1f0433", storeColor]} />
            </Field>
            <Field label={popT[lang].perksBorder}>
              <Seg value={s.settings.border ?? "thin"} cols={3} onChange={(border) => onChange({ ...s, settings: { ...s.settings, border } })} options={[{ key: "none", label: popT[lang].borderNone }, { key: "thin", label: popT[lang].borderThin }, { key: "thick", label: popT[lang].borderThick }]} />
            </Field>
            <Blocked when={s.settings.border === "none"} why={why(lang, `لا يعمل مع «${popT[lang].borderNone}» (من «${popT[lang].perksBorder}»).`, `Doesn't work with “${popT[lang].borderNone}” (in “${popT[lang].perksBorder}”).`)}><ColorChip lang={lang} label={popT[lang].borderColor} value={s.settings.borderColor} auto={storeColor} onChange={(borderColor) => onChange({ ...s, settings: { ...s.settings, borderColor } })} onReset={() => onChange({ ...s, settings: { ...s.settings, borderColor: undefined } })} /></Blocked>
          </div>
        </Part>
      </>
    );
  } else {
    body = <p className="text-sm text-muted">{t.form.noSettings}</p>;
  }

  return (
    <div>
      <div className="flex items-center gap-3 border-b border-fg/10 px-4 py-3">
        <button type="button" onClick={onBack} aria-label={t.form.back} className={roundBtn}>{ic.back}</button>
        <div>
          <p className="text-xs text-muted">{t.form.now}</p>
          <p className="font-bold text-black">{t.elements[s.type]}</p>
        </div>
      </div>
      {/* every part of the element on its own, with a thin line between them */}
      <PartFocus.Provider value={{ field: focusField, n: nonce }}>
        <SpotScope.Provider value={`sec:${s.id}`}>
          <div className="divide-y divide-fg/10 px-4 [&>*]:py-5">
            {body}
            {/* «خلفية القسم»: a color of its own behind the whole block, for every kind of block */}
            <Part lang={lang} label={sectionBgT[lang].title} hint={sectionBgT[lang].hint} preview={!s.bg ? sectionBgT[lang].none : isGradient(s.bg) ? popT[lang].fillGradient : s.bg} icon={s.bg ? <span aria-hidden className="h-4 w-4 shrink-0 rounded-full ring-1 ring-black/15" style={{ background: s.bg }} /> : undefined}>
              <div className="space-y-3">
                <Seg value={s.bg ? "own" : "none"} onChange={(k) => onChange({ ...s, bg: k === "none" ? undefined : "#f3ecff" })} options={[{ key: "none", label: sectionBgT[lang].none }, { key: "own", label: popT[lang].pickColor }]} />
                {s.bg && <FillPicker lang={lang} value={s.bg} fallback="#f3ecff" onChange={(bg) => onChange({ ...s, bg: bg || undefined })} label={sectionBgT[lang].title} list={["#f3ecff", "#dcc6ff", "#1f0433"]} />}
              </div>
            </Part>
          </div>
        </SpotScope.Provider>
      </PartFocus.Provider>

      {/* Deleting the element: the last thing in its form */}
      <div className="border-t border-fg/10 p-4">
        {asking ? (
          <DeleteAsk lang={lang} boxRef={askBox} name={t.elements[s.type]} onYes={onDelete} onNo={() => setAsking(false)} />
        ) : (
          <button type="button" onClick={() => setAsking(true)} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-rose-500/50 text-sm font-semibold text-rose-600 transition hover:bg-rose-500/10">
            {ic.trash}
            {/* the whole block, not one of its items (designer notes: a red «حذف» under «إزالة هذا البنر») */}
            {lang === "ar" ? `حذف «${t.elements[s.type]}» كاملًا` : `Delete the whole “${t.elements[s.type]}” block`}
          </button>
        )}
      </div>
    </div>
  );
}

/** Icons for the perks: sample icons with their names, or his own picture. */
function IconChoice({ lang, value, image, onPick, onImage, onBack }: { lang: Lang; value: PerkIcon | "image"; image?: string; onPick: (i: PerkIcon) => void; onImage: (url: string) => void; onBack: (was: { icon: PerkIcon | "image"; image?: string }) => void }) {
  const own = value === "image" && !!image;
  /* the ready icon it had before his picture: Remove puts it back (Cancel gives back all it had) */
  const lastIcon = useRef<PerkIcon>(value === "image" ? "truck" : value);
  if (value !== "image") lastIcon.current = value;
  const t = dc[lang].form;
  const list: PerkIcon[] = ["truck", "shield", "returns", "gift", "clock", "chat"];
  return (
    <div className="min-w-0 flex-1 space-y-3">
      {!own && <div className="grid grid-cols-3 gap-2">
        {list.map((k) => {
          const on = value === k;
          return (
            <button
              key={k}
              type="button"
              onClick={() => onPick(k)}
              aria-pressed={on}
              className={`flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-[11px] font-semibold transition ${on ? "border-ink bg-ink text-onink shadow-sm" : "border-fg/15 text-fg hover:border-primary/60 hover:bg-primary/5"}`}
            >
              {storeIcons[k]}
              {t.icons[k]}
            </button>
          );
        })}
      </div>}
      <UploadBox lang={lang} current={own ? image : undefined} onImage={onImage} onRemove={() => onPick(lastIcon.current)} had={{ icon: value, image }} onBack={onBack} size={256} spec={t.sizes.perk} words={t.ups.icon} />
    </div>
  );
}
