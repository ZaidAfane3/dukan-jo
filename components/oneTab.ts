import { demoActive, signedInAs } from "./demoSandbox";
import { isStaffPage } from "./diwan/nav";
import { isSitePage, isStoreAddress, pageAccess } from "./safe";
import { flushSaves, gateSaves } from "./serverSync";
import { gateChanges } from "./session";
import { changesDone } from "./store/memory";
import { SUSPENDED_PATH } from "./suspended";

/* One Bastah tab at a time per account, in each browser (like WhatsApp Web). Two tabs editing the same store would each
   save their own copy, and the later save would undo the other's changes without a word.

   The active tab holds a lease in a cookie ("bastah-tab-<a short hash of the email>": its id and when it last renewed
   it; the email itself is never in a cookie, which goes with every request), renewed every 2 seconds. A cookie, not localStorage: writing localStorage would wake every other tab's storage listeners every 2
   seconds (some read the whole product list again), and a cookie can still be read at once by a tab opening. A lease not renewed for 5 seconds (the tab closed or crashed) is free, and so is one its tab let go of while
   leaving the page ("left"): a new tab then takes it without asking. Otherwise the new tab shows "Bastah is open in
   another tab" (OtherTabScreen.tsx), loads nothing, saves nothing (session.ts maySend), and waits for "Use here".

   "Use here": the new tab asks the active one (BroadcastChannel, or a localStorage message where that is missing). The
   active one keeps its unsaved work (onHandOver: the designer's draft), sends what is waiting (at most 3 seconds: the
   outbox has the rest), turns into the same screen, and hands the lease over. The new tab then loads again with the store
   as the server has it. If the active one does not answer in 5 seconds, the new tab takes the lease anyway (the old one
   finds it gone on its next renewal and stops).

   The tab's id is kept in sessionStorage, so a reload of the active tab keeps the lease. A copy of a tab (the browser's
   "Duplicate") gets a copy of its sessionStorage: the id is marked there as in use until its page leaves (ALIVE_KEY),
   so a copy finds it marked and takes an id of its own, however slow the first tab's timers are.

   Browsers slow down the timers of a tab in the background, so the lease of a tab left there can run out and another
   tab take it while the first still thinks it is active. The rule does not rest on the timer: the lease is looked at
   again when the tab comes back to the front and before every change (gateChanges), and a tab that finds it taken stops.

   Only on a signed-in merchant's dashboard pages: never the public store, an address that leads nowhere, sign-in, the
   tour, Diwan or the suspended page. Without working storage nothing is held back. Signing out, or another account
   signing in (accounts.ts), win over this. */

export type TabState = "off" | "active" | "inactive";
/* `took`: another tab took it ("Use here") and is loading again; it counts as let go for that tab's load, but a tab still
   renewing must give it up, not take it back */
type Lease = { id: string; at: number; left?: boolean; took?: boolean };
type Message = { t: "take"; from: string; acct: string; n: number };

const LEASE_MS = 5_000;
const RENEW_MS = 2_000;
const HANDOFF_WAIT = 3_000;
const TAKE_WAIT = 5_000;
const ID_KEY = "bastah-tab-id";
/* the id of the page using ID_KEY now, until it leaves (see the copy of a tab above) */
const ALIVE_KEY = "bastah-tab-alive";
const LEASE_PREFIX = "bastah-tab-";
/* the lease cookies' name before the Bastah rename (legacyNames.ts): a lease under it is still honoured until it ends */
const OLD_LEASE_PREFIX = "dukkan-tab-";
/* accounts.ts SYNCED: cleared so the tab taking over loads the store from the server again */
const SYNCED = "bastah-synced";
/* a short hash of the account's email, so the cookie's name says nothing about whose it is (FNV-1a) */
function shortHash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}
const leaseCookie = (a: string) => `${LEASE_PREFIX}${shortHash(a.trim().toLowerCase())}`;
const messageKey = (a: string) => `bastah-tab-message:${a}`;

let state: TabState = "off";
let decided = false;
let account: string | null = null;
let myId = "";
let timer: ReturnType<typeof setInterval> | null = null;
let channel: BroadcastChannel | null = null;
let listening = false;
let handing = false;
let taking = false;

const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
/** Calls `fn` whenever this tab's state changes; gives the function that stops it */
export function subscribeTab(fn: () => void): () => void {
  subs.add(fn);
  return () => void subs.delete(fn);
}

/* what a page keeps before the tab hands over (the designer's unsaved work as its draft) */
const handOverHooks = new Set<() => void>();
/** Runs `fn` when this tab hands the account's Bastah over to another tab, before its saves are sent */
export function onHandOver(fn: () => void): () => void {
  handOverHooks.add(fn);
  return () => void handOverHooks.delete(fn);
}

