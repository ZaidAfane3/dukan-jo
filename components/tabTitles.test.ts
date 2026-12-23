/* Every page's tab title goes through usePageTitle (pageTitle.ts): a title set straight on the document was replaced by
   the page file's fixed Arabic one (/store, 23 Dec 2026). A dashboard page's title says the brand too. */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const files = ["app", "components"].flatMap((d) =>
  readdirSync(d, { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f)).map((f) => path.join(d, f).replace(/\\/g, "/")),
);

describe("tab titles", () => {
  it("only pageTitle.ts sets the document's title (and the script of a page that failed to load)", () => {
    const own = files.filter((f) => /document\.title\s*=[^=]/.test(readFileSync(f, "utf8")));
    expect(own.sort()).toEqual(["components/loadFailScript.ts", "components/pageTitle.ts"]);
  });
  it("the wallet's title says the brand", () => {
    expect(readFileSync("components/Wallet.tsx", "utf8")).toMatch(/usePageTitle\(`\$\{brandName\(lang\)\} \| /);
  });
});
