/* The abandoned cart email (owner's spec, 22 Dec 2026): its own look (server/emailLayout.ts cartHtmlOf), the merchant's
   choices kept, every value escaped, and no other email drawn with it. */
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CART_AUTO_DEFAULT, type CartAuto } from "@/components/cartReminderRules";
import { SITE_HOST } from "@/components/siteAddress";
import { EMAIL_CART_BASKET_URL, EMAIL_CART_MARK_URL, htmlOf, textOf } from "./emailLayout";
import { backInStockEmail, reminderEmail } from "./emailWords";

const HOODIE = { name: "هودي", qty: 1, price: 32, size: "S", image: "/media/1" };
const MIST = { name: "معطّر", qty: 2, price: 14 };
const auto = (o: Partial<CartAuto> = {}): CartAuto => ({ ...CART_AUTO_DEFAULT, message: true, text: { ar: "نسيت شيئًا جميلًا", en: "You left something" }, ...o });
const mail = (lang: "ar" | "en", o: Partial<Parameters<typeof reminderEmail>[1]> = {}) =>
  reminderEmail(lang, { store: "متجر عطور", slug: "shop", url: `https://${SITE_HOST}/shop?cart=1-abc`, items: [HOODIE, MIST], total: 60, auto: auto(), code: "WELCOME10", max: 2, ...o });
/* where each text first stands in the email's visible part (after the hidden inbox line) */
const order = (html: string, parts: string[]) => {
  const card = html.slice(html.indexOf('class="outer"'));
  return parts.map((x) => card.indexOf(x));
};

describe("the cart email's look", () => {
  it("each sentence sits next to what it talks about, in the spec's order", () => {
    const at = order(htmlOf(mail("ar")), [
      EMAIL_CART_BASKET_URL, "سلتك بانتظارك</h1>", "نسيت شيئًا جميلًا", "ما زالت منتجاتك", "هودي", "معطّر", "المجموع", "60 د.أ", "استخدم كود الخصم", "أكمل طلبك</a>",
      "اضغط الزر", "تحتاج مساعدة؟", "تواصل مع المتجر", "تواصل مع دعم بسطة", EMAIL_CART_MARK_URL, "وصلتك هذه الرسالة",
    ]);
    expect(at.every((x) => x >= 0)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });
  it("Arabic right to left, English left to right", () => {
    const ar = htmlOf(mail("ar"));
    const en = htmlOf(mail("en"));
    expect(ar).toContain('<html lang="ar" dir="rtl"');
    expect(ar).toContain("padding: 18px 18px 18px 12px;");
    expect(en).toContain('<html lang="en" dir="ltr"');
    expect(en).not.toContain('dir="rtl"');
    expect(en).toContain("padding: 18px 12px 18px 18px;");
    expect(en).toContain("Complete your order</a>");
  });
  it("its pictures are full https addresses of files in public/", () => {
    for (const u of [EMAIL_CART_BASKET_URL, EMAIL_CART_MARK_URL]) {
      expect(u.startsWith(`https://${SITE_HOST}/brand/`)).toBe(true);
      expect(existsSync(`public${new URL(u).pathname}`)).toBe(true);
    }
    expect([...htmlOf(mail("ar")).matchAll(/<img src="([^"]*)"/g)].every((m) => m[1].startsWith("https://"))).toBe(true);
  });
  it("only this email has it", () => {
    const w = backInStockEmail("ar", { store: "Shop", product: "Cup", size: "", url: `https://${SITE_HOST}/shop` });
    const html = htmlOf({ lang: "ar", subject: w.subject, heading: w.heading, text: w.text, button: w.button, sender: "Shop" });
    expect(html).toContain("bastah-email-corner-top-rtl.png");
    expect(html).not.toContain(EMAIL_CART_BASKET_URL);
  });
});

describe("the cart email's optional parts", () => {
  it("no code: no green panel", () => {
    expect(htmlOf(mail("ar"))).toContain("#E6F9E4");
    const html = htmlOf(mail("ar", { code: "" }));
    expect(html).not.toContain("#E6F9E4");
    expect(html).not.toContain("كود الخصم");
  });
  it("products left out: they are named in the sentence, with no rows and no total", () => {
    const html = htmlOf(mail("ar", { auto: auto({ items: false }) }));
    expect(html).toContain("ما زال في سلتك");
    expect(html).not.toContain("المجموع");
    expect(html).not.toContain("×2");
  });
  it("no message: straight to the waiting line", () => {
    expect(htmlOf(mail("ar", { auto: auto({ message: false }) }))).not.toContain("نسيت");
  });
  it("a size sits before the quantity; without one the quantity stands alone", () => {
    const html = htmlOf(mail("ar"));
    expect(html).toMatch(/المقاس: [^<]*S[^<]*&nbsp;&nbsp;<span dir="ltr"[^>]*>×1</);
    expect(html).toMatch(/<p [^>]*><span dir="ltr"[^>]*>×2</);
  });
  it("no picture: the tile with the name's first letter", () => {
    const html = htmlOf(mail("ar", { items: [{ name: "cup", qty: 1, price: 2 }] }));
    expect(html).toMatch(/<td width="76" height="76"[^>]*>C<\/td>/);
  });
  it("a line above each product but the first", () => {
    const lines = (n: number) => htmlOf(mail("ar", { items: Array.from({ length: n }, () => MIST) })).split("padding: 18px 0; border-top: 1px solid").length - 1;
    expect(lines(1)).toBe(0);
    expect(htmlOf(mail("ar")).split("width: 76px; padding: 18px 0; border-top").length - 1).toBe(1);
  });
});

describe("the cart email's values", () => {
  it("every store and customer value is escaped", () => {
    const bad = `<img src=x onerror="a">&`;
    const html = htmlOf(mail("en", { store: bad, code: bad, items: [{ name: bad, qty: 1, price: 1, size: bad, colour: { ar: bad, en: bad } }], auto: auto({ text: { ar: "", en: bad } }) }));
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;img src=x onerror=&quot;a&quot;&gt;&amp;");
  });
  it("links keep their addresses, the cart's signature included; one outside Bastah gives no button", () => {
    const html = htmlOf(mail("ar"));
    for (const u of ["/shop?cart=1-abc", "/shop", "/contact"]) expect(html).toContain(`href="https://${SITE_HOST}${u}"`);
    expect(htmlOf(mail("ar", { url: "https://evil.example/" }))).not.toContain("evil.example");
  });
  it("the most products an email holds, all long: the rest on one line, and under Gmail's 100 KB", () => {
    const items = Array.from({ length: 30 }, () => ({ name: "&".repeat(120), qty: 99, price: 12.345, size: "&".repeat(30), image: "/media/1" }));
    const html = htmlOf(mail("ar", { items, store: "&".repeat(80) }));
    expect(html).toContain("منتجات أخرى (18)");
    expect(Buffer.byteLength(html)).toBeLessThan(100_000);
  });
  it("the plain-text copy still has every sentence, the products, the code and the link", () => {
    const text = textOf(mail("ar"));
    for (const x of ["نسيت شيئًا جميلًا", "ما زالت منتجاتك", "استخدم كود الخصم", "×2: 28 د.أ", "المجموع: 60 د.أ", `https://${SITE_HOST}/shop?cart=1-abc`, "وصلتك هذه الرسالة"]) expect(text).toContain(x);
  });
});
