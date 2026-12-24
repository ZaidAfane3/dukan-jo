import { same } from "@/components/store/item";
import { holdsBrowserFile, pagesRule, type DesignFacts } from "@/components/store/design";
import { keyOf, KINDS, type OneKind } from "@/components/store/kinds";
import type { Op, SellPlatform } from "@/components/store/ops";
import { startPages } from "@/server/infoPages";
import { readSetting } from "@/server/settings";
import { sellPlatform } from "@/server/storeOrders";
import { valueVersion } from "@/server/storeVersion";
import { knownThemes, themeOwner } from "@/server/themeOwnership";
import type { KindServer, No, Tx } from "./change";
import type { Entry, Save } from "./rules/context";
import { designRight } from "./rules/design";
import { liveRule } from "./rules/live";
import { keptPages } from "./rules/pages";

/* THE DESIGN, ITS DRAFT, THE PAGES AND THE THEMES ON THE SERVER. What can be done to them is components/store/design.ts, the
   same for the tour and a guest; here is what only the server knows for it, read through the change's own connection
   under the store's locks, and what is asked of the outcome before it is kept. */

/* what an op goes by, beside the store's own values, which it reads itself */
async function factsFor(t: Tx, op: Op): Promise<DesignFacts> {
  const q = t.client;
  const starts = (op.kind === "pages" || !!op.pages) && (await t.held.text(pagesRule.key)) === null;
  return {
    known: await knownThemes(q),
    owns: await themeOwner(q, t.a.id),
    version: valueVersion,
    right: await designRight(t),
    opens: (await readSetting("setup_auto_open", q)).on,
    ...(starts ? { starting: await startPages(q, t.a.id) } : {}),
  };
}

/* unsaved work touches nothing but itself, and is sent often: only the store's own values are read for it */
const onlyWork = (op: Op) => op.kind === "draft" && (op.op === "work" || op.op === "drop");

async function check(t: Tx, op: Op): Promise<No | null> {
  if (holdsBrowserFile(op)) return { status: 400, body: { result: "picture" } };
  t.ctx.facts.design = onlyWork(op) ? { known: () => true, owns: () => true, version: valueVersion } : await factsFor(t, op);
  return null;
}

/* Whether the store can sell with what his Save made of it: the design, the setup and the pause are asked about together,
   and one of them held back refuses all of it (rules/live.ts) */
async function sells(t: Tx): Promise<No | null> {
  const set: Entry[] = [];
  /* (the setup is a kind of its own step: components/store/kinds.ts) */
  for (const kind of ["setup", "design", "pause"] as string[] as OneKind[]) {
    const next = await t.held.value(kind);
    if (!same(next, await t.was(kind))) set.push([keyOf(kind), (KINDS[kind].write as (v: unknown) => string)(next)]);
  }
  if (!set.length) return null;
  const s: Save = { a: t.a, set, remove: [], sent: new Map(set.map((e) => [e[0], e])), base: {}, unseen: [], rewritten: {}, refused: {}, stale: {}, planHeld: {} };
  await liveRule(s, t.client, t.ctx.facts.platform as SellPlatform);
  const no = Object.values(s.refused).find((x) => x.result === "not-ready");
  return no?.result === "not-ready" ? { status: 409, body: { result: "not-ready", missing: no.missing, why: no.why } } : null;
}

async function rule(t: Tx): Promise<No | null> {
  const ops = t.ops.filter((o) => !onlyWork(o));
  if (!ops.length) return null;
  const no = ops.some((o) => o.kind === "design" && o.op === "publish") ? await sells(t) : null;
  if (no) return no;
  if (ops.some((o) => o.kind !== "pages")) {
    const themes = await t.held.value("themes");
    /* what he bought is the server's own record (theme_purchases), never something his store saves */
    if (!same(themes, await t.was("themes"))) t.held.setValue("themes", { ...themes, owned: [] });
  }
  await keptPages(t);
  return null;
}

/** The draft, the pages and the themes (change.ts SERVER) */
export const looksServer: KindServer = { check, rule };
/** The design, with what a store needs to sell: it goes live with its first one */
export const designServer: KindServer = { ...looksServer, ahead: async () => ({ platform: await sellPlatform() }) };
