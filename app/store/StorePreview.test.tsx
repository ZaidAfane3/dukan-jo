/* Which stores this page shows are made up: an order placed in one stays on the page (Cart.tsx MadeUpStore). */
import type { ReactElement } from "react";
import { expect, it, vi } from "vitest";

/* the page is called by hand: its state is kept here, and its effects run at once */
const hand = vi.hoisted(() => ({ at: 0, cells: [] as unknown[], drawn: null as unknown, staff: false }));
vi.mock("react", async (real) => {
  const cell = (first: unknown) => {
    const i = hand.at++;
    if (!(i in hand.cells)) hand.cells[i] = typeof first === "function" ? first() : first;
    return i;
  };
  const useEffect = (f: () => void) => void f();
  return {
    ...(await real<object>()),
    useState: (first: unknown) => {
      const i = cell(first);
      return [hand.cells[i], (v: unknown) => void (hand.cells[i] = v)];
    },
    useRef: (v: unknown) => hand.cells[cell({ current: v })],
    useMemo: (f: () => unknown) => f(),
    useEffect: () => {},
    useLayoutEffect: useEffect,
  };
});
vi.mock("@/components/Prefs", () => ({ usePrefs: () => ({ lang: "en" }) }));
vi.mock("@/components/catalog", () => ({ useCatalog: () => [] }));
vi.mock("@/components/platformPublic", async (real) => ({ ...(await real<object>()), usePublicSettings: () => ({ store_english: { on: true } }) }));
vi.mock("@/components/store/memory", async (real) => ({ ...(await real<object>()), useKind: (k: "setup") => ((value) => ({ state: "ready", value, shown: value, going: null }))(readKind(k, null)) }));
vi.mock("@/components/storefront/designNow", async (real) => ({ ...(await real<object>()), designFromOpener: () => hand.drawn, inDesignerFrame: () => false }));
vi.mock("@/components/staffStore", () => ({ staffStorePage: () => hand.staff }));
const { readKind } = await import("@/components/store/kinds");
const { defaultConfig } = await import("@/components/storefront/config");
const { MadeUpStore } = await import("@/components/storefront/Cart");
const { StorePreview } = await import("./StorePreview");

function madeUp(address: string, o: { preview?: boolean; drawn?: object; staff?: boolean } = {}): boolean {
  vi.stubGlobal("window", { location: new URL(address, "https://x.test") });
  Object.assign(hand, { cells: [], drawn: o.drawn ?? null, staff: o.staff ?? false });
  let page: unknown;
  for (let i = 0; i < 2; i++) {
    hand.at = 0;
    page = StorePreview({ preview: o.preview });
  }
  const find = (x: unknown): ReactElement<{ value: boolean }> | undefined => {
    if (Array.isArray(x)) return x.map(find).find(Boolean);
    if (!x || typeof x !== "object" || !("props" in x)) return undefined;
    const e = x as ReactElement<{ value: boolean; children?: unknown }>;
    return (e.type as unknown) === MadeUpStore.Provider ? e : find(e.props.children);
  };
  return find(page)!.props.value;
}

it("a ready theme's store, the sample store and staff's designs are made up", () => {
  expect(madeUp("/store?theme=mada")).toBe(true);
  expect(madeUp("/store?demo=1")).toBe(true);
  expect(madeUp("/store?original=1", { staff: true })).toBe(true);
  expect(madeUp("/store?starter=1", { staff: true, drawn: { config: defaultConfig, store: {}, sample: false } })).toBe(true);
});
it("his own is not, nor the one the designer handed over with samples in it", () => {
  expect(madeUp("/store")).toBe(false);
  expect(madeUp("/preview", { preview: true })).toBe(false);
  expect(madeUp("/preview", { preview: true, drawn: { config: defaultConfig, store: {}, sample: true } })).toBe(false);
});
