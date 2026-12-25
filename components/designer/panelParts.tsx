"use client";

/* The small pieces the designer's panels are made of: the draft they change, boxes, color and size pickers. */

import { createContext, useContext, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { usePrefs } from "../Prefs";
import type { Lang } from "../content";
import { defaultConfig, fontChoices, heroTitleFamily, type HeroBg, type HeroFont, type SectionConfig, type SectionType, type TextStyle, type StorefrontConfig, type TitleLook, blockSel } from "../storefront/config";
import { fillColors, flowingOf, gradientOf, isFlowing, isGradient } from "../storefront/parts";
import { findTheme, loadThemeState, mayUseLook, type ThemeInfo } from "../themes";
import { isOwnCopy } from "../demoSandbox";
import { pickedNote, pickPicture, readPicture, type PicNote } from "./image";
import { blockLook, type BlockLook } from "./autoLook";
import { sectionTitleSizeOf } from "../storefront/config";
import { ImageCropper, type CropShape } from "../ImageCropper";
import { imageRules, normalizeHex, PICTURE_ACCEPT } from "../safe";
import { RudeNote } from "../RudeNote";
import { PicNoteLine } from "./PicNoteLine";
import { categoriesOf, useStoreData, type StoreProduct } from "../storefront/useStoreData";
import { PictureDrop } from "../FileDrop";
import { useSpotWhile } from "../storefront/spotSignal";
import { clampTo, ColorPicker, Field, input, NumberBox, Toggle } from "./controls";
import { dc } from "./copy";
import { LinkPicker } from "./PageLink";
import { NEEDS_WORDS, NeedsTexts } from "./translations";
import { sellsOf, shopAt, titleOn, type PartData, type Sells } from "../storefront/sections";
import { useShownRatings } from "../storefront/ratings";
import { usePublicSettings } from "../platformPublic";
import type { InfoPage } from "../InfoPages";
import { readsOn } from "../storefront/footerColors";
import { popT, hiddenWords } from "./panelWords";

/* the reason a setting is greyed out (see Blocked), in his language */
export const why = (lang: Lang, ar: string, en: string) => (lang === "ar" ? ar : en);

/* `description` the Arabic one, `descriptionEn` the English one (setup.ts SavedSetup): each language its own box */
type Identity = { name: string; description: string; descriptionEn: string; color: string; phone: string };
/* `pages`: the store's pages as he changed them in the designer, not saved yet (none: the saved pages, unchanged). Saved
   with the design by its Save button (Designer.tsx), never before. */
/* theme: the theme the design was put on with, not saved yet: in use once it is */
export type Draft = { config: StorefrontConfig; identity: Identity; pages?: InfoPage[]; theme?: string };
export type Update = (fn: (d: Draft) => Draft) => void;
export type Focus = { id: string; field?: string; n: number } | null;

export type SetCfg = (fn: (c: StorefrontConfig) => StorefrontConfig) => void;
/* changes the design alone: his store's name and pages stay */
export const configSetter = (update: Update): SetCfg => (fn) => update((d) => ({ ...d, config: fn(d.config) }));
/* changes some settings of a block, the others stay */
export const settingsSetter = <S extends SectionConfig>(s: S, onChange: (s: S) => void) => (patch: Partial<S["settings"]>) => onChange({ ...s, settings: { ...s.settings, ...patch } });

export const icon = { viewBox: "0 0 24 24", className: "h-[18px] w-[18px]", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };

export const ic = {
  edit: <svg {...icon}><path d="M4 20h4L19 9a2.800 2.800 0 0 0-4-4L4 16v4ZM14 6l4 4" /></svg>,
  eye: <svg {...icon}><path d="M2 12s3.500-6 10-6 10 6 10 6-3.500 6-10 6S2 12 2 12Z" /><circle cx="12" cy="12" r="2.500" /></svg>,
  eyeOff: <svg {...icon}><path d="M3 3l18 18M10.600 6.100A10 10 0 0 1 12 6c6.500 0 10 6 10 6a17 17 0 0 1-3.200 3.800M6.300 7.800A16 16 0 0 0 2 12s3.500 6 10 6c1.300 0 2.500-.3 3.600-.7" /></svg>,
  up: <svg {...icon}><path d="m6 15 6-6 6 6" /></svg>,
  down: <svg {...icon}><path d="m6 9 6 6 6-6" /></svg>,
  copy: <svg {...icon}><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></svg>,
  trash: <svg {...icon}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>,
  plus: <svg {...icon}><path d="M12 5v14M5 12h14" /></svg>,
  swap: <svg {...icon}><path d="M4 9h13l-3-3M20 15H7l3 3" /></svg>,
  back: <svg {...icon} className="h-5 w-5 rtl:rotate-180"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>,
  more: <svg {...icon}><circle cx="5" cy="12" r="1.200" /><circle cx="12" cy="12" r="1.200" /><circle cx="19" cy="12" r="1.200" /></svg>,
  gear: <svg {...icon}><circle cx="12" cy="12" r="3" /><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3 1a7 7 0 0 0-2-1.2L14.2 3H9.800l-.4 2.700a7 7 0 0 0-2 1.200l-2.300-1-2 3.400 2 1.500a7 7 0 0 0 0 2.400l-2 1.500 2 3.400 2.300-1a7 7 0 0 0 2 1.200l.4 2.700h4.400l.4-2.700a7 7 0 0 0 2-1.200l2.300 1 2-3.400-2-1.500c.1-.4.1-.8.1-1.200Z" /></svg>,
  megaphone: <svg {...icon}><path d="M4 10v4h3l7 4V6l-7 4H4ZM17 9a4 4 0 0 1 0 6" /></svg>,
  headset: <svg {...icon}><path d="M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v5H4a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1ZM20 14h-3v5h3a1 1 0 0 0 1-1v-3a1 1 0 0 0-1-1Z" /></svg>,
  badge: <svg {...icon}><path d="M12 3 5 6v5c0 4.500 3 8 7 10 4-2 7-5.500 7-10V6l-7-3Z" /><path d="m9 12 2 2 4-4" /></svg>,
  share: <svg {...icon}><circle cx="6" cy="12" r="2.500" /><circle cx="18" cy="6" r="2.500" /><circle cx="18" cy="18" r="2.500" /><path d="m8.200 10.800 7.600-3.600M8.200 13.200l7.600 3.600" /></svg>,
  chevron: <svg {...icon} className="h-4 w-4"><path d="m6 9 6 6 6-6" /></svg>,
  columns: <svg {...icon}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16M15 4v16" /></svg>,
  link: <svg {...icon}><path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1" /></svg>,
  palette: <svg {...icon}><path d="M12 3a9 9 0 1 0 0 18c1 0 1.500-.8 1.500-1.500 0-1-.8-1.300-.8-2.200 0-.8.7-1.300 1.500-1.300H16a5 5 0 0 0 5-5c0-4.400-4-8-9-8Z" /><circle cx="7.500" cy="11" r="1" /><circle cx="10" cy="7" r="1" /><circle cx="15" cy="7.500" r="1" /></svg>,
  close: <svg {...icon}><path d="M6 6l12 12M18 6 6 18" /></svg>,
  search: <svg {...icon}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.500-3.500" /></svg>,
  types: {
    hero: <svg {...icon}><rect x="3" y="5" width="18" height="11" rx="3" /><path d="M7 20h10" /></svg>,
    perks: <svg {...icon}><rect x="3" y="6" width="5" height="12" rx="1.500" /><rect x="10" y="6" width="5" height="12" rx="1.500" /><rect x="17" y="6" width="4" height="12" rx="1.500" /></svg>,
    featured: <svg {...icon}><path d="m12 3 2.600 5.400 5.900.8-4.300 4.100 1 5.800L12 16.300 6.800 19.100l1-5.800L3.500 9.200l5.900-.8L12 3Z" /></svg>,
    discounts: <svg {...icon}><path d="M4 12 12 4h8v8l-8 8-8-8Z" /><circle cx="15.500" cy="8.500" r="1" /></svg>,
    text: <svg {...icon}><path d="M5 6h14M5 11h14M5 16h9" /></svg>,
    reviews: <svg {...icon}><path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H10l-5 4v-4a2 2 0 0 1-1-2V6Z" /><path d="m9 10 1.500 1.500L14 8" /></svg>,
    slides: <svg {...icon}><rect x="3" y="6" width="18" height="12" rx="2.500" /><path d="m3 15 5-4 4 3 3-2 6 4M8.500 9.500h.01" /></svg>,
    /* three pictures side by side, each with its little hill: not the perks' three plain bars */
    tiles: <svg {...icon}><rect x="3" y="4" width="5" height="16" rx="1.500" /><rect x="9.500" y="4" width="5" height="16" rx="1.500" /><rect x="16" y="4" width="5" height="16" rx="1.500" /><path d="m3.500 17 2-2.500 2 2.500M10 17l2-2.500 2 2.500M16.500 17l2-2.500 2 2.500" /></svg>,
    banners: <svg {...icon}><rect x="3" y="4" width="18" height="16" rx="2.500" /><path d="M7 14h6M7 10h9" /></svg>,
    chips: <svg {...icon}><rect x="3" y="6" width="8" height="5" rx="2.500" /><rect x="13" y="6" width="8" height="5" rx="2.500" /><rect x="7" y="13" width="10" height="5" rx="2.500" /></svg>,
    newsletter: <svg {...icon}><rect x="3" y="5" width="18" height="14" rx="2.500" /><path d="m3.500 7 8.500 6 8.500-6" /></svg>,
    video: <svg {...icon}><rect x="3" y="5" width="18" height="14" rx="2.500" /><path d="m10 9 5 3-5 3z" /></svg>,
    faq: <svg {...icon}><path d="M4 6h16M4 12h16M4 18h16" /><path d="m17 4.500 1.500 1.500L20 4.500" /></svg>,
    contact: <svg {...icon}><path d="M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-9l-5 3v-3H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z" /><path d="M7 9h10M7 12.500h6" /></svg>,
    ribbon: <svg {...icon}><rect x="2.500" y="8" width="19" height="8" rx="1.500" /><path d="M7 12h.01M12 12h.01M17 12h.01" /></svg>,
    collection: <svg {...icon}><path d="M12 17v5M8 3h8l-1 6 3 3v2H6v-2l3-3-1-6Z" /></svg>,
    products: <svg {...icon}><rect x="4" y="4" width="7" height="7" rx="1.500" /><rect x="13" y="4" width="7" height="7" rx="1.500" /><rect x="4" y="13" width="7" height="7" rx="1.500" /><rect x="13" y="13" width="7" height="7" rx="1.500" /></svg>,
  } satisfies Record<SectionType, React.ReactNode>,
};

/* the six dots a row is dragged by */
export const gripIcon = <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor"><circle cx="9" cy="6" r="1.500" /><circle cx="15" cy="6" r="1.500" /><circle cx="9" cy="12" r="1.500" /><circle cx="15" cy="12" r="1.500" /><circle cx="9" cy="18" r="1.500" /><circle cx="15" cy="18" r="1.500" /></svg>;
/* the small ruler beside a recommended picture size */
export const sizeIcon = <svg viewBox="0 0 24 24" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M4 9h16M9 4v16" /></svg>;
export const popPastels = ["#ff8fb1", "#c9b6ff", "#ffe36e", "#b9f3d0", "#ffb787", "#ffffff"];

/** A row of choices: one is on. */
/* Looks that come with a theme of the theme store: offered only once that theme is bought (the store keeps only those, see
   withoutUnboughtLooks in themes.ts). Trying a theme from the theme store shows them in the preview. */
const lockedBy = (themeId: string | undefined): ThemeInfo | null => (themeId && !mayUseLook(themeId) ? findTheme(themeId) : null);

/* The fields that are there because of a theme he bought (its layout's own words, pictures and colors): every Part, color and
   choice inside gets the theme's mark */
export const FromTheme = createContext<string | undefined>(undefined);
/** A * beside an option or a field that comes with a theme he bought from the theme store (free themes have none): Purple
    on light, Dark on a chosen (Lavender) choice. It was the gold of the old Theme store button. */
export function ThemeMark({ lang, theme, on = false }: { lang?: Lang; theme?: string; on?: boolean }) {
  const t = theme && loadThemeState().owned.some((o) => o.id === theme) ? findTheme(theme) : null;
  if (!t) return null;
  const tip = lang ? popT[lang].fromTheme.replace("{t}", t.name[lang]) : undefined;
  return <span title={tip} aria-label={tip} className={`ms-1 inline-block shrink-0 text-sm font-extrabold leading-none ${on ? "text-onink" : "text-primary"}`}>*</span>;
}

/* the theme the page uses (or is built over), from the designer: a theme's own options are offered only while it is used */
export const UsingTheme = createContext("");

/* each theme's own blocks, built once: every color box asks */
const themeBlocks = new Map<string, SectionConfig[]>();

/** The color the theme in use gave a text of one of its blocks (undefined: none, or the block is the merchant's own).
    "Reset" goes back to it: a theme with a light cover and dark words would else lose its words in the automatic white. */
export function themeTextColor(themeId: string, block: { id: string; type: string }, key: string): string | undefined {
  if (!themeBlocks.has(themeId)) themeBlocks.set(themeId, findTheme(themeId)?.build("en", { samples: false }).sections ?? []);
  const own = themeBlocks.get(themeId)?.find((x) => x.id === block.id && x.type === block.type);
  return (own?.settings as { colors?: Record<string, string | undefined> } | undefined)?.colors?.[key] || undefined;
}

/** The value the theme in use gave a setting of one of its blocks, or of a copy of it (undefined: none, or the block is the
    merchant's own). A choice list shows it beside its usual options, so trying another one can be taken back. */
export function themeSetting(themeId: string, block: { id: string; type: string; like?: string }, key: string): unknown {
  if (!themeBlocks.has(themeId)) themeBlocks.set(themeId, findTheme(themeId)?.build("en", { samples: false }).sections ?? []);
  const own = themeBlocks.get(themeId)?.find((x) => x.id === (block.like ?? block.id) && x.type === block.type);
  return (own?.settings as Record<string, unknown> | undefined)?.[key];
}

/** The usual numbers of a row of choices with the block's own number and its theme's among them */
export const withNumbers = (usual: readonly number[], ...more: unknown[]): number[] => [...new Set([...usual, ...more.filter((n): n is number => typeof n === "number")])].sort((a, b) => a - b);

/* "Reset" for such a text: none while it already has the theme's color */
export const colorReset = (now: string | undefined, theirs: string | undefined, set: (v: string | undefined) => void) => (theirs && now?.toLowerCase() === theirs.toLowerCase() ? undefined : () => set(theirs));

/* a look of a theme he does not own is never shown (no lock, no note: nothing about a theme he has not bought). One he owns is
   offered while the page uses that theme, and still shows when his design already uses it. */
const segShown = <T extends string, O extends { key: T; theme?: string }>(all: O[], value: T, using: string) => all.filter((o) => !o.theme || isOwnCopy() || (!lockedBy(o.theme) && (o.theme === using || o.key === value)));
/* nothing to choose: no choice left, or only the one already chosen (owner, 17 Dec 2026, decision #61: a setting that offers
   one choice is hidden) */
const oneChoice = (shown: { key: string }[], value: string) => shown.length === 0 || (shown.length === 1 && shown[0].key === value);

/** What holds a row of choices (its Part, with its name): hidden whole while the row has only one choice to offer (decision #61) */
export function IfChoices<T extends string>({ value, options, children }: { value: T; options: { key: T; theme?: string }[]; children: React.ReactNode }) {
  const using = useContext(UsingTheme);
  return oneChoice(segShown(options, value, using), value) ? null : <>{children}</>;
}

/** A row of choices. An option with a `theme` is a look of that theme: offered only while the page uses that theme and he owns it.
    With only one choice to offer it is not shown (decision #61). */
export function Seg<T extends string>({ value, options: all, onChange, cols = 2, lang }: { value: T; options: { key: T; label: string; theme?: string }[]; onChange: (v: T) => void; cols?: number; lang?: Lang }) {
  const using = useContext(UsingTheme);
  const options = segShown(all, value, using);
  if (oneChoice(options, value)) return null;
  return (
    <div>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(cols, Math.max(1, options.length))}, minmax(0, 1fr))` }}>
        {options.map((o) => (
          <button key={o.key} type="button" onClick={() => onChange(o.key)} aria-pressed={value === o.key} className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${value === o.key ? "border-ink bg-ink text-onink [&_.text-muted]:!text-onink/80" : "border-fg/15 hover:bg-soft"}`}>
            {o.label}
            <ThemeMark lang={lang} theme={o.theme} on={value === o.key} />
          </button>
        ))}
      </div>
    </div>
  );
}

