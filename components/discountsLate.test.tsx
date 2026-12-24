/* The discounts on a page already open when an answer or the list comes late: the form of a new one the server kept though
   its answer was lost, a delete on its way, and the dashboard's search. */
import type { ReactElement, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Coupon } from "./records";
import type { Outcome } from "./store/backend";

/* a component called by hand: its state, memos and effects are kept here, by their order */
const hand = vi.hoisted(() => {
  type Cell = { value?: unknown; deps?: unknown[] };
  const h = { cells: [] as Cell[], at: 0, late: [] as (() => void)[] };
  const next = () => (h.cells[h.at] ??= {}) && h.cells[h.at++];
  const other = (cell: Cell, deps?: unknown[]) => !deps || !cell.deps || deps.some((d, i) => !Object.is(d, cell.deps?.[i]));
  const memo = (make: () => unknown, deps?: unknown[]) => {
    const cell = next();
    if (other(cell, deps)) Object.assign(cell, { value: make(), deps });
    return cell.value;
  };
  const effect = (f: () => void, deps?: unknown[]) => {
    const cell = next();
    if (other(cell, deps)) h.late.push(f);
    cell.deps = deps;
  };
  const state = (first: unknown) => {
    const cell = next();
    if (!("value" in cell)) cell.value = typeof first === "function" ? first() : first;
    return [cell.value, (v: unknown) => void (cell.value = typeof v === "function" ? v(cell.value) : v)];
  };
  return Object.assign(h, {
    hooks: { useState: state, useRef: (first: unknown) => memo(() => ({ current: first }), []), useMemo: memo, useCallback: (f: unknown, deps: unknown[]) => memo(() => f, deps), useEffect: effect, useLayoutEffect: effect, useContext: () => ({}), useSyncExternalStore: (_: unknown, now: () => unknown) => now() },
  });
});
vi.mock("react", async (real) => ({ ...(await real<object>()), ...hand.hooks }));
const kept = vi.hoisted(() => ({ slot: {} as object, removing: null as Promise<unknown> | null, setting: [] as unknown[], undos: [] as { undo: () => Promise<unknown> }[] }));
vi.mock("./store/memory", async (real) => ({ ...(await real<object>()), useKind: () => kept.slot, reload: async () => {}, removeItem: () => kept.removing, setItem: async () => kept.setting.shift() }));
vi.mock("./undo", async (real) => ({ ...(await real<object>()), offerUndo: (o: { undo: () => Promise<unknown> }) => kept.undos.push(o) }));
vi.mock("./Prefs", () => ({ usePrefs: () => ({ lang: "en" }) }));
vi.mock("./platformPublic", async (real) => ({ ...(await real<object>()), usePublicSettings: () => ({ dukkan_ship: { price: 0 } }) }));
vi.mock("./planClient", async (real) => ({ ...(await real<object>()), usePlan: () => null }));
vi.mock("./searchSources", async (real) => ({ ...(await real<object>()), useStoreOrders: () => ({ status: "ready", orders: [], numbers: {} }), loadStoreOrders: () => {}, readInfoPages: () => [], readCategories: () => [] }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }) }));
vi.mock("framer-motion", async (real) => ({ ...(await real<object>()), useMotionValue: () => ({ set: () => {} }), useReducedMotion: () => true }));
vi.stubGlobal("window", Object.assign(new EventTarget(), { location: new URL("https://x.test/marketing/discounts"), history: { replaceState: () => {} }, scrollTo: () => {}, setTimeout, clearTimeout, matchMedia: () => Object.assign(new EventTarget(), { matches: true }) }));
vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible", querySelector: () => null }));
vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
vi.stubGlobal("requestAnimationFrame", () => 0);

const { Discounts } = await import("./DiscountsPage");
const { discountWords } = await import("./discountsContent");
const { NOTE } = await import("./session");
const { GlobalSearch } = await import("./GlobalSearch");
const w = discountWords.en;

type El = ReactElement<Record<string, unknown> & { children?: ReactNode }>;
const all = (x: unknown): El[] => (Array.isArray(x) ? x.flatMap(all) : x && typeof x === "object" && "props" in x ? [x as El, ...all((x as El).props.children)] : []);
const words = (x: unknown): string => (typeof x === "string" || typeof x === "number" ? String(x) : Array.isArray(x) ? x.map(words).join("") : x && typeof x === "object" && "props" in x ? words((x as El).props.children) : "");
/* draws it, then does its effects */
const draw = (f: () => unknown, cells: typeof hand.cells): El[] => {
  Object.assign(hand, { cells, at: 0, late: [] });
  const out = all(f());
  hand.late.forEach((e) => e());
  return out;
};
const settle = () => new Promise((r) => setTimeout(r, 0));
const one = (id: string, code: string): Coupon => ({ id, type: 0, dtype: "order", name: "", code, kind: "percent", value: 10, minOrder: 0, start: "", end: "", limit: 0, validDays: 0, used: 0, active: true, description: "" });
const has = (...value: Coupon[]) => (kept.slot = { state: "ready", value, shown: value, going: null });

