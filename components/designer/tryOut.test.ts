/* A theme he only tries (/design?theme=...) never takes the place of work he left unsaved before it: not on the server, not
   in this browser, not as another tab takes over or a Save fails. The designer itself runs here by hand: its hooks have a
   stand-in, its panels are not drawn, and "the server" is the store kept in this browser, done by the server's own rules. */
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Cell = { v?: unknown; deps?: unknown[]; stop?: unknown };
const page = vi.hoisted(() => ({ at: 0, cells: [] as Cell[], late: [] as (() => void)[], again: false }));
vi.mock("react", async (real) => {
  const cell = (): Cell => (page.cells[page.at++] ??= {});
  const moved = (c: Cell, deps?: unknown[]) => !c.deps || !deps || deps.some((x, i) => !Object.is(x, c.deps?.[i]));
  const useState = (first: unknown) => {
    const c = cell();
    if (!("v" in c)) c.v = typeof first === "function" ? first() : first;
    const set = (x: unknown) => {
      const next = typeof x === "function" ? x(c.v) : x;
      if (Object.is(next, c.v)) return;
      c.v = next;
      page.again = true;
    };
    return [c.v, set];
  };
  const useMemo = (f: () => unknown, deps?: unknown[]) => {
    const c = cell();
    if (moved(c, deps)) Object.assign(c, { v: f(), deps });
    return c.v;
  };
  const stop = (c: Cell) => typeof c.stop === "function" && c.stop();
  const useEffect = (f: () => unknown, deps?: unknown[]) => {
    const c = cell();
    if (!moved(c, deps)) return;
    c.deps = deps ?? undefined;
    page.late.push(() => {
      stop(c);
      c.stop = f();
    });
  };
  return {
    ...(await real<object>()),
    useState,
    useReducer: (r: (s: unknown, a: unknown) => unknown, first: unknown) => {
      const [v, set] = useState(first) as [unknown, (x: unknown) => void];
      return [v, (a: unknown) => set((s: unknown) => r(s, a))];
    },
    useRef: (v: unknown) => ((c) => (c.v ??= { current: v }))(cell()),
    useMemo,
    useCallback: (f: unknown, deps?: unknown[]) => useMemo(() => f, deps),
    useEffect,
    useLayoutEffect: useEffect,
    useId: () => "id",
    useSyncExternalStore: (listen: (f: () => void) => () => void, get: () => unknown) => {
      useEffect(() => listen(() => void (page.again = true)), []);
      return get();
    },
  };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {}, replace: () => {} }), usePathname: () => "/design" }));
vi.mock("../Prefs", () => ({ usePrefs: () => ({ lang: "en", setLang: () => {} }) }));
vi.mock("../merchantApi", async (real) => ({ ...(await real<object>()), onServer: () => false }));
vi.mock("../oneTab", async (real) => ({ ...(await real<object>()), tabState: () => "active" }));
/* the connection: `down` and nothing reaches the store */
const line = vi.hoisted(() => ({ down: false }));
vi.mock("../store/backend", async (real) => {
  const m = await real<typeof import("../store/backend")>();
  return { ...m, backend: () => ({ ...m.backend(), ...(line.down ? { send: async () => ({ outcome: { result: "offline" } }) } : {}) }) };
});

const { guestStore } = await import("../guestFixture");
const kept = new Map<string, string>();
const storage = () => ({ getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, String(v)), removeItem: (k: string) => void kept.delete(k), clear: () => kept.clear(), key: (i: number) => [...kept.keys()][i] ?? null, get length() { return kept.size; } });
const tab = { getItem: () => null, setItem: () => {}, removeItem: () => {}, key: () => null, length: 0 };
const doc = Object.assign(new EventTarget(), { visibilityState: "visible", cookie: "", title: "", activeElement: null, documentElement: { lang: "en" }, querySelector: () => null, querySelectorAll: () => [] });
const win = Object.assign(new EventTarget(), {
  localStorage: storage(), sessionStorage: tab, location: new URL("https://x.test/design"), document: doc, matchMedia: () => Object.assign(new EventTarget(), { matches: false }),
  history: { state: null, back() {}, pushState() {}, replaceState: (_s: unknown, _t: string, to: string) => void (win.location = new URL(to, "https://x.test")) },
});
Object.assign(globalThis, { window: win, document: doc, localStorage: win.localStorage, sessionStorage: tab, fetch: async () => { throw new Error("no server"); } });

