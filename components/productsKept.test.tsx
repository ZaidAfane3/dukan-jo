/* The products pages when the server does not keep a change, or answers less than asked: the Instagram review asks before
   what it could not keep is lost, what is done to several products counts and undoes only the ones it changed, and his own
   store never shows as empty when his products could not be read. This project tests without a page, so a page is drawn
   here by a small stand-in for React (`draw`). */
import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Outcome } from "./store/backend";
import type { Op } from "./store/ops";

/* ---------------- React, for components called by hand ---------------- */
type Cell = { v?: unknown; deps?: unknown[]; stop?: unknown };
const hand = vi.hoisted(() => ({ cells: [] as unknown[], at: 0, stale: false, effects: [] as (() => void)[] }));
vi.mock("react", async (real) => {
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
    ...(await real<object>()),
    useState,
    useMemo,
    useEffect,
    useLayoutEffect: useEffect,
    useCallback: (f: unknown, deps?: unknown[]) => useMemo(() => f, deps),
    useRef: (v: unknown) => cell(() => ({ current: v })),
    useId: () => "id",
    useContext: (c: { _currentValue: unknown }) => c._currentValue,
    useSyncExternalStore: (_listen: unknown, get: () => unknown) => get(),
  };
});
type Drawn = { type: unknown; props: Record<string, unknown> };
const kept = new Map<string, Cell[]>();
let root: ReactElement;
function walk(x: ReactNode, place: string, out: Drawn[], live: Set<string>) {
  if (Array.isArray(x)) return x.forEach((y, i) => walk(y as ReactNode, `${place}.${i}`, out, live));
  if (!isValidElement<Record<string, unknown>>(x)) return;
  const { type, props, key } = x as ReactElement<Record<string, unknown>> & { type: unknown };
  const at = `${place}/${key ?? ""}${typeof type === "function" ? type.name : typeof type === "string" ? type : ""}`;
  out.push({ type, props });
  if (typeof type !== "function") return walk(props.children as ReactNode, at, out, live);
  live.add(at);
  Object.assign(hand, { cells: kept.get(at) ?? [], at: 0 });
  kept.set(at, hand.cells as Cell[]);
  walk((type as (p: object) => ReactNode)(props), at, out, live);
}
function draw(): Drawn[] {
  for (let i = 0; i < 50; i++) {
    const out: Drawn[] = [];
    const live = new Set<string>();
    hand.stale = false;
    walk(root, "", out, live);
    /* what is no longer on the page ends */
    for (const [at, cells] of kept)
      if (!live.has(at)) {
        kept.delete(at);
        cells.forEach((c) => typeof c.stop === "function" && c.stop());
      }
    hand.effects.splice(0).forEach((f) => f());
    if (!hand.stale) return out;
  }
  throw new Error("drawn again without end");
}
const settle = async () => {
  for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0));
};
const text = (x: unknown): string => (typeof x === "string" || typeof x === "number" ? String(x) : Array.isArray(x) ? x.map(text).join("") : isValidElement<{ children?: unknown }>(x) ? text(x.props.children) : "");

