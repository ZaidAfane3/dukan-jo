/* The forms that change the store's setup (Delivery, the Store link page, the setup's own steps, the Wallet's switches):
   what was typed stays when a change is not kept, and why is said; two presses send one change; an Undo sends the change
   back. And what only reads the setup draws it again when it comes after the first draw. This project tests
   without a page, so a page is drawn here by a small stand-in for React (`draw`). */
import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Outcome } from "./store/backend";
import type { SetupValue } from "./store/setup";

/* ---------------- React, for components called by hand ---------------- */
type Cell = { v?: unknown; deps?: unknown[]; stop?: unknown };
const hand = vi.hoisted(() => ({ cells: [] as unknown[], at: 0, stale: false, effects: [] as (() => void)[] }));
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
const settle = async () => {
  for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0));
};
const byId = (id: string) => draw().all.find((x) => x.type === "input" && x.props.id === id)!.props as { value: string; onChange: (e: unknown) => void };
const type = (id: string, value: string) => byId(id).onChange({ target: { value } });

/* ---------------- the setup, as store/memory.ts has it ---------------- */
const mem = vi.hoisted(() => ({ slot: {} as Record<string, unknown>, calls: [] as { kind?: string; ops: { op: string }[]; was?: object; now?: object }[], answer: null as unknown, pause: { on: false, ready: false }, design: { config: null } as object | null, others: new Map<string, unknown>(), late: [] as string[], lost: [] as object[], server: null as null | ((path: string) => object) }));
type Answer = Outcome | (() => Outcome | Promise<Outcome>);
const ok: Outcome = { result: "ok", data: {} };
vi.mock("./store/memory", async (real) => {
  const answered = async (keep: () => void) => {
    const a = mem.answer as Answer;
    const r = typeof a === "function" ? await a() : a;
    if (r.result === "ok") keep();
    return r;
  };
  const put = (value: object) => (mem.slot = { ...mem.slot, value, shown: value });
  /* the kinds these forms only read: the same value at each reading */
  const other = (k: string) => {
    if (k === "pause") return mem.pause;
    if (k === "design") return mem.design;
    if (!mem.others.has(k)) mem.others.set(k, readKind(k as "draft", null));
    return mem.others.get(k);
  };
  /* one object until its value changes, as memory.ts gives it */
  const slots = new Map<string, { value: unknown }>();
  const slotOf = (k: string) => {
    const read = (k !== "design" || !!mem.design) && !mem.late.includes(k);
    const value = read ? other(k) : unread;
    if (slots.get(k)?.value !== value) slots.set(k, { state: read ? "ready" : "loading", value, shown: value, going: null } as { value: unknown });
    return slots.get(k);
  };
  const unread = { config: null };
  const send = (ops: { op: string; slug: string }[]) => {
    mem.calls.push({ ops });
    return answered(() => put({ ...(mem.slot.value as object), slug: ops[0].slug }));
  };
  return {
    ...(await real<object>()),
    useKind: (k: string) => (k === "setup" ? mem.slot : slotOf(k)),
    kindNow: (k: string) => (k === "setup" ? (mem.slot.state === "ready" ? mem.slot.value : null) : other(k)),
    reload: async () => {},
    ready: async () => mem.slot.state === "ready",
    change: (kind: string, was: Record<string, unknown>, now: Record<string, unknown>, o: { also?: { op: string }[] } = {}) => {
      const { changed } = appliers;
      const diff = changed(kind as "setup", was as never, now as never);
      mem.calls.push({ kind, ops: o.also ?? [], was: diff?.was, now: diff?.set });
      return answered(() => put({ ...(mem.slot.value as object), ...diff?.set }));
    },
    /* one that had no answer was done all the same: other words go on from it, and a plain send forgets it */
    send: (ops: Parameters<typeof send>[0]) => {
      mem.lost = [];
      return send(ops);
    },
    sendOnLast: async (_kind: string, _id: string, make: (did: never[]) => { op: string; slug: string }) => {
      const op = JSON.stringify(mem.lost) === JSON.stringify([make([])]) ? make([]) : make(mem.lost as never[]);
      const r = await send([op]);
      mem.lost = r.result === "offline" ? [op] : [];
      return r;
    },
  };
});
vi.mock("./store/now", async (real) => ({ ...(await real<object>()), kindNow: (k: string) => (k === "pause" ? mem.pause : k === "design" ? mem.design : k === "setup" && mem.slot.state === "ready" ? mem.slot.value : null) }));
const appliers = await import("./store/apply");
vi.mock("./Prefs", () => ({ usePrefs: () => ({ lang: "en" }) }));
vi.mock("./DashboardBar", () => ({ DashboardBar: () => null }));
vi.mock("framer-motion", async (real) => ({ ...(await real<object>()), useReducedMotion: () => true }));
vi.mock("react-dom", async (real) => ({ ...(await real<object>()), createPortal: () => null }));
vi.mock("./StoreQrCard", () => ({ StoreQrCard: () => null }));
vi.mock("./CustomDomainCard", () => ({ CustomDomainCard: () => null }));
vi.mock("./FileDrop", () => ({ FileDrop: () => null, PictureDrop: () => null }));
vi.mock("./walletBits", async (real) => ({ ...(await real<object>()), WalletToast: () => null }));
vi.mock("./DashModal", () => ({ DashModal: (p: { title: string }) => p.title }));
vi.mock("./StoreReadyCard", () => ({ StoreReadyCard: () => null }));
vi.mock("./storefront/StorefrontTheme", () => ({ StorefrontTheme: () => null }));
vi.mock("./ui", async (real) => ({ ...(await real<object>()), Tilt: (p: { children?: ReactNode }) => p.children }));
vi.mock("./DashSkeleton", () => ({ DashSkeleton: () => "SKELETON" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }));
vi.mock("next/link", () => ({ default: (p: { children?: ReactNode }) => createElement("a", {}, p.children) }));
vi.mock("./demoSandbox", async (real) => ({ ...(await real<object>()), useDemo: () => false, signedInAs: () => (mem.server ? "a@x.com" : null) }));
/* signed in while `mem.server` answers */
vi.mock("./merchantApi", async (real) => ({ ...(await real<object>()), onServer: () => !!mem.server, merchantCall: async (path: string) => ({ status: 200, data: await mem.server!(path) }) }));
vi.mock("./StatefulButton", async (real) => ({ ...(await real<object>()), StatefulButton: ({ state, children, ...p }: { state: string; children?: ReactNode }) => createElement("button", { ...p, "data-state": state }, children) }));
const undos = vi.hoisted(() => ({ last: null as null | { undo: () => unknown } }));
vi.mock("./undo", async (real) => ({ ...(await real<object>()), offerUndo: (o: { undo: () => unknown }) => ((undos.last = o), "1") }));

