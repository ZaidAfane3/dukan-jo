/* The discounts on the pages that use them: the Discounts page before they are read, the uses the tour's and a guest's
   own orders count, and who never asks for them. (Changing them: store/lists.test.ts, store/memory.test.ts) */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

class FakeStorage {
  kept = new Map<string, string>();
  get length() {
    return this.kept.size;
  }
  key(i: number) {
    return [...this.kept.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.kept.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.kept.set(k, String(v));
  }
  removeItem(k: string) {
    this.kept.delete(k);
  }
}
const local = new FakeStorage();
const win = Object.assign(new EventTarget(), { localStorage: local, sessionStorage: new FakeStorage(), location: new URL("https://x.test/orders") });
Object.assign(globalThis, { Storage: FakeStorage, localStorage: local, sessionStorage: win.sessionStorage, window: win, document: Object.assign(new EventTarget(), { visibilityState: "visible" }) });
const asked: string[] = [];
vi.stubGlobal("BroadcastChannel", undefined);
vi.stubGlobal("fetch", async (url: string) => {
  asked.push(url);
  return new Response(JSON.stringify(url.startsWith("/api/store/kinds") ? { result: "ok", rev: asked.length, values: { discounts: [{ id: "a", code: "AAA", kind: "percent", value: 5, used: asked.length }] }, versions: { discounts: `v${asked.length}` }, same: [] } : {}), { status: 200 });
});
vi.mock("./Prefs", () => ({ usePrefs: () => ({ lang: "en" }) }));
vi.mock("./DashboardBar", () => ({ DashboardBar: () => null }));

const { installAccounts, signInAs } = await import("./demoSandbox");
const { SAVES_CONFIRMED } = await import("./serverSync");
const { loadDiscounts, noteUses, onDiscounts } = await import("./freeDeliveryStore");
const { clearSlots } = await import("./store/now");
const { Discounts } = await import("./DiscountsPage");
const { discountWords } = await import("./discountsContent");
const { undone } = await import("./store/memory");
installAccounts();

const KEY = "seen-coupons";
const order = (id: number, status: string, more: object = {}) => ({ id, status, channel: 1, total: 5, created: 1, items: [], discounts: ["a"], ...more });
const settle = () => new Promise((r) => setTimeout(r, 30));
const kinds = () => asked.filter((u) => u.startsWith("/api/store/kinds"));

beforeEach(() => {
  asked.length = 0;
  clearSlots();
  win.location = new URL("https://x.test/orders");
});

describe("a guest's own orders", () => {
  it("count their discounts' uses, and give them back; the page has them at once", async () => {
    signInAs("");
    localStorage.setItem(KEY, JSON.stringify([{ id: "a", code: "AAA", kind: "percent", value: 5, used: 0 }, { id: "b", code: "BBB", kind: "percent", value: 5, used: 3 }]));
    const uses = async () => (await settle(), loadDiscounts().map((c) => c.used));
    noteUses([], [order(1001, "pending"), order(1000, "pending", { channel: 0 })]);
    expect(await uses()).toEqual([1, 3]);
    noteUses([order(1001, "pending")], [order(1001, "processing")]);
    expect(await uses()).toEqual([1, 3]);
    noteUses([order(1001, "processing")], [order(1001, "cancelled")]);
    expect(await uses()).toEqual([0, 3]);
    expect(asked).toEqual([]);
  });
});

describe("a signed-in store", () => {
  it("has its uses counted by the server: nothing is written here, and they are read again once his orders are kept", async () => {
    signInAs("a@x.com");
    noteUses([], [order(1001, "pending")]);
    await settle();
    expect([localStorage.getItem(KEY), kinds()]).toEqual([null, []]);
    let drawn = 0;
    const stop = onDiscounts(() => void drawn++);
    await settle();
    expect(kinds()).toHaveLength(1);
    const was = loadDiscounts()[0].used;
    window.dispatchEvent(new CustomEvent(SAVES_CONFIRMED, { detail: ["seen-products"] }));
    await settle();
    expect(kinds()).toHaveLength(1);
    const before = drawn;
    window.dispatchEvent(new CustomEvent(SAVES_CONFIRMED, { detail: ["seen-orders"] }));
    await settle();
    expect(kinds()).toHaveLength(2);
    expect(loadDiscounts()[0].used).toBeGreaterThan(was);
    expect(drawn).toBeGreaterThan(before);
    stop();
  });

  it("is not asked by Bastah's own designs", async () => {
    signInAs("a@x.com");
    win.location = new URL("https://x.test/design?template=1");
    onDiscounts(() => {})();
    onDiscounts(() => {});
    await settle();
    expect([kinds(), loadDiscounts()]).toEqual([[], []]);
  });
});

describe("the Discounts page", () => {
  /* drawn as the page has them: the browser's first drawing knows none yet */
  const text = (html: string) => html.replace(/<[^>]*>/g, "");
  it("before they are read it never says there are none", () => {
    const html = renderToStaticMarkup(createElement(Discounts));
    expect(html).toContain("skeleton");
    expect(text(html)).not.toContain(discountWords.en.emptyText);
  });
  it("an Undo of a delete whose code was given away says so", () => {
    const said = undone({ result: "refused", code: "code-taken" }, { "code-taken": (l) => discountWords[l].errDup });
    expect(typeof said === "object" && [said.why("en"), said.why("ar")]).toEqual([discountWords.en.errDup, discountWords.ar.errDup]);
    expect(undone({ result: "changed" })).toBe(false);
  });
});
