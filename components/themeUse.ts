/* Putting a theme on the store from a page of the theme store: "Use it now" at the end of the checkout (ThemeStore.tsx)
   and "Use this theme" in My themes (MyThemes.tsx) do the same thing, with the same Undo. */
import type { Lang } from "./content";
import { THEME_NOT_BOUGHT } from "./serverSync";
import { applyTheme, customizeTheme, DEFAULT_THEME_ID, designGoesToDraft, findTheme, isFreeTheme, isOwnMade, unboughtBase, unboughtIn, type CustomTheme, type ThemeInfo, type ThemeState } from "./themes";
import { offerUndo, snapshot, storageUndo } from "./undo";

/* what a change in My themes can write: the themes he has (seen-themes) and the store design (seen-storefront), or the
   designer's draft while the store is not live yet (themes.ts designGoesToDraft) */
const STORED = ["seen-themes", "seen-storefront", "seen-design-draft"];
/* the undo note at the bottom (UndoToast.tsx) */
const undoWords: Record<Lang, Record<"used" | "deleted" | "reset" | "copied" | "saved" | "renamed", (n: string) => string>> = {
  en: {
    used: (n) => `Theme in use: ${n}`,
    deleted: (n) => `Theme deleted: ${n}`,
    reset: (n) => `Theme reset to its original design: ${n}`,
    copied: (n) => `Copy added: ${n}`,
    saved: (n) => `Design saved as a theme: ${n}`,
    renamed: (n) => `Theme renamed: ${n}`,
  },
  ar: {
    used: (n) => `صار الثيم المستخدم: ${n}`,
    deleted: (n) => `حُذف الثيم: ${n}`,
    reset: (n) => `عاد الثيم إلى تصميمه الأصلي: ${n}`,
    copied: (n) => `أُضيفت نسخة: ${n}`,
    saved: (n) => `حُفظ التصميم كثيم: ${n}`,
    renamed: (n) => `تغيّر اسم الثيم: ${n}`,
  },
};

/** The undos of both pages: a page drops them when it closes (dropUndos), since only it can show its themes again */
export const THEME_UNDOS = "themes";

/** Runs a change of his themes with an Undo that puts his themes and the store design back as they were, unless one of
    them changed since (the designer, another tab). `name`: the theme's name in each language, for the note. `then`: the
    page shows its themes again after the undo. */
export function undoableTheme<T>(run: () => T, kind: keyof (typeof undoWords)["en"], name: (l: Lang) => string, then: () => void): T {
  const before = snapshot(STORED);
  const out = run();
  const undo = storageUndo(before, snapshot(STORED), then);
  /* an undo that would put a paid theme he has not bought back on the store is refused by the same rule as any change
     (themes.ts unboughtIn): it says "changed", not an error, and the store stays as it is */
  if (undo) offerUndo({ scope: THEME_UNDOS, label: (l) => undoWords[l][kind](name(l)), undo: () => (unboughtIn(before["seen-themes"]) ? false : undo()) });
  return out;
}

/** A paid theme he has not bought (or his copy of one) can't go on the store: true, nothing changes, and the page says so
    with a way to buy it (SaveNotice.tsx) */
export function heldTheme(t: ThemeInfo): boolean {
  const id = unboughtBase(t.id);
  if (!id) return false;
  window.dispatchEvent(new CustomEvent(THEME_NOT_BOUGHT, { detail: id }));
  return true;
}

/** His version of a free or bought theme (the one "Customize" makes, or kept when he left a theme he had changed): it is what
    goes on the store when he uses that theme again (themes.ts applyTheme) */
export const versionOf = (t: ThemeInfo, s: ThemeState): CustomTheme | undefined => (t.custom ? undefined : s.custom.find((c) => c.from === t.id && !isOwnMade(c)));

/** Whether this card's own design is the one in use. Bastah's default design is, until he picks another theme (or when the
    one he picked is gone). */
export const isActive = (t: ThemeInfo, s: ThemeState): boolean => s.active === t.id || (t.id === DEFAULT_THEME_ID && !s.custom.some((c) => c.id === s.active) && !findTheme(s.active));

/** Whether the store's design now is this theme, or his version of it */
export const inUse = (t: ThemeInfo, s: ThemeState): boolean => isActive(t, s) || (!!s.active && versionOf(t, s)?.id === s.active);

/** "Customize", before the designer opens. A theme in use (or his version of it) stays exactly as it is: no copy, no reset,
    "open". Another one goes on the store first, with an Undo: a theme from the theme store as his version of it, the others as
    they are. The page asks him before that. */
export function customizeOn(t: ThemeInfo, s: ThemeState, lang: Lang, then: () => void): "open" | "applied" | "failed" | "held" {
  if (heldTheme(t)) return "held";
  if (inUse(t, s)) return "open";
  const fromStore = !t.custom && !isFreeTheme(t.id) && s.owned.some((o) => o.id === t.id);
  const ok = undoableTheme(() => (fromStore ? customizeTheme(t, lang) === "ok" : applyTheme(t, lang)), "used", (l) => t.name[l], then);
  return ok ? "applied" : "failed";
}

/** Puts a theme on the store. "appliedDraft": the store is not live yet, so it went to the designer's draft, and the page
    says so (testing BUILD-008). "held": a paid theme he has not bought (heldTheme). */
export function putThemeOn(t: ThemeInfo, lang: Lang, then: () => void): "applied" | "appliedDraft" | "failed" | "held" {
  if (heldTheme(t)) return "held";
  if (!undoableTheme(() => applyTheme(t, lang), "used", (l) => t.name[l], then)) return "failed";
  return designGoesToDraft() ? "appliedDraft" : "applied";
}
