/* A page opened whole is drawn in Arabic until the visitor's language is read (Prefs.tsx). What is written once, for him to
   keep, waits for it: the ticket a plan button writes, and the copy of a theme named for him. This project tests without a
   page, so a page is drawn here by a small stand-in for React (`draw`), with the real PrefsProvider. */
import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

/* ---------------- React, for components called by hand ---------------- */
type Cell = { v?: unknown; deps?: unknown[]; stop?: unknown };
const hand = vi.hoisted(() => ({ cells: [] as unknown[], at: 0, stale: false, later: 0, effects: [] as (() => void)[] }));
vi.mock("react", async (real) => {
  const react = await real<typeof import("react")>();
  const cell = (first: () => object) => (hand.cells[hand.at++] ??= first()) as Cell;
  const same = (a?: unknown[], b?: unknown[]) => !!a && !!b && a.every((x, i) => Object.is(x, b[i]));
  const useState = (first: unknown) => {
    const c = cell(() => ({ v: typeof first === "function" ? (first as () => unknown)() : first }));
    return [c.v, (to: unknown) => {
      const v = typeof to === "function" ? (to as (x: unknown) => unknown)(c.v) : to;
      if (Object.is(v, c.v)) return;
      c.v = v;
      hand.stale = true;
    }];
  };
  const useMemo = (make: () => unknown, deps?: unknown[]) => {
    const c = cell(() => ({}));
    if (!same(c.deps, deps)) Object.assign(c, { v: make(), deps });
    return c.v;
  };
  const useEffect = (run: () => unknown, deps?: unknown[]) => {
    const c = cell(() => ({}));
    if (same(c.deps, deps)) return;
    c.deps = deps;
    hand.effects.push(() => {
      if (typeof c.stop === "function") c.stop();
      c.stop = run();
    });
  };
  return {
    ...react,
    useState,
    useMemo,
    useEffect,
    useLayoutEffect: useEffect,
    useCallback: (f: unknown, deps?: unknown[]) => useMemo(() => f, deps),
    useRef: (v: unknown) => cell(() => ({ current: v })),
    useId: () => "id",
    useContext: (c: { given?: unknown; _currentValue: unknown }) => c.given ?? c._currentValue,
    startTransition: (run: () => void) => (hand.later++, run()),
    useSyncExternalStore: (_listen: unknown, get: () => unknown) => get(),
  };
});
/* what a page draws, with each component's state kept by its place */
type Drawn = { type: unknown; props: Record<string, unknown> };
type Page = { all: Drawn[]; text: string };
const kept = new Map<string, unknown[]>();
let root: ReactElement;
function walk(x: ReactNode, place: string, out: Page) {
  if (typeof x === "string" || typeof x === "number") return void (out.text += `${x} `);
  if (Array.isArray(x)) return x.forEach((y, i) => walk(y as ReactNode, `${place}.${i}`, out));
  if (!isValidElement<Record<string, unknown>>(x)) return;
  const { type, props, key } = x as ReactElement<Record<string, unknown>> & { type: unknown };
  const at = `${place}/${key ?? ""}${typeof type === "function" ? type.name : typeof type === "string" ? type : ""}`;
  if (typeof type !== "function") {
    const c = type as { $$typeof?: symbol; given?: unknown };
    if (type && typeof type === "object" && "value" in props) c.given = props.value;
    out.all.push({ type, props });
    return walk(props.children as ReactNode, at, out);
  }
  out.all.push({ type, props });
  Object.assign(hand, { cells: kept.get(at) ?? [], at: 0 });
  kept.set(at, hand.cells);
  walk((type as (p: object) => ReactNode)(props), at, out);
}
function draw(): Page {
  for (let i = 0; i < 50; i++) {
    const page = { all: [], text: "" };
    hand.stale = false;
    walk(root, "", page);
    hand.effects.splice(0).forEach((f) => f());
    if (!hand.stale) return page;
  }
  throw new Error("drawn again without end");
}

/* ---------------- the browser: a page just opened, by a merchant who chose English ---------------- */
const left = vi.hoisted(() => vi.fn(async (_lang: string) => null));
vi.mock("./themes", async (real) => ({ ...(await real<object>()), leaveUnboughtTheme: left }));
/* a drawer draws in its place */
vi.mock("react-dom", async (real) => ({ ...(await real<object>()), createPortal: (x: ReactNode) => x }));
vi.mock("./DashboardBar", () => ({ DashboardBar: () => null }));
vi.mock("./FileDrop", () => ({ FileDrop: () => null }));
const location = new URL("https://x.test/support?plan=growth&about=start");
const replaceState = vi.fn((_s: unknown, _t: string, to: string) => void (location.href = new URL(to, location.href).href));
const storage = (kept: Record<string, string>) => ({ getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => void (kept[k] = v), removeItem: (k: string) => void delete kept[k], key: () => null, length: 0 });
const [localStorage, sessionStorage] = [storage({ "seen-lang": "en" }), storage({})];
const win = Object.assign(new EventTarget(), { location, localStorage, sessionStorage, history: { state: null, replaceState }, setTimeout, clearTimeout, matchMedia: () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }) });
const doc = Object.assign(new EventTarget(), { documentElement: { lang: "", dir: "", dataset: {} }, body: {}, cookie: "", visibilityState: "visible", querySelector: () => null, querySelectorAll: () => [] });
Object.assign(globalThis, { window: win, document: doc, localStorage, sessionStorage, location });
Object.assign(globalThis, { requestAnimationFrame: () => 0, cancelAnimationFrame: () => {} });
vi.stubGlobal("fetch", async () => new Response("{}"));

const { PrefsProvider } = await import("./Prefs");
const { Support } = await import("./Support");
const { ThemeAccessNotice } = await import("./ThemeAccessNotice");

beforeEach(() => kept.clear());

describe("a page opened whole by a merchant who chose English", () => {
  it("writes the plan's ticket in English, and takes it off the address", () => {
    root = createElement(PrefsProvider, null, createElement(Support));
    const page = draw();
    const written = page.all.flatMap((x) => (x.type === "input" || x.type === "textarea" ? [x.props.value] : []));
    expect(written).toContain("Choose the Growth plan");
    expect(written).toContain("I want the Growth plan for my store. How do I subscribe?");
    expect(location.search).toBe("");
  });
  it("asks once for the free theme's words and his copy's name in English", () => {
    root = createElement(PrefsProvider, null, createElement(ThemeAccessNotice));
    draw();
    expect(left.mock.calls).toEqual([["en"]]);
  });
  /* told at once, React takes a page in view off again until the rest of its code comes */
  it("says the language is read without taking a page in view off, and at once for a hidden one", () => {
    const opened = (dataset: Record<string, string>) => {
      Object.assign(document.documentElement, { dataset });
      hand.later = 0;
      kept.clear();
      root = createElement(PrefsProvider, null, null);
      draw();
      return [hand.later, document.documentElement.dataset.boot];
    };
    expect([opened({}), opened({ boot: "1" })]).toEqual([[1, undefined], [0, undefined]]);
  });
});