const store = new Map<string, string>();
const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k), key: () => null, length: 0 };
const win = Object.assign(new EventTarget(), { setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, localStorage: storage, sessionStorage: storage, location: new URL("https://x.test/onboarding"), matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) });
Object.assign(globalThis, { HTMLElement: class {}, window: win, localStorage: storage, sessionStorage: storage, document: Object.assign(new EventTarget(), { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], body: { style: {} }, title: "" }) });
vi.stubGlobal("requestAnimationFrame", (f: () => void) => setTimeout(f, 0));

const { Delivery } = await import("./Delivery");
const { StoreLink } = await import("./StoreLink");
const { Onboarding } = await import("./Onboarding");
const { Orders } = await import("./Orders");
const { ManualOrderPanel } = await import("./OrderBoard");
const { Wallet } = await import("./Wallet");
const { StoreOpenedGreeting } = await import("./StoreOpenedPopup");
const { StorePreview } = await import("../app/(merchant)/store/StorePreview");
const { useStoreData } = await import("./storefront/useStoreData");
const { StorefrontTheme } = await import("./storefront/StorefrontTheme");
const { SETTING_DEFAULTS } = await import("./diwan/platformSettings");
const { readKind } = await import("./store/kinds");
const { linkOp, stepOp } = await import("./store/setup");
const { notKept } = await import("./store/words");
const { SAME_PRESS_MS } = await import("./sendChange");
const said = notKept.en;

const own = { mode: "own", kind: 0, name: "Sami", phone: "+962791234567", city: "", address: "", fee: 2, cities: ["Amman"] };
const base = { name: "Olive", phone: "+962791234567", pays: ["cash"], shipping: own, slug: "olive", done: [true, true, true, false, true, false] };
const seen = { ...base, pickup: true, shipping: { mode: "seen", kind: 0, name: "Bastah Ship", phone: "", city: "Amman", address: "Street 1" } };
const open = (page: () => ReactNode, value: object = base) => {
  kept.clear();
  mem.slot = { state: "ready", value: readKind("setup", JSON.stringify(value)), going: null };
  root = createElement(page as () => ReactElement);
  draw();
};
const setup = () => mem.slot.value as SetupValue;

