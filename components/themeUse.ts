/* Putting a theme on the store from a page of the theme store: "Use it now" at the end of the checkout (ThemeStore.tsx)
   and "Use this theme" in My themes (MyThemes.tsx) do the same thing, with the same Undo. */
import type { Lang } from "./content";
import { tellNote } from "./session";
import { designMine, putBackOp } from "./store/design";
import { kindNow, send, undone, versionNow, type Outcome } from "./store/memory";
import { applyTheme, customizedCopy, customizeTheme, DEFAULT_THEME_ID, designGoesToDraft, findTheme, isFreeTheme, loadThemeState, unboughtBase, type CustomTheme, type ThemeInfo, type ThemeState } from "./themes";
import { offerUndo } from "./undo";

export type NotDone = Exclude<Outcome, { result: "ok" }>;

/* what a change in My themes can change: his themes and the store design, or the designer's draft while the store is not live
   yet (themes.ts designGoesToDraft) */
const CHANGES = ["themes", "design", "draft"] as const;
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
    page takes away what it says of the change when the undo is pressed. */
export async function undoableTheme(run: () => Promise<Outcome>, kind: keyof (typeof undoWords)["en"], name: (l: Lang) => string, then: () => void): Promise<Outcome> {
  const [design, draft, themes, before] = [kindNow("design"), kindNow("draft"), kindNow("themes"), CHANGES.map(versionNow)];
  const r = await run();
  const left = Object.fromEntries(CHANGES.flatMap((k, i) => (versionNow(k) === before[i] ? [] : [[k, versionNow(k)]]))) as { themes?: string; design?: string; draft?: string };
  if (r.result === "ok" && design && draft && themes && left.themes) {
    const op = putBackOp({ design, draft, themes }, { ...left, themes: left.themes });
    offerUndo({
      scope: THEME_UNDOS,
      label: (l) => undoWords[l][kind](name(l)),
      undo: async () => {
        then();
        return undone(await send([op], { mine: designMine(op) }));
      },
    });
  }
  return r;
}

/** A paid theme he has not bought (or his copy of one) can't go on the store: true, nothing changes, and the page says so
    with a way to buy it (SaveNotice.tsx) */
export function heldTheme(t: ThemeInfo): boolean {
  const id = unboughtBase(t.id);
  if (id) tellNote("theme-not-bought", { theme: id });
  return !!id;
}

/** The same said by the server: true when that is why it was not kept */
export function heldByServer(r: NotDone): boolean {
  const held = r.result === "refused" && r.code === "theme-not-bought";
  if (held) tellNote("theme-not-bought", { theme: String(r.said?.theme ?? "") });
  return held;
}

/** His version of a free or bought theme (the one "Customize" makes, or kept when he left a theme he had changed): it is what
    goes on the store when he uses that theme again (themes.ts applyTheme) */
export const versionOf = (t: ThemeInfo, s: ThemeState): CustomTheme | undefined => (t.custom ? undefined : customizedCopy(t.id, s));

/** Whether this card's own design is the one in use. Bastah's default design is, until he picks another theme (or when the
    one he picked is gone). */
export const isActive = (t: ThemeInfo, s: ThemeState): boolean => s.active === t.id || (t.id === DEFAULT_THEME_ID && !s.custom.some((c) => c.id === s.active) && !findTheme(s.active));

/** Whether the store's design now is this theme, or his version of it: "Customize" opens the designer on it just as it is */
export const inUse = (t: ThemeInfo, s: ThemeState): boolean => isActive(t, s) || (!!s.active && versionOf(t, s)?.id === s.active);

/** "Customize" of a theme not in use, before the designer opens: it goes on the store first, with an Undo: a theme from the
    theme store as his version of it, the others as they are. The page asks him before that. */
export function customizeOn(t: ThemeInfo, lang: Lang, then: () => void): Promise<Outcome> {
  const fromStore = !t.custom && !isFreeTheme(t.id) && loadThemeState().owned.some((o) => o.id === t.id);
  return undoableTheme(() => (fromStore ? customizeTheme(t, lang) : applyTheme(t, lang)), "used", (l) => t.name[l], then);
}

/** Puts a theme on the store. "appliedDraft": the store is not live yet, so it went to the designer's draft, and the page
    says so (testing BUILD-008). "held": a paid theme he has not bought (heldTheme). */
export async function putThemeOn(t: ThemeInfo, lang: Lang, then: () => void): Promise<"applied" | "appliedDraft" | "held" | NotDone> {
  if (heldTheme(t)) return "held";
  const toDraft = designGoesToDraft();
  const r = await undoableTheme(() => applyTheme(t, lang), "used", (l) => t.name[l], then);
  if (r.result !== "ok") return heldByServer(r) ? "held" : r;
  return toDraft ? "appliedDraft" : "applied";
}
