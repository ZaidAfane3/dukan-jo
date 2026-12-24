import { noteNoConnection } from "./connection";
import { OTHER_DEVICE_EVENT } from "./signedOut";
import { timeoutSignal } from "./timeoutSignal";

/* The one way a page sends a change to the server (every fetch that is not a read: components/sendRules.test.ts). What
   goes wrong with sending is settled here, once:
   - pressed twice (a double click, Enter twice), the same change goes once and both presses get its answer;
   - each change carries a key (REQUEST_KEY). One whose answer was lost (no connection, no answer in time, the server's
     own error) keeps its key, also over a reload, so the same change sent again is the same request to the server, which
     answers it with what it did the first time (server/onceKey.ts) and never makes a second one;
   - it always ends: with no answer in time it is `status: 0`, never an error thrown and never a wait for ever.
   Dashboard pages call it through merchantCall (merchantApi.ts), Diwan's through send (diwan/ui.tsx): those also say who
   is sending. A form's own side (its button, its fields, its words) is useSending.ts. */

/** The header with the request's key (server/onceKey.ts reads it) */
export const REQUEST_KEY = "X-Request-Key";

export type Answer = {
  ok: boolean;
  /** 0: no answer came, it may or may not have been done */
  status: number;
  data: any;
  /** an earlier press sent this same request: the answer may be the one kept from then */
  before?: true;
};
export type SendOptions = {
  headers?: Record<string, string>;
  /** who is signed in: the same words sent by the next person are another request */
  who?: string | null;
  /** how long an answer may take */
  wait?: number;
  /** the page is closing: the request may outlive it (browsers allow it for small bodies only) */
  leaving?: boolean;
  /** counts by itself however often it is sent (a visit, "seen"): no key */
  fresh?: boolean;
  /** the same words are a new change all the same: a new key (store/memory.ts: the answer kept under the old one is from
      before something else changed) */
  anew?: boolean;
  /** the same press sent once more by itself, as it had no answer */
  retry?: boolean;
  /** it says by how much, not how many: done under another key it would count twice, so it keeps its key until it is
      answered itself */
  counts?: boolean;
};

export const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `k${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`);

/* ---------------- the keys of changes with no answer yet ----------------
   Kept in this browser (a reload, a draft brought back in a new tab), under a mark of what was sent: never the words
   themselves. As long as the server keeps its answers. */
const STORE = "bastah-sending";
const KEEP_MS = 24 * 60 * 60_000;
const MOST = 30;
type Unanswered = Record<string, { key: string; at: number; path: string; made: boolean; before?: true; counts?: true }>;
let here: Unanswered = {};
/* the browser had no room for the last ones: only this page's memory has them */
let onlyHere = false;
function unanswered(): Unanswered {
  try {
    /* another tab of this browser may have let some go: what is kept there counts, not what this page remembers */
    const kept = JSON.parse(localStorage.getItem(STORE) ?? "{}") as Unanswered;
    here = onlyHere ? { ...here, ...kept } : kept;
  } catch {
    /* no storage: this page's own memory */
  }
  return here;
}
function keep(all: Unanswered) {
  const fresh = Object.entries(all).filter(([, v]) => typeof v?.key === "string" && Date.now() - v.at < KEEP_MS);
  here = Object.fromEntries(fresh.sort((a, b) => b[1].at - a[1].at).slice(0, MOST));
  try {
    localStorage.setItem(STORE, JSON.stringify(here));
    onlyHere = false;
  } catch {
    onlyHere = true;
  }
}
/* The mark got its answer: it is let go, and with it the others about the same thing (the same address, or one under it):
   "on" with no answer, then "off", then "on" again is a new "on", not the first one asked about again. (Not one that
   `counts`: whether it is a new one is told by what he saw, store/memory.ts stale.) */
function answered(mark: string, path: string) {
  const about = (x: { path: string; made: boolean }) => x.path === path || x.path.startsWith(`${path}/`) || (!x.made && path.startsWith(`${x.path}/`));
  here = Object.fromEntries(Object.entries(unanswered()).filter(([m, x]) => m !== mark && (x.counts || !about(x))));
  keep(here);
}
/** Lets go of those that these people sent (`whose`: by the email they were signed in with): forgetAccount.ts */
export function forgetSending(whose: (who: string) => boolean) {
  const all = Object.entries(unanswered());
  const left = all.filter(([, x]) => !whose(String(x?.path).split(" ")[0]));
  if (left.length < all.length) keep(Object.fromEntries(left));
}
const placeOf = (path: string, who?: string | null) => `${who ?? ""} ${path.split("?")[0]}`;
/** A short mark of a text (two 32-bit sums and its length) */
function markOf(text: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 16777619) >>> 0;
    b = Math.imul(b + text.charCodeAt(i), 2246822507) >>> 0;
  }
  return `${a.toString(36)}-${b.toString(36)}-${text.length.toString(36)}`;
}