beforeEach(() => {
  mem.calls = [];
  mem.answer = ok;
  mem.pause = { on: false, ready: false };
  mem.design = { config: null };
  mem.server = null;
  mem.late = [];
  mem.lost = [];
  undos.last = null;
  store.clear();
  win.location = new URL("https://x.test/onboarding");
});

describe.each([["Delivery", Delivery], ["Store link", StoreLink], ["the setup", Onboarding]] as [string, () => ReactNode][])("%s", (_name, page) => {
  it("never shows a form that may not be his: waits, or says it could not be read", () => {
    kept.clear();
    root = createElement(page as () => ReactElement);
    for (const state of ["loading", "failed"]) {
      mem.slot = { state, value: readKind("setup", null), going: null };
      const drawn = draw();
      expect(drawn.all.filter((x) => x.type === "input" || x.type === "form")).toEqual([]);
      expect(drawn.text.includes("couldn't be loaded")).toBe(state === "failed");
    }
  });
});

const NOT_KEPT: [string, Outcome, string][] = [
  ["changed elsewhere", { result: "changed" }, said.changed],
  ["refused", { result: "refused", code: "invalid" }, said.refused],
  ["offline", { result: "offline" }, said.offline],
];

describe("the delivery options", () => {
  const press = async () => {
    void (draw().all.find((x) => x.type === "form")!.props.onSubmit as (e: object) => void)({ preventDefault() {} });
    await settle();
  };

  it.each([...NOT_KEPT, ["his live store could not deliver", { result: "refused", code: "not-ready", missing: ["delivery"], why: {} }, "delivery"]] as [string, Outcome, string][])("%s: said over the button, the words stay, and the next Save goes again", async (_, answer, words) => {
    open(Delivery, seen);
    type("d-address", "Street 2");
    mem.answer = () => {
      if (answer.result === "changed") mem.slot = { ...mem.slot, value: { ...setup(), delivery: { ...setup().delivery, pickup: false } } };
      return answer;
    };
    await press();
    const alert = () => draw().all.filter((x) => x.props.role === "alert").map((x) => String(x.props.children)).join(" ");
    expect(alert()).toContain(words);
    expect(byId("d-address").value).toBe("Street 2");
    expect(undos.last).toBeNull();
    mem.answer = ok;
    await press();
    /* over what is there now: the pickup he never touched stays as it was changed elsewhere */
    const pickup = answer.result !== "changed";
    expect(mem.calls[1]).toMatchObject({ was: { delivery: { pickup, shipping: { address: "Street 1" } } }, now: { delivery: { pickup, shipping: { address: "Street 2" } } } });
    expect(alert()).not.toContain(words);
  });

  it("changed elsewhere: the newer values show in the boxes he did not touch, and stay in his next Save", async () => {
    open(Delivery);
    type("d-name", "Rami");
    mem.answer = () => {
      mem.slot = { ...mem.slot, value: { ...setup(), delivery: { pickup: true, shipping: { ...own, fee: 5, cities: ["Irbid"] } } } };
      return { result: "changed" };
    };
    await press();
    expect([byId("d-name").value, byId("d-fee").value]).toEqual(["Rami", "5"]);
    mem.answer = ok;
    await press();
    expect(setup().delivery).toMatchObject({ pickup: true, shipping: { mode: "own", name: "Rami", fee: 5, cities: ["Irbid"] } });
  });

  it("changed elsewhere while nothing is typed: the form shows it", () => {
    open(Delivery, seen);
    mem.slot = { ...mem.slot, value: { ...setup(), delivery: { pickup: true, shipping: { ...seen.shipping, address: "Street 9" } } } };
    expect(byId("d-address").value).toBe("Street 9");
    /* and not while he types */
    type("d-address", "Mine");
    mem.slot = { ...mem.slot, value: { ...setup(), delivery: { pickup: true, shipping: { ...seen.shipping, address: "Street 10" } } } };
    expect(byId("d-address").value).toBe("Mine");
  });

  it("kept: his fields go with the ones he saw, two presses send one, and Undo sends them back", async () => {
    open(Delivery, seen);
    type("d-address", "Street 2");
    void press();
    await press();
    expect(mem.calls).toHaveLength(1);
    expect(mem.calls[0]).toMatchObject({ kind: "setup", was: { delivery: { pickup: true, shipping: { address: "Street 1" } } }, now: { delivery: { pickup: true, shipping: { address: "Street 2" } } } });
    expect(await undos.last!.undo()).toBe(true);
    expect(mem.calls[1]).toMatchObject({ was: { delivery: { shipping: { address: "Street 2" } } }, now: { delivery: { shipping: { address: "Street 1" } } } });
    expect(byId("d-address").value).toBe("Street 1");
  });
});

