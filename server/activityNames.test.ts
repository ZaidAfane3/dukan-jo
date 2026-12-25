/* A line of the staff log names what it is about: marketplace themes, apps and developers, and themes with a name in both
   languages (review of PR #52, 23 Dec 2026). */
import type { Pool } from "pg";
import { expect, it } from "vitest";
import { describeActivity } from "./activityDetail";
import { campaignTitle } from "./merchantCampaigns";

const pool = { query: async () => ({ rows: [] }) } as unknown as Pool;
const title = async (action: string, meta: Record<string, unknown> | null, target: [string, string] = ["x", "7"]) =>
  (await describeActivity(pool, [{ id: 1, at: "", action, target_type: target[0], target_id: target[1], meta, reason: null }]))[0].detail?.title;

it.each([
  ["marketplace.item_add", { after: { kind: "theme", key: "souq", name: "Souq", price: 5 } }, "Souq"],
  ["marketplace.developer_add", { after: { name: "Layla Studio", email: "a@b.co" } }, "Layla Studio"],
  ["marketplace.item_status", { name: "Souq", before: "review", after: "live" }, "Souq"],
  ["marketplace.item_change", { before: { name: "Souq" }, after: { name: "Souq 2" } }, "Souq 2"],
  ["theme.delete", { name: { en: "Winter", ar: "شتاء" } }, "Winter"],
  ["theme.delete", { name: { en: "", ar: "شتاء" } }, "شتاء"],
  ["theme.design", { name: { en: "Winter", ar: "شتاء" }, bytes: 9, sections: 2 }, "Winter"],
  ["popup.create", { title: "Sale" }, "Sale"],
])("%s names it", async (action, meta, name) => {
  expect(await title(action, meta)).toBe(name);
});
it("an old line of a theme that kept no name shows the theme's id; other old lines stay without one", async () => {
  expect(await title("theme.design", { bytes: 9 }, ["theme", "winter"])).toBe("winter");
  expect(await title("marketplace.item_status", { before: "review", after: "live" })).toBeUndefined();
  expect(await title("settings.template", { bytes: 9 })).toBeUndefined();
});
it("a campaign to merchants is named by what it has: its subject in either language, its heading, its first words", () => {
  const c = { subjectEn: "", subjectAr: "", headingEn: "", headingAr: "", bodyEn: "", bodyAr: "" };
  expect(campaignTitle({ ...c, subjectEn: "News", subjectAr: "خبر" })).toBe("News");
  expect(campaignTitle({ ...c, subjectAr: "خبر", bodyEn: "Hello" })).toBe("خبر");
  expect(campaignTitle({ ...c, headingAr: "عنوان", bodyEn: "Hello" })).toBe("عنوان");
  expect(campaignTitle({ ...c, bodyAr: ` مرحبًا\n\nبكم ${"ن".repeat(80)}` })).toMatch(/^مرحبًا بكم ن+/);
  expect(campaignTitle({ ...c, bodyEn: "x".repeat(80) }).length).toBeLessThanOrEqual(61);
});