const { Designer } = await import("./Designer");
const { PagesPanel } = await import("./panels");
const { dc } = await import("./copy");
const { signInAs } = await import("../demoSandbox");
const { keepUnsavedWork } = await import("../oneTab");
const { defaultConfig } = await import("../storefront/config");
const { reload } = await import("../store/memory");
const { UNSENT } = await import("../store/unsent");
type Draft = { config: { footer: { about: { en: string } } } };
type Any = ReactElement<Record<string, unknown>>;

/* the page as it is drawn, until nothing moves any more */
let shown: unknown;
const draw = () => {
  for (let i = 0; i < 30; i++) {
    Object.assign(page, { at: 0, again: false });
    shown = Designer();
    page.late.splice(0).forEach((f) => f());
    if (!page.again) return;
  }
  throw new Error("never still");
};
const wait = async (ms: number) => {
  for (let i = 0; i < Math.ceil(ms / 250); i++) {
    await vi.advanceTimersByTimeAsync(250);
    if (page.again) draw();
  }
};
const all = (x: unknown): Any[] => (Array.isArray(x) ? x.flatMap(all) : x && typeof x === "object" && "props" in x ? [x as Any, ...Object.values((x as Any).props).flatMap(all)] : []);
const words = (x: unknown): string => (typeof x === "string" ? x : Array.isArray(x) ? x.map(words).join(" ") : x && typeof x === "object" && "props" in x ? words((x as Any).props.children) : "");
const press = (said: string) => {
  const b = all(shown).find((e) => e.type === "button" && (words(e).trim() === said || e.props["aria-label"] === said));
  if (!b) throw new Error(`no button "${said}"`);
  (b.props.onClick as () => void)();
  draw();
};
/** Ctrl and a letter: S saves, Z is Undo */
const key = (k: string) => {
  win.dispatchEvent(Object.assign(new Event("keydown", { cancelable: true }), { ctrlKey: true, key: k }));
  draw();
};
const close = () => {
  page.cells.forEach((c) => typeof c.stop === "function" && c.stop());
  Object.assign(page, { cells: [], late: [], again: false });
};
/** Opens the designer as a page just loaded */
const open = async (address = "/design") => {
  close();
  win.location = new URL(address, "https://x.test");
  await reload(["setup", "design", "draft", "pages", "themes", "pause"]);
  draw();
  await wait(1_000);
};
const panel = () => all(shown).find((e) => e.type === PagesPanel)?.props as { draft: Draft; update: (f: (d: Draft) => Draft) => void };
const type = async (text: string, ms = 7_000) => {
  panel().update((d) => ({ ...d, config: { ...d.config, footer: { ...d.config.footer, about: { en: text, ar: text } } } }));
  draw();
  await wait(ms);
};
const about = (b?: { config?: Draft["config"] } | null) => b?.config?.footer.about.en ?? null;
const onServer = () => JSON.parse(guestStore().get("seen-design-draft") ?? "null")?.work ?? null;
const inBrowser = () => about(JSON.parse(kept.get(`${UNSENT}a@b.co`) ?? "null")?.design?.value);
const RESTORED = "We brought back changes you didn't save";
const broughtBack = () => words(shown).includes(RESTORED);

const save = (text: string) => guestStore().set("seen-storefront", JSON.stringify({ ...defaultConfig, footer: { ...defaultConfig.footer, about: { en: text, ar: text } } }));
const live = () => about({ config: JSON.parse(guestStore().get("seen-storefront") ?? "null") });

beforeEach(() => {
  vi.useFakeTimers({ now: Date.now() });
  kept.clear();
  line.down = false;
  signInAs("a@b.co");
  guestStore().set("seen-setup", JSON.stringify({ name: "Rana", phone: "0791234567", whatsapp: "0791234567", color: "#ae72ff", done: [] }));
  save("saved");
});
afterEach(() => {
  close();
  vi.useRealTimers();
});

