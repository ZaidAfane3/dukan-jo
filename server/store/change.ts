import type { NextResponse } from "next/server";
import { EVERY_KIND, isList, KINDS, keyOf, type Kind, type Kinds, type ListKind, type Lists, type One, type OneKind, type Row } from "@/components/store/kinds";
import { holdOver, itemsOf, kindIn, readOp, runOps, savedNow, type Ctx, type Facts, type Holding, type Not, type Op } from "@/components/store/ops";
import { MAX_VALUE, same } from "@/components/store/item";
import { MAINTENANCE_KEY } from "@/components/maintenance";
import { db } from "@/server/db";
import { keepMediaInUse, mediaGone, sweepSoon } from "@/server/media";
import type { InTx } from "@/server/onceKey";
import { SHOP_KEYS, syncShopLocked, touchShop } from "@/server/shops";
import { connectInLine } from "@/server/storeLine";
import { shopLock } from "@/server/storeOrders";
import { valueVersion } from "@/server/storeVersion";
import { designServer, looksServer } from "./design";
import type { Client } from "./rules/context";
import { ordersServer } from "./ownOrders";
import { discountRule } from "./rules/discounts";
import { draftAhead, draftCheck } from "./rules/igDraft";
import { pauseRules, sellAhead } from "./rules/live";
import { reportsServer } from "./rules/reports";
import { productAhead, productCheck, productKept, productRule } from "./rules/products";
import { invoiceRule, storeQrRule } from "./rules/settings";
import { setupRule } from "./rules/setup";
import { FILL } from "./read";
import { bumpRev, MAX_TOTAL, putValues, revNow, savedSize, savedValue, saveLock } from "./values";

/* CHANGES OF A STORE (POST /api/store/change/<kind>/<id>, which checks who is asking first). The page says what the
   merchant did, as ops (components/store/ops.ts); they are done here on the store's own copy, all or none, in one
   transaction, with the answer kept under the request's key in that same transaction: sent again, it is answered, never
   done twice, also when the server stopped in between. */

/** A change not done: nothing of it is kept */
export type No = { status: 400 | 409 | 413; body: Record<string, unknown> };
/** One request, inside its transaction, under the store's locks */
export type Tx = {
  client: Client;
  a: { id: string; email: string };
  held: Holding;
  ctx: Ctx;
  ops: readonly Op[];
  /** a kind as it was saved before this request */
  was: <K extends Kind>(kind: K) => Promise<Kinds[K]>;
  /** the items of a list that are not as they were saved */
  touched: <K extends ListKind>(kind: K) => { id: string; before: Lists[K] | null; next: Lists[K] | null }[];
  /** into the answer's `data` */
  say: (data: Record<string, unknown>) => void;
  /** once the connection is given back. `always`: also after a refusal. Not done when the server stops before it, nor by the
      same request sent again: what may never be lost belongs in `kept`. */
  later: (job: () => Promise<void>, always?: true) => void;
};
/** What only the server knows of a kind. One function under several kinds is asked once. */
export type KindServer = {
  /** Diwan's switches, read before a connection is held */
  ahead?: () => Promise<Partial<Facts>>;
  /** before each op of the kind */
  check?: (t: Tx, op: Op) => Promise<No | null>;
  /** once, on what all the ops made of it; may put it right through t.held */
  rule?: (t: Tx) => Promise<No | null>;
  /** the kind is written, before the commit */
  kept?: (t: Tx) => Promise<void>;
};
/** The shape most rules want, for a value: the one to keep, or a refusal. Asked only when it is not as it was saved. */
export const oneRule =
  <K extends OneKind>(kind: K, f: (t: Tx, next: One[K], was: One[K]) => Promise<One[K] | { no: No }>): NonNullable<KindServer["rule"]> =>
  async (t) => {
    const [next, was] = [await t.held.value(kind), (await t.was(kind)) as One[K]];
    if (same(next, was)) return null;
    const r = await f(t, next, was);
    if ("no" in r) return r.no;
    if (r !== next) t.held.setValue(kind, r);
    return null;
  };
/** The same for each item of a list that is new, changed or back */
export const itemRule =
  <K extends ListKind>(kind: K, f: (t: Tx, x: { before: Lists[K] | null; next: Lists[K]; others: Lists[K][] }) => Promise<Lists[K] | { no: No }>): NonNullable<KindServer["rule"]> =>
  async (t) => {
    const touched = t.touched(kind).filter((x) => x.next);
    if (!touched.length) return null;
    /* the list is read, and written, once for all of them */
    const list = new Map((await kindIn(t.held, kind)).map((x) => [String(x.id), x as Lists[K]]));
    const put = new Map<string, Row>();
    for (const { id, before, next } of touched) {
      const x = {
        before,
        next: next as Lists[K],
        get others() {
          return [...list].flatMap(([k, item]) => (k === id ? [] : [item]));
        },
      };
      const r = await f(t, x);
      if ("no" in r) return r.no as No;
      if (same(r, next)) continue;
      list.set(id, r);
      put.set(id, r as Row);
    }
    if (put.size) t.held.setRows(kind, (await t.held.rows(kind)).map((row) => put.get(String(row.id)) ?? row));
    return null;
  };

