import { onServer } from "../merchantApi";
import type { PageChanges } from "../pageChanges";
import { designRule, holdsBrowserFile, type DesignOp, type SentBody } from "../store/design";
import type { Kinds } from "../store/kinds";
import type { StorefrontConfig } from "../storefront/config";
import { designFrom } from "../storefront/designFrom";
import type { BackgroundWait } from "../media";
import { identityChange } from "./keptIdentity";
import type { Draft } from "./panels";

/* What the designer's Save sends (store/design.ts): the design, his Store identity, his page changes and the theme it is put
   on with, in one. `v`: the version of the design he worked on (the draft's, while the store is not live). `saw`: the setup
   his typing started from. `pages`: his changes to them. */
type Work = { draft: Draft; v: string; saw: Kinds["setup"] | null; pages?: PageChanges };

const changedPages = (c: PageChanges | undefined) => (c && (c.put.length || c.gone.length) ? { pages: c } : {});
const withTheme = (theme: string | undefined) => (theme ? { theme } : {});

/** Save on a store that can open: the design goes to his customers */
export function publishOp({ draft, v, saw, pages }: Work): DesignOp {
  const identity = identityChange(saw, draft.identity, true);
  return { op: "publish", kind: "design", id: "main", v, config: designFrom(draft.config), ...(identity ? { identity } : {}), ...changedPages(pages), ...withTheme(draft.theme) };
}

/** His work as a draft carries it */
export function workBody({ draft, saw, pages }: Omit<Work, "v">): SentBody {
  const identity = identityChange(saw, draft.identity);
  return { config: designFrom(draft.config), ...(identity ? { identity } : {}), ...changedPages(pages), ...withTheme(draft.theme) };
}
/** Save while the store can't open: his pages are saved, the theme is in use, and the design waits in the draft */
export function keepOp({ draft, v, saw, pages }: Work): DesignOp {
  const { theme, pages: his, ...body } = workBody({ draft, saw, pages });
  return { op: "keep", kind: "draft", id: "kept", v, body, ...(his ? { pages: his } : {}), ...withTheme(theme) };
}

/** The design with its new page background sent as a file (an op names files of the server only). One that can't be sent
    now stays his unsaved change: the design goes with the background the store has (`live`), or none, and `waits` says
    why. */
export async function picturesReady(config: StorefrontConfig, live: StorefrontConfig | null): Promise<{ config: StorefrontConfig; waits?: BackgroundWait }> {
  if (!onServer() || !holdsBrowserFile(config)) return { config };
  const { picturesOutOf } = await import("../media");
  const said: BackgroundWait[] = [];
  const out = designFrom(JSON.parse(await picturesOutOf(designRule.key, JSON.stringify(config), (why) => said.push(why))));
  if (!holdsBrowserFile(out)) return { config: out };
  const none = { ...out.pageBackground, kind: "none" as const, media: "", name: "", size: 0, was: undefined };
  if (out.pageBackground.kind === "none") return { config: designFrom({ ...out, pageBackground: none }) };
  const own = live && !holdsBrowserFile(live) ? live.pageBackground : none;
  return { config: designFrom({ ...out, pageBackground: own }), waits: said[0] ?? "later" };
}
