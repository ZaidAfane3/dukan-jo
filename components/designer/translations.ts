import { createContext, useContext } from "react";
import { defaultConfig, newBanners, newChips, newCollection, newContact, newNewsletter, newPerks, newRibbon, newSlides, newTextSection, newTiles, type Bi, type StorefrontConfig } from "../storefront/config";
import { loadTemplate } from "../storefront/storage";
import { findTheme } from "../themes";
import { sampleTexts as readyTexts } from "./copy";
import type { Lang } from "../Prefs";
import type { Draft, Update } from "./panelParts";

/* Every word of the store is written twice, in English and in Arabic, and the designer edits the one of the language it is in.
   These find the texts written in one language only, so the designer can say the other one still shows the old words: the ones
   changed since the designer opened, and the ones changed before (one language is his own words, the other still the sample
   words the store started with, or empty). Nothing new is saved for it. */

/* `obj`: the text itself, as it is in the design (its box is told by it: needsTexts) */
type Text = { key: string; text: Bi; obj: object };
type Texts = Map<string, Text>;
/* the sample words of each kind of text, in each language */
export type Samples = Map<string, Record<Lang, Set<string>>>;

/* What "a text" is, for everything here (the counts, the tags, the Arabic boxes): an object with its words in English and Arabic,
   {en, ar}, one of them maybe still missing (a text only just written). A text can hold more than its words: a header link is
   its words with where it leads, its colour and its dropdown (config.ts NavLink). Only its en and ar are its words; the rest is
   walked like any other part of the design (a dropdown has texts of its own). */
const isBi = (v: unknown): v is Partial<Bi> => {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const o = v as Record<string, unknown>;
  if (typeof o.en === "string" && typeof o.ar === "string") return true;
  const keys = Object.keys(o);
  return keys.length > 0 && keys.every((k) => (k === "en" || k === "ar") && typeof o[k] === "string");
};
/* the parts of a text that are not its words (a header link's to, color, menu) */
const restOf = (v: object) => Object.entries(v).filter(([k]) => k !== "en" && k !== "ar");

/* `path`: where this text is, items of a list found by their own name where they have one (so moving one is not taken for a
   change); `key`: what kind of text it is (the hero's title, a footer link...), the same in every store and every theme */
function walk(v: unknown, path: string, key: string, out: Texts) {
  if (isBi(v)) {
    out.set(path, { key, text: { en: v.en ?? "", ar: v.ar ?? "" }, obj: v });
    for (const [k, x] of restOf(v)) walk(x, `${path}.${k}`, `${key}.${k}`, out);
    return;
  }
  if (Array.isArray(v))
    v.forEach((x, i) => {
      const o = x && typeof x === "object" ? (x as { id?: unknown; key?: unknown; type?: unknown }) : {};
      const name = typeof o.id === "string" || typeof o.id === "number" ? `#${o.id}` : typeof o.key === "string" ? `#${o.key}` : String(i);
      walk(x, `${path}[${name}]`, `${key}[${typeof o.type === "string" ? o.type : ""}]`, out);
    });
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, path ? `${path}.${k}` : k, key ? `${key}.${k}` : k, out);
}

export function storeTexts(config: unknown): Texts {
  const out: Texts = new Map();
  walk(config, "", "", out);
  return out;
}

/** The sample words of the designs the store can have started from (Bastah's, its theme's, a new block's) */
export function sampleTexts(configs: unknown[]): Samples {
  const out: Samples = new Map();
  for (const c of configs)
    storeTexts(c).forEach(({ key, text }) => {
      const s = out.get(key) ?? { en: new Set<string>(), ar: new Set<string>() };
      s.en.add(text.en);
      s.ar.add(text.ar);
      out.set(key, s);
    });
  return out;
}

/** The store's texts as they are now: where the count of changes since the designer opened starts from */
export const textsNow = (config: unknown) => new Map(Array.from(storeTexts(config), ([path, t]) => [path, t.text] as const));

/* every new block, with its sample words (the Store perks block's hold the words of a perk added to it too: newPerk) */
const newBlocks = () => ({ sections: [newPerks("x"), newTextSection("x"), newCollection("x"), newSlides("x"), newTiles("x"), newBanners("x"), newRibbon("x"), newChips("x"), newNewsletter("x"), newContact("x")] });

/** The sample words of Bastah's design (and the starter template), of the themes given (with and without sample products),
 *  of every new block, and of any other design given (`more`) */
