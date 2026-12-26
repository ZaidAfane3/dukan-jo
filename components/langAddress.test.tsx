/* The language he chooses wins over the one the address names (?lang=): a reload used to open the address's language
   again (review round 3, 23 Dec 2026). Runs setLang in Node, with a small stand-in for the browser. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { PrefsProvider, usePrefs } from "./Prefs";

type SetLang = ReturnType<typeof usePrefs>["setLang"];

function choose(search: string, options?: Parameters<SetLang>[1]) {
  let set: SetLang | undefined;
  function Grab() {
    set = usePrefs().setLang;
    return null;
  }
  renderToString(createElement(PrefsProvider, null, createElement(Grab)));
  const href = `https://bastah.co/privacy${search}`;
  const replaceState = vi.fn();
  const state = { __NA: true };
  const store = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  const location = new URL(href);
  vi.stubGlobal("location", location);
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}")));
  vi.stubGlobal("document", { documentElement: { lang: "", dir: "", dataset: {} }, querySelectorAll: () => [], cookie: "" });
  vi.stubGlobal("window", { location, localStorage: store, history: { state, replaceState }, matchMedia: () => ({ matches: true }), innerWidth: 390 });
  set!("ar", options);
  return { replaceState, state };
}

afterEach(() => vi.unstubAllGlobals());

describe("a chosen language and ?lang=", () => {
  it("takes ?lang= away, and keeps the other parameters, the hash and Next's history state", () => {
    const { replaceState, state } = choose("?a=1&lang=en&b=2#top");
    expect(replaceState).toHaveBeenCalledExactlyOnceWith(state, "", "/privacy?a=1&b=2#top");
  });
  it("leaves an address without it alone", () => {
    expect(choose("?a=1").replaceState).not.toHaveBeenCalled();
  });
  it("a quiet switch keeps the address", () => {
    expect(choose("?lang=en", { quiet: true }).replaceState).not.toHaveBeenCalled();
  });
});
