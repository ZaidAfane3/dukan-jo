/* The owner's preview page (scripts/email-samples.mjs) shows every email Bastah sends: an email added to emailWords.ts and
   not to the page fails here. */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as words from "./emailWords";

const root = path.resolve(__dirname, "..");
const script = path.join(root, "scripts", "email-samples.mjs");
/* reminderEmail puts cartReminderEmail's words, which the page shows, in the store's own choice */
const SAME_AS_ANOTHER = ["reminderEmail"];
let out = "";

describe("the email preview page", () => {
  beforeAll(() => {
    out = fs.mkdtempSync(path.join(os.tmpdir(), "bastah-emails-"));
    execFileSync(process.execPath, [script, out], { cwd: root });
  }, 60_000);
  afterAll(() => fs.rmSync(out, { recursive: true, force: true }));

  it("has every email of emailWords.ts", () => {
    const code = fs.readFileSync(script, "utf8");
    const all = Object.entries(words).flatMap(([k, v]) => (typeof v === "function" && k.endsWith("Email") && !SAME_AS_ANOTHER.includes(k) ? [k] : []));
    expect(all.length).toBeGreaterThan(30);
    expect(all.filter((k) => !new RegExp(`\\bW\\.${k}\\(`).test(code))).toEqual([]);
  });

  it("draws each one whole, in both languages, with a file of its own", () => {
    const html = fs.readFileSync(path.join(out, "index.html"), "utf8");
    const data = JSON.parse(/<script type="application\/json" id="data">([^]*?)<\/script>/.exec(html)?.[1] ?? "[]") as { id: string; ar: { subject: string; text: string }; en: { subject: string; text: string } }[];
    expect(data.length).toBeGreaterThan(30);
    expect(new Set(data.map((d) => d.id)).size).toBe(data.length);
    for (const d of data)
      for (const l of ["ar", "en"] as const) {
        expect(d[l].subject, d.id).toBeTruthy();
        expect(`${d[l].subject}\n${d[l].text}`, d.id).not.toMatch(/undefined|NaN|\bnull\b|\{[^}]+\}/);
        expect(fs.existsSync(path.join(out, "emails", `${d.id}.${l}.html`)), d.id).toBe(true);
      }
  });
});
