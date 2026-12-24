"use client";

import type { InfoPage } from "./InfoPages";
import { staffStorePage } from "./staffStore";
import { kindNow } from "./store/now";

/* Reading the store's pages, apart from the dashboard's page that edits them (InfoPages.tsx): the public store reads
   them too, and must not bring the dashboard with it */

const KEY = "seen-pages";
/* The list of pages in use: the store's own */
const scope = KEY;
export const pagesScope = () => scope;

/* The store designer keeps the pages he changes there in its own unsaved copy (its draft) until he presses Save, like
   the rest of the design: while the designer is open, load() reads that copy and savePages() writes to it, so its
   preview, page list and link lists show his work while customers still see the saved pages (owner's rule: nothing goes
   live before Save). Set by components/designer/Designer.tsx while it is open; null everywhere else. */
let draftCopy: (() => InfoPage[] | undefined) | null = null;
let draftWrite: ((list: InfoPage[]) => void) | null = null;
export function setDesignerPages(read: (() => InfoPage[] | undefined) | null, write: ((list: InfoPage[]) => void) | null) {
  draftCopy = read;
  draftWrite = write;
}

export function load(): InfoPage[] {
  const d = draftCopy?.();
  if (d) return d;
  return loadSaved();
}

/** The pages as saved (what customers see), never the designer's unsaved copy */
export function loadSaved(): InfoPage[] {
  /* Bastah's own design (the starter template, a Diwan theme): never the pages of the merchant signed in here */
  if (staffStorePage()) return starterPages();
  return kindNow("pages")?.list ?? starterPages();
}

/** The pages a store has before it saved any of its own: none. Its policies start empty (owner, 9 Dec): he fills each
    with «استخدم السياسة التلقائية» or writes it (a store live from before keeps its filled copy: server/legalPages.ts). */
export function starterPages(): InfoPage[] {
  return [];
}

/** Puts the list in the designer's unsaved copy (its Save sends it); false anywhere else: the Info pages dashboard saves
    one page at a time (below) */
export function savePages(list: InfoPage[]): boolean {
  draftWrite?.(list);
  return !!draftWrite;
}