/** Runs the pages' hooks now (onHandOver): their unsaved work is kept (the designer's as its draft), as before a
    hand-over. Also before the page loads again by itself with the server's copy of the store (accounts.ts syncOnOpen). */
export function keepUnsavedWork() {
  handOverHooks.forEach((f) => {
    try {
      f();
    } catch {
      /* one page's problem must not stop the others */
    }
  });
}

/* True while the pages keep their unsaved work after this tab found its place taken (keepWorkHere): it is kept in this
   browser (store/unsent.ts), not sent */
let keeping = false;
/* Another tab took this tab's place without asking it (this tab's timers were slowed in the background, so its lease ran
   out): its unsaved work is kept now, as in a hand-over (QA: licence fields typed in the designer were gone after "Use
   here" brought it back) */
function keepWorkHere() {
  keeping = true;
  try {
    keepUnsavedWork();
  } finally {
    keeping = false;
  }
}

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/* this page's id, worked out once per page load */
let pageId: string | null = null;
function tabId(fresh = false): string {
  if (pageId && !fresh) return pageId;
  try {
    let id = fresh ? null : sessionStorage.getItem(ID_KEY);
    /* still marked in use by a page that has not left: this page is a copy of that tab, and takes an id of its own */
    if (id && sessionStorage.getItem(ALIVE_KEY) === id) id = null;
    if (!id) {
      id = newId();
      sessionStorage.setItem(ID_KEY, id);
    }
    sessionStorage.setItem(ALIVE_KEY, id);
    pageId = id;
  } catch {
    pageId = newId();
  }
  return pageId;
}

/* "<id>.<when>.<1 if let go, 2 if taken by a tab now loading again>" */
function readLease(): Lease | null {
  if (!account) return null;
  try {
    const name = `${leaseCookie(account)}=`;
    const oldName = OLD_LEASE_PREFIX + name.slice(LEASE_PREFIX.length);
    const all = document.cookie.split("; ");
    const raw = (all.find((c) => c.startsWith(name)) ?? all.find((c) => c.startsWith(oldName)))?.slice(name.length);
    const [id, at, left] = (raw ?? "").split(".");
    return id && Number.isFinite(Number(at)) ? { id, at: Number(at), left: left === "1" || left === "2", took: left === "2" } : null;
  } catch {
    return null;
  }
}

function writeLease(l: Lease | null) {
  if (!account) return;
  try {
    const value = l ? `${l.id}.${l.at}.${l.took ? 2 : l.left ? 1 : 0}` : "";
    document.cookie = `${leaseCookie(account)}=${value}; path=/; max-age=${l ? 3600 : 0}; samesite=strict`;
    const old = OLD_LEASE_PREFIX + leaseCookie(account).slice(LEASE_PREFIX.length);
    if (document.cookie.split("; ").some((c) => c.startsWith(`${old}=`))) document.cookie = `${old}=; path=/; max-age=0; samesite=strict`;
  } catch {
    /* cookies blocked: nothing is held back (see storageWorks) */
  }
}

const expired = (l: Lease | null) => !l || Date.now() - l.at >= LEASE_MS;

/* the lease needs cookies, and asking for a hand-over needs BroadcastChannel or localStorage: without them, nothing is held back */
function storageWorks(): boolean {
  try {
    if (!navigator.cookieEnabled) return false;
    document.cookie = "bastah-tab-test=1; path=/; samesite=strict";
    const ok = document.cookie.includes("bastah-tab-test=1");
    document.cookie = "bastah-tab-test=; path=/; max-age=0";
    return ok && (typeof BroadcastChannel !== "undefined" || !!window.localStorage);
  } catch {
    return false;
  }
}

/* A signed-in merchant's own page (not the public store, sign-in, the tour, Diwan, the suspended page, the public
   website: the home page, the privacy policy and the terms) */
/** The store as visitors see it (/store) and the design preview (/preview): they only show his store */
const previewPage = () => window.location.pathname === "/store" || window.location.pathname === "/preview";

function merchantPage(): boolean {
  const p = window.location.pathname;
  if (isStaffPage(p, window.location.search) || isStoreAddress(p)) return false;
  /* the store as visitors see it (/store, "See what visitors see") and the design preview (/preview) only show, they
     never change his data: they open in a tab of their own next to the dashboard, without asking it to step aside */
  if (previewPage()) return false;
  /* only the dashboard's own pages (safe.ts pageAccess): any other address, among them one that leads nowhere (a store
     link typed wrong shows the "not found" page), is not his to hold, so it never asks the designer or the dashboard to
     step aside and never shows "open in another tab" over the page it should show */
  if (pageAccess(p, window.location.search) !== "merchant") return false;
  return !isSitePage(p) && p !== SUSPENDED_PATH && !p.startsWith("/signup") && !p.startsWith("/demo");
}

