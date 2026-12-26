/* A guest's store and the tour's made-up one (backend.ts local): changed by the same rules as a real one, kept in this
   browser (the tour's in this tab only), and nothing is ever sent. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { guestStore } from "../guestFixture";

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

const guest = guestStore();
const GUEST_KEY = "bastah-guest-store";

/** A browser just opened: the site's code read again, its storage empty or as given (`guest`: the store kept here) */
async function browser(o: { tour?: boolean; kept?: Record<string, string>; guest?: Record<string, string> } = {}) {
  vi.resetModules();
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
  Object.entries(o.guest ?? {}).forEach(([k, v]) => guestStore(() => local).set(k, v));
  win = Object.assign(new EventTarget(), { localStorage: local, sessionStorage: session, location: new URL("https://x.test/dashboard") });
  Object.assign(globalThis, { Storage: FakeStorage, localStorage: local, sessionStorage: session, window: win, document: Object.assign(new EventTarget(), { visibilityState: "visible" }) });
  vi.stubGlobal("BroadcastChannel", undefined);
  vi.stubGlobal("fetch", async (url: string) => (fetched.push(url), new Response("{}", { status: 200 })));
  const sandbox = await import("../demoSandbox");
  const start = await import("../tourStart");
  if (o.tour) {
    session.setItem("bastah-demo", "1");
    session.setItem("bastah-demo-data", JSON.stringify({ values: { "seen-goal": "2500" }, local: {}, tab: {}, v: sandbox.DEMO_SEED_VERSION }));
    start.installDemoIfActive();
  } else sandbox.installAccounts();
  return { ...(await import("./memory")), ...sandbox, ...start };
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
    const s = await browser({ guest: { "seen-goal": "70" } });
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
    const s = await browser({ guest: { "seen-goal": "70" } });
    await s.reload();
    guest.set("seen-goal", "80");
    expect(await s.change("goal", { amount: 70 }, { amount: 90 })).toEqual({ result: "changed" });
    expect(s.kindNow("goal")).toEqual({ amount: 80 });
    expect(guest.get("seen-goal")).toBe("80");
  });

  it("another tab's change is read again when the browser tells of it", async () => {
    const s = await browser({ guest: { "seen-goal": "70" } });
    s.useKind("goal");
    await settle();
    guest.set("seen-goal", "80");
    win.dispatchEvent(Object.assign(new Event("storage"), { key: "seen-example", storageArea: win.localStorage }));
    await settle();
    expect(s.kindNow("goal")).toEqual({ amount: 70 });
    win.dispatchEvent(Object.assign(new Event("storage"), { key: GUEST_KEY, storageArea: win.localStorage }));
    await settle();
    expect(s.kindNow("goal")).toEqual({ amount: 80 });
  });

  it("no room in this browser: refused, and what it showed is taken off", async () => {
    const s = await browser({ guest: { "seen-goal": "70" } });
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
    const s = await browser({ guest: { "seen-reminders": JSON.stringify([row(1), row(2), row(3)]) } });
    expect(await s.ready("reminders")).toBe(true);
    const off = { ...row(2), active: false };
    expect(await s.setItem("reminders", row(2), off)).toEqual({ result: "ok", data: {}, items: { reminders: [{ id: "2", at: 1, value: off }] } });
    expect((await s.removeItem("reminders", 1)).result).toBe("ok");
    expect(s.kindNow("reminders")).toEqual([off, row(3)]);
    expect((await s.restoreItem("reminders", 1)).result).toBe("ok");
    expect(s.kindNow("reminders")).toEqual([row(1), off, row(3)]);
    expect(JSON.parse(guest.get("seen-reminders") ?? "")).toEqual([row(1), off, row(3)]);
    expect(await s.setItem("reminders", row(2), { ...row(2), active: true, name: "New" })).toMatchObject({ result: "ok" });
    guest.set("seen-reminders", JSON.stringify([row(1)]));
    expect(await s.setItem("reminders", row(3), { ...row(3), name: "New" })).toEqual({ result: "changed", items: { reminders: [{ id: "3", at: -1, value: null }] } });
    expect(s.kindNow("reminders")).toEqual([row(1)]);
  });

  it("no room for two kinds sent together: neither is kept", async () => {
    const s = await browser({ guest: { "seen-goal": "70" } });
    await s.ready("goal", "qr");
    full = true;
    const also = [{ op: "set", kind: "qr" as const, id: "main", was: { logo: false }, set: { logo: true } }];
    expect(await s.change("goal", { amount: 70 }, { amount: 90 }, { also })).toEqual({ result: "refused" });
    expect([guest.get("seen-goal"), guest.get("seen-store-qr")]).toEqual(["70", null]);
    expect([s.kindNow("goal"), s.kindNow("qr")]).toEqual([{ amount: 70 }, { logo: false, color: "ink" }]);
    full = false;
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
    const s = await browser({ guest: { "seen-setup": JSON.stringify({ name: "Olive", phone: "0791234567", pickup: true, pays: ["cash"] }) } });
    const { linkOp, stepOp } = await import("./setup");
    const { loadSetup } = await import("../setup");
    await s.ready("setup");
    const was = s.kindNow("setup")!;
    expect(await s.change("setup", was, { ...was, name: "Green", delivery: { pickup: false, shipping: null } }, { also: [stepOp(1)] })).toEqual({ result: "ok", data: {} });
    expect(await s.send([linkOp("", "green")])).toEqual({ result: "ok", data: {} });
    /* his first product and his first design finish their steps, as on the server */
    const { addOf } = await import("./products");
    const { tempId } = await import("../storefront/previewCheckout");
    expect((await s.send([{ op: "add", kind: "products", id: tempId(), ...addOf({ id: 1, name: "Oud", price: 10, quantity: 5, kind: "standard" } as never) } as never])).result).toBe("ok");
    const { defaultConfig } = await import("../storefront/config");
    const { designFrom } = await import("../storefront/designFrom");
    const { designMine } = await import("./design");
    const op = { op: "publish" as const, kind: "design" as const, id: "main" as const, v: "", config: designFrom(defaultConfig) };
    expect((await s.send([op], { mine: designMine(op) })).result).toBe("ok");
    await s.reload();
    expect(JSON.parse(guest.get("seen-setup")!)).toMatchObject({ name: "Green", slug: "green", pickup: false, shipping: null, pays: ["cash"], done: [true, false, true, true, false, true] });
    expect(loadSetup()).toMatchObject({ name: "Green", slug: "green", done: [true, false, true, true, false, true] });
  });

  it("is never carried to an account that signs in", async () => {
    const s = await browser({ guest: { "seen-goal": "70" } });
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
  const stock = () => JSON.parse(guest.get("seen-products")!)[0].quantity as number;
  const move = (id: number, from: string, to: string) => ({ op: "move" as const, kind: "orders" as const, id: String(id), moves: [{ id, from, to }] });
  async function opened(more: Record<string, string> = {}, beside: Record<string, string> = {}) {
    const s = await browser({ guest: { ...kept, "seen-setup": JSON.stringify(setup), ...more }, kept: beside });
    s.useKind("orders");
    await settle();
    const { placeInPreview, tempId } = await import("../storefront/previewCheckout");
    const place = (id: string, shown = 20, form: object = {}, page: object = {}) => placeInPreview(id, { ...cart, ...form } as never, shown, page as never);
    return { s, place, tempId, now: () => (s.kindNow("orders") ?? []).map((o) => [o.id, o.status, !!o.archived, o.deletedWhy ?? ""]) };
  }

  it("one from his preview: priced from his products, once for one form, and its steps move the stock", async () => {
    const { s, place, tempId, now } = await opened();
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

  it("one shown with free delivery is not placed with a fee to be confirmed", async () => {
    const { place, tempId, now } = await opened({ "seen-setup": JSON.stringify({ ...setup, shipping: { mode: "own" } }) });
    const to = { fulfil: "delivery", city: "Amman", address: "Street 5" };
    expect(await place(tempId(), 20, to, { terms: {}, feeOpen: false })).toMatchObject({ result: "refused", code: "delivery", said: { ask: true } });
    expect(now()).toEqual([]);
    expect(await place(tempId(), 20, to, { terms: {}, feeOpen: true })).toMatchObject({ result: "ok", data: { placed: { feeOpen: true } } });
  });

  it("one from a made-up store stays on the page, priced as the page shows it, whatever number its product has", async () => {
    const sale = JSON.stringify([{ id: "c1", code: "TEN10", kind: "percent", value: 10, minOrder: 0, active: true, used: 0 }]);
    const { s, place, tempId, now } = await opened({ "seen-coupons": sale });
    expect(await s.ready("products", "discounts")).toBe(true);
    const before = Object.fromEntries(win.localStorage.kept);
    const page = { madeUp: true, categories: [], discounts: JSON.parse(sale), terms: { fee: 0, feeAsk: false, covered: false }, to: { customer: "Sara Ali", phone: "+962791112223", email: "", fulfil: "pickup", city: "", address: "", note: "", deliveryNote: "", pay: "cash" } };
    /* his own product 1 is another thing, at another price */
    const line = { id: 1, qty: 2, sample: { name: "Theme sample", price: 7.5, cats: [] } };
    expect(await place(tempId(), 13.5, { lines: [line], code: "TEN10" }, page)).toMatchObject({ result: "ok", data: { placed: { total: 13.5, items: [{ name: "Theme sample", qty: 2, price: 7.5 }] } } });
    expect(await place(tempId(), 15, { lines: [{ ...line, id: -1 }] }, page)).toMatchObject({ result: "ok", data: { placed: { total: 15 } } });
    expect([now(), Object.fromEntries(win.localStorage.kept)]).toEqual([[], before]);
  });

  it.each([["in Deleted products", { deletedAt: 5 }], ["hidden", { hidden: true }]])("samples ordered in his preview while his only product is %s", async (_, x) => {
    const { s, place, tempId, now } = await opened({ "seen-products": JSON.stringify([{ id: 1, name: "Oud", price: 10, quantity: 5, kind: "standard", ...x }]) });
    expect(await s.ready("products")).toBe(true);
    expect(await place(tempId(), 14, { lines: [{ id: -1, qty: 2, sample: { name: "Sample", price: 7, cats: [] } }] })).toMatchObject({ result: "ok", data: { placed: { total: 14, items: [{ name: "Sample" }] } } });
    expect(now()).toHaveLength(1);
  });

  it("one added by hand keeps a tax rate only once Bastah's settings were heard, never one from an old copy", async () => {
    const { SALES_TAX_DEFAULTS } = await import("../diwan/platformSettings");
    const tax = (standard: number) => ({ sales_tax: { rates: [standard, 0], standard } });
    const { s, tempId } = await opened({ "seen-invoice": JSON.stringify({ taxOn: true, taxNumber: "12345678" }) }, { "bastah-platform": JSON.stringify(tax(400)) });
    const add = async () => {
      const r = await s.send([{ op: "add", kind: "orders", id: tempId(), value: { customer: "Ali Ahmad", phone: "0791234567", way: "pickup", pay: "cash", lines: [{ id: 1, qty: 1 }] }, expect: 10 } as never]);
      expect(r.result).toBe("ok");
      return s.kindNow("orders")![0];
    };
    const { publicSettings, refreshPublicSettings } = await import("../platformPublic");
    expect(publicSettings().sales_tax.standard).toBe(400);
    const early = await add();
    expect(early.taxNumber).toBe("12345678");
    expect(early.items![0]).not.toHaveProperty("vatBp");
    vi.stubGlobal("fetch", async () => Response.json(tax(800)));
    await refreshPublicSettings(true);
    expect((await add()).items![0]).toMatchObject({ vatBp: 800 });
    expect(SALES_TAX_DEFAULTS.standard).not.toBe(800);
  });

  it("a move shows at once, and goes back when it is refused", async () => {
    const { s, place, tempId, now } = await opened();
    await place(tempId());
    guest.set("seen-products", JSON.stringify([{ id: 1, name: "Oud", price: 10, quantity: 1, kind: "standard" }]));
    const { ownMove } = await import("./ownOrders");
    const sent = s.send([move(1001, "pending", "processing") as never], { show: (l) => (l as never[]).map((o) => ownMove(o, "processing", Date.now()).next) as never });
    expect(s.useKind("orders").shown.map((o) => o.status)).toEqual(["processing"]);
    expect(await sent).toMatchObject({ result: "refused", code: "no-stock" });
    expect([s.useKind("orders").shown.map((o) => o.status), now()]).toEqual([["pending"], [[1001, "pending", false, ""]]]);
  });

  it("deleted with its reason, then undone; a report made and deleted", async () => {
    const { s, place, tempId, now } = await opened();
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
    expect(JSON.parse(win.sessionStorage.kept.get("bastah-demo-data") ?? "{}").values["seen-goal"]).toBe("3000");
  });

  it("written again in another language: its changes go, here too", async () => {
    const s = await browser({ tour: true });
    s.useKind("goal");
    await settle();
    await s.change("goal", { amount: 2500 }, { amount: 3000 });
    s.reseedDemo("en");
    expect(s.useKind("goal").state).toBe("loading");
    await settle();
    const { goal } = await import("../demoData").then((d) => ({ goal: Number(d.demoSeed("en").values["seen-goal"]) }));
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
