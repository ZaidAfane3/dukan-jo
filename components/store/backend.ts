import { demoActive, signedInAs } from "../demoSandbox";
import type { MediaProblem } from "../media";
import { PICTURE_KEYS, swapTexts } from "../mediaRules";
import { merchantCall, onServer } from "../merchantApi";
import { publicSettings, settingsHeard, storePays } from "../platformPublic";
import type { SellNeed } from "../safeOrder";
import { cleanWhy, type SellWhy } from "../sellWhy";
import { decides } from "../sendChange";
import { lostSession, stopped } from "../session";
import { bounceIfSuspended } from "../suspended";
import { noteTourMove } from "../tourMoves";
import { isObject } from "./item";
import { checkKind, EVERY_KIND, isKind, isList, itemOf, keyOf, readKind, type Kind, type Kinds, type ListKind, type Row } from "./kinds";
import { holdOver, itemsOf, kindIn, runOps, savedNow, type Facts, type Items, type Op } from "./ops";
import { setupAfterProducts } from "./setup";

/* Where the store's values are (memory.ts asks here, the pages never do): Bastah's server for a signed-in merchant, or
   this browser's own storage for a guest and for the tour's made-up store, which send nothing. */

export type { Items };
export type Values = Partial<Kinds>;
/** Values with their versions. `same`: those the page has already. */
export type Read = { rev: number; values: Values; versions: Partial<Record<Kind, string>>; same: readonly Kind[] };
/** What a done change says of the kinds it named or wrote (not done: of the one that was changed elsewhere) */
export type Said = { rev: number; now: number; versions: Partial<Record<Kind, { from: string; to: string }>>; values: Values; items: Items };
/** What became of a change:
    - ok: kept. `gone`: it names pictures the server no longer has. `items`: the items it changed. `outcomes`: the ids of
      many that were not simply done;
    - changed: the same thing was changed elsewhere since he saw it; nothing was kept, and the page has the newer value now;
    - refused: not kept. `code`: the server's word for why, `said`: what it says with it. `missing` and `why`: the store
      can't open yet, and what it needs. `picture`: why a picture in it could not be sent;
    - offline: there was no answer, twice. It may be done all the same;
    - failed: the server had an error of its own, twice, or could not say what became of it. It may be done all the same. */
export type Outcome =
  | { result: "ok"; gone?: string[]; items?: Items; outcomes?: Record<string, string>; data: Record<string, unknown> }
  | { result: "changed"; items?: Items }
  | { result: "refused"; code?: string; said?: Record<string, unknown>; missing?: SellNeed[]; why?: SellWhy; picture?: Exclude<MediaProblem, "offline"> }
  | { result: "offline" | "failed" };
/** `before`: an earlier press sent this same request, so this may be its answer, from then */
export type Done = { outcome: Outcome; said?: Said; before?: true };

export type Backend = {
  read: (kinds: readonly Kind[], have: Partial<Record<Kind, string>>) => Promise<Read | null>;
  /** `leaving`: the page closes, so it is sent once. `anew`: the same words as before are a new change. */
  send: (ops: readonly Op[], o: { wait?: number; leaving?: boolean; anew?: boolean }) => Promise<Done>;
};

const valuesIn = (v: unknown): Values => Object.fromEntries(Object.entries(isObject(v) ? v : {}).flatMap(([k, x]) => (isKind(k) ? [[k, checkKind(k, x)]] : [])));
function itemsIn(v: unknown): Items {
  const items = (kind: ListKind, list: unknown) =>
    (Array.isArray(list) ? list : []).flatMap((x: Row) => (typeof x?.id === "string" && typeof x.at === "number" ? [{ id: x.id, at: x.at, value: isObject(x.value) ? itemOf(kind, x.value) : null }] : []));
  return Object.fromEntries(Object.entries(isObject(v) ? v : {}).flatMap(([k, list]) => (isKind(k) && isList(k) ? [[k, items(k, list)]] : [])));
}
/* said as { word: ids } */
const outcomesIn = (v: unknown): Record<string, string> => Object.fromEntries(Object.entries(isObject(v) ? v : {}).flatMap(([word, ids]) => (Array.isArray(ids) ? ids : []).map((id) => [String(id), word])));
const kindsIn = <T>(v: unknown, is: (x: unknown) => x is T): Partial<Record<Kind, T>> => Object.fromEntries(Object.entries(isObject(v) ? v : {}).filter((x): x is [string, T & {}] => isKind(x[0]) && is(x[1])));
const isText = (x: unknown): x is string => typeof x === "string";
const isStep = (x: unknown): x is { from: string; to: string } => isObject(x) && isText(x.from) && isText(x.to);
const saidIn = (d: Record<string, unknown>): Said | undefined =>
  typeof d.rev === "number" ? { rev: d.rev, now: typeof d.now === "number" ? d.now : Date.now(), versions: kindsIn(d.versions, isStep), values: valuesIn(d.values), items: itemsIn(d.items) } : undefined;