/* A rule file is loaded before this one is ready: it takes only types from here, and is made a rule in this table */
export const SERVER: { readonly [K in Kind]?: KindServer } = {
  qr: { rule: oneRule("qr", storeQrRule) },
  invoice: { rule: oneRule("invoice", invoiceRule) },
  pause: pauseRules,
  setup: { ahead: sellAhead, rule: setupRule },
  discounts: { rule: itemRule("discounts", discountRule) },
  design: designServer,
  draft: looksServer,
  pages: looksServer,
  themes: looksServer,
  products: { ahead: productAhead, check: productCheck, rule: productRule, kept: productKept },
  igDraft: { ahead: draftAhead, check: draftCheck },
  orders: ordersServer,
  reports: reportsServer,
};
const each = <P extends keyof KindServer>(kinds: readonly Kind[], part: P) => [...new Set(kinds.flatMap((k) => SERVER[k]?.[part] ?? []))] as NonNullable<KindServer[P]>[];

const MOST = 20;
/* an answer longer than this could not be kept with its change (server/onceKey.ts), and the same request again would do it
   twice */
const MOST_SAID = 60_000;
const invalid: No = { status: 400, body: { result: "invalid" } };
/* a picture goes to POST /api/media first, and the change carries its address. (What he saw, `was`, is not kept.) */
const PICTURE = /\bdata:[\w.+-]+\/[\w.+-]+[;,]/i;
const inPart = (v: unknown): boolean => (typeof v === "string" ? PICTURE.test(v) : !!v && typeof v === "object" && Object.entries(v).some(([k, x]) => PICTURE.test(k) || inPart(x)));
const holdsPicture = (ops: readonly Op[]) => ops.some(({ was: _, ...op }) => inPart(op));
const version = (text: string | null) => (text === null ? "" : valueVersion(text));

/* The shop's row (its name, link, counts) as the saved values have it */
const shopRow = async (accountId: string) => void (await syncShopLocked(accountId, { log: true }));
const afterwards = (accountId: string, job: () => Promise<void>) => job().catch((e) => console.error("[store] after a change", accountId, e));

/** The same request again, answered with what it did (`said`): the shop's row, which comes after the commit, is made right
    first, as the server may have stopped before it */
export async function finishChange(accountId: string, said: string): Promise<void> {
  const { versions } = JSON.parse(said) as { versions?: Partial<Record<Kind, { from: string; to: string }>> };
  if (EVERY_KIND.some((k) => SHOP_KEYS.has(keyOf(k)) && versions?.[k])) await afterwards(accountId, () => shopRow(accountId));
}

