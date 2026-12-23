import { planHas, planOf } from "@/server/plans";
import { readSetting } from "@/server/settings";
import type { Save } from "./context";

/** The report files he made (seen-reports) */
export async function reportFilesRule({ a, set }: Pick<Save, "a" | "set">): Promise<void> {
  /* the reports he made to download again (components/Reports.tsx) are kept only while Diwan has report files on and his
     plan has them */
  const reportsAt = set.findIndex(([k]) => k === "seen-reports");
  if (reportsAt >= 0 && (!(await readSetting("reports_features")).files || !planHas(await planOf(a.id), "reportFiles"))) set.splice(reportsAt, 1);
}
