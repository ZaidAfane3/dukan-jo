/* A language chosen in this tab wins over an older address that names another one (?lang=) on Back and on a reload; a
   link opened after it still opens in its own language. Runs the script of the page's head as the browser does. */
import { describe, expect, it, vi } from "vitest";
import { LANG_TAB, langAddressScript } from "./langAddress";

function load(search: string, type: string, chose: string | null) {
  const kept = new Map(chose ? [[LANG_TAB, chose]] : []);
  const replaceState = vi.fn();
  const state = { __NA: true };
  new Function("sessionStorage", "location", "performance", "history", langAddressScript)(
    { getItem: (k: string) => kept.get(k) ?? null, removeItem: (k: string) => kept.delete(k) },
    new URL(`https://bastah.co/privacy${search}`),
    { getEntriesByType: () => [{ type }] },
    { state, replaceState },
  );
  return { address: replaceState.mock.calls[0]?.[2] ?? null, kept: kept.get(LANG_TAB) ?? null, state: replaceState.mock.calls[0]?.[0] === state };
}

describe("an older ?lang= after a choice in this tab", () => {
  it.each(["back_forward", "reload"])("%s: the address loses it, the rest stays", (type) => {
    expect(load("?a=1&lang=en#top", type, "ar")).toEqual({ address: "/privacy?a=1#top", kept: "ar", state: true });
  });
  it("a link opened later opens in its language, and reloads in it", () => {
    expect(load("?lang=en", "navigate", "ar")).toEqual({ address: null, kept: null, state: false });
    expect(load("?lang=en", "reload", null).address).toBeNull();
  });
  it("the same language, or no choice in this tab: nothing changes", () => {
    expect(load("?lang=ar", "back_forward", "ar")).toMatchObject({ address: null, kept: "ar" });
    expect(load("?lang=en", "back_forward", null).address).toBeNull();
  });
});
