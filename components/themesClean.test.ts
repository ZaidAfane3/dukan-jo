/* Every ready-made theme goes through the design cleaner unchanged: nothing it draws is cut when a store saves it */
import { expect, it } from "vitest";
import { sanitizeDesign } from "./safeDesign";
import { defaultTheme, MADA_THEME_ID, themes } from "./themes";

/* what the cleaner took away or changed (a value it adds, its own default, is not a loss) */
function lost(a: unknown, b: unknown, at: string): string[] {
  if (a && typeof a === "object") return Object.entries(a).flatMap(([k, v]) => (v === undefined ? [] : lost(v, (b as Record<string, unknown> | null | undefined)?.[k], `${at}.${k}`)));
  return a === b ? [] : [`${at}: ${JSON.stringify(a)} -> ${JSON.stringify(b)}`];
}

const all = [defaultTheme, ...themes];
const cases = all.flatMap((t) => (["ar", "en"] as const).flatMap((lang) => [true, false].map((samples) => ({ id: t.id, lang, samples, build: t.build }))));

it("covers every theme, in both languages, with and without samples", () => {
  expect(all.map((t) => t.id)).toContain(MADA_THEME_ID);
  expect(new Set(all.map((t) => t.id)).size).toBe(all.length);
  expect(cases).toHaveLength(all.length * 4);
});
it.each(cases)("$id ($lang, samples: $samples)", ({ id, lang, samples, build }) => {
  const c = JSON.parse(JSON.stringify(build(lang, { samples, storeName: "متجر" }))) as unknown;
  expect(lost(c, sanitizeDesign(JSON.parse(JSON.stringify(c))), id)).toEqual([]);
});