describe("the store link", () => {
  const press = async () => {
    void (draw().all.find((x) => x.type === "form")!.props.onSubmit as (e: object) => void)({ preventDefault() {} });
    await settle();
  };
  const box = () => draw().all.find((x) => x.type === "input")!.props as { value: string; onChange: (e: unknown) => void };

  it.each([...NOT_KEPT, ["taken", { result: "refused", code: "slug-taken" }, "another store"], ["reserved", { result: "refused", code: "slug-reserved" }, "reserved by Bastah"]] as [string, Outcome, string][])("%s: said, and the link he typed stays", async (_, answer, words) => {
    open(StoreLink);
    box().onChange({ target: { value: "green" } });
    mem.answer = answer;
    await press();
    expect(mem.calls.map((c) => c.ops)).toEqual([[linkOp("olive", "green")]]);
    expect(draw().text.toLowerCase()).toContain(words.toLowerCase());
    expect(box().value).toBe("green");
    expect(undos.last).toBeNull();
  });

  it("two presses send one; Undo gives the one before back", async () => {
    open(StoreLink);
    box().onChange({ target: { value: "green" } });
    void press();
    await press();
    expect(mem.calls).toHaveLength(1);
    expect(await undos.last!.undo()).toBe(true);
    expect(mem.calls[1].ops).toEqual([linkOp("green", "olive")]);
    expect(box().value).toBe("olive");
  });

  it("an Undo with no answer may be done: the link typed next goes on from it, never \"changed elsewhere\"", async () => {
    open(StoreLink);
    box().onChange({ target: { value: "green" } });
    await press();
    mem.answer = { result: "offline" };
    const { undo } = undos.last!;
    expect([await undo(), await undo()]).toEqual(["offline", "offline"]);
    expect(mem.calls[2].ops).toEqual([linkOp("green", "olive")]);
    expect(box().value).toBe("green");
    mem.answer = ok;
    /* (a press this soon after the Save is the same one) */
    await new Promise((r) => setTimeout(r, SAME_PRESS_MS));
    box().onChange({ target: { value: "blue" } });
    await press();
    expect(mem.calls.at(-1)!.ops).toEqual([linkOp("olive", "blue")]);
    expect(box().value).toBe("blue");
  });
});

