/* Security tests (security round, 17 Dec 2026): malicious input sent to the server's form schemas (server/forms.ts),
   body reader, origin check, upload check and text cleaners, each confirmed blocked or made harmless. No database and no
   browser: these call the checks the routes run first, with the requests an attacker could send. */
import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { FORMS, formOk, formProblems } from "./forms";
import { readJsonOr, sameOrigin } from "./auth";
import { checkUpload, documentName, FILE_BYTES } from "./documents";
import { likeOf } from "./foldSql";
import { ownValue } from "@/components/ownValue";
import { cleanFileName, cleanLine, dashboardNext, cleanLines, emailOf, isBlank, safeColor, safeImage, safeStoredImage, safeUrl, visibleLength } from "@/components/safe";
import { safeNext } from "@/components/diwan/safeNext";
import { SITE_HOST } from "@/components/siteAddress";
import { JsonLd } from "@/components/jsonLd";

/* ---------- payloads ---------- */
const SQL = ["' OR '1'='1", "admin'--", "1; DROP TABLE accounts;--", "' UNION SELECT password_hash FROM accounts--", "\\'; SELECT pg_sleep(10);--"];
const XSS = ["<script>alert(1)</script>", '<img src=x onerror="alert(1)">', '"><svg onload=alert(1)>', "javascript:alert(1)", "</script><script>alert(1)</script>"];
const RLO = "\u202E"; // right-to-left override: makes "gpj.exe" look like "exe.jpg"
const ZW = "\u200B"; // zero-width space

/* a request as the route receives it */
function request(body: BodyInit | null, headers: Record<string, string> = {}, method = "POST") {
  const init = { method, body, headers: { "content-type": "application/json", ...headers }, duplex: "half" };
  return new NextRequest("https://example.test/api/x", init as ConstructorParameters<typeof NextRequest>[1]);
}

/* a stream with no Content-Length, as a client that lies about (or leaves out) its size sends it */
function endless(chunk: Uint8Array, times: number) {
  let n = 0;
  return new ReadableStream<Uint8Array>({
    pull(c) {
      if (n++ < times) c.enqueue(chunk);
      else c.close();
    },
  });
}

describe("form schemas: wrong types are refused", () => {
  it.each([
    ["login", { id: { $ne: null }, password: "x" }],
    ["login", { id: "a@b.co", password: ["x"] }],
    ["login", { id: "a@b.co", password: 12345678 }],
    ["login", null],
    ["login", "a@b.co"],
    ["login", [{ id: "a@b.co", password: "x" }]],
    ["signup", { email: "a@b.co", name: { toString: "x" }, phone: "0791234567", password: "longpassword1" }],
    ["resetSet", { token: true, password: "longpassword1" }],
    ["twoStep", { code: 123456 }],
    ["twoStep", { resend: "yes" }],
    ["twoStep", { resend: true, by: "phone; rm -rf /" }],
    ["staffLogin", { email: "a@b.co", password: "" }],
    ["shopperVerify", { phone: 791234567, code: "123456" }],
    ["storeCoupon", { code: { $gt: "" } }],
    ["storeOrder", { lines: "not a list" }],
    ["storeOrder", { customer: { name: { nested: "object" } } }],
    ["storeOrder", { customer: ["array", "instead", "of", "object"] }],
    ["storeOrder", { expect: "12.5" }],
    ["storeReport", { slug: "shop", reason: "anything-else", body: "too bad" }],
    ["storeReport", { slug: "shop", reason: "__proto__", body: "too bad" }],
  ] as const)("%s refuses %j", (name, body) => {
    expect(formOk(name, body)).toBe(false);
  });
});

describe("form schemas: over-long input is refused", () => {
  const huge = "a".repeat(100_000);
  it.each([
    ["login", { id: huge, password: "x" }],
    ["login", { id: "a@b.co", password: "p".repeat(129) }],
    ["signup", { email: "a@b.co", name: huge, phone: "0791234567", password: "longpassword1" }],
    ["resetRequest", { contact: huge }],
    ["resetSet", { token: "t".repeat(101), password: "longpassword1" }],
    ["resetSet", { token: "short", password: "longpassword1" }],
    ["shopperCode", { phone: "7".repeat(41) }],
    ["storeContact", { name: "n", email: "a@b.co", message: huge }],
    ["storeCart", { key: "k".repeat(201), lines: [] }],
    ["storeCart", { key: "k", lines: Array.from({ length: 501 }, () => ({})) }],
    ["storeOrder", { attempt: "x".repeat(201) }],
    ["storeOrder", { previous: Array.from({ length: 51 }, (_, i) => `key-${i}`) }],
  ] as const)("%s", (name, body) => {
    expect(formOk(name, body)).toBe(false);
  });

  it("an order with more lines than a cart can hold names the lines (the answer the checkout already reads)", () => {
    expect(formProblems("storeOrder", { lines: Array.from({ length: 51 }, () => ({ id: 1, qty: 1 })) })).toEqual(["lines"]);
  });

  it("a contact form names the fields that failed", () => {
    expect(formProblems("storeContact", { name: 5, email: "a@b.co", message: "x".repeat(20_001) })?.sort()).toEqual(["message", "name"]);
  });
});

