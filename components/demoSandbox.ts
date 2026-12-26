import { useEffect, useState } from "react";
import { accountChanged } from "./accountChange";
import type { Lang } from "./content";
import { demoActive, dropTour, guideStoreOn, keptTour, keysIn, takeTourStorage, tourNow, writeTour, type Tour } from "./pageStorage";

export { demoActive, guideStoreOn };

/* Raise this whenever the demo's data changes (demoData.ts): a tab that holds an older copy then loads the new one by itself */
export const DEMO_SEED_VERSION = 29;

/* The platform tour, and who is signed in here. This file is on every page, so the tour's data is not in it
   (tourStart.ts). While the tour runs, the pages show a made-up store: it is this tab's own
   copy (pageStorage.ts), so a visitor's (or merchant's) real saved data is never read or changed, and it goes when the tab
   closes or the tour ends. */

/* Set while Saad's own copy of a theme is open in the designer (/saad): it is his page, so nothing in it is locked by the tour */
let ownCopy = false;
export const setOwnCopy = (v: boolean) => {
  ownCopy = v;
};
export const isOwnCopy = () => ownCopy;
/** Whether the designer must refuse changes: only in the tour, and never in Saad's own copies */
export const editLocked = () => demoActive() && !ownCopy;

/** The language the tour's data is written in; null when it is not known */
export const tourLang = (): Lang | null => tourNow()?.lang ?? null;

/** Ends the tour: the made-up data is dropped and the real storage is used again after the reload. */
export function endDemo(to = "/") {
  dropTour();
  try {
    if (carryCode) localStorage.removeItem(CARRY_KEY + carryCode);
  } catch {
    /* storage blocked */
  }
  window.location.href = to;
}

/* ---------------- a new tab opened from the tour ----------------
   The tour lives in this tab's own storage, and a tab opened by a link to a new tab (target="_blank", which is noopener)
   starts with none of it. So the store's website opened from the tour («زيارة المتجر», «شاهد متجرك», ...) showed this
   browser's own saved store, or an empty one, never the tour's perfume store in the Misk theme. A link from the tour to
   a new tab gets ?tour=<this tab's code> (DemoBoot.tsx carries it), and the tour's data waits in the browser's storage
   under that code for a short while; the new tab takes it as it opens (installTour) and runs the tour as well.
   A code this browser never left does nothing, so a link from anywhere else never starts the tour. */
const CARRY = "tour";
const CARRY_KEY = "bastah-demo-carry:";
const CARRY_TTL = 5 * 60_000;
let carryCode: string | null = null;

/* codes left by tabs whose time has passed */
function dropOldCarries() {
  for (const k of keysIn(localStorage).filter((x) => x.startsWith(CARRY_KEY))) {
    let at = 0;
    try { at = Number((JSON.parse(localStorage.getItem(k) ?? "{}") as { at?: unknown }).at) || 0; } catch { /* broken: dropped */ }
    if (Date.now() - at > CARRY_TTL) localStorage.removeItem(k);
  }
}

/** The address a link of the tour opens in a new tab, so that tab runs the tour too. The tour store's own address
    (/<its link name>), which no server has, opens its website at /store. Links to other sites, and anything while the
    tour is not running, are given back as they are. */
export function carryTour(href: string): string {
  if (!href || !demoActive()) return href;
  let u: URL;
  try {
    u = new URL(href, window.location.href);
  } catch {
    return href;
  }
  if (u.origin !== window.location.origin || !/^https?:$/.test(u.protocol)) return href;
  let slug = "";
  try {
    slug = String((JSON.parse(tourNow()?.values["seen-setup"] ?? "{}") as { slug?: unknown }).slug ?? "");
  } catch {
    /* no setup */
  }
  if (slug && (u.pathname === `/${slug}` || u.pathname === `/${encodeURIComponent(slug)}`)) u.pathname = "/store";
  carryCode ??= Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(36).padStart(2, "0")).join("");
  try {
    dropOldCarries();
    localStorage.setItem(CARRY_KEY + carryCode, JSON.stringify({ at: Date.now(), data: tourNow() ?? keptTour() }));
  } catch {
    /* storage full or blocked: the new tab opens without the tour */
  }
  u.searchParams.set(CARRY, carryCode);
  return u.pathname + u.search + u.hash;
}

