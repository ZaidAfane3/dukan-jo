import { onServer } from "../merchantApi";
import type { PageChanges } from "../pageChanges";
import { holdsBrowserFile, type DesignOp, type Kept, type SentBody } from "../store/design";
import type { Kinds } from "../store/kinds";
import type { StorefrontConfig } from "../storefront/config";
import { designFrom } from "../storefront/designFrom";
import type { BackgroundWait } from "../media";
import { identityChange } from "./keptIdentity";
import type { Draft } from "./panelParts";

/* What the designer's Save sends (store/design.ts): the design, his Store identity, his page changes and the theme it is put
   on with, in one. `v`: the version of the design he worked on (the draft's, while the store is not live). `saw`: the setup
   his typing started from. `pages`: his changes to them. `kept`: the design a tried theme takes the place of. */
type Work = { draft: Draft; v: string; saw: Kinds["setup"] | null; pages?: PageChanges; kept?: Kept };

const changedPages = (c: PageChanges | undefined) => (c && (c.put.length || c.gone.length) ? { pages: c } : {});
/* the WhatsApp the footer was filled from (setupFill.ts) */
const sawWhatsapp = (saw: Work["saw"]) => (saw ? { setupWhatsapp: saw.whatsapp ?? "" } : {});
const withTheme = (theme: string | undefined) => (theme ? { theme } : {});

/** Save on a store that can open: the design goes to his customers */
export function publishOp({ draft, v, saw, pages, kept }: Work): DesignOp {
  const identity = identityChange(saw, draft.identity, true);
  return { op: "publish", kind: "design", id: "main", v, config: designFrom(draft.config), ...sawWhatsapp(saw), ...(identity ? { identity } : {}), ...changedPages(pages), ...withTheme(draft.theme), ...(kept ? { kept } : {}) };
}

/** His work as a draft carries it */
export function workBody({ draft, saw, pages }: Omit<Work, "v" | "kept">): SentBody {
  const identity = identityChange(saw, draft.identity);
  return { config: designFrom(draft.config), ...sawWhatsapp(saw), ...(identity ? { identity } : {}), ...changedPages(pages), ...withTheme(draft.theme) };
}
/** Save while the store can't open: his pages are saved, the theme is in use, and the design waits in the draft */
export function keepOp({ draft, v, saw, pages, kept }: Work): DesignOp {
  const { theme, pages: his, ...body } = workBody({ draft, saw, pages });
  return { op: "keep", kind: "draft", id: "kept", v, body, ...(his ? { pages: his } : {}), ...withTheme(theme), ...(kept ? { kept } : {}) };
}

/** The design with its new page background sent as a file (an op names files of the server only). One that can't be sent
    now stays his unsaved change: the design goes with the background the store has (`live`), or none, and `waits` says
    why. */
export async function picturesReady(config: StorefrontConfig, live: StorefrontConfig | null): Promise<{ config: StorefrontConfig; waits?: BackgroundWait }> {
  if (!onServer() || !holdsBrowserFile(config)) return { config };
  const { sendBackground } = await import("../media");
  const bg = config.pageBackground;
  const sent = await sendBackground(bg.media);
  if ("url" in sent) return { config: designFrom({ ...config, pageBackground: { ...bg, media: sent.url } }) };
  const none = { ...bg, kind: "none" as const, media: "", name: "", size: 0, was: undefined };
  if (bg.kind === "none") return { config: designFrom({ ...config, pageBackground: none }) };
  const own = live && !holdsBrowserFile(live) ? live.pageBackground : none;
  return { config: designFrom({ ...config, pageBackground: own }), waits: sent.waits };
}