/** A background: one color, or a gradient from one color to another. Every background color of the store uses it. */
export function FillPicker({ lang, value, fallback, onChange, label, list }: { lang: Lang; value: string; fallback: string; onChange: (v: string) => void; label: string; list?: string[] }) {
  const w = popT[lang];
  const bad = dc[lang].identity.hexBad;
  const grad = isGradient(value);
  const [a, b] = grad ? [fillColors(value)[0] ?? fallback, fillColors(value)[1] ?? "#dcc6ff"] : [value || fallback, ""];
  /* switching to a gradient starts it fading into the Lavender tint #dcc6ff */
  /* a moving gradient stays moving when its colors change */
  const flow = isFlowing(value);
  const make = (x: string, y: string) => (flow ? flowingOf(x, y) : gradientOf(x, y));
  /* the last gradient he made: back on «تدرّج» / "Gradient" it comes back (its second color, moving or not) instead of the
     default (designer notes: switching to one color and back forgot it) */
  const lastGrad = useRef(grad ? value : "");
  if (grad) lastGrad.current = value;
  const regrad = () => {
    const was = lastGrad.current;
    const to = was ? fillColors(was)[1] ?? "#dcc6ff" : "#dcc6ff";
    return was && isFlowing(was) ? flowingOf(a, to) : gradientOf(a, to);
  };
  return (
    <div className="space-y-3">
      <Seg value={grad ? "gradient" : "solid"} onChange={(k) => onChange(k === "gradient" ? regrad() : a)} options={[{ key: "solid", label: w.fillSolid }, { key: "gradient", label: w.fillGradient }]} />
      {grad ? (
        <>
          {/* how the gradient looks */}
          <span aria-hidden className="block h-8 rounded-lg ring-1 ring-black/10" style={{ background: value }} />
          <Toggle on={flow} onChange={(on) => onChange(on ? flowingOf(a, b) : gradientOf(a, b))} label={w.fillFlow} />
          <p className="text-xs font-semibold text-fg/80">{w.fillFrom}</p>
          <ColorPicker value={a} onChange={(c) => onChange(make(c, b))} label={`${label}: ${w.fillFrom}`} bad={bad} list={list} />
          <p className="text-xs font-semibold text-fg/80">{w.fillTo}</p>
          <ColorPicker value={b} onChange={(c) => onChange(make(a, c))} label={`${label}: ${w.fillTo}`} bad={bad} list={list} />
        </>
      ) : (
        <ColorPicker value={a} onChange={onChange} label={label} bad={bad} list={list} />
      )}
    </div>
  );
}