describe("a step of the setup", () => {
  const save = (words = "Save") => draw().all.filter((x) => x.type === "button" && "data-state" in x.props).find((x) => x.props.children === words) ?? draw().all.find((x) => x.type === "button" && "data-state" in x.props)!;
  const press = async () => {
    void (save().props.onClick as () => void)();
    await settle();
  };
  const at = (task: number, value?: object) => {
    win.location = new URL(`https://x.test/onboarding?task=${task}`);
    open(Onboarding, value);
  };

  it("a landline kept in the designer is shown by the customer service step, and stays with its Save", async () => {
    at(1, { ...base, whatsapp: "+962791234567", phone: "6 555 1234" });
    expect(byId("ob-service-phone").value).toBe("65551234");
    await press();
    expect([setup().whatsapp, setup().phone]).toEqual(["+962791234567", "65551234"]);
    /* the WhatsApp number too, as the designer's footer writes it */
    at(1, { ...base, whatsapp: "+962 6 555 1234", phone: "+962791234567" });
    expect(byId("ob-service-wa").value).toBe("65551234");
    type("ob-service-phone", "06 123 4567");
    await press();
    expect([setup().whatsapp, setup().phone]).toEqual(["65551234", "61234567"]);
    /* a number that is neither is still refused */
    at(1, { ...base, whatsapp: "+962791234567", phone: "" });
    type("ob-service-phone", "08 123 4567");
    const calls = mem.calls.length;
    await press();
    expect(mem.calls).toHaveLength(calls);
    expect(draw().text).toContain("a landline like 06 123 4567");
  });

  it("sends what was typed with the step, once, and says Saved", async () => {
    at(0);
    type("ob-name", "Green");
    void press();
    await press();
    expect(mem.calls).toEqual([{ kind: "setup", ops: [stepOp(1)], was: { name: "Olive" }, now: { name: "Green" } }]);
    expect(save().props["data-state"]).toBe("success");
  });

  it.each(NOT_KEPT)("%s: said over its button, the words stay, and the next Save goes again", async (_, answer, words) => {
    at(0);
    type("ob-name", "Green");
    mem.answer = () => {
      /* somebody else named it meanwhile */
      if (answer.result === "changed") mem.slot = { ...mem.slot, value: { ...setup(), name: "Theirs" } };
      return answer;
    };
    await press();
    expect(draw().text).toContain(words);
    expect(byId("ob-name").value).toBe("Green");
    mem.answer = ok;
    await press();
    expect(mem.calls[1]).toMatchObject({ was: { name: answer.result === "changed" ? "Theirs" : "Olive" }, now: { name: "Green" } });
    expect(draw().text).not.toContain(words);
    expect(setup().name).toBe("Green");
  });

  it("changed elsewhere: the newer values show in the fields he did not touch, and stay in his next Save", async () => {
    at(0);
    const words = () => (draw().all.find((x) => x.props.id === "ob-desc-ar") ?? draw().all.find((x) => x.type === "textarea"))!.props.value;
    type("ob-name", "Green");
    const theirs = { name: "Theirs", description: "Their words", color: "#112233" };
    mem.answer = () => {
      mem.slot = { ...mem.slot, value: { ...setup(), ...theirs } };
      return { result: "changed" };
    };
    await press();
    expect([byId("ob-name").value, words()]).toEqual(["Green", "Their words"]);
    mem.answer = ok;
    await press();
    expect(mem.calls[1]).toMatchObject({ was: { name: "Theirs" }, now: { name: "Green" } });
    expect(Object.keys(mem.calls[1].now!)).toEqual(["name"]);
    expect(setup()).toMatchObject({ ...theirs, name: "Green" });
  });

  it("the delivery step, changed elsewhere: only what he typed goes over it", async () => {
    at(4, seen);
    type("ob-ship-address", "Street 2");
    mem.answer = () => {
      mem.slot = { ...mem.slot, value: { ...setup(), pays: ["cash", "cliq"], delivery: { pickup: false, shipping: { ...setup().delivery.shipping!, city: "Irbid" } } } };
      return { result: "changed" };
    };
    await press();
    mem.answer = ok;
    await press();
    expect(setup()).toMatchObject({ pays: expect.arrayContaining(["cash", "cliq"]), delivery: { pickup: false, shipping: { city: "Irbid", address: "Street 2" } } });
  });

  it("the link: his to choose in the field, which says why it is not", async () => {
    at(2);
    type("ob-link", "green");
    mem.answer = { result: "refused", code: "slug-taken" };
    await press();
    expect(mem.calls.map((c) => c.ops)).toEqual([[linkOp("olive", "green")]]);
    expect(draw().text).toContain("This link is taken by another store.");
    expect(draw().text).not.toContain(said.refused);
    expect([byId("ob-link").value, save().props["data-state"]]).toEqual(["green", "idle"]);
  });

  it("opens the first step of a new store, his list for one who started", () => {
    open(Onboarding, { pays: [] });
    expect(byId("ob-name")).toBeTruthy();
    open(Onboarding);
    expect(draw().all.some((x) => x.props.id === "ob-name")).toBe(false);
  });
});

