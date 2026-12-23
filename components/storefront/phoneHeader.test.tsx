/* A phone's header, in every look: the store's name keeps its room (smaller buttons, the language button in the side menu
   when all five are on) and is never broken in the middle of a word */
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { defaultConfig, type StorefrontConfig } from "./config";
import { PrefsProvider } from "../Prefs";
import { StorefrontTheme } from "./StorefrontTheme";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }), usePathname: () => "/s", useSearchParams: () => new URLSearchParams() }));

const looks = (["links", "pill", "button"] as const).flatMap((style) => (["start", "center", "end"] as const).flatMap((align) => [undefined, "playfair"].map((nameFont) => ({ style, align, nameFont }))));
const header = ({ style, align, nameFont }: (typeof looks)[number], more: object = {}, phone = true) => {
  const config = {
    ...defaultConfig,
    nav: { ...defaultConfig.nav, style, ...more },
    identity: { ...defaultConfig.identity, align, ...(nameFont ? { nameFont } : {}) },
    header: { ...defaultConfig.header, storeLanguage: "both", showLanguage: true },
  } as unknown as StorefrontConfig;
  const html = renderToStaticMarkup(<PrefsProvider><StorefrontTheme config={config} store={{ name: "Amman Fashion", description: "", color: "#ae72ff", phone: "" }} firstLang="en" device={phone ? "mobile" : "desktop"} skeleton /></PrefsProvider>);
  return /<header[\s\S]*?<\/header>/.exec(html)?.[0] ?? "";
};
const nameClass = (html: string) => /<span[^>]*class="([^"]*)"[^>]*title="Amman Fashion"/.exec(html)?.[1] ?? "";

it("all five buttons on: no language button in the row, and the name on two whole lines", () => {
  for (const l of looks) {
    const html = header(l);
    expect(html, JSON.stringify(l)).not.toContain("التبديل إلى العربية");
    expect(nameClass(html), JSON.stringify(l)).toContain("line-clamp-2");
    expect(nameClass(html), JSON.stringify(l)).toContain("[overflow-wrap:normal]");
    expect(nameClass(html)).not.toContain("break-words");
  }
});
it("a computer's header keeps the language button", () => {
  for (const l of looks) expect(header(l, {}, false)).toContain("التبديل إلى العربية");
});
it("the name on a line of its own leaves the buttons as they were", () => {
  expect(header({ style: "links", align: "start", nameFont: undefined }, { place: "start" })).toContain("التبديل إلى العربية");
});
it("a wide logo with the name hidden gives way too, so it never lies over the buttons", () => {
  for (const style of ["links", "pill", "button"] as const) {
    const config = { ...defaultConfig, nav: { ...defaultConfig.nav, style }, identity: { ...defaultConfig.identity, showLogo: true, showName: false, logoSize: 120, logo: { ...defaultConfig.identity.logo, kind: "image", image: "/wide.png" } } } as unknown as StorefrontConfig;
    const html = renderToStaticMarkup(<PrefsProvider><StorefrontTheme config={config} store={{ name: "Amman Fashion", description: "", color: "#ae72ff", phone: "" }} firstLang="en" device="mobile" skeleton /></PrefsProvider>);
    const box = /<span class="([^"]*)"[^>]*><img[^>]*wide/.exec(html)?.[1] ?? "";
    expect(box, style).toContain("min-w-0");
    expect(box, style).not.toContain("shrink-0");
  }
});
it("the merchant's preview has the customers' buttons: the account one, and the language in the side menu", () => {
  const config = { ...defaultConfig, header: { ...defaultConfig.header, storeLanguage: "both", showLanguage: true } } as unknown as StorefrontConfig;
  const html = renderToStaticMarkup(<PrefsProvider><StorefrontTheme addressed config={config} store={{ name: "Amman Fashion", description: "", color: "#ae72ff", phone: "" }} firstLang="en" device="mobile" /></PrefsProvider>);
  const head = /<header[\s\S]*?<\/header>/.exec(html)?.[0] ?? "";
  expect(head).toContain("data-account-button");
  expect(head).not.toContain("التبديل إلى العربية");
});
