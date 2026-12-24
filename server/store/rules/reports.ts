import { planHas, planOf } from "@/server/plans";
import { readSetting } from "@/server/settings";
import type { KindServer } from "../change";

/** For SERVER (server/store/change.ts): he makes, changes or brings back a report only with both of them on. He may always
    delete one. */
export const reportsServer: KindServer = {
  ahead: async () => ({ files: (await readSetting("reports_features")).files }),
  async check({ client, a, ctx }, { op }) {
    if (op === "remove" || (ctx.facts.files && planHas(await planOf(a.id, client), "reportFiles"))) return null;
    return { status: 409, body: { result: "off" } };
  },
};