/** The color the texts of the store have now (the theme's text color): shown in a color box that has not been changed yet */
export const TextColorNow = createContext("#1f0433");
/* the store color, for the colors that follow it until he picks one (a perk box's border) */
export const StoreColorNow = createContext("#ae72ff");
/** The page's background and the store color the cover falls back to, so a color box can say when its color vanishes there */
export const PageLookNow = createContext({ bg: "#ffffff", primary: "#ae72ff", text: "#1f0433", title: "#1f0433", accent: "#ae72ff" });

/** The open block as the store draws it: its "Auto" colors (on its own Section background, when it has one) and the usual
    size of the sections' titles (autoLook.ts) */
export const BlockNow = createContext<{ look: BlockLook; titleSize: number }>({ look: blockLook(defaultConfig.theme, "#ae72ff"), titleSize: sectionTitleSizeOf(defaultConfig.theme) });

/** A color code to type, in a color box: a full code is used at once; leaving the box with a wrong one shows the color again */
function HexBox({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <input
      value={typed ?? value}
      onChange={(e) => {
        const v = `#${e.target.value.replace(/\s/g, "").replace(/^#+/, "")}`.slice(0, 7);
        setTyped(v);
        /* only a whole code (#abc or #aabbcc) changes the color while typing */
        if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) {
          const full = normalizeHex(v);
          if (full && full !== value.toLowerCase()) onChange(full);
        }
      }}
      onBlur={() => setTyped(null)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === "Escape") (e.target as HTMLInputElement).blur();
      }}
      spellCheck={false}
      maxLength={7}
      aria-label={label}
      className="w-[4.5rem] bg-transparent text-xs font-bold uppercase tabular-nums outline-none"
    />
  );
}

/** The color of one text: a swatch that opens the color picker and shows the color it has now.
    `auto` is the color the preview draws when nothing is chosen (white on a banner); without it, the store's text color.
    `on` is what the text sits on (one background, or each of the cover's): a chosen color that vanishes there is warned about,
    and the store draws the automatic one instead; on a gradient the store keeps his color and the note says so (decision #23). */
