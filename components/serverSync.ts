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
import { noteNoConnection } from "./connection";
import { timeoutSignal } from "./timeoutSignal";
import { changeHeld, changeNotKept } from "./undo";
import { forgetNotSaved, noteGone, noteNotSaved, notePutBack, noteSaved, stamp } from "./notSaved";
import { browserOnlyKey } from "./browserKeys";

/* ---------------- store orders and the saved stock ----------------
   Customers' orders on the public store take their products out of the saved stock on the server
   (server/storeOrders.ts). Each product in this browser's copy carries how many the store sold online as that copy
   knows it (soldOnline), so whatever page saves them, however old its list, the server
   takes again what that list has not seen, and answers with the value it kept: this browser keeps it, and the pages
   showing it read it again (a page left open never goes on from its older list).

   The "rev" kept here (per account, in a dukkan- key: never sent as store data) is only the newest store order this
   browser has fetched the products after, so the Orders page knows when to fetch them again (pullOnlineKeys). */

export const ONLINE_KEYS = ["seen-products"];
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
/* the requests on their way, by key */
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
   drafts (ticketDrafts.ts), when this browser first saw the account (TwoStepPrompt.tsx: the 2-step reminder's clock),
   the "Use here" message between tabs (oneTab.ts) and that his first design still waits (store/memory.ts). Left under the old email, nothing would read them again, and the next
   sign-in would remove them as another account's. */
const NAMED_BESIDE = ["bastah-ticket-drafts:", "bastah-2fa-first-seen:", "bastah-tab-message:", "bastah-first-design:"];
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

/** A change to the signed-in account's data (the key without its acct: prefix) */
export function queueSave(key: string, value: string | null) {
  noteChange(key);
  if (value === null) removals.add(key);
  else removals.delete(key);
  failedWrites.delete(key);
  /* not the account's active tab: nothing of it is sent */
  if (!gate()) return;
  refusedCopies.delete(key);
  writtenAgain.delete(key);
  sameAt.delete(key);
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
let savePressed = 0;

/** Fired on window when the server refused a save for good; detail is its answer ("suspended", "not-ready", "too-big",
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
/** Says it: his design was not kept, because the store is missing this */
export const tellNotReady = (missing: unknown, why: unknown) => {
  notReadyReason = { missing, why };
  refused("not-ready");
};

/** Fired on window when a theme was not put on the store because it is a paid one this store has not bought: the server
    refused it, or the page (the designer, My themes) stopped it before sending anything; detail is the theme's id.
    SaveNotice.tsx says so, with a way to buy it. */
export const THEME_NOT_BOUGHT = "bastah-theme-not-bought";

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
    their own (no connection, the server busy, the session gone: SaveNotice.tsx says so too). */
export async function sendNow(): Promise<"ok" | "refused" | "waiting"> {
  if (typeof window === "undefined") return "ok";
  let no = false;
  /* what his plan held back ("plan-..."), a picture with no room as a file ("media-...": it stays where it was), and one
     the server no longer has ("picture-gone"), are said beside a save the server did keep: not a refused one, which the button would ask him to send again */
  const hear = (e: Event) => {
    const why = String((e as CustomEvent<unknown>).detail);
    if (!why.startsWith("plan-") && !/^(background-(day|full|later)|media-(day|full)|picture-gone.*)$/.test(why)) no = true;
  };
  window.addEventListener(SAVE_REFUSED, hear);
  savePressed++;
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
    savePressed--;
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
type Reply = { status: number; result: string; key?: unknown; planHeld?: { products?: number; limit?: number }; rewritten?: Record<string, string>; versions?: Record<string, string>; stale?: Record<string, Stale>; refused?: Record<string, Held>; gone?: Record<string, unknown>; missing?: unknown; why?: unknown } | null;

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
   copy was made: the server keeps its newer copy and this browser takes it, and the page says some changes were not
   saved. False as for mergeStale: it stays in the outbox. */
function takeTheirs(who: string | null, k: string, sent: string, theirs: Stale): boolean {
  const owner = follow(who);
  if (!owner || signedInAs() !== owner || halted) return false;
  const own = typeof theirs.value === "string" && ownText(readBases(owner)[k], theirs.value);
  writeBases(owner, { [k]: { v: theirs.v, m: {} } });
  /* the server already has exactly this copy: it is this browser's own save (sent as the tab closed, kept, its answer
     lost), not another device's. Saved: it goes on from the server's version, and nothing is said */
  if (theirs.value === sent) return true;
  /* the same, but that save went with its picture data inside (sent as the tab closed, when they are not sent first)
     and the server kept each picture as a file: equal once every picture data of this copy is matched with a file
     address at the same place. This browser takes the server's copy (the files), and nothing is said. */
  const before = withPictureData.get(k);
  withPictureData.delete(k);
  if (typeof theirs.value === "string" && sameButFiles(before && before.out === sent ? before.src : sent, theirs.value)) {
    replaceAccountValue(k, theirs.value, sent);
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
  /* A list with no version known here says "" (none on the server, as far as this page knows), also when a list is
     removed: the server's own, which this page never saw, is then never replaced or removed by it. The other keys with a
     version name it for a removal from the outbox too. */
  const based = (k: string) => LIST_KEYS.has(k) || (!!bases[k] && VERSION_KEYS.has(k) && replay.has(k));
  const base = Object.fromEntries([...Object.keys(set).filter(based), ...remove.filter((k) => LIST_KEYS.has(k) || (!!bases[k] && VERSION_KEYS.has(k) && replay.has(k)))].map((k) => [k, bases[k]?.v ?? ""]));
  const body = JSON.stringify(Object.keys(base).length ? { set, remove, base } : { set, remove });
  noteSent(me, set);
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
      kept[k] = baseOf(k, v, r.rewritten?.[k] ?? sent[k]);
    }
    /* removed on the server: a later save of it must find none there */
    for (const k of removed) {
      if (!(LIST_KEYS.has(k) || VERSION_KEYS.has(k)) || r.stale?.[k]) continue;
      kept[k] = { v: "", m: {} };
      staleTries.delete(k);
      if (me) sentItems.delete(sentKey(me, k));
    }
    if (me && Object.keys(kept).length) writeBases(me, kept);
    /* the lists not saved because another device changed them: merged and sent again; a key that is not a list takes
       the server's newer copy */
    for (const [k, st] of Object.entries(r.stale ?? {})) {
      if (typeof sent[k] !== "string" || !st || typeof st.v !== "string") continue;
      const handled = LIST_KEYS.has(k) ? mergeStale(owner, k, sent[k], st) : takeTheirs(owner, k, sent[k], st);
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
    }
    for (const k of Object.keys(sent)) withPictureData.delete(k);
    /* saved, but naming pictures the server no longer has (app/api/store "gone"): customers would see an empty place, so he
       is told to choose them again, and the same file chosen again is sent again */
    for (const [k, list] of Object.entries(r.gone ?? {})) {
      const ids = Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : [];
      if (!ids.length || typeof sent[k] !== "string") continue;
      const why = k === "seen-products" ? "picture-gone-product" : "picture-gone";
      noteGone(why, k, r.rewritten?.[k] ?? sent[k], ids);
      refused(why);
      void import("./media").then((m) => m.forgetSent(ids));
    }
    /* what his plan did not let in (app/api/store planHeld): this browser took the kept copy above; the page shows it and
       says why (SaveNotice.tsx), and the plan's numbers are read again */
    const held = r.planHeld;
    if (held && typeof held === "object") {
      if (held.products) showAgain("seen-products");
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
      void import("./planClient").then((m) => m.refreshPlan());
    }
    return "ok";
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
    const why = r.status === 413 ? "too-big" : r.status === 400 || r.status === 403 ? "invalid" : r.result;
    for (const [k, v] of Object.entries(sent)) {
      noteRefusedCopy(owner, k, v);
      noteNotSaved(why, k);
      if (why === "too-big" && LIST_KEYS.has(k)) void fitAgain(owner, k, v, r.key === k);
    }
    refused(why);
    return "stop";
  }
  /* too many tries, or the server is not ready: later */
  return "retry";
}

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
   (notSaved.ts). Not one it found changed elsewhere in that same save. */
function savedAs(r: Reply, k: string, v: string | null, at: number | undefined) {
  if (r && !r.stale?.[k]) noteSaved(k, r.rewritten?.[k] ?? v, at);
}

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
  if (!quick) {
    /* a picture being cut: its key waits until the cut is done */
    if (holds && !savePressed) {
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
    if (Array.from(batch.values()).some((v) => v !== null && v.includes("data:image/"))) {
      const { holdsPictures, picturesOutOf } = await import("./media");
      for (const [k, v] of Array.from(batch)) {
        if (v === null || !batch.has(k) || !holdsPictures(k, v) || !stillOwner()) continue;
        const next = await picturesOutOf(k, v).catch(() => v);
        if (next === v || !stillOwner()) continue;
        /* a change left in the outbox: kept with its picture data until answered (takeTheirs) */
        if (replay.has(k) && VERSION_KEYS.has(k)) withPictureData.set(k, { out: next, src: v });
        replaceAccountValue(k, next, v);
        batch.set(k, next);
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
  if (!batch.size) return;

  const set: Record<string, string> = {};
  const remove: string[] = [];
  batch.forEach((v, k) => (v === null ? remove.push(k) : (set[k] = v)));
  const size = Object.entries(set).reduce((t, [k, v]) => t + k.length + v.length, 0);

  /* the keys to send again later */
  const again = new Set<string>();
  /* Sends these keys in one request. Refused for one key's fault (its size or form) or for a reason that may be one
     key's (403) with several in it, nothing is settled and the answer is false: they go again apart. */
  const send = async (keys: string[]): Promise<boolean> => {
    for (;;) {
      /* taken by a later save while the ones before it went (a quick save as the tab hid): that one sends it */
      const ks = keys.filter((k) => !newer(k));
      if (!ks.length) return true;
      const s = Object.fromEntries(ks.filter((k) => Object.hasOwn(set, k)).map((k) => [k, set[k]]));
      const rm = ks.filter((k) => remove.includes(k));
      const r = await put(s, rm, owner);
      if (ks.length > 1 && r && (r.status === 400 || r.status === 413 || r.status === 403)) return false;
      const keep = new Set<string>();
      const o = outcome(r, s, owner, keep, rm);
      if (o === "ok") for (const k of ks) if (!keep.has(k)) savedAs(r, k, s[k] ?? null, madeAt.get(sent.get(k) ?? ""));
      /* kept, or refused for good (already said): either way no longer waiting */
      ks.forEach((k) => (o === "retry" ? again.add(k) : !keep.has(k) && settle(owner, k, sent.get(k))));
      return true;
    }
  };
  const oneByOne = async (refusedWhole: boolean) => {
    const asks = [...Array.from(batch.keys()).filter((k) => !remove.includes(k)).map((k) => [k]), remove].filter((ks) => ks.length);
    const run = async (ks: string[]) => {
      if (!(refusedWhole && ks.length === batch.size) && (await send(ks))) return;
      /* one of them is at fault (a list too big, say): each on its own, so the others are kept */
      for (const k of ks) await send([k]);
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
  const done = Array.from(batch.keys()).filter((k) => !again.has(k));
  if (done.length && typeof window !== "undefined") window.dispatchEvent(new CustomEvent(SAVES_CONFIRMED, { detail: done }));
  if (!again.size) {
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
    server as files): they are moved out on the way (see sendBatch). Called
    once the tab has the store as the server has it (accounts.ts syncOnOpen), or keeps its own because changes were
    still waiting: those go first (resumeSaves).
    `check`: the tab did not ask the server for the store on this load (it synced earlier), so its copy may be older than
    what another device saved since: a key is sent again only when the server still has exactly this browser's copy of
    it, never over a newer one. Only a key with a picture that can still become a file is sent (a tiny icon is kept inside
    its key for good, and would otherwise go again on every load). */
export async function resendOldPictures(data: Record<string, string>, { check = false }: { check?: boolean } = {}) {
  resumeSaves();
  const { holdsPictures } = await import("./media");
  const { picturesIn } = await import("./mediaRules");
  const me = signedInAs();
  let keys = Object.keys(data).filter((k) => !pending.has(k) && holdsPictures(k, data[k]) && picturesIn(data[k]).length > 0);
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
  removals.clear();
  staleTries.clear();
  fitted.clear();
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

/** The server's copy of one key, put in this browser when it has none (nothing is sent back), with its version for the
    next save of it. For a page that would otherwise start the key from its defaults (the
    Instagram import). True when it took one. */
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