/** Works out (again, after moving to another page) whether this tab may use the account's Bastah */
export function decideTab() {
  if (typeof window === "undefined") return;
  decided = true;
  const me = signedInAs();
  const on = !!me && !demoActive() && merchantPage() && storageWorks();
  if (!on) {
    if (state !== "off") goOff();
    return;
  }
  if (state !== "off" && account === me) return;
  if (state !== "off") goOff();
  account = me;
  forgetOldLease(me);
  myId = tabId();
  listen();
  const l = readLease();
  /* a copy of this tab, the first one still alive: it is a tab of its own */
  if (l && l.id === myId && !l.left && !expired(l)) myId = tabId(true);
  if (!l || l.id === myId || l.left || expired(l)) becomeActive();
  else becomeInactive();
}

/** This tab's state (decided the first time it is asked) */
export function tabState(): TabState {
  if (!decided) decideTab();
  return state;
}

/** True while the new tab waits for the active one to hand over */
export const tabTaking = () => taking;

/* the account's changes go only from its active tab, and only while it still holds the lease: a tab whose timers were
   slowed in the background may have lost it to another tab meanwhile, and then stops at once */
function holdsPlace(): boolean {
  if (tabState() === "inactive") return false;
  if (state !== "active" || handing) return true;
  const l = readLease();
  if (l && l.id !== myId && (!l.left || l.took)) {
    becomeInactive();
    queueMicrotask(keepWorkHere);
    return false;
  }
  if (!l || l.id !== myId || Date.now() - l.at >= RENEW_MS) writeLease({ id: myId, at: Date.now() });
  return true;
}
/* What he presses in a preview beside the dashboard ("open the store" on /store) is its own change and goes. A tab that found
   its place taken sends nothing of the work it keeps: that stays in this browser (store/unsent.ts). */
gateChanges(() => !keeping && holdsPlace());
/* the old saves: never from a preview, that stays the dashboard tab's job */
gateSaves(() => !(typeof window !== "undefined" && previewPage()) && (keeping || holdsPlace()));

function setTimer(fn: () => void, ms: number) {
  if (timer) clearInterval(timer);
  timer = setInterval(fn, ms);
}

function becomeActive() {
  state = "active";
  writeLease({ id: myId, at: Date.now() });
  setTimer(renew, RENEW_MS);
  emit();
}

function becomeInactive() {
  state = "inactive";
  setTimer(watchFree, RENEW_MS);
  emit();
}

function goOff() {
  if (timer) clearInterval(timer);
  timer = null;
  if (state === "active") releaseTab();
  state = "off";
  account = null;
  emit();
}

/* Active: keeps the lease, or finds that another tab took it (it waited for an answer that did not come) and stops,
   keeping first the work it has not sent */
function renew() {
  if (state !== "active" || handing) return;
  const l = readLease();
  if (l && l.id !== myId && (!l.left || l.took)) {
    keepWorkHere();
    becomeInactive();
    return;
  }
  writeLease({ id: myId, at: Date.now() });
}

/* Inactive: the active tab closed or crashed (its lease ran out) and this one is in front: it takes over */
function watchFree() {
  if (state === "inactive" && !taking && document.visibilityState === "visible" && expired(readLease())) takeOver();
}

/* This tab becomes the active one: it loads again, with the store as the server has it */
function takeOver() {
  writeLease({ id: myId, at: Date.now(), left: true, took: true });
  try {
    sessionStorage.removeItem(SYNCED);
  } catch {
    /* storage blocked */
  }
  window.location.reload();
}

/** "Use here": asks the active tab to hand over, waits for it (at most 5 seconds), then takes over */
export async function takeThisTab(): Promise<void> {
  if (state !== "inactive" || taking || !account) return;
  taking = true;
  emit();
  post({ t: "take", from: myId, acct: account, n: Math.random() });
  const until = Date.now() + TAKE_WAIT;
  await new Promise<void>((done) => {
    const look = () => {
      const l = readLease();
      if (!l || l.id === myId || l.left || expired(l) || Date.now() > until) {
        clearInterval(t);
        done();
      }
    };
    const t = setInterval(look, 100);
  });
  takeOver();
}