/* A tab opened by carryTour: it takes the tour's data the code points to, before any page reads its data */
function takeCarriedTour() {
  if (demoActive()) return;
  let code: string | null = null;
  try {
    code = new URLSearchParams(window.location.search).get(CARRY);
  } catch {
    return;
  }
  if (!code || !/^[a-z0-9]{8,40}$/.test(code)) return;
  try {
    const left = JSON.parse(localStorage.getItem(CARRY_KEY + code) ?? "null") as { at?: unknown; data?: Tour } | null;
    /* (one of another version is written again: installTour) */
    if (left?.data && typeof left.data === "object" && Date.now() - (Number(left.at) || 0) <= CARRY_TTL) writeTour(left.data);
  } catch {
    /* broken: no tour */
  }
}

/** The ?tour= code a carried tab opened with, taken out of its address once the tour runs in it (DemoBoot.tsx) */
export function dropCarryFromAddress() {
  try {
    const u = new URL(window.location.href);
    if (!u.searchParams.has(CARRY)) return;
    u.searchParams.delete(CARRY);
    /* null: Next.js keeps its own router state in step with the new address */
    window.history.replaceState(null, "", u.pathname + u.search + u.hash);
  } catch {
    /* the address stays */
  }
}

/** Called before any page reads its data. Does nothing unless the tour is running. `fresh` writes the tour's data, which
    only the merchant's pages can (tourStart.ts installDemoIfActive); without it an old copy waits for them. */
export function installTour(fresh?: (lang: Lang) => Tour) {
  if (typeof window === "undefined") return;
  takeCarriedTour();
  if (tourNow() || !demoActive()) return;
  let t = keptTour();
  /* a tab opened before the demo's data changed still holds the old copy: the current one is written (in the language in use) */
  if (t?.v !== DEMO_SEED_VERSION) {
    if (!fresh) return;
    t = fresh(langKept());
    writeTour(t);
  }
  takeTourStorage(t);
}

/** The language in use, as the browser keeps it */
export function langKept(): Lang {
  try {
    return localStorage.getItem("seen-lang") === "en" ? "en" : "ar";
  } catch {
    return "ar";
  }
}

/* ---------------- the account signed in ----------------
   Its email, under the browser's own key: the same for every tab. None: a guest, or nobody. */
const ACCOUNT = "bastah-account";
let account: string | null = null;
let accountRead = false;

/** Called before any page reads its data, like the tour. In the tour nobody is signed in; with its store behind the
    welcome guide he still is. */
export function installAccounts() {
  if (accountRead || typeof window === "undefined" || (demoActive() && !guideStoreOn())) return;
  accountRead = true;
  try {
    account = localStorage.getItem(ACCOUNT);
  } catch {
    account = null;
  }
}

/** Signs in to an account (its store is used from now on), or out (null). `renamed`: the same account under its new
    email. Any other change of account empties what the pages kept of the one before in memory (accountChange.ts). */
export function signInAs(email: string | null, o: { renamed?: boolean } = {}) {
  const other = email !== account && !o.renamed;
  account = email;
  try {
    if (email) localStorage.setItem(ACCOUNT, email);
    else localStorage.removeItem(ACCOUNT);
  } catch {
    /* storage blocked */
  }
  if (other) accountChanged();
}

/** The email of the account signed in, or null */
export const signedInAs = () => account;

/** Whether an account is signed in here, also while the welcome guide shows the made-up store: its session and its one
    active tab go on. (onServer(), merchantApi.ts, is what the pages ask: false then, so they show and save nothing of his.) */
export const accountHere = () => !!account && (!demoActive() || guideStoreOn());

/** The welcome guide closed: the made-up store behind it (tourStart.ts startGuideStore) goes, and his own is back.
    Gives whether it was there. */
export function endGuideStore(): boolean {
  if (!guideStoreOn()) return false;
  dropTour();
  takeTourStorage(null);
  installAccounts();
  accountChanged();
  return true;
}

/** True while the platform tour runs. False on the first render, so the page matches what the server sent. */
export function useDemo(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(demoActive()), []);
  return on;
}

/** The look of a button the tour switches off */
export const demoOff = "disabled:cursor-not-allowed disabled:opacity-40 disabled:no-underline disabled:hover:bg-transparent disabled:hover:text-inherit";
export const demoOffText = (lang: Lang) => (lang === "ar" ? "تجربة وهمية: غير متاح" : "Fake demo: not available");
