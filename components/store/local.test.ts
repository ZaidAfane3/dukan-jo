/* A guest's store and the tour's made-up one (backend.ts local): changed by the same rules as a real one, kept in this
   browser (the tour's in this tab only), and nothing is ever sent. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const react = vi.hoisted(() => ({ stops: [] as (() => void)[] }));
vi.mock("react", async (real) => ({
  ...(await real<object>()),
  useSyncExternalStore: (listen: (f: () => void) => () => void, get: () => unknown) => {
    if (!react.stops.length) react.stops.push(listen(() => {}));
    return get();
  },
  useEffect: (f: () => void) => f(),
}));

const fetched: string[] = [];
const settle = () => new Promise((r) => setTimeout(r, 2));
let full = false;
let win: EventTarget & { localStorage: { kept: Map<string, string>; setItem: (k: string, v: string) => void }; sessionStorage: { kept: Map<string, string> } };

/** A browser just opened: the site's code read again, its storage empty or as given */
async function browser(o: { tour?: boolean; kept?: Record<string, string> } = {}) {
  vi.resetModules();
  /* the site changes how a browser's Storage works: each browser has its own */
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
      if (full) throw new Error("full");
      this.kept.set(k, String(v));
    }
    removeItem(k: string) {
      this.kept.delete(k);
    }
    clear() {
      this.kept.clear();
    }
  }
  const [local, session] = [new FakeStorage(), new FakeStorage()];
  Object.entries(o.kept ?? {}).forEach(([k, v]) => local.setItem(k, v));
  win = Object.assign(new EventTarget(), { localStorage: local, sessionStorage: session, location: new URL("https://x.test/dashboard") });
  Object.assign(globalThis, { Storage: FakeStorage, localStorage: local, sessionStorage: session, window: win, document: Object.assign(new EventTarget(), { visibilityState: "visible" }) });
  vi.stubGlobal("BroadcastChannel", undefined);
  vi.stubGlobal("fetch", async (url: string) => (fetched.push(url), new Response("{}", { status: 200 })));
  const sandbox = await import("../demoSandbox");
  const { DEMO_SEED_VERSION } = await import("../demoData");
  if (o.tour) {
    session.setItem("bastah-demo", "1");
    session.setItem("bastah-demo-data", JSON.stringify({ local: { "seen-goal": "2500" }, session: {}, v: DEMO_SEED_VERSION }));
    sandbox.installDemoIfActive();
  } else sandbox.installAccounts();
  return { ...(await import("./memory")), ...sandbox };
}

beforeEach(() => {
  fetched.length = 0;
  full = false;
});
afterEach(() => {
  react.stops.splice(0).forEach((f) => f());
  expect(fetched).toEqual([]);
});