/* what an outcome says of the items: nothing when there is no list in it */
const withItems = (items: Items | undefined) => (items && Object.keys(items).length ? { items } : {});

const NEEDS = ["pay", "delivery", "setup"];
/** What a store that can't open is missing, when the answer says only what this page knows */
function needsOf(data: Record<string, unknown>): { missing: SellNeed[]; why?: SellWhy } | null {
  const m = data.missing;
  return Array.isArray(m) && m.length && m.every((x) => NEEDS.includes(x)) ? { missing: m as SellNeed[], why: cleanWhy(data.why) } : null;
}

/* A picture that could not be sent when he chose it goes now: a change carries its address only (server/store/change.ts) */
async function picturesFirst(ops: readonly Op[]): Promise<Op[] | { problem: MediaProblem }> {
  let problem: MediaProblem | null = null;
  const out: Op[] = [];
  for (const op of ops) {
    const { was, ...sets } = op;
    const kind = PICTURE_KEYS[keyOf(op.kind)];
    if (!kind || !JSON.stringify(sets).includes('"data:image/')) {
      out.push(op);
      continue;
    }
    const { sendNewPicture } = await import("../media");
    const { value } = await swapTexts(sets, async (text) => {
      if (problem || !text.startsWith("data:image/")) return null;
      const r = await sendNewPicture(text, kind);
      if ("url" in r) return r.url;
      problem = r.problem;
      return null;
    });
    if (problem) return { problem };
    out.push({ ...(value as Op), ...(was === undefined ? {} : { was }) });
  }
  return out;
}

const WAIT = 15_000;
const LIST_WAIT = 90_000;
const server: Backend = {
  async read(kinds, have) {
    const had = kinds.flatMap((k) => (have[k] === undefined ? [] : [`${k}:${have[k]}`]));
    const r = await merchantCall(`/api/store/kinds?of=${kinds.join(",")}${had.length ? `&have=${had.join(",")}` : ""}`, "GET", undefined, kinds.some(isList) ? { wait: LIST_WAIT } : {});
    if (r?.status === 401 || r?.data.result === "other-account") lostSession();
    if (r?.status !== 200 || typeof r.data.rev !== "number" || !isObject(r.data.values)) return null;
    return { rev: r.data.rev, values: valuesIn(r.data.values), versions: kindsIn(r.data.versions, isText), same: Array.isArray(r.data.same) ? r.data.same.filter(isKind) : [] };
  },
  async send(asked, { wait, leaving, anew }) {
    const who = signedInAs();
    const ops = await picturesFirst(asked);
    if ("problem" in ops) return { outcome: ops.problem === "offline" ? { result: "offline" } : { result: "refused", picture: ops.problem } };
    let before: true | undefined;
    let answered = false;
    const go = async (again: boolean) => {
      /* signed out, or another account, while a picture went or an answer was waited for */
      if (signedInAs() !== who || stopped()) return "refused" as const;
      const r = await merchantCall(`/api/store/change/${ops[0].kind}/${encodeURIComponent(ops[0].id)}`, "POST", { do: ops }, { wait: wait ?? (ops.some((o) => isList(o.kind)) ? LIST_WAIT : WAIT), leaving, anew: anew && !again, retry: again });
      before = r?.before;
      answered = !!r;
      return r && r.status < 500 ? r : null;
    };
    /* no answer: it may have been done all the same. The same request again is answered with what it did, or done now
       (server/onceKey.ts). */
    const first = await go(false);
    const r = first ?? (leaving ? null : await go(true));
    if (r === "refused") return { outcome: { result: "refused" } };
    /* (an answer that says nothing of the change is none, when it was sent before) */
    if (!r || ((!first || before) && !decides(r))) return { outcome: { result: answered ? "failed" : "offline" } };
    const d = r.data;
    const said = saidIn(d);
    if (r.status === 200) {
      const outcomes = d.outcomes === undefined ? {} : { outcomes: outcomesIn(d.outcomes) };
      return { outcome: { result: "ok", ...(Array.isArray(d.gone) ? { gone: d.gone.filter(isText) } : {}), ...withItems(said?.items), ...outcomes, data: isObject(d.data) ? d.data : {} }, said, before };
    }
    if (r.status === 401 || d.result === "other-account") lostSession();
    if (r.status === 423) void bounceIfSuspended();
    if (d.result === "changed") return { outcome: { result: "changed", ...withItems(said?.items) }, said };
    const { result, ...more } = d;
    return { outcome: { result: "refused", ...(isText(result) ? { code: result } : {}), ...(Object.keys(more).length ? { said: more } : {}), ...(result === "not-ready" ? needsOf(d) : null) } };
  },
};

