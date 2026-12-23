/* The pages a customer opens from an email or a message (his invoice, a return's link) have no side menu, so they keep no
   room for one: app/globals.css gives that room to a dashboard page, a <div className="dash min-h-screen">, and these are
   a <main>. */
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const read = (f: string) => readFileSync(f, "utf8");

it("only a dashboard page makes room for the side menu", () => {
  const css = read("app/globals.css");
  expect(css).toMatch(/\n\s*div\.dash\.min-h-screen \{\s*padding-inline-start: var\(--side-w\)/);
  for (const f of ["components/InvoiceLink.tsx", "components/ReturnLink.tsx"]) expect(read(f), f).not.toMatch(/<div[^>]*"[^"]*\bdash\b[^"]*min-h-screen/);
});
