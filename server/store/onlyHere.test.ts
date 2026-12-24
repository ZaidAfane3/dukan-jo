import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";
import { joinSaved, joinSavedKeys, lastSavedSql } from "./read";

/* The table with the stores' saved values is named in server/store only (values.ts says why): another file that reads or
   writes it by itself would miss a lock, the sealing or the plain length, and could not follow when the way the values are
   kept changes. */
const ALLOWED: Record<string, string> = {
  "server/schema.ts": "makes and changes the tables",
  "server/db.ts": "makes the first tables",
  "server/encryptData.ts": "seals rows of every table left plain, before anything else runs",
  "scripts/layout/seed.mjs": "fills the layout check's own empty database, never the app's",
};
const root = path.resolve(__dirname, "../..");
/* the code, without what is only said about it */
const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const files = () =>
  execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "--", "app", "components", "server", "scripts", "*.ts", "*.mjs"], { cwd: root, encoding: "utf8" })
    .split("\n")
    .filter((f) => /\.(ts|tsx|mjs|js)$/.test(f) && !/\.test\.tsx?$/.test(f));
const read = (f: string) => {
  try {
    return readFileSync(path.join(root, f), "utf8");
  } catch {
    /* deleted, not committed yet */
    return "";
  }
};

it("no file outside server/store names the table of the saved values", () => {
  const all = files();
  expect(all.length).toBeGreaterThan(500);
  const found = all.filter((f) => !f.startsWith("server/store/") && !ALLOWED[f] && /store_data/i.test(code(read(f))));
  expect(found, "read and write a store's saved values through server/store/values.ts or read.ts").toEqual([]);
  /* each exception is still one */
  for (const f of Object.keys(ALLOWED)) expect(/store_data/.test(code(read(f))), f).toBe(true);
});

it("no way to save a whole copy of the store comes back: a page says what the merchant did (app/api/store/change)", () => {
  expect(files().filter((f) => /^app\/api\/store\/route\.tsx?$/.test(f) && read(f))).toEqual([]);
});

it("the parts of a query it gives take only plain names", () => {
  expect(joinSaved("d", "s.account_id", "seen-setup")).toBe("LEFT JOIN store_data d ON d.account_id = s.account_id AND d.key = 'seen-setup'");
  expect(() => joinSaved("d", "s.account_id", "x' OR '1'='1")).toThrow();
  expect(() => joinSaved("d; --", "s.account_id", "seen-setup")).toThrow();
  expect(() => joinSavedKeys("d", "s.account_id", "$2) --")).toThrow();
  expect(() => lastSavedSql("s.account_id", ["seen-setup", "a','b"])).toThrow();
});
