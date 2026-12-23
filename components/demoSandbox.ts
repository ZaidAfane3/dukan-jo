import { useEffect, useState } from "react";
import type { Lang } from "./content";
import { demoSeed, DEMO_SEED_VERSION } from "./demoData";
import { moveStorageKeys } from "./legacyNames";
import { noteDropped } from "./notSaved";
import { noRoomFor, noRoomWrite, queueSave, sameWritten, storageFull } from "./serverSync";
import { browserOnlyKey } from "./browserKeys";
import { accountChanged, tourWritten } from "./accountChange";

/* The platform tour. While it runs, the dashboard reads and writes a separate copy of the browser's
   storage that starts filled with made-up data. A visitor's (or merchant's) real saved data is never
   read or changed. The tour's copy lives in this tab only (sessionStorage), so it survives moving
   between pages and disappears when the tab closes or the tour ends. */

const FLAG = "bastah-demo";
const DATA = "bastah-demo-data";
/* Preferences are the visitor's own, so the language switch keeps working normally. seen-theme (the old dark mode's
   choice) passes too, so PrefsProvider clears it from the real storage during the tour as well */
const PASS = new Set([FLAG, DATA, "seen-lang", "seen-theme", "seen-sidebar", "seen-signed-in"]);

/* `lang`: the language the data was written in */
type Maps = { local: Record<string, string>; session: Record<string, string>; v?: number; lang?: Lang };

const proto = typeof Storage !== "undefined" ? Storage.prototype : null;
const orig = proto && { get: proto.getItem, set: proto.setItem, remove: proto.removeItem, clear: proto.clear, key: proto.key };

/* The Bastah rename (legacyNames.ts): the page's first inline script already gave the browser's old "dukkan-" keys their
   "bastah-" names. Done once more here, before this file changes how storage works and before the pages read it, in
   case the site's own code ever runs ahead of that script. Twice is the same as once. */
if (typeof window !== "undefined") {
  for (const n of ["localStorage", "sessionStorage"] as const) {
    try {
      moveStorageKeys(window[n]);
    } catch {
      /* storage blocked */
    }
  }
}

let maps: Maps | null = null;

const realGet = (k: string) => { try { return orig ? orig.get.call(window.sessionStorage, k) : null; } catch { return null; } };
const realSet = (k: string, v: string) => { try { orig?.set.call(window.sessionStorage, k, v); } catch { /* storage full or blocked */ } };
const realRemove = (k: string) => { try { orig?.remove.call(window.sessionStorage, k); } catch { /* storage blocked */ } };

export function demoActive(): boolean {
  return typeof window !== "undefined" && realGet(FLAG) === "1";
}

/* Set while Saad's own copy of a theme is open in the designer (/saad): it is his page, so nothing in it is locked by the tour */
let ownCopy = false;
export const setOwnCopy = (v: boolean) => {
  ownCopy = v;
};
export const isOwnCopy = () => ownCopy;
/** Whether the designer must refuse changes: only in the tour, and never in Saad's own copies */
export const editLocked = () => demoActive() && !ownCopy;

/** Starts the tour with fresh made-up data, in the given language. */
export function startDemo(lang: Lang) {
  realSet(FLAG, "1");
  realSet(DATA, JSON.stringify({ ...demoSeed(lang), v: DEMO_SEED_VERSION, lang }));
  maps = null;
}

/** Writes the tour's data again in another language (the visitor switched language). Edits made in the tour are dropped. */
export function reseedDemo(lang: Lang) {
  const seed = demoSeed(lang);
  if (maps) {
    maps.local = seed.local;
    maps.session = seed.session;
    maps.v = DEMO_SEED_VERSION;
    maps.lang = lang;
    realSet(DATA, JSON.stringify(maps));
  } else {
    realSet(DATA, JSON.stringify({ ...seed, v: DEMO_SEED_VERSION, lang }));
  }
  tourWritten();
}

/** The language the tour's data is written in; null when it is not known */
export const tourLang = (): Lang | null => maps?.lang ?? null;

/** Ends the tour: the made-up data is dropped and the real storage is used again after the reload. */
export function endDemo(to = "/") {
  realRemove(FLAG);
  realRemove(DATA);
  if (carryCode) localRemove(CARRY_KEY + carryCode);
  window.location.href = to;
}

