/* Keeps a signed-in merchant's store on the server. Every page still saves to the browser as before; the browser's
   storage (installAccounts in demoSandbox.ts) also hands each change of the account's own data to queueSave, and the
   changes are sent to /api/store in small batches. On sign-in the whole store comes back from the server, so the
   merchant can close the site, come back days later or on another device, and carry on where they stopped.

   Pictures: before a key is sent, the picture data still inside it is sent on its own as files (components/media.ts
   picturesOutOf) and the key goes with their addresses; the browser's copy gets the smaller value too. The server does
   the same for anything that still arrives with pictures inside and answers with the values it kept ("rewritten").

   A save is never lost quietly, and one change can't sink the others: a big batch goes key by key, a refused batch is
   sent again key by key, and a key the server still refuses (too big, not valid) is announced with SAVE_REFUSED so the
   page says it was not saved (SaveNotice.tsx).

   Nor is it lost when the page reloads or closes before it went: the keys still waiting (or on their way) are written
   down in this browser, per account (the "outbox"), until the server confirms them, and the next page load of that
   account sends them first (resumeSaves). Leaving the page while a change is still on its way asks first. */

import { accountData, accountFrozen, accountValue, replaceAccountData, replaceAccountValue, restoreAccountValue, signedInAs, storageEventKey } from "./demoSandbox";
import { oldName } from "./legacyNames";
import { lastOrderNumber, ORDER_NUMBER_KEY } from "./orderNumbers";
import { PRODUCT_LAST_ID } from "./productIds";
import { fitList, LIST_KEYS, listMarks, marksOf, mergeList, textMark, VALUE_MAX, VERSION_KEYS, withItemsOf, type ListMarks, deletionsUndone } from "./listMerge";
import { bounceIfSuspended } from "./suspended";
import type { BackgroundWait } from "./media";
import { noteNoConnection } from "./connection";
import { timeoutSignal } from "./timeoutSignal";
import { changeHeld, changeNotKept } from "./undo";
import { forgetNotSaved, noteGone, noteNotSaved, notePutBack, noteSaved, stamp } from "./notSaved";
import { browserOnlyKey } from "./browserKeys";

/* ---------------- store orders and the saved stock ----------------
   Customers' orders on the public store take their products out of the saved stock on the server, and count a
   coupon's use (server/storeOrders.ts). Each product and coupon in this browser's copy carries how many the store sold
   online as that copy knows it (soldOnline, usedOnline), so whatever page saves them, however old its list, the server
   takes again what that list has not seen, and answers with the value it kept: this browser keeps it, and the pages
   showing it read it again (a page left open never goes on from its older list).

   The "rev" kept here (per account, in a dukkan- key: never sent as store data) is only the newest store order this
   browser has fetched the products after, so the Orders page knows when to fetch them again (pullOnlineKeys). */

export const ONLINE_KEYS = ["seen-products", "seen-coupons"];
const revsKey = () => `bastah-revs:${signedInAs() ?? ""}`;

function readRevs(): Record<string, number> {
  try {
    const v = JSON.parse(localStorage.getItem(revsKey()) ?? "{}") as Record<string, unknown>;
    return Object.fromEntries(Object.entries(v).filter(([, n]) => typeof n === "number" && Number.isSafeInteger(n) && n >= 0)) as Record<string, number>;
  } catch {
    return {};
  }
}

/** Notes that this browser fetched these keys after the store orders up to `rev` */
export function setOnlineRev(rev: unknown, keys: string[] = ONLINE_KEYS) {
  if (!signedInAs() || typeof rev !== "number" || !Number.isSafeInteger(rev) || rev < 0) return;
  try {
    const revs = readRevs();
    keys.forEach((k) => ONLINE_KEYS.includes(k) && (revs[k] = rev));
    localStorage.setItem(revsKey(), JSON.stringify(revs));
  } catch {
    /* storage blocked: the Orders page fetches them again next time */
  }
}

/** The newest store order this browser fetched its products and coupons after (the Orders page compares it with the server's) */
export const onlineRev = (): number | null => {
  const r = readRevs();
  return ONLINE_KEYS.every((k) => typeof r[k] === "number") ? Math.min(...ONLINE_KEYS.map((k) => r[k])) : null;
};

/** Brings in the products and coupons as the server has them, after store orders took stock from them (unless this
    browser has a change of them waiting to go or on its way: the server takes the orders again from that save, and its
    answer brings the kept value). */
export async function pullOnlineKeys(): Promise<void> {
  if (!signedInAs() || running || paused || !gate()) return;
  const before = Object.fromEntries(ONLINE_KEYS.map((k) => [k, accountValue(k)]));
  const changedSince = watchChanges();
  try {
    const r = await fetch(`/api/store?keys=${[...ONLINE_KEYS, ORDER_NUMBER_KEY, PRODUCT_LAST_ID].join(",")}`, { credentials: "same-origin", cache: "no-store", headers: accountHeader(), signal: timeoutSignal(20_000) });
    if (r.status === 401 || r.status === 409) return lostSession();
    /* another tab signed this browser out or in as someone else meanwhile: the answer is not this tab's account's */
    if (!r.ok || halted) return;
    const j = (await r.json()) as { data?: Record<string, unknown>; rev?: unknown; versions?: Record<string, unknown> };
    const mineNewer = changedSince();
    for (const k of ONLINE_KEYS) {
      const v = j.data?.[k];
      const was = before[k];
      if (typeof v !== "string" || was === null || pending.has(k) || inOutbox(k) || running || mineNewer.has(k)) continue;
      if (replaceAccountValue(k, v, was)) {
        setOnlineRev(j.rev, [k]);
        const ver = j.versions?.[k];
        const me = signedInAs();
        if (me && typeof ver === "string") writeBases(me, { [k]: baseOf(k, ver, v) });
        showAgain(k);
      }
    }
    /* the last order number given: store orders raised it on the server, and this browser's next order (his own, or one
       from his preview) goes on from the higher one (components/orderNumbers.ts). The same for the highest product id
       (components/productIds.ts), which an Instagram import raises there. */
    for (const k of [ORDER_NUMBER_KEY, PRODUCT_LAST_ID]) {
      const num = j.data?.[k];
      const mine = accountValue(k);
      if (typeof num === "string" && lastOrderNumber(num) > lastOrderNumber(mine) && !pending.has(k) && !inOutbox(k) && !running) restoreAccountValue(k, num, mine);
    }
  } catch {
    /* offline: the next page load tries again */
  } finally {
    changedSince();
  }
}

/* The pages that show the products or coupons (Products, Coupons, the store preview) read them again: the same event a
   change made in another tab sends. Called once this browser holds the server's kept copy, so a page left open never
   saves its older list over it. Sent with no storageArea, it names the key as the pages do (demoSandbox.ts
   storageEventKey); another tab's change names it with the account in front, and every page hears both through
   storageEventIs. */
const showAgain = (k: string) => window.dispatchEvent(new StorageEvent("storage", { key: k }));

/* The keys an open page can take from the server while it stays open: the products and coupons (every page showing
   them reads them again on showAgain, as after pullOnlineKeys) and the two numbers read only when one is given (the
   highest product id, components/productIds.ts; the last order number, components/orderNumbers.ts). An Instagram
   import changes only these on the server (server/instagram.ts: the products and the highest product id). */
const LIVE_KEYS = new Set<string>([...ONLINE_KEYS, PRODUCT_LAST_ID, ORDER_NUMBER_KEY]);

/** Takes the server's copy of the keys in `changed` (null: the server has none) into this browser while the page stays
    open, nothing sent back, and the pages showing them read them again: only when each of them is one an open page takes
    live (LIVE_KEYS). False otherwise, or when one did not fit in this browser: the page has to load again to show the
    rest (accounts.ts syncOnOpen). A key the
    page changed meanwhile (no longer `was`) keeps that change, which goes with its own save, as in pullOnlineKeys. */
export function takeLive(changed: Record<string, string | null>, was: Record<string, string | null | undefined>): boolean {
  const keys = Object.keys(changed);
  if (!keys.every((k) => LIVE_KEYS.has(k))) return false;
  let all = true;
  for (const k of keys) {
    if (restoreAccountValue(k, changed[k], was[k] ?? null)) {
      if (ONLINE_KEYS.includes(k)) showAgain(k);
    } else if (accountValue(k) === (was[k] ?? null)) all = false;
  }
  return all;
}

/* ---------------- changed while the store was being asked for ----------------
   An answer of the server says how the store was when it was read, and a big one can take many seconds to arrive on a slow
   line. A change saved meanwhile is not in it, and is not waiting any more either: put over it, the older answer would
   bring the old value back here, and the next save would send that. So each change, save and confirmation of a key is
   counted here, and the one who asks for the store leaves those keys as this browser has them. */
let changes = 0;
const changedAt = new Map<string, number>();
const noteChange = (k: string) => void changedAt.set(k, ++changes);

/** Call before asking the server for the store. The function it gives answers the keys that were changed, sent or
    confirmed since then, or were still on their way (here, or in another tab of this browser), and stops watching. */
export function watchChanges(): () => Set<string> {
  const from = changes;
  const was = accountData();
  const others = new Set<string>();
  const hear = (e: Event) => {
    const k = storageEventKey(e);
    if (k !== null) others.add(k);
  };
  window.addEventListener("storage", hear);
  return () => {
    window.removeEventListener("storage", hear);
    const now = accountData();
    const out = new Set<string>([...others, ...onTheWay.keys(), ...marks.keys()]);
    changedAt.forEach((n, k) => n > from && out.add(k));
    for (const k of new Set([...Object.keys(was), ...Object.keys(now)])) if (was[k] !== now[k]) out.add(k);
    return out;
  };
}

/* key -> new value, or null when it was removed */
let pending = new Map<string, string | null>();
let timer: ReturnType<typeof setTimeout> | null = null;
let failures = 0;
let listening = false;
/* the save being sent now: the next one waits for it, so an older value can never land after a newer one */
let running: Promise<void> | null = null;
/* while a picture is being cut (ImageCropper), the key showing it changes many times a second: it waits */
let holds = 0;
/* each batch taken gets a number, and each key the number of the last batch that took it: a batch never sends a key a
   later batch already has (a quick save while the tab closes can overtake a batch still sending its pictures) */
let taken = 0;
const latest = new Map<string, number>();
/* the requests on their way, by key: a key sent on its own at once (saveNow) goes after them, never before */
const onTheWay = new Map<string, Promise<unknown>>();

/** The header naming the account a save or load is for (server/auth.ts otherAccount): the server refuses it with 409
    "other-account" when the browser's session is now another account's (signed in from another tab) */
export const ACCOUNT_HEADER = "X-Dukkan-Account";
export const accountHeader = (owner: string | null = signedInAs()): Record<string, string> => (owner ? { [ACCOUNT_HEADER]: encodeURIComponent(owner) } : {});
/* Sent with every save from this version of the page (server/auth.ts CLIENT_HEADER): such a save always names its
   account too, so the server refuses one that does not. A tab opened before this version sends neither, and is not refused. */
const CLIENT_HEADER = "X-Dukkan-Client";

/* ---------------- the account's email changed (Settings.tsx) ----------------
   The browser keeps everything under the account's email. A save, a confirmation or a merge that started under the old
   email belongs to the same account under its new one: `follow` gives the email it goes by now. */
const renamed = new Map<string, string>();
const follow = (owner: string | null): string | null => (owner ? renamed.get(owner) ?? owner : null);
const revsKeyOf = (owner: string) => `bastah-revs:${owner}`;

/* the other "bastah-<name>:<email>" keys kept beside the store (forgetAccount.ts has the whole list): the support ticket
   drafts (ticketDrafts.ts), when this browser first saw the account (TwoStepPrompt.tsx: the 2-step reminder's clock) and
   the "Use here" message between tabs (oneTab.ts). Left under the old email, nothing would read them again, and the next
   sign-in would remove them as another account's. */
const NAMED_BESIDE = ["bastah-ticket-drafts:", "bastah-2fa-first-seen:", "bastah-tab-message:"];
/* this tab's sends held for Undo, "<key>:<email>", each naming its account inside too (heldSend.tsx keepDraft) */
const HELD_SENDS = [/^seen-ticket-draft:/, /^seen-bug-draft:/, /^seen-reply-draft-\d+:/];

const dropKey = (k: string) => {
  try {
    window.localStorage.removeItem(k);
  } catch {
    /* storage blocked */
  }
};
/* One key under its new name. The old one goes first, since a nearly full browser has no room for both; with no room for
   the new name either (a longer email), it is put back as it was: false. */
function moveKey(from: string, to: string): boolean {
  try {
    const ls = window.localStorage;
    const v = ls.getItem(from);
    if (v === null) return true;
    ls.removeItem(from);
    try {
      ls.setItem(to, v);
    } catch {
      ls.setItem(from, v);
      return false;
    }
  } catch {
    /* storage blocked: what waits still goes from memory */
  }
  return true;
}

/** Moves this browser's waiting changes, saved versions, ticket drafts and the rest it keeps for the account to its new
    email (the store itself is moved by Settings.tsx). Saves already taken under the old email go on under the new one. */
export function renameAccount(from: string, to: string) {
  if (!from || !to || from === to) return;
  renamed.delete(to);
  renamed.forEach((v, k) => v === from && renamed.set(k, to));
  renamed.set(from, to);
  /* each on its own, one that can't be moved never stops the others. No room for one of them: the versions are kept
     shorter (keepBases), which leaves room for it. */
  const bases = readBases(from);
  if (Object.keys(bases).length) {
    dropKey(basesKey(from));
    keepBases(to, bases);
  }
  for (const name of [outboxKey, revsKeyOf, ...NAMED_BESIDE.map((p) => (owner: string) => p + owner)])
    for (let short = 1; !moveKey(name(from), name(to)) && short <= 2; short++) keepBases(to, bases, short);
  try {
    const ss = window.sessionStorage;
    const keys = Array.from({ length: ss.length }, (_, i) => ss.key(i)).filter((k): k is string => !!k && k.endsWith(`:${from}`) && HELD_SENDS.some((p) => p.test(k)));
    for (const k of keys) {
      const raw = ss.getItem(k);
      if (raw === null) continue;
      let v = raw;
      try {
        const d = JSON.parse(raw) as Record<string, unknown>;
        /* it is only ever given back to the account it names */
        if (d && typeof d === "object" && d.owner === from) v = JSON.stringify({ ...d, owner: to });
      } catch {
        /* not ours to read: moved as it is */
      }
      ss.setItem(`${k.slice(0, -from.length)}${to}`, v);
      ss.removeItem(k);
    }
  } catch {
    /* storage blocked: nothing kept to move */
  }
}