/* Asked to hand over: keeps its unsaved work, sends what waits (at most 3 seconds), stops, and gives the lease */
async function handOver(to: string) {
  if (state !== "active" || handing) return;
  handing = true;
  keepUnsavedWork();
  /* taken now, while this tab may still save; what can't go in time stays in the outbox for the new tab */
  const sending = Promise.all([flushSaves(), changesDone()]);
  state = "inactive";
  emit();
  await Promise.race([sending, new Promise((r) => setTimeout(r, HANDOFF_WAIT))]);
  writeLease({ id: to, at: Date.now() });
  handing = false;
  setTimer(watchFree, RENEW_MS);
}

/** Gives this tab's place to a tab it is opening itself (the store designer, which opens in a new tab: components/
    openDesigner.ts). The same as a hand-over that tab asked for, without the asking: what waits is sent (at most 3
    seconds; the outbox keeps the rest), this tab turns into "Bastah is open in another tab" (its "Use here" brings it
    back), and the lease is marked let go, so the new tab takes it at once instead of showing that screen itself. The two
    tabs never save at the same time, which is the whole point of the one-tab rule. Nothing happens when this tab doesn't
    hold the lease (the tour, a page outside the rule). */
export async function stepAside(): Promise<void> {
  if (state !== "active" || handing) return;
  handing = true;
  const sending = Promise.all([flushSaves(), changesDone()]);
  state = "inactive";
  emit();
  await Promise.race([sending, new Promise((r) => setTimeout(r, HANDOFF_WAIT))]);
  writeLease({ id: myId, at: Date.now(), left: true });
  handing = false;
  setTimer(watchFree, RENEW_MS);
}

function post(m: Message) {
  try {
    if (channel) channel.postMessage(m);
    else localStorage.setItem(messageKey(m.acct), JSON.stringify(m));
  } catch {
    /* no way to ask: the new tab takes over once the wait is over */
  }
}

function heard(m: unknown) {
  const x = m as Partial<Message> | null;
  if (!x || x.t !== "take" || x.acct !== account || typeof x.from !== "string" || x.from === myId) return;
  void handOver(x.from);
}

function listen() {
  if (listening) return;
  listening = true;
  try {
    channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("bastah-tabs") : null;
    if (channel) channel.onmessage = (e) => heard(e.data);
  } catch {
    channel = null;
  }
  window.addEventListener("storage", (e) => {
    if (!account || e.key !== messageKey(account) || !e.newValue) return;
    try {
      heard(JSON.parse(e.newValue));
    } catch {
      /* not a message */
    }
  });
  /* back in front: the active tab checks it still holds the lease, an inactive one whether it is free */
  const front = () => (state === "active" ? renew() : watchFree());
  window.addEventListener("focus", front);
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && front());
  /* leaving the page (a reload, another page, closing): the lease is let go, and a reload of this tab takes it back */
  window.addEventListener("pagehide", () => {
    if (state === "active" && !handing) writeLease({ id: myId, at: Date.now(), left: true });
    /* the id is no longer in use: a reload of this tab keeps it (a copy made while the page was open does not) */
    try {
      if (sessionStorage.getItem(ALIVE_KEY) === pageId) sessionStorage.removeItem(ALIVE_KEY);
    } catch {
      /* storage blocked */
    }
  });
  /* back from the browser's page cache: decided again */
  window.addEventListener("pageshow", (e) => {
    if (!e.persisted) return;
    try {
      if (pageId) sessionStorage.setItem(ALIVE_KEY, pageId);
    } catch {
      /* storage blocked */
    }
    if (timer) clearInterval(timer);
    timer = null;
    state = "off";
    account = null;
    decideTab();
  });
}

/** Lets go of the lease when this tab holds it (leaving the dashboard). `signingOut`: the account signs out of this
    browser, so every tab lease cookie goes, whoever holds it. */
export function releaseTab(signingOut = false) {
  if (signingOut) return forgetLeases();
  const l = readLease();
  if (!account || !l || l.id !== myId) return;
  writeLease(null);
}

const expire = (name: string) => {
  document.cookie = `${name}=; path=/; max-age=0; samesite=strict`;
};

/* the lease cookie as it was named before (with the email in its name): removed */
function forgetOldLease(a: string) {
  try {
    for (const p of [LEASE_PREFIX, OLD_LEASE_PREFIX]) {
      const old = `${p}${encodeURIComponent(a)}`;
      if (document.cookie.split("; ").some((c) => c.startsWith(`${old}=`))) expire(old);
    }
  } catch {
    /* cookies blocked */
  }
}

/* every tab lease of this browser, of any account, by either name */
function forgetLeases() {
  try {
    document.cookie
      .split("; ")
      .map((c) => c.slice(0, c.indexOf("=")))
      .filter((n) => n.startsWith(LEASE_PREFIX) || n.startsWith(OLD_LEASE_PREFIX))
      .forEach(expire);
  } catch {
    /* cookies blocked */
  }
}
