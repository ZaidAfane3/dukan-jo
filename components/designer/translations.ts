import { createContext } from "react";
import { defaultConfig, newBanners, newChips, newCollection, newContact, newNewsletter, newPerks, newRibbon, newSlides, newTextSection, newTiles, type Bi, type StorefrontConfig } from "../storefront/config";
import { loadTemplate } from "../storefront/storage";
import { findTheme } from "../themes";
import type { Lang } from "../Prefs";
import type { Draft, Update } from "./panels";

/* Every word of the store is written twice, in English and in Arabic, and the designer edits the one of the language it is in.
   These find the texts written in one language only, so the designer can say the other one still shows the old words: the ones
   changed since the designer opened, and the ones changed before (one language is his own words, the other still the sample
   words the store started with, or empty). Nothing new is saved for it. */

type Text = { key: string; text: Bi };
type Texts = Map<string, Text>;
/* the sample words of each kind of text, in each language */
export type Samples = Map<string, Record<Lang, Set<string>>>;

/* {en, ar} (one of them may still be missing, as a text that was only just written) */
const isBi = (v: unknown): v is Partial<Bi> => {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const keys = Object.keys(v);
  return keys.length > 0 && keys.every((k) => (k === "en" || k === "ar") && typeof (v as Record<string, unknown>)[k] === "string");
};

/* `path`: where this text is, items of a list found by their own name where they have one (so moving one is not taken for a
   change); `key`: what kind of text it is (the hero's title, a footer link...), the same in every store and every theme */
function walk(v: unknown, path: string, key: string, out: Texts) {
  if (isBi(v)) {
    out.set(path, { key, text: { en: v.en ?? "", ar: v.ar ?? "" } });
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

/** The sample words of Bastah's design (and the starter template), of the themes given (with and without sample products),
 *  of every new block, and of any other design given (`more`) */
export function startingWords(themeIds: (string | null | undefined)[], more: unknown[] = []): Samples {
  const configs: unknown[] = [defaultConfig, loadTemplate(), ...more];
  /* the Store perks block's samples hold the words of a perk added to it too (newPerk) */
  configs.push({ sections: [newPerks("x"), newTextSection("x"), newCollection("x"), newSlides("x"), newTiles("x"), newBanners("x"), newRibbon("x"), newChips("x"), newNewsletter("x"), newContact("x")] });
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
   words change in any way (he writes them, another theme is put on), the tag no longer holds. */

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
    the texts ("place|lang") he started writing while they were tagged, since the designer opened: the rest of his typing there
    is the translation, and tags nothing in return. */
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

/** The words of the boxes in this language that carry the tag now (a box shows it when its words are one of these) */
export function needsWords(config: StorefrontConfig, lang: Lang): Set<string> {
  const out = new Set<string>();
  const places = config.needsLang?.[lang];
  if (!places?.length) return out;
  const texts = storeTexts(config);
  for (const tag of places) {
    const p = placeOfTag(tag);
    const w = texts.get(p)?.text[lang];
    if (w?.trim() && tag === tagOf(p, w)) out.add(w);
  }
  return out;
}
/* given by the designer around its panels; the boxes' character count shows the tag (panels.tsx CharCount) */
export const NeedsWords = createContext<Set<string>>(new Set());
export const NEEDS_WORDS = {
  en: { tag: "Needs English", why: "You changed the Arabic of this text. The English keeps its old words until you write it again." },
  ar: { tag: "يحتاج ترجمة", why: "غيّرت هذا النص بالإنجليزية. يبقى النص العربي بكلماته القديمة حتى تكتبه من جديد." },
};

const arCount = (n: number) => (n === 1 ? "نصًا واحدًا" : n === 2 ? "نصّين" : `${n} من النصوص`);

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
    /* his store is in Arabic only (English off: components/storeEnglish.ts), and the designer is in English. (Only shown in
       English: in Arabic he writes the texts his customers read.) */
    arabicOnly: "Your store is in Arabic only: the preview shows it as your customers see it, and the boxes here change its Arabic texts. To write English texts too, turn on English in Store identity.",
  },
  ar: {
    here: (n: number) => `متجرك بلغتين. عدّلت ${arCount(n)} بالعربية فقط، فالزوار الذين يتصفحون متجرك بالإنجليزية سيرون النص القديم.`,
    there: (n: number) => `متجرك بلغتين. عدّلت ${arCount(n)} بالإنجليزية فقط، ف${n === 1 ? "اكتبه" : n === 2 ? "اكتبهما" : "اكتبها"} هنا بالعربية أيضًا ليراه الزوار بالعربية.`,
    go: "افتح النسخة الإنجليزية",
    ignore: "تجاهل",
    nowIn: "المصمّم الآن بالعربية لتكتب النصوص بها. لم يضِع شيء من تعديلاتك.",
    back: "Back to English",
    menu: "English",
  },
};

/* ---------------- An Arabic-only store in the English designer (owner, 17 Dec 2026, decision #10) ----------------
   His customers read only the Arabic (components/storeEnglish.ts). So the preview shows the store in Arabic, as they see it,
   and the side panel's boxes, under their English names, show and write its Arabic texts. The panels are given the design with
   each text's two languages swapped (the English box holds the Arabic words), and what they change is swapped back before it
   goes into the draft. Nothing is stored for it: with his English on, the designer is as before. */

const swapBi = (b: Partial<Bi>): Partial<Bi> => {
  const o: Partial<Bi> = {};
  if (b.ar !== undefined) o.en = b.ar;
  if (b.en !== undefined) o.ar = b.en;
  return o;
};
/* each part of the design and the swapped part the panels get (the same one while it does not change), and back */
const swappedOf = new WeakMap<object, unknown>();
const realOfSwapped = new WeakMap<object, unknown>();
function swapped(v: unknown): unknown {
  if (!v || typeof v !== "object") return v;
  if (swappedOf.has(v)) return swappedOf.get(v);
  let out: unknown = v;
  if (isBi(v)) out = swapBi(v);
  else if (Array.isArray(v)) {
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
  if (isBi(v)) out.add(textKey(v));
  else if (Array.isArray(v)) v.forEach((x) => textsIn(x, out));
  else if (v && typeof v === "object") Object.values(v).forEach((x) => textsIn(x, out));
}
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
    /* a copy of a text the boxes showed (a block or a link copied): its languages go back */
    if (shown.has(textKey(v))) return swapBi(v);
    if (isBi(was)) {
      /* both languages changed at once: written from the store's own words (a link named after its page, words put back),
         not typed in a box; one language changed: typed */
      const en = (v.en ?? "") !== (was.en ?? "");
      const ar = (v.ar ?? "") !== (was.ar ?? "");
      return en && ar ? v : swapBi(v);
    }
    /* a new text: typed in one box (one language written), or a new block's words (both, or none) */
    return !(v.en ?? "").trim() !== !(v.ar ?? "").trim() ? swapBi(v) : v;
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