export function ColorChip({ lang, label, value, auto, onChange, onReset, on }: { lang?: Lang; label: string; value: string | undefined; auto?: string; onChange: (v: string) => void; onReset?: () => void; on?: string | string[] }) {
  const now = useContext(TextColorNow);
  const shown = value || auto || now;
  const w = popT[lang ?? "ar"];
  const fromTheme = useContext(FromTheme);
  const fails = value && on !== undefined ? (Array.isArray(on) ? on : [on]).filter((bg) => !readsOn(value, bg)) : [];
  const vanishes = fails.length > 0;
  /* the swatch opens the same color circles and code box as every other color setting, under the row (designer notes:
     it opened the computer's own color window) */
  const [picking, setPicking] = useState(false);
  return (
    <div>
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs font-semibold text-fg/80">{label}<ThemeMark lang={lang} theme={fromTheme} /></span>
      <div className="flex items-center gap-2" dir="ltr">
        {/* a chosen color can go back to the automatic one */}
        {value && onReset && <button type="button" onClick={onReset} className="me-1 text-xs font-semibold text-primary hover:underline">{w.colorReset}</button>}
        <span className="flex items-center gap-2 rounded-lg border border-fg/15 px-2 py-1 transition focus-within:border-primary hover:bg-soft">
          <button type="button" onClick={() => setPicking((x) => !x)} aria-expanded={picking} aria-label={label} className="h-6 w-6 shrink-0 cursor-pointer rounded-full ring-1 ring-black/15" style={{ background: /^#[0-9a-f]{3,8}$/i.test(shown) ? shown : "#1f0433" }} />
          {/* the code can be typed too ("#abc", "abc"); a wrong one goes back to the color it has when he leaves the box */}
          <HexBox value={shown} onChange={onChange} label={label} />
          {/* nothing chosen yet: the color comes by itself */}
          {!value && <span className="text-[10px] font-semibold text-muted">{w.colorAuto}</span>}
        </span>
      </div>
    </div>
    {picking && (
      <div className="mt-2 rounded-xl bg-soft/70 p-2">
        <ColorPicker value={normalizeHex(shown) ?? "#1f0433"} onChange={onChange} label={label} bad={dc[lang ?? "ar"].identity.hexBad} />
      </div>
    )}
    <Bad show={vanishes} text={fails.every((bg) => isGradient(bg)) ? w.lowContrastKept : w.lowContrast} />
    </div>
  );
}

/** A subtitle's own font (empty: the theme's) */
export function SubFontField({ lang, value, onChange }: { lang: Lang; value?: HeroFont; onChange: (v: HeroFont | undefined) => void }) {
  const pp = popT[lang];
  return (
    <Part lang={lang} label={pp.subFont}>
      <FontGrid lang={lang} value={value} onChange={(k) => onChange(k || undefined)} first={pp.titleFontTheme} />
    </Part>
  );
}

const titleLines = { en: { under: "Line under the title" }, ar: { under: "سطر تحت العنوان" } };

/** A section title's own size, color and font (each empty: the theme's), and the small lines over and under it */
export function TitleLookFields({ lang, s, value, auto, onChange }: { lang: Lang; /* the block the title is in */ s: SectionConfig; value?: TitleLook; /* the title color the store draws by itself, when the block has one of its own (a band) */ auto?: string; onChange: (v: TitleLook | undefined) => void }) {
  const t = dc[lang];
  const pp = popT[lang];
  const page = useContext(PageLookNow);
  const block = useContext(BlockNow);
  const set = (patch: Partial<TitleLook>) => {
    const next = { ...value, ...patch };
    onChange(Object.values(next).some((x) => x !== undefined) ? next : undefined);
  };
  /* the small line over the title and the line under it: some themes bring them, and any title can have them */
  const line = (k: "eyebrow" | "sub", label: string, max: number) => (
    <Field label={`${label} (${pp.optional})`}>
      <input data-title-line={k} value={value?.[k]?.[lang] ?? ""} onChange={(e) => { const words = { en: "", ar: "", ...value?.[k], [lang]: e.target.value }; set({ [k]: words.en || words.ar ? words : undefined }); }} aria-label={label} maxLength={max} className={`${input} h-10`} />
      <CharCount value={value?.[k]?.[lang] ?? ""} text={value?.[k]} max={max} />
      <RudeNote lang={lang} text={value?.[k]?.[lang]} />
    </Field>
  );
  return (
    <div className="space-y-3">
      {line("eyebrow", t.luxe.heroEyebrow, 60)}
      {line("sub", titleLines[lang].under, 120)}
      <Stepper lang={lang} label={t.luxe.textSize} value={value?.size ?? ({ faq: 30, video: 30, contact: 32 } as Partial<Record<SectionConfig["type"], number>>)[s.type] ?? block.titleSize} auto={value?.size === undefined} onChange={(size) => set({ size })} onReset={() => set({ size: undefined })} min={12} max={120} />
      <ColorChip lang={lang} label={t.luxe.textColor} value={value?.color} auto={auto ?? block.look.title} onChange={(color) => set({ color })} onReset={() => set({ color: undefined })} on={titleOn(s, page.bg)} />
      <Part lang={lang} label={pp.titleFont}>
        <FontGrid lang={lang} value={value?.font} onChange={(font) => set({ font })} first={pp.titleFontTheme} />
      </Part>
    </div>
  );
}

/** A text size with a - and a + (2 px at a time), a box to type any size, and a way back to the theme's own size. */
export function Stepper({ lang, label, value, auto, onChange, onReset, min = 10, max = 160 }: { lang: Lang; label: string; value: number; auto: boolean; onChange: (v: number) => void; onReset: () => void; min?: number; max?: number }) {
  const lx = dc[lang].luxe;
  const clamp = (n: number) => clampTo(n, min, max);
  /* the size right now, so holding − or + keeps counting from the last step */
  const now = useRef(value);
  now.current = value;
  /* the usual size (the theme's): coming back to it by hand is the usual size again, so the change is undone, not a new one */
  const usual = useRef<number | null>(null);
  if (auto) usual.current = value;
  const put = (n: number) => (n === usual.current ? onReset() : onChange(n));
  const go = (d: number) => {
    const next = clamp(now.current + d);
    if (next === now.current) return false;
    now.current = next;
    put(next);
    return true;
  };
  /* press and hold: one step at once, then on and on until let go (or the end of the range) */
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);
  const hold = (d: number) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    stop();
    if (!go(d)) return;
    const again = () => { timer.current = go(d) ? setTimeout(again, 70) : null; };
    timer.current = setTimeout(again, 400);
    window.addEventListener("pointerup", stop, { once: true });
    window.addEventListener("pointercancel", stop, { once: true });
  };
  /* the keyboard (Enter or Space) still steps once */
  const key = (d: number) => (e: React.MouseEvent) => { if (e.detail === 0) go(d); };
  const btn = "grid h-9 touch-manipulation select-none place-items-center rounded-lg border border-fg/15 text-base font-bold transition hover:bg-soft disabled:opacity-30 disabled:hover:bg-transparent";
  /* two rows, so every size control lines up the same: its name (and the reset link) above, then − size + across the whole width */
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-fg/80">{label} <span dir="ltr" className="whitespace-nowrap font-normal text-muted">({min} - {max} px)</span></span>
        {!auto && <button type="button" onClick={onReset} className="shrink-0 whitespace-nowrap text-xs font-semibold text-primary hover:underline">{lx.sizeReset}</button>}
      </div>
      <div className="grid grid-cols-[2.25rem_1fr_2.25rem] items-center gap-1.5" dir="ltr">
        <button type="button" className={btn} disabled={value <= min} onPointerDown={hold(-1)} onPointerLeave={stop} onClick={key(-1)} onContextMenu={(e) => e.preventDefault()} aria-label={lx.sizeSmaller} title={lx.sizeSmaller}>−</button>
        <label className="flex h-9 items-center rounded-lg border border-control px-2 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/25">
          {/* typed sizes (Arabic digits too) show at once when in range; an empty box goes back to the usual size */}
          <NumberBox
            value={value}
            min={min}
            max={max}
            onChange={put}
            onBlank={onReset}
            label={label}
            className="w-full min-w-0 bg-transparent text-center text-sm font-bold tabular-nums outline-none"
          />
          <span className="text-xs text-muted">px</span>
        </label>
        <button type="button" className={btn} disabled={value >= max} onPointerDown={hold(1)} onPointerLeave={stop} onClick={key(1)} onContextMenu={(e) => e.preventDefault()} aria-label={lx.sizeBigger} title={lx.sizeBigger}>+</button>
      </div>
    </div>
  );
}

export const roundBtnSm = "grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted transition hover:bg-fg/10 hover:text-fg disabled:opacity-30 disabled:hover:bg-transparent";
export const menuBtn = "flex items-center gap-1.5 rounded-md border border-fg/15 px-2.5 py-1 text-xs font-semibold text-muted transition hover:bg-soft hover:text-fg";
export const roundBtn = "grid h-8 w-8 place-items-center rounded-lg text-muted transition hover:bg-fg/10 hover:text-fg disabled:opacity-30 disabled:hover:bg-transparent";

/** The small editor of one text: right, center or left, bold and italic. Pressing the chosen alignment again goes back to the theme's. */
/* a text as the preview draws it: a block's part (data-pick), or by its words where the part has no mark of its own (the banners) */
type DrawnAt = { id: string; field?: string; words?: string };

/** Whether the preview draws a text bold right now, for the B button while the merchant chose neither: a theme's thin titles
    (theme.titleWeight) and its own rules, which can differ by language, decide it. `usual` until the text is found. */
function useDrawnBold(at: DrawnAt | undefined, usual: boolean): boolean {
  const [bold, setBold] = useState<boolean | null>(null);
  useEffect(() => {
    if (!at) return;
    const block = document.querySelector(blockSel(at.id));
    const words = at.words?.trim();
    const el = at.field ? block?.querySelector(`[data-pick="${at.field}"]`) : words ? Array.from(block?.querySelectorAll("h1, h2, h3, p") ?? []).find((x) => x.textContent?.trim() === words) : null;
    setBold(el ? Number(getComputedStyle(el).fontWeight) >= 600 : null);
  });
  return bold ?? usual;
}

