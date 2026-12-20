/* The website's phone menu sheet, as the server sends it (r1 PR #47): closed, it is not a modal pop-up, so the one
   pop-up scroll lock (app/globals.css html:has([aria-modal="true"]...)) does not stop the page from scrolling before
   the page's code has run, or when it never runs. */
import { describe, expect, it, vi } from "vitest";
vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }), useSearchParams: () => new URLSearchParams() }));
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { PrefsProvider } from "@/components/Prefs";
import { Nav } from "./Nav";

describe("website menu sheet in the server markup", () => {
  it("is not aria-modal while closed", () => {
    const html = renderToString(createElement(PrefsProvider, null, createElement(Nav)));
    const sheet = html.match(/<div[^>]*id="sheet"[^>]*>/)?.[0] ?? "";
    expect(sheet).toContain('role="dialog"');
    expect(sheet).not.toContain("aria-modal");
  });
});
