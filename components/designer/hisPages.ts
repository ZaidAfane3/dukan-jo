import type { InfoPage } from "../InfoPages";
import { loadSaved as loadSavedPages } from "../infoPagesStore";
import { keptPageChanges, pageChanges, withPageChanges, type PageChanges } from "../pageChanges";

/* His pages in the draft are the saved pages with his changes on top. The saved pages they were made from are remembered
   by the list (so Undo and Redo keep theirs): what he changed is told from what the Info pages dashboard changed since,
   and only his changes are kept and saved, on top of the pages saved then (a page added or changed there since stays). */

export const pagesFrom = new WeakMap<InfoPage[], InfoPage[]>();

type WithPages = { pages?: InfoPage[] };

/** The draft without its unsaved pages (they were just saved, or he is leaving them) */
export function withoutPages<D extends WithPages>(d: D): D {
  if (!d.pages) return d;
  const { pages: _gone, ...rest } = d;
  return rest as D;
}
/** A list of his pages made from the draft `d`'s (or from the saved pages, when it has none yet) */
export function pagesMade(d: WithPages, list: InfoPage[]): InfoPage[] {
  pagesFrom.set(list, (d.pages && pagesFrom.get(d.pages)) || loadSavedPages());
  return list;
}
/** His changes in a list of his pages (the pages it was made from not known: no page counts as deleted, so a page added
    since is never taken away) */
export function changesOf(pages: InfoPage[]): PageChanges {
  const from = pagesFrom.get(pages);
  return from ? pageChanges(pages, from) : pageChanges(pages, loadSavedPages(), false);
}
/** His pages on top of the pages saved now (for the preview) */
export const pagesNow = (pages: InfoPage[]): InfoPage[] => withPageChanges(loadSavedPages(), changesOf(pages));

/* these changes on top of the pages saved now, and made from them; nothing when they change none of them */
function madeOnSaved(changes: PageChanges): InfoPage[] | undefined {
  const saved = loadSavedPages();
  const list = withPageChanges(saved, changes);
  if (JSON.stringify(list) === JSON.stringify(saved)) return undefined;
  pagesFrom.set(list, saved);
  return list;
}
/** The unsaved pages a kept draft brings back: his changes on top of the pages saved now */
export function keptPages(kept: PageChanges | undefined): InfoPage[] | undefined {
  const changes = keptPageChanges({ pageChanges: kept }, loadSavedPages());
  return changes ? madeOnSaved(changes) : undefined;
}
/** The draft (or an Undo step) with his page changes made from the pages saved now, once he was told that they changed
    elsewhere: a Save names the ones he saw, so one made from the older pages would be refused every time. A page he
    changed that was deleted there is one of his own now: saved over theirs, it comes back with his words. */
export function onNewestPages<D extends WithPages>(d: D): D {
  if (!d.pages) return d;
  const his = changesOf(d.pages);
  const there = new Set(loadSavedPages().map((p) => p.id));
  const pages = madeOnSaved({ ...his, was: his.was?.filter((p) => there.has(p.id)) });
  return pages ? { ...d, pages } : withoutPages(d);
}