describe("the Wallet's switches", () => {
  const wallet = {
    store: { name: "Olive", number: "" },
    settings: SETTING_DEFAULTS.bastah_card,
    level: { delivered: 0, index: 0 },
    period: { from: "2026-12-01", to: "2026-12-31", today: "2026-12-24", sales: 0, byPay: { cash: 0, cliq: 0, card: 0 }, cashToCollect: 0 },
    pays: ["cash"],
    rows: [],
    rowsCut: 0,
    now: 0,
  };
  const on = () => draw().all.filter((x) => x.props.role === "switch").map((x) => x.props["aria-checked"]);
  const press = async (n: number) => {
    void (draw().all.filter((x) => x.props.role === "switch")[n].props.onClick as () => void)();
    await settle();
  };
  const start = async () => {
    mem.server = () => ({ wallet });
    open(Wallet);
    await settle();
    expect(on()).toEqual([true, false]);
  };

  it("sends the ways to pay alone, once for two presses", async () => {
    await start();
    void press(1);
    await press(1);
    expect(mem.calls).toEqual([{ kind: "setup", ops: [], was: { pays: ["cash"] }, now: { pays: expect.arrayContaining(["cash", "cliq"]) } }]);
    expect(on()).toEqual([true, true]);
  });

  it.each(NOT_KEPT)("%s: goes back, and why is said", async (_, answer, words) => {
    await start();
    mem.answer = () => {
      if (answer.result === "changed") mem.slot = { ...mem.slot, value: { ...setup(), pays: ["cliq"] } };
      return answer;
    };
    await press(1);
    /* changed elsewhere: as it is there now */
    expect(on()).toEqual(answer.result === "changed" ? [false, true] : [true, false]);
    expect(draw().all.map((x) => x.props.msg as { sub?: string } | undefined).find(Boolean)?.sub).toBe(words);
  });
});

describe("what only reads the setup, when it comes after the first draw", () => {
  const live = { ...base, name: "Olive", done: [true, true, true, true, true, true] };
  const late = async (page: () => ReactNode) => {
    kept.clear();
    mem.server = (path) => (path === "/api/shop/opened" ? { greet: true } : {});
    mem.design = null;
    mem.slot = { state: "loading", value: readKind("setup", null), going: null };
    root = createElement(page as () => ReactElement);
    draw();
    await settle();
    const before = draw();
    mem.slot = { state: "ready", value: readKind("setup", JSON.stringify(live)), going: null };
    draw();
    await settle();
    /* the design last: nothing may have looked too early for good */
    mem.design = readKind("design", "{}");
    draw();
    await settle();
    return { before, after: draw() };
  };

  it("the greeting of a store that is open", async () => {
    const { before, after } = await late(StoreOpenedGreeting);
    expect(before.text).toBe("");
    expect(after.text).toContain("Congratulations! Your store is open");
  });

  it("an order he adds himself: its panel starts with his own fee and cities", async () => {
    kept.clear();
    mem.slot = { state: "loading", value: readKind("setup", null), going: null };
    root = createElement(Orders);
    await settle();
    const button = () => draw().all.find((x) => x.type === "button" && x.props.className === "dk-btn dk-btn--ink");
    (button()!.props.onClick as () => void)();
    const panel = () => draw().all.find((x) => x.type === ManualOrderPanel);
    expect(panel()).toBeUndefined();
    mem.slot = { state: "ready", value: readKind("setup", JSON.stringify(live)), going: null };
    expect(panel()!.props).toMatchObject({ fee: 2, cities: { en: ["Amman"] } });
    expect(byId("mo-fee").value).toBe("2");
  });

  it("his own store: waits for it, then its name and delivery", async () => {
    const page = await late(() => createElement(StorePreview, {}));
    expect(page.before.all.filter((x) => x.type === StorefrontTheme)).toEqual([]);
    expect(page.after.all.filter((x) => x.type === StorefrontTheme)).toHaveLength(1);
    expect(page.after.all.some((x) => x.props.title === "Olive")).toBe(true);
    const inside = await late(() => createElement("i", { store: useStoreData("en") } as object));
    const store = (x: Page) => x.all.find((y) => y.type === "i")!.props.store;
    expect(store(inside.after)).toMatchObject({ name: "Olive", ownFee: 2, ownCities: ["Amman"], shipMode: "own" });
    expect(store(inside.before)).not.toMatchObject({ ownFee: 2 });
  });

  it("his own store: waits for his products and his courier's approval too, never drawn as an empty one", async () => {
    let answer = () => {};
    const page = () => draw().all.filter((x) => x.type === StorefrontTheme).length;
    mem.late = ["products"];
    await late(() => createElement(StorePreview, {}));
    expect(page()).toBe(0);
    mem.late = [];
    draw();
    expect(page()).toBe(1);
    /* the server not answering about the courier yet */
    const asked = new Promise<void>((r) => (answer = r));
    const { refreshProofs } = await import("./proofStatus");
    await refreshProofs();
    await late(() => {
      mem.server = (path) => (path === "/api/documents" ? { then: (go: (x: object) => void) => void asked.then(() => go({ documents: [] })) } : {});
      return createElement(StorePreview, {});
    });
    expect(page()).toBe(0);
    answer();
    await settle();
    expect(page()).toBe(1);
  });
});