/* While the account's email is being changed nothing is sent: a save naming the old email would be refused as another
   account's and stop this tab. Changes made meanwhile wait (and are in the outbox) and go once it is over. */
let paused = 0;
/** Holds this tab's saves back; gives the function that lets them go again */
export function pauseSaves(): () => void {
  paused++;
  let done = false;
  return () => {
    if (done) return;
    done = true;
    paused = Math.max(0, paused - 1);
    if (!paused && pending.size) schedule(300);
  };
}

/* ---------------- the outbox ----------------
   { key: mark } in localStorage, per account, for each change not confirmed by the server yet. Only the key's name is
   kept: its value is the account's own copy in this browser. Each change gets a new mark, so a confirmation of an
   older value (this tab's, or another tab's) never crosses out a newer change of the same key. `marks` are this tab's
   own changes still unconfirmed (they decide the leave warning). */
const marks = new Map<string, string>();
const outboxKey = (owner: string) => `bastah-outbox:${owner}`;
const newMark = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

function readOutbox(owner: string): Record<string, string> {
  try {
    const v = JSON.parse(localStorage.getItem(outboxKey(owner)) ?? "{}") as Record<string, unknown>;
    return v && typeof v === "object" ? (Object.fromEntries(Object.entries(v).filter(([, m]) => typeof m === "string")) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function editOutbox(owner: string, change: (o: Record<string, string>) => void) {
  try {
    const o = readOutbox(owner);
    change(o);
    if (Object.keys(o).length) localStorage.setItem(outboxKey(owner), JSON.stringify(o));
    else localStorage.removeItem(outboxKey(owner));
  } catch {
    /* storage full or blocked: the change still goes from memory, it only can't outlive this page */
  }
}

/** Deletes the outbox of every account but `keep` (null: all of them). An account signing in or up here: changes another
    account left unsent in this browser are never sent under this one, and are not kept for later either. */
export function forgetOutboxes(keep: string | null) {
  try {
    const ls = window.localStorage;
    const all = Array.from({ length: ls.length }, (_, i) => ls.key(i)).filter((k): k is string => !!k && (k.startsWith("bastah-outbox:") || k.startsWith("dukkan-outbox:")));
    all.forEach((k) => k !== (keep && outboxKey(keep)) && k !== (keep && oldName(outboxKey(keep))) && ls.removeItem(k));
  } catch {
    /* storage blocked */
  }
}

/** Whether this key, not in this browser, was removed here (and the server not told yet, or told while a page asked it
    for the store): any other key that is not here only never came, or had no room */
export const removedHere = (k: string) => accountValue(k) === null && (removals.has(k) || (inOutbox(k) && !noRoomFor(k)));
const removals = new Set<string>();

const inOutbox = (k: string) => {
  const me = signedInAs();
  return !!me && k in readOutbox(me);
};

/* The server took this change, or refused it for good: it is no longer waiting (unless a newer change of it is, or it was
   put back to go again: a list merged with the server's, see mergeStale) */
function settle(owner: string | null, k: string, mark: string | undefined) {
  if (!mark || pending.has(k)) return;
  if (marks.get(k) === mark) {
    marks.delete(k);
    replay.delete(k);
  }
  const o = follow(owner);
  if (o) editOutbox(o, (box) => box[k] === mark && delete box[k]);
}

/* A failed save goes back to wait only for the account that made it, and only while that account is still the one
   signed in here: never under another account, nor with none. Otherwise it stays in its own account's outbox, and goes
   when that account signs in here again. */
function putBack(owner: string | null, k: string, v: string | null) {
  const o = follow(owner);
  if (!o || o !== signedInAs() || pending.has(k)) return;
  pending.set(k, v);
}

/* The keys this tab put back to wait from the outbox (resumeSaves) and has not changed itself since: for the keys that
   are not lists (VERSION_KEYS), their save names the version of the server's copy they were made from, so a page that
   closed long ago never puts its older value over what another device saved since. */
const replay = new Set<string>();

/* This tab's session is gone (signed out here or in another tab, another account signed in, the store suspended):
   nothing more is sent from it, since the browser's cookie may now be another account's. What is still waiting stays
   in the account's outbox, and goes once that same account signs in again (accounts.ts signedIn). */
let halted = false;
/** Stops this tab's saves for good (see `halted`); leaving is not held up either */
export function stopSaves() {
  halted = true;
  if (timer) clearTimeout(timer);
  timer = null;
}
/* what accounts.ts does when a save or load is answered "signed out" (it sends the tab to sign in, or to the suspended page) */
let onLost: (() => void) | null = null;
export const whenSignedOut = (fn: () => void) => {
  onLost = fn;
};
/** A save or load of this tab was answered "signed out" or "other account" (also from media.ts) */
export function lostSession() {
  stopSaves();
  if (onLost) onLost();
  else void bounceIfSuspended();
}
/* Whether this tab may save the account's data: only its one active Bastah tab may (oneTab.ts). Another one sends
   nothing and keeps nothing waiting. */
let gate: () => boolean = () => true;
export const gateSaves = (fn: () => boolean) => {
  gate = fn;
};

/* the page reloads itself on purpose (accounts.ts syncOnOpen): what is still waiting is in the outbox and goes on that load */
let leavingOnPurpose = false;
export const leaveWithoutAsking = () => {
  leavingOnPurpose = true;
};
/** True when this tab is being left on purpose (signed out, or reloading itself): a page with work not sent keeps it
    but does not ask the browser to hold the leave (components/Support.tsx drafts) */
export const leaveUnasked = () => halted || leavingOnPurpose;

function listen() {
  if (listening || typeof window === "undefined") return;
  listening = true;
  /* closing the tab or switching away: send what is left straight away */
  window.addEventListener("pagehide", () => void flushSaves({ quick: true }));
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && void flushSaves({ quick: true }));
  /* leaving while a change of this tab is still waiting or on its way: the browser asks first ("leave site?"). The
     outbox would send it on the next load anyway, but only if he comes back. */
  window.addEventListener("beforeunload", (e) => {
    if (halted || leavingOnPurpose || !marks.size || !gate()) return;
    e.preventDefault();
    e.returnValue = "";
  });
  /* the connection is back: what waits goes now, not after the longer wait between tries */
  window.addEventListener("online", () => pending.size && schedule(300));
}

/* The keys whose copy the server refused while this browser still has it: { the account, the copy }. A page writing that
   same copy again is no change (demoSandbox.ts), so nothing would go and the Save button would say "Saved" with nothing
   sent. It is noted, and only the next Save pressed (sendNow) sends it again: never a page that writes its data as it
   opens, or on hearing of the refusal. */
const refusedCopies = new Map<string, { owner: string; v: string }>();
const writtenAgain = new Set<string>();
/* when a page last wrote a key again as it was: a Save pressed with it put a refused change back (notSaved.ts) */
const sameAt = new Map<string, number>();
/* when each change was made, by its mark (notSaved.ts stamp) */
const madeAt = new Map<string, number>();
function noteRefusedCopy(owner: string | null, k: string, sent: string) {
  const me = follow(owner);
  if (me && signedInAs() === me && !pending.has(k) && accountValue(k) === sent) refusedCopies.set(k, { owner: me, v: sent });
}
/** The page wrote again exactly what this browser already has (demoSandbox.ts) */
export function sameWritten(key: string, value: string) {
  sameAt.set(key, Date.now());
  const r = refusedCopies.get(key);
  if (r && r.owner === signedInAs() && r.v === value) writtenAgain.add(key);
}
/* a Save pressed: the refused copies written again since go again */
function sendRefusedAgain() {
  for (const k of [...writtenAgain]) {
    writtenAgain.delete(k);
    const r = refusedCopies.get(k);
    if (r && r.owner === signedInAs() && accountValue(k) === r.v) queueSave(k, r.v);
  }
}

/* For each key changed here: whether the change before its last one was still unconfirmed then (see saveNowWhy) */
const waitedBefore = new Map<string, boolean>();

/** A change to the signed-in account's data (the key without its acct: prefix) */
export function queueSave(key: string, value: string | null) {
  noteChange(key);
  if (value === null) removals.add(key);
  else removals.delete(key);
  failedWrites.delete(key);
  /* not the account's active tab: nothing of it is sent */
  if (!gate()) return;
  refusedCopies.delete(key);
  tooBig.delete(key);
  writtenAgain.delete(key);
  sameAt.delete(key);
  waitedBefore.set(key, pending.has(key) || marks.has(key) || onTheWay.has(key) || inOutbox(key));
  pending.set(key, value);
  /* this tab's own change now: saved as before */
  replay.delete(key);
  const owner = signedInAs();
  if (owner) {
    const mark = newMark();
    madeAt.set(mark, stamp());
    marks.set(key, mark);
    editOutbox(owner, (o) => (o[key] = mark));
  }
  listen();
  schedule(800);
  /* no connection: said now (a save already on its way when the connection dropped can take long to fail) */
  if (typeof navigator !== "undefined" && navigator.onLine === false) waiting(true);
}

/** Puts back to wait the changes of this account that a page left in the outbox when it closed or reloaded before the
    server confirmed them, and sends them now. Once per page load, and only once the session is known to be this
    account's (accounts.ts syncOnOpen, through resendOldPictures): another account's outbox is never read. */
let resumed: string | null = null;
export function resumeSaves() {
  const me = signedInAs();
  if (!me || halted || !gate() || resumed === me) return;
  resumed = me;
  let any = false;
  const kept = readOutbox(me);
  /* a browser-only key left waiting by an older page (bastah-... before they were shared, components/browserKeys.ts):
     the server refuses it, so it is crossed out, never sent */
  const own = Object.keys(kept).filter(browserOnlyKey);
  if (own.length) editOutbox(me, (o) => own.forEach((k) => delete o[k]));
  for (const [k, mark] of Object.entries(kept)) {
    if (browserOnlyKey(k)) continue;
    /* not here for want of room: never sent as his removal of it */
    if (missingHere(k)) continue;
    /* this tab already has its own change of it on the way */
    if (pending.has(k) || marks.has(k)) continue;
    pending.set(k, accountValue(k));
    marks.set(k, mark);
    replay.add(k);
    any = true;
  }
  if (!any) return;
  listen();
  schedule(0);
}

function schedule(ms: number) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void flushSaves(), ms);
}

/** Keeps the keys that hold picture data from being sent while a picture is being cut (each cut would become a file).
    Gives the function that ends the wait. */
export function holdPictureSaves(): () => void {
  holds++;
  let done = false;
  return () => {
    if (done) return;
    done = true;
    holds = Math.max(0, holds - 1);
    if (!holds && pending.size) schedule(300);
  };
}

/** True while a picture is being cut (see holdPictureSaves) */
export const pictureSavesHeld = () => holds > 0;
/* while a Save he pressed is sending (sendNow): a picture still being cut does not hold it up. The preview already shows
   each cut as he moves it, and that is what Save keeps (a later cut is saved by the next Save); waiting for the crop box
   instead left the button saying «جارٍ الحفظ» for a minute and a half with nothing sent (tester b5) */
let saveNowPressed = 0;

/** Fired on window when the server refused a save for good; detail is its answer ("slug-taken", "suspended", "not-ready", "too-big",
    "invalid", "media-full" when the store's space for pictures is full, or "media-day" when it sent all it may in a day),
    or when this browser has no room for a list the server has ("no-room": noRoomKeys) */
export const SAVE_REFUSED = "bastah-save-refused";
const refused = (why: string) => window.dispatchEvent(new CustomEvent(SAVE_REFUSED, { detail: why }));

/** Fired on window when the server confirmed a save; detail is the keys it now has (string[]) */
export const SAVES_CONFIRMED = "bastah-saves-confirmed";

/** Fired on window when changes could not reach the server and wait to be sent again (detail true: no connection, or
    the server is busy), and when they have gone since (detail false). SaveNotice.tsx says so. */
export const SAVE_WAITING = "bastah-save-waiting";
let waitingNow = false;
/* the last save sent had no answer, whatever the note still says of other changes: what a Save button goes by */
let unheard = false;
const waiting = (on: boolean) => {
  unheard = on;
  if (on === waitingNow || typeof window === "undefined") return;
  waitingNow = on;
  window.dispatchEvent(new CustomEvent(SAVE_WAITING, { detail: on }));
};
/* A save was answered: the note goes once no change of this tab is waiting, on its way or still unconfirmed, whichever
   save took the last one (the ordinary one, the quick one as the tab hides, or one key on its own) */
const nothingWaits = () => {
  if (!pending.size && !onTheWay.size && !marks.size) waiting(false);
};

/** What the server said was missing the last time it refused a save as "not-ready" (app/api/store PUT: `missing`, and
    `why`: components/sellWhy.ts), read by SaveNotice.tsx when SAVE_REFUSED says "not-ready", to name exactly what this
    store is missing. Raw as the server sent it: the reader cleans it (sellWhy.ts cleanWhy). */
let notReadyReason: { missing: unknown; why: unknown } = { missing: null, why: null };
export const lastNotReady = () => notReadyReason;

/** Fired on window when the server did not keep a theme put on the store because it is a paid one this store has not
    bought (app/api/store PUT "theme-not-bought"); detail is the theme's id. The page also fires it when it stops such a
    change itself before saving anything (the designer, My themes). SaveNotice.tsx says so, with a way to buy it. */
export const THEME_NOT_BOUGHT = "bastah-theme-not-bought";

/* his themes with none in use (Bastah's default), for a refused save of them when the server had none yet */
function themesWithoutActive(v: string): string | null {
  try {
    const s = JSON.parse(v) as unknown;
    return s && typeof s === "object" && !Array.isArray(s) ? JSON.stringify({ ...(s as Record<string, unknown>), active: "" }) : null;
  } catch {
    return null;
  }
}

