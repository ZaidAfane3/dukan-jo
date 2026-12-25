"use client";

/* Store identity: the logo, the name, the tab icon and the store's language. */

import { useContext, useState } from "react";
import type { Lang } from "../content";
import { LOGO_SIZES, TAGLINE_MAX, type MarkKey, type StorefrontConfig } from "../storefront/config";
import { LogoMark, markKeys, onColor, resolveLogo, sampleMarks } from "../storefront/parts";
import { staffStorePage } from "../staffStore";
import { useKind } from "../store/memory";
import { taglineAuto } from "./autoLook";
import { visibleLength } from "../safe";
import { RudeNote } from "../RudeNote";
import { Blocked, ColorPicker, input, Toggle } from "./controls";
import { EnglishNotice } from "./EnglishNotice";
import { dc } from "./copy";
import { usePublicSettings } from "../platformPublic";
import { MissingNote, missingCopy } from "../MissingWords";
import { designLanguage, headerWithLanguage, STORE_LANGUAGE_WORDS, STORE_LANGUAGES, storeOnlyLang, type StoreLanguage } from "../storeEnglish";
import { footerColors, hex, legibleOn, readsOn } from "../storefront/footerColors";
import { ACCOUNT_LIMITS } from "../safeAccount";
import { popT } from "./panelWords";
import { why, type Draft, type Update, type SetCfg, icon, Seg, TextColorNow, StoreColorNow, PageLookNow, ColorChip, Stepper, Part, CharCount, UploadBox, FontGrid, Bad } from "./panelParts";
import { withMainColor } from "../storefront/mainColor";

const tile = "grid h-11 w-11 place-items-center rounded-xl border transition";

/** The store logo: the logo from setup, the first letter, sample marks, or his own picture. */
function LogoChoice({ lang, draft, update }: { lang: Lang; draft: Draft; update: Update }) {
  const t = dc[lang];
  const logo = draft.config.identity.logo;
  const set = (patch: Partial<typeof logo>) => update((d) => ({ ...d, config: { ...d.config, identity: { ...d.config.identity, logo: { ...d.config.identity.logo, ...patch } } } }));
  /* no name yet: the same word the store shows in its place */
  const name = draft.identity.name.trim() || (lang === "ar" ? "متجرك" : "Your store");
  const setupLogo = useKind("setup", !staffStorePage()).value.logo ?? "";
  const pick = (on: boolean) => `${tile} ${on ? "border-primary bg-primary/10 ring-2 ring-primary/40" : "border-fg/15 hover:bg-soft"}`;
  /* the marks in the store's color, with white or dark on them (whichever reads), as the store shows them: white on a
     light color would barely show */
  const color = HEXISH.test(draft.identity.color) ? draft.identity.color : "#ae72ff";
  return (
    <div className="space-y-3" style={{ ["--sf-primary" as string]: color, ["--sf-on" as string]: onColor(color) }}>
      {/* the ready-made marks stay beside his own picture: he can switch between them, and back to his picture (its own tile) */}
      <div className="flex flex-wrap items-center gap-2">
        {logo.image && (
          <button type="button" onClick={() => set({ kind: "image" })} aria-pressed={logo.kind === "image"} title={t.identity.logoOwn} aria-label={t.identity.logoOwn} className={pick(logo.kind === "image")}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logo.image} alt="" className="h-8 w-8 rounded-lg object-contain ring-1 ring-black/15" />
          </button>
        )}
        {/* "my logo from setup" only when setup has one: without it, it is the first letter, the same as the next tile */}
        {setupLogo && (
          <button type="button" onClick={() => set({ kind: "auto" })} aria-pressed={logo.kind === "auto"} title={t.identity.logoAuto} aria-label={t.identity.logoAuto} className={pick(logo.kind === "auto")}>
            <LogoMark logo={resolveLogo({ ...logo, kind: "auto" }, setupLogo)} name={name} className="h-8 w-8 rounded-lg text-sm ring-1 ring-black/15" />
          </button>
        )}
        <button type="button" onClick={() => set({ kind: "letter" })} aria-pressed={logo.kind === "letter" || (logo.kind === "auto" && !setupLogo)} title={t.identity.logoLetter} aria-label={t.identity.logoLetter} className={pick(logo.kind === "letter" || (logo.kind === "auto" && !setupLogo))}>
          <LogoMark logo={{ ...logo, kind: "letter" }} name={name} className="h-8 w-8 rounded-lg text-sm ring-1 ring-black/15" />
        </button>
        {markKeys.map((k: MarkKey) => (
          <button key={k} type="button" onClick={() => set({ kind: "sample", sample: k })} aria-pressed={logo.kind === "sample" && logo.sample === k} aria-label={popT[lang].sampleMarks[k]} title={popT[lang].sampleMarks[k]} className={pick(logo.kind === "sample" && logo.sample === k)}>
            <span className="grid h-8 w-8 place-items-center rounded-lg ring-1 ring-black/15" style={{ background: "var(--sf-primary)", color: "var(--sf-on)" }}>
              <svg {...icon} className="h-4 w-4">{sampleMarks[k]}</svg>
            </span>
          </button>
        ))}
      </div>
      <UploadBox lang={lang} current={logo.kind === "image" ? logo.image : undefined} onImage={(image) => set({ kind: "image", image })} onRemove={() => set({ kind: "auto", image: "" })} had={{ kind: logo.kind, image: logo.image }} onBack={set} /* twice the widest it shows (a 4:1 logo at the biggest size, 120: 480 px), so it stays sharp on sharp screens */ size={960} /* the whole logo first: a square cut of a wide one lost its letters */ shapes={["original", "square", "wide"]} spec={t.form.sizes.logo} words={t.form.ups.logo} />
    </div>
  );
}