type Form = { key: string | null; type: (p: object) => unknown; props: { initial: object; list: Coupon[]; onSave: unknown; onDelete: (c: Coupon) => Promise<Outcome>; onClose: () => void } };
const page: typeof hand.cells = [];
const formOf = (els: El[]) => els.find((e) => "onDelete" in e.props) as unknown as Form;
const open = (c: Coupon): Form => {
  const list = draw(() => Discounts(), page).find((e) => "onOpen" in e.props);
  (list?.props.onOpen as (c: Coupon) => void)(c);
  return formOf(draw(() => Discounts(), page));
};
beforeEach(() => void (page.length = 0));

describe("the Discounts page", () => {
  it("a new one the server kept, its answer lost: his Save goes again though the list has it already", async () => {
    has(one("a", "WINTER"));
    const form = open(one("a", "WINTER"));
    const sent: [Coupon, Coupon | null, string][] = [];
    const cells: typeof hand.cells = [];
    /* a new form, as the type window opens it */
    const initial = { ...form.props.initial, id: null, base: null, code: "EID10" };
    const at = (list: Coupon[]) => draw(() => form.type({ ...form.props, initial, list, onSave: async (...a: [Coupon, Coupon | null, string]) => (sent.push(a), { result: "offline" }) }), cells);
    const press = async (list: Coupon[]) => {
      (at(list).find((e) => "successText" in e.props)?.props.onClick as () => void)();
      await settle();
    };
    await press([one("a", "WINTER")]);
    expect(sent).toHaveLength(1);
    const id = sent[0][2];
    await press([one(id, "EID10"), one("a", "WINTER")]);
    expect(sent).toHaveLength(2);
    expect(sent[1]).toEqual(sent[0]);
    /* another one's code is still refused */
    await press([one(id, "EID10"), one("b", "EID10")]);
    expect(sent).toHaveLength(2);
    expect(cells.some((c) => (c.value as { code?: string } | null)?.code === w.errDup)).toBe(true);
  });

  it("a delete on its way: its form stays until the answer, so the answer never closes another one", async () => {
    has(one("a", "EIDSALE"), one("b", "WINTER"));
    const form = open(one("a", "EIDSALE"));
    let answer = (_: Outcome) => {};
    kept.removing = new Promise<Outcome>((r) => (answer = r));
    let closed = 0;
    const cells: typeof hand.cells = [];
    const at = () => draw(() => form.type({ ...form.props, onClose: () => void closed++ }), cells);
    const press = (find: (e: El) => boolean) => (at().find(find)?.props.onClick as () => void)();
    const back = (e: El) => e.props["aria-label"] === w.back;
    press((e) => e.type === "button" && words(e) === w.del);
    press(back);
    expect(closed).toBe(0);
    answer({ result: "offline" });
    await settle();
    /* not deleted: said, and he can go */
    expect(at().some((e) => e.props.role === "alert")).toBe(true);
    press(back);
    expect(closed).toBe(1);
  });

  it("switched off, then Undo while his plan has no next-order code: never said to be undone, and the plan's note comes after it", async () => {
    has(one("a", "BACK"));
    const list = draw(() => Discounts(), page).find((e) => "onToggle" in e.props);
    const held: Outcome = { result: "ok", data: { planHeld: "nextOrder" } };
    kept.setting = [{ result: "ok", data: {} }, held];
    await (list?.props.onToggle as (c: Coupon) => Promise<void>)(one("a", "BACK"));
    const said: unknown[] = [];
    window.addEventListener(NOTE, (e) => said.push((e as CustomEvent).detail.what));
    expect(await kept.undos[0].undo()).toBe("refused");
    expect(said).toEqual([]);
    await settle();
    expect(said).toEqual(["plan-next"]);
  });
});

describe("the dashboard's search", () => {
  it("finds a discount of a list that came after he typed, and never says there are none before", () => {
    const cells: typeof hand.cells = [];
    const at = () => draw(() => GlobalSearch(), cells);
    const input = () => at().find((e) => e.type === "input")?.props as { onFocus: () => void; onChange: (e: object) => void };
    kept.slot = { state: "loading", value: [], shown: [], going: null };
    input().onFocus();
    input().onChange({ target: { value: "eidsale" } });
    expect(words(at()[0])).toContain("Searching…");
    expect(words(at()[0])).not.toContain("No results");
    has(one("a", "EIDSALE"));
    expect(words(at()[0])).toContain("EIDSALE");
    has(one("b", "WINTER"));
    expect(words(at()[0])).toContain("No results");
  });
});
