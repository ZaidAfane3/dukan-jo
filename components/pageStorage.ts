import type { Lang } from "./content";

/* What the pages keep in this browser, in two parts:
   - what a page notes beside the store (pageLocal, pageTab): the bell's list, folded sections, a visitor's basket, words
     not sent yet;
   - a store that has no server (hereValue, setHereValues): a guest's, and the made-up one of the platform tour. A
     merchant's store is never here: the pages ask the server for it (store/memory.ts).
   The tour has a copy of its own of all of it, under one key of this tab, so its store never shows or changes what is
   really the visitor's; it goes when the tour ends or the tab closes. No page names a store's key to the browser's storage
   itself, and a note read here is written here too (store/onlyHere.test.ts). */

type Texts = Record<string, string>;
/** The tour's copy. `values`: its store, by key, and what only the tour has; `local`, `tab`: the pages' notes; `v`: the
    data it was made from (demoData.ts); `lang`: the language it was written in */
export type Tour = { values: Texts; local: Texts; tab: Texts; v: number; lang: Lang };

const FLAG = "bastah-demo";
/* FLAG's value: the tour itself (/demo), or its store shown behind the welcome guide only (tourStart.ts) */
type TourMark = "1" | "guide";
const TOUR = "bastah-demo-data";
/* { values }: the store of a guest ("Continue without an account"), shared by the browser's tabs */
const GUEST = "bastah-guest-store";

/* ---------------- the tour ---------------- */

function markNow(): TourMark | null {
  try {
    const m = typeof window === "undefined" ? null : sessionStorage.getItem(FLAG);
    return m === "1" || m === "guide" ? m : null;
  } catch {
    return null;
  }
}
/** Whether this tab's pages show the tour's made-up store */
export const demoActive = (): boolean => markNow() !== null;
/** ...and only behind the welcome guide: no tour bar, and it goes as the guide closes */
export const guideStoreOn = (): boolean => markNow() === "guide";

/* The tour's copy, once this page is the tour's (takeTourStorage). Never by the tab's mark alone: another store's own page,
   opened in the tab of the tour, keeps its visitor's basket in the browser itself. */
let tour: Tour | null = null;
/** The tour's copy, on a page of the tour */
export const tourNow = (): Tour | null => tour;
/** This page is the tour's (DemoBoot.tsx): from now on everything here is the tour's copy. Null: no longer. */
export const takeTourStorage = (t: Tour | null): void => void (tour = t);

/** The tour's copy as this tab keeps it (null: none, or it can't be read) */
export function keptTour(): Tour | null {
  try {
    const t = JSON.parse(sessionStorage.getItem(TOUR) ?? "null") as Tour | null;
    return t && [t.values, t.local, t.tab].every((x) => x && typeof x === "object") ? t : null;
  } catch {
    return null;
  }
}
/* Fails when it can't be kept: nothing changed then. Ended (dropTour) with its page still closing: nothing is left in the tab. */
function putTour(t: Tour) {
  if (demoActive()) sessionStorage.setItem(TOUR, JSON.stringify(t));
  if (tour) tour = t;
}
/** Starts the tour in this tab, or writes its copy again (its mark stays then) */
export function writeTour(t: Tour, mark: TourMark = markNow() ?? "1"): void {
  try {
    sessionStorage.setItem(FLAG, mark);
    putTour(t);
  } catch {
    /* storage full or blocked: this page still shows it */
    if (tour) tour = t;
  }
}
export function dropTour(): void {
  try {
    sessionStorage.removeItem(FLAG);
    sessionStorage.removeItem(TOUR);
  } catch {
    /* storage blocked */
  }
}

/* ---------------- what a page notes ---------------- */

export const keysIn = (s: Storage): string[] => Array.from({ length: s.length }, (_, i) => s.key(i)).filter((k): k is string => k !== null);

export type PageStorage = Pick<Storage, "getItem" | "setItem" | "removeItem"> & { keys: () => string[] };

/* Asked for at each call, which may fail (storage blocked or full): the caller catches it */
const noteIn = (part: "local" | "tab", area: () => Storage): PageStorage => ({
  getItem: (k) => (tour ? (Object.hasOwn(tour[part], k) ? tour[part][k] : null) : area().getItem(k)),
  setItem: (k, v) => (tour ? putTour({ ...tour, [part]: { ...tour[part], [k]: v } }) : area().setItem(k, v)),
  removeItem(k) {
    if (!tour) return area().removeItem(k);
    const { [k]: _gone, ...rest } = tour[part];
    putTour({ ...tour, [part]: rest });
  },
  keys: () => (tour ? Object.keys(tour[part]) : keysIn(area())),
});
/** Notes of this browser */
export const pageLocal = noteIn("local", () => localStorage);
/** Notes of this tab */
export const pageTab = noteIn("tab", () => sessionStorage);

/* ---------------- a store with no server ---------------- */

/* read from the browser each time: another tab of the guest may have written it since */
let read: { text: string | null; values: Texts } = { text: null, values: {} };
function guestValues(): Texts {
  const text = localStorage.getItem(GUEST);
  if (text !== read.text) {
    let values: Texts = {};
    try {
      const kept = JSON.parse(text ?? "null") as { values?: Texts } | null;
      if (kept?.values && typeof kept.values === "object") values = kept.values;
    } catch {
      /* broken: as if nothing was kept */
    }
    read = { text, values };
  }
  return read.values;
}

/** One value of the store kept in this browser (the tour's, else the guest's), as its saved text. Null: none. */
export function hereValue(key: string): string | null {
  try {
    const values = tour?.values ?? guestValues();
    return Object.hasOwn(values, key) ? values[key] : null;
  } catch {
    /* storage blocked */
    return null;
  }
}
/** Keeps these values of it, all of them or none. False: no room, or storage blocked. */
export function setHereValues(set: Texts): boolean {
  try {
    if (tour) putTour({ ...tour, values: { ...tour.values, ...set } });
    else localStorage.setItem(GUEST, JSON.stringify({ values: { ...guestValues(), ...set } }));
    return true;
  } catch {
    return false;
  }
}
/** Calls `f` when another tab changed the guest's store */
export const onHereChange = (f: () => void): void => window.addEventListener("storage", (e) => !tour && (e.key === GUEST || e.key === null) && f());