export function startingWords(themeIds: (string | null | undefined)[], more: unknown[] = []): Samples {
  const configs: unknown[] = [defaultConfig, loadTemplate(), ...more, newBlocks()];
  for (const id of themeIds.filter((x, i) => themeIds.indexOf(x) === i)) {
    const t = id ? findTheme(id) : null;
    if (!t) continue;
    for (const lang of ["en", "ar"] as const)
      for (const samples of [true, false])
        try {
          configs.push(t.build(lang, { samples }));
        } catch {
          /* a theme that cannot be built here just gives no sample words */
        }
  }
  return sampleTexts(configs);
}

/**
 * How many texts are written in English only and in Arabic only. `start` is the store's texts when the designer opened (a text
 * added since, as a new block, joins it the first time it is seen, as empty if only one language is written yet).
 * A language is his own words when he changed it since the designer opened, or when it is not one of the sample words of that
 * kind of text (and not empty). A text whose one language is his own and the other is not counts once.
 */
export function oneSided(start: Map<string, Bi>, samples: Samples, config: unknown): Record<Lang, number> {
  const n = { en: 0, ar: 0 };
  storeTexts(config).forEach(({ key, text: now }, path) => {
    let was = start.get(path);
    if (!was) {
      was = !now.en.trim() !== !now.ar.trim() ? { en: "", ar: "" } : now;
      start.set(path, was);
    }
    const s = samples.get(key);
    const own = (l: Lang) => {
      if (now[l] !== was[l]) return true;
      if (!now[l].trim()) return false;
      /* a kind of text no design has: his own words only when the other language is empty */
      return s ? !s[l].has(now[l]) : !now[l === "en" ? "ar" : "en"].trim();
    };
    const en = own("en");
    const ar = own("ar");
    if (en && !ar) n.en++;
    if (ar && !en) n.ar++;
  });
  return n;
}

/* ---------------- «يحتاج ترجمة» / "Needs English" (owner, 17 Dec 2026, decisions #11 and #66) ----------------
   When one language of a text changes and the other one was written, the other one keeps its words (never emptied) and its box
   gets a tag until he writes in it. Kept with the design (config.needsLang) so the tag is still there after Save, on another
   day; undo takes it back with the change. Each tag is the text's place and a fingerprint of the tagged words: once those
   words change in any way (he writes them, another theme is put on), the tag no longer holds. A box shows the tag when it is
   the box of that text (needsTexts), never because another text has the same words. */

/* a short fingerprint of some words (FNV-1a) */
const fingerprint = (s: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
};
const tagOf = (place: string, words: string) => `${place}~${fingerprint(words)}`;
const placeOfTag = (tag: string) => (tag.includes("~") ? tag.slice(0, tag.lastIndexOf("~")) : tag);

/** The design after a change, with its tags brought up to date: `before` is the design the change was made on. `answered`:
    the texts ("place|lang") he started writing while they were tagged, in the typing going on now: the rest of that typing is
    the translation, and tags nothing in return. The designer empties it when that typing ends (another box, a click), so a
    later change of the same text tags the other language again. */
export function markNeeds(before: StorefrontConfig, after: StorefrontConfig, answered: Set<string> = new Set()): StorefrontConfig {
  if (before === after) return after;
  const was = storeTexts(before);
  const now = storeTexts(after);
  const need = { en: new Map<string, string>(), ar: new Map<string, string>() };
  for (const l of ["en", "ar"] as const) for (const tag of after.needsLang?.[l] ?? []) need[l].set(placeOfTag(tag), tag);
  now.forEach(({ text }, path) => {
    const old = was.get(path);
    if (!old) return;
    const en = old.text.en !== text.en;
    const ar = old.text.ar !== text.ar;
    /* written in this language: its tag goes (and what he types there next is the translation) */
    for (const [l, changed] of [["en", en], ["ar", ar]] as const) {
      if (!changed) continue;
      if (need[l].has(path)) answered.add(`${path}|${l}`);
      need[l].delete(path);
    }
    /* changed in one language only, the other one written: the other one is tagged (a new change of the other one starts
       over: what he writes here next answers it) */
    if (ar && !en && text.ar.trim() && text.en.trim() && !answered.has(`${path}|ar`)) {
      need.en.set(path, tagOf(path, text.en));
      answered.delete(`${path}|en`);
    }
    if (en && !ar && text.en.trim() && text.ar.trim() && !answered.has(`${path}|en`)) {
      need.ar.set(path, tagOf(path, text.ar));
      answered.delete(`${path}|ar`);
    }
  });
  /* a tag whose words are no longer there (the text gone, or its words changed) goes */
  const left = (l: Lang) => Array.from(need[l]).filter(([p, tag]) => { const t = now.get(p); return !!t && tag === tagOf(p, t.text[l]); }).map(([, tag]) => tag);
  const en = left("en");
  const ar = left("ar");
  const same = (l: Lang, list: string[]) => list.length === (after.needsLang?.[l]?.length ?? 0) && list.every((p, i) => after.needsLang?.[l]?.[i] === p);
  if (same("en", en) && same("ar", ar)) return after;
  const { needsLang: _old, ...rest } = after;
  return en.length || ar.length ? { ...rest, needsLang: { ...(en.length ? { en } : {}), ...(ar.length ? { ar } : {}) } } : (rest as StorefrontConfig);
}