/* ---------------- a new tab opened from the tour ----------------
   The tour lives in this tab's own storage, and a tab opened by a link to a new tab (target="_blank", which is noopener)
   starts with none of it. So the store's website opened from the tour («زيارة المتجر», «شاهد متجرك», ...) showed this
   browser's own saved store, or an empty one, never the tour's perfume store in the Misk theme. A link from the tour to
   a new tab gets ?tour=<this tab's code> (DemoBoot.tsx carries it), and the tour's data waits in the browser's storage
   under that code for a short while; the new tab takes it as it opens (installDemoIfActive) and runs the tour as well.
   A code this browser never left does nothing, so a link from anywhere else never starts the tour. */
const CARRY = "tour";
const CARRY_KEY = "bastah-demo-carry:";
const CARRY_TTL = 5 * 60_000;
let carryCode: string | null = null;

const localGet = (k: string) => { try { return orig ? orig.get.call(window.localStorage, k) : null; } catch { return null; } };
const localSet = (k: string, v: string) => { try { orig?.set.call(window.localStorage, k, v); } catch { /* storage full or blocked */ } };
const localRemove = (k: string) => { try { orig?.remove.call(window.localStorage, k); } catch { /* storage blocked */ } };

/* codes left by tabs whose time has passed */
function dropOldCarries() {
  try {
    const ls = window.localStorage;
    const old: string[] = [];
    for (let i = 0; i < ls.length; i++) {
      const k = orig?.key.call(ls, i);
      if (!k?.startsWith(CARRY_KEY)) continue;
      let at = 0;
      try { at = Number((JSON.parse(localGet(k) ?? "{}") as { at?: unknown }).at) || 0; } catch { /* broken: dropped */ }
      if (Date.now() - at > CARRY_TTL) old.push(k);
    }
    old.forEach(localRemove);
  } catch {
    /* storage blocked */
  }
}

/** The address a link of the tour opens in a new tab, so that tab runs the tour too. The tour store's own address
    (/<its link name>), which no server has, opens its website at /store. Links to other sites, and anything while the
    tour is not running, are given back as they are. */
export function carryTour(href: string): string {
  if (!href || !orig || !demoActive()) return href;
  let u: URL;
  try {
    u = new URL(href, window.location.href);
  } catch {
    return href;
  }
  if (u.origin !== window.location.origin || !/^https?:$/.test(u.protocol)) return href;
  let slug = "";
  try {
    slug = String((JSON.parse(maps?.local["seen-setup"] ?? "{}") as { slug?: unknown }).slug ?? "");
  } catch {
    /* no setup */
  }
  if (slug && (u.pathname === `/${slug}` || u.pathname === `/${encodeURIComponent(slug)}`)) u.pathname = "/store";
  dropOldCarries();
  carryCode ??= Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(36).padStart(2, "0")).join("");
  localSet(CARRY_KEY + carryCode, JSON.stringify({ at: Date.now(), data: maps ?? JSON.parse(realGet(DATA) ?? "null") }));
  u.searchParams.set(CARRY, carryCode);
  return u.pathname + u.search + u.hash;
}

