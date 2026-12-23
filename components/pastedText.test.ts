/* Formatted text pasted into a page: Google Docs, Word and web pages keep their lists and only their own bold, and
   nothing unsafe comes in (23 Dec 2026). The tests run without a browser, so the HTML is read by the small parser below. */
import { describe, expect, it } from "vitest";
import { RICH_ITEMS_MAX, RICH_MAX, richLength, type RichDoc } from "./richDoc";
import { readEditor } from "./richText";

type N = { nodeType: number; nodeValue: string | null; tagName: string; childNodes: N[]; parentElement: N | null; attrs: Record<string, string>; [k: string]: unknown };
const node = (tag: string, attrs: Record<string, string>, parentElement: N | null): N => {
  const style: Record<string, string> = {};
  for (const part of (attrs.style ?? "").split(";")) {
    const [k, ...v] = part.split(":");
    if (v.length && !k.trim().startsWith("mso-")) style[k.trim().replace(/-(\w)/g, (_, c) => c.toUpperCase())] = v.join(":").trim();
  }
  const n: N = {
    nodeType: 1, nodeValue: null, tagName: tag.toUpperCase(), childNodes: [], parentElement, attrs, style, className: attrs.class ?? "", ownerDocument: { documentElement: { dir: "" } },
    getAttribute: (k: string) => attrs[k] ?? null,
    closest: () => { for (let e: N | null = n; e; e = e.parentElement) if (e.attrs.dir) return e; return null; },
  };
  Object.defineProperty(n, "textContent", { get: () => n.childNodes.map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent)).join("") });
  return n;
};
function parse(html: string): Node {
  const root = node("body", {}, null);
  let at = root;
  for (const [t] of html.replace(/<!--[\s\S]*?-->|<!\[[^>]*>/g, "").matchAll(/<\/?[a-z][^>]*>|[^<]+/gi)) {
    if (t.startsWith("</")) at = at.parentElement ?? root;
    else if (t.startsWith("<")) {
      const attrs = Object.fromEntries([...t.matchAll(/([\w-]+)=(?:"([^"]*)"|'([^']*)')/g)].map((m) => [m[1].toLowerCase(), m[2] ?? m[3]]));
      const n = node(/^<([a-z0-9:]+)/i.exec(t)![1], attrs, at);
      at.childNodes.push(n);
      if (!/^(BR|IMG|META|INPUT)$/.test(n.tagName)) at = n;
    } else at.childNodes.push({ nodeType: 3, nodeValue: t.replace(/&nbsp;/g, "\u00a0"), textContent: t } as unknown as N);
  }
  return root as unknown as Node;
}
const read = (html: string) => readEditor(parse(html));
/* a short way to write what came out: *bold*, one line per block, items as "- " or "1. " */
const short = (d: RichDoc) => {
  const line = (r: { t: string; b?: true; href?: string }[]) => r.map((x) => (x.b ? `*${x.t}*` : x.t)).join("");
  return d.flatMap((b) => ("li" in b ? b.li.map((l) => `${b.k === "ul" ? "-" : "1."} ${line(l.r)}`) : [`${b.k}: ${line(b.r)}`]));
};
const DOCS = (s: string) => `<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1">${s}</b><br class="Apple-interchange-newline">`;

describe("Google Docs", () => {
  it("only the bold words are bold", () => {
    expect(short(read(DOCS(`<p dir="ltr"><span style="font-weight:400">Plain </span><span style="font-weight:700">bold</span></p><h2 dir="ltr"><span style="font-weight:400">Title</span></h2>`)))).toEqual(["p: Plain *bold*", "h2: Title"]);
  });
  it("a list with paragraphs in its items, and a list straight inside a list, in order", () => {
    const li = (s: string) => `<li dir="ltr"><p dir="ltr" role="presentation"><span style="font-weight:400">${s}</span></p></li>`;
    expect(short(read(DOCS(`<p>Before</p><ul>${li("A")}<ul>${li("A1")}<ul>${li("A1a")}</ul></ul>${li("B")}</ul><ol>${li("One")}${li("Two")}</ol><p>After</p>`)))).toEqual(["p: Before", "- A", "- A1", "- A1a", "- B", "1. One", "1. Two", "p: After"]);
  });
  it("Arabic, right to left", () => {
    expect(read(DOCS(`<ul><li dir="rtl"><p dir="rtl" style="text-align:right"><span>الاستبدال</span></p></li></ul><p dir="rtl" style="text-align:start">نص</p>`))).toEqual([{ k: "ul", li: [{ a: "right", r: [{ t: "الاستبدال" }] }] }, { k: "p", a: "right", r: [{ t: "نص" }] }]);
  });
});

describe("Word", () => {
  const item = (mark: string, s: string, level = 1) => `<p class="MsoListParagraph" style="text-indent:-.25in;mso-list:l0 level${level} lfo1"><![if !supportLists]><span style="font-family:Symbol"><span style="mso-list:Ignore">${mark}<span>&nbsp;&nbsp; </span></span></span><![endif]>${s}<o:p></o:p></p>\n`;
  it("its lists are lists, without the drawn bullet or number", () => {
    expect(short(read(`<p class="MsoNormal">Hi <b>there</b></p>\n${item("·", "A")}${item("o", "A1", 2)}${item("·", "<b style='mso-bidi-font-weight:normal'>B</b>")}${item("1.", "One")}${item("٢.", "اثنان")}<p>End</p>`))).toEqual(["p: Hi *there*", "- A", "- A1", "- *B*", "1. One", "1. اثنان", "p: End"]);
  });
  it("Word online's lists of one item each are one list", () => {
    const w = (n: number, s: string) => `<div class="ListContainerWrapper"><ol start="${n}"><li><p><span>${s}</span></p></li></ol></div>`;
    expect(read(w(1, "One") + w(2, "Two"))).toHaveLength(1);
  });
});

describe("web pages and the editor's own box", () => {
  it("nested lists once each, words after a nested list, two paragraphs in an item", () => {
    expect(short(read("<ul>\n<li>A\n<ul><li>B<ul><li>C</li></ul></li></ul>\ntail</li>\n<li><p>D</p>\n<p>E</p></li></ul>"))).toEqual(["- A", "- B", "- C", "- tail", "- D\nE"]);
  });
  it("bold by tag, by weight, and switched off inside", () => {
    expect(short(read(`<p><strong>a</strong><span style="font-weight:600">b</span><b>c<span style="font-weight:normal">d</span></b></p>`))).toEqual(["p: *abc*d"]);
  });
  it("«start» with no direction known follows the page; a chosen side stays", () => {
    expect(read(`<p style="text-align:start">نص</p><p style="text-align:left">x</p>`)).toEqual([{ k: "p", r: [{ t: "نص" }] }, { k: "p", a: "left", r: [{ t: "x" }] }]);
  });
  it("the box's own shapes come back the same", () => {
    expect(short(read("<h2>T</h2><p>a <b>b</b><br>c</p><ul><li>x</li><li><br></li></ul>"))).toEqual(["h2: T", "p: a *b*\nc", "- x"]);
  });
});

describe("safety and limits", () => {
  it("no script, style or unsafe link, also inside lists", () => {
    const d = read(`<style>p{}</style><ul><li><script>alert(1)</script><a href="javascript:alert(1)">x</a><img src=x onerror="alert(1)"></li><li><p onclick="x()"><a href="https://a.co/x">y</a></p></li></ul>`);
    expect(d).toEqual([{ k: "ul", li: [{ r: [{ t: "x" }] }, { r: [{ t: "y", href: "https://a.co/x" }] }] }]);
    expect(JSON.stringify(d)).not.toMatch(/alert|script|onclick/);
  });
  it("the words and the items are still cut", () => {
    expect(richLength(read(`<ul><li><p>${"a".repeat(50_000)}</p></li></ul>`))).toBeLessThanOrEqual(RICH_MAX + 2000);
    const [l] = read(`<ul>${"<ul><li><p>a</p></li></ul>".repeat(1000)}</ul>`);
    expect("li" in l && l.li.length).toBe(RICH_ITEMS_MAX);
  });
});
