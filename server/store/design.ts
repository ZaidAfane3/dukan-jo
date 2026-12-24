import { same } from "@/components/store/item";
import { holdsBrowserFile, pagesRule, type DesignFacts } from "@/components/store/design";
import type { Op } from "@/components/store/ops";
import { startPages } from "@/server/infoPages";
import { readSetting } from "@/server/settings";
import { valueVersion } from "@/server/storeVersion";
import { knownThemes, themeOwner } from "@/server/themeOwnership";
import type { KindServer, No, Tx } from "./change";
import { designRight } from "./rules/design";
import { liveRule, sellAhead } from "./rules/live";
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

async function rule(t: Tx): Promise<No | null> {
  const ops = t.ops.filter((o) => !onlyWork(o));
  if (!ops.length) return null;
  /* his Save may bring the setup and the pause with it: asked about together, and one of them held back refuses all of it */
  const no = ops.some((o) => o.kind === "design" && o.op === "publish") ? await liveRule(t, ["setup", "design", "pause"]) : null;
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
export const designServer: KindServer = { ...looksServer, ahead: sellAhead };
