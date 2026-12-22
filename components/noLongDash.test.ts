/* No long dash (U+2013, U+2014) in anything the website, the dashboard, Diwan, an email or a file shows (owner's rule):
   every string and every piece of page text in the code is read, not the comments nor the patterns that look for one. */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { expect, it } from "vitest";
import { cleanSetting, SETTING_DEFAULTS } from "./diwan/platformSettings";
import { cleanOrder } from "./records";

const ROOT = path.resolve(__dirname, "..");
const DASH = /[\u2013\u2014]|\\u201[34]|\\u\{201[34]\}|&[mn]dash;|&#(?:821[12]|x201[34]);/i;
/* strings that build a pattern reading other people's captions, never shown */
const PATTERNS = new Set(["components/instagramCaption.ts"]);

const codeIn = (dir: string): string[] =>
  readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((f) => {
    const p = `${dir}/${f.name}`;
    return f.isDirectory() ? codeIn(p) : /\.tsx?$/.test(f.name) && !/\.test\.tsx?$/.test(f.name) ? [p] : [];
  });

function dashesIn(file: string, text: string): string[] {
  if (!DASH.test(text)) return [];
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out: string[] = [];
  const visit = (n: ts.Node) => {
    if (ts.isStringLiteralLike(n) || ts.isJsxText(n) || n.kind === ts.SyntaxKind.TemplateHead || n.kind === ts.SyntaxKind.TemplateMiddle || n.kind === ts.SyntaxKind.TemplateTail) {
      /* a note inside a query or a style sheet is a comment too */
      const words = n.getText(sf).replace(/\/\*[\s\S]*?\*\//g, "");
      const at = words.search(DASH);
      if (at >= 0) out.push(`${file}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1}: ${words.slice(Math.max(0, at - 30), at + 30)}`);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

it("no shown text has a long dash", () => {
  const files = [...["app", "components", "server"].flatMap(codeIn), "middleware.ts"].filter((f) => !PATTERNS.has(f));
  expect(files.length).toBeGreaterThan(500);
  expect(files.flatMap((f) => dashesIn(f, readFileSync(path.join(ROOT, f), "utf8")))).toEqual([]);
  expect(readFileSync(path.join(ROOT, "public/llms.txt"), "utf8")).not.toMatch(DASH);
}, 60_000);

it("finds one in a string, a template and page text, and leaves comments and patterns alone", () => {
  expect(dashesIn("x.tsx", "const a = \"1\u20132\"; const b = `${a} \u2014 b`; const c = <p>\u2014</p>; const d = <p>&mdash;</p>;")).toHaveLength(4);
  expect(dashesIn("x.tsx", "/* a \u2014 b */ const r = /[\u2013]/; const q = `SELECT 1 /* \u2014 */`;")).toEqual([]);
});

it("a delivery time and a missing name saved before the rule read without one", () => {
  const d = SETTING_DEFAULTS.dukkan_ship;
  const saved = { ...d, levels: { ...d.levels, standard: { time: { en: "in 2\u20133 working days", ar: "خلال 2\u20133 أيام عمل" } }, express: { ...d.levels.express, time: { en: "next day \u2014 by noon", ar: "غدًا \u2014 قبل الظهر" } } } };
  const got = cleanSetting("dukkan_ship", saved) as typeof d;
  expect(got.levels.standard.time).toEqual({ en: "in 2 to 3 working days", ar: "خلال 2 إلى 3 أيام عمل" });
  expect(got.levels.express.time).toEqual({ en: "next day, by noon", ar: "غدًا، قبل الظهر" });
  expect(cleanOrder({ id: 1, customer: "\u2014" })?.customer).toBe("-");
});