/** The frame the preview draws a block's picture in, as width / height (0: none found): a theme can draw the same block in a
    shape of its own. The picture itself, else the one in its place, else the first one. */
export function drawnFrame(block: Element | null | undefined, image: string, at = 0): number {
  const all = Array.from(block?.querySelectorAll("img") ?? []).filter((x) => !x.closest("article") && x.getBoundingClientRect().width > 40);
  const img = all.find((x) => !!image && x.getAttribute("src") === image) ?? all[at] ?? all[0];
  if (!img) return 0;
  let { width, height } = img.getBoundingClientRect();
  for (let e = img.parentElement; e && e !== block; e = e.parentElement) {
    if (getComputedStyle(e).overflow === "visible") continue;
    const box = e.getBoundingClientRect();
    width = Math.min(width, box.width);
    height = Math.min(height, box.height);
  }
  return width && height ? width / height : 0;
}

/** The cut that keeps the most of a picture shown in a frame of this shape */
export const cutFor = (frame: number): "tall" | "square" | "original" => (frame < 0.9 ? "tall" : frame <= 1.1 ? "square" : "original");

/** What needs a picture's frame as the preview draws it (`usual`: the block's own shape, kept while the drawn one is close to it) */
export function DrawnFrame({ id, image, at, usual, children }: { id: string; image: string; at?: number; usual: number; children: (frame: number) => React.ReactNode }) {
  const read = () => {
    const got = drawnFrame(typeof document === "undefined" ? null : document.querySelector(blockSel(id)), image, at);
    return !got || Math.abs(got / usual - 1) < 0.06 ? usual : Math.round(got * 100) / 100;
  };
  const [frame, setFrame] = useState(read);
  /* the preview changes with every setting, so it is read again after each */
  useEffect(() => { setFrame(read()); });
  return <>{children(frame)}</>;
}

/** The small editor of one text: right, center or left, bold and italic. Pressing the chosen alignment again goes back to the theme's. */
export function StyleBar({ lang, value, onChange, boldNow, drawn, alignNow }: { lang: Lang; value?: TextStyle; onChange: (v: TextStyle) => void; /* whether the text is bold in the theme */ boldNow: boolean; /* where the preview draws it, so B follows what is seen (useDrawnBold) */ drawn?: DrawnAt; /* where the text sits while none is chosen (the theme's), shown as the chosen one (designer notes: none looked chosen) */ alignNow?: "left" | "center" | "right" }) {
  const w = popT[lang];
  const v = value ?? {};
  const align = v.align ?? alignNow;
  const asDrawn = useDrawnBold(v.bold === undefined ? drawn : undefined, boldNow);
  const bold = v.bold ?? asDrawn;
  const btn = (on: boolean) => `grid h-9 w-9 place-items-center rounded-lg border text-sm transition ${on ? "border-ink bg-ink text-onink [&_.text-muted]:!text-onink/80" : "border-fg/15 hover:bg-soft"}`;
  const lines = (a: "left" | "center" | "right") => (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d={a === "left" ? "M4 6h16M4 10h10M4 14h16M4 18h10" : a === "center" ? "M4 6h16M7 10h10M4 14h16M7 18h10" : "M4 6h16M10 10h10M4 14h16M10 18h10"} />
    </svg>
  );
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold text-fg/80">{w.textLook}</p>
      {/* dir="ltr" so the left button is on the left and the right one on the right, in both languages */}
      <div dir="ltr" className="flex flex-wrap items-center gap-1.5">
        {(["left", "center", "right"] as const).map((a) => (
          <button key={a} type="button" onClick={() => onChange({ ...v, align: v.align === a ? undefined : a })} aria-pressed={align === a} aria-label={a === "left" ? w.alignLeft : a === "center" ? w.alignCenter : w.alignRight} title={a === "left" ? w.alignLeft : a === "center" ? w.alignCenter : w.alignRight} className={btn(align === a)}>
            {lines(a)}
          </button>
        ))}
        <span aria-hidden className="mx-1 h-6 w-px bg-fg/15" />
        <button type="button" onClick={() => onChange({ ...v, bold: !bold })} aria-pressed={bold} aria-label={w.bold} title={w.bold} className={`${btn(bold)} font-extrabold`}>B</button>
        <button type="button" onClick={() => onChange({ ...v, italic: !v.italic })} aria-pressed={!!v.italic} aria-label={w.italic} title={w.italic} className={`${btn(!!v.italic)} font-serif italic`}>I</button>
      </div>
    </div>
  );
}

/** A second button beside the first: "Add another button" until he adds it, then its text and where it leads, with a way to
    remove it again. It opens by itself when he clicks that button in the preview. */
/** Under a hero button's words while they are empty in this language: the store does not show that button (see btnText in Hero.tsx) */
export function ButtonHiddenNote({ lang }: { lang: Lang }) {
  return <p className="mt-1.5 text-xs font-medium text-muted">{lang === "ar" ? "الزر مخفي ما دام بلا نص" : "The button is hidden while it has no text"}</p>;
}

export function MoreButton({ lang, value, onChange, onRemove, children }: { lang: Lang; value: { en: string; ar: string }; onChange: (v: { en: string; ar: string }) => void; onRemove: () => void; children: React.ReactNode }) {
  const pp = popT[lang];
  const focus = useContext(PartFocus);
  const has = !!(value.en.trim() || value.ar.trim());
  const [open, setOpen] = useState(has);
  useEffect(() => {
    if (focus.field === "button2") setOpen(true);
  }, [focus.field, focus.n]);
  if (!open && !has)
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-primary/50 bg-primary/5 text-sm font-bold text-primary transition hover:bg-primary/10">
        {ic.plus}
        {pp.addButton}
      </button>
    );
  return (
    <div className="mt-3 space-y-3 rounded-xl border border-fg/10 p-3">
      <span className="block text-xs font-semibold text-fg/80">{pp.secondButton}</span>
      <input data-field="button2" value={value[lang]} onChange={(e) => onChange({ ...value, [lang]: e.target.value })} maxLength={60} aria-label={pp.secondButton} autoFocus={!has} className={`${input} h-11`} />
      <CharCount value={value[lang] ?? ""} text={value} max={60} />
      <RudeNote lang={lang} text={value[lang]} />
      {!value[lang]?.trim() && <ButtonHiddenNote lang={lang} />}
      {children}
      <button type="button" onClick={() => { onRemove(); setOpen(false); }} className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:underline">{ic.trash}{pp.removeButton}</button>
    </div>
  );
}

/** Where the store's products are (its products part, see shopTarget): a hero button he never set leads there */
export const ShopNow = createContext("");

/** The Shop now target for every panel, worked out ONCE from the home design (`cfg`: the home page's config, never a page's
    own blocks): the store's ctx.shop on every page is the home page's products part (StorefrontTheme pageShop), so the
    designer's notes, link lists and new buttons/chips use that same one while he edits an info page or a store page's
    blocks too. The same rule as pageShop: never a block customers see empty (Featured with nothing picked, Deals with no
    sale). Goes inside PreviewProducts (the preview's products). */
export function HomeShopNow({ cfg, lang, children }: { cfg: StorefrontConfig; lang: Lang; children: React.ReactNode }) {
  const { partData, sells } = usePartData(lang);
  const shop = shopAt(cfg, partData, lang, sells);
  return <ShopNow.Provider value={shop}>{children}</ShopNow.Provider>;
}
/** What the panels' checks of what customers see read: the preview's products (the store's, or his own list while he
    edits) and the store's ratings (ratings.ts, the same ones its preview reads: StorefrontTheme), and what the store
    offers (sellsOf). The same input as the store's own empty check (sections.tsx emptyForCustomers), so a block (an empty
    reviews block of real ratings too) is empty in the designer exactly when it is on the store. */