const HEXISH = /^#[0-9a-f]{6}$/i;

/** The tab icon: upload a picture and see how the browser tab will look. */
function FaviconChoice({ lang, draft, update }: { lang: Lang; draft: Draft; update: Update }) {
  const t = dc[lang];
  const icon = draft.config.identity.favicon;
  const set = (favicon: string) => update((d) => ({ ...d, config: { ...d.config, identity: { ...d.config.identity, favicon } } }));
  /* how the tab looks comes first, so it stays in sight while the picture is cut below it (the cutter shows each move in it) */
  return (
    <div className="space-y-3">
      <div>
        <p className="mb-1.5 text-xs text-muted">{t.identity.tabPreview}</p>
        <div className="flex w-56 max-w-full items-center gap-2 rounded-t-xl bg-soft px-3 py-2 text-xs">
          {icon ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={icon} alt="" className="h-4 w-4 shrink-0 object-contain" />
          ) : (
            <span className="h-4 w-4 shrink-0 rounded-sm bg-fg/20" />
          )}
          <span className="truncate font-medium">{draft.identity.name || "…"}</span>
        </div>
      </div>
      <UploadBox lang={lang} current={icon || undefined} onImage={set} onRemove={() => set("")} size={64} spec={t.form.sizes.favicon} words={t.form.ups.favicon} />
    </div>
  );
}

/** Where the logo and name sit in the header, named by the side he sees (in Arabic the start is the right); the theme's
    own place until he picks one, and the header's buttons move to the free side. In Store identity and in the header's
    look (where he looks for it first): the same setting in both. */
export function NamePlace({ lang, cfg, setCfg }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg }) {
  const pt = popT[lang];
  const align = cfg.identity.align;
  return (
    <Part lang={lang} label={pt.namePlace}>
      <Seg value={align} onChange={(a) => setCfg((c) => ({ ...c, identity: { ...c.identity, align: a } }))} cols={3} options={[{ key: "start", label: lang === "ar" ? pt.placeRight : pt.placeLeft }, { key: "center", label: pt.placeCenter }, { key: "end", label: lang === "ar" ? pt.placeLeft : pt.placeRight }]} />
      {align !== "center" && <p className="mt-2 text-[11px] leading-relaxed text-muted">{pt.namePlaceOther}</p>}
    </Part>
  );
}

/** The store's identity, all in one screen: its name and how it shows at the top of the store (logo, font, color, size, the
    small line under it), the tab icon, the description the footer shows, and the store color. Always a screen of its own. */