const textHere = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
/* all of them or none: a full browser gets back what it had */
function writeHere(all: readonly { key: string; was: string | null; text: string }[]): boolean {
  const put = (key: string, text: string | null) => (text === null ? localStorage.removeItem(key) : localStorage.setItem(key, text));
  const done: typeof all[number][] = [];
  try {
    for (const w of all) {
      put(w.key, w.text);
      done.push(w);
    }
    return true;
  } catch {
    for (const w of done.reverse()) {
      try {
        put(w.key, w.was);
      } catch {
        /* blocked meanwhile */
      }
    }
    return false;
  }
}
/* What Bastah has on, as this page knows it (ops.ts Facts) */
async function factsHere(ops: readonly Op[]): Promise<Facts> {
  const s = publicSettings();
  const facts: Facts = {
    files: true,
    alertsOff: !s.product_alerts.on,
    coloursOff: !s.product_colours.on,
    archive: s.order_archive,
    /* (the starting values may offer a rate Diwan no longer gives) */
    ...(settingsHeard() ? { tax: s.sales_tax } : {}),
    preview: { pays: storePays(s), ship: s.dukkan_ship, features: s.discount_features, emailOnly: s.email_checkout.on },
    ...(demoActive() ? { hold: (await import("../tourReturns")).tourReturnHold } : {}),
  };
  if (!ops.some((o) => DESIGNS.includes(o.kind))) return facts;
  const [{ findTheme, notBought }, { lightPage }] = await Promise.all([import("../themes"), import("../storefront/lightPage")]);
  const { owned } = readKind("themes", textHere(keyOf("themes")));
  return { ...facts, design: { known: (id) => !!findTheme(id), owns: (id) => !notBought(id, owned), right: lightPage, opens: s.setup_auto_open.on } };
}
const DESIGNS: readonly Kind[] = ["design", "draft", "pages", "themes"];
/* a version here is the text itself */
const local: Backend = {
  async read(kinds, have) {
    const versions = Object.fromEntries(kinds.map((k) => [k, textHere(keyOf(k)) ?? ""])) as Record<Kind, string>;
    const same = kinds.filter((k) => have[k] === versions[k]);
    return { rev: 0, versions, same, values: Object.fromEntries(kinds.filter((k) => !same.includes(k)).map((k) => [k, readKind(k, versions[k] || null)])) };
  },
  async send(ops) {
    const now = Date.now();
    const held = holdOver(async (key) => textHere(key), now);
    const did = await runOps(held, ops, { now, facts: await factsHere(ops) });
    if ("no" in did) {
      if (did.no !== "changed") return { outcome: { result: "refused", code: did.no, ...(did.more ? { said: did.more } : {}) } };
      const op = ops.find((o) => o.id === did.id) ?? ops[0];
      const v = textHere(keyOf(op.kind)) ?? "";
      const there = { values: {}, items: {}, ...(await savedNow(held, op, did.id ?? op.id)) };
      return { outcome: { result: "changed", ...withItems(there.items) }, said: { rev: 0, now, versions: { [op.kind]: { from: v, to: v } }, ...there } };
    }
    if (ops.some((o) => o.kind === "products")) await setupAfterProducts(held);
    const written = await held.written();
    if (!writeHere(written)) return { outcome: { result: "refused" } };
    /* the tour has no server to keep its orders' history: their moves are in its own log (a delete is none) */
    if (demoActive() && ops.some((o) => o.kind === "orders" && o.op === "move"))
      for (const { before, next } of held.touched("orders"))
        if (before && next && before.status !== next.status) noteTourMove({ id: next.id, from: before.status, to: next.status, at: now, ...(before.doneAt ? { doneAt: before.doneAt } : {}) });
    const told = EVERY_KIND.filter((k) => ops.some((o) => o.kind === k) || written.some((w) => w.key === keyOf(k)));
    const said: Said = { rev: 0, now, versions: {}, values: {}, items: await itemsOf(held, ops) };
    for (const k of told) {
      const w = written.find((x) => x.key === keyOf(k));
      const to = textHere(keyOf(k)) ?? "";
      said.versions[k] = { from: w ? w.was ?? "" : to, to };
      Object.assign(said.values, { [k]: await kindIn(held, k) });
    }
    return { outcome: { result: "ok", ...withItems(said.items), ...(did.outcomes ? { outcomes: did.outcomes } : {}), data: did.data ?? {} }, said };
  },
};

export const backend = (): Backend => (onServer() ? server : local);