/* ---------------- the store, as store/memory.ts has it ---------------- */
const mem = vi.hoisted(() => ({ slots: {} as Record<string, object>, sent: [] as { ops: Op[]; leaving?: boolean }[], answer: null as unknown, instagram: { status: 0, data: {} } as object }));
vi.mock("./store/memory", async (real) => {
  const { readKind } = await import("./store/kinds");
  const slot = (k: string) => (mem.slots[k] ??= { state: "ready", value: readKind(k as "goal", null), shown: readKind(k as "goal", null), going: null });
  return {
    ...(await real<object>()),
    useKind: slot,
    kindNow: (k: string) => (slot(k) as { value: unknown }).value,
    reload: async () => {},
    send: async (ops: Op[], o: { leaving?: boolean } = {}) => {
      mem.sent.push({ ops, leaving: o.leaving });
      return typeof mem.answer === "function" ? mem.answer() : mem.answer;
    },
  };
});
vi.mock("./Prefs", () => ({ usePrefs: () => ({ lang: "en" }) }));
vi.mock("./demoSandbox", async (real) => ({ ...(await real<object>()), signedInAs: () => "a@x.com", demoActive: () => false }));
vi.mock("./merchantApi", async (real) => ({ ...(await real<object>()), onServer: () => true, merchantCall: async () => mem.instagram }));
vi.mock("./DashboardBar", () => ({ DashboardBar: () => null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {}, replace() {}, refresh() {} }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }));
vi.mock("framer-motion", async (real) => ({ ...(await real<object>()), useReducedMotion: () => true }));
vi.mock("react-dom", async (real) => ({ ...(await real<object>()), createPortal: (x: unknown) => x }));
vi.mock("./planClient", async (real) => ({ ...(await real<object>()), usePlan: () => null }));
vi.mock("./DashModal", () => ({ DashModal: (p: { children: ReactNode; footer: ReactNode }) => [p.children, p.footer] }));
vi.mock("./InstagramHowTo", () => ({ InstagramHowTo: () => null }));
vi.mock("./InstagramReview", async (real) => ({ ...(await real<object>()), ReviewCard: () => null, ReviewEditor: () => null }));
vi.mock("./StatefulButton", async (real) => ({ ...(await real<object>()), StatefulButton: () => null }));
const undos = vi.hoisted(() => [] as { label: (l: "en") => string; undo: () => Promise<unknown> }[]);
vi.mock("./undo", async (real) => ({ ...(await real<object>()), offerUndo: (o: (typeof undos)[number]) => undos.push(o) }));

const storage = { getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 };
const win = Object.assign(new EventTarget(), { setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, localStorage: storage, sessionStorage: storage, location: new URL("https://x.test/products"), history: { replaceState() {} }, matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) });
Object.assign(globalThis, { HTMLElement: class {}, window: win, localStorage: storage, sessionStorage: storage, document: Object.assign(new EventTarget(), { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], body: { style: {} }, title: "" }) });
vi.stubGlobal("requestAnimationFrame", () => 0);
vi.stubGlobal("cancelAnimationFrame", () => {});

const { InstagramImport } = await import("./InstagramImport");
const { Products } = await import("./Products");
const { productsCopy } = await import("./productsContent");
const { cleanProduct } = await import("./records");
const { StorefrontTheme } = await import("./storefront/StorefrontTheme");
const { KindFailed, notKept } = await import("./store/words");
const { ReviewEditor } = await import("./InstagramReview");
const { DashModal } = await import("./DashModal");
const { answerLeave, leaveAsking } = await import("./leaveGuard");
const { cleanItem } = await import("./store/igDraft");

const ok: Outcome = { result: "ok", data: {} };
beforeEach(() => {
  kept.clear();
  mem.slots = {};
  mem.sent = [];
  mem.answer = ok;
  undos.length = 0;
  answerLeave(false);
});

it("a change with no answer may be kept all the same: never said that nothing was", () => {
  expect(`${notKept.en.offline} ${notKept.ar.offline}`).not.toMatch(/saved|يُحفظ/);
});