/* A tab opened by carryTour: it takes the tour's data the code points to, before any page reads its data */
function takeCarriedTour() {
  if (!orig || demoActive()) return;
  let code: string | null = null;
  try {
    code = new URLSearchParams(window.location.search).get(CARRY);
  } catch {
    return;
  }
  if (!code || !/^[a-z0-9]{8,40}$/.test(code)) return;
  try {
    const left = JSON.parse(localGet(CARRY_KEY + code) ?? "null") as { at?: unknown; data?: unknown } | null;
    if (!left || !left.data || typeof left.data !== "object" || Date.now() - (Number(left.at) || 0) > CARRY_TTL) return;
    realSet(DATA, JSON.stringify(left.data));
    realSet(FLAG, "1");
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

/** Called before any page reads its data. Does nothing unless the tour is running. */
export function installDemoIfActive() {
  if (typeof window !== "undefined") takeCarriedTour();
  if (maps || !proto || !orig || !demoActive()) return;
  try {
    const saved = realGet(DATA);
    maps = saved ? (JSON.parse(saved) as Maps) : { local: {}, session: {} };
    /* A tab opened before the demo's data changed still holds the old copy: write the current one (in the language in use) */
    if (maps.v !== DEMO_SEED_VERSION) {
      let lang: Lang = "ar";
      try { lang = orig.get.call(window.localStorage, "seen-lang") === "en" ? "en" : "ar"; } catch { /* storage blocked */ }
      const seed = demoSeed(lang);
      maps = { local: seed.local, session: seed.session, v: DEMO_SEED_VERSION, lang };
      realSet(DATA, JSON.stringify(maps));
    }
  } catch {
    maps = { local: {}, session: {} };
  }
  const m = maps;
  const pick = (s: Storage) => (s === window.localStorage ? m.local : m.session);
  const persist = () => realSet(DATA, JSON.stringify(m));

  proto.getItem = function (this: Storage, k: string) {
    if (PASS.has(k)) return orig.get.call(this, k);
    const v = pick(this)[k];
    return v === undefined ? null : v;
  };
  proto.setItem = function (this: Storage, k: string, v: string) {
    if (PASS.has(k)) return orig.set.call(this, k, v);
    pick(this)[k] = String(v);
    persist();
  };
  proto.removeItem = function (this: Storage, k: string) {
    if (PASS.has(k)) return orig.remove.call(this, k);
    delete pick(this)[k];
    persist();
  };
  proto.clear = function (this: Storage) {
    const t = pick(this);
    Object.keys(t).forEach((k) => delete t[k]);
    persist();
  };
  proto.key = function (this: Storage, i: number) {
    return Object.keys(pick(this))[i] ?? null;
  };
}

/* Each account has its own store. While someone is signed in, everything saved in this browser is kept under that
   account's name ("acct:<email>:seen-products"), so two accounts never see each other's store. The language, the
   theme, the accounts themselves, the browser's own keys (bastah-... and dukkan-...) and Saad's private copies
   (saad-...) are shared (components/browserKeys.ts) and never sent to the server. Nobody signed in: the plain keys. */
const ACCOUNT = "bastah-account";
let account: string | null = null;
let accountsOn = false;
const shared = (k: string) => PASS.has(k) || browserOnlyKey(k);

/* The account was signed out in another tab of this browser, which forgot it here (forgetAccount.ts), while this tab
   still goes by it until it has left. Its pages keep nothing more of the account's own data meanwhile (a list saved
   again as a page closes, a save's answer): it would write the account back into this browser, and a page reading the
   emptied copy would put that empty copy in the outbox, sent over the server's store at the next sign-in. Its unsent
   ticket words (dukkan- keys) are still kept. A sign-in (signInAs) ends it. */
let frozen = false;
/** This tab writes nothing more of the signed-in account's own data, and sends none of it (see `frozen`) */
export function freezeAccount() {
  frozen = true;
}
/** True once freezeAccount was called and no account signed in or out since */
export const accountFrozen = () => frozen;

/** Called before any page reads its data, like the tour. The tour, when it runs, takes over instead. */
export function installAccounts() {
  if (accountsOn || !proto || !orig || demoActive()) return;
  accountsOn = true;
  try {
    account = orig.get.call(window.localStorage, ACCOUNT);
  } catch {
    account = null;
  }
  const o = orig;
  const scoped = (s: Storage, k: string) => (account && s === window.localStorage && !shared(k) ? `acct:${account}:${k}` : k);
  proto.getItem = function (this: Storage, k: string) {
    return o.get.call(this, scoped(this, k));
  };
  /* the account's own data also goes to the server (serverSync.ts), so it is kept when this browser forgets it */
  const own = (s: Storage, k: string) => !!account && s === window.localStorage && !shared(k);
  /* writing what is already there is no change: nothing is sent (a page saving its list again as it opens, with an older
     copy than the server's, would otherwise put that copy over the newer one) */
  proto.setItem = function (this: Storage, k: string, v: string) {
    const mine = own(this, k);
    if (mine && frozen) return;
    const had = mine ? o.get.call(this, scoped(this, k)) : null;
    /* the server has it but this browser had no room for it: what the page made without it is not his list, and is
       neither kept nor sent (as when the storage is full, the page's own catch carries on) */
    if (mine && had === null && noRoomFor(k)) {
      noRoomWrite();
      throw new DOMException("no room for this key in this browser", "QuotaExceededError");
    }
    const same = mine && had === String(v);
    try {
      o.set.call(this, scoped(this, k), v);
    } catch (e) {
      /* the browser's storage is full: the page is told so (the page's own catch carries on) */
      if (mine) storageFull(k);
      throw e;
    }
    if (mine && !same) queueSave(k, String(v));
    /* sent again by the next Save when it is a copy the server refused */
    else if (mine) sameWritten(k, String(v));
  };
  proto.removeItem = function (this: Storage, k: string) {
    const mine = own(this, k);
    if (mine && frozen) return;
    const had = mine && o.get.call(this, scoped(this, k)) !== null;
    o.remove.call(this, scoped(this, k));
    if (had) queueSave(k, null);
    else if (mine) noteDropped(k);
  };
}

/** The key a "storage" event is about, by the name this tab's pages give it ("seen-products"), or null when it is about
    none of this tab's data (or names no key: cleared, or an Event this tab sent with no key). Another tab's change names
    the key as the browser keeps it: with the account in front while one is signed in ("acct:<email>:seen-products"), so
    a page comparing the event's key with its own name never hears it. Every page listening for another tab's change
    compares through this (storageEventIs). A change to another account's copy, or to the plain keys while an account is
    signed in here, is not this tab's; nor is any change to the real storage during the tour, whose store is this tab's
    own copy (its shared preferences aside). An event this tab sends itself (serverSync.ts showAgain: no storageArea)
    already uses the pages' names. */
export function storageEventKey(e: Event): string | null {
  const { key: k, storageArea: area } = e as Partial<StorageEvent>;
  if (typeof k !== "string") return null;
  if (!area) return k;
  if (maps) return PASS.has(k) ? k : null;
  let local = false;
  try {
    local = area === window.localStorage;
  } catch {
    /* storage blocked */
  }
  if (!local || shared(k)) return k;
  if (accountsOn && account) {
    const prefix = `acct:${account}:`;
    return k.startsWith(prefix) ? k.slice(prefix.length) : null;
  }
  return k.startsWith("acct:") ? null : k;
}

/** True when a "storage" event is about one of `keys` (named as this tab's pages name them) of this tab's data: see
    storageEventKey. A cleared storage (key null) is not: a page that reads again then says so itself. */
export const storageEventIs = (e: Event, ...keys: string[]): boolean => {
  const k = storageEventKey(e);
  return k !== null && keys.includes(k);
};

/** The signed-in account's saved data in this browser, as { key: value } (keys without their acct: prefix) */
export function accountData(): Record<string, string> {
  const out: Record<string, string> = {};
  if (!account || !orig) return out;
  const prefix = `acct:${account}:`;
  try {
    const ls = window.localStorage;
    for (let i = 0; i < ls.length; i++) {
      const k = orig.key.call(ls, i);
      if (k?.startsWith(prefix)) out[k.slice(prefix.length)] = orig.get.call(ls, k) ?? "";
    }
  } catch {
    /* storage blocked */
  }
  return out;
}

/** Replaces one key of the account's data in this browser without sending it (the server already has this value: its
    pictures were moved into files, see serverSync.ts). Only while the browser still holds `expected`: a newer change the
    page made since is kept, and is sent with its own save. True when the browser holds `value` now. */
export function replaceAccountValue(key: string, value: string, expected: string): boolean {
  if (!account || !orig || frozen) return false;
  const k = `acct:${account}:${key}`;
  try {
    const ls = window.localStorage;
    const now = orig.get.call(ls, k);
    if (now === value) return true;
    if (now !== expected) return false;
    orig.set.call(ls, k, value);
    return true;
  } catch {
    /* storage blocked */
    return false;
  }
}

/** Puts one key of the account's data back to the server's copy without sending it, as replaceAccountValue, and also
    when the server has none (`value` null: the browser's copy is removed). Only while the browser still holds
    `expected` (null: none, a removal the server did not keep). True when the browser holds `value` now. */
export function restoreAccountValue(key: string, value: string | null, expected: string | null): boolean {
  if (!account || !orig || frozen) return false;
  const k = `acct:${account}:${key}`;
  try {
    const ls = window.localStorage;
    const now = orig.get.call(ls, k);
    if (now === value) return true;
    if (now !== expected) return false;
    if (value === null) orig.remove.call(ls, k);
    else orig.set.call(ls, k, value);
    return true;
  } catch {
    /* storage blocked */
    return false;
  }
}

/** One key of the signed-in account's data as this browser holds it (null when it has none) */
export function accountValue(key: string): string | null {
  if (!account || !orig) return null;
  try {
    return orig.get.call(window.localStorage, `acct:${account}:${key}`);
  } catch {
    return null;
  }
}

/** Puts the account's data from the server into this browser, in place of what was there (nothing is sent back). Gives the
    keys this browser had no room for (none of them stays here, not even an older copy). What is here already stays where
    it is, then the keys that were here go before new ones, and small ones before big ones, so one list too big never
    pushes out the rest. `first`: called once the old values are gone, before the new ones take their room. */
export function replaceAccountData(data: Record<string, string>, first?: () => void): string[] {
  if (!account || !orig || frozen) return [];
  const prefix = `acct:${account}:`;
  const out: string[] = [];
  try {
    const ls = window.localStorage;
    const here = accountData();
    const isHere = (k: string) => Object.hasOwn(here, k);
    Object.keys(here).forEach((k) => (!Object.hasOwn(data, k) || data[k] !== here[k]) && orig.remove.call(ls, prefix + k));
    first?.();
    const left = Object.keys(data).filter((k) => !isHere(k) || data[k] !== here[k]);
    left.sort((a, b) => Number(isHere(b)) - Number(isHere(a)) || data[a].length - data[b].length);
    for (const k of left) {
      try {
        orig.set.call(ls, prefix + k, data[k]);
      } catch {
        out.push(k);
      }
    }
  } catch {
    /* storage blocked */
  }
  return out;
}

/* ---------------- the browser's own storage, as it is ----------------
   For forgetting an account (forgetAccount.ts): the keys and values really kept in this browser, never the tour's copy,
   and never through installAccounts (removing a key there would be sent to the server as the merchant deleting it). */
type Area = "local" | "session";
const areaOf = (a: Area): Storage | null => {
  try {
    return a === "local" ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
};

/** Every key this browser really keeps in localStorage or sessionStorage */
export function storedKeys(a: Area): string[] {
  const s = areaOf(a);
  if (!s || !orig) return [];
  try {
    /* the real count: in the tour `length` is the real one too (only the methods are the tour's) */
    return Array.from({ length: s.length }, (_, i) => orig.key.call(s, i)).filter((k): k is string => k !== null);
  } catch {
    return [];
  }
}

/** One key as this browser really keeps it (null when it has none) */
export function storedValue(a: Area, k: string): string | null {
  const s = areaOf(a);
  try {
    return s && orig ? orig.get.call(s, k) : null;
  } catch {
    return null;
  }
}

/** Removes one key from this browser without sending anything */
export function unstore(a: Area, k: string) {
  const s = areaOf(a);
  try {
    if (s && orig) orig.remove.call(s, k);
  } catch {
    /* storage blocked */
  }
}

/** Writes one key in this browser without sending anything */
export function restore(a: Area, k: string, v: string) {
  const s = areaOf(a);
  try {
    if (s && orig) orig.set.call(s, k, v);
  } catch {
    /* storage full or blocked */
  }
}

/** Signs in to an account (its store is used from now on), or out (null). `renamed`: the same account under its new
    email. Any other change of account empties what the pages kept of the one before in memory (accountChange.ts). */
export function signInAs(email: string | null, o: { renamed?: boolean } = {}) {
  const other = email !== account && !o.renamed;
  account = email;
  frozen = false;
  try {
    if (email) orig?.set.call(window.localStorage, ACCOUNT, email);
    else orig?.remove.call(window.localStorage, ACCOUNT);
  } catch {
    /* storage blocked */
  }
  if (other) accountChanged();
}

/** The email of the account signed in, or null */
export const signedInAs = () => account;

/** True while the platform tour runs. False on the first render, so the page matches what the server sent. */
export function useDemo(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(demoActive()), []);
  return on;
}

/** The look of a button the tour switches off */
export const demoOff = "disabled:cursor-not-allowed disabled:opacity-40 disabled:no-underline disabled:hover:bg-transparent disabled:hover:text-inherit";
export const demoOffText = (lang: Lang) => (lang === "ar" ? "تجربة وهمية: غير متاح" : "Fake demo: not available");