export function NameLogoForm({ lang, cfg, setCfg, draft, update }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg; draft: Draft; update: Update }) {
  const t = dc[lang];
  const pt = popT[lang];
  const id = cfg.identity;
  const setId = (patch: Partial<StorefrontConfig["identity"]>) => setCfg((c) => ({ ...c, identity: { ...c.identity, ...patch } }));
  /* the store's own details (its name, description and color, kept with the store, not the design) */
  const setStore = (patch: Partial<Draft["identity"]>) => update((d) => ({ ...d, identity: { ...d.identity, ...patch } }));
  /* the description of the language the designer is in (a store in the other language only: its own, as the panels get its
     two descriptions swapped, translations.ts arabicView) */
  const descNow = (lang === "en" ? draft.identity.descriptionEn : draft.identity.description) ?? "";
  /* a store in both languages with its description in one of them only: the one it is missing in */
  const englishOn = usePublicSettings().store_english.on;
  const hasDesc = { en: !!draft.identity.descriptionEn?.trim(), ar: !!draft.identity.description?.trim() };
  const descMissing: Lang | null = storeOnlyLang(cfg, englishOn) === null && hasDesc.en !== hasDesc.ar ? (hasDesc.en ? "ar" : "en") : null;
  /* where the name sits: the header (the page's background), or in the pill style a pill of the text color; and the footer */
  const textNow = useContext(TextColorNow);
  const storeColor = useContext(StoreColorNow);
  const pageNow = useContext(PageLookNow);
  /* the header's own bar and words («ألوان رأس الصفحة»), as the store draws them (StorefrontTheme headGround / headInk): the
     name sits on that bar, and with no color of his own it takes the header's readable words color */
  const headGround = hex(cfg.header.background) || cfg.theme.background;
  const pageInk = legibleOn(cfg.theme.text, cfg.theme.background);
  const headInk = legibleOn(hex(cfg.header.text) || pageInk, headGround, pageInk);
  const nameOn = cfg.nav.style === "pill" ? (cfg.nav.links.length ? [textNow] : [headGround, textNow]) : [headGround];
  const nameLostInFooter = !!id.nameColor && !footerColors(cfg, storeColor).name;
  /* the name hidden beside the logo (with no logo it always shows), and whether the footer still shows it */
  const nameHidden = id.showLogo && id.showName === false;
  const footerName = cfg.footer.showLogo !== false;
  const nameOffWhy = why(lang, `يعمل فقط عند تشغيل «${pt.showName}».`, `Works only when “${pt.showName}” is on.`);
  const nameHardIn = [
    ...(id.nameColor && !nameOn.every((bg) => readsOn(id.nameColor!, bg)) ? [pt.placeHeader] : []),
    ...(nameLostInFooter ? [pt.placeFooter] : []),
  ];
  return (
    <>
      <StoreLanguagePicker lang={lang} cfg={cfg} setCfg={setCfg} />
      <label data-attn="name" className="block">
        <span className="mb-1.5 block text-sm font-semibold">{t.identity.name}</span>
        <input value={draft.identity.name} onChange={(e) => setStore({ name: e.target.value })} maxLength={ACCOUNT_LIMITS.storeName} className={`${input} h-11`} />
        <CharCount value={draft.identity.name} max={ACCOUNT_LIMITS.storeName} />
        <RudeNote lang={lang} text={draft.identity.name} />
        {visibleLength(draft.identity.name) < 2 && <span className="mt-1 block text-xs font-semibold text-rose-600">{t.identity.errName}</span>}
      </label>
      {/* his own choice: a theme put on later keeps it (themes.ts keptShowLogo) */}
      <Toggle on={id.showLogo} onChange={(v) => setId({ showLogo: v, showLogoByHim: true })} label={t.header.showLogo} />
      <Blocked when={!id.showLogo} why={why(lang, `يعمل فقط عند تشغيل «${t.header.showLogo}».`, `Works only when “${t.header.showLogo}” is on.`)}>
        {/* with no logo the name always shows (the store has to be named somewhere), so the switch says ON then */}
        <Toggle on={id.showName !== false || !id.showLogo} onChange={(v) => setId({ showName: v })} label={pt.showName} />
      </Blocked>
      <Blocked when={!id.showLogo} why={why(lang, `يعمل فقط عند تشغيل «${t.header.showLogo}».`, `Works only when “${t.header.showLogo}” is on.`)}>
        <Part lang={lang} label={t.identity.logo}>
          <LogoChoice lang={lang} draft={draft} update={update} />
        </Part>
        <Stepper lang={lang} label={pt.logoSize} value={id.logoSize ?? 40} auto={id.logoSize === undefined} min={LOGO_SIZES[0]} max={LOGO_SIZES[1]} onChange={(logoSize) => setId({ logoSize })} onReset={() => setId({ logoSize: undefined })} />
      </Blocked>
      <div data-attn="color">
        <Part lang={lang} label={t.identity.color}>
          <ColorPicker value={cfg.theme.primary || draft.identity.color} onChange={(color) => { setStore({ color }); if (cfg.theme.primary && HEXISH.test(color)) setCfg((c) => withMainColor(c, color)); }} label={t.identity.hex} bad={t.identity.hexBad} />
        </Part>
      </div>
      <NamePlace lang={lang} cfg={cfg} setCfg={setCfg} />
      {/* the name hidden in the header: its size there does nothing, and its font and color only reach the footer's name
          (when the footer shows it), so they go grey like the logo's settings or say so (designer notes) */}
      <Blocked when={nameHidden && !footerName} why={nameOffWhy}>
      {nameHidden && footerName && <p className="text-[11px] leading-relaxed text-muted">{lang === "ar" ? "الاسم مخفي في رأس الصفحة، فخطه ولونه يغيّران اسم المتجر في التذييل فقط." : "The name is hidden in the header, so its font and color change the store name in the footer only."}</p>}
      <Part lang={lang} label={pt.nameFont}>
        <FontGrid lang={lang} value={id.nameFont} onChange={(nameFont) => setId({ nameFont, /* the size he sees stays: a font of its own used to double an automatic size (20 to 40) */ nameSize: id.nameSize ?? (!!id.nameFont === !!nameFont ? undefined : id.nameFont ? 40 : 20) })} first={pt.nameFontSame} />
      </Part>
      <div>
        <ColorChip lang={lang} label={pt.nameColor} value={id.nameColor} auto={cfg.nav.style === "pill" ? /* the pill is filled with the words color, so the name on it takes the header's own */ headGround : headInk} onChange={(nameColor) => setId({ nameColor })} onReset={() => setId({ nameColor: undefined })} />
        {/* one warning that names every place the color is hard to read (the header, the footer, or both) */}
        <Bad show={nameHardIn.length > 0} text={pt.lowContrastIn(nameHardIn.join(lang === "ar" ? "، " : ", "))} />
      </div>
      </Blocked>
      <Blocked when={nameHidden} why={nameOffWhy}>
        <Stepper lang={lang} label={pt.nameSize} value={id.nameSize ?? (id.nameFont ? 40 : 20)} auto={id.nameSize === undefined} min={12} max={72} onChange={(nameSize) => setId({ nameSize })} onReset={() => setId({ nameSize: undefined })} />
        {/* the header's size changes only the header; the footer's name keeps its own size (owner's decision #45) */}
        <p className="mt-1.5 text-[11px] leading-relaxed text-muted">{lang === "ar" ? "يغيّر رأس الصفحة فقط. لاسم المتجر في التذييل حجمه الخاص في «أحجام نصوص التذييل»." : "Changes the header only. The store name in the footer has its own size in “Footer text sizes”."}</p>
      </Blocked>
      <Part lang={lang} label={pt.tagline} preview={id.tagline?.[lang]} spot="identity:tagline">
        <div className="space-y-4">
          {nameHidden && <p className="text-[11px] font-semibold leading-relaxed text-amber-800">{lang === "ar" ? "الاسم مخفي، فيظهر هذا السطر وحده بجانب الشعار. اتركه فارغًا ليختفي." : "The name is hidden, so this line shows alone beside the logo. Leave it empty to hide it."}</p>}
          <div>
            <label className="mb-1.5 block text-xs font-semibold">
              {pt.taglineWords}
              <input value={id.tagline?.[lang] ?? ""} onChange={(e) => setId({ tagline: { ...(id.tagline ?? { en: "", ar: "" }), [lang]: e.target.value } })} maxLength={TAGLINE_MAX} placeholder={pt.taglinePh} className={`${input} mt-1.5 h-11 font-normal`} />
            </label>
            <CharCount value={id.tagline?.[lang] ?? ""} text={id.tagline} max={TAGLINE_MAX} always />
            <RudeNote lang={lang} text={id.tagline?.[lang]} />
            <p className="mt-1 text-[11px] leading-relaxed text-muted">{pt.taglineHint}</p>
          </div>
          <Part lang={lang} label={pt.taglineFont}>
            <FontGrid lang={lang} value={id.taglineFont} onChange={(taglineFont) => setId({ taglineFont })} first={pt.taglineFontDefault} firstFamily={TAGLINE_DEFAULT_FONT} />
          </Part>
          <ColorChip lang={lang} label={pt.taglineColor} value={id.taglineColor} auto={taglineAuto(cfg.theme.accent || pageNow.primary, cfg.header.background ?? "", headInk)} onChange={(taglineColor) => setId({ taglineColor })} onReset={() => setId({ taglineColor: undefined })} on={headGround} />
        </div>
      </Part>
      {/* one box per language, like the small line under the name: the English designer writes the English description and
          the Arabic one the Arabic, so writing one never replaces the other (setup.ts SavedSetup descriptionEn) */}
      <Part lang={lang} label={t.identity.description} preview={descNow} spot="footer:about">
        <textarea value={descNow} onChange={(e) => setStore(lang === "en" ? { descriptionEn: e.target.value } : { description: e.target.value })} placeholder={t.identity.descriptionPh} rows={4} maxLength={ACCOUNT_LIMITS.description} className={`${input} resize-none py-3`} />
        <CharCount value={descNow} max={ACCOUNT_LIMITS.description} />
        {descMissing && <MissingNote className="mt-2">{missingCopy[lang].description(descMissing)}{descMissing !== lang && ` ${t.identity.descriptionOther}`}</MissingNote>}
        <RudeNote lang={lang} text={descNow} />
      </Part>
      <Part lang={lang} label={t.identity.favicon} hint={t.identity.faviconHint}>
        <FaviconChoice lang={lang} draft={draft} update={update} />
      </Part>
    </>
  );
}