/** The texts whose box in this language carries the tag now: the text at each tagged place, while its words are the tagged
    ones. A box is told by its own text (the object in the design), so a box with the same words elsewhere shows nothing. */
export function needsTexts(config: StorefrontConfig, lang: Lang): Set<object> {
  const out = new Set<object>();
  const places = config.needsLang?.[lang];
  if (!places?.length) return out;
  const texts = storeTexts(config);
  for (const tag of places) {
    const p = placeOfTag(tag);
    const t = texts.get(p);
    const w = t?.text[lang];
    if (t && w?.trim() && tag === tagOf(p, w)) out.add(t.obj);
  }
  return out;
}
/* given by the designer around its panels; the boxes' character count shows the tag (panelParts.tsx CharCount, given its text) */
export const NeedsTexts = createContext<Set<object>>(new Set());
export const NEEDS_WORDS = {
  en: { tag: "Needs English", why: "You changed the Arabic of this text. The English keeps its old words until you write it again." },
  ar: { tag: "يحتاج ترجمة", why: "غيّرت هذا النص بالإنجليزية. يبقى النص العربي بكلماته القديمة حتى تكتبه من جديد." },
};

const arTexts = (n: number) => (n === 1 ? "نصًا واحدًا" : n === 2 ? "نصّين" : `${n} من النصوص`);

export const TRANSLATE_WORDS = {
  en: {
    /* changed here, in the language the designer is in */
    here: (n: number) => `Your store has two languages. You changed ${n === 1 ? "1 text" : `${n} texts`} in English only, so visitors who read the store in Arabic will still see the old text.`,
    /* changed in the other language: they are written here too */
    there: (n: number) => `Your store has two languages. You changed ${n === 1 ? "1 text" : `${n} texts`} in Arabic only. Write ${n === 1 ? "it" : "them"} here in English too, so English visitors see ${n === 1 ? "it" : "them"}.`,
    go: "Open the Arabic version",
    ignore: "Ignore",
    /* said once the note's button put the designer in this language: what happened, and a way back in the language he left */
    nowIn: "The designer is now in English, to write the texts in English. Nothing you changed is lost.",
    back: "العودة إلى العربية",
    menu: "العربية",
    /* his store is in Arabic only (its Store language: components/storeEnglish.ts), and the designer is in English. (Only
       shown in the designer's other language: in the store's own he writes the texts his customers read.) */
    oneLang: "Your store is in Arabic only: the preview shows it as your customers see it, and the boxes here change its Arabic texts. To write English texts too, choose Arabic and English as the Store language in Store identity.",
  },
  ar: {
    here: (n: number) => `متجرك بلغتين. عدّلت ${arTexts(n)} بالعربية فقط، فالزوار الذين يتصفحون متجرك بالإنجليزية سيرون النص القديم.`,
    there: (n: number) => `متجرك بلغتين. عدّلت ${arTexts(n)} بالإنجليزية فقط، ف${n === 1 ? "اكتبه" : n === 2 ? "اكتبهما" : "اكتبها"} هنا بالعربية أيضًا ليراه الزوار بالعربية.`,
    go: "افتح النسخة الإنجليزية",
    ignore: "تجاهل",
    nowIn: "المصمّم الآن بالعربية لتكتب النصوص بها. لم يضِع شيء من تعديلاتك.",
    back: "Back to English",
    menu: "English",
    /* his store is in English only, and the designer is in Arabic (the mirror of the English note) */
    oneLang: "متجرك بالإنجليزية فقط: تعرضه المعاينة كما يراه عملاؤك، والخانات هنا تغيّر نصوصه الإنجليزية. لتكتب نصوصًا عربية أيضًا، اختر «العربية والإنجليزية» في «لغة المتجر» ضمن «هوية المتجر».",
  },
};

