/* His unsaved changes to the store's info pages, kept apart from the pages themselves: the designer's draft keeps these
   (components/designer/Designer.tsx), never a whole copy of the list, and puts them on top of the pages saved now. Plain
   functions only (no screen), so the store's design code (storefront/storage.ts) uses the same ones as the designer: a
   design put in the draft from elsewhere (a theme used in My themes) is led to his unsaved pages too, never only to the
   saved ones. InfoPages.tsx gives them on as before. */

import type { InfoPage } from "./InfoPages";
import { sanitizePages } from "./safeDesign";

/** His changes to the pages, kept apart from the pages themselves (the designer's draft keeps these, never a whole copy
    of the list, so pages added or changed on the Info pages dashboard since are not undone by its Save): pages he changed
    or made (`put`), the ids of the ones he deleted (`gone`), and each changed page as it was before he changed it
    (`was`), so only what he changed in it is put on the saved page (an older draft has no `was`) */
export type PageChanges = { put: InfoPage[]; gone: number[]; was?: InfoPage[] };

/** What `list` changed against `base`, the pages it was made from. `deletes` false: a page missing from `list` is not
    counted as deleted (when the pages it was made from are not known, a page added since must not be taken away) */
export function pageChanges(list: InfoPage[], base: InfoPage[], deletes = true): PageChanges {
  const was = new Map(base.map((p) => [p.id, p]));
  const ids = new Set(list.map((p) => p.id));
  const put = list.filter((p) => !was.has(p.id) || JSON.stringify(was.get(p.id)) !== JSON.stringify(p));
  return {
    put,
    gone: deletes ? base.filter((p) => !ids.has(p.id)).map((p) => p.id) : [],
    was: put.flatMap((p) => was.get(p.id) ?? []),
  };
}

/* The parts of a page compared one by one. The title, the text and the formatted text are compared per language (an
   Arabic edit here and an English edit on the Info pages dashboard both stay), and a text and its formatted text are the
   same words, so they go together. Every other field is a part of its own. */
const LANGS = ["en", "ar"] as const;
const BY_LANG = ["title", "content", "rich"];
const PAGE_PARTS: string[][][] = LANGS.flatMap((l) => [[["title", l]], [["content", l], ["rich", l]]]);
const partsOf = (keys: Iterable<string>): string[][][] => [...PAGE_PARTS, ...[...keys].filter((k) => !BY_LANG.includes(k)).map((k) => [[k]])];
const at = (o: Record<string, unknown>, path: string[]): unknown => {
  const v = o[path[0]];
  if (path.length === 1) return v;
  return v && typeof v === "object" ? (v as Record<string, unknown>)[path[1]] : undefined;
};
function setAt(o: Record<string, unknown>, path: string[], v: unknown) {
  if (path.length === 1) {
    if (v === undefined) delete o[path[0]];
    else o[path[0]] = v;
    return;
  }
  const inner = { ...((o[path[0]] && typeof o[path[0]] === "object" ? o[path[0]] : {}) as Record<string, unknown>) };
  if (v === undefined) delete inner[path[1]];
  else inner[path[1]] = v;
  /* formatted text in neither language is no formatted text */
  if (path[0] === "rich" && !Object.keys(inner).length) delete o[path[0]];
  else o[path[0]] = inner;
}

/* His page on top of the saved one: his value only where he changed it (it differs from the page he started from), the
   saved value everywhere else, so what was changed on the Info pages dashboard since (the other language, formatting,
   the hidden switch) stays */
function mergePage(saved: InfoPage, his: InfoPage, from: InfoPage): InfoPage {
  const s = saved as unknown as Record<string, unknown>, h = his as unknown as Record<string, unknown>, f = from as unknown as Record<string, unknown>;
  const out: Record<string, unknown> = { ...s };
  for (const part of partsOf(new Set([...Object.keys(s), ...Object.keys(h), ...Object.keys(f)]))) {
    if (!part.some((x) => JSON.stringify(at(h, x)) !== JSON.stringify(at(f, x)))) continue;
    for (const x of part) setAt(out, x, at(h, x));
  }
  return { ...(out as unknown as InfoPage), id: saved.id };
}

/** The pages with his changes on top: a new page first, as a new page is added. A page he changed that is no longer saved
    (deleted on the Info pages dashboard since) stays deleted: only a page he made himself comes in new. */
export function withPageChanges(pages: InfoPage[], c: PageChanges): InfoPage[] {
  const put = new Map(c.put.map((p) => [p.id, p]));
  const was = new Map((c.was ?? []).map((p) => [p.id, p]));
  const gone = new Set(c.gone);
  const ids = new Set(pages.map((p) => p.id));
  const mine = (p: InfoPage): InfoPage => {
    const his = put.get(p.id);
    if (!his) return p;
    const from = was.get(p.id);
    return from ? mergePage(p, his, from) : his;
  };
  return [...c.put.filter((p) => !ids.has(p.id) && !was.has(p.id)), ...pages.filter((p) => !gone.has(p.id)).map(mine)];
}

/** The page changes a kept draft holds (`left`: the draft as stored), checked like the saved pages (safeDesign.ts), or null
    when it holds none. An older draft kept the whole list (`pages`): the pages in it that differ from `saved` count as his
    changes, and none as deleted (a page added since it was kept stays). */
export function keptPageChanges(left: { pages?: unknown; pageChanges?: unknown }, saved: InfoPage[]): PageChanges | null {
  const c = left.pageChanges as { put?: unknown; gone?: unknown; was?: unknown } | undefined;
  if (c && typeof c === "object") {
    return {
      put: (sanitizePages(c.put) ?? []) as InfoPage[],
      gone: Array.isArray(c.gone) ? c.gone.filter((n): n is number => typeof n === "number" && Number.isFinite(n)) : [],
      /* an older draft has none: his changed pages go on whole, as they did */
      ...(Array.isArray(c.was) ? { was: (sanitizePages(c.was) ?? []) as InfoPage[] } : {}),
    };
  }
  return Array.isArray(left.pages) ? pageChanges((sanitizePages(left.pages) ?? []) as InfoPage[], saved, false) : null;
}