/** «لغة المتجر» / "Store language": Arabic, English, or both (components/storeEnglish.ts), the same drop-down as the setup's
    Store identity step and the same value (the design's header.storeLanguage). Only while Diwan's store_english switch is
    on; off there, it is not shown and the header's own language button switch is, as before. Choosing both tells him, for
    4 seconds he can't skip, that he writes every text in both languages himself (EnglishNotice). */
function StoreLanguagePicker({ lang, cfg, setCfg }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg }) {
  const feature = usePublicSettings().store_english.on;
  const [notice, setNotice] = useState(false);
  if (!feature) return null;
  const value = designLanguage(cfg);
  const w = STORE_LANGUAGE_WORDS[lang];
  return (
    <div data-attn="english">
      <label className="block">
        <span className="mb-1.5 block text-sm font-semibold">{w.label}</span>
        <select
          value={value}
          onChange={(e) => {
            const l = e.target.value as StoreLanguage;
            setCfg((c) => ({ ...c, header: headerWithLanguage(c.header, l) }));
            if (l === "both") setNotice(true);
          }}
          className={`${input} h-11`}
        >
          {STORE_LANGUAGES.map((l) => (
            <option key={l} value={l}>{w.options[l]}</option>
          ))}
        </select>
      </label>
      <p className="mt-1 text-[11px] leading-relaxed text-muted">{w.hint}</p>
      {notice && <EnglishNotice lang={lang} onClose={() => setNotice(false)} />}
    </div>
  );
}

/* The look of the small line under the store name when he has not picked a font for it */
const TAGLINE_DEFAULT_FONT = "var(--font-elegant-latin), Georgia, serif";