describe("a guest's store", () => {
  it("is read from this browser, changed there, and there at the next visit", async () => {
    const s = await browser({ kept: { "seen-goal": "70" } });
    s.useKind("goal");
    await settle();
    expect(s.useKind("goal")).toMatchObject({ state: "ready", value: { amount: 70 }, going: null });
    expect(await s.change("goal", { amount: 70 }, { amount: 90 })).toEqual({ result: "ok", data: {} });
    expect(await s.change("qr", { logo: false, color: "ink" }, { logo: true, color: "brand" })).toEqual({ result: "ok", data: {} });
    const kept = Object.fromEntries(win.localStorage.kept);
    const later = await browser({ kept });
    await later.ready("goal");
    expect(later.kindNow("goal")).toEqual({ amount: 90 });
    expect(later.kindNow("qr")).toEqual({ logo: true, color: "brand" });
  });

  it("changed in another tab since he saw it: not kept, and shown as it is now", async () => {
    const s = await browser({ kept: { "seen-goal": "70" } });
    await s.reload();
    win.localStorage.kept.set("seen-goal", "80");
    expect(await s.change("goal", { amount: 70 }, { amount: 90 })).toEqual({ result: "changed" });
    expect(s.kindNow("goal")).toEqual({ amount: 80 });
    expect(win.localStorage.kept.get("seen-goal")).toBe("80");
  });

  it("another tab's change is read again when the browser tells of it", async () => {
    const s = await browser({ kept: { "seen-goal": "70" } });
    s.useKind("goal");
    await settle();
    win.localStorage.kept.set("seen-goal", "80");
    win.dispatchEvent(Object.assign(new Event("storage"), { key: "seen-example", storageArea: win.localStorage }));
    await settle();
    expect(s.kindNow("goal")).toEqual({ amount: 70 });
    win.dispatchEvent(Object.assign(new Event("storage"), { key: "seen-goal", storageArea: win.localStorage }));
    await settle();
    expect(s.kindNow("goal")).toEqual({ amount: 80 });
  });

  it("no room in this browser: refused, and what it showed is taken off", async () => {
    const s = await browser({ kept: { "seen-goal": "70" } });
    s.useKind("goal");
    await settle();
    full = true;
    const job = s.change("goal", { amount: 70 }, { amount: 90 });
    expect(s.useKind("goal").going).toEqual({ amount: 90 });
    expect(await job).toEqual({ result: "refused" });
    expect(s.useKind("goal")).toMatchObject({ state: "ready", value: { amount: 70 }, going: null });
  });

  it("its lists too: an item changed, deleted and brought back, with nothing asked of the server", async () => {
    const row = (id: number) => ({ id, name: `R${id}`, amount: 1, unit: 0 as const, channel: 0 as const, discount: 0, active: true });
    const s = await browser({ kept: { "seen-reminders": JSON.stringify([row(1), row(2), row(3)]) } });
    expect(await s.ready("reminders")).toBe(true);
    const off = { ...row(2), active: false };
    expect(await s.setItem("reminders", row(2), off)).toEqual({ result: "ok", data: {}, items: { reminders: [{ id: "2", at: 1, value: off }] } });
    expect((await s.removeItem("reminders", 1)).result).toBe("ok");
    expect(s.kindNow("reminders")).toEqual([off, row(3)]);
    expect((await s.restoreItem("reminders", 1)).result).toBe("ok");
    expect(s.kindNow("reminders")).toEqual([row(1), off, row(3)]);
    expect(JSON.parse(win.localStorage.kept.get("seen-reminders") ?? "")).toEqual([row(1), off, row(3)]);
    expect(await s.setItem("reminders", row(2), { ...row(2), active: true, name: "New" })).toMatchObject({ result: "ok" });
    win.localStorage.kept.set("seen-reminders", JSON.stringify([row(1)]));
    expect(await s.setItem("reminders", row(3), { ...row(3), name: "New" })).toEqual({ result: "changed", items: { reminders: [{ id: "3", at: -1, value: null }] } });
    expect(s.kindNow("reminders")).toEqual([row(1)]);
  });

  it("no room for the second of two kinds: neither is kept", async () => {
    const s = await browser({ kept: { "seen-goal": "70" } });
    await s.ready("goal", "qr");
    let left = 1;
    const put = win.localStorage.setItem;
    win.localStorage.setItem = function (k: string, v: string) {
      if (k === "seen-store-qr" && left-- > 0) throw new Error("full");
      put.call(this, k, v);
    };
    const also = [{ op: "set", kind: "qr" as const, id: "main", was: { logo: false }, set: { logo: true } }];
    expect(await s.change("goal", { amount: 70 }, { amount: 90 }, { also })).toEqual({ result: "refused" });
    expect(Object.fromEntries(win.localStorage.kept)).toEqual({ "seen-goal": "70" });
    expect([s.kindNow("goal"), s.kindNow("qr")]).toEqual([{ amount: 70 }, { logo: false, color: "ink" }]);
    expect((await s.change("goal", { amount: 70 }, { amount: 90 }, { also })).result).toBe("ok");
    expect([s.kindNow("goal"), s.kindNow("qr")]).toEqual([{ amount: 90 }, { logo: true, color: "ink" }]);
  });

  it("its first design closes it, kept in this browser", async () => {
    const s = await browser();
    await s.ready("pause", "design");
    const { defaultConfig } = await import("../storefront/config");
    const { designFrom } = await import("../storefront/designFrom");
    const { designMine } = await import("./design");
    const op = { op: "publish" as const, kind: "design" as const, id: "main" as const, v: "", config: designFrom(defaultConfig) };
    expect((await s.send([op], { mine: designMine(op) })).result).toBe("ok");
    expect(s.kindNow("pause")).toEqual({ on: true, ready: true });
    await s.reload();
    expect(s.kindNow("pause")).toEqual({ on: true, ready: true });
    expect(await s.change("pause", { on: true, ready: true }, { on: false, ready: true })).toEqual({ result: "ok", data: {} });
    expect(s.kindNow("pause")).toEqual({ on: false, ready: false });
  }, 20_000);

  it("its setup: a field, the link and a finished step are changed as a merchant's are, and nothing is sent", async () => {
    const s = await browser({ kept: { "seen-setup": JSON.stringify({ name: "Olive", phone: "0791234567", pickup: true, pays: ["cash"] }) } });
    const { linkOp, STEP, stepOp } = await import("./setup");
    const { loadSetup, stepDoneHere } = await import("../setup");
    await s.ready("setup");
    const was = s.kindNow("setup")!;
    expect(await s.change("setup", was, { ...was, name: "Green", delivery: { pickup: false, shipping: null } }, { also: [stepOp(1)] })).toEqual({ result: "ok", data: {} });
    expect(await s.send([linkOp("", "green")])).toEqual({ result: "ok", data: {} });
    /* the steps the server finishes for a merchant: the first product and the first design */
    stepDoneHere(STEP.product);
    stepDoneHere(STEP.design);
    await s.reload();
    expect(JSON.parse(win.localStorage.kept.get("seen-setup")!)).toMatchObject({ name: "Green", slug: "green", pickup: false, shipping: null, pays: ["cash"], done: [true, false, true, true, false, true] });
    expect(loadSetup()).toMatchObject({ name: "Green", slug: "green", done: [true, false, true, true, false, true] });
  });

  it("is never carried to an account that signs in", async () => {
    const s = await browser({ kept: { "seen-goal": "70" } });
    await s.reload();
    await s.change("goal", { amount: 70 }, { amount: 90 });
    s.signInAs("a@x.com");
    expect(s.kindNow("goal")).toBeNull();
  });
});