describe("form schemas: what the real pages send still passes", () => {
  it.each([
    ["login", { id: "owner@example.com", password: "my password", lang: "ar" }],
    ["login", { id: "0791234567", password: "x" }],
    ["signup", { email: "a@b.co", name: "متجر عطور", phone: "0791234567", password: "longpassword1", lang: "en" }],
    ["signupCode", { code: "١٢٣٤٥٦" }],
    ["signupCode", { resend: true, lang: "ar" }],
    ["signupCode", { cancel: true }],
    ["resetRequest", { contact: "a@b.co", lang: "ar" }],
    ["resetVerify", { contact: "a@b.co", code: "123456" }],
    ["resetSet", { token: "t".repeat(43), password: "longpassword1" }],
    ["twoStep", { code: "123 456" }],
    ["twoStep", { resend: true, lang: "en", by: "email" }],
    ["staffLogin", { email: "staff@bastah.jo", password: "secret" }],
    ["staffCode", { code: "123456", newPassword: "a new long password" }],
    ["staffCode", { resend: true }],
    ["shopperCode", { phone: "+962 79 123 4567", lang: "ar" }],
    ["shopperVerify", { phone: "0791234567", code: "123456" }],
    ["storeContact", { name: "سارة", email: "s@x.jo", phone: "", message: "مرحبا 👋", lang: "ar", website: "", took: 5400, page: 3 }],
    ["storeNewsletter", { email: "s@x.jo", lang: "en", page: 2 }],
    ["storeNewsletter", { email: "s@x.jo", lang: "en", product: true }],
    ["storeBackInStock", { email: "s@x.jo", lang: "ar", product: "p-1", size: "M", colour: "c1" }],
    ["storeCoupon", { code: "SUMMER10" }],
    ["storeCart", { restore: "abc" }],
    ["storeCart", { key: "k1", lines: [{ id: "p1", qty: 2 }], email: undefined, phone: "0791234567", name: "Sara", city: "عمان", lang: "ar", link: "l1" }],
    ["storeOrder", { lookup: "A1b2C3d4E5f6G7h8" }],
    ["storeOrder", { lines: [{ id: "p1", qty: 1, size: "M" }], customer: { name: "Sara", phone: "0791234567", email: "", city: "Amman", address: "x", note: "", contact: "phone", fulfil: "deliver", pay: "cod", speed: "fast" }, coupon: "X", expect: 12.5, attempt: "A1b2C3d4E5f6G7h8", previous: ["B1b2C3d4E5f6G7h8"], cart: "k1", cartLink: "l1", lang: "ar" }],
    ["storeReport", { slug: "shop", reason: "scam", body: "they took my money", contact: "" }],
  ] as const)("%s accepts %j", (name, body) => {
    expect(formOk(name, body)).toBe(true);
  });
});

describe("SQL-looking text is only text", () => {
  /* the schemas don't try to spot SQL (that would refuse real names with an apostrophe, like O'Brien): every query takes
     what was typed as a parameter ($1), never as part of the SQL. These confirm such text gets through the door as a
     plain string, and that the one place text goes into a LIKE pattern makes its wildcards literal. */
  it.each(SQL)("%s passes the sign-in schema as a plain string", (s) => {
    expect(formOk("login", { id: s, password: s })).toBe(true);
  });
  it("search text in a LIKE has its % and _ made literal, and control characters removed", () => {
    expect(likeOf("100%_off")).toBe("%100\\%\\_off%");
    expect(likeOf("a\\b")).toBe("%a\\\\b%");
    expect(likeOf("x\u0000y\u001f")).toBe("%xy%");
  });
  it("a sort name from the address only picks from the fixed list (no inherited names)", () => {
    const SORTS = { newest: "s.created_at DESC" };
    for (const k of ["constructor", "__proto__", "toString", "hasOwnProperty", "valueOf", "newest; DROP TABLE shops"]) {
      expect(ownValue(SORTS, k)).toBeUndefined();
    }
    expect(ownValue(SORTS, "newest")).toBe("s.created_at DESC");
    expect(ownValue(SORTS, null)).toBeUndefined();
  });
});

