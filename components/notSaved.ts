/* What the "not saved" note (SaveNotice.tsx) is about, so it goes once the same data is saved after all, whatever it was
   refused for, and stays while that data is still not saved, also when something else saves (23 Dec 2026). serverSync.ts
   notes each refusal with its key and tells of each save the server kept. Only in this page's memory, like the note. */

/** Fired on window when what a note was about is saved now; detail is its reason (serverSync.ts SAVE_REFUSED's words) */
export const SAVE_PUT_RIGHT = "bastah-save-put-right";

type Refusal = {
  why: string;
  key: string;
  /* when it was refused, in the order of the page's changes (stamp): only a change made after it can put it right */
  at: number;
  path: string;
  /* the copy this browser took back, and the parts of the refused one that were different; left out: this browser still
     has all he changed, so any later save of the key holds it */
  kept?: string | null;
  parts?: string[];
};
let list: Refusal[] = [];
let count = 0;
/** The next moment, in the order of the page's changes and refusals */
export const stamp = () => ++count;

const DESIGN = "seen-storefront";
/* a picture sent on its own as he chose it, before any save: about the page he chose it on */
const FILES = "*files";
/* said by a page or a file's own sending, with no key: what they are about */
const ABOUT: Record<string, string> = { "theme-not-bought": DESIGN, "background-gone": DESIGN, "plan-video": DESIGN, "media-day": FILES, "media-full": FILES };

/* the key whose content another one's save takes the place of: the designer's draft goes with the design saved from it */
const REPLACES: Record<string, string> = { [DESIGN]: "seen-design-draft" };

/* A saved value in its parts: a list by its items' ids, the rest by its fields. The setup's pickup and delivery are one
   part: one form saves them, and he may put a refused change right with either. */
function partsOf(key: string, text: string | null | undefined): Map<string, string> {
  let v: unknown = null;
  try {
    v = JSON.parse(text ?? "null");
  } catch {
    return new Map([["", text ?? ""]]);
  }
  if (Array.isArray(v)) return new Map(v.map((x, i) => [String((x as { id?: unknown } | null)?.id ?? `#${i}`), JSON.stringify(x)]));
  if (!v || typeof v !== "object") return new Map(v === null ? [] : [["", JSON.stringify(v)]]);
  const o = v as Record<string, unknown>;
  if (key !== "seen-setup") return new Map(Object.entries(o).map(([k, x]) => [k, JSON.stringify(x)]));
  const { pickup, shipping, ...rest } = o;
  return new Map([...Object.entries(rest).map(([k, x]) => [k, JSON.stringify(x)] as [string, string]), ["delivery", JSON.stringify([!!pickup, shipping ?? null])]]);
}
const different = (a: Map<string, string>, b: Map<string, string>) => [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k));

/** `key` was refused for `why`. `back`: this browser took another copy of it back (`kept`) in place of `mine`; `parts`
    names what was refused in it when it is known. */
export function noteNotSaved(why: string, key: string, back?: { mine?: string | null; kept: string | null; parts?: string[] }) {
  const parts = back && (back.parts ?? different(partsOf(key, back.mine), partsOf(key, back.kept)));
  list = list.filter((r) => r.why !== why || (r.key !== key && r.key !== FILES));
  list.push({ why, key, at: stamp(), path: typeof window === "undefined" ? "" : (window.location?.pathname ?? ""), ...(back && parts?.length ? { kept: back.kept, parts } : {}) });
}
/** `key` was saved as `value`, naming pictures the server no longer has (`ids`): put right once the parts naming them change */
export function noteGone(why: string, key: string, value: string, ids: string[]) {
  const parts = [...partsOf(key, value)].filter(([, x]) => ids.some((id) => x.includes(id))).map(([p]) => p);
  noteNotSaved(why, key, { kept: value, parts });
}
/** A note shown with no refusal noted for it: noted now, when what it is about is known */
export function noteShown(why: string) {
  if (Object.hasOwn(ABOUT, why) && !list.some((r) => r.why === why)) noteNotSaved(why, ABOUT[why]);
}

function drop(done: (r: Refusal) => boolean) {
  const gone = new Set(list.filter(done).map((r) => r.why));
  if (!gone.size) return;
  list = list.filter((r) => !done(r));
  gone.forEach((why) => {
    if (!list.some((r) => r.why === why)) window.dispatchEvent(new CustomEvent(SAVE_PUT_RIGHT, { detail: why }));
  });
}
/** The server has `value` of `key` now, from a change made at `at` (stamp; none: not a change made on this page) */
export function noteSaved(key: string, value: string | null, at: number | undefined) {
  if (at === undefined || !list.length) return;
  const path = window.location?.pathname ?? "";
  const now = partsOf(key, value);
  drop((r) => {
    if (at > r.at && value !== null && r.key === REPLACES[key]) return true;
    if (at <= r.at || (r.key === FILES ? r.path !== path : r.key !== key)) return false;
    if (!r.parts) return true;
    const was = partsOf(key, r.kept);
    return r.parts.some((p) => now.get(p) !== was.get(p));
  });
}
/** `key` was taken away here and there was nothing of it: what could not be kept of it (this browser was full) is not wanted
    any more */
export const noteDropped = (key: string) => void (list.length && drop((r) => r.key === key && !r.parts));
/** He pressed Save on the page it was refused on, with `key` as the server has it: he put it back himself (`at`: when he
    pressed). What his plan held back is still held back. */
export function notePutBack(key: string, at: number) {
  const path = window.location?.pathname ?? "";
  drop((r) => r.key === key && !!r.parts && r.at < at && r.path === path && !r.why.startsWith("plan-"));
}
/** The reasons still not put right, the newest last */
export const stillNotSaved = (): string[] => list.map((r) => r.why);
/** Another account signed in, or (`shown`) he closed the note of those it shows, one at a time */
export const forgetNotSaved = (shown: (why: string) => boolean = () => true) => void (list = list.filter((r) => !shown(r.why)));
