import { Fragment, createElement, type CSSProperties, type ReactNode } from "react";
import { cleanRich } from "./safeDesign";
import { isList, type Align, type Block, type Line, type RichDoc, type Run } from "./richDoc";

/* Showing and editing an info page's formatted text (richDoc.ts).

   - RichBody draws it for the store with React elements only: no HTML string is ever put in the page, so nothing a
     merchant typed or pasted can run there.
   - fillEditor / readEditor move it in and out of the full-page editor's box (a contentEditable, components/InfoPages.tsx):
     the box is filled by building elements, and what the browser's editing made of it is read back through the same
     allow-list (cleanRich), so pasted HTML keeps only paragraphs, headings, bold, italic, underline, safe links, lists
     and alignment. */

const alignStyle = (a?: Align): CSSProperties | undefined => (a ? { textAlign: a } : undefined);

function Runs({ runs }: { runs: Run[] }) {
  return (
    <>
      {runs.map((r, i) => {
        /* a line break inside a run (Shift+Enter) */
        let node: ReactNode = r.t.split("\n").map((part, j) => (
          <Fragment key={j}>
            {j > 0 && <br />}
            {part}
          </Fragment>
        ));
        if (r.u) node = <u>{node}</u>;
        if (r.i) node = <em>{node}</em>;
        if (r.b) node = <strong>{node}</strong>;
        if (r.href)
          node = (
            <a href={r.href} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2">
              {node}
            </a>
          );
        return <Fragment key={i}>{node}</Fragment>;
      })}
    </>
  );
}

/** A page's formatted text as the store shows it. The text size and colours come from the page around it. */
export function RichBody({ doc, className = "" }: { doc: RichDoc; className?: string }) {
  return (
    <div className={`space-y-4 break-words [overflow-wrap:anywhere] ${className}`}>
      {doc.map((b, i) =>
        isList(b) ? (
          createElement(
            b.k,
            { key: i, className: `space-y-1.5 ps-6 ${b.k === "ul" ? "list-disc" : "list-decimal"}` },
            b.li.map((l, j) => (
              <li key={j} style={alignStyle(l.a)}>
                <Runs runs={l.r} />
              </li>
            )),
          )
        ) : b.k === "p" ? (
          <p key={i} style={alignStyle(b.a)}>
            <Runs runs={b.r} />
          </p>
        ) : (
          createElement(
            b.k,
            { key: i, style: alignStyle(b.a), className: `${b.k === "h2" ? "pt-2 text-[1.35em]" : "pt-1 text-[1.12em]"} font-extrabold leading-snug text-[var(--sf-title,inherit)]` },
            <Runs runs={b.r} />,
          )
        ),
      )}
    </div>
  );
}

/* ------------------------------ the editor's box ------------------------------ */

function runNodes(doc: Document, runs: Run[]): Node[] {
  return runs.map((r) => {
    const frag = doc.createDocumentFragment();
    r.t.split("\n").forEach((part, j) => {
      if (j > 0) frag.appendChild(doc.createElement("br"));
      if (part) frag.appendChild(doc.createTextNode(part));
    });
    let node: Node = frag;
    const wrap = (tag: string) => {
      const el = doc.createElement(tag);
      el.appendChild(node);
      node = el;
    };
    if (r.u) wrap("u");
    if (r.i) wrap("i");
    if (r.b) wrap("b");
    if (r.href) {
      const a = doc.createElement("a");
      a.setAttribute("href", r.href);
      a.appendChild(node);
      node = a;
    }
    return node;
  });
}

function lineInto(el: HTMLElement, line: Line) {
  if (line.a) el.style.textAlign = line.a;
  const nodes = runNodes(el.ownerDocument, line.r);
  if (!nodes.length) el.appendChild(el.ownerDocument.createElement("br"));
  nodes.forEach((n) => el.appendChild(n));
}

/** Fills the editor's box with the formatted text, built element by element (never as an HTML string) */
export function fillEditor(box: HTMLElement, doc: RichDoc) {
  const d = box.ownerDocument;
  box.replaceChildren();
  for (const b of doc) {
    if (isList(b)) {
      const list = d.createElement(b.k);
      for (const l of b.li) {
        const li = d.createElement("li");
        lineInto(li, l);
        list.appendChild(li);
      }
      box.appendChild(list);
    } else {
      const el = d.createElement(b.k);
      lineInto(el, { a: b.a, r: b.r });
      box.appendChild(el);
    }
  }
}

/** The same formatted text as an HTML string, built from the cleaned document with every word escaped: only for the
    browser's own "insert" command when something is pasted (so the paste can be undone with Ctrl+Z) */
export function docHtml(doc: RichDoc): string {
  const box = document.createElement("div");
  fillEditor(box, doc);
  return box.innerHTML;
}

type Marks = { b?: true; i?: true; u?: true; href?: string };
const BLOCK = /^(P|DIV|H[1-6]|LI|UL|OL|BLOCKQUOTE|SECTION|ARTICLE|HEADER|FOOTER|PRE|TABLE|TR|TD|TH)$/;
const SKIP = /^(SCRIPT|STYLE|TEMPLATE|IFRAME|OBJECT|EMBED|SVG|MATH|NOSCRIPT|TITLE|HEAD|META|LINK|IMG|VIDEO|AUDIO|BUTTON|INPUT|SELECT|TEXTAREA|FORM)$/;

