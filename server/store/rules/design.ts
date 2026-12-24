import type { DesignFacts } from "@/components/store/design";
import { lightPage } from "@/components/storefront/lightPage";
import { backgroundVideoOff, planHas, planOf } from "@/server/plans";
import type { Tx } from "../change";

/* The store's design (seen-storefront). Whose theme it is: rules/themes.ts; when it may open the store: rules/live.ts */

/** A design as this store may have it, for one change of it (`right` of components/store/design.ts): always light (owner,
    15 Dec 2026; components/storefront/lightPage.ts), and a background video only with a plan that has it. That one is
    said in the answer (`held`), so he is told. */
export async function designRight(t: Tx): Promise<NonNullable<DesignFacts["right"]>> {
  const video = planHas(await planOf(t.a.id, t.client), "backgroundVideo");
  return (config, was) => {
    const light = lightPage(config);
    const off = video || light.pageBackground.kind !== "video" ? null : backgroundVideoOff(was && JSON.stringify(was), JSON.stringify(light));
    if (off === null) return light;
    t.say({ held: { backgroundVideo: true } });
    return JSON.parse(off) as typeof config;
  };
}