describe("the orders he keeps himself, with no server", () => {
  const kept = { "seen-products": JSON.stringify([{ id: 1, name: "Oud", price: 10, quantity: 5, kind: "standard" }]), "seen-coupons": JSON.stringify([{ id: "c1", code: "TEN10", type: "percent", value: 10, active: true, used: 0 }]) };
  const setup = { name: "S", slug: "s", phone: "0791234567", done: [true, true, true, true, true, true], pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, pays: ["cash"] };
  /* (Bastah's own settings, the same for every store, may be asked for) */
  afterEach(() => expect(new Set(fetched.splice(0)).difference(new Set(["/api/platform/settings"])).size).toBe(0));
  const cart = { name: "Sara Ali", phone: "0791112223", email: "", fulfil: "pickup", city: "", address: "", note: "", deliveryNote: "", pay: "cash", lines: [{ id: 1, qty: 2, sample: { name: "Oud", price: 10, cats: [] } }] };
  const stock = () => JSON.parse(localStorage.getItem("seen-products")!)[0].quantity as number;
  const move = (id: number, from: string, to: string) => ({ op: "move" as const, kind: "orders" as const, id: String(id), moves: [{ id, from, to }] });
  async function guest() {
    const s = await browser({ kept: { ...kept, "seen-setup": JSON.stringify(setup) } });
    s.useKind("orders");
    await settle();
    const { placeInPreview, tempId } = await import("../storefront/previewCheckout");
    const place = (id: string, shown = 20, form: object = {}) => placeInPreview(id, { ...cart, ...form } as never, shown, {} as never);
    return { s, place, tempId, now: () => (s.kindNow("orders") ?? []).map((o) => [o.id, o.status, !!o.archived, o.deletedWhy ?? ""]) };
  }

  it("one from his preview: priced from his products, once for one form, and its steps move the stock", async () => {
    const { s, place, tempId, now } = await guest();
    const id = tempId();
    const r = await place(id);
    expect(r).toMatchObject({ result: "ok", data: { placed: { number: 1001, total: 20, items: [{ name: "Oud", qty: 2, price: 10 }] } } });
    await place(id);
    expect(now()).toEqual([[1001, "pending", false, ""]]);
    expect(stock()).toBe(5);
    expect((await place(tempId(), 19)).result).toBe("changed");
    expect(await place(tempId(), 60, { lines: [{ ...cart.lines[0], qty: 6 }] })).toMatchObject({ result: "refused", code: "lines" });
    expect((await s.send([move(1001, "pending", "processing") as never])).result).toBe("ok");
    expect([stock(), now()]).toEqual([3, [[1001, "processing", false, ""]]]);
    expect((await s.send([move(1001, "pending", "cancelled") as never])).result).not.toBe("ok");
    expect((await s.send([move(1001, "processing", "cancelled") as never])).result).toBe("ok");
    expect(stock()).toBe(5);
  });

  it("a move shows at once, and goes back when it is refused", async () => {
    const { s, place, tempId, now } = await guest();
    await place(tempId());
    localStorage.setItem("seen-products", JSON.stringify([{ id: 1, name: "Oud", price: 10, quantity: 1, kind: "standard" }]));
    const { ownMove } = await import("./ownOrders");
    const sent = s.send([move(1001, "pending", "processing") as never], { show: (l) => (l as never[]).map((o) => ownMove(o, "processing", Date.now()).next) as never });
    expect(s.useKind("orders").shown.map((o) => o.status)).toEqual(["processing"]);
    expect(await sent).toMatchObject({ result: "refused", code: "no-stock" });
    expect([s.useKind("orders").shown.map((o) => o.status), now()]).toEqual([["pending"], [[1001, "pending", false, ""]]]);
  });

  it("deleted with its reason, then undone; a report made and deleted", async () => {
    const { s, place, tempId, now } = await guest();
    await place(tempId());
    const gone = await s.send([{ op: "delete", kind: "orders", id: "1001", from: "pending", reason: "made by mistake" } as never]);
    expect([gone.result, now()]).toEqual(["ok", [[1001, "cancelled", true, "made by mistake"]]]);
    expect((await s.send([{ op: "undelete", kind: "orders", id: "1001" } as never])).result).toBe("ok");
    expect(now()).toEqual([[1001, "pending", false, ""]]);
    s.useKind("reports");
    await settle();
    const r = await s.addItem("reports", tempId(), { name: "Month", section: 7, range: 2, format: 0, columns: ["number"] } as never);
    expect(r.result).toBe("ok");
    expect(s.kindNow("reports")).toMatchObject([{ name: "Month" }]);
    await s.removeItem("reports", s.kindNow("reports")![0].id as never);
    expect(s.kindNow("reports")).toEqual([]);
  });
});