function alignOf(el: Element): Align | undefined {
  const s = ((el as HTMLElement).style?.textAlign || el.getAttribute("align") || "").toLowerCase();
  const rtl = (el.closest("[dir]")?.getAttribute("dir") || el.ownerDocument.documentElement.dir) === "rtl";
  if (s === "center") return "center";
  if (s === "left" || s === "right") return s;
  if (s === "start") return rtl ? "right" : "left";
  if (s === "end") return rtl ? "left" : "right";
  return undefined;
}

/** Reads the editor's box (or pasted HTML, parsed in a document that runs nothing) back into a cleaned document */
export function readEditor(root: Node): RichDoc {
  const out: Block[] = [];
  /* the block being filled: a paragraph or heading, or the current item of a list */
  let cur: { runs: Run[] } | null = null;
  const runsOf = () => {
    if (!cur) {
      const b: Block = { k: "p", r: [] };
      out.push(b);
      cur = { runs: b.r };
    }
    return cur.runs;
  };
  const push = (text: string, m: Marks) => {
    if (!text) return;
    const runs = runsOf();
    const last = runs[runs.length - 1];
    if (last && !!last.b === !!m.b && !!last.i === !!m.i && !!last.u === !!m.u && last.href === m.href) last.t += text;
    else runs.push({ t: text, ...(m.b ? { b: true } : {}), ...(m.i ? { i: true } : {}), ...(m.u ? { u: true } : {}), ...(m.href ? { href: m.href } : {}) });
  };
  const inline = (n: Node, m: Marks) => {
    if (n.nodeType === 3) {
      push((n.nodeValue || "").replace(/[\t\r\n]+/g, " ").replace(/ {2,}/g, " "), m);
      return;
    }
    if (n.nodeType !== 1) return;
    const el = n as HTMLElement;
    const tag = el.tagName.toUpperCase();
    if (SKIP.test(tag)) return;
    if (tag === "BR") {
      push("\n", m);
      return;
    }
    if (BLOCK.test(tag)) return block(el, m);
    const st = el.style;
    const next: Marks = { ...m };
    if (tag === "B" || tag === "STRONG" || (st && (st.fontWeight === "bold" || Number(st.fontWeight) >= 600))) next.b = true;
    if (tag === "I" || tag === "EM" || (st && st.fontStyle === "italic")) next.i = true;
    if (tag === "U" || (st && /underline/.test(st.textDecoration || st.textDecorationLine || ""))) next.u = true;
    if (tag === "A") {
      const h = (el.getAttribute("href") || "").trim();
      if (h) next.href = h;
    }
    el.childNodes.forEach((c) => inline(c, next));
  };
  const block = (el: HTMLElement, m: Marks) => {
    const tag = el.tagName.toUpperCase();
    if (tag === "UL" || tag === "OL") {
      const list: Block = { k: tag === "UL" ? "ul" : "ol", li: [] };
      out.push(list);
      el.childNodes.forEach((c) => {
        if (c.nodeType === 1 && (c as Element).tagName.toUpperCase() === "LI") {
          const line: Line = { r: [] };
          const a = alignOf(c as Element);
          if (a) line.a = a;
          list.li.push(line);
          cur = { runs: line.r };
          c.childNodes.forEach((x) => {
            /* a list inside a list item is read as more items of the same list */
            if (x.nodeType === 1 && /^(UL|OL)$/.test((x as Element).tagName.toUpperCase())) {
              (x as Element).querySelectorAll("li").forEach((li) => {
                const l2: Line = { r: [] };
                list.li.push(l2);
                cur = { runs: l2.r };
                li.childNodes.forEach((y) => inline(y, m));
              });
            } else inline(x, m);
          });
        } else if (c.nodeType === 1 || (c.nodeValue || "").trim()) {
          const line: Line = { r: [] };
          list.li.push(line);
          cur = { runs: line.r };
          inline(c, m);
        }
      });
      cur = null;
      return;
    }
    const k: "p" | "h2" | "h3" = tag === "H1" || tag === "H2" ? "h2" : tag === "H3" ? "h3" : "p";
    const b: Block = { k, r: [] };
    const a = alignOf(el);
    if (a) b.a = a;
    out.push(b);
    cur = { runs: b.r };
    el.childNodes.forEach((c) => inline(c, m));
    cur = null;
  };
  root.childNodes.forEach((n) => {
    if (n.nodeType === 1 && BLOCK.test((n as Element).tagName.toUpperCase())) block(n as HTMLElement, {});
    else inline(n, {});
  });
  /* each block's words trimmed (a line break the browser leaves at the end of a block is not text), and empty blocks
     left out; then the same allow-list as everywhere else (cleanRich) */
  const trimRuns = (r: Run[]) => {
    while (r.length && !r[r.length - 1].t.replace(/\n+$/, "").trimEnd()) r.pop();
    if (r.length) r[r.length - 1].t = r[r.length - 1].t.replace(/\n+$/, "").trimEnd();
    while (r.length && !r[0].t.trimStart()) r.shift();
    if (r.length) r[0].t = r[0].t.trimStart();
    return r;
  };
  const kept = out
    .map((b): Block => (isList(b) ? { ...b, li: b.li.map((l) => ({ ...l, r: trimRuns(l.r) })).filter((l) => l.r.length) } : { ...b, r: trimRuns(b.r) }))
    .filter((b) => (isList(b) ? b.li.length : b.r.length));
  return cleanRich(kept) ?? [];
}

/** Pasted HTML as a cleaned document: parsed in a detached document (nothing in it loads or runs), then read through
    the same allow-list as the box */
export function readPastedHtml(html: string): RichDoc {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  return readEditor(parsed.body);
}
