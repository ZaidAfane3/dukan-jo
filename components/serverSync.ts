/* Keeps a signed-in merchant's store on the server. Every page still saves to the browser as before; the browser's
   storage (installAccounts in demoSandbox.ts) also hands each change of the account's own data to queueSave, and the
   changes are sent to /api/store in small batches. On sign-in the whole store comes back from the server, so the
   merchant can close the site, come back days later or on another device, and carry on where they stopped.

   Pictures: before a key is sent, the picture data still inside it is sent on its own as files (components/media.ts
   picturesOutOf) and the key goes with their addresses; the browser's copy gets the smaller value too. The server does
   the same for anything that still arrives with pictures inside and answers with the values it kept ("rewritten").

   A save is never lost quietly, and one change can't sink the others: a big batch goes key by key, a refused batch is
   sent again key by key, and a key the server still refuses (too big, not valid) is announced with SAVE_REFUSED so the
   page says it was not saved (SaveNotice.tsx). */

import { accountValue, demoActive, replaceAccountValue, signedInAs } from "./demoSandbox";
import { cleanOrder, type Order } from "./records";
import { bounceIfSuspended } from "./suspended";

/* ---------------- store orders and the saved stock ----------------
   Customers' orders on the public store take their products out of the saved stock on the server, and count a
   coupon's use (server/storeOrders.ts). Each product and coupon in this browser's copy carries how many the store sold
   online as that copy knows it (soldOnline, usedOnline), so whatever page saves them, however old its list, the server
   takes again what that list has not seen, and answers with the value it kept: this browser keeps it, and the pages
   showing it read it again (a page left open never goes on from its older list).

   The "rev" kept here (per account, in a dukkan- key: never sent as store data) is only the newest store order this
   browser has fetched the products after, so the Orders page knows when to fetch them again (pullOnlineKeys). */

const ONLINE_KEYS = ["seen-products", "seen-coupons"];
const revsKey = () => `dukkan-revs:${signedInAs() ?? ""}`;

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
  if (!signedInAs() || running) return;
  const before = Object.fromEntries(ONLINE_KEYS.map((k) => [k, accountValue(k)]));
  try {
    const r = await fetch(`/api/store?keys=${ONLINE_KEYS.join(",")}`, { credentials: "same-origin", cache: "no-store" });
    if (!r.ok) return;
    const j = (await r.json()) as { data?: Record<string, unknown>; rev?: unknown };
    for (const k of ONLINE_KEYS) {
      const v = j.data?.[k];
      const was = before[k];
      if (typeof v !== "string" || was === null || pending.has(k) || running) continue;
      if (replaceAccountValue(k, v, was)) {
        setOnlineRev(j.rev, [k]);
        showAgain(k);
      }
    }
  } catch {
    /* offline: the next page load tries again */
  }
}

/** The orders customers placed on the public store (GET /api/orders, newest first, at most `pages` pages of 100), as the
    home page and Reports count them next to the orders kept in this browser (channel 1: the online store). Empty when
    not signed in, in the tour, or offline. */
export async function fetchStoreOrders(pages = 20): Promise<Order[]> {
  if (typeof window === "undefined" || demoActive() || !signedInAs()) return [];
  const out: Order[] = [];
  let url = "/api/orders";
  try {
    for (let i = 0; i < pages; i++) {
      const r = await fetch(url, { credentials: "same-origin", cache: "no-store" });
      if (!r.ok) break;
      const j = (await r.json()) as { orders?: unknown; next?: unknown };
      for (const x of Array.isArray(j.orders) ? j.orders : []) {
        const o = x && typeof x === "object" ? cleanOrder(x as Record<string, unknown>) : null;
        if (o) out.push({ ...o, channel: 1 });
      }
      if (typeof j.next !== "string") break;
      url = `/api/orders?before=${encodeURIComponent(j.next)}`;
    }
  } catch {
    /* offline: the orders read so far */
  }
  return out;
}

/* The pages that show the products or coupons (Products, Coupons, the store preview) read them again: the same event a
   change made in another tab sends. Called once this browser holds the server's kept copy, so a page left open never
   saves its older list over it. */
const showAgain = (k: string) => window.dispatchEvent(new StorageEvent("storage", { key: k }));

/* Another tab of this browser changed them (its event names the key as stored, with the account in front): the pages
   here read them again too */