export async function changeStore(a: { id: string; email: string }, at: { kind: string; id: string }, body: Record<string, unknown>, kept: InTx): Promise<{ status: number; body: Record<string, unknown> } | { again: NextResponse }> {
  const asked = Array.isArray(body.do) && body.do.length <= MOST ? body.do.map(readOp) : [];
  if (!asked.length || asked.includes(null)) return invalid;
  const ops = asked as Op[];
  if (ops[0].kind !== at.kind || ops[0].id !== at.id) return invalid;
  if (holdsPicture(ops)) return { status: 400, body: { result: "picture" } };
  const named = [...new Set(ops.map((o) => o.kind))];
  const facts: Facts = Object.assign({}, ...(await Promise.all(each(named, "ahead").map((f) => f()))));

  const jobs: { job: () => Promise<void>; always?: true }[] = [];
  let written: { key: string; was: string | null; text: string }[] = [];
  let r: No | { status: 200; body: Record<string, unknown> };
  const { c: client, free } = await connectInLine(a.id);
  let broken = false;
  try {
    await client.query("BEGIN");
    await shopLock(client, a.id);
    await saveLock(client, a.id);
    const again = await kept.had(client);
    if (again) {
      await client.query("ROLLBACK");
      return { again };
    }
    const now = Date.now();
    const saved = new Map<string, string | null>();
    const held = holdOver(async (key) => {
      saved.set(key, await savedValue(client, a.id, key, "hold"));
      return saved.get(key) ?? null;
    }, now);
    const data: Record<string, unknown> = {};
    const outcomes: Record<string, string> = {};
    const t: Tx = { client, a, held, ctx: { now, facts }, ops, was: held.was, touched: held.touched, say: (d) => void Object.assign(data, d), later: (job, always) => void jobs.push({ job, always }) };

    const versions = async (kinds: readonly Kind[]) => {
      const out: Partial<Record<Kind, { from: string; to: string }>> = {};
      for (const k of kinds) {
        const w = written.find((x) => x.key === keyOf(k));
        const to = version(w ? w.text : await held.text(keyOf(k)));
        out[k] = { from: w ? version(w.was) : to, to };
      }
      return out;
    };
    /* with what only the server knows of it, as the page reads it */
    const filled = async (values: Partial<Record<Kind, unknown>>, text: (k: Kind) => Promise<string | null> | string | null) => {
      const out: Partial<Record<Kind, unknown>> = {};
      for (const k of Object.keys(values) as Kind[]) {
        const fill = FILL[k] as ((q: Client, id: string, v: unknown, saved: boolean) => Promise<unknown>) | undefined;
        out[k] = fill ? await fill(client, a.id, values[k], (await text(k)) !== null) : values[k];
      }
      return out;
    };
    const refused = async (op: Op, { no, id = op.id, more }: Not): Promise<No> => {
      if (no === "invalid") return invalid;
      const which = isList(op.kind) ? { id } : {};
      if (no !== "changed") return { status: 409, body: { result: no, ...which, ...more } };
      /* what is saved is still what it was before this request */
      const now = await savedNow(held, op, id);
      const there = "values" in now ? { values: await filled(now.values, (k) => saved.get(keyOf(k)) ?? null) } : now;
      const v = version(saved.get(keyOf(op.kind)) ?? null);
      return { status: 409, body: { result: "changed", kind: op.kind, ...which, rev: await revNow(client, a.id), versions: { [op.kind]: { from: v, to: v } }, ...there, ...more } };
    };
    const some = (name: string, v: object) => (Object.keys(v).length ? { [name]: v } : {});
    const inside = async (): Promise<typeof r> => {
      for (const op of ops) {
        const no = await SERVER[op.kind]?.check?.(t, op);
        if (no) return no;
        const did = await runOps(held, [op], t.ctx);
        if ("no" in did) return refused(op, did);
        Object.assign(outcomes, did.outcomes);
        t.say(did.data ?? {});
      }
      for (const rule of each(named, "rule")) {
        const no = await rule(t);
        if (no) return no;
      }
      written = await held.written();
      const long = written.find((w) => w.text.length > MAX_VALUE);
      if (long) return { status: 413, body: { result: "too-big", key: long.key } };
      const set = written.map((w): [string, string] => [w.key, w.text]);
      const gone = Object.values(await mediaGone(client, a.id, set)).flat();
      await putValues(client, a.id, set);
      await keepMediaInUse(client, a.id, set.map(([, text]) => text));
      if (written.length && (await savedSize(client, a.id)) > MAX_TOTAL) return { status: 413, body: { result: "too-big" } };
      const changed = EVERY_KIND.filter((k) => written.some((w) => w.key === keyOf(k)));
      for (const f of each(changed, "kept")) await f(t);

      /* one named and left as it was is said too: his page may not know how it is */
      const told = [...new Set([...named, ...changed])];
      const own: Partial<Record<Kind, unknown>> = {};
      for (const k of told) if (!isList(k) && KINDS[k].fields.length) own[k] = await held.value(k);
      const values = some("values", await filled(own, (k) => held.text(keyOf(k))));
      const items = some("items", await itemsOf(held, ops));
      /* each word once, with its ids: many things may have the same one */
      const words: Record<string, string[]> = {};
      for (const [id, word] of Object.entries(outcomes)) (words[word] ??= []).push(id);
      const said = { result: "ok", rev: written.length ? await bumpRev(client, a.id) : await revNow(client, a.id), now, versions: await versions(told), ...some("outcomes", words), ...some("data", data), ...(gone.length ? { gone } : {}) };
      /* no room for the values or the items: the page reads them again, by their versions */
      const body = [{ ...values, ...items }, items, values, {}].map((x) => ({ ...said, ...x })).find((x) => JSON.stringify(x).length <= MOST_SAID);
      if (!body) throw new Error(`the answer of a change is too long to keep: ${named.join()}`);
      await kept.keep(client, 200, body);
      return { status: 200, body };
    };
    r = await inside();
    await client.query(r.status === 200 ? "COMMIT" : "ROLLBACK");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => (broken = true));
    throw e;
  } finally {
    free(broken);
  }
  /* kept already: a problem here only leaves Diwan behind until the next save (no page shows a store with no row) */
  const done = r.status === 200;
  if (done && written.some((w) => SHOP_KEYS.has(w.key) && w.key !== MAINTENANCE_KEY)) jobs.push({ job: () => shopRow(a.id) });
  for (const { job, always } of jobs) if (done || always) await afterwards(a.id, job);
  if (!done) return r;
  touchShop(a.id);
  /* a picture no page uses any more doesn't stay public for long */
  if (written.length) sweepSoon(await db(), a.id);
  return r;
}