export function usePartData(lang: Lang): { partData: PartData; sells: Sells } {
  const previewOf = useContext(PreviewProducts);
  const stored = useStoreData(lang, previewOf.sample);
  const ratings = useShownRatings();
  const partData = previewOf.products ? { products: previewOf.products, categories: previewCategories(previewOf.products), catList: stored.catList, isDemo: false, ratings } : { ...stored, ratings };
  const sells = sellsOf(usePublicSettings(), stored);
  return { partData, sells };
}
export const hasWords = (b?: { en?: string; ar?: string }) => !!(b?.en?.trim() || b?.ar?.trim());
export const flagCls = "flex w-full items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-start text-[11px] font-semibold leading-relaxed text-amber-800 transition hover:bg-amber-100";
/* the note on a closed item card: opens the card, then the part inside it that the note points at */
export const openFlagged = (from: HTMLElement) => {
  const card = from.closest<HTMLElement>("[data-item-card]");
  card?.querySelector<HTMLButtonElement>(":scope > div > button[aria-expanded=false], :scope > div > div > button[aria-expanded=false]")?.click();
  setTimeout(() => card?.querySelector<HTMLButtonElement>("[data-part-flag]")?.click(), 320);
};

/** Where a button leads. A button set to nowhere gets a warning (`warn` false: a picture, where nowhere is normal); given its
    `words`, only when it has some (it is hidden from customers then), in the words of the other hidden buttons. */
export function Leads({ lang, label, value, onChange, warn = true, words }: { lang: Lang; label: string; value: string; onChange: (v: string) => void; warn?: boolean; words?: { en?: string; ar?: string } }) {
  const hidden = warn && !value.trim() && (words === undefined || hasWords(words));
  return (
    <div className="mt-3" data-leads={hidden ? "hidden" : undefined}>
      <p className="mb-1.5 text-xs font-semibold text-fg/80">{label}</p>
      <LinkPicker lang={lang} value={value} onChange={onChange} label={label} />
      {hidden && (
        <p role="status" className="mt-1.5 flex items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold leading-relaxed text-amber-800">
          <span aria-hidden>⚠</span>
          {hiddenWords[lang]}
        </p>
      )}
    </div>
  );
}

/* The part of the store that was clicked in the preview: the part of the form that holds it opens by itself */
export const PartFocus = createContext<{ field?: string; n: number }>({ n: 0 });
/* true: the Parts here are shown open with their names above, not folded (a panel with only a couple of things in it) */
export const PartFlat = createContext(false);
/* What part of the store the settings here change (see spotSignal): a Part's field is looked for inside it ("sec:<id>" for a
   block of the page, "footer" for the footer), so opening the Part outlines that text in the preview */
export const SpotScope = createContext<string | null>(null);

/** One part of an element (the title, the text, a button...): closed at first, only its name and a ▾. A press opens it:
    its box, and under it the options of that part only (its size, color, font). */
/* Only one block is open at a time on each level: opening one closes the others beside it, so the panel never turns into a long
   tangle. The blocks of a panel share one group; the blocks inside a block have their own group, so opening one of them keeps
   the block around it open. A block with a mistake in it stays open. */
type PartGroupValue = { open: string | null; set: (id: string | null) => void };
const PartGroup = createContext<PartGroupValue | null>(null);
let rootOpen: string | null = null;
const rootListeners = new Set<() => void>();
const setRootOpen = (id: string | null) => {
  rootOpen = id;
  rootListeners.forEach((l) => l());
};
const subscribeRoot = (l: () => void) => {
  rootListeners.add(l);
  return () => void rootListeners.delete(l);
};