let relaying = false;
function relayOtherTabs() {
  if (relaying || typeof window === "undefined") return;
  relaying = true;
  window.addEventListener("storage", (e) => {
    const me = signedInAs();
    if (!me || !e.key) return;
    const k = ONLINE_KEYS.find((x) => e.key === `acct:${me}:${x}`);
    if (k) showAgain(k);
  });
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

/* ---------------- changes the server has not confirmed ----------------
   Each change of the account's data is noted in this browser with the time it was made (a dukkan- key, per account:
   never sent as store data), until the server has it. So a change made without a connection, or just as the tab
   closed, is not lost: when a tab next takes the store from the server (keepUnsent, accounts.ts), the key keeps this
   browser's value and is sent again, unless the server's copy changed after it (on another device). */
const unsentKey = (who: string) => `dukkan-unsent:${who}`;

function unsentChanges(who: string | null): Record<string, number> {
  if (!who) return {};
  try {
    const v = JSON.parse(localStorage.getItem(unsentKey(who)) ?? "{}") as Record<string, unknown>;
    return Object.fromEntries(Object.entries(v).filter(([, t]) => typeof t === "number" && Number.isFinite(t))) as Record<string, number>;
  } catch {
    return {};
  }
}

function noteUnsent(who: string | null, add: string[], drop: string[]) {
  if (!who || (!add.length && !drop.length)) return;
  try {
    const u = unsentChanges(who);
    const now = Date.now();
    add.forEach((k) => (u[k] = now));
    drop.forEach((k) => delete u[k]);
    if (Object.keys(u).length) localStorage.setItem(unsentKey(who), JSON.stringify(u));
    else localStorage.removeItem(unsentKey(who));
  } catch {
    /* storage full or blocked: the change still goes as usual while the tab is open */
  }
}

/** The store as the server sent it, with the changes of this browser it has not confirmed kept in it and sent again.
    `times`: when the server last changed each key; a key it changed after this browser's change keeps the server's copy. */
export function keepUnsent(server: Record<string, string>, times: unknown): Record<string, string> {
  const who = signedInAs();
  const u = unsentChanges(who);
  const keys = Object.keys(u);
  if (!keys.length) return server;
  const at = times && typeof times === "object" ? (times as Record<string, unknown>) : {};
  const out = { ...server };
  const older: string[] = [];
  for (const k of keys) {
    const t = at[k];
    if (k in server && (typeof t !== "number" || t > u[k])) {
      older.push(k);
      continue;
    }
    const v = accountValue(k);
    if (v === null) delete out[k];
    else out[k] = v;
    pending.set(k, v);
  }
  noteUnsent(who, [], older);
  if (pending.size) {
    listen();
    schedule(1_000);
  }
  return out;
}

/** A change to the signed-in account's data (the key without its acct: prefix) */
export function queueSave(key: string, value: string | null) {
  pending.set(key, value);
  noteUnsent(signedInAs(), [key], []);
  relayOtherTabs();
  listen();
  schedule(800);
  /* no connection: said now (a save already on its way when the connection dropped can take long to fail) */
  if (typeof navigator !== "undefined" && navigator.onLine === false) waiting(true);
}

function listen() {
  if (listening || typeof window === "undefined") return;
  listening = true;
  /* closing the tab or switching away: send what is left straight away */
  window.addEventListener("pagehide", () => void flushSaves({ quick: true }));
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && void flushSaves({ quick: true }));
  /* the connection is back: what waits goes now, not after the longer wait between tries */
  window.addEventListener("online", () => pending.size && schedule(300));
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

/** Fired on window when the server refused a save for good; detail is its answer ("slug-taken", "suspended", "too-big",
    "invalid", or "media-full" when the store's space for pictures is full) */
export const SAVE_REFUSED = "dukkan-save-refused";
const refused = (why: string) => window.dispatchEvent(new CustomEvent(SAVE_REFUSED, { detail: why }));

/** Fired on window when changes could not reach the server and wait to be sent again (detail true: no connection, or
    the server is busy), and when they have gone since (detail false). SaveNotice.tsx says so. */
export const SAVE_WAITING = "dukkan-save-waiting";
let waitingNow = false;
const waiting = (on: boolean) => {
  if (on === waitingNow || typeof window === "undefined") return;
  waitingNow = on;
  window.dispatchEvent(new CustomEvent(SAVE_WAITING, { detail: on }));
};

/** True while some changes have not reached the server yet */
export const savesPending = () => pending.size > 0;

/** Sends the changes waiting to go. Resolves once the server has them (or they could not be sent). `quick`: the tab is
    closing or hidden, so they go at once as they are (no picture is sent on its own first; the server moves them). */
export function flushSaves(o: { quick?: boolean } = {}): Promise<void> {
  if (timer) clearTimeout(timer);
  timer = null;
  /* taken now, not when the save before it is done: the caller may sign out or drop what is left right after */
  const batch = pending;
  pending = new Map();
  if (!batch.size) return running ?? Promise.resolve();
  const n = ++taken;
  batch.forEach((_, k) => latest.set(k, n));
  const owner = signedInAs();
  if (o.quick) return sendBatch(batch, n, owner, true);
  const mine: Promise<void> = (running ?? Promise.resolve()).then(() => sendBatch(batch, n, owner, false));
  running = mine;
  void mine.finally(() => {
    if (running === mine) running = null;
  });
  return mine;
}

/* A batch body above this goes key by key (the server reads at most 8 MB, and one key's problem must not stop the rest) */
const SPLIT = 1_000_000;
/* A key longer than this that still holds picture data is not sent as it is (the server would refuse it: it reads at most
   8 MB, and keeps at most 3 MB per key once the pictures are out) */
const WAIT_OVER = 7_000_000;

type Reply = { status: number; result: string; rewritten?: Record<string, string> } | null;

async function put(set: Record<string, string>, remove: string[]): Promise<Reply> {
  const body = JSON.stringify({ set, remove });
  try {
    /* keepalive lets the request finish if the tab closes while it is on its way (its keys have already left the
       waiting list, so nothing would send them again); browsers allow it only for small bodies */
    const r = await fetch("/api/store", { method: "PUT", headers: { "Content-Type": "application/json" }, body, keepalive: body.length < 60_000, credentials: "same-origin" });
    const j = ((await r.json().catch(() => null)) ?? {}) as { result?: string; rewritten?: unknown };
    const rewritten = j.rewritten && typeof j.rewritten === "object" ? (j.rewritten as Record<string, string>) : undefined;
    return { status: r.status, result: j.result ?? (r.ok ? "ok" : "refused"), rewritten };
  } catch {
    /* offline or the server is restarting */
    return null;
  }
}

/* What happened to a request: sent, worth trying again later, or refused for good */
type Outcome = "ok" | "retry" | "stop" | "out";

function outcome(r: Reply, sent: Record<string, string>): Outcome {
  if (!r) return "retry";
  if (r.status >= 200 && r.status < 300) {
    /* the server kept some values with their pictures as files: this browser keeps that smaller copy, unless the page
       changed the key again since */
    for (const [k, v] of Object.entries(r.rewritten ?? {})) {
      if (typeof v !== "string" || typeof sent[k] !== "string" || !replaceAccountValue(k, v, sent[k])) continue;
      /* the server took again from the products or coupons what the store sold online since this copy: the pages
         showing them take the kept list, so their next save goes on from it */
      if (ONLINE_KEYS.includes(k)) showAgain(k);
    }
    return "ok";
  }
  /* signed out: maybe because Dukkan suspended the store while this tab was open, which the merchant should be told */
  if (r.status === 401) {
    void bounceIfSuspended();
    /* not kept: still noted as not sent, so it goes again once the account signs in here */
    return "out";
  }
  /* refused by Dukkan (a request not from its own pages, a taken store link, a suspended store) or for its size or form: sending it again
     would not help, so the page says it was not kept (SaveNotice.tsx) */
  if (r.status === 403 || r.status === 409 || r.status === 423 || r.status === 400 || r.status === 413) {
    refused(r.status === 413 ? "too-big" : r.status === 400 ? "invalid" : r.result);
    return "stop";
  }
  /* too many tries, or the server is not ready: later */
  return "retry";
}

async function sendBatch(batch: Map<string, string | null>, n: number, owner: string | null, quick: boolean): Promise<void> {
  /* the account these changes belong to: if another one signs in while pictures are on their way, they are not sent.
     Signing out is fine: its session still holds until logOut has waited for this. */
  const stillOwner = () => {
    const now = signedInAs();
    return now === owner || now === null;
  };
  const newer = (k: string) => pending.has(k) || (latest.get(k) ?? 0) > n;
  /* some keys were put back to wait for their pictures */
  let wait = false;

  if (!quick) {
    /* a picture being cut: its key waits until the cut is done */
    if (holds) {
      const { holdsPictures } = await import("./media");
      batch.forEach((v, k) => {
        if (v !== null && holdsPictures(k, v)) {
          batch.delete(k);
          if (!pending.has(k)) pending.set(k, v);
        }
      });
      if (pending.size) schedule(1_500);
    }
    /* picture data still inside a key is sent on its own first (see media.ts), and this browser keeps the smaller copy */
    if (Array.from(batch.values()).some((v) => v !== null && (v.includes("data:image/") || v.includes('"media":"bg-')))) {
      const { holdsPictures, picturesOutOf } = await import("./media");
      for (const [k, v] of Array.from(batch)) {
        if (v === null || !holdsPictures(k, v) || !stillOwner()) continue;
        const next = await picturesOutOf(k, v).catch(() => v);
        if (next === v || !stillOwner()) continue;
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
        if (!pending.has(k)) pending.set(k, v);
        wait = true;
      }
    });
    if (wait) {
      failures++;
      schedule(Math.min(60_000, 2_000 * 2 ** failures));
    }
  }
  /* a key changed again while the pictures were going: its newer value goes with the next save instead */
  Array.from(batch.keys()).forEach((k) => newer(k) && batch.delete(k));
  if (!batch.size) return;

  const set: Record<string, string> = {};
  const remove: string[] = [];
  batch.forEach((v, k) => (v === null ? remove.push(k) : (set[k] = v)));
  const size = Object.entries(set).reduce((t, [k, v]) => t + k.length + v.length, 0);

  /* the keys to send again later, and those the server answered for good */
  const again = new Set<string>();
  const settled = new Set<string>();
  const oneByOne = async () => {
    const asks: [string[], Record<string, string>, string[]][] = Object.keys(set).map((k) => [[k], { [k]: set[k] }, []]);
    if (remove.length) asks.push([remove, {}, remove]);
    const run = async ([keys, s, r]: (typeof asks)[number]) => {
      const o = outcome(await put(s, r), s);
      keys.forEach((k) => (o === "retry" ? again : o === "out" ? null : settled)?.add(k));
    };
    /* closing: all at once, there may be no time to wait; otherwise in order */
    if (quick) await Promise.all(asks.map(run));
    else for (const a of asks) await run(a);
  };

  if (size > SPLIT && batch.size > 1) await oneByOne();
  else {
    const r = await put(set, remove);
    /* refused for its size or form with several keys in it: each key on its own, so only the one at fault is refused */
    if (r && (r.status === 400 || r.status === 413) && batch.size > 1) await oneByOne();
    else {
      const o = outcome(r, set);
      batch.forEach((_, k) => (o === "retry" ? again : o === "out" ? null : settled)?.add(k));
    }
  }
  /* the server has them (or refused them for good): no longer noted, unless the page changed them again since */
  noteUnsent(owner, [], Array.from(settled).filter((k) => !newer(k)));

  if (!again.size) {
    /* a key waiting for its pictures keeps the growing wait between tries */
    if (!wait) failures = 0;
    if (!quick) waiting(false);
    return;
  }
  /* put them back (anything changed since is newer and wins) and try again a little later */
  again.forEach((k) => !newer(k) && pending.set(k, batch.get(k) ?? null));
  waiting(true);
  failures++;
  schedule(Math.min(60_000, 2_000 * 2 ** failures));
}

/** Sends again, once, the keys of this browser that still hold pictures inside them (saved before pictures went to the
    server as files, or the background kept only in this browser): they are moved out on the way (see sendBatch). Called
    once the tab has the store as the server has it (accounts.ts syncOnOpen). */
export async function resendOldPictures(data: Record<string, string>) {
  const { holdsPictures } = await import("./media");
  let any = false;
  for (const [k, v] of Object.entries(data)) {
    if (!pending.has(k) && holdsPictures(k, v)) {
      pending.set(k, v);
      any = true;
    }
  }
  if (any) schedule(2_000);
}

/** Forgets the changes waiting to go (used when signing out after they were sent, or when the account changes) */
export function dropSaves() {
  if (timer) clearTimeout(timer);
  timer = null;
  pending = new Map();
}