describe("work he left unsaved, then a theme he only tries", () => {
  /* Monday's work */
  const monday = async () => {
    await open();
    await type("monday");
    expect(about(onServer())).toBe("monday");
  };

  it("an edited try-out leaves it as it is: after a reload, a closed page, another tab or a leave it is what comes back", async () => {
    await monday();
    await open("/design?theme=mada");
    expect(broughtBack()).toBe(false);
    await type("try-out");
    expect(about(panel().draft)).toBe("try-out");
    keepUnsavedWork();
    draw();
    expect([about(onServer()), inBrowser()]).toEqual(["monday", null]);
    /* loaded again, tried again, and left */
    await open("/design?theme=mada");
    await type("again");
    press(dc.en.exit);
    press(dc.en.modal.leave);
    await wait(7_000);
    expect([about(onServer()), inBrowser()]).toEqual(["monday", null]);
    await open();
    expect([about(panel().draft), broughtBack()]).toEqual(["monday", true]);
  });

  it("work only this browser has is not taken by it either", async () => {
    await open();
    line.down = true;
    await type("monday");
    expect([onServer(), inBrowser()]).toEqual([null, "monday"]);
    await open("/design?theme=mada");
    await type("try-out");
    keepUnsavedWork();
    draw();
    expect(inBrowser()).toBe("monday");
    line.down = false;
    await open();
    expect([about(panel().draft), broughtBack()]).toEqual(["monday", true]);
  });

  it("a Save of the try-out that did not go leaves it too; the one that goes takes its place, and nothing comes back", async () => {
    await monday();
    await open("/design?theme=mada");
    await type("try-out");
    line.down = true;
    key("s");
    await wait(7_000);
    expect([about(onServer()), inBrowser(), about(panel().draft)]).toEqual(["monday", null, "try-out"]);
    line.down = false;
    key("s");
    await wait(7_000);
    expect([onServer(), inBrowser(), live()]).toEqual([null, null, "try-out"]);
    /* the theme is his now: what he does after it is kept */
    await type("after");
    expect(about(onServer())).toBe("after");
    await open();
    expect(about(panel().draft)).toBe("after");
  });

  it("the newest design loaded in place of the try-out: his work comes back over it, and one Undo back the try-out still takes nothing", async () => {
    await monday();
    await open("/design?theme=mada");
    await type("try-out");
    save("theirs");
    key("s");
    await wait(7_000);
    press("Load the newest design");
    await wait(7_000);
    expect([about(panel().draft), broughtBack(), about(onServer())]).toEqual(["monday", true, "monday"]);
    key("z");
    await wait(7_000);
    expect([about(panel().draft), about(onServer()), inBrowser()]).toEqual(["try-out", "monday", null]);
    /* the try-out is not what came back: no bar over it, whose "Throw them away" would leave him on the wrong theme */
    expect(broughtBack()).toBe(false);
  });
});

describe("a theme he tries with nothing left before it", () => {
  it("only looked at it is not kept; what he changed in it is, and comes back; left without saving it goes", async () => {
    await open("/design?theme=mada");
    await wait(7_000);
    expect(onServer()).toBeNull();
    await type("try-out");
    expect(about(onServer())).toBe("try-out");
    await open();
    expect([about(panel().draft), broughtBack()]).toEqual(["try-out", true]);
    press("Throw them away");
    await wait(7_000);
    await open("/design?theme=mada");
    await type("again");
    press(dc.en.exit);
    press(dc.en.modal.leave);
    await wait(7_000);
    expect([onServer(), inBrowser()]).toEqual([null, null]);
  });

  it("loaded again while he tries it, his own try-out is not work left before it: what he does then is kept", async () => {
    await open("/design?theme=mada");
    await type("first");
    await open("/design?theme=mada");
    await type("second");
    expect(about(onServer())).toBe("second");
    await open();
    expect(about(panel().draft)).toBe("second");
  });

  it("a store not live yet with a draft from before 24 Dec 2026: that draft is his design, not work left before it", async () => {
    guestStore().set("seen-storefront", "null");
    guestStore().set("seen-design-draft", JSON.stringify({ config: { ...defaultConfig, footer: { ...defaultConfig.footer, about: { en: "old", ar: "old" } } } }));
    await open("/design?theme=mada");
    await type("try-out");
    expect(about(onServer())).toBe("try-out");
  });

  it("another tab takes over before it was sent: it is in this browser", async () => {
    await open("/design?theme=mada");
    await type("try-out", 1_000);
    keepUnsavedWork();
    draw();
    expect([onServer(), inBrowser()]).toEqual([null, "try-out"]);
  });
});