/* ---------------- An Arabic-only store in the English designer (owner, 17 Dec 2026, decision #10) ----------------
   "The language the boxes write" (TextLang): the designer's language, except here, where it is Arabic. Every box or window that
   writes or names the store's own words outside the design (a new page's title, the same-name check, a page's title in a link
   list) reads it from here, so none of them writes the English of a store that has none; a panel that writes such words into
   the design (a header link named after its page), or ready-made words (a Text block's sample), writes them through inView,
   in the boxes' terms like anything typed (a ready-made text written as it is is known by its words: unswapped, isReady).
   His customers read only the Arabic (components/storeEnglish.ts). So the preview shows the store in Arabic, as they see it,
   and the side panel's boxes, under their English names, show and write its Arabic texts. The panels are given the design with
   each text's two languages swapped (the English box holds the Arabic words), and what they change is swapped back before it
   goes into the draft. Nothing is stored for it: with his English on, the designer is as before. */

/* a text with its two languages swapped: only its words (a header link keeps where it leads, its colour, its dropdown) */
const swapBi = <T extends Partial<Bi>>(b: T): T => {
  const o = { ...b } as Partial<Bi> & Record<string, unknown>;
  delete o.en;
  delete o.ar;
  if (b.ar !== undefined) o.en = b.ar;
  if (b.en !== undefined) o.ar = b.en;
  return o as T;
};
/* each part of the design and the swapped part the panels get (the same one while it does not change), and back */
const swappedOf = new WeakMap<object, unknown>();
const realOfSwapped = new WeakMap<object, unknown>();
function swapped(v: unknown): unknown {
  if (!v || typeof v !== "object") return v;
  if (swappedOf.has(v)) return swappedOf.get(v);
  let out: unknown = v;
  if (isBi(v)) {
    /* its words swapped, and the texts in the rest of it (a header link's dropdown) swapped too */
    const o = swapBi(v) as Record<string, unknown>;
    for (const [k, x] of restOf(v)) o[k] = swapped(x);
    out = o;
  } else if (Array.isArray(v)) {
    const a = v.map(swapped);
    if (a.some((x, i) => x !== v[i])) out = a;
  } else {
    let changed = false;
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) {
      const y = swapped(x);
      if (y !== x) changed = true;
      o[k] = y;
    }
    if (changed) out = o;
  }
  swappedOf.set(v, out);
  if (out !== v) realOfSwapped.set(out as object, v);
  return out;
}
const textKey = (b: Partial<Bi>) => `${b.en ?? ""}\u0000${b.ar ?? ""}`;
function textsIn(v: unknown, out: Set<string>) {
  if (isBi(v)) {
    out.add(textKey(v));
    restOf(v).forEach(([, x]) => textsIn(x, out));
  } else if (Array.isArray(v)) v.forEach((x) => textsIn(x, out));
  else if (v && typeof v === "object") Object.values(v).forEach((x) => textsIn(x, out));
}
/* The ready-made texts the designer ships, each with its two languages (Bastah's design, every new block's words, the Text
   block's samples), by their words. A panel that writes one of them whole into a text writes the store's words as they are
   meant (English in en, Arabic in ar), not the boxes' terms: unswapped keeps it as it is, whether or not the panel went
   through inView first (inView's swapped words are not a ready-made text). Only texts with two different, written languages:
   an empty or one-language text is never taken for one. */
let readyKeys: Set<string> | null = null;
const isReady = (b: Partial<Bi>): boolean => {
  const en = (b.en ?? "").trim();
  const ar = (b.ar ?? "").trim();
  if (!en || !ar || en === ar) return false;
  if (!readyKeys) {
    readyKeys = new Set<string>();
    textsIn([defaultConfig, newBlocks(), readyTexts], readyKeys);
  }
  return readyKeys.has(textKey(b));
};
const itemName = (x: unknown) => {
  const o = x && typeof x === "object" ? (x as { id?: unknown; key?: unknown }) : {};
  return typeof o.id === "string" || typeof o.id === "number" ? `#${o.id}` : typeof o.key === "string" ? `#${o.key}` : null;
};
/* `v`: a part of what the panels made; `was`: the swapped part at its place before (a list's items found by their own name
   where they have one); `shown`: every text the boxes showed */