/* ---------------- sending ---------------- */

/** An answer that says what became of the change. "Slow down", and one that is not Bastah's own (from what stands before
    the server), say nothing of it: sent before, it may be done all the same. */
export const decides = (r: Pick<Answer, "status" | "data">): boolean => r.status > 0 && r.status < 500 && r.status !== 429 && (r.status < 300 || typeof r.data?.result === "string");

/* a second press this soon after the answer is the same press (the answer can come between the two clicks) */
export const SAME_PRESS_MS = 600;
/* the latest change of each address: an equal one joins it, while "on, off, on" sends all three */
const latest = new Map<string, { text: string; answer: Promise<Answer>; until: number }>();

export function sendChange(path: string, method: "POST" | "PUT" | "PATCH" | "DELETE", body?: unknown, o: SendOptions = {}): Promise<Answer> {
  const raw = typeof Blob !== "undefined" && body instanceof Blob;
  const sent = raw ? body : body === undefined ? undefined : JSON.stringify(body);
  /* (the server knows a file's bytes again: server/media.ts) */
  if (raw || o.fresh) return request(path, method, sent, o, o.headers);
  /* a password or a code is never part of the mark (it is kept in the browser), and typed wrong, then right, it is the same
     request (the server takes a repeat only with the same words: onceKey.ts). In a change of the store a code is a
     discount's: no secret, and another code is another change. (The password form names its two "current" and "next".) */
  const secret = path.startsWith("/api/store/change/") ? /password/i : path.startsWith("/api/account/password") ? /password|code|^(current|next)$/i : /password|code/i;
  const same = JSON.stringify(body ?? null, (k, v) => (secret.test(k) ? undefined : v));
  const place = placeOf(path, o.who);
  const text = `${method} ${path} ${sent ?? ""}`;
  const before = latest.get(place);
  if (!o.anew && before && before.text === text && Date.now() < before.until) return before.until === Infinity ? before.answer : before.answer.then((r) => ({ ...r, before: true }));

  const mark = markOf(`${o.who ?? ""} ${method} ${path} ${same}`);
  const all = unanswered();
  const had = all[mark];
  const again = !o.anew && had && Date.now() - had.at < KEEP_MS;
  const key = again ? had.key : newKey();
  const earlier = again && (!o.retry || had.before) ? { before: true as const } : null;
  /* kept from the start: the page may close before the answer */
  keep({ ...all, [mark]: { key, at: Date.now(), path: place, made: method === "POST", ...(o.counts ? { counts: true as const } : {}), ...earlier } });
  const mine = { text, until: Infinity, answer: Promise.resolve<Answer>({ ok: false, status: 0, data: null }) };
  mine.answer = request(path, method, sent, o, { ...o.headers, [REQUEST_KEY]: key }).then((r) => {
    mine.until = r.ok ? Date.now() + SAME_PRESS_MS : 0;
    if (decides(r)) answered(mark, place);
    return { ...r, ...earlier };
  });
  latest.set(place, mine);
  if (latest.size > 200) latest.delete(latest.keys().next().value!);
  return mine.answer;
}

async function request(path: string, method: string, body: string | Blob | undefined, o: SendOptions, headers?: Record<string, string>): Promise<Answer> {
  const text = typeof body === "string";
  try {
    const r = await fetch(path, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json", ...(text ? { "Content-Type": "application/json" } : {}), ...headers },
      body,
      keepalive: !!o.leaving && (!text || new TextEncoder().encode(body).length < 32_000),
      signal: timeoutSignal(o.wait ?? 60_000),
    });
    const said = await r.text();
    let data: any = null;
    try {
      data = JSON.parse(said);
    } catch {
      /* a success cut off on the way: what it did is not known, so it counts as no answer */
      if (r.ok && said) throw new Error("cut off");
    }
    if (r.status === 401 && data?.result === "other-device" && typeof window !== "undefined") window.dispatchEvent(new Event(OTHER_DEVICE_EVENT));
    return { ok: r.ok, status: r.status, data };
  } catch {
    noteNoConnection();
    return { ok: false, status: 0, data: null };
  }
}