/* The keys a page could not keep here for want of room, and when: a Save pressed with one says it was not saved */
const failedWrites = new Map<string, number>();
const justFailed = (k?: string) => [...failedWrites].some(([x, at]) => (k === undefined || x === k) && Date.now() - at < 1_000);
/** This browser's storage is full: a change of `key` could not even be kept here. Said each time he presses (as "out of
    space"), once for all a press writes: the page goes on with what it shows. */
let toldFull = 0;
export function storageFull(key: string) {
  if (typeof window === "undefined") return;
  failedWrites.set(key, Date.now());
  changeNotKept();
  noteNotSaved("too-big", key);
  if (Date.now() - toldFull < 1_000) return;
  toldFull = Date.now();
  refused("too-big");
}

/** The keys of the signed-in account that have a change the server has not confirmed yet: the server's copy of them is
    older than this browser's, so it must not be put over them */
export function waitingKeys(): Set<string> {
  const me = signedInAs();
  return new Set([...Array.from(pending.keys()), ...(me ? Object.keys(readOutbox(me)) : [])]);
}

/** Sends the changes waiting to go. Resolves once the server has them (or they could not be sent). `quick`: the tab is
    closing or hidden, so they go at once as they are (no picture is sent on its own first; the server moves them). */
export function flushSaves(o: { quick?: boolean } = {}): Promise<void> {
  if (timer) clearTimeout(timer);
  timer = null;
  if (halted || paused || !gate()) return running ?? Promise.resolve();
  const owner = signedInAs();
  /* nobody signed in here any more: nothing is sent with no account (each change is still in its own account's outbox,
     for that account's next sign-in) */
  if (!owner) {
    pending = new Map();
    return running ?? Promise.resolve();
  }
  /* taken now, not when the save before it is done: the caller may sign out or drop what is left right after */
  const batch = pending;
  pending = new Map();
  if (!batch.size) return running ?? Promise.resolve();
  const n = ++taken;
  batch.forEach((_, k) => latest.set(k, n));
  /* the mark of each change taken, so its confirmation crosses out only that change */
  const sent = new Map(Array.from(batch.keys(), (k) => [k, marks.get(k)] as const));
  if (o.quick) return track(sendBatch(batch, n, owner, true, sent));
  const mine: Promise<void> = track((running ?? Promise.resolve()).then(() => sendBatch(batch, n, owner, false, sent)));
  running = mine;
  void mine.finally(() => {
    if (running === mine) running = null;
  });
  return mine;
}

/* the saves being sent, the quick ones too, until what became of them is known: a Save pressed waits for them */
const going = new Set<Promise<void>>();
function track(p: Promise<void>): Promise<void> {
  going.add(p);
  const over = () => void going.delete(p);
  p.then(over, over);
  return p;
}

/** Sends the changes waiting to go now, and says how it went, for a Save button that shows it (StatefulButton.tsx):
    "ok" when the server has them (or nobody is signed in here: only this browser keeps them), "refused" when the server
    refused one for good (SaveNotice.tsx says why), "waiting" when they could not reach it and wait to be sent again on
    their own (no connection, the server busy, the session gone: SaveNotice.tsx says so too).
    `linkAside`: the form pressed does not hold the store link (useSendSave.ts), so a link the server refused, with
    everything else kept, is not its failure: SaveNotice.tsx says the link was not saved, and the button that it saved. */
export async function sendNow(o: { linkAside?: boolean } = {}): Promise<"ok" | "refused" | "waiting"> {
  if (typeof window === "undefined") return "ok";
  let no = false;
  /* what his plan held back ("plan-..."), a picture with no room as a file ("media-...": it stays where it was), and one
     the server no longer has ("picture-gone"), are said beside a save the server did keep: not a refused one, which the button would ask him to send again */
  const hear = (e: Event) => {
    const why = String((e as CustomEvent<unknown>).detail);
    if (!why.startsWith("plan-") && !/^(background-(day|full|later)|media-(day|full)|picture-gone.*)$/.test(why) && !(o.linkAside && (why === "slug-taken" || why === "slug-reserved"))) no = true;
  };
  window.addEventListener(SAVE_REFUSED, hear);
  saveNowPressed++;
  /* what an earlier save met is not this one's answer (its page may write the change just after the press) */
  unheard = false;
  const pressed = stamp();
  const same = [...sameAt].filter(([, at]) => Date.now() - at < 1_000).map(([k]) => k);
  sameAt.clear();
  try {
    /* the form just pressed wrote a list this browser has no room for: not saved */
    if (Date.now() - noRoomAt < 1_000 || justFailed()) no = true;
    noRoomAt = 0;
    sendRefusedAgain();
    await flushSaves();
    /* (a page that writes its list just after the press) */
    if (!no) sendRefusedAgain();
    /* A key put back to wait for its pictures (one still being cut, or still too big until its pictures have gone as
       files) is not on the server yet, though the send above is over: the Save button keeps saying it saves until it is
       (at most a minute and a half), so the store a visitor loads right after "Saved" is the saved one (QA: new picture
       tiles reached the live store about 2 minutes after the button said saved). The same for a list merged with another
       device's, which goes again at once, and for a save sent as the tab was hidden. */
    const until = Date.now() + 90_000;
    while (!no && !halted && !paused && gate() && Date.now() < until) {
      if (going.size) {
        await Promise.allSettled([...going]);
        continue;
      }
      if (unheard || !pending.size) break;
      await new Promise((r) => setTimeout(r, staleTries.size ? 300 : 1_500));
      if (pending.size) await flushSaves();
    }
    /* (one it wrote just after the press and could not keep) */
    if (justFailed()) no = true;
    failedWrites.clear();
  } finally {
    saveNowPressed--;
    window.removeEventListener(SAVE_REFUSED, hear);
  }
  if (no) return "refused";
  if (unheard || halted || pending.size) return "waiting";
  same.forEach((k) => notePutBack(k, pressed));
  return "ok";
}

/* A batch body above this goes key by key (the server reads at most 8 MB, and one key's problem must not stop the rest) */
const SPLIT = 1_000_000;
/* A key longer than this that still holds picture data is not sent as it is (the server would refuse it: it reads at most
   8 MB, and keeps at most 3 MB per key once the pictures are out) */
const WAIT_OVER = 7_000_000;

type Stale = { value: string | null; v: string };
/* a key the server did not keep while it kept the rest: a paid theme put on the store without a purchase
   (app/api/store PUT), with the server's copy of the key to put back */
type Held = { result?: string; theme?: string; value?: string | null; missing?: unknown; why?: unknown };
type Reply = { status: number; result: string; key?: unknown; planHeld?: { products?: number; limit?: number; nextOrder?: boolean; backgroundVideo?: boolean }; rewritten?: Record<string, string>; versions?: Record<string, string>; stale?: Record<string, Stale>; refused?: Record<string, Held>; gone?: Record<string, unknown>; missing?: unknown; why?: unknown } | null;

/* ---------------- the lists' versions (listMerge.ts) ----------------
   Per account, for each list of LIST_KEYS: the version of the server's copy this browser's copy goes on from, and the
   marks of its items then. Each save of a list names that version; a list the server has changed since comes back
   "stale" with its current copy, is merged item by item (and field by field) and sent again (at most 3 times, then the
   page says so). */
type Base = { v: string } & ListMarks;
/* `s`: the marks of what was sent from here and not confirmed yet (noteSent), by item id for a list, under "" for the rest.
   The answer of a save the server kept may be lost: what it has then is his own, also after the page loaded again. */
type Sent = Record<string, number[]>;
const basesKey = (owner: string) => `bastah-base:${owner}`;

/* A key's base: its version, and for a list the marks of its items and of their fields as in `text` */
function baseOf(k: string, v: string, text: string | null | undefined): Base {
  const marks = LIST_KEYS.has(k) ? marksOf(text) : null;
  return marks ? { v, ...marks } : { v, m: {} };
}