describe("prototype pollution", () => {
  it("a __proto__ key in a body never reaches Object.prototype", async () => {
    const r = await readJsonOr(request('{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}},"id":"a@b.co","password":"x"}'), 2_000);
    expect("body" in r).toBe(true);
    if (!("body" in r)) return;
    expect(formOk("login", r.body)).toBe(true);
    const copy = { ...r.body };
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect((copy as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.getPrototypeOf(r.body)).toBe(Object.prototype);
  });
  it("a store order whose customer has a __proto__ key gives no inherited values", () => {
    const body = JSON.parse('{"customer":{"__proto__":{"admin":true},"name":"x"}}');
    const r = FORMS.storeOrder.safeParse(body);
    const customer = (r.success ? r.data.customer : {}) as Record<string, unknown>;
    expect(customer.admin).toBeUndefined();
    expect(customer.name).toBe("x");
    expect(({} as Record<string, unknown>).admin).toBeUndefined();
  });
});

describe("request bodies: size and shape", () => {
  it("a body over the limit is refused by its Content-Length before it is read", async () => {
    expect(await readJsonOr(request("{}", { "content-length": "999999999" }), 2_000)).toEqual({ why: "too-big" });
  });
  it("a huge body sent without a Content-Length is cut off while it streams in", async () => {
    const chunk = new TextEncoder().encode("a".repeat(64 * 1024));
    expect(await readJsonOr(request(endless(chunk, 10_000)), 16_000)).toEqual({ why: "too-big" });
  });
  it.each(["not json", "[1,2,3]", '"a string"', "null", "12", "{bad json", ""])("%j is not a form", async (text) => {
    expect(await readJsonOr(request(text), 2_000)).toEqual({ why: "invalid" });
  });
  it("a body sent as form data or plain text instead of JSON is not read as a form", async () => {
    expect(await readJsonOr(request("id=a&password=b", { "content-type": "application/x-www-form-urlencoded" }), 2_000)).toEqual({ why: "invalid" });
  });
});

describe("cross-site requests (CSRF): only Bastah's own pages may change things", () => {
  const withOrigin = (origin: string | null, host = SITE_HOST) => request("{}", { ...(origin === null ? {} : { origin }), host });
  it("Bastah's own page is let through", () => {
    expect(sameOrigin(withOrigin(`https://${SITE_HOST}`))).toBe(true);
  });
  it.each([
    [null],
    ["null"],
    ["https://evil.example"],
    [`https://${SITE_HOST}.evil.example`],
    [`https://evil.example/${SITE_HOST}`],
    [`http://${SITE_HOST}`],
    [`https://user@evil.example`],
    ["not a url"],
  ])("origin %j is refused", (origin) => {
    expect(sameOrigin(withOrigin(origin))).toBe(false);
  });
  it("a made-up Host header doesn't make a foreign page count as Bastah's", () => {
    expect(sameOrigin(withOrigin("https://evil.example", "evil.example"))).toBe(false);
  });
});

describe("uploads: the type comes from the bytes, never the name or the declared type", () => {
  /* a real 1x1 PNG */
  const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  const b64 = (s: string) => Buffer.from(s).toString("base64");
  it("a real PNG is kept, as a PNG", () => {
    const f = checkUpload(PNG, "application/pdf");
    expect(f?.mime).toBe("image/png");
  });
  it.each([
    ["an HTML page named .png", b64("<html><script>alert(1)</script></html>"), "image/png"],
    ["an SVG with a script", b64('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script></svg>'), "image/svg+xml"],
    ["a PNG header followed by a script", b64("\x89PNG\r\n\x1a\n<script>alert(1)</script>"), "image/png"],
    ["a Windows program", b64("MZ\x90\x00\x03\x00\x00\x00"), "image/jpeg"],
    ["a PDF header with nothing after it", b64("%PDF-1.7\n"), "application/pdf"],
    ["text that isn't base64", "<script>alert(1)</script>", "image/png"],
    ["a data: address instead of the bytes", `data:image/png;base64,${PNG}`, "image/png"],
    ["an empty file", "", "image/png"],
    ["a number", 12345, "image/png"],
  ] as const)("%s is refused", (_why, data, declared) => {
    expect(checkUpload(data, declared)).toBeNull();
  });
  it("a file over the size limit is refused", () => {
    expect(checkUpload("A".repeat(Math.ceil((FILE_BYTES + 10) / 3) * 4), "image/png")).toBeNull();
  });
  it.each([
    ["../../etc/passwd", "passwd"],
    ["..\\..\\windows\\system32\\cmd.exe", "cmd.exe"],
    ["/etc/shadow", "shadow"],
    ["<img src=x onerror=alert(1)>.pdf", "img src=x onerror=alert(1).pdf"],
    [`invoice${RLO}fdp.exe`, "invoicefdp.exe"],
    ["", "file"],
  ])("a file name %j is kept as %j (no folders, no markup, no direction tricks)", (name, kept) => {
    expect(cleanFileName(name)).toBe(kept);
  });
  it("a document name sent as something else than text becomes 'file'", () => {
    expect(documentName({ toString: () => "../../x" })).toBe("file");
    expect(documentName("a\r\nSet-Cookie: x=1")).not.toMatch(/[\r\n]/);
  });
});

describe("text cleaners: markup, invisible characters and direction tricks", () => {
  it.each(XSS)("%s loses its angle brackets", (s) => {
    expect(cleanLine(s, 200)).not.toMatch(/[<>]/);
    expect(cleanLines(s, 200)).not.toMatch(/[<>]/);
  });
  it("right-to-left override and other direction marks are taken out", () => {
    expect(cleanLine(`abc${RLO}def\u202A\u2066x\u2069`, 100)).toBe("abcdefx");
  });
  it("zero-width characters are taken out, and text made only of them counts as empty", () => {
    expect(cleanLine(`a${ZW}b\uFEFF`, 100)).toBe("ab");
    expect(isBlank(`${ZW}\u2060\uFEFF   ${RLO}`)).toBe(true);
    expect(visibleLength(`${ZW}${ZW}x`)).toBe(1);
  });
  it("Arabic text and emoji survive cleaning", () => {
    expect(cleanLine("  متجر   عطور 🌹  ", 100)).toBe("متجر عطور 🌹");
  });
  it("control characters (null byte, escape) are taken out", () => {
    expect(cleanLine("a\u0000b\u001bc\u007f", 100)).toBe("abc");
  });
  it("over-long text is cut to its limit", () => {
    expect(cleanLine("x".repeat(10_000), 80)).toHaveLength(80);
    expect(cleanLines("y\n".repeat(10_000), 1500).length).toBeLessThanOrEqual(1500);
  });
  it.each(["<script>@x.co", `a${ZW}@b.co`, `a@b.co${RLO}`, "a@b", "a@b.co\r\nBcc: victim@x.co", "x".repeat(250) + "@b.co"])("email %j is refused", (e) => {
    expect(emailOf(e)).toBe("");
  });
  it.each(["javascript:alert(1)", "JaVaScRiPt:alert(1)", "data:text/html,<script>alert(1)</script>", "vbscript:x", "file:///etc/passwd", "https://user:pass@evil.example", "java\u0000script:alert(1)"])("link %j is refused", (u) => {
    expect(safeUrl(u)).toBe("");
  });
  it.each(["red; background:url(javascript:alert(1))", "#fff;}</style><script>", "expression(alert(1))"])("colour %j is refused", (c) => {
    expect(safeColor(c)).toBe("");
  });
  it.each(["javascript:alert(1)", "data:image/svg+xml;base64,PHN2Zz4=", "https://evil.example/x.png", "data:text/html;base64,PHNjcmlwdD4="])("picture %j is refused", (src) => {
    expect(safeImage(src)).toBe("");
    expect(safeStoredImage(src)).toBe("");
  });
});

describe("Diwan's return address after sign-in can't send staff to another site", () => {
  it.each(["https://evil.example", "//evil.example", "/\\evil.example", "/diwan/../../evil", "javascript:alert(1)", "/diwan\u0000/x", "/diwan/login", "/dashboard"])("%j goes to /diwan", (n) => {
    expect(safeNext(n)).toMatch(/^\/diwan(\/|$)/);
    expect(safeNext(n)).not.toContain("evil");
    expect(safeNext(n)).not.toBe("/diwan/login");
  });
  it("a real Diwan page is kept", () => {
    expect(safeNext("/diwan/shops?status=open")).toBe("/diwan/shops?status=open");
  });
});

describe("the dashboard's return address after sign-in stays on Bastah's dashboard", () => {
  it.each(["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "/x\u0000y", "/diwan", "/" + "a".repeat(2001)])("%j is dropped", (n) => {
    expect(dashboardNext(n)).toBeNull();
  });
});

describe("structured data in a page can't end its script", () => {
  it("a product name with </script> is written with < escaped", () => {
    const el = JsonLd({ data: { name: "</script><script>alert(1)</script>" } }) as unknown as { props: { dangerouslySetInnerHTML: { __html: string } } };
    const html = el.props.dangerouslySetInnerHTML.__html;
    expect(html).not.toContain("<");
    expect(JSON.parse(html).name).toBe("</script><script>alert(1)</script>");
  });
});

describe("unicode tricks in the schemas", () => {
  it("a name full of zero-width characters passes the door but is empty to the route's own check", () => {
    const name = ZW.repeat(50);
    expect(formOk("signup", { email: "a@b.co", name, phone: "0791234567", password: "longpassword1" })).toBe(true);
    expect(visibleLength(cleanLine(name, 100))).toBe(0);
  });
  it("every schema refuses a body that is not an object", () => {
    for (const name of Object.keys(FORMS) as (keyof typeof FORMS)[]) {
      expect(formOk(name, "string"), name).toBe(false);
      expect(formOk(name, [1]), name).toBe(false);
    }
  });
});