describe("the tour", () => {
  it("shows its made-up store and changes it in this tab only", async () => {
    const s = await browser({ tour: true, kept: { "bastah-account": "a@x.com", "acct:a@x.com:seen-goal": "11", "seen-goal": "22" } });
    s.useKind("goal");
    await settle();
    expect(s.useKind("goal").value).toEqual({ amount: 2500 });
    expect(await s.change("goal", { amount: 2500 }, { amount: 3000 })).toEqual({ result: "ok", data: {} });
    expect(await s.change("pause", { on: false, ready: false }, { on: true, ready: false })).toEqual({ result: "ok", data: {} });
    await s.reload();
    expect(s.kindNow("goal")).toEqual({ amount: 3000 });
    expect(Object.fromEntries(win.localStorage.kept)).toEqual({ "bastah-account": "a@x.com", "acct:a@x.com:seen-goal": "11", "seen-goal": "22" });
    expect(JSON.parse(win.sessionStorage.kept.get("bastah-demo-data") ?? "{}").local["seen-goal"]).toBe("3000");
  });

  it("written again in another language: its changes go, here too", async () => {
    const s = await browser({ tour: true });
    s.useKind("goal");
    await settle();
    await s.change("goal", { amount: 2500 }, { amount: 3000 });
    s.reseedDemo("en");
    expect(s.useKind("goal").state).toBe("loading");
    await settle();
    const { goal } = await import("../demoData").then((d) => ({ goal: Number(d.demoSeed("en").local["seen-goal"]) }));
    expect(s.kindNow("goal")).toEqual({ amount: goal });
    expect(goal).not.toBe(3000);
  });
});

describe("the tour's language", () => {
  it("stays with its data, so a page opened again in it keeps what the visitor changed", async () => {
    const s = await browser();
    expect(s.tourLang()).toBeNull();
    s.startDemo("en");
    s.installDemoIfActive();
    expect(s.tourLang()).toBe("en");
    s.reseedDemo("ar");
    expect(s.tourLang()).toBe("ar");
    expect(JSON.parse(win.sessionStorage.kept.get("bastah-demo-data")!).lang).toBe("ar");
  });
});