/* the bases there was no room to keep at all, even at their shortest: this page goes on with them */
let unkept: { owner: string; all: Record<string, Base> } | null = null;
function readBases(owner: string): Record<string, Base> {
  if (unkept?.owner === owner) return unkept.all;
  try {
    const v = JSON.parse(localStorage.getItem(basesKey(owner)) ?? "{}") as Record<string, Base>;
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

/* Keeps the account's bases. Storage full: without the field marks (an item both sides changed is then taken whole from
   the side saved now, as before they were kept), then with the versions alone (a list changed elsewhere is then merged
   keeping every item of both), so a list is never left with no version at all. */
function keepBases(owner: string, all: Record<string, Base>, shorter = 0) {
  for (const cut of [(b: Base) => b, (b: Base) => ({ v: b.v, m: b.m, ...(b.s ? { s: b.s } : {}) }), (b: Base) => ({ v: b.v, m: {}, ...(b.s ? { s: b.s } : {}) })].slice(shorter))
    try {
      localStorage.setItem(basesKey(owner), JSON.stringify(Object.fromEntries(Object.entries(all).map(([k, b]) => [k, cut(b)]))));
      unkept = null;
      return;
    } catch {
      /* no room: shorter */
    }
  unkept = { owner, all };
}

function writeBases(owner: string, change: Record<string, Base>) {
  /* only for the account signed in here: a save answered after a log out (accounts.ts forgetAccount) never writes
     anything of the account back into this browser. A change still waiting keeps the version it was made from. */
  if (owner !== signedInAs() || accountFrozen()) return;
  keepBases(owner, { ...readBases(owner), ...change });
}

/** Notes the versions of the server's lists this browser now holds (accounts.ts, after it took the server's copy).
    `keep`: lists it kept its own copy of (a change still waiting): their version stays the one that change goes on from. */
export function adoptVersions(data: Record<string, string>, versions: unknown, keep: Set<string>) {
  const owner = signedInAs();
  if (!owner || !versions || typeof versions !== "object") return;
  const v = versions as Record<string, unknown>;
  const change: Record<string, Base> = {};
  [...Array.from(LIST_KEYS), ...Array.from(VERSION_KEYS)].forEach((k) => {
    if (keep.has(k)) return;
    if (typeof v[k] === "string") change[k] = baseOf(k, v[k] as string, data[k]);
    /* none on the server: a save of it must find none there either */
    else if (!(k in data)) change[k] = { v: "", m: {} };
  });
  writeBases(owner, change);
}

/* ---------------- a store too big for this browser ----------------
   A browser keeps a few million characters for a site. A key of the store that does not fit is not here at all, and the
   pages read it as empty: a list saved from that would go over the whole one on the server. So it is marked in the
   account's bases with a version no server copy ever has (they live and go with the account's copy), nothing of it is
   written or sent from here (demoSandbox.ts setItem), and the page says so. Each time the store is taken from the server
   it is tried again: once it fits, or in a browser with more room, the mark goes. */
const NO_ROOM = "no-room";
/* room kept for the marks while the store is written: never sent, gone once they are */
const ROOM = "";

/** The keys of the account's store this browser had no room for */
export function noRoomKeys(): string[] {
  const me = signedInAs();
  return me ? Object.entries(readBases(me)).filter(([k, b]) => k !== ROOM && b?.v === NO_ROOM).map(([k]) => k) : [];
}
/** Whether the server has this key and this browser had no room for it (asked only for a key that is not here) */
export const noRoomFor = (k: string): boolean => noRoomKeys().includes(k);
const missingHere = (k: string) => accountValue(k) === null && noRoomFor(k);
/** Says that part of the store is not in this browser (SaveNotice.tsx), when it is so */
export const sayNoRoom = () => void (noRoomKeys().length && refused(NO_ROOM));
/* when a page last wrote such a key: a Save pressed with it says it was not saved (sendNow) */
let noRoomAt = 0;
/** A page wrote a key this browser has no room for (demoSandbox.ts, which does not keep it) */
export function noRoomWrite() {
  noRoomAt = Date.now();
  refused(NO_ROOM);
}

/** Puts the store as the server has it into this browser (`data` with the keys in `keep` as this browser has them), with
    its versions, and marks what did not fit. Gives the keys that did not. */
export function holdStore(server: Record<string, string>, data: Record<string, string>, versions: unknown, keep: Set<string>): Set<string> {
  const owner = signedInAs();
  if (!owner || accountFrozen()) return new Set();
  const out = new Set(
    replaceAccountData(server, () => {
      writeBases(owner, { [ROOM]: { v: "x".repeat(2_000), m: {} } });
      adoptVersions(data, versions, keep);
    }),
  );
  noteNoRoom(out);
  return out;
}

/** Marks exactly these keys as the ones this browser has no room for */
export function noteNoRoom(out: Set<string>) {
  const owner = signedInAs();
  if (!owner || accountFrozen()) return;
  const all = readBases(owner);
  const next = Object.fromEntries(Object.entries(all).filter(([k, b]) => k !== ROOM && b?.v !== NO_ROOM && !out.has(k)));
  out.forEach((k) => (next[k] = { v: NO_ROOM, m: {} }));
  if (!out.size && Object.keys(next).length === Object.keys(all).length) return;
  keepBases(owner, next);
}
/** Marks these keys too, beside the ones already marked, and says it */
export function addNoRoom(more: string[]) {
  if (!more.length) return;
  noteNoRoom(new Set([...noRoomKeys(), ...more]));
  sayNoRoom();
}

const staleTries = new Map<string, number>();

/* The marks of the list items this tab sent that the server has not confirmed yet, per account and list. A save whose
   answer was lost may still have been kept, so the server's list can hold this tab's own copy of an item: that copy is
   what this tab's newer one goes on from (its base), not another device's change. Without this, an item added and then
   edited before the answer came would be kept twice, and one edited and then removed would come back (mergeStale). */
const sentItems = new Map<string, Map<string, Set<number>>>();
const sentKey = (owner: string, k: string) => `${owner}\n${k}`;
function noteSent(owner: string, set: Record<string, string>) {
  for (const [k, v] of Object.entries(set)) {
    if (!LIST_KEYS.has(k)) continue;
    const m = listMarks(v);
    if (!m) continue;
    const ids = sentItems.get(sentKey(owner, k)) ?? new Map<string, Set<number>>();
    for (const [id, h] of Object.entries(m)) ids.set(id, (ids.get(id) ?? new Set<number>()).add(h));
    sentItems.set(sentKey(owner, k), ids);
  }
  keepSent(owner, set);
}
/* ...and beside the versions, for a page that loads again before the answer (Base `s`): only what differs from what the
   server had, so it stays small, and never in place of anything when this browser is full */
function keepSent(owner: string, set: Record<string, string>) {
  if (owner !== signedInAs() || accountFrozen()) return;
  const all = { ...readBases(owner) };
  let any = false;
  for (const [k, v] of Object.entries(set)) {
    const list = LIST_KEYS.has(k);
    if (!list && !VERSION_KEYS.has(k)) continue;
    const now = list ? listMarks(v) : { "": textMark(v) };
    const base = all[k] ?? { v: "", m: {} };
    const s: Sent = { ...base.s };
    for (const [id, h] of Object.entries(now ?? {})) {
      if (list && base.m?.[id] === h) continue;
      if (!s[id]?.includes(h)) {
        s[id] = [...(s[id] ?? []), h].slice(-4);
        any = true;
      }
    }
    /* (a key that is not a list and has no version here keeps none: its save names none, as before) */
    if (Object.keys(s).length && (list || all[k])) all[k] = { ...base, s };
  }
  if (!any) return;
  if (unkept?.owner === owner) return void (unkept = { owner, all });
  try {
    localStorage.setItem(basesKey(owner), JSON.stringify(all));
  } catch {
    /* no room: this page still knows */
  }
}
/* whether the server's copy of a key that is not a list is one sent from here, its answer lost */
const ownText = (base: Base | undefined, v: string | null): boolean => v !== null && !!base?.s?.[""]?.includes(textMark(v));
/* The same for the design, which is not a list: the copies of it this tab sent that the server has not confirmed yet, per
   account, oldest first (at most a few: each confirmation drops it and the older ones). A save whose answer was lost
   (the connection dropped after the server kept it) leaves the design's version behind, so the next save comes back
   "stale" with that very copy: his own, not another window's (takeTheirs). */
const sentDesigns = new Map<string, string[]>();
function noteSentDesign(owner: string, set: Record<string, string>) {
  const v = set[DESIGN_KEY];
  if (typeof v !== "string") return;
  const list = (sentDesigns.get(owner) ?? []).filter((x) => x !== v);
  list.push(v);
  sentDesigns.set(owner, list.slice(-4));
}
/* whether `v` is a copy of the design this tab sent, unconfirmed; `drop`: the server now holds it, so it and the ones
   sent before it are forgotten */
function ownDesign(owner: string, v: string, drop: boolean): boolean {
  const list = sentDesigns.get(owner);
  const i = list ? list.lastIndexOf(v) : -1;
  if (i >= 0 && drop && list) {
    if (i === list.length - 1) sentDesigns.delete(owner);
    else sentDesigns.set(owner, list.slice(i + 1));
  }
  return i >= 0;
}

/* the base marks, with each server item that is a copy this tab sent counted as the base (its fields' marks too) */
function withOwnCopies(owner: string, k: string, base: Base, theirs: string | null): ListMarks {
  const ids = sentItems.get(sentKey(owner, k));
  const now = ids || base.s ? listMarks(theirs) : null;
  if (!now) return base;
  const own = new Set<string>();
  for (const [id, h] of Object.entries(now)) if (ids?.get(id)?.has(h) || base.s?.[id]?.includes(h)) own.add(id);
  return withItemsOf(base, theirs, own);
}

/* The server's list changed since this copy (another device saved it): merged item by item with this browser's newest
   copy, shown, and sent again with the server's version. A list that can not be merged goes whole, as before. A list this
   browser made without ever having the server's (no version, or "" for none there) never goes over it: every item of both
   is kept, and one that can't be merged, or has no room here merged, leaves the server's as it is.
   False when this tab is no longer that account's (signed out while the save was on its way): the change is not
   dropped, it stays in the account's outbox and is merged after its next sign-in here. */
function mergeStale(who: string | null, k: string, sent: string, theirs: Stale): boolean {
  const owner = follow(who);
  if (!owner || signedInAs() !== owner || halted) return false;
  const tries = (staleTries.get(k) ?? 0) + 1;
  if (tries > 3) {
    /* still changing under it: not kept. A reload brings the server's list (this tab takes it again) */
    staleTries.delete(k);
    settle(owner, k, marks.get(k));
    noteRefusedCopy(owner, k, sent);
    noteNotSaved("stale", k);
    try {
      sessionStorage.removeItem("bastah-synced");
    } catch {
      /* storage blocked */
    }
    refused("stale");
    return true;
  }
  staleTries.set(k, tries);
  const mine = accountValue(k) ?? sent;
  const base = readBases(owner)[k] ?? { v: "", m: {} };
  const unseen = !base.v && theirs.value !== null && listMarks(theirs.value) !== null;
  const merged = mergeList(k, withOwnCopies(owner, k, base, theirs.value), mine, theirs.value);
  const next = merged ?? mine;
  const held = next === mine || replaceAccountValue(k, next, mine);
  if (unseen && !pending.has(k) && (merged === null || (!held && accountValue(k) === mine))) {
    staleTries.delete(k);
    settle(owner, k, marks.get(k));
    if (merged !== null || !restoreAccountValue(k, theirs.value, mine)) {
      restoreAccountValue(k, null, mine);
      addNoRoom([k]);
    } else {
      writeBases(owner, { [k]: baseOf(k, theirs.v, theirs.value) });
      noteNotSaved("stale", k, { mine, kept: theirs.value });
      refused("stale");
    }
    showAgain(k);
    return true;
  }
  if (held) {
    writeBases(owner, { [k]: baseOf(k, theirs.v, theirs.value) });
    /* the pages showing it read it again: the other device's items appear */
    if (next !== mine) showAgain(k);
    pending.set(k, next);
    /* an order another device deleted and this one moved on is live: Bastah's record of its deletion goes */
    const live = k === "seen-orders" ? deletionsUndone(theirs.value, next) : [];
    if (live.length) void import("./orderDeletions").then((m) => live.forEach((id) => m.unlogDeletion(id)));
  } else {
    /* the page changed it meanwhile: that newer copy goes with the old version, comes back stale, and is merged then */
    pending.set(k, accountValue(k) ?? mine);
  }
  schedule(300);
  return true;
}

/* A key put back from the outbox, as it was before its picture data was sent as files (picturesOutOf, in sendBatch):
   { out: what went, src: the copy with the picture data }. The server kept the lost save's pictures from the data
   itself, and the browser may have made each picture smaller before sending it, so the two files differ: takeTheirs
   compares the server's copy with the data. Only the keys being sent; cleared once answered. */
const withPictureData = new Map<string, { out: string; src: string }>();

/** True when `theirs` is `mine` with some picture data (data:image/...) replaced by file addresses (/media/<id>), and
    nothing else different. Only the places that held picture data may differ, so another device's change of a picture
    already kept as a file, or of anything else, is never taken for this one. */
function sameButFiles(mine: string, theirs: string): boolean {
  if (!mine.includes("data:image/")) return false;
  let a: unknown;
  let b: unknown;
  try {
    a = JSON.parse(mine);
    b = JSON.parse(theirs);
  } catch {
    return false;
  }
  const same = (x: unknown, y: unknown, depth: number): boolean => {
    if (depth > 40) return false;
    if (typeof x === "string" && typeof y === "string") return x === y || (x.startsWith("data:image/") && /^\/media\/[A-Za-z0-9_-]{24}$/.test(y));
    if (Array.isArray(x)) return Array.isArray(y) && x.length === y.length && x.every((v, i) => same(v, y[i], depth + 1));
    if (x && typeof x === "object") {
      if (!y || typeof y !== "object" || Array.isArray(y)) return false;
      const kx = Object.keys(x);
      const ky = Object.keys(y);
      return kx.length === ky.length && kx.every((k) => Object.hasOwn(y, k) && same((x as Record<string, unknown>)[k], (y as Record<string, unknown>)[k], depth + 1));
    }
    return x === y;
  };
  return same(a, b, 0);
}

/* A key that is not a list (VERSION_KEYS), put back from the outbox, that another device saved after this browser's
   copy was made: the server keeps its newer copy and this browser takes it (a design sent is kept as the designer's
   draft first), and the page says some changes were not saved. False as for mergeStale: it stays in the outbox.
   The design comes here from any save (see request: it always names its version), so it is told apart: the page says
   exactly that the design was changed in another window or device (DESIGN_CHANGED_ELSEWHERE: the designer, when open,
   says it itself and offers to load the newest design or save its own over it), and its version moves to the server's
   only once this browser holds the server's copy. A newer change of it made since this one went then still names the
   older version, comes back "stale" too and is told then: never put over the other window's design without a word. */
function takeTheirs(who: string | null, k: string, sent: string, theirs: Stale, quiet = false, theme = ""): boolean {
  const owner = follow(who);
  if (!owner || signedInAs() !== owner || halted) return false;
  const design = k === DESIGN_KEY;
  const own = typeof theirs.value === "string" && ownText(readBases(owner)[k], theirs.value);
  const takeVersion = () => writeBases(owner, { [k]: { v: theirs.v, m: {} } });
  if (!design) takeVersion();
  /* the server already has exactly this copy: it is this browser's own save (sent as the tab closed, kept, its answer
     lost), not another device's. Saved: it goes on from the server's version, and nothing is said */
  if (theirs.value === sent) {
    if (design) {
      takeVersion();
      ownDesign(owner, sent, true);
    }
    return true;
  }
  /* the same, but that save went with its picture data inside (sent as the tab closed, when they are not sent first)
     and the server kept each picture as a file: equal once every picture data of this copy is matched with a file
     address at the same place. This browser takes the server's copy (the files), and nothing is said. */
  const before = withPictureData.get(k);
  withPictureData.delete(k);
  if (typeof theirs.value === "string" && sameButFiles(before && before.out === sent ? before.src : sent, theirs.value)) {
    replaceAccountValue(k, theirs.value, sent);
    if (design) takeVersion();
    return true;
  }
  if (design) {
    /* the server's copy is an earlier save of this tab whose answer was lost (sentDesigns): his own work, not another
       window's. It goes on from the server's version, and the newest copy here goes again, without a word */
    if (typeof theirs.value === "string" && (ownDesign(owner, theirs.value, true) || own)) {
      takeVersion();
      if (accountValue(k) !== theirs.value) {
        pending.set(k, accountValue(k) ?? sent);
        schedule(300);
      }
      return true;
    }
    /* changed again here since it went: that newer copy is told about when it comes back stale (see above) */
    if (accountValue(k) !== sent) return true;
    if (!restoreAccountValue(k, typeof theirs.value === "string" ? theirs.value : null, sent)) return true;
    takeVersion();
    showAgain(k);
    /* the designer open in this tab says it itself (it cancels the event), and his work stays on its screen as changes
       not saved yet (it asks before he leaves them). Any other page (a theme put on from My themes) has the general
       note, and the design sent is kept as the designer's draft, which opens there next time. */
    if (window.dispatchEvent(new CustomEvent(DESIGN_CHANGED_ELSEWHERE, { cancelable: true }))) {
      keepRefusedDesign(sent, theme);
      noteNotSaved("design-stale", k, { mine: sent, kept: theirs.value });
      refused("design-stale");
    }
    return true;
  }
  /* the themes not kept only because the design saved with them was not: the design's note says it. Only the theme in use
     goes back; the rest of his goes again (themesBack) */
  if (quiet) {
    const kept = putThemesBack(theirs.value);
    if (kept !== null && kept !== theirs.value) {
      if (!pending.has(k)) pending.set(k, kept);
      schedule(300);
    }
    return true;
  }
  /* an earlier change of this very key from here, kept though its answer was lost: this newer one goes again over it */
  if (own) {
    if (!pending.has(k)) pending.set(k, accountValue(k) ?? sent);
    schedule(300);
    return true;
  }
  if (restoreAccountValue(k, typeof theirs.value === "string" ? theirs.value : null, sent)) showAgain(k);
  noteNotSaved("stale", k, { mine: sent, kept: theirs.value });
  refused("stale");
  return true;
}

function put(set: Record<string, string>, remove: string[], owner: string | null): Promise<Reply> {
  const p = request(set, remove, owner);
  const keys = [...Object.keys(set), ...remove];
  keys.forEach((k) => onTheWay.set(k, p));
  void p.then(() =>
    keys.forEach((k) => {
      noteChange(k);
      if (onTheWay.get(k) === p) onTheWay.delete(k);
    }),
  );
  return p;
}

async function request(set: Record<string, string>, remove: string[], owner: string | null): Promise<Reply> {
  /* the session is gone: nothing is sent (it stays in the outbox) */
  if (halted) return null;
  /* the account's email now (it may have changed since the save was taken: renameAccount) */
  const me = follow(owner);
  if (!me) return null;
  /* each list names the version of the server's copy it goes on from, and so does a key that is not a list when it
     comes from the outbox (see replay) */
  const bases = readBases(me);
  /* the design names it on every save, not only from the outbox: two windows (or devices) of the same store each open
     the designer on the design as it was, and the second Save would put its whole design over the first one's without
     a word (QA EDGE-035). Named, the server keeps it only when nobody saved the design since, and otherwise answers
     "stale" (takeTheirs: the designer says so and lets him choose).
     A list or the design with no version known here says "" (none on the server, as far as this page knows), also when a
     list is removed: the server's own, which this page never saw, is then never replaced or removed by it. The other
     keys with a version name it for a removal from the outbox too. */
  const based = (k: string) => LIST_KEYS.has(k) || k === DESIGN_KEY || (!!bases[k] && VERSION_KEYS.has(k) && replay.has(k));
  const base = Object.fromEntries([...Object.keys(set).filter(based), ...remove.filter((k) => LIST_KEYS.has(k) || (!!bases[k] && VERSION_KEYS.has(k) && replay.has(k)))].map((k) => [k, bases[k]?.v ?? ""]));
  const body = JSON.stringify(Object.keys(base).length ? { set, remove, base } : { set, remove });
  noteSent(me, set);
  noteSentDesign(me, set);
  /* keepalive lets the request finish if the tab closes while it is on its way. Browsers allow it only while all such
     requests still on their way carry at most 64 KiB together, counted in bytes (an Arabic letter takes 2): one that
     does not fit goes the normal way (cut off by the closing tab, it stays in the outbox for the next load) */
  const bytes = new TextEncoder().encode(body).length;
  const keepalive = keptAlive + bytes <= KEEPALIVE_MAX;
  if (keepalive) keptAlive += bytes;
  try {
    /* a save with no answer in 90 s counts as not sent (it stays in the outbox and goes again), so one that hangs never
       holds up every save after it; 90 s leaves room for a big save on a slow line, under Cloudflare's 100 s */
    const r = await fetch("/api/store", { method: "PUT", headers: { "Content-Type": "application/json", [CLIENT_HEADER]: "1", ...accountHeader(me) }, body, keepalive, credentials: "same-origin", signal: timeoutSignal(90_000) });
    const j = ((await r.json().catch(() => null)) ?? {}) as { result?: string; key?: unknown; rewritten?: unknown; versions?: unknown; stale?: unknown; refused?: unknown; planHeld?: unknown; gone?: unknown; missing?: unknown; why?: unknown };
    return { status: r.status, result: j.result ?? (r.ok ? "ok" : "refused"), key: j.key, rewritten: asObject(j.rewritten), versions: asObject(j.versions), stale: asObject(j.stale), refused: asObject(j.refused), planHeld: asObject(j.planHeld), gone: asObject(j.gone), missing: j.missing, why: j.why };
  } catch {
    /* offline or the server is restarting (a Save button then says "Check connection": connection.ts) */
    noteNoConnection();
    return null;
  } finally {
    if (keepalive) keptAlive -= bytes;
  }
}

/* the bytes of this page's keepalive requests still on their way (browsers allow 64 KiB in all; a little is left for
   the page's other requests) */
const KEEPALIVE_MAX = 60_000;
let keptAlive = 0;

/* What happened to a request: sent, worth trying again later, or refused for good */
type Outcome = "ok" | "retry" | "stop";

const asObject = <T,>(v: unknown): T | undefined => (v && typeof v === "object" && !Array.isArray(v) ? (v as T) : undefined);

/* The design the browser sent when the server did not keep it because the store is not ready to sell: kept as the
   designer's draft (Designer.tsx loadDraft), so the work is not lost and the designer opens on it; once the store can
   sell, its Save publishes it. Only the design: the designer fills the store's name and contact from the setup (a draft's own stay). */
const DESIGN_KEY = "seen-storefront";
/** Fired on window (cancelable) when a save of the design was not kept because the design was saved from another window
    or device since this browser's copy was made (takeTheirs). This browser now has that newer design. The designer,
    when open, cancels it and says so itself (his work stays on its screen); otherwise the design sent is kept as the
    designer's draft and the page says it (SaveNotice.tsx "design-stale"). */
export const DESIGN_CHANGED_ELSEWHERE = "bastah-design-changed-elsewhere";
/** Fired on window when his plan has no background video and the server kept the store's own background in its place, or
    when the file of a new background can never be sent and the store's own goes instead (keepLiveBackground); detail: the
    design as sent and as kept (texts). The open designer takes that background (designer/heldVideo.ts). */
export const VIDEO_HELD = "bastah-video-held";
/** Fired on window (cancelable) when a new page background could not be uploaded now and the store keeps the one it has;
    detail: the design as he saved it and as sent (texts). The open designer counts the new one as not saved again;
    otherwise the design is kept as the designer's draft (keepLiveBackground, SaveNotice.tsx "background-..."). */
export const BACKGROUND_WAITS = "bastah-background-waits";
/** Fired on window (cancelable) when the design, or the draft of a store not live yet, was refused for its size; detail:
    which key, and the server's copy of it (text or null). The open designer counts his work as not saved again; otherwise
    the design is kept as the designer's draft (keepTooBig, SaveNotice.tsx "design-too-big"). */
export const DESIGN_TOO_BIG = "bastah-design-too-big";
/** Fired on window when a later save of the design goes whole: that note is no longer true (SaveNotice.tsx) */
export const BACKGROUND_WENT = "bastah-background-went";
const DESIGN_DRAFT_KEY = "seen-design-draft";
/* `theme`: the theme it was put on with, which goes back in use when that draft is saved (Designer.tsx) */
function keepRefusedDesign(design: string, theme = ""): boolean {
  try {
    const config = JSON.parse(design) as unknown;
    if (!config || typeof config !== "object" || Array.isArray(config)) return false;
    /* written as the page writes it, so it is kept on the server too and opens on his other devices. Only the design is
       replaced: what the draft keeps beside it (the store's name and contact, his unsaved page changes) stays */
    let was: unknown = null;
    try {
      was = JSON.parse(localStorage.getItem(DESIGN_DRAFT_KEY) ?? "null");
    } catch {
      /* not a draft: only the design is kept */
    }
    /* (the language a draft with no design kept alone is in the design sent: storage.ts pendingDraftLanguage) */
    const { language: _language, theme: _theme, ...keep } = was && typeof was === "object" && !Array.isArray(was) ? (was as Record<string, unknown>) : {};
    localStorage.setItem(DESIGN_DRAFT_KEY, JSON.stringify({ ...keep, config, ...(theme ? { theme } : {}) }));
    return true;
  } catch {
    /* not a design, or storage full: the server's copy still comes back */
    return false;
  }
}

/* His themes when the design saved with them was not kept: the theme in use is the server's again, with its look as the
   server has it, and everything else of his stays (a theme just bought, his copies, their names), with what the server has
   beside it. `theme`: the one he had put on, "" when it is the same. Null when they can't be read. */
const THEMES_KEY = "seen-themes";
function themesBack(mine: string, theirs: string | null): { themes: string; theme: string } | null {
  type Item = { id: string; look?: unknown };
  const read = (v: string | null) => {
    const o = JSON.parse(v ?? "{}") as Record<string, unknown> | null;
    if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("not themes");
    const list = (x: unknown) => (Array.isArray(x) ? x.filter((i): i is Item => !!i && typeof i === "object" && typeof (i as Item).id === "string") : []);
    return { o, owned: list(o.owned), custom: list(o.custom), active: typeof o.active === "string" ? o.active : "", names: o.names && typeof o.names === "object" ? o.names : {} };
  };
  try {
    const m = read(mine);
    const t = read(theirs);
    const both = (a: Item[], b: Item[]) => [...a, ...b.filter((x) => !a.some((y) => y.id === x.id))];
    const custom = m.custom.map((c) => ({ ...c, look: (c.id === t.active && t.custom.find((x) => x.id === c.id)?.look) || c.look }));
    return { themes: JSON.stringify({ ...t.o, ...m.o, owned: both(m.owned, t.owned), custom: both(custom, t.custom), names: { ...t.names, ...m.names }, active: t.active }), theme: m.active === t.active ? "" : m.active };
  } catch {
    return null;
  }
}
/* The same for the themes of this browser, a change of them still waiting included. Gives what is here now */
function putThemesBack(theirs: string | null): string | null {
  const mine = accountValue(THEMES_KEY);
  const back = mine === null ? null : themesBack(mine, theirs);
  if (mine === null || !back || !replaceAccountValue(THEMES_KEY, back.themes, mine)) return mine;
  if (typeof pending.get(THEMES_KEY) === "string") pending.set(THEMES_KEY, back.themes);
  showAgain(THEMES_KEY);
  return back.themes;
}

/* The page background a design shows, null for none (a colour) */
function backgroundOf(design: string | null | undefined): Record<string, unknown> | null {
  try {
    const bg = (JSON.parse(design ?? "null") as { pageBackground?: Record<string, unknown> } | null)?.pageBackground;
    return bg && typeof bg === "object" && bg.kind !== "none" && typeof bg.media === "string" ? bg : null;
  } catch {
    return null;
  }
}
const waitsHere = (bg: Record<string, unknown> | null) => !!bg && String(bg.media).startsWith("bg-");

/* A design whose new background this browser could not upload now (the day's limit, no room, the server busy): sent
   naming that file, the store would show no background at all. It goes with the one the store has instead, and the new
   one stays his unsaved change. As it is when the store shows none (it goes by itself once there is room:
   resendOldPictures). `gone`: its file can never be sent, so with none on the store it goes without one. Null when the
   server can't be asked: the save waits, never naming a file only this browser has. */
async function keepLiveBackground(design: string, gone: boolean): Promise<string | null> {
  const shown = waitsHere(backgroundOf(design));
  if (!shown && !gone) return design;
  const there = shown ? await serverValue(DESIGN_KEY) : { value: null };
  if (!there) return null;
  const live = backgroundOf(there.value);
  const d = JSON.parse(design) as { pageBackground?: object };
  if (live && !waitsHere(live)) return JSON.stringify({ ...d, pageBackground: live });
  return gone ? JSON.stringify({ ...d, pageBackground: { ...d.pageBackground, kind: "none", media: "", name: "", size: 0, was: undefined } }) : design;
}

/* The keys a save sent that the server did not keep (app/api/store PUT "refused"), put back here as the server has
   them, unless the page changed the key again since, and the page says why (SaveNotice.tsx).
   - not ready to sell ("not-ready"): exactly the server's copy, none when it has none (a design the server does not
     have is removed here, so the store does not look live in this browser, and the designer's Save opens it once it
     can sell); the design sent is kept as the designer's draft first.
   - a paid theme he has not bought ("theme-not-bought"): the store stays on the theme it had (SaveNotice.tsx offers a
     way to the theme store).
   - a store link another store took in the same second ("slug-taken"): the setup without it is taken from "rewritten"
     (outcome); here he is told, as for a link refused before the save. */
function takeBackRefused(held: Record<string, Held> | undefined, sent: Record<string, string>, notReady = false) {
  let notBought = "";
  for (const [k, h] of Object.entries(held ?? {})) {
    if (h && h.result === "slug-taken") {
      noteNotSaved("slug-taken", SETUP, { kept: accountValue(SETUP), parts: ["slug"] });
      refused("slug-taken");
      continue;
    }
    if (h && h.result === "not-ready") {
      notReady = true;
      notReadyReason = { missing: h.missing, why: h.why };
      /* not in `set`: a removal the server did not keep */
      const mine = typeof sent[k] === "string" ? sent[k] : null;
      const theirs = typeof h.value === "string" ? h.value : null;
      noteNotSaved("not-ready", k, { mine, kept: theirs });
      if (k === DESIGN_KEY && mine !== null && mine !== theirs && accountValue(k) === mine) keepRefusedDesign(mine);
      if (mine !== theirs && restoreAccountValue(k, theirs, mine)) showAgain(k);
      continue;
    }
    if (!h || h.result !== "theme-not-bought" || typeof sent[k] !== "string") continue;
    notBought ||= typeof h.theme === "string" ? h.theme : "";
    const mine = sent[k];
    /* his themes, when the server had none yet: kept, with none in use (dropping them would lose his own copies) */
    const theirs = typeof h.value === "string" ? h.value : k === "seen-themes" ? themesWithoutActive(mine) : null;
    noteNotSaved("theme-not-bought", k, { mine, kept: theirs });
    /* the design: as for "not-ready", kept as the draft, then exactly the server's copy (none: removed here) */
    if (k === DESIGN_KEY && mine !== theirs && accountValue(k) === mine) keepRefusedDesign(mine);
    if (mine !== theirs && (theirs !== null || k === DESIGN_KEY) && restoreAccountValue(k, theirs, mine)) showAgain(k);
  }
  if (notBought) window.dispatchEvent(new CustomEvent(THEME_NOT_BOUGHT, { detail: notBought }));
  if (notReady) refused("not-ready");
}

/* A save refused whole for the store link its setup names (taken by another store, or a reserved name): this browser takes
   the server's link back into the setup (none on the server: no link), and the same save goes again with it (sendBatch),
   so nothing else he saved is lost with the link: the rest of the setup, and the design and the open or closed state sent
   beside it. Left as it was, the refused link would stay in his saved setup, and every later save of it would be refused
   (testing S-3). */
const SETUP = "seen-setup";

/** The products his plan sent to the bin: for sale in the list sent, deleted in the one the server kept */
function heldIds(sent: string | undefined, kept: string | undefined): number[] {
  const read = (v: string | undefined) => {
    try {
      const l: unknown = JSON.parse(v ?? "[]");
      return Array.isArray(l) ? (l.filter((x) => x && typeof x === "object") as { id?: unknown; deletedAt?: unknown }[]) : [];
    } catch {
      return [];
    }
  };
  const live = new Set(read(sent).filter((x) => !x.deletedAt).map((x) => x.id));
  return read(kept).filter((x) => x.deletedAt && live.has(x.id)).map((x) => Number(x.id));
}

function slugOf(v: string): string {
  try {
    const s = JSON.parse(v) as { slug?: unknown } | null;
    return s && typeof s.slug === "string" ? s.slug : "";
  } catch {
    return "";
  }
}
const linkRefused = (r: Reply, sent: Record<string, string>) => !!r && r.status === 409 && (r.result === "slug-taken" || r.result === "slug-reserved") && typeof sent[SETUP] === "string";
/* The setup to send in place of `mine`; "later" when the server can't be asked which link the store has (the save waits
   and goes again), "newer" when the page changed the setup since. `none`: with no link, whatever the server says: the
   server's own link was refused too, and a setup with no link is never refused for it, so this always ends. */
async function takeBackSlug(owner: string | null, mine: string, none: boolean): Promise<{ setup: string } | "later" | "newer"> {
  const asked = await serverValue(SETUP);
  if (asked === undefined || halted || signedInAs() !== follow(owner)) return "later";
  const theirs = asked.value;
  let back = mine;
  try {
    const setup = JSON.parse(mine) as Record<string, unknown>;
    let slug = theirs === null || none ? "" : slugOf(theirs);
    /* the server's setup names the refused link too: it lost that link to another store that took it at the same moment
       (server/shops.ts syncShop, from before that took it out of the setup). No link then: his pages ask for a new one */
    if (typeof setup.slug === "string" && slug.toLowerCase() === setup.slug.toLowerCase()) slug = "";
    back = JSON.stringify({ ...setup, slug });
  } catch {
    /* not a setup: never refused for its link */
  }
  if (!replaceAccountValue(SETUP, back, mine) && accountValue(SETUP) !== mine) return "newer";
  showAgain(SETUP);
  window.dispatchEvent(new Event(SETUP));
  return { setup: back };
}

/* `keep` gets the keys that must stay waiting in the outbox although the server answered (a "changed elsewhere" answer
   that came after this tab's account signed out); `removed`: the keys the save removed */
function outcome(r: Reply, sent: Record<string, string>, owner: string | null = signedInAs(), keep?: Set<string>, removed: string[] = []): Outcome {
  if (!r) return "retry";
  if (r.status >= 200 && r.status < 300) {
    const me = follow(owner);
    /* the lists (and VERSION_KEYS) saved: their new version, and the marks of their items as saved */
    const kept: Record<string, Base> = {};
    for (const [k, v] of Object.entries(r.versions ?? {})) {
      if (typeof v !== "string" || typeof sent[k] !== "string") continue;
      staleTries.delete(k);
      if (me) sentItems.delete(sentKey(me, k));
      if (me && k === DESIGN_KEY) ownDesign(me, sent[k], true);
      kept[k] = baseOf(k, v, r.rewritten?.[k] ?? sent[k]);
    }
    /* removed on the server: a later save of it must find none there */
    for (const k of removed) {
      if (!(LIST_KEYS.has(k) || VERSION_KEYS.has(k)) || r.refused?.[k] || r.stale?.[k]) continue;
      kept[k] = { v: "", m: {} };
      staleTries.delete(k);
      if (me) sentItems.delete(sentKey(me, k));
    }
    if (me && Object.keys(kept).length) writeBases(me, kept);
    /* the lists not saved because another device changed them: merged and sent again; a key that is not a list takes
       the server's newer copy */
    const oldThemes = r.stale?.[DESIGN_KEY] && r.stale[THEMES_KEY];
    const tried = oldThemes && typeof sent[THEMES_KEY] === "string" ? themesBack(sent[THEMES_KEY], oldThemes.value ?? null)?.theme : "";
    for (const [k, st] of Object.entries(r.stale ?? {})) {
      if (typeof sent[k] !== "string" || !st || typeof st.v !== "string") continue;
      const handled = LIST_KEYS.has(k) ? mergeStale(owner, k, sent[k], st) : takeTheirs(owner, k, sent[k], st, k === THEMES_KEY && !!r.stale?.[DESIGN_KEY], tried);
      if (!handled) keep?.add(k);
    }
    /* a key removed here that the server's copy was changed since, or never seen here. What is there of his own (a list's
       items he had seen, or sent from here with the answer lost: the first discount, undone) goes, and is asked for
       again; what another device added or changed stays, and is here again. */
    for (const k of removed) {
      const st = r.stale?.[k];
      if (!st || typeof st.v !== "string" || typeof st.value !== "string" || !me || signedInAs() !== me || pending.has(k)) continue;
      const base = readBases(me)[k] ?? { v: "", m: {} };
      const tries = (staleTries.get(k) ?? 0) + 1;
      const left = tries > 3 ? st.value : LIST_KEYS.has(k) ? (mergeList(k, withOwnCopies(me, k, base, st.value), "[]", st.value) ?? st.value) : ownText(base, st.value) ? "[]" : st.value;
      staleTries.set(k, tries);
      if (left === "[]" && st.value !== "[]") pending.set(k, null);
      else if (!restoreAccountValue(k, left, null)) continue;
      else if (left !== st.value) pending.set(k, left);
      else staleTries.delete(k);
      writeBases(me, { [k]: baseOf(k, st.v, st.value) });
      if (pending.has(k)) schedule(300);
      if (left !== "[]") showAgain(k);
    }
    /* the server kept some values with their pictures as files: this browser keeps that smaller copy, unless the page
       changed the key again since */
    for (const [k, v] of Object.entries(r.rewritten ?? {})) {
      if (typeof v !== "string" || typeof sent[k] !== "string" || !replaceAccountValue(k, v, sent[k])) continue;
      /* the server took again from the products or coupons what the store sold online since this copy: the pages
         showing them take the kept list, so their next save goes on from it */
      if (ONLINE_KEYS.includes(k)) showAgain(k);
      /* his orders, where one he just added got another number (a store order took its number first: app/api/store):
         the Orders page shows the kept list */
      else if (k === "seen-orders") showAgain(k);
      /* his setup without the store link another store took in the same second (app/api/store, server/shops.ts
         dropSetupSlug): his pages stop showing that link and ask for a new one */
      else if (k === SETUP && slugOf(v) !== slugOf(sent[k])) {
        showAgain(k);
        window.dispatchEvent(new Event(SETUP));
      }
    }
    /* the store's open or closed state the server added to the save although this browser did not send it: the design's
       first save closes the store, "ready", while Diwan's setup_auto_open is off, also when this page's copy of the
       switch said on and sent none (app/api/store PUT). This browser takes it, with its version, so the pages show the
       store closed as customers see it, unless the page changed it here since (waiting to go, or on its way on its own:
       saveNow); that change is the one that counts. The same for his setup, when a save of something else found that its
       store link is another store's. */
    for (const added of ["seen-maintenance", SETUP]) {
      const shut = r.rewritten?.[added];
      if (typeof shut === "string" && !Object.hasOwn(sent, added) && !removed.includes(added) && me && signedInAs() === me && !pending.has(added) && !marks.has(added) && restoreAccountValue(added, shut, accountValue(added))) {
        const ver = r.versions?.[added];
        if (typeof ver === "string") writeBases(me, { [added]: baseOf(added, ver, shut) });
        if (added === SETUP) {
          showAgain(SETUP);
          window.dispatchEvent(new Event(SETUP));
        }
      }
    }
    for (const k of Object.keys(sent)) withPictureData.delete(k);
    /* a paid theme he has not bought was put on the store: those keys were not kept. This browser takes the server's copy
       back (the store stays on the theme it had), unless the page changed the key again since, and the page says why
       (SaveNotice.tsx, with a way to the theme store) */
    takeBackRefused(r.refused, sent);
    /* saved, but naming pictures the server no longer has (app/api/store "gone"): customers would see an empty place, so he
       is told to choose them again, and the same file chosen again is sent again */
    for (const [k, list] of Object.entries(r.gone ?? {})) {
      const ids = Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : [];
      if (!ids.length || typeof sent[k] !== "string") continue;
      const why = k === DESIGN_KEY || k === DESIGN_DRAFT_KEY ? "picture-gone-design" : k === "seen-products" ? "picture-gone-product" : "picture-gone";
      noteGone(why, k, r.rewritten?.[k] ?? sent[k], ids);
      refused(why);
      void import("./media").then((m) => m.forgetSent(ids));
    }
    /* what his plan did not let in (app/api/store planHeld): this browser took the kept copy above; the page shows it and
       says why (SaveNotice.tsx), and the plan's numbers are read again */
    const held = r.planHeld;
    if (held && typeof held === "object") {
      if (held.products) showAgain("seen-products");
      if (held.nextOrder) showAgain("seen-coupons");
      if (held.backgroundVideo) {
        showAgain(DESIGN_KEY);
        const kept = r.rewritten?.[DESIGN_KEY];
        if (typeof kept === "string" && typeof sent[DESIGN_KEY] === "string") window.dispatchEvent(new CustomEvent(VIDEO_HELD, { detail: { sent: sent[DESIGN_KEY], kept } }));
      }
      /* one save can hold back more than one thing: each is said */
      const say = (why: string, k: string) => {
        noteNotSaved(why, k, { mine: sent[k], kept: r.rewritten?.[k] ?? accountValue(k) });
        refused(why);
      };
      if (held.products) {
        /* not said "Saved" too: what went to the bin is known from the list sent and the one kept */
        changeHeld("products", heldIds(sent["seen-products"], r.rewritten?.["seen-products"]));
        say("plan-products", "seen-products");
      }
      if (held.nextOrder) say("plan-next", "seen-coupons");
      if (held.backgroundVideo) say("plan-video", DESIGN_KEY);
      void import("./planClient").then((m) => m.refreshPlan());
    }
    return "ok";
  }
  /* not kept at all because the store is not ready to sell: the keys come back as the server has them (its answer
     names them in "refused", as above), the design is kept as the designer's draft, and the page says why */
  if (r.status === 409 && r.result === "not-ready") {
    notReadyReason = { missing: r.missing, why: r.why };
    takeBackRefused(r.refused, sent, true);
    return "stop";
  }
  /* signed out (here, in another tab, or because Bastah suspended the store): the tab stops saving and leaves; the
     change is not dropped, it stays in the outbox for the same account's next sign-in */
  if (r.status === 401) {
    lostSession();
    return "retry";
  }
  /* the browser's session is now another account's (signed in from another tab): the same, never a refusal to show */
  if (r.status === 409 && r.result === "other-account") {
    /* sent under the account's old email just before it changed (renameAccount): the same account, sent again */
    if (owner && follow(owner) !== owner && follow(owner) === signedInAs()) return "retry";
    lostSession();
    return "retry";
  }
  /* refused by Bastah (a request not from its own pages, a suspended store) or for its size or form: sending it again
     would not help, so the page says it was not kept (SaveNotice.tsx) */
  if (r.status === 403 || r.status === 409 || r.status === 423 || r.status === 400 || r.status === 413) {
    const why = r.status === 413 ? (Object.keys(sent).every((k) => k === DESIGN_KEY || k === DESIGN_DRAFT_KEY) ? "design-too-big" : "too-big") : r.status === 400 || r.status === 403 ? "invalid" : r.result;
    for (const [k, v] of Object.entries(sent)) {
      noteRefusedCopy(owner, k, v);
      noteNotSaved(why, k);
      if (why === "too-big" && LIST_KEYS.has(k) && !KEPT_TOO_BIG.has(k)) void fitAgain(owner, k, v, r.key === k);
    }
    refused(why);
    return "stop";
  }
  /* too many tries, or the server is not ready: later */
  return "retry";
}

/* What he made himself, refused by the server for its size (its pictures could not go as files): never dropped. His
   themes, info pages, invoice and the designer's draft stay as this browser has them, in the outbox, so the server's copy
   never goes over them, and go again on the next load. */
const KEPT_TOO_BIG = new Set([DESIGN_KEY, DESIGN_DRAFT_KEY, "seen-themes", "seen-pages", "seen-invoice"]);
/* those refused so on this page: a log out asks before they are lost, and does not send them over and over */
const tooBig = new Set<string>();
/* The design itself goes back to the server's copy, so this browser shows the store as customers see it: his work stays
   unsaved in the open designer (DESIGN_TOO_BIG), or is kept as its draft. With no room here for that draft, or no answer
   from the server, it stays as it is, like the others. The theme saved with it (`themes`: those of the same save) goes
   back with it, and stays when it stays. True when the design went back. */
async function keepTooBig(who: string | null, k: string, mine: string, mark: string | undefined, themes = false): Promise<boolean> {
  const stays = () => {
    if (pending.has(k)) return false;
    tooBig.add(k);
    /* kept here: closing the page loses nothing */
    if (mark && marks.get(k) === mark) {
      marks.delete(k);
      replay.delete(k);
    }
    return false;
  };
  if (k !== DESIGN_KEY && k !== DESIGN_DRAFT_KEY) return stays();
  const withThemes = k === DESIGN_KEY && (themes || pending.has(THEMES_KEY));
  const all = await serverValues(withThemes ? [k, THEMES_KEY] : [k]);
  const there = all?.[k];
  const me = follow(who);
  if (!there || halted || !me || signedInAs() !== me || pending.has(k) || accountValue(k) !== mine) return stays();
  const tell = () => window.dispatchEvent(new CustomEvent(DESIGN_TOO_BIG, { cancelable: true, detail: { key: k, kept: there.value } }));
  if (k === DESIGN_DRAFT_KEY) {
    stays();
    tell();
    return false;
  }
  if (!restoreAccountValue(k, there.value, mine)) return stays();
  const old = withThemes ? all[THEMES_KEY] : undefined;
  const themesNow = old ? accountValue(THEMES_KEY) : null;
  const tried = old && themesNow !== null ? themesBack(themesNow, old.value)?.theme : "";
  if (tell() && !keepRefusedDesign(mine, tried) && restoreAccountValue(k, mine, there.value)) return stays();
  if (old) putThemesBack(old.value);
  writeBases(me, { [k]: baseOf(k, there.v, there.value), ...(old ? { [THEMES_KEY]: baseOf(THEMES_KEY, old.v, old.value) } : {}) });
  noteNotSaved("design-too-big", k, { mine, kept: there.value });
  settle(who, k, mark);
  showAgain(k);
  return true;
}
/* The themes kept here with a design that stays here refused for its size (keepTooBig): they go with its next save */
let themesStay = false;

/* A list the server refused for its size. Left here as it is, every later change of it would be refused too, a price or a
   piece sold: so what made it grow is taken back (listMerge.ts fitList), the pages show it, and his other changes in it go
   again. The note stays, about what was taken back. `keyed`: the list itself is too long; otherwise the whole store is,
   and nothing of it may grow. A fitted list refused again gives way to the server's. */
const fitted = new Map<string, string>();
async function fitAgain(who: string | null, k: string, mine: string, keyed: boolean) {
  const there = await serverValue(k);
  const me = follow(who);
  if (!there || halted || !me || signedInAs() !== me || pending.has(k)) return;
  const merged = mergeList(k, withOwnCopies(me, k, readBases(me)[k] ?? { v: "", m: {} }, there.value), mine, there.value) ?? mine;
  const next = fitted.get(k) === mine ? (there.value ?? "[]") : fitList(merged, there.value, keyed ? VALUE_MAX : (there.value ?? "[]").length);
  fitted.delete(k);
  /* (changed again meanwhile: that newer list is refused, and fitted, on its own) */
  if (!replaceAccountValue(k, next, mine)) return;
  writeBases(me, { [k]: baseOf(k, there.v, there.value) });
  noteNotSaved("too-big", k, { mine, kept: next });
  if (next !== (there.value ?? "[]")) {
    fitted.set(k, next);
    queueSave(k, next);
  }
  showAgain(k);
}

/* A key of a save the server answered "ok" for, kept as it was sent (or as the server wrote it): a note about it goes
   (notSaved.ts). Not one it refused or found changed elsewhere in that same save. */
function savedAs(r: Reply, k: string, v: string | null, at: number | undefined) {
  if (r && !r.refused?.[k] && !r.stale?.[k]) noteSaved(k, r.rewritten?.[k] ?? v, at);
}

/* what decides whether the store is live, in the order they go when they must go apart */
const LIVE_TOGETHER = ["seen-setup", "seen-storefront", "seen-maintenance"];

async function sendBatch(batch: Map<string, string | null>, n: number, owner: string | null, quick: boolean, sent: Map<string, string | undefined>): Promise<void> {
  /* the account these changes belong to: if another one signs in while pictures are on their way, they are not sent.
     Signing out is fine: its session still holds until logOut has waited for this. */
  const stillOwner = () => {
    const now = signedInAs();
    return !halted && (now === follow(owner) || now === null);
  };
  const newer = (k: string) => pending.has(k) || (latest.get(k) ?? 0) > n;
  /* some keys were put back to wait for their pictures */
  let wait = false;
  if (themesStay && batch.has(DESIGN_KEY)) {
    themesStay = false;
    const themes = accountValue(THEMES_KEY);
    if (!batch.has(THEMES_KEY) && !pending.has(THEMES_KEY) && themes !== null && owner && follow(owner) === signedInAs()) {
      batch.set(THEMES_KEY, themes);
      sent.set(THEMES_KEY, readOutbox(follow(owner) as string)[THEMES_KEY]);
    }
  }
  /* what became of the design of this save when its themes go in a request of their own: "back" the server's is here again,
     "waits" it goes again later, "stays" it was refused and is still here. Never a theme in use its design is not */
  let designWent: "" | "back" | "waits" | "stays" = !batch.has(DESIGN_KEY) && tooBig.has(DESIGN_KEY) ? "stays" : "";
  const hadDesign = batch.has(DESIGN_KEY);

  /* closing, or out of sight: a live design whose new background is not uploaded yet waits for it (with the themes saved
     with it), so the store never loses the one it has. Closed, it goes from the outbox on the next load */
  const design = batch.get(DESIGN_KEY);
  if (quick && typeof design === "string" && waitsHere(backgroundOf(design)) && owner && readBases(owner)[DESIGN_KEY]?.v) {
    for (const k of [DESIGN_KEY, "seen-themes"]) {
      const v = batch.get(k);
      if (v === undefined) continue;
      batch.delete(k);
      putBack(owner, k, v);
    }
    schedule(300);
  }
  let backgroundKept = false;
  if (!quick) {
    /* a picture being cut: its key waits until the cut is done */
    if (holds && !saveNowPressed) {
      const { holdsPictures } = await import("./media");
      batch.forEach((v, k) => {
        if (v !== null && holdsPictures(k, v)) {
          batch.delete(k);
          putBack(owner, k, v);
        }
      });
      if (pending.size) schedule(1_500);
    }
    /* picture data still inside a key is sent on its own first (see media.ts), and this browser keeps the smaller copy */
    if (Array.from(batch.values()).some((v) => v !== null && (v.includes("data:image/") || v.includes('"media":"bg-')))) {
      const { holdsPictures, picturesOutOf } = await import("./media");
      for (const [k, v] of Array.from(batch)) {
        /* (taken out below: the themes wait with the design they were saved with) */
        if (v === null || !batch.has(k) || !holdsPictures(k, v) || !stillOwner()) continue;
        const said: BackgroundWait[] = [];
        const out = await picturesOutOf(k, v, (why) => said.push(why)).catch(() => v);
        const waits = said[0];
        const gone = waits === "gone";
        const next = waits && k === DESIGN_KEY ? await keepLiveBackground(out, gone) : out;
        if (next === null) {
          /* the store's own background can't be asked for now: the design waits, with the themes saved with it */
          if (!stillOwner()) return;
          putBack(owner, k, replaceAccountValue(k, out, v) ? out : v);
          const themes = batch.get("seen-themes");
          if (themes !== undefined) putBack(owner, "seen-themes", themes);
          for (const x of [k, "seen-themes"]) if (batch.delete(x)) replay.add(x);
          wait = true;
          waiting(true);
          continue;
        }
        const kept = next !== out;
        /* (a live store's draft: he heard it from the save it comes from, or as he chose the file) */
        if (waits && waits !== "later" && !gone && !kept && stillOwner() && (k === DESIGN_KEY || accountValue(DESIGN_KEY) === null)) {
          noteNotSaved(`media-${waits}`, k);
          refused(`media-${waits}`);
        }
        if (next === v || !stillOwner()) continue;
        /* a change left in the outbox: kept with its picture data until answered (takeTheirs) */
        if (replay.has(k) && VERSION_KEYS.has(k)) withPictureData.set(k, { out: next, src: v });
        const here = replaceAccountValue(k, next, v);
        batch.set(k, next);
        backgroundKept ||= kept;
        if (kept && here) {
          showAgain(k);
          /* a file that can never be sent is not his unsaved work: the open designer takes the store's background too */
          if (gone) window.dispatchEvent(new CustomEvent(VIDEO_HELD, { detail: { sent: v, kept: next } }));
          else if (window.dispatchEvent(new CustomEvent(BACKGROUND_WAITS, { cancelable: true, detail: { sent: v, kept: next } }))) keepRefusedDesign(v);
          if (!gone || backgroundOf(v)) refused(`background-${waits}`);
        }
      }
    }
    if (!stillOwner()) return;
    /* a key still too big with its pictures inside (some could not be sent yet: no connection, or too many at once)
       would be refused: it waits and tries again later, when the pictures already sent are not sent again */
    batch.forEach((v, k) => {
      if (v !== null && v.length > WAIT_OVER && v.includes("data:image/")) {
        batch.delete(k);
        putBack(owner, k, v);
        wait = true;
      }
    });
    if (wait) {
      failures++;
      schedule(Math.min(60_000, 2_000 * 2 ** failures));
    }
  }
  /* the saves of one key reach the server in order: a request still carrying one of these keys (an older value: a quick
     save as the tab hid does not wait in line with the others) is answered first */
  const ahead = new Set(Array.from(batch.keys(), (k) => onTheWay.get(k)).filter((p): p is Promise<Reply> => !!p));
  if (ahead.size) {
    await Promise.all(Array.from(ahead));
    if (!stillOwner()) return;
  }
  /* a key changed again while the pictures were going: its newer value goes with the next save instead */
  Array.from(batch.keys()).forEach((k) => newer(k) && batch.delete(k));
  /* a design put back to wait: the themes saved with it wait too */
  const waitingThemes = hadDesign && !batch.has(DESIGN_KEY) ? batch.get(THEMES_KEY) : undefined;
  if (waitingThemes !== undefined) {
    batch.delete(THEMES_KEY);
    putBack(owner, THEMES_KEY, waitingThemes);
  }
  if (!batch.size) return;
  if (batch.has(DESIGN_KEY) && !backgroundKept) window.dispatchEvent(new Event(BACKGROUND_WENT));

  const set: Record<string, string> = {};
  const remove: string[] = [];
  batch.forEach((v, k) => (v === null ? remove.push(k) : (set[k] = v)));
  const size = Object.entries(set).reduce((t, [k, v]) => t + k.length + v.length, 0);

  /* the keys to send again later */
  const again = new Set<string>();
  /* put back to go with the setup the page changed since (its link was refused): sent soon, not a failed try */
  const withSetup = new Set<string>();
  /* Sends these keys in one request. Refused for one key's fault (its size or form) or for a reason that may be one
     key's (403) with several in it, nothing is settled and the answer is false: they go again apart. */
  const send = async (keys: string[]): Promise<boolean> => {
    for (let tries = 0; ; tries++) {
      /* taken by a later save while the ones before it went (saveNow): that one sends it */
      const ks = keys.filter((k) => !newer(k));
      if (!ks.length) return true;
      if (designWent && ks.includes(THEMES_KEY) && !ks.includes(DESIGN_KEY) && Object.hasOwn(set, THEMES_KEY)) {
        const there = designWent === "back" ? await serverValue(THEMES_KEY) : undefined;
        const back = there && !newer(THEMES_KEY) ? putThemesBack(there.value) : null;
        if (back !== null) {
          set[THEMES_KEY] = back;
          batch.set(THEMES_KEY, back);
          designWent = "";
        } else {
          if (designWent === "waits") again.add(THEMES_KEY);
          else {
            themesStay = true;
            await keepTooBig(owner, THEMES_KEY, set[THEMES_KEY], sent.get(THEMES_KEY));
          }
          keys = ks.filter((k) => k !== THEMES_KEY);
        }
        continue;
      }
      const s = Object.fromEntries(ks.filter((k) => Object.hasOwn(set, k)).map((k) => [k, set[k]]));
      const rm = ks.filter((k) => remove.includes(k));
      const r = await put(s, rm, owner);
      if (r && linkRefused(r, s) && tries < 2) {
        const fixed = await takeBackSlug(owner, s[SETUP], tries > 0);
        if (typeof fixed === "object") {
          set[SETUP] = fixed.setup;
          batch.set(SETUP, fixed.setup);
          noteNotSaved(r.result, SETUP, { kept: fixed.setup, parts: ["slug"] });
          /* said once this browser holds the kept link: the setup page reads it again on hearing it */
          refused(r.result);
          if (!newer(SETUP)) continue;
        }
        if (fixed === "later") ks.forEach((k) => again.add(k));
        else {
          /* the page changed the setup since: the others go with the newer one, already waiting (or written by another tab) */
          if (!newer(SETUP)) batch.set(SETUP, accountValue(SETUP));
          ks.forEach((k) => withSetup.add(k));
        }
        return true;
      }
      if (ks.length > 1 && r && (r.status === 400 || r.status === 413 || r.status === 403)) return false;
      const keep = new Set<string>(r?.status === 413 ? ks.filter((k) => KEPT_TOO_BIG.has(k) && Object.hasOwn(s, k)) : []);
      const own = [...keep];
      /* (refused for its link with none in it: never, but then it is a save not kept, not only a link) */
      const o = outcome(r && linkRefused(r, s) ? { status: 400, result: "invalid" } : r, s, owner, keep, rm);
      if (o === "ok") for (const k of ks) if (!keep.has(k)) savedAs(r, k, s[k] ?? null, madeAt.get(sent.get(k) ?? ""));
      /* kept, or refused for good (already said): either way no longer waiting */
      ks.forEach((k) => (o === "retry" ? again.add(k) : !keep.has(k) && settle(owner, k, sent.get(k))));
      if (o !== "ok" && Object.hasOwn(s, DESIGN_KEY) && r?.result !== "not-ready") designWent = o === "retry" ? "waits" : "back";
      else if (r?.stale?.[DESIGN_KEY]) designWent = "back";
      for (const k of own) {
        const back = await keepTooBig(owner, k, s[k], sent.get(k), Object.hasOwn(set, THEMES_KEY));
        if (k !== DESIGN_KEY) continue;
        /* (its themes were put back with it: they go as they are here now) */
        designWent = back ? "" : "stays";
        const themes = back && Object.hasOwn(set, THEMES_KEY) && !newer(THEMES_KEY) ? accountValue(THEMES_KEY) : null;
        if (themes !== null) {
          set[THEMES_KEY] = themes;
          batch.set(THEMES_KEY, themes);
        }
      }
      return true;
    }
  };
  const oneByOne = async (refusedWhole: boolean) => {
    /* the setup and the keys that open the store go in one request: the designer's first save marks the last setup step
       done and opens the store at once, and the server checks the store is ready against the setup in the same save
       (app/api/store PUT "not-ready"). Sent apart, the design would come first and be refused. */
    /* the themes go with the design they were saved with, and after it when each goes alone */
    const together = [...LIVE_TOGETHER, ...(batch.has(DESIGN_KEY) ? [THEMES_KEY] : [])].filter((k) => batch.has(k));
    const asks = [together, ...Array.from(batch.keys()).filter((k) => !together.includes(k) && !remove.includes(k)).map((k) => [k]), remove.filter((k) => !together.includes(k))].filter((ks) => ks.length);
    const run = async (ks: string[]) => {
      /* one of them is at fault (a design too big, say): each on its own, the setup first, so the others are kept */
      if (!(refusedWhole && ks.length === batch.size) && (await send(ks))) return;
      /* (the design and its themes first try as a pair: the server keeps both or neither) */
      const pair = ks.length > 2 && ks.includes(DESIGN_KEY) && ks.includes(THEMES_KEY) ? [DESIGN_KEY, THEMES_KEY] : [];
      for (const k of ks) {
        if (pair.includes(k)) {
          if (k === DESIGN_KEY && !(await send(pair))) for (const x of pair) await send([x]);
        } else await send([k]);
      }
    };
    /* closing: two at a time, there may be no time to wait (the server runs at most two saves of an account at once
       and asks the others to wait: app/api/store PUT); otherwise in order */
    if (quick) {
      let next = 0;
      await Promise.all([0, 1].map(async () => {
        while (next < asks.length) await run(asks[next++]);
      }));
    } else for (const a of asks) await run(a);
  };

  if (size > SPLIT && batch.size > 1) await oneByOne(false);
  else if (!(await send(Array.from(batch.keys())))) await oneByOne(true);

  /* the keys the server now has: pages that read what the server works out from them (an order's facts:
     useStoreOrders) read it again */
  const done = Array.from(batch.keys()).filter((k) => !again.has(k) && !withSetup.has(k));
  if (done.length && typeof window !== "undefined") window.dispatchEvent(new CustomEvent(SAVES_CONFIRMED, { detail: done }));
  withSetup.forEach((k) => !newer(k) && putBack(owner, k, batch.get(k) ?? null));
  if (!again.size) {
    if (withSetup.size) schedule(300);
    /* a key waiting for its pictures keeps the growing wait between tries */
    if (!wait) failures = 0;
    /* answered, all of it: the server is there, also when something goes again by itself (a list merged with another
       device's). Only pictures that could not be sent still wait. */
    if (!wait) unheard = false;
    nothingWaits();
    return;
  }
  /* put them back (anything changed since is newer and wins) and try again a little later */
  again.forEach((k) => !newer(k) && putBack(owner, k, batch.get(k) ?? null));
  /* waiting from now on, as one from the outbox: another device may save the same key before it goes (VERSION_KEYS) */
  again.forEach((k) => replay.add(k));
  waiting(true);
  failures++;
  schedule(Math.min(60_000, 2_000 * 2 ** failures));
}

/** Sends again, once, the keys of this browser that still hold pictures inside them (saved before pictures went to the
    server as files, or the background kept only in this browser): they are moved out on the way (see sendBatch). Called
    once the tab has the store as the server has it (accounts.ts syncOnOpen), or keeps its own because changes were
    still waiting: those go first (resumeSaves).
    `check`: the tab did not ask the server for the store on this load (it synced earlier), so its copy may be older than
    what another device saved since: a key is sent again only when the server still has exactly this browser's copy of
    it, never over a newer one. Only a key with a picture that can still become a file is sent (a tiny icon is kept inside
    its key for good, and would otherwise go again on every load). */
export async function resendOldPictures(data: Record<string, string>, { check = false }: { check?: boolean } = {}) {
  resumeSaves();
  const { holdsPictures, onlyElsewhere } = await import("./media");
  const { picturesIn } = await import("./mediaRules");
  const me = signedInAs();
  let keys = Object.keys(data).filter((k) => !pending.has(k) && holdsPictures(k, data[k]) && (picturesIn(data[k]).length > 0 || /"media":"bg-[a-z0-9]+"/i.test(data[k])));
  /* a background that waits on another device is not sent again from here on every load */
  const elsewhere = await Promise.all(keys.map((k) => onlyElsewhere(data[k])));
  keys = keys.filter((_, i) => !elsewhere[i]);
  if (halted || signedInAs() !== me) return;
  if (keys.length && check) {
    try {
      const r = await fetch(`/api/store?keys=${keys.map(encodeURIComponent).join(",")}`, { credentials: "same-origin", cache: "no-store", headers: accountHeader(), signal: timeoutSignal(20_000) });
      if (!r.ok || halted || signedInAs() !== me) return;
      const j = (await r.json()) as { data?: Record<string, unknown> };
      keys = keys.filter((k) => j.data?.[k] === data[k] && accountValue(k) === data[k]);
    } catch {
      /* offline: the next page load tries again */
      return;
    }
  }
  let any = false;
  for (const k of keys) {
    if (pending.has(k)) continue;
    pending.set(k, data[k]);
    any = true;
  }
  /* a save already coming takes them along */
  if (any && !timer) schedule(2_000);
}

/** Before a log out: sends every change of the signed-in account the server has not confirmed yet (this page's, and any
    a page left in the outbox), and waits for the answers. True once none is left waiting; false when some could not
    go (no connection, the server not answering, this tab may not save: oneTab.ts), so the merchant is asked before
    they are lost. A change the server refused for good is not waiting any more (the page already said so). */
export async function sendAllWaiting(): Promise<boolean> {
  const me = signedInAs();
  if (!me) return true;
  /* this tab may send nothing (stopped, or not the account's active tab): what waits stays as it is */
  if (halted || !gate()) return !waitingKeys().size;
  /* a list the server changed since comes back to be merged and sent again (mergeStale): a few rounds for that */
  for (let round = 0; round < 4; round++) {
    for (const [k, mark] of Object.entries(readOutbox(me))) {
      if (pending.has(k) || onTheWay.has(k) || missingHere(k)) continue;
      /* not this page's own change: it names the version it was made from, as when resumeSaves takes it */
      if (marks.get(k) !== mark) replay.add(k);
      pending.set(k, accountValue(k));
      marks.set(k, mark);
    }
    failures = 0;
    await flushSaves();
    /* the quick saves sent as the tab was hidden are still answered first */
    await Promise.all(Array.from(onTheWay.values()));
    if (signedInAs() !== me) return false;
    if (!waitingKeys().size) return true;
    if ([...waitingKeys()].every((k) => tooBig.has(k))) return false;
    /* could not be sent (put back to try later), or nothing could even be tried: asking is next */
    if (failures > 0 || halted || paused || !gate()) return false;
  }
  return !waitingKeys().size;
}

/** Forgets the changes waiting to go in this page (used when signing out after they were sent, or when the account
    changes), and the signed-in account's outbox with them unless `keepOutbox`. A kept outbox stays with its own account:
    it is read only once that account's session is confirmed again (resumeSaves), so another account never sends it. */
export function dropSaves(o: { keepOutbox?: boolean } = {}) {
  if (timer) clearTimeout(timer);
  timer = null;
  pending = new Map();
  marks.clear();
  replay.clear();
  waitedBefore.clear();
  removals.clear();
  staleTries.clear();
  fitted.clear();
  tooBig.clear();
  themesStay = false;
  failedWrites.clear();
  madeAt.clear();
  sameAt.clear();
  forgetNotSaved();
  unkept = null;
  halted = false;
  resumed = null;
  waiting(false);
  const me = signedInAs();
  if (me && !o.keepOutbox) editOutbox(me, (box) => Object.keys(box).forEach((k) => delete box[k]));
}

/** Sends one small key of the signed-in account at once, on its own, and says whether the server kept it (the store's
    pause switch: the merchant must know it took). It goes after any request still carrying that key, and a batch taken
    before it no longer sends it, so an older value can't land after it. When it fails it is not tried again: this
    browser puts back the server's value (asked once) or else `before`, without sending, and the page shows that. Unless
    `before` holds an earlier change that was still waiting (his setup changed with no connection, then its link): that
    one is put back and goes on waiting, and only this change is undone. */
export const saveNow = async (key: string, before: string): Promise<boolean> => saveTook(await saveNowWhy(key, before));

/** How a save on its own ended: "ok" the server has it (or nobody is signed in: only this browser keeps it); "changed" a
    newer change of the key counts instead (made here meanwhile, or on another device: this browser took it); "refused"
    for good (SAVE_REFUSED said why); "offline" the server could not be reached or can't take it now, nothing is kept;
    "waiting" this tab may not send now: the change stays to go later. */
export type SaveNowAnswer = "ok" | "changed" | "refused" | "offline" | "waiting";
/** What saveNow answers for each */
export const saveTook = (a: SaveNowAnswer) => a === "ok" || a === "changed";
/* `now` with each field the change from `before` to `value` made, and nothing changed since, as it was; null when there is
   none (or they are not saved objects) */
function withoutChange(now: string, before: string, value: string): string | null {
  try {
    const [n, b, v] = [now, before, value].map((x) => asObject<Record<string, unknown>>(JSON.parse(x)));
    if (!n || !b || !v) return null;
    const same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y);
    const back = new Set([...Object.keys(b), ...Object.keys(v)].filter((k) => !same(b[k], v[k]) && same(n[k], v[k])));
    if (!back.size) return null;
    back.forEach((k) => (Object.hasOwn(b, k) ? (n[k] = b[k]) : delete n[k]));
    return JSON.stringify(n);
  } catch {
    return null;
  }
}
/** saveNow, with the reason */
export async function saveNowWhy(key: string, before: string): Promise<SaveNowAnswer> {
  const owner = signedInAs();
  /* nobody signed in: only this browser keeps it */
  if (!owner) return "ok";
  if (!gate()) return "waiting";
  listen();
  const value = accountValue(key);
  /* not here for want of room: never sent as a removal */
  if (value === null && noRoomFor(key)) {
    refused(NO_ROOM);
    return "refused";
  }
  /* the change just pressed could not be kept here (storageFull said so): what is here is the value before it */
  if (justFailed(key)) {
    failedWrites.delete(key);
    return "refused";
  }
  const mark = marks.get(key);
  /* (nothing written now: what waits is the earlier change itself) */
  const earlier = waitedBefore.get(key) === true || (value === before && mark !== undefined);
  pending.delete(key);
  const n = ++taken;
  latest.set(key, n);
  await onTheWay.get(key);
  /* changed again meanwhile (another tab), or another account signed in: that save is the one that counts */
  if (signedInAs() !== owner || pending.has(key) || latest.get(key) !== n) return "changed";
  const set: Record<string, string> = value === null ? {} : { [key]: value };
  const keep = new Set<string>();
  const r = await put(set, value === null ? [key] : [], owner);
  const o = outcome(r, set, owner, keep, value === null ? [key] : []);
  /* refused for the store link in it: the rest of the setup goes again with the link the server has (or, when it can't
     be asked, as it was before this save) */
  if (linkRefused(r, set) && value !== null && !halted) {
    const fixed = await takeBackSlug(owner, value, false);
    if (fixed !== "newer" && !halted && signedInAs() === owner) {
      const back = typeof fixed === "object" ? fixed.setup : before;
      noteNotSaved(r?.result ?? "slug-taken", key, { kept: back, parts: ["slug"] });
      replaceAccountValue(key, back, value);
      queueSave(key, back);
    } else if (fixed === "newer") settle(owner, key, mark);
    return "refused";
  }
  /* the session is gone (or signed out while it went): the change waits in the outbox for this account's next sign-in */
  if (halted || keep.has(key)) return "waiting";
  /* no answer: the server may have kept it all the same. Asked, and when it has this very value it is saved. */
  const there = o === "retry" ? await serverValue(key) : undefined;
  if (there && signedInAs() === owner && !halted && (there.value === value || (value !== null && there.value !== null && sameButFiles(value, there.value)))) {
    if (value !== null && there.value !== null && there.value !== value) replaceAccountValue(key, there.value, value);
    if (LIST_KEYS.has(key) || VERSION_KEYS.has(key)) writeBases(owner, { [key]: baseOf(key, there.v, there.value) });
    noteSaved(key, there.value, madeAt.get(mark ?? ""));
    settle(owner, key, mark);
    nothingWaits();
    window.dispatchEvent(new CustomEvent(SAVES_CONFIRMED, { detail: [key] }));
    return "ok";
  }
  /* not kept, with an earlier change under it still waiting: that one waits again, at once (the tab may close now). Not
     when the store is not ready to sell: this change can't cause that alone, and outcome took the server's copy. */
  if (o !== "ok" && earlier && r?.result !== "not-ready" && signedInAs() === owner && !pending.has(key) && marks.get(key) === mark) {
    if (value !== null) replaceAccountValue(key, before, value);
    queueSave(key, accountValue(key));
    if (o === "retry") waiting(true);
    return o === "stop" ? "refused" : "offline";
  }
  /* not kept, and he changed the key again since: that newer change goes on waiting, without this one in it (his setup,
     saved from another page while its new link was on its way) */
  if (o !== "ok" && value !== null && signedInAs() === owner && (pending.has(key) || marks.get(key) !== mark)) {
    const now = accountValue(key);
    const back = now === null ? null : withoutChange(now, before, value);
    if (now !== null && back !== null && replaceAccountValue(key, back, now)) {
      queueSave(key, back);
      showAgain(key);
      if (key === SETUP) window.dispatchEvent(new Event(SETUP));
    }
    return o === "stop" ? "refused" : "offline";
  }
  if (o === "ok") savedAs(r, key, value, madeAt.get(mark ?? ""));
  /* kept, or not kept and not tried again (it is undone below): no longer waiting */
  settle(owner, key, mark);
  nothingWaits();
  /* saved, but this key not as sent (its store link went to another store in the same second): said and put right above */
  if (o === "ok") return r?.refused?.[key] ? "refused" : r?.stale?.[key] && r.stale[key].value !== value ? "changed" : "ok";
  const why = o === "stop" ? "refused" : "offline";
  /* a newer change of it since is not undone */
  if (signedInAs() !== owner || marks.has(key) || pending.has(key)) return why;
  const real = (there ?? (await serverValue(key)))?.value;
  if (value !== null && !halted && signedInAs() === owner) replaceAccountValue(key, real ?? before, value);
  return why;
}

/** Sends one small key of the signed-in account straight to the server from a page that never sends the account's
    saves (the store as visitors see it, /store: oneTab.ts gate), and puts `value` in this browser only once the server
    kept it: until then this browser (and the dashboard tab beside it, which reads the same storage) goes on showing what
    the server has. The server checks it as any save (app/api/store PUT: "not-ready" with what is missing, a suspended
    store...), and a refusal is said as for any save (SaveNotice.tsx). Only this key goes: the account's other changes
    stay the dashboard tab's to send. True when the server kept it. */
export async function saveFromPreview(key: string, value: string): Promise<boolean> {
  const owner = signedInAs();
  if (!owner || halted || missingHere(key)) return false;
  const before = accountValue(key);
  const set = { [key]: value };
  const at = stamp();
  const r = await put(set, [], owner);
  if (halted || signedInAs() !== owner) return false;
  if (outcome(r, set, owner) !== "ok" || !r || r.refused?.[key]) return false;
  savedAs(r, key, value, at);
  /* the browser's storage event tells the dashboard tab (Dashboard.tsx reads the switch again) */
  restoreAccountValue(key, value, before);
  return true;
}

/** The server's copy of one key, put in this browser when it has none (nothing is sent back), with its version for the
    next save of it. For a page that would otherwise start the key from its defaults: the Info pages take the legal pages
    the server kept for a live store (server/legalPages.ts) instead of making them again from Diwan's newest text. True
    when it took one. */
export async function takeServerCopy(key: string): Promise<boolean> {
  const owner = signedInAs();
  if (halted || !owner) return false;
  try {
    const r = await fetch(`/api/store?keys=${encodeURIComponent(key)}`, { credentials: "same-origin", cache: "no-store", headers: accountHeader(owner), signal: timeoutSignal(20_000) });
    if (!r.ok || halted || signedInAs() !== owner) return false;
    const j = (await r.json()) as { data?: Record<string, unknown>; versions?: Record<string, unknown> };
    const v = j.data?.[key];
    if (typeof v !== "string" || !restoreAccountValue(key, v, null)) return false;
    const ver = j.versions?.[key];
    if (typeof ver === "string") writeBases(owner, { [key]: baseOf(key, ver, v) });
    return true;
  } catch {
    return false;
  }
}

/* One key as the server has it (null: none), with its version ("" for none); undefined when it can't be asked */
async function serverValue(key: string): Promise<{ value: string | null; v: string } | undefined> {
  return (await serverValues([key]))?.[key];
}
async function serverValues(keys: string[]): Promise<Record<string, { value: string | null; v: string }> | undefined> {
  if (halted) return undefined;
  try {
    const r = await fetch(`/api/store?keys=${keys.map(encodeURIComponent).join(",")}`, { credentials: "same-origin", cache: "no-store", headers: accountHeader(), signal: timeoutSignal(20_000) });
    if (!r.ok || halted) return undefined;
    const j = (await r.json()) as { data?: Record<string, unknown>; versions?: Record<string, unknown> };
    if (!j.data || typeof j.data !== "object") return undefined;
    const { data, versions } = j;
    return Object.fromEntries(keys.map((key) => [key, { value: typeof data[key] === "string" ? (data[key] as string) : null, v: typeof versions?.[key] === "string" ? (versions[key] as string) : "" }]));
  } catch {
    return undefined;
  }
}