describe("the Instagram review", () => {
  const post = cleanItem({ id: "17900000000000001", urls: ["https://x.test/1.jpg"], order: [0], name: "Oud", price: "5" });
  const box = () => draw().find((x) => x.type === DashModal)?.props as { onClose: () => void } | undefined;
  const close = async () => {
    box()?.onClose();
    await settle();
  };
  /* his Save in the big editor */
  const edit = async (name: string) => {
    const save = draw().find((x) => x.type === ReviewEditor)?.props.onSave as (it: object) => Promise<boolean>;
    const said = await save({ ...post, name });
    draw();
    return said;
  };
  const names = () => mem.sent.map((s) => s.ops.map((o) => (o.put as { name: string }[]).map((x) => x.name)).flat());
  beforeEach(async () => {
    mem.instagram = { status: 200, data: { result: "ok", on: true, maxPosts: 200, connected: false } };
    mem.slots.igDraft = { state: "ready", value: [post], shown: [post], going: null };
    root = createElement(InstagramImport, { lang: "en", onShowHidden() {}, onShowImported() {} } as never);
    draw();
    await settle();
    (draw().find((x) => x.type === "button")?.props.onClick as () => void)();
    draw();
  });

  it("nothing changed: closes at once, with nothing sent", async () => {
    await close();
    expect(box()).toBeUndefined();
    expect(mem.sent).toEqual([]);
  });

  it("not kept: sent once more as he closes, asked about when that fails too, and nothing is lost if he stays", async () => {
    mem.answer = { result: "offline" };
    expect(await edit("Oud 50 ml")).toBe(false);
    await close();
    expect(leaveAsking()).not.toBeNull();
    expect(box()).toBeDefined();
    answerLeave(false);
    /* the connection is back: the next close keeps it and asks nothing */
    mem.answer = ok;
    await close();
    expect(names()).toEqual([["Oud 50 ml"], ["Oud 50 ml"], ["Oud 50 ml"]]);
    expect(leaveAsking()).toBeNull();
    expect(box()).toBeUndefined();
  });

  it("a change with no answer, put back as it was: sent again, as it may have been kept", async () => {
    mem.answer = { result: "offline" };
    await edit("Oud 50 ml");
    mem.answer = ok;
    await edit("Oud");
    expect(names()).toEqual([["Oud 50 ml"], ["Oud"]]);
    /* and once it is kept, nothing more */
    await close();
    expect(mem.sent).toHaveLength(2);
  });

  it("not kept: goes once more with the page", async () => {
    mem.answer = { result: "failed" };
    await edit("Oud 50 ml");
    win.dispatchEvent(new Event("pagehide"));
    await settle();
    expect(mem.sent.map((s) => !!s.leaving)).toEqual([false, true]);
    expect(names()[1]).toEqual(["Oud 50 ml"]);
  });

  it("no answer yet as he closes: a second press asks, and a yes closes for good", async () => {
    let answer = (_: Outcome) => {};
    mem.answer = () => new Promise<Outcome>((r) => (answer = r));
    void edit("Oud 50 ml");
    await settle();
    await close();
    expect([!!box(), leaveAsking()]).toEqual([true, null]);
    await close();
    expect(leaveAsking()).not.toBeNull();
    answerLeave(true);
    expect(box()).toBeUndefined();
    answer({ result: "offline" });
    await settle();
    expect(leaveAsking()).toBeNull();
  });
});

describe("what is done to several products at once", () => {
  const w = productsCopy.en;
  const press = async (words: string) => {
    (draw().find((x) => x.type === "button" && text(x.props.children).startsWith(words))?.props.onClick as () => void)();
    draw();
    await settle();
  };
  /* deletes all three, the server saying `outcomes` */
  const trash = async (outcomes?: Record<string, string>) => {
    const list = [1, 2, 3].map((id) => cleanProduct({ id, name: `P${id}`, price: 5, quantity: 1, categories: [] }));
    mem.slots.products = { state: "ready", value: list, shown: list, going: null };
    mem.answer = { ...ok, ...(outcomes && { outcomes }) };
    root = createElement(Products);
    await press(w.select);
    (draw().find((x) => x.type === "input" && x.props.className === "pp-ck")?.props.onChange as () => void)();
    await press(w.deleteSelected);
    await press(w.deleteYes);
    expect(mem.sent[0].ops).toEqual([{ op: "bin", kind: "products", id: "many", ids: [1, 2, 3] }]);
  };

  it("counts, and undoes, only the ones it changed", async () => {
    await trash({ 1: "already", 3: "gone" });
    expect(undos.map((u) => u.label("en"))).toEqual([w.undoBin(1)]);
    await undos[0].undo();
    expect(mem.sent[1].ops).toEqual([{ op: "unbin", kind: "products", id: "many", ids: [2] }]);
  });

  it("changed none of them: no Undo", async () => {
    await trash({ 1: "already", 2: "already", 3: "gone" });
    expect(undos).toEqual([]);
  });
});

describe("his own store, its products not read", () => {
  const says = (state: string, props: object) => {
    mem.slots.products = { state, value: [], shown: [], going: null };
    /* what it draws, not drawn further */
    let out: ReactNode = null;
    root = createElement(() => ((out = StorefrontTheme(props)), null));
    draw();
    return ((out as unknown as ReactElement<{ children?: ReactElement }>).props.children?.type as unknown) === KindFailed;
  };
  it("says so where his store shows, until they are read", () => {
    expect(says("failed", { owner: true })).toBe(true);
    kept.clear();
    expect(says("ready", { owner: true })).toBe(false);
  });
  it("not where other products are drawn", () => {
    expect(says("failed", { owner: true, products: [] })).toBe(false);
    kept.clear();
    expect(says("failed", { owner: true, sample: true })).toBe(false);
  });
});
