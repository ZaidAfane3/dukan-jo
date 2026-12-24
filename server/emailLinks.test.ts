/* The links of an email open in the email's language: Bastah's contact page has an English twin, and a store's page takes
   ?lang= (without it a mail app's own browser opens it in Arabic) */
import { describe, expect, it } from "vitest";
import { SITE_HOST } from "@/components/siteAddress";
import { htmlOf, textOf, type EmailLang } from "./emailLayout";

const at = (p: string) => `https://${SITE_HOST}${p}`;
const links = (html: string) => Array.from(html.matchAll(/href="([^"]+)"/g), (m) => m[1].replace(/&amp;/g, "&"));
const mail = (lang: EmailLang, more = {}) => ({ lang, subject: "s", heading: "h", text: "t", ...more });

describe("links in emails", () => {
  it.each([["ar", "/contact"], ["en", "/en/contact"]] as const)("Bastah's contact page, in %s", (lang, path) => {
    for (const more of [{}, { sender: "Shop", contact: at("/amal-perfumes") }]) {
      expect(links(htmlOf(mail(lang, more)))).toContain(at(path));
      expect(textOf(mail(lang, more))).toContain(at(path));
      expect(links(htmlOf(mail(lang, more)))).not.toContain(at(lang === "en" ? "/contact" : "/en/contact"));
    }
  });
  it("a store's page names English in an English email only, beside what the address already says", () => {
    const store = (lang: EmailLang, url: string) => links(htmlOf(mail(lang, { sender: "Shop", contact: at("/amal-perfumes"), button: { label: "Open", url } })));
    expect(store("en", at("/amal-perfumes?p=4"))).toEqual(expect.arrayContaining([at("/amal-perfumes?p=4&lang=en"), at("/amal-perfumes?lang=en")]));
    expect(store("en", at("/amal-perfumes?lang=ar"))).toContain(at("/amal-perfumes?lang=ar"));
    expect(store("ar", at("/amal-perfumes?p=4"))).toEqual(expect.arrayContaining([at("/amal-perfumes?p=4"), at("/amal-perfumes")]));
  });
  it("Bastah's own pages, and addresses holding a signed link, stay as they are", () => {
    for (const p of ["/orders?open=5", "/dashboard", "/invoice?t=abc", "/return#r=abc", "/api/public/campaigns/click?t=1"])
      expect(links(htmlOf(mail("en", { button: { label: "Open", url: at(p) } })))).toContain(at(p));
  });
});
