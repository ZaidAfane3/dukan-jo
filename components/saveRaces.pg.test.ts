/* The saving engine (serverSync.ts, accounts.ts, demoSandbox.ts), and the changes sent one at a time (store/memory.ts),
   against the real app/api/store routes on a real Postgres: a change saved while the store is still arriving, a link or switch that could not be saved over a change still waiting,
   and a store too big for the browser. It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the
   environment of a database on this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_saves_test npx vitest run components/saveRaces.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Kind, Kinds } from "@/components/store/kinds";
import "@/components/oldEngineKeys";

const ok = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();
const HOST = "localhost:3999";
const local = new Map<string, string>();
const session = new Map<string, string>();
/* how many characters this browser keeps */
let room = Infinity;
const setupOf = (o: object = {}) => JSON.stringify({ name: "Old", slug: "", pickup: true, pays: ["cash"], done: [true, true, false], ...o });
const pause = (on: boolean) => JSON.stringify({ on, message: { en: "", ar: "" } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe.skipIf(!ok)("saves that meet something else, on a local Postgres", () => {
  type Account = { id: string; email: string; cookie: string };
  let pool: import("pg").Pool;
  let route: typeof import("@/app/api/store/route");
  let one: typeof import("@/app/api/store/change/[kind]/[id]/route");
  let kinds: typeof import("@/app/api/store/kinds/route");
  let me: typeof import("@/app/api/auth/me/route");
  let auth: typeof import("@/server/auth");
  let n = Date.now() % 1_000_000_000;
  let cookie = "";
  let slow = 0;
  /* what a save, or a change on its own, meets before the server: a status, no connection, or nothing */
  let put: null | (() => Response | "down" | "lost" | Promise<null> | null) = null;
  /* the first answer lost, the same sent again answered */
  const lostOnce = () => {
    let first = true;
    return () => (first ? ((first = false), "lost" as const) : null);
  };
  let win: EventTarget & { location: { reloads: number } };
  let said: string[] = [];
  let note = false;

  const req = (path: string, method: string, body?: string, h: Record<string, string> = {}, c = cookie) =>
    new NextRequest(`http://${HOST}${path}`, { method, headers: { host: HOST, origin: `http://${HOST}`, cookie: c, "content-type": "application/json", "x-forwarded-for": `10.6.0.${++n % 250}`, ...h }, ...(body === undefined ? {} : { body }) });

  async function account(data: Record<string, unknown>): Promise<Account> {
    const k = ++n;
    const email = `z${k}@example.test`;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [email, `+9628${k}`])).rows[0].id);
    for (const [key, v] of Object.entries(data)) await pool.query(`INSERT INTO store_data (account_id, key, value, plain_len) VALUES ($1, $2, $3, 1)`, [id, key, typeof v === "string" ? v : JSON.stringify(v)]);
    await (await import("@/server/shops")).syncShopLocked(id);
    const res = NextResponse.json({});
    await auth.startSession(res, req("/", "POST", "{}"), id);
    return { id, email, cookie: res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ") };
  }
  const server = async (key: string) => ((await (await route.GET(req(`/api/store?keys=${key}`, "GET"))).json()) as { data: Record<string, string> }).data[key] ?? null;
  const otherDevice = async (set: Record<string, string>) => expect((await route.PUT(req("/api/store", "PUT", JSON.stringify({ set, remove: [] })))).status).toBe(200);

  /* the kinds that go one change at a time */
  const saved = async <K extends Kind>(kind: K) => ((await (await kinds.GET(req(`/api/store/kinds?of=${kind}`, "GET"))).json()) as { values: Kinds }).values[kind];
  const otherChange = async (kind: Kind, was: object, set: object) => expect((await one.POST(req(`/api/store/change/${kind}/main`, "POST", JSON.stringify({ do: [{ op: "set", kind, id: "main", was, set }] })))).status).toBe(200);

  /* a page load: the browser's storage stays, everything in memory is new */
  async function open(nav: "navigate" | "reload" = "navigate") {
    const store = (m: Map<string, string>, full: boolean) =>
      new (class Storage {
        get length() {
          return m.size;
        }
        key(i: number) {
          return [...m.keys()][i] ?? null;
        }
        getItem(k: string) {
          return m.get(k) ?? null;
        }
        setItem(k: string, v: string) {
          let used = k.length + v.length;
          m.forEach((x, y) => y !== k && (used += x.length + y.length));
          if (full && used > room) throw new Error("full");
          m.set(k, String(v));
        }
        removeItem(k: string) {
          m.delete(k);
        }
      })();
    const l = store(local, true);
    const s = store(session, false);
    /* one prototype for both, as in a browser: installAccounts changes it */
    Object.setPrototypeOf(s, Object.getPrototypeOf(l));
    const both = Object.getPrototypeOf(l) as Record<string, unknown>;
    const inSession = store(session, false);
    for (const name of ["getItem", "setItem", "removeItem", "key"]) {
      const [a, b] = [both[name], (Object.getPrototypeOf(inSession) as Record<string, unknown>)[name]] as ((...x: unknown[]) => unknown)[];
      both[name] = function (this: unknown, ...x: unknown[]) {
        return this === s ? b.apply(inSession, x) : a.apply(l, x);
      };
    }
    const w = Object.assign(new EventTarget(), {
      localStorage: l,
      sessionStorage: s,
      location: { pathname: "/settings", search: "", href: `http://${HOST}/settings`, origin: `http://${HOST}`, reloads: 0, reload() { this.reloads++; }, replace() {} },
    });
    win = w;
    class StorageEvent extends Event {
      key: string | null;
      storageArea: unknown;
      constructor(type: string, o?: { key?: string; storageArea?: unknown }) {
        super(type);
        this.key = o?.key ?? null;
        this.storageArea = o?.storageArea ?? null;
      }
    }
    vi.unstubAllGlobals();
    for (const [k, v] of Object.entries({ Storage: l.constructor, StorageEvent, localStorage: l, sessionStorage: s, window: w, document: Object.assign(new EventTarget(), { visibilityState: "visible", cookie: "" }), navigator: { cookieEnabled: false, onLine: true }, BroadcastChannel: undefined })) vi.stubGlobal(k, v);
    vi.spyOn(performance, "getEntriesByType").mockReturnValue([{ type: nav }] as unknown as PerformanceEntryList);
    vi.stubGlobal("fetch", async (url: string, o: { method?: string; body?: string; headers?: Record<string, string> } = {}) => {
      const isPut = o.method === "PUT";
      const isOne = url.startsWith("/api/store/change/");
      const met = isPut || isOne ? await put?.() : null;
      if (met === "down") throw new Error("offline");
      if (met instanceof Response) return met;
      const r = isOne ? await one.POST(req(url, "POST", o.body, o.headers)) : url.startsWith("/api/store/kinds") ? await kinds.GET(req(url, "GET", undefined, o.headers)) : url.startsWith("/api/store") ? await (isPut ? route.PUT : route.GET)(req(url, o.method ?? "GET", o.body, o.headers)) : url.startsWith("/api/auth/me") ? await me.GET(req(url, "GET", undefined, o.headers)) : new Response("{}", { status: 404 });
      if (met === "lost") throw new Error("lost");
      if ((url.startsWith("/api/store/kinds") || (!isPut && url === "/api/store")) && slow) await sleep(slow);
      return r;
    });
    vi.resetModules();
    const sandbox = await import("@/components/demoSandbox");
    sandbox.installAccounts();
    await import("@/components/oldEngineKeys");
    const sync = await import("@/components/serverSync");
    const accounts = await import("@/components/accounts");
    const memory = await import("@/components/store/memory");
    said = [];
    note = false;
    w.addEventListener(sync.SAVE_REFUSED, (e) => said.push(String((e as CustomEvent).detail)));
    w.addEventListener(sync.SAVE_WAITING, (e) => (note = (e as CustomEvent).detail === true));
    return { ...sync, ...accounts, memory, StorageEvent };
  }
  async function signedIn(data: Record<string, unknown>) {
    const a = await account(data);
    cookie = a.cookie;
    local.set("bastah-account", a.email);
    await (await open()).syncOnOpen();
    const page = await open("reload");
    await page.syncOnOpen();
    return { ...page, a, here: (k: string) => local.get(`acct:${a.email}:${k}`) ?? null };
  }
  const reloads = () => win.location.reloads;

  beforeAll(async () => {
    pool = await (await import("@/server/db")).db();
    [one, kinds] = [await import("@/app/api/store/change/[kind]/[id]/route"), await import("@/app/api/store/kinds/route")];
    [route, me, auth] = [await import("@/app/api/store/route"), await import("@/app/api/auth/me/route"), await import("@/server/auth")];
  }, 60_000);
  beforeEach(() => {
    local.clear();
    session.clear();
    room = Infinity;
    slow = 0;
    put = null;
  });
  afterAll(async () => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    await pool?.end();
  });

  it("a change saved while the store arrives stays, a key nobody touched takes the server's, and it loads again once", async () => {
    const p = (id: number, name: string) => ({ id, name, price: 5, quantity: 3, kind: "standard", created: id });
    const s = await signedIn({ "seen-setup": setupOf(), "seen-example": '{"on":false}', "seen-other": '{"v":1}', "seen-products": [p(1, "A")], "seen-gone": "1", "seen-tab": "1" });
    await otherDevice({ "seen-other": '{"v":2}' });
    slow = 1_500;
    const t = await open("reload");
    const load = t.syncOnOpen();
    await sleep(200);
    localStorage.setItem("seen-setup", setupOf({ name: "New" }));
    localStorage.setItem("seen-products", JSON.stringify([p(1, "A2"), p(2, "B")]));
    localStorage.removeItem("seen-gone");
    /* another tab of this browser, whose save is its own */
    local.set(`acct:${s.a.email}:seen-tab`, "2");
    expect(await t.sendNow()).toBe("ok");
    const before = localStorage.getItem("seen-example")!;
    localStorage.setItem("seen-example", '{"on":true}');
    expect(await t.saveNowWhy("seen-example", before)).toBe("ok");
    await load;
    expect(JSON.parse(s.here("seen-setup")!).name).toBe("New");
    expect(s.here("seen-example")).toBe('{"on":true}');
    expect(JSON.parse(s.here("seen-products")!)).toHaveLength(2);
    expect(s.here("seen-gone")).toBeNull();
    expect(s.here("seen-tab")).toBe("2");
    expect(s.here("seen-other")).toBe('{"v":2}');
    expect(reloads()).toBe(1);
    slow = 0;
    const next = await open("reload");
    await next.syncOnOpen();
    expect(reloads()).toBe(0);
    /* the products go on from the version their own save gave: nothing comes back "stale" */
    localStorage.setItem("seen-products", JSON.stringify([p(1, "A3"), p(2, "B")]));
    localStorage.setItem("seen-setup", JSON.stringify({ ...JSON.parse(localStorage.getItem("seen-setup")!), phone: "0790000000" }));
    expect(await next.sendNow()).toBe("ok");
    expect(JSON.parse((await server("seen-setup"))!)).toMatchObject({ name: "New", phone: "0790000000" });
    expect(JSON.parse((await server("seen-products"))!).map((x: { name: string }) => x.name)).toEqual(["A3", "B"]);
    expect(said).toEqual([]);
  }, 30_000);

  it("a goal changed while the values are read stays, and what another device changed comes in", async () => {
    const s = await signedIn({ "seen-setup": setupOf(), "seen-goal": "100" });
    await s.memory.ready("goal", "qr");
    await otherChange("qr", { color: "ink" }, { color: "brand" });
    slow = 800;
    const read = s.memory.reload();
    await sleep(200);
    expect(await s.memory.change("goal", { amount: 100 }, { amount: 250 })).toEqual({ result: "ok", data: {} });
    expect(s.memory.kindNow("goal")).toEqual({ amount: 250 });
    await read;
    expect(s.memory.kindNow("goal")).toEqual({ amount: 250 });
    expect(s.memory.kindNow("qr")!.color).toBe("brand");
    expect(await saved("goal")).toEqual({ amount: 250 });
    expect(reloads()).toBe(0);
  }, 30_000);

  it("only products changed meanwhile: taken live, without the older copy", async () => {
    const s = await signedIn({ "seen-products": [{ id: 1, name: "A", price: 5, quantity: 3, kind: "standard" }] });
    slow = 1_200;
    const t = await open("reload");
    const load = t.syncOnOpen();
    await sleep(100);
    localStorage.setItem("seen-products", JSON.stringify([{ id: 1, name: "Z", price: 5, quantity: 3, kind: "standard" }]));
    expect(await t.sendNow()).toBe("ok");
    await load;
    expect(JSON.parse(s.here("seen-products")!)[0].name).toBe("Z");
    expect(reloads()).toBe(0);
  }, 30_000);

  for (const how of ["busy", "down"] as const)
    it(`a link that could not be saved leaves the change waiting under it (${how})`, async () => {
      const s = await signedIn({ "seen-setup": setupOf() });
      put = () => (how === "down" ? "down" : new Response("{}", { status: 503 }));
      localStorage.setItem("seen-setup", setupOf({ name: "New" }));
      expect(await s.sendNow()).toBe("waiting");
      for (let i = 0; i < 2; i++) {
        const before = localStorage.getItem("seen-setup")!;
        localStorage.setItem("seen-setup", setupOf({ name: "New", slug: `link-${n}` }));
        expect(await s.saveNowWhy("seen-setup", before)).toBe("offline");
        expect(s.here("seen-setup")).toBe(setupOf({ name: "New" }));
        expect([...s.waitingKeys()]).toEqual(["seen-setup"]);
        expect(local.get(`bastah-outbox:${s.a.email}`)).toContain("seen-setup");
        expect(note).toBe(true);
      }
      /* the tab closes, and the connection is back at the next load */
      put = null;
      const t = await open();
      await t.syncOnOpen();
      expect(await t.sendAllWaiting()).toBe(true);
      expect(JSON.parse((await server("seen-setup"))!)).toMatchObject({ name: "New", slug: "" });
    }, 30_000);

  it("a taken link keeps the change waiting under it", async () => {
    const slug = `taken-${++n}`;
    await account({ "seen-setup": setupOf({ slug }) });
    const s = await signedIn({ "seen-setup": setupOf() });
    put = () => "down";
    localStorage.setItem("seen-setup", setupOf({ name: "New" }));
    await s.sendNow();
    put = null;
    const before = localStorage.getItem("seen-setup")!;
    localStorage.setItem("seen-setup", setupOf({ name: "New", slug }));
    expect(await s.saveNowWhy("seen-setup", before)).toBe("refused");
    expect(await s.sendNow({ linkAside: true })).toBe("ok");
    expect(JSON.parse((await server("seen-setup"))!)).toMatchObject({ name: "New", slug: "" });
    expect(said).toEqual(["slug-taken"]);
    expect(note).toBe(false);
  }, 30_000);

  it("a third change made while the link is on its way is kept, without the link", async () => {
    const s = await signedIn({ "seen-setup": setupOf() });
    put = () => "down";
    localStorage.setItem("seen-setup", setupOf({ name: "New" }));
    await s.sendNow();
    put = () => sleep(400).then(() => { throw new Error("offline"); });
    const before = localStorage.getItem("seen-setup")!;
    const linked = { name: "New", slug: `link-${n}`, done: [true, true, true] };
    localStorage.setItem("seen-setup", setupOf(linked));
    const save = s.saveNowWhy("seen-setup", before);
    await sleep(100);
    localStorage.setItem("seen-setup", setupOf({ ...linked, phone: "0791111111" }));
    expect(await save).toBe("offline");
    put = null;
    await s.sendNow();
    expect(JSON.parse((await server("seen-setup"))!)).toEqual(JSON.parse(setupOf({ name: "New", phone: "0791111111" })));
  }, 30_000);

  it("a key saved on its own with nothing waiting under it is undone, not sent later", async () => {
    const s = await signedIn({ "seen-example": '{"on":false}' });
    put = () => "down";
    localStorage.setItem("seen-example", '{"on":true}');
    expect(await s.saveNowWhy("seen-example", '{"on":false}')).toBe("offline");
    expect(s.here("seen-example")).toBe('{"on":false}');
    expect(s.waitingKeys().size).toBe(0);
  }, 30_000);

  it("a pause that did not reach the server: the store is shown open, and is never closed later by itself", async () => {
    const s = await signedIn({ "seen-setup": setupOf(), "seen-maintenance": pause(false) });
    await s.memory.ready("pause");
    put = () => "down";
    const now = s.memory.kindNow("pause")!;
    expect(await s.memory.change("pause", now, { ...now, on: true })).toEqual({ result: "offline" });
    expect(s.memory.kindNow("pause")).toEqual({ on: false, ready: false });
    expect(s.waitingKeys().size).toBe(0);
    expect(s.here("seen-maintenance")).toBeNull();
    put = null;
    const t = await open();
    await t.syncOnOpen();
    expect(await t.sendAllWaiting()).toBe(true);
    await t.memory.ready("pause");
    expect([await saved("pause"), t.memory.kindNow("pause")]).toEqual([{ on: false, ready: false }, { on: false, ready: false }]);
  }, 30_000);

  it("a list this browser has no room for is said, never saved over, and comes back once it fits", async () => {
    const orders = Array.from({ length: 300 }, (_, i) => ({ id: 1001 + i, customer: "N".repeat(900), created: i + 1, status: "pending", items: [], total: 1 }));
    const pages = [{ id: 1, title: "x".repeat(60_000) }];
    room = 200_000;
    const s = await signedIn({ "seen-orders": orders, "seen-example": '{"on":false}', "seen-big": "b".repeat(60_000), "seen-setup": setupOf() });
    expect(s.here("seen-orders")).toBeNull();
    expect(s.here("seen-big")).toHaveLength(60_000);
    expect(s.noRoomKeys()).toEqual(["seen-orders"]);
    expect(said).toContain("no-room");
    /* every load after says it, and none loads again for ever */
    for (const nav of ["reload", "navigate"] as const) {
      const t = await open(nav);
      await t.syncOnOpen();
      expect(reloads()).toBe(0);
      expect(said).toEqual(["no-room"]);
    }
    const t = await open();
    await t.syncOnOpen();
    expect(() => localStorage.setItem("seen-orders", JSON.stringify([{ id: 9001 }]))).toThrow();
    expect(await t.sendNow()).toBe("refused");
    localStorage.removeItem("seen-orders");
    expect(await t.saveNowWhy("seen-orders", "[]")).toBe("refused");
    expect(JSON.parse((await server("seen-orders"))!)).toHaveLength(300);
    /* what fits still works */
    await sleep(1_100);
    localStorage.setItem("seen-example", '{"on":true}');
    expect(await t.sendNow()).toBe("ok");
    expect(await server("seen-example")).toBe('{"on":true}');
    /* a browser with room */
    room = Infinity;
    const u = await open("reload");
    await u.syncOnOpen();
    expect(reloads()).toBe(1);
    const v = await open("reload");
    await v.syncOnOpen();
    expect(v.noRoomKeys()).toEqual([]);
    localStorage.setItem("seen-orders", JSON.stringify([{ ...orders[0], status: "delivered" }, ...orders.slice(1)]));
    expect(await v.sendNow()).toBe("ok");
    expect(JSON.parse((await server("seen-orders"))!)).toHaveLength(300);
    /* a new list too big never pushes out one that was here */
    room = [...local].reduce((t, [k, x]) => t + k.length + x.length, 0) + 5_000;
    await otherDevice({ "seen-example-list": JSON.stringify(pages) });
    const w = await open("reload");
    await w.syncOnOpen();
    expect(s.here("seen-orders")).not.toBeNull();
    expect(w.noRoomKeys()).toEqual(["seen-example-list"]);
  }, 60_000);

  const bigOrders = (count: number) => Array.from({ length: count }, (_, i) => ({ id: 1001 + i, customer: "N".repeat(900), created: i + 1, status: "pending", items: [], total: 1 }));
  /* what this browser keeps now, and `more` */
  const roomFor = (more: number) => (room = [...local].reduce((t, [k, x]) => t + k.length + x.length, 0) + more);
  const count = async (k: string) => (JSON.parse((await server(k)) ?? "[]") as unknown[]).length;
  const row = (i: number) => ({ id: `c${i}`, code: `CODE${i}`, created: i, used: 0 });

  it("no room: another tab touching the list while the store loads never clears its mark, nor saves over the server's", async () => {
    room = 200_000;
    const s = await signedIn({ "seen-orders": bigOrders(300), "seen-setup": setupOf() });
    expect(s.noRoomKeys()).toEqual(["seen-orders"]);
    slow = 300;
    const t = await open("reload");
    const load = t.syncOnOpen();
    await sleep(100);
    win.dispatchEvent(new t.StorageEvent("storage", { key: `acct:${s.a.email}:seen-orders`, storageArea: (win as unknown as Window).localStorage }));
    await load;
    expect(t.noRoomKeys()).toEqual(["seen-orders"]);
    expect(() => localStorage.setItem("seen-orders", JSON.stringify([{ id: 1, created: 9 }]))).toThrow();
    expect(await count("seen-orders")).toBe(300);
  }, 60_000);

  it("a list made by a page that never saw the server's is merged with it, never put over it", async () => {
    const s = await signedIn({ "seen-example-list": [], "seen-setup": setupOf() });
    await otherDevice({ "seen-example-list": JSON.stringify([1, 2, 3].map(row)) });
    local.delete(`bastah-base:${s.a.email}`);
    const t = await open();
    await t.syncOnOpen();
    localStorage.setItem("seen-example-list", JSON.stringify([row(9)]));
    await t.sendNow();
    await t.sendAllWaiting();
    expect(JSON.parse((await server("seen-example-list"))!).map((c: { code: string }) => c.code).sort()).toEqual(["CODE1", "CODE2", "CODE3", "CODE9"]);
    expect(JSON.parse(s.here("seen-example-list")!)).toHaveLength(4);
    /* it has seen them now: deleting them all is kept, and so is a new one after */
    localStorage.setItem("seen-example-list", "[]");
    expect(await t.sendNow()).toBe("ok");
    expect(await count("seen-example-list")).toBe(0);
    localStorage.setItem("seen-example-list", JSON.stringify([row(5)]));
    expect(await t.sendNow()).toBe("ok");
    expect(await count("seen-example-list")).toBe(1);
    /* and removing the whole key */
    localStorage.removeItem("seen-example-list");
    expect(await t.sendNow()).toBe("ok");
    expect(await server("seen-example-list")).toBeNull();
  }, 60_000);

  it("a removal by a page that never saw the server's list keeps it, and brings it back here", async () => {
    const s = await signedIn({ "seen-example-list": [], "seen-setup": setupOf() });
    await otherDevice({ "seen-example-list": JSON.stringify([1, 2].map(row)) });
    local.delete(`bastah-base:${s.a.email}`);
    const t = await open();
    await t.syncOnOpen();
    localStorage.removeItem("seen-example-list");
    await t.sendNow();
    expect(await count("seen-example-list")).toBe(2);
    expect(JSON.parse(s.here("seen-example-list")!)).toHaveLength(2);
  }, 60_000);

  it("a merged list with no room here leaves the server's whole and is marked", async () => {
    const s = await signedIn({ "seen-setup": setupOf() });
    await otherDevice({ "seen-orders": JSON.stringify(bigOrders(300)) });
    local.delete(`bastah-base:${s.a.email}`);
    const t = await open();
    await t.syncOnOpen();
    roomFor(50_000);
    localStorage.setItem("seen-orders", JSON.stringify([{ ...bigOrders(1)[0], customer: "mine", created: 99_999 }]));
    expect(await t.sendNow()).toBe("refused");
    expect(await count("seen-orders")).toBe(300);
    expect(t.noRoomKeys()).toEqual(["seen-orders"]);
  }, 60_000);

  it("a new store's first lists are saved as they are", async () => {
    const s = await signedIn({});
    localStorage.setItem("seen-example-list", JSON.stringify([row(1)]));
    localStorage.setItem("seen-orders", JSON.stringify(bigOrders(1)));
    expect(await s.sendNow()).toBe("ok");
    expect(await count("seen-example-list")).toBe(1);
    expect(await count("seen-orders")).toBe(1);
    expect(said).toEqual([]);
  }, 60_000);

  it("the server merges a list from an open page of the version before, which names none it never saw", async () => {
    const s = await signedIn({ "seen-example-list": [1, 2, 3].map(row) });
    const send = (body: object, h: Record<string, string>) => route.PUT(req("/api/store", "PUT", JSON.stringify(body), h));
    const r = await send({ set: { "seen-example-list": JSON.stringify([row(9)]) }, remove: [] }, { "x-dukkan-client": "1", "x-dukkan-account": encodeURIComponent(s.a.email) });
    expect(JSON.parse(((await r.json()) as { rewritten: Record<string, string> }).rewritten["seen-example-list"])).toHaveLength(4);
    expect(await count("seen-example-list")).toBe(4);
  }, 60_000);

  it("the account's new email keeps the versions and the outbox in a nearly full browser", async () => {
    const s = await signedIn({ "seen-example-list": Array.from({ length: 300 }, (_, i) => row(i)), "seen-setup": setupOf() });
    put = () => "down";
    localStorage.setItem("seen-example", '{"on":true}');
    await s.sendNow();
    local.set(`bastah-ticket-drafts:${s.a.email}`, "draft");
    roomFor(40);
    const to = `a-much-longer-name-${s.a.email}`;
    s.renameAccount(s.a.email, to);
    const bases = JSON.parse(local.get(`bastah-base:${to}`)!) as Record<string, { v: string }>;
    expect(bases["seen-example-list"].v).toBeTruthy();
    expect(local.get(`bastah-outbox:${to}`)).toContain("seen-example");
    expect(local.get(`bastah-ticket-drafts:${to}`)).toBe("draft");
    expect([...local.keys()].filter((k) => k.startsWith("bastah-") && k.endsWith(`:${s.a.email}`) && !k.includes(to))).toEqual([]);
  }, 60_000);

  it("a full browser says it was not saved at every press, and the link is not shown as done; the switch needs no room here", async () => {
    const s = await signedIn({ "seen-setup": setupOf(), "seen-maintenance": pause(true), "seen-example": '{"on":false}' });
    await s.memory.ready("pause");
    roomFor(5);
    const { canUndo, offerUndo, undoShowing } = await import("@/components/undo");
    const { saveSetup } = await import("@/components/setup");
    const { openStore, undoStatus } = await import("@/components/StoreStatus");
    for (let i = 1; i <= 3; i++) {
      const offered = offerUndo({ scope: "x", label: () => "Saved", undo: () => true });
      expect(() => localStorage.setItem("seen-example", JSON.stringify({ on: true, x: "y".repeat(100) }))).toThrow();
      expect([undoShowing(offered), undoShowing(offerUndo({ scope: "x", label: () => "Saved", undo: () => true })), canUndo()]).toEqual([false, false, false]);
      expect(await s.sendNow()).toBe("refused");
      expect(said).toEqual(Array(i).fill("too-big"));
      await sleep(1_050);
    }
    /* once a press with nothing failing: saved */
    expect(await s.sendNow()).toBe("ok");
    const before = localStorage.getItem("seen-setup")!;
    expect(saveSetup({ ...JSON.parse(before), slug: `link-${n}`, description: "d".repeat(200) })).toBe(false);
    expect(await s.saveNowWhy("seen-setup", before)).toBe("refused");
    expect(JSON.parse((await server("seen-setup"))!).slug).toBe("");
    roomFor(0);
    expect(await openStore()).toEqual({ result: "ok", data: {} });
    expect((await saved("pause")).on).toBe(false);
    expect(await undoStatus(false)).toBe(true);
    expect((await saved("pause")).on).toBe(true);
  }, 60_000);

  it("a link or a switch the server kept though its answer was lost is saved", async () => {
    const s = await signedIn({ "seen-setup": setupOf(), "seen-maintenance": pause(false) });
    await s.memory.ready("pause");
    const { undoStatus } = await import("@/components/StoreStatus");
    put = () => "lost";
    const before = localStorage.getItem("seen-setup")!;
    const linked = setupOf({ slug: `kept-${n}` });
    localStorage.setItem("seen-setup", linked);
    expect(await s.saveNowWhy("seen-setup", before)).toBe("ok");
    expect(s.here("seen-setup")).toBe(linked);
    expect(s.waitingKeys().size).toBe(0);
    put = lostOnce();
    expect(await undoStatus(false)).toBe(true);
    expect([(await saved("pause")).on, s.memory.kindNow("pause")!.on]).toEqual([true, true]);
    /* with an earlier change still waiting under it */
    put = () => "down";
    const named = setupOf({ slug: `kept-${n}`, name: "New" });
    localStorage.setItem("seen-setup", named);
    await s.sendNow();
    put = () => "lost";
    const both = { slug: `kept2-${n}`, name: "New" };
    localStorage.setItem("seen-setup", setupOf(both));
    expect(await s.saveNowWhy("seen-setup", named)).toBe("ok");
    expect(JSON.parse((await server("seen-setup"))!)).toMatchObject(both);
  }, 60_000);

  it("the last product id and order number only go up, here and on the server", async () => {
    const s = await signedIn({ "seen-products": [], "seen-example-list": [], "seen-product-last-id": "3", "seen-order-last-number": "1003" });
    await otherDevice({ "seen-product-last-id": "6", "seen-order-last-number": "1009" });
    await s.pullOnlineKeys();
    expect(s.here("seen-product-last-id")).toBe("6");
    expect(s.here("seen-order-last-number")).toBe("1009");
    localStorage.setItem("seen-product-last-id", "4");
    expect(await s.sendNow()).toBe("ok");
    expect(s.here("seen-product-last-id")).toBe("6");
    for (const k of ["seen-product-last-id", "seen-order-last-number"]) localStorage.removeItem(k);
    expect(await s.sendNow()).toBe("ok");
    expect([await server("seen-product-last-id"), await server("seen-order-last-number")]).toEqual(["6", "1009"]);
  }, 60_000);

  it.each(["here", "reload"] as const)("the first item of a list, undone after its answer was lost, ends deleted (%s)", async (how) => {
    let s = { ...(await signedIn({ "seen-setup": setupOf() })) };
    put = () => "lost";
    localStorage.setItem("seen-example-list", JSON.stringify([row(1)]));
    expect(await s.sendNow()).toBe("waiting");
    put = how === "reload" ? () => "down" : null;
    localStorage.removeItem("seen-example-list");
    if (how === "reload") {
      await s.sendNow();
      put = null;
      const t = await open("reload");
      await t.syncOnOpen();
      expect(await t.sendAllWaiting()).toBe(true);
      s = { ...s, ...t };
    } else expect(await s.sendNow()).toBe("ok");
    expect(await server("seen-example-list")).toBeNull();
    expect(s.here("seen-example-list")).toBeNull();
    expect(said).toEqual([]);
  }, 60_000);

  it("deleted while down, after an add whose answer was lost: gone after a reload, another device's stays", async () => {
    const s = await signedIn({ "seen-setup": setupOf(), "seen-example-list": [row(9)] });
    put = () => "lost";
    localStorage.setItem("seen-example-list", JSON.stringify([row(1), row(9)]));
    await s.sendNow();
    put = () => "down";
    localStorage.setItem("seen-example-list", JSON.stringify([row(9)]));
    await s.sendNow();
    put = null;
    await otherDevice({ "seen-example-list": JSON.stringify([row(1), row(9), row(7)]) });
    const t = await open("reload");
    await t.syncOnOpen();
    expect(await t.sendAllWaiting()).toBe(true);
    expect(JSON.parse((await server("seen-example-list"))!).map((c: { id: string }) => c.id).sort()).toEqual(["c7", "c9"]);
    expect(JSON.parse(s.here("seen-example-list")!)).toHaveLength(2);
    /* the whole list undone the same way: what the other device added stays, here too */
    const u = await signedIn({ "seen-setup": setupOf() });
    put = () => "lost";
    localStorage.setItem("seen-example-list", JSON.stringify([row(1)]));
    await u.sendNow();
    put = null;
    await otherDevice({ "seen-example-list": JSON.stringify([row(1), row(7)]) });
    localStorage.removeItem("seen-example-list");
    expect(await u.sendNow()).toBe("ok");
    expect(JSON.parse((await server("seen-example-list"))!).map((c: { id: string }) => c.id)).toEqual(["c7"]);
    expect(JSON.parse(u.here("seen-example-list")!)).toHaveLength(1);
  }, 60_000);

  it("a Save pressed after a lost answer says it saved, once the server has it", async () => {
    const s = await signedIn({ "seen-setup": setupOf(), "seen-example-list": [row(1)], "seen-example": '{"on":false}' });
    put = () => "lost";
    localStorage.setItem("seen-example-list", JSON.stringify([{ ...row(1), code: "TWO" }]));
    expect(await s.sendNow()).toBe("waiting");
    await s.flushSaves();
    put = null;
    const three = JSON.stringify([{ ...row(1), code: "THREE" }]);
    localStorage.setItem("seen-example-list", three);
    expect(await s.sendNow()).toBe("ok");
    expect(await server("seen-example-list")).toBe(three);
    expect(note).toBe(false);
    /* the page writes its list just after the press, with the note of the outage still there */
    put = () => "down";
    localStorage.setItem("seen-example-list", "[]");
    await s.sendNow();
    put = null;
    const press = s.sendNow();
    localStorage.setItem("seen-example-list", three);
    expect(await press).toBe("ok");
    expect(await server("seen-example-list")).toBe(three);
    /* a save sent as the tab was hidden, then lost: never "saved" */
    put = () => sleep(300).then(() => { throw new Error("offline"); });
    localStorage.setItem("seen-example", '{"on":true}');
    void s.flushSaves({ quick: true });
    expect(await s.sendNow()).toBe("waiting");
  }, 60_000);

  it.each(["seen-example", "seen-design-draft", "seen-setup"])("%s: a change left waiting never goes over a newer one of another device, and says so", async (k) => {
    const v = (x: string) => (k === "seen-setup" ? setupOf({ name: x }) : JSON.stringify({ on: true, x }));
    for (const how of ["other", "own", "gone", "old", "open"] as const) {
      const s = await signedIn({ "seen-setup": setupOf(), [k]: v("first") });
      put = () => (how === "own" ? "lost" : "down");
      localStorage.setItem(k, v("mine"));
      await s.sendNow();
      put = () => "down";
      if (how === "own") localStorage.setItem(k, v("mine2"));
      if (how === "gone") localStorage.removeItem(k);
      await s.sendNow();
      put = null;
      if (how !== "own") await otherDevice({ [k]: v("newer") });
      /* a browser from before the key had a version */
      if (how === "old") {
        const b = JSON.parse(local.get(`bastah-base:${s.a.email}`)!);
        delete b[k];
        local.set(`bastah-base:${s.a.email}`, JSON.stringify(b));
      }
      /* ("open": the page stayed open all the while) */
      const t = how === "open" ? s : await open();
      if (how !== "open") await t.syncOnOpen();
      expect(await t.sendAllWaiting()).toBe(true);
      const want = v(how === "own" ? "mine2" : how === "old" ? "mine" : "newer");
      expect([how, await server(k), s.here(k)]).toEqual([how, want, want]);
      expect(said).toEqual(how === "other" || how === "open" ? ["stale"] : []);
    }
  }, 60_000);

  /* (the pause and the QR code's choices have two states only: another device's is what he wanted, or nothing changed) */
  it.each([
    ["goal", ["1", "2", "3", "4"].map((x) => ({ amount: Number(x) }))],
    ["invoice", ["A", "B", "C", "D"].map((thanksText) => ({ thanksText }))],
  ] as const)("%s: a change that did not go is never sent later, and pressed again never goes over a newer one of another device", async (kind, [first, mine, newer, mine2]) => {
    const change = (p: Awaited<ReturnType<typeof open>>, to: object) => {
      const now = p.memory.kindNow(kind)!;
      return p.memory.change(kind, now, { ...now, ...to } as typeof now);
    };
    const s = await signedIn({ "seen-setup": setupOf() });
    const { KINDS } = await import("@/components/store/kinds");
    await s.memory.ready(kind);
    await change(s, first);
    put = () => "down";
    expect(await change(s, mine)).toEqual({ result: "offline" });
    put = null;
    await otherChange(kind, first, newer);
    /* the page stayed open: it says so, and shows what is there */
    expect(await change(s, mine)).toEqual({ result: "changed" });
    expect(s.memory.kindNow(kind)).toMatchObject(newer);
    /* opened again: nothing goes by itself */
    const t = await open();
    await t.syncOnOpen();
    expect(await t.sendAllWaiting()).toBe(true);
    await t.memory.ready(kind);
    expect([await saved(kind), t.memory.kindNow(kind)]).toMatchObject([newer, newer]);
    /* his own, with the answer lost, and changed again since */
    put = lostOnce();
    expect(await change(t, mine)).toEqual({ result: "ok", data: {} });
    expect(await change(t, first)).toEqual({ result: "ok", data: {} });
    /* lost both times: said as no connection, and the next one first hears what the server kept */
    put = () => "lost";
    expect(await change(t, mine)).toEqual({ result: "offline" });
    expect(await saved(kind)).toMatchObject(mine);
    put = null;
    expect(await change(t, mine2)).toEqual({ result: "changed" });
    expect(t.memory.kindNow(kind)).toMatchObject(mine);
    expect(await change(t, mine2)).toEqual({ result: "ok", data: {} });
    expect([await saved(kind), t.memory.kindNow(kind)]).toMatchObject([mine2, mine2]);
    expect(s.here(KINDS[kind].key)).toBeNull();
    expect(said).toEqual([]);
  }, 60_000);

  it.each(["on its way", "lost", "after"] as const)("an order made by hand gets another number while he edits it (%s): one order, with his edit", async (how) => {
    const s = await signedIn({ "seen-setup": setupOf(), "seen-orders": [], "seen-order-last-number": "1000" });
    await pool.query(`INSERT INTO store_orders (account_id, number, subtotal, total, customer_name, payment_method) VALUES ($1, 1001, 5, 5, 'x', 'cash')`, [s.a.id]);
    const [o] = bigOrders(1);
    const made = { ...o, id: 1001, created: 1_766_000_000_123 };
    localStorage.setItem("seen-order-last-number", "1001");
    const edit = () => {
      const l = JSON.parse(localStorage.getItem("seen-orders")!) as { created: number }[];
      localStorage.setItem("seen-orders", JSON.stringify(l.map((x) => (x.created === made.created ? { ...x, customer: "edited" } : x))));
    };
    if (how === "lost") put = () => "lost";
    localStorage.setItem("seen-orders", JSON.stringify([made]));
    if (how === "on its way") {
      slow = 300;
      const p = s.flushSaves();
      await sleep(100);
      edit();
      await p;
    } else {
      await s.sendNow();
      put = null;
      edit();
    }
    expect(await s.sendNow()).toBe("ok");
    for (const t of [await server("seen-orders"), s.here("seen-orders")]) expect(JSON.parse(t!).map((x: { id: number; customer: string }) => [x.id, x.customer])).toEqual([[1002, "edited"]]);
  }, 60_000);

  it("reports made on two devices are both kept", async () => {
    const r = (id: number) => ({ id, name: `R${id}`, section: 0, range: 0, format: 0 });
    const s = await signedIn({ "seen-setup": setupOf(), "seen-reports": [r(1)] });
    await pool.query(`UPDATE store_data SET value = $2 WHERE account_id = $1 AND key = 'seen-reports'`, [s.a.id, JSON.stringify([r(2), r(1)])]);
    localStorage.setItem("seen-reports", JSON.stringify([r(3), r(1)]));
    await s.sendNow();
    const kept = JSON.parse((await server("seen-reports"))!).map((x: { id: number }) => x.id).sort();
    /* (a plan without report files keeps none of it: app/api/store) */
    expect([[1, 2], [1, 2, 3]]).toContainEqual(kept);
  }, 60_000);

  it("a list refused as too big gives back what made it grow, and later changes are saved", async () => {
    const p = (id: number, o: object = {}) => ({ id, name: `P${id}`, price: 5, quantity: 3, kind: "standard", created: id, ...o });
    const s = await signedIn({ "seen-setup": setupOf(), "seen-orders": [], "seen-products": [1, 2, 3].map((i) => p(i, { notes: "t".repeat(900_000) })) });
    const ns = await import("@/components/notSaved");
    const now = () => JSON.parse(localStorage.getItem("seen-products")!) as { id: number; price: number }[];
    localStorage.setItem("seen-products", JSON.stringify([p(4, { notes: "x".repeat(900_000) }), ...now().map((x) => (x.id === 2 ? { ...x, price: 7 } : x))]));
    expect(await s.sendNow()).toBe("refused");
    await sleep(500);
    expect(await s.sendNow()).toBe("ok");
    expect(now().map((x) => [x.id, x.price])).toEqual([[1, 5], [2, 7], [3, 5]]);
    /* still said: that one was not saved */
    expect(ns.stillNotSaved()).toEqual(["too-big"]);
    localStorage.setItem("seen-products", JSON.stringify(now().map((x) => (x.id === 3 ? { ...x, price: 8 } : x))));
    expect(await s.sendNow()).toBe("ok");
    expect(JSON.parse((await server("seen-products"))!).map((x: { price: number }) => x.price)).toEqual([5, 7, 8]);
    expect(ns.stillNotSaved()).toEqual(["too-big"]);
  }, 60_000);

  it("the draft that did not fit: its note goes with the design saved from it, or with the draft dropped", async () => {
    for (const how of ["saved", "dropped"] as const) {
      const s = await signedIn({ "seen-setup": setupOf({ done: [true, true, true] }), "seen-storefront": '{"a":0}' });
      const ns = await import("@/components/notSaved");
      roomFor(20);
      expect(() => localStorage.setItem("seen-design-draft", "x".repeat(300))).toThrow();
      expect(ns.stillNotSaved()).toEqual(["too-big"]);
      room = Infinity;
      await sleep(1_100);
      if (how === "dropped") localStorage.removeItem("seen-design-draft");
      else {
        localStorage.setItem("seen-storefront", '{"a":1}');
        expect(await s.sendNow()).toBe("ok");
      }
      expect(ns.stillNotSaved()).toEqual([]);
    }
  }, 60_000);

  it("every synced key has a rule: a list, a version, one change at a time, or a reason", async () => {
    const { LIST_KEYS, VERSION_KEYS } = await import("@/components/listMerge");
    const { KIND_KEYS } = await import("@/components/store/kinds");
    for (const k of LIST_KEYS) expect(VERSION_KEYS.has(k)).toBe(false);
    for (const k of KIND_KEYS) expect([k, LIST_KEYS.has(k), VERSION_KEYS.has(k)]).toEqual([k, false, false]);
    const { readFileSync, readdirSync } = await import("node:fs");
    const used = new Set<string>();
    const read = (d: string) => {
      for (const f of readdirSync(d, { withFileTypes: true })) {
        if (f.isDirectory()) read(`${d}/${f.name}`);
        else if (/\.tsx?$/.test(f.name) && !/\.test\./.test(f.name)) for (const m of readFileSync(`${d}/${f.name}`, "utf8").matchAll(/"(seen-[a-z0-9-]+)"/g)) used.add(m[1]);
      }
    };
    ["components", "app"].forEach(read);
    /* not the account's saved data: the page's own, one tab's, the tour's; and the ones listMerge.ts names */
    const others = /^seen-(lang|theme|sidebar|signed-in|account-(profile|phone)|notifications|notif-prefs|tickets|(ticket|bug)-draft|bell-local|category-renames|design-view|closed-months|tour-.*|theme-filters-hidden|product-last-id|order-last-number)$/;
    expect([...used].filter((k) => !LIST_KEYS.has(k) && !VERSION_KEYS.has(k) && !KIND_KEYS.includes(k) && !others.test(k))).toEqual([]);
  });

  it("the words for it have no long dashes and name the lists", async () => {
    const { noRoomParts, words } = await import("@/components/SaveNotice");
    for (const lang of ["en", "ar"] as const) {
      const text = `${words[lang]["no-room"]} ${noRoomParts(lang, ["seen-orders", "seen-xyz"])}`;
      expect(text).not.toMatch(/[\u2013\u2014]/);
      expect(noRoomParts(lang, ["seen-xyz"])).toBe("");
    }
    expect(noRoomParts("en", ["seen-orders"])).toBe("Not shown here: orders you added yourself.");
  });
});