function unswapped(v: unknown, was: unknown, shown: Set<string>): unknown {
  if (!v || typeof v !== "object") return v;
  if (realOfSwapped.has(v)) return realOfSwapped.get(v);
  if (swappedOf.get(v) === v) return v;
  if (isBi(v)) {
    /* its words: are they the boxes' (swapped back) or the store's words as they are meant (kept)? Everything the panels
       write is in the boxes' terms: what he types, what a panel writes from the store's own words (a link named after its
       page) and the ready-made words a button writes (the Text block's samples), the last two through inView
       (useTextLang + inView). And a ready-made text written whole without it is still known by its words (isReady) and
       kept, so a new button that forgets inView cannot write the English sample into an Arabic-only store's Arabic. So a
       text that was there before goes back unless it is now a ready-made text; nothing is guessed from how many of its
       languages changed. */
    const back = (() => {
      /* a copy of a text the boxes showed (a block or a link copied): its languages go back */
      if (shown.has(textKey(v))) return true;
      /* ready-made words written whole (a Text block's sample): already the store's words, kept */
      if (isReady(v)) return false;
      if (isBi(was)) return true;
      /* a new text: typed in one box (one language written), or a new block's words (both, or none) */
      return !(v.en ?? "").trim() !== !(v.ar ?? "").trim();
    })();
    const rest = restOf(v);
    if (!back && !rest.length) return v;
    const o = (back ? swapBi(v) : { ...v }) as Record<string, unknown>;
    /* the rest of it (a header link's dropdown) is put back like any other part */
    const w = was && typeof was === "object" && !Array.isArray(was) ? (was as Record<string, unknown>) : {};
    for (const [k, x] of rest) o[k] = unswapped(x, w[k], shown);
    return o;
  }
  if (Array.isArray(v)) {
    const old = Array.isArray(was) ? was : [];
    const named = new Map<string, unknown>();
    old.forEach((x) => {
      const n = itemName(x);
      if (n !== null) named.set(n, x);
    });
    return v.map((x, i) => {
      const n = itemName(x);
      return unswapped(x, n !== null ? named.get(n) : old[i], shown);
    });
  }
  const w = was && typeof was === "object" && !Array.isArray(was) ? (was as Record<string, unknown>) : {};
  const o: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v)) o[k] = unswapped(x, w[k], shown);
  return o;
}

/* the store's description is two fields, not a text with two languages: swapped too */
/** The language the boxes write (given by the designer around its panels and windows; none: the designer's own) */
export const TextLang = createContext<Lang | null>(null);
/** The language the boxes write, in a box given the designer's language */
export const useTextLang = (lang: Lang): Lang => useContext(TextLang) ?? lang;
/** The store's own words (a page's title, in the store's languages) or ready-made words (a Text block's sample) as the panels
    see the design: each language in the box that shows it (`lang`: the designer's language, `textLang`: the language the
    boxes write, useTextLang). Every panel that writes whole two-language words into the design writes them through this, and
    arabicUpdate puts them back like typed words (unswapped; ready-made words written without it are known there too). */
export const inView = (words: Bi, lang: Lang, textLang: Lang): Bi =>
  lang === textLang ? { en: words.en, ar: words.ar } : { en: words.ar, ar: words.en };

const swapDescription = (id: Draft["identity"]): Draft["identity"] => ({ ...id, description: id.descriptionEn ?? "", descriptionEn: id.description });
const views = new WeakMap<Draft, Draft>();
/** The design as the panels see it while the English designer writes the Arabic texts */
export function arabicView(d: Draft): Draft {
  let v = views.get(d);
  if (!v) {
    v = { ...d, config: swapped(d.config) as Draft["config"], identity: swapDescription(d.identity) };
    views.set(d, v);
  }
  return v;
}
/** Changes made by the panels to `arabicView(d)` put back into `d` */
export function arabicUpdate(update: Update): Update {
  return (fn) =>
    update((d) => {
      const view = arabicView(d);
      const next = fn(view);
      if (next === view) return d;
      const shown = new Set<string>();
      textsIn(view.config, shown);
      return {
        ...next,
        config: next.config === view.config ? d.config : (unswapped(next.config, view.config, shown) as Draft["config"]),
        identity: next.identity === view.identity ? d.identity : swapDescription(next.identity),
      };
    });
}
