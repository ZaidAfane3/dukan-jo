/* Every page under app/ is opened by the layout check (scripts/check-layout.mjs), or says why not (23 Dec 2026). */
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { NOT_OPENED, PAGES, RIGHT_AS_IT_IS } from "./pages.mjs";

const app = path.resolve("app");
const pages = (readdirSync(app, { recursive: true }) as string[]).map((f) => f.replaceAll("\\", "/")).filter((f) => /(^|\/)page\.tsx$/.test(f)).map((f) => f.replace(/\/?page\.tsx$/, ""));
const listed = new Set(PAGES.flatMap((p: { file: string; en?: string }) => [p.file, ...(p.en ? [p.en] : [])]));

describe("the layout check's list of pages", () => {
  it("has every page of the site, or a reason why not (scripts/layout/pages.mjs)", () => {
    expect(pages.length).toBeGreaterThan(80);
    expect(pages.filter((p) => !listed.has(p) && !(p in NOT_OPENED))).toEqual([]);
  });
  it("names no page that is gone", () => {
    expect([...listed, ...Object.keys(NOT_OPENED)].filter((f) => !existsSync(path.join(app, f, "page.tsx")))).toEqual([]);
  });
  it("every allowed finding says why", () => {
    for (const a of RIGHT_AS_IT_IS as { why?: string; kind?: string; at?: RegExp }[]) {
      expect(a.why?.length ?? 0).toBeGreaterThan(20);
      expect(a.kind && a.at).toBeTruthy();
    }
  });
});
