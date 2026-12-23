import { demoActive, signedInAs } from "../demoSandbox";
import type { MediaProblem } from "../media";
import { PICTURE_KEYS } from "../mediaRules";
import { merchantCall, onServer } from "../merchantApi";
import type { SellNeed } from "../safeOrder";
import { cleanWhy, type SellWhy } from "../sellWhy";
import { seenDone } from "../sendChange";
import { lostSession } from "../serverSync";
import { bounceIfSuspended } from "../suspended";
import { applyChange, type Change } from "./apply";
import { isKind, KIND_NAMES, KINDS, readKind, type Fields, type OneKind as Kind, type One as Kinds } from "./kinds";

/* Where the store's values are (memory.ts asks here, the pages never do): Bastah's server for a signed-in merchant, or
   this browser's own storage for a guest and for the tour's made-up store, which send nothing. */

export type Values = Partial<{ [K in Kind]: Kinds[K] }>;
export type Read = { rev: number; values: Values };
/** What became of a change:
    - ok: kept. `gone`: it names pictures the server no longer has;
    - changed: the same thing was changed elsewhere since he saw it; nothing was kept, and the page has the newer value now;
    - refused: not kept. `missing` and `why`: the store can't open yet, and what it needs. `picture`: why a picture in it
      could not be sent;
    - offline: there was no answer, and it was not done. */
export type Outcome = { result: "ok"; gone?: string[] } | { result: "changed" } | { result: "refused"; missing?: SellNeed[]; why?: SellWhy; picture?: Exclude<MediaProblem, "offline"> } | { result: "offline" };
export type Done = { outcome: Outcome; read?: Read };

export type Backend = { read: () => Promise<Read | null>; change: (c: Change) => Promise<Done> };

function readOf(data: Record<string, unknown>): Read | undefined {
  const { rev, values } = data;
  if (typeof rev !== "number" || !values || typeof values !== "object") return undefined;
  return { rev, values: Object.fromEntries(Object.entries(values).filter(([k]) => isKind(k)).map(([k, v]) => [k, KINDS[k as Kind].read(v)])) };
}

const NEEDS = ["pay", "delivery", "setup"];
/** What a store that can't open is missing, when the answer says only what this page knows */
function needsOf(data: Record<string, unknown>): { missing: SellNeed[]; why?: SellWhy } | null {
  const m = data.missing;
  return Array.isArray(m) && m.length && m.every((x) => NEEDS.includes(x)) ? { missing: m as SellNeed[], why: cleanWhy(data.why) } : null;
}

/* A picture that could not be sent when he chose it goes now: a change carries its address only (server/store/change.ts) */
async function picturesFirst(c: Change): Promise<Change | { problem: MediaProblem }> {
  const held = Object.entries(c.set).filter((x): x is [string, string] => typeof x[1] === "string" && x[1].startsWith("data:image/"));
  if (!held.length) return c;
  const { sendNewPicture } = await import("../media");
  const set: Record<string, unknown> = { ...c.set };
  for (const [f, picture] of held) {
    const r = await sendNewPicture(picture, PICTURE_KEYS[KINDS[c.kind].key]);
    if ("problem" in r) return r;
    set[f] = r.url;
  }
  return { ...c, set: set as Fields };
}

const server: Backend = {
  async read() {
    const r = await merchantCall(`/api/store/kinds?of=${KIND_NAMES.join(",")}`, "GET");
    if (r?.status === 401 || r?.data.result === "other-account") lostSession();
    return r?.status === 200 ? readOf(r.data) ?? null : null;
  },
  async change(asked) {
    const who = signedInAs();
    const c = await picturesFirst(asked);
    if ("problem" in c) return { outcome: c.problem === "offline" ? { result: "offline" } : { result: "refused", picture: c.problem } };
    /* signed out, or another account, while a picture went */
    if (signedInAs() !== who) return { outcome: { result: "refused" } };
    const path = `/api/store/change/${c.kind}/${c.id}`;
    const r = await merchantCall(path, "POST", { do: [c] });
    if (!r || r.status >= 500) {
      /* no answer: it may have been done all the same. Asked once what the server has. */
      const read = await server.read();
      const now = read?.values[c.kind];
      const done = !!now && applyChange(now, c) === now;
      if (done) seenDone(path, who);
      return { outcome: { result: done ? "ok" : "offline" }, read: read ?? undefined };
    }
    const read = readOf(r.data);
    if (r.status === 200) return { outcome: { result: "ok", ...(Array.isArray(r.data.gone) ? { gone: r.data.gone.filter((x) => typeof x === "string") } : {}) }, read };
    if (r.status === 401 || r.data.result === "other-account") lostSession();
    if (r.status === 423) void bounceIfSuspended();
    if (r.data.result === "changed") return { outcome: { result: "changed" }, read };
    return { outcome: { result: "refused", ...(r.data.result === "not-ready" ? needsOf(r.data) : null) } };
  },
};

const readHere = <K extends Kind>(k: K): Kinds[K] => {
  try {
    return readKind(k, localStorage.getItem(KINDS[k].key));
  } catch {
    return readKind(k, null);
  }
};
const writeHere = <K extends Kind>(k: K, v: Kinds[K]): boolean => {
  try {
    localStorage.setItem(KINDS[k].key, KINDS[k].write(v));
    return true;
  } catch {
    /* storage full or blocked */
    return false;
  }
};
const local: Backend = {
  read: async () => ({ rev: 0, values: Object.fromEntries(KIND_NAMES.map((k) => [k, readHere(k)])) }),
  async change(c) {
    const next = applyChange(readHere(c.kind), c);
    if (next === "changed") return { outcome: { result: "changed" }, read: (await local.read()) ?? undefined };
    if (!writeHere(c.kind, next)) return { outcome: { result: "refused" } };
    return { outcome: { result: "ok" }, read: { rev: 0, values: { [c.kind]: next } } };
  },
};

export const backend = (): Backend => (onServer() ? server : local);

/** The setup's end closes a store kept in this browser only, as the server does for a real one (server/store/rules/live.ts) */
export function closeHere() {
  if (demoActive() || !signedInAs()) writeHere("pause", { on: true, ready: true });
}