export function Part({ lang, label, hint, more, field, also, force = false, error, icon, preview, before, after, spot, onOpen, onClose, flag, children }: { lang?: Lang; label: string; /* while closed, a note under the name (a button hidden from customers): pressing it opens the part at its destination */ flag?: string; /* told when he opens or closes it himself (the cart design shows the cart while open) */ onOpen?: () => void; onClose?: () => void; /* a small picture before the name (a banner's color) */ icon?: React.ReactNode; /* in the name's row, outside the button that folds it */ before?: React.ReactNode; after?: React.ReactNode; hint?: string; more?: React.ReactNode; field?: string; /* other fields that sit inside it and open it too */ also?: string[]; /* opened from outside: the tour points at it */ force?: boolean; error?: string; /* while closed, a short grey look at what is written in it */ preview?: string; /* the part of the store it changes, when it is not its field (see SpotScope) */ spot?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  /* opened by him (its name pressed, or its text clicked in the preview), not by a mistake or the tour: the preview shows where it is */
  const [aimed, setAimed] = useState(false);
  const scope = useContext(SpotScope);
  const spotKey = spot ?? (field ? (scope ? `${scope}:${field}` : field) : undefined);
  useSpotWhile(open && aimed && spotKey ? { key: spotKey, label: label.replace(/ \*$/, "") } : null);
  /* what is inside is made the first time it opens, and then stays so it can slide closed again */
  const [made, setMade] = useState(false);
  const focus = useContext(PartFocus);
  const id = useId();
  const parent = useContext(PartGroup);
  const root = useSyncExternalStore(subscribeRoot, () => rootOpen, () => null);
  const group: PartGroupValue = parent ?? { open: root, set: setRootOpen };
  /* the group of the blocks inside this one */
  const [inner, setInner] = useState<string | null>(null);
  /* the first time, what is inside is made closed and it opens on the next frame, so it slides open like every other time */
  const show = () => {
    setMade(true);
    group.set(id);
    requestAnimationFrame(() => requestAnimationFrame(() => setOpen(true)));
  };
  const hide = () => {
    setOpen(false);
    if (group.open === id) group.set(null);
  };
  /* another block of the same group opened: this one closes */
  useEffect(() => {
    if (open && group.open !== id && !error) {
      setOpen(false);
      onClose?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group.open]);
  useEffect(() => {
    if ((field && focus.field === field) || (focus.field && also?.includes(focus.field))) {
      setAimed(true);
      show();
    }
  }, [field, focus.field, focus.n]);
  /* a part with a mistake in it, or one the tour points at, opens by itself */
  useEffect(() => {
    if (force || error) show();
  }, [force, error]);
  /* while closed nothing inside can be reached with the keyboard */
  const box = useRef<HTMLDivElement>(null);
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (open) setMade(true);
    else {
      setSettled(false);
      setAimed(false);
    }
    box.current?.toggleAttribute("inert", !open);
  }, [open]);
  /* a name that ends with * must be filled: the star is red */
  const must = label.endsWith(" *");
  const fromTheme = useContext(FromTheme);
  const flat = useContext(PartFlat);
  if (flat)
    return (
      <div data-part-flat>
        <p className="flex min-w-0 items-center gap-2 text-sm font-semibold text-fg/80">
          {icon}
          <span className="min-w-0 leading-snug [overflow-wrap:anywhere] [unicode-bidi:plaintext]">{must ? label.slice(0, -2) : label}</span>
          {must && <span className="ms-1 text-rose-600">*</span>}
          <ThemeMark lang={lang} theme={fromTheme} />
        </p>
        <div className="pt-3">
          {/* what is inside folds as usual */}
          <PartFlat.Provider value={false}>
            <PartGroup.Provider value={{ open: inner, set: setInner }}>
              {children}
              {hint && !error && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
              {error && <p className="mt-1.5 text-xs text-rose-600">{error}</p>}
              {more && <div className="mt-3 space-y-3 rounded-xl bg-soft/70 p-3">{more}</div>}
            </PartGroup.Provider>
          </PartFlat.Provider>
        </div>
      </div>
    );
  const head = (
    <button type="button" onClick={() => { if (open) { hide(); onClose?.(); return; } setAimed(true); show(); onOpen?.(); }} aria-expanded={open} className={`flex items-center justify-between gap-2 text-start ${before || after ? "min-w-0 flex-1" : "w-full"}`}>
      <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-fg/80">
        {icon}
        <span className="min-w-0 leading-snug [overflow-wrap:anywhere] [unicode-bidi:plaintext]">{must ? label.slice(0, -2) : label}</span>
        {must && <span className="ms-1 text-rose-600">*</span>}
        <ThemeMark lang={lang} theme={fromTheme} />
      </span>
      {preview && !open && <span dir="auto" className="ms-auto min-w-0 max-w-[45%] truncate text-xs font-normal text-muted">{preview}</span>}
      <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-md transition duration-300 ${open ? "rotate-180 text-primary" : "text-muted"}`}>{ic.chevron}</span>
    </button>
  );
  return (
    <div>
      {/* things beside the name that are not part of the fold (a drag grip, an on/off switch): in the name's row only, so what
          opens below has the whole width */}
      {before || after ? <div className="flex items-center gap-1.5">{before}{head}{after}</div> : head}
      {error && !open && <p className="mt-1.5 text-xs text-rose-600">{error}</p>}
      {flag && !open && (
        <button
          type="button"
          data-part-flag
          onClick={() => {
            setAimed(true);
            show();
            setTimeout(() => box.current?.querySelector<HTMLElement>('[data-leads="hidden"] :is(button, select, input)')?.focus(), 320);
          }}
          className={`mt-1.5 ${flagCls}`}
        >
          <span aria-hidden>⚠</span>
          {flag}
        </button>
      )}
      {/* it slides open and fades in, and slides closed again */}
      <div ref={box} onTransitionEnd={(e) => { if (e.target === e.currentTarget && open) setSettled(true); }} className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
        {/* cut only while it slides: once open, nothing inside is cut (an error under a field, a focus ring) */}
        {/* min-w-0: never wider than the panel, whatever is inside (a cropper's controls pushed it out before) */}
        <div className={`min-h-0 min-w-0 ${open && settled ? "" : "overflow-hidden"}`}>
          {made && (
            <div className="pt-3">
              <PartGroup.Provider value={{ open: inner, set: setInner }}>
                {children}
                {hint && !error && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
                {error && <p className="mt-1.5 text-xs text-rose-600">{error}</p>}
                {more && <div className="mt-3 space-y-3 rounded-xl bg-soft/70 p-3">{more}</div>}
              </PartGroup.Provider>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Under a field with a length limit: how much of it is used ("42/90"), amber near the end, so the text never stops without a word.
    It shows once the text gets past 60% of the limit (`always`: from the first letter). */
/** A one-line text of a block. A line written on two lines (a theme's "Style / every day" title) gets a two-line box: a
    one-line box drops the break and joins the words ("Styleevery day") at the first letter typed. Which box it is stays as
    it opened, so taking the break out never swaps the box (and the cursor) mid-typing. */
export function LineBox({ field, value, onChange }: { field?: string; value: string; onChange: (v: string) => void }) {
  const [two] = useState(() => /[\r\n]/.test(value));
  return two ? (
    <textarea data-field={field} value={value} onChange={(e) => onChange(e.target.value)} rows={2} maxLength={60} className={`${input} resize-none py-2.5`} />
  ) : (
    <input data-field={field} value={value} onChange={(e) => onChange(e.target.value)} maxLength={60} className={`${input} h-11`} />
  );
}

export function CharCount({ value, max, always, text }: { value: string; max: number; always?: boolean; /* the text of the design this box writes (its {en, ar}): it carries the tag when that text is tagged */ text?: object }) {
  const { lang } = usePrefs();
  /* this text's other language changed since these words were written: "Needs English" / «يحتاج ترجمة» (decisions #11, #66).
     Told by the text itself, never by its words (another box with the same words is not tagged) */
  const tagged = useContext(NeedsTexts);
  const needs = !!text && tagged.has(text);
  /* from the first letter, so he sees the room left before the box stops him (designer notes: the count came too late and a
     long text stopped mid-word); at the limit a line says the box takes no more, so he can end on a whole word */
  if (!always && !value.length) return null;
  const near = value.length >= max - Math.max(3, Math.round(max * 0.1));
  const full = value.length >= max;
  return (
    <p aria-live="polite" className={`mt-1 flex justify-end gap-2 text-[11px] ${near ? "font-semibold text-amber-600" : "text-muted"}`}>
      {needs && <span title={NEEDS_WORDS[lang].why} className="me-auto shrink-0 rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-800">{NEEDS_WORDS[lang].tag}<span className="sr-only">: {NEEDS_WORDS[lang].why}</span></span>}
      {full && <span>{lang === "ar" ? "وصلت إلى الحد: اختصر النص حتى لا تُقطع كلمة." : "Limit reached: shorten it so no word is cut."}</span>}
      <span dir="ltr" className="tabular-nums">{value.length}/{max}</span>
    </p>
  );
}
/* A picture just chosen for a list is cropped in its own card: `i` is its place, `before` what Cancel puts back (null: it
   was just added, so Cancel takes it away). A GIF (kept as it is, not redrawn as a JPEG) is not cropped, or it stops moving. */
export type Cropping = { /* its card's key (itemKeys.ts); none until a picture just added has its card */ key?: number; i: number; src: string; before: Pick<HeroBg, "kind" | "color" | "image" | "pos"> | null };
export const cuttable = (url: string) => url.startsWith("data:image/jpeg");

/** The categories of the preview's own products (a theme try-out's samples), as the preview finds them (StorefrontTheme) */
const previewCategories = (products: StoreProduct[]) => Array.from(new Set(products.flatMap(categoriesOf).filter(Boolean)));

/** What the preview's products are, from the designer: with sample products or not, and a theme try-out's own samples
    (none: the store's), so the link list can tell what the preview's parts hold */
export const PreviewProducts = createContext<{ sample: boolean; products?: StoreProduct[] }>({ sample: false });

/** The preview with sample products, from the designer (null: not offered, the store has products of its own) */
export const SampleProducts = createContext<{ on: boolean; set: (on: boolean) => void } | null>(null);

export const upIcon = <svg {...icon} className="h-5 w-5"><path d="M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4M12 15V4M8 8l4-4 4 4" /></svg>;

/**
 * "Upload your own picture". It is a big, clearly labelled box (also a drop target), so nobody misses it.
 * With a picture already chosen it shows that picture with Change and Remove.
 */
export function UploadBox<W>({ lang, current, onImage, onRemove, had, onBack, size = 256, spec, words, shapes = ["square"] }: { lang: Lang; current?: string; onImage: (url: string) => void; onRemove?: () => void; /* what he has now when it is more than a picture (a ready mark, a letter): Cancel gives it back whole */ had?: W; onBack?: (was: W) => void; size?: number; spec: string; words: string[]; /* the crop frames offered after a picture is chosen */ shapes?: CropShape[] }) {
  const t = dc[lang].form;
  const [problem, setProblem] = useState<PicNote>(null);
  /* the chosen picture, waiting to be cropped */
  const [pending, setPending] = useState("");
  /* the picture there was before he started cropping (the preview shows the cut one meanwhile) */
  const before = useRef<{ picture?: string; had?: W }>({});
  /* the box as it is once the file is read: what he changed or moved meanwhile stays */
  const now = useRef({ current, onImage, had });
  now.current = { current, onImage, had };

  /* reads the chosen file; what it gives back puts it in place */
  const take = async (f: File) => {
    /* kept bigger than the result, so cropping closer stays sharp */
    const picked = await pickPicture(f, imageRules.picture, Math.max(1024, size), "image/png");
    setProblem(pickedNote(picked, imageRules.picture, lang));
    if (!("url" in picked)) return;
    const url = picked.url;
    /* a moving GIF or WebP is kept as it is: cropping would redraw it and stop it */
    if (!url.startsWith("data:image/png")) return () => now.current.onImage(url);
    return () => {
      before.current = { picture: now.current.current, had: now.current.had };
      setPending(url);
    };
  };

  /* While he crops, the store preview already shows the cut picture; Cancel puts back what was there (or nothing) */
  const goBack = () => {
    const was = before.current;
    if (onBack && was.had !== undefined) onBack(was.had);
    else if (was.picture !== undefined) onImage(was.picture);
    else onRemove?.();
  };
  if (pending) return <div className="space-y-2"><PicNoteLine note={problem} /><ImageCropper lang={lang} src={pending} shapes={shapes} out={size} onLive={onImage} onCancel={() => { setPending(""); /* the picture was not taken: its warning goes with it */ setProblem(null); goBack(); }} onDone={(url) => { setPending(""); onImage(url); }} /></div>;

  return (
    <div>
      <PictureDrop lang={lang} compact fit="contain" accept={PICTURE_ACCEPT} value={current} label={words[0]} hint={t.uploadHint} onFile={take} />
      <p className="mt-2 flex items-start gap-1.5 text-xs text-muted">
        {sizeIcon}
        <span><b className="font-semibold text-fg">{t.sizeLabel}:</b> {spec}</span>
      </p>
      {current && (
        <button type="button" onClick={() => { /* Cancel puts this picture back (it removed it) */ before.current = { picture: current, had }; setPending(current); }} className="me-4 mt-2 text-xs font-semibold text-primary hover:underline">
          {lang === "ar" ? "قصّ الصورة" : "Crop the picture"}
        </button>
      )}
      {current && onRemove && (
        <button type="button" onClick={() => { setProblem(null); onRemove(); }} className="mt-2 text-xs font-semibold text-rose-600 hover:underline">
          {t.removeImage}
        </button>
      )}
      {problem && <div className="mt-2"><PicNoteLine note={problem} /></div>}
    </div>
  );
}

/** False once the form is closed: a picture read after that is let go. It would bring the block back as it was when he left it. */
export function useAlive() {
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => void (alive.current = false);
  }, []);
  return alive;
}
export type SubKey = "nameLogo" | "sidebarSettings" | "navigation" | "searchCart" | "headerLook" | "announcement" | "footerSettings";
/* The parts of the footer's screen */
export type FootBlock = "layout" | "links" | "contact" | "social" | "licenses" | "look";
/* The part of the store each screen changes, outlined in the preview while it is open (see spotSignal) */
export const subSpot: Record<SubKey, string> = { nameLogo: "identity", sidebarSettings: "sidebar", navigation: "nav", searchCart: "search", headerLook: "header", announcement: "announcement", footerSettings: "footer" };

/** A row that opens a form. The "‹" says it can be pressed. */
export function RowLink({ icon: ico, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <li>
      <button type="button" onClick={onClick} className="flex w-full items-center gap-3 rounded-lg px-1 py-2.5 text-start text-sm font-medium transition hover:bg-fg/[0.04]">
        <span className="text-muted">{ico}</span>
        <span className="flex-1">{label}</span>
        <span className="text-muted rtl:rotate-180">
          <svg {...icon} className="h-4 w-4"><path d="m9 6 6 6-6 6" /></svg>
        </span>
      </button>
    </li>
  );
}

export function SubShell({ lang, title, spot, tag = true, onBack, children }: { lang: Lang; title: string; /* the part of the store it changes (see subSpot) */ spot?: string; /* the screen's name on the outline in the preview (off: the outline alone) */ tag?: boolean; onBack: () => void; children: React.ReactNode }) {
  const t = dc[lang];
  useSpotWhile(spot ? { key: spot, label: tag ? title : "" } : null);
  return (
    <div>
      <div className="flex items-center gap-3 border-b border-fg/10 px-4 py-3">
        <button type="button" onClick={onBack} aria-label={t.form.back} className={roundBtn}>{ic.back}</button>
        <div>
          <p className="text-xs text-muted">{t.sub.now}</p>
          <p className="text-sm font-bold text-black">{title}</p>
        </div>
      </div>
      {/* a thin line between every option, so the screen reads as a list; its parts point at their own places inside it */}
      <SpotScope.Provider value={spot ?? null}>
        <div className="divide-y divide-fg/10 px-4 py-2 [&>*]:py-4">{children}</div>
      </SpotScope.Provider>
    </div>
  );
}

/** A choice of fonts, each shown writing the same sample: every font picker shows the store's one list of fonts
    (fontChoices: in English only the fonts that write English letters). The first choice ("", when `first` names it) is the
    usual one. text: a picker for the store's body text, so no title-only fonts. */
export function FontGrid({ lang, value, onChange, first, firstFamily, text }: { lang: Lang; value?: HeroFont; onChange: (k: HeroFont | undefined) => void; first?: string; firstFamily?: string; text?: boolean }) {
  const t = dc[lang];
  const pp = popT[lang];
  const choices: { key: HeroFont; name: string; arOnly?: boolean }[] = [
    ...(first !== undefined ? [{ key: "" as HeroFont, name: first }] : []),
    /* with a first choice of its own (the small line's "Thin and slanted (default)"), that one is the default here: the store
       font's own "(default)" is left off, so only one is called default (designer notes) */
    ...fontChoices(lang, value, text).map((f) => ({ key: f.key, name: first !== undefined ? f.name[lang].replace(/\s*\((default|الافتراضي)\)/, "") : f.name[lang], arOnly: lang === "en" && !f.latin })),
  ];
  return (
    <div className="grid grid-cols-2 gap-2">
      {choices.map(({ key: k, name, arOnly }) => {
        const on = (value ?? "") === k;
        return (
          <button key={k || "same"} type="button" onClick={() => onChange(k || undefined)} aria-pressed={on} className={`rounded-xl border px-3 py-2.5 text-start transition ${on ? "border-ink bg-ink text-onink [&_.text-muted]:!text-onink/80" : "border-fg/15 hover:bg-soft"}`}>
            <span className="block text-base font-bold leading-snug [overflow-wrap:anywhere]" style={{ fontFamily: k === "" && firstFamily ? firstFamily : heroTitleFamily(k) }}>{t.options.fontSample}</span>
            <span className="mt-1 block text-[11px] font-semibold text-muted">{name}</span>
            {/* picked before (in Arabic): English text falls back to the usual font, so say it */}
            {arOnly && <span className="mt-0.5 block text-[11px] text-muted">{pp.fontArOnly}</span>}
          </button>
        );
      })}
    </div>
  );
}
export const Bad = ({ show, text }: { show: boolean; text: string }) => (show ? <p role="alert" className="mt-1.5 text-xs text-rose-600">{text}</p> : null);

/* ------------------------------------------------------------------ */
/*  One picture the merchant uploads (shrunk, kept with the store)     */
/* ------------------------------------------------------------------ */

export function PhotoPicker({ lang, value, onChange, max = 1200 }: { lang: Lang; value: string; onChange: (v: string) => void; max?: number }) {
  const t = dc[lang].form;
  const [bad, setBad] = useState<PicNote>(null);
  /* the chosen photo, waiting to be cut; what there was before, for Cancel */
  const [pending, setPending] = useState("");
  const before = useRef("");
  /* reads the chosen photo; what it gives back opens the cropper */
  const pick = async (file: File) => {
    const { url, note } = await readPicture(file, lang, { max });
    setBad(note);
    if (!url) return;
    return () => {
      before.current = value;
      setPending(url);
    };
  };
  if (pending) return <div className="space-y-2"><PicNoteLine note={bad} /><ImageCropper lang={lang} src={pending} shapes={["original", "square", "tall", "wide"]} out={max} type="image/jpeg" onLive={onChange} onCancel={() => { setPending(""); /* the picture was not taken: its warning goes with it */ setBad(null); onChange(before.current); }} onDone={(url) => { setPending(""); onChange(url); }} /></div>;
  return (
    <div className="space-y-2">
      <PictureDrop lang={lang} compact accept={PICTURE_ACCEPT} value={value} label={t.pic} onFile={pick} onRemove={() => { setBad(null); onChange(""); }} />
      <PicNoteLine note={bad} />
    </div>
  );
}
