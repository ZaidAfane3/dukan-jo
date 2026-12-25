/* My themes' "Customize", pressed on the page: the theme in use opens in the designer as it is, and another one asks and
   can be undone as "Use this theme" does. His store is the real one (a guest's, kept in this browser). This project tests
   without a page, so the page is drawn here by a small stand-in for React (`draw`). */
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { guestStore } from "./guestFixture";
import type { UndoOffer } from "./undo";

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
    hand.effects.push(() => void run());
  };
  return { ...(await real<object>()), useState, useMemo, useEffect, useLayoutEffect: useEffect, useCallback: (f: unknown, deps?: unknown[]) => useMemo(() => f, deps), useRef: (v: unknown) => cell(() => ({ current: v })), useId: () => "id", useContext: (c: { _currentValue: unknown }) => c._currentValue, useSyncExternalStore: (_: unknown, get: () => unknown) => get() };
});
vi.mock("./Prefs", () => ({ usePrefs: () => ({ lang: "en" }) }));
vi.mock("./DashboardBar", () => ({ DashboardBar: () => null }));
vi.mock("./ThemePreview", () => ({ ThemePreview: () => null }));
vi.mock("./ThemePopup", () => ({ PreviewEye: () => null, PreviewWindow: () => null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {} }) }));
vi.mock("framer-motion", async (real) => ({ ...(await real<object>()), useReducedMotion: () => true }));
const undos = vi.hoisted(() => [] as UndoOffer[]);
vi.mock("./undo", async (real) => ({ ...(await real<object>()), offerUndo: (o: UndoOffer) => undos.push(o) }));

const kept = new Map<string, string>();
const storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k), key: () => null, length: 0 };
/* the tabs the page opened */
const tabs: { location: { href: string }; close: () => void }[] = [];
const open = () => {
  const tab = { location: { href: "" }, close() {} };
  tabs.push(tab);
  return tab;
};
Object.assign(globalThis, { localStorage: storage, sessionStorage: storage, document: Object.assign(new EventTarget(), { visibilityState: "visible", getElementById: () => null, title: "" }), window: Object.assign(new EventTarget(), { localStorage: storage, sessionStorage: storage, location: new URL("https://x.test/themes/mine"), open, setTimeout: () => 0 }) });

const { MyThemes } = await import("./MyThemes");
const { themeWords } = await import("./themesContent");
const { lammaTheme, ...t } = await import("./themes").then((m) => ({ ...m, lammaTheme: m.findTheme("lamma")! }));
const { reload } = await import("./store/memory");
const { defaultConfig } = await import("./storefront/config");
const { DESIGNER_PATH } = await import("./designerPath");
const w = themeWords.en.mine;

type Drawn = { type: unknown; key: string | null; props: Record<string, unknown> };
const cells: unknown[] = [];
function walk(x: ReactNode, out: Drawn[]): void {
  if (Array.isArray(x)) return x.forEach((y) => walk(y as ReactNode, out));
  if (!isValidElement<Record<string, unknown>>(x)) return;
  out.push({ type: x.type, key: x.key, props: x.props });
  walk(x.props.children as ReactNode, out);
}
const draw = (): Drawn[] => {
  for (let i = 0; i < 50; i++) {
    Object.assign(hand, { cells, at: 0, stale: false });
    const page = (MyThemes as () => ReactElement)();
    hand.effects.splice(0).forEach((f) => f());
    const out: Drawn[] = [];
    walk(page, out);
    if (!hand.stale) return out;
  }
  throw new Error("drawn again without end");
};
const settle = async () => {
  for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0));
};
const card = (id: string): Drawn[] => {
  const out: Drawn[] = [];
  walk(draw().find((x) => x.key === id)!.props.children as ReactNode, out);
  return out;
};
const says = (id: string, words: string) => card(id).some((x) => x.props.children === words);
const press = async (id: string, words: string) => {
  (card(id).find((x) => x.type === "button" && x.props.children === words)!.props.onClick as () => void)();
  await settle();
};

const KINDS = ["themes", "design", "draft", "pages", "setup"] as const;
const his = { ...defaultConfig, sections: [{ id: "faq-his", type: "faq", visible: true, settings: { title: { en: "Mine", ar: "لي" }, items: [] } }] };
/* his live store, with a design he made in the designer */
const start = async (themes?: object) => {
  guestStore().set("seen-storefront", JSON.stringify(his));
  if (themes) guestStore().set("seen-themes", JSON.stringify(themes));
  await reload([...KINDS]);
  draw();
  await settle();
};
const live = () => (JSON.parse(guestStore().get("seen-storefront")!) as typeof defaultConfig).sections.map((s) => s.type);
const active = () => t.loadThemeState().active;

beforeEach(async () => {
  kept.clear();
  cells.length = undos.length = tabs.length = 0;
});

it.each([["none picked", undefined], ["one that is gone", { active: "mine-gone", custom: [], owned: [] }], ["a theme Bastah has no more", { active: "winter", custom: [], owned: [] }]])("Customize on the default theme while it is in use (%s): the designer opens on his design, nothing changes", async (_, themes) => {
  await start(themes);
  expect(says(t.DEFAULT_THEME_ID, w.inUse)).toBe(true);
  await press(t.DEFAULT_THEME_ID, w.customize);
  expect(live()).toEqual(["faq"]);
  expect([undos.length, tabs.map((x) => x.location.href)]).toEqual([0, [DESIGNER_PATH]]);
});

it("Customize on a theme not in use: asks as Use does, then the designer opens on it, and Undo puts his design back", async () => {
  await start();
  await press("mada", w.customize);
  expect([says("mada", w.customizeAsk), live(), tabs.length]).toEqual([true, ["faq"], 0]);
  await press("mada", w.cancel);
  expect([says("mada", w.customizeAsk), live()]).toEqual([false, ["faq"]]);
  await press("mada", w.customize);
  await press("mada", w.customizeYes);
  expect(live()).not.toContain("faq");
  expect([active(), says("mada", w.customizeAsk), tabs.map((x) => x.location.href)]).toEqual(["mada", false, [DESIGNER_PATH]]);
  expect(undos.map((u) => u.label("en"))).toEqual([`Theme in use: ${t.madaTheme.name.en}`]);
  expect(await undos[0].undo()).toBe(true);
  expect([live(), active()]).toEqual([["faq"], ""]);
});

it("Customize on the bought theme in use, changed since: it opens as it is, and the store and My themes stay the same", async () => {
  await start({ active: "lamma", custom: [], owned: [{ id: "lamma", at: 1, paid: 1 }] });
  await press("lamma", w.customize);
  expect([says("lamma", w.customizeAsk), live(), tabs.map((x) => x.location.href)]).toEqual([false, ["faq"], [DESIGNER_PATH]]);
  expect([active(), t.loadThemeState().custom, undos.length]).toEqual(["lamma", [], 0]);
  /* another theme used: his design is kept as his copy of this one, and Customize on its card brings it back */
  await press("mada", w.use);
  await press("mada", w.applyYes);
  const copy = t.customizedCopy(lammaTheme.id)!;
  expect(copy.look.sections.map((s) => s.type)).toEqual(["faq"]);
  await press("lamma", w.customize);
  await press("lamma", w.customizeYes);
  expect([active(), live(), t.loadThemeState().custom.length, tabs.length]).toEqual([copy.id, ["faq"], 1, 2]);
});
