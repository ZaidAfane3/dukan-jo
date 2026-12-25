/* What the server and Diwan say about themes, next to what the browser keeps: the looks a store may have (themeLooks.ts), the
   marks of a theme's links through the server's save (safeDesign.ts), free themes recorded as the store's, and a theme made
   in Diwan under the name of one in the code. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const server = { on: false, up: true, paid: [] as string[], bought: [] as string[], sent: [] as { path: string; body: unknown }[] };
vi.mock("./merchantApi", async (real) => ({
  ...(await real<typeof import("./merchantApi")>()),
  onServer: () => server.on,
  merchantCall: async (path: string, _method: string, body?: unknown) => {
    if (path === "/api/themes/access") return { status: 200, data: { paid: server.paid, bought: server.bought } };
    server.sent.push({ path, body });
    return server.up ? { status: 200, data: { result: "ok" } } : null;
  },
}));

const { applyTheme, loadConfig, saveConfig, store } = await import("./themeFixture");
const { defaultConfig } = await import("./storefront/config");
const { stripPaidLooks } = await import("./themeLooks");
const { sanitizeDesign } = await import("./safeDesign");
const { defaultTheme, findTheme, joinTried, loadThemeState, setCatalog, storeThemes, themes } = await import("./themes");
const { putThemeOn } = await import("./themeUse");
const { runUndo } = await import("./undo");
type Row = Parameters<typeof setCatalog>[0][number];
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const row = (id: string, more: Partial<Row> = {}): Row => ({ id, source: "code", status: "live", name: { en: id, ar: id }, tagline: { en: id, ar: id }, about: null, features: null, tags: null, price: 0, sort: 1, featured: false, demo: null, design: null, ...more }) as Row;
/* only Lamma costs something */
const notLamma = (id: string) => id !== "lamma";
/** The design as the server keeps it for a store that did not buy Lamma */
const throughServer = () => saveConfig(stripPaidLooks(clone({ ...loadConfig(), ...sanitizeDesign(clone(loadConfig())) }), notLamma) as ReturnType<typeof loadConfig>);

beforeEach(async () => {
  await store.clear();
  Object.assign(server, { on: false, up: true, paid: [], bought: [], sent: [] });
  setCatalog(themes.map((t) => row(t.id, { price: t.id === "lamma" ? 39 : 0 })));
  await store.set("seen-setup", JSON.stringify({ name: "Zaytouna Test", slug: "zaytouna-test", done: [true, true, true, true, true, true] }));
  await store.set("seen-storefront", JSON.stringify(defaultConfig));
  await store.set("seen-themes", JSON.stringify({ owned: themes.filter((t) => t.id !== "lamma").map((t) => ({ id: t.id, at: 1, paid: 0 })), custom: [], active: "dukkan" }));
});

describe("the server's save", () => {
  it.each([defaultTheme, ...themes].filter((t) => t.id !== "lamma").map((t) => [t.id, t] as const))("%s, free, keeps all its looks", (_id, t) => {
    for (const lang of ["ar", "en"] as const) {
      const c = t.build(lang, { samples: false });
      expect(stripPaidLooks(clone(c), notLamma)).toEqual(clone(c));
    }
  });
  it("Lamma's own looks still need Lamma, and the card needs one of the two themes that have it", () => {
    const lamma = findTheme("lamma")!.build("en", { samples: false });
    expect(JSON.stringify(stripPaidLooks(clone(lamma), notLamma))).not.toMatch(/"(layout|titleStyle)":"pop"/);
    expect(JSON.stringify(stripPaidLooks(clone(findTheme("jawhar")!.build("en", { samples: false })), () => false))).not.toContain('"variant":"card"');
  });
  it.each(themes.filter((t) => t.id !== "lamma").map((t) => [t.id, t] as const))("%s: after it, an untouched theme leaves no copy and its links leave with it", async (_id, t) => {
    expect(await applyTheme(t, "ar")).toBe(true);
    await throughServer();
    const next = findTheme(t.id === "nabd" ? "wahj" : "nabd")!;
    expect(await applyTheme(next, "ar")).toBe(true);
    expect(loadThemeState().custom).toEqual([]);
    expect(loadConfig().nav.links.map((l) => l.en)).toEqual(next.build("ar", { samples: false }).nav.links.map((l) => l.en));
  });
  it("Jawhar: the undo after “Use it now” works", async () => {
    let back = 0;
    expect(await putThemeOn(findTheme("jawhar")!, "en", () => void back++)).toMatch(/^applied/);
    await throughServer();
    expect(await runUndo()).toBe(true);
  });
});

describe("a free theme saved from the designer", () => {
  it("is recorded as the store's, like one taken in the theme store; one he has, or a design of his, is not", async () => {
    await store.set("seen-themes", JSON.stringify({ owned: [{ id: "nabd", at: 1, paid: 0 }], custom: [], active: "dukkan" }));
    server.on = true;
    for (const id of ["nabd", "mine-1", "dukkan"]) await joinTried(id);
    const bought = () => server.sent.filter((x) => x.path === "/api/themes/purchase");
    expect(bought()).toEqual([]);
    await joinTried("wahj");
    expect(bought()).toEqual([{ path: "/api/themes/purchase", body: { themeId: "wahj", price: 0 } }]);
  });
});

describe("a Diwan theme with the name of one in the code", () => {
  it("is the one merchants see, buy and use", () => {
    const design = sanitizeDesign(clone(findTheme("mada")!.build("en", { samples: true })));
    setCatalog([row("souq", { source: "design", price: 25, name: { en: "Souq by Diwan", ar: "سوق من ديوان" }, design })]);
    expect(storeThemes().map((t) => [t.name.en, t.price])).toEqual([["Souq by Diwan", 25]]);
    expect(findTheme("souq")!.build("en", { samples: false }).sections.map((s) => s.id)).toEqual(findTheme("mada")!.build("en", { samples: false }).sections.map((s) => s.id));
  });
});
