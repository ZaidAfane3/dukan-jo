/* The formatted text of a store's info page (policies and pages, components/InfoPages.tsx): paragraphs, headings,
   bold, italic, underline, links, lists and alignment, as the full-page editor's formatting bar makes them.

   It is kept as a small structured document (JSON), never as HTML: a stored page never holds markup (the rule in
   components/safeDesign.ts withoutTags), and the store draws it with React elements only (components/richText.tsx
   RichBody), so nothing a merchant types or pastes can run in a customer's browser. Each value is checked again on the
   server and wherever it is read (safeDesign.ts cleanRich).

   Plain TypeScript with no browser APIs: the server, the store and the dashboard all use it. */

/** Where a block's text sits. Kept as the side the merchant picked (left / right), so it reads the same in both
    languages' pages; none: the text follows the page's direction. */
export type Align = "left" | "center" | "right";
/** A run of text with the same marks. "\n" inside the text is a line break (Shift+Enter). */
export type Run = { t: string; b?: true; i?: true; u?: true; href?: string };
export type Line = { a?: Align; r: Run[] };
export type TextBlock = { k: "p" | "h2" | "h3"; a?: Align; r: Run[] };
export type ListBlock = { k: "ul" | "ol"; li: Line[] };
export type Block = TextBlock | ListBlock;
/** A bulleted or numbered list (the other blocks are a paragraph or a heading) */
export const isList = (b: Block): b is ListBlock => b.k === "ul" || b.k === "ol";
export type RichDoc = Block[];
/** A page's formatted text in each language (a language not written yet is left out) */
export type RichBi = { en?: RichDoc; ar?: RichDoc };

/** The most characters of text a page's content may have (the editor counts them: «0 / 10,000») */
export const RICH_MAX = 10_000;
/* how much a stored document may hold at all, so a damaged or hand-made one can't grow without end */
export const RICH_BLOCKS_MAX = 600;
export const RICH_ITEMS_MAX = 300;
export const RICH_RUNS_MAX = 300;

/** The links a page may have: a web address, an email or a phone number. Anything else is dropped (the words stay). */
export const RICH_LINK = /^(https?:\/\/[^\s"'<>]+\.[^\s"'<>]+|mailto:[^\s"'<>]+@[^\s"'<>]+|tel:\+?[\d\s-]{6,})$/i;
export const okRichLink = (h: unknown): h is string => typeof h === "string" && h.length <= 500 && RICH_LINK.test(h.trim());

/** The lines of a block (a paragraph or heading has one; a list has one per item) */
const linesOf = (b: Block): Line[] => (isList(b) ? b.li : [{ r: b.r }]);
const lineText = (l: Line) => l.r.map((x) => x.t).join("");

/** The page's text without its formatting: paragraphs split by an empty line, list items as "- " (or "1. ") lines.
    Kept beside the formatted text as the page's plain text (the search, the footer and anything that shows a page
    without its formatting read it). */
export function richPlain(doc: RichDoc): string {
  return doc
    .map((b) => (isList(b) ? b.li.map((l, i) => `${b.k === "ul" ? "-" : `${i + 1}.`} ${lineText(l)}`).join("\n") : lineText({ r: b.r })))
    .filter((s) => s.trim())
    .join("\n\n");
}

/** How many characters of text the page has (what the editor counts against RICH_MAX): spaces run together count as one */
export function richLength(doc: RichDoc): number {
  return Array.from(doc.flatMap((b) => linesOf(b).map(lineText)).join(" ").replace(/\s+/g, " ").trim()).length;
}

/** A page with no text at all */
export const richEmpty = (doc: RichDoc | undefined): boolean => !doc || richLength(doc) === 0;

/** A page's plain text (a page saved before the formatting bar, or Diwan's policy templates) as formatted text: one
    paragraph per block of lines, a single line break kept as a line break. The sample texts start by saying the page's
    title again: that first line is left out, as the store never showed it either. */
export function plainToRich(text: string, title = ""): RichDoc {
  const paras = String(text || "")
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (paras.length && title.trim() && paras[0] === title.trim()) paras.shift();
  return paras.map((p) => ({ k: "p" as const, r: [{ t: p.split("\n").map((l) => l.trim()).join("\n") }] }));
}

/** The text of a page in one language for the store, as formatted text: its own formatted text, else its plain text */
export function richOf(rich: RichBi | undefined, plain: string, lang: "en" | "ar", title = ""): RichDoc {
  const own = rich?.[lang];
  return own && own.length ? own : plainToRich(plain, title);
}
