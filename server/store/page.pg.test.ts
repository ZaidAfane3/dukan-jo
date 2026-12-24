/* A page (components/store/memory.ts, sendChange.ts) against the real routes, on a real Postgres: what it shows is what is
   saved, whatever happens to the answers on the way. It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL
   given in the environment of a database on this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_page_test npx vitest run server/store/page.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Kind, Kinds, OneKind } from "@/components/store/kinds";
import { changeAs } from "./changeAs";

const ok = process.env.LOCAL_PG === "1" && /@(127\.0\.0\.1|localhost)(:\d+)?\/\w*_test$/.test(process.env.DATABASE_URL ?? "");
const HOST = "localhost:3999";

describe.skipIf(!ok)("a page against a local Postgres", () => {
  let pool: pg.Pool;
  let n = Date.now() % 1_000_000_000;
  let cookie = "";
  /* what the next answers meet on the way back, in their order: "down" never got there, "lost" was done, a number is slow */
  let meets: ("down" | "lost" | number)[] = [];

  const routes = async (path: string, method: string, body?: string, headers: Record<string, string> = {}) => {
    const req = new NextRequest(`http://${HOST}${path}`, { method, headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json", ...headers }, ...(body === undefined ? {} : { body }) });
    return method === "GET" ? (await import("@/app/api/store/kinds/route")).GET(req) : (await import("@/app/api/store/change/[kind]/[id]/route")).POST(req);
  };
  /* a merchant's page, just opened: nothing in memory */
  async function page() {
    vi.resetModules();
    const { signInAs } = await import("@/components/demoSandbox");
    const k = ++n;
    const email = `p${k}@example.test`;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [email, `+9627${k}`])).rows[0].id);
    const res = NextResponse.json({});
    await (await import("../auth")).startSession(res, new NextRequest(`http://${HOST}/`), id);
    cookie = res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
    signInAs(email);
    return import("@/components/store/memory");
  }
  const saved = async <K extends Kind>(kind: K) => ((await (await routes(`/api/store/kinds?of=${kind}`, "GET")).json()) as { values: Kinds }).values[kind];
  const otherDevice = async (kind: OneKind, was: object, set: object) => expect((await changeAs(cookie, [{ op: "set", kind, id: "main", was, set }])).status).toBe(200);

  beforeAll(async () => {
    pool = await (await import("../db")).db();
    const storage = () => {
      const kept = new Map<string, string>();
      return { get length() { return kept.size; }, key: (i: number) => [...kept.keys()][i] ?? null, getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
    };
    const [localStorage, sessionStorage] = [storage(), storage()];
    const window = Object.assign(new EventTarget(), { localStorage, sessionStorage, location: new URL(`http://${HOST}/dashboard`) });
    const document = Object.assign(new EventTarget(), { visibilityState: "visible" });
    for (const [name, value] of Object.entries({ window, document, localStorage, sessionStorage, BroadcastChannel: undefined })) vi.stubGlobal(name, value);
    vi.stubGlobal("fetch", async (url: string, o: { method?: string; body?: string; headers?: Record<string, string> } = {}) => {
      const met = meets.shift();
      if (met === "down") throw new Error("offline");
      const r = await routes(url, o.method ?? "GET", o.body, o.headers);
      if (met === "lost") throw new Error("offline");
      if (met) await new Promise((done) => setTimeout(done, met));
      return r;
    });
  }, 60_000);
  beforeEach(() => void (meets = []));
  afterAll(async () => {
    vi.unstubAllGlobals();
    await pool?.end();
  });

  it("a change made while the values are read stays, and what another device changed comes in", async () => {
    const p = await page();
    await p.ready("goal", "qr");
    await otherDevice("qr", { color: "ink" }, { color: "brand" });
    meets = [600];
    const read = p.reload();
    await new Promise((done) => setTimeout(done, 200));
    expect((await p.change("goal", { amount: 0 }, { amount: 250 })).result).toBe("ok");
    await read;
    expect([p.kindNow("goal"), p.kindNow("qr")?.color, await saved("goal")]).toEqual([{ amount: 250 }, "brand", { amount: 250 }]);
  });

  it("a value whose answers get lost is what he last chose, and never goes over a newer one", async () => {
    const p = await page();
    await p.ready("goal");
    const change = (amount: number) => p.change("goal", p.kindNow("goal") ?? { amount: -1 }, { amount }).then((o) => o.result);
    const both = async (amount: number) => expect([await saved("goal"), p.kindNow("goal")]).toEqual([{ amount }, { amount }]);
    expect(await change(1)).toBe("ok");
    meets = ["down", "down"];
    expect(await change(2)).toBe("offline");
    await both(1);
    await otherDevice("goal", { amount: 1 }, { amount: 3 });
    expect(await change(2)).toBe("changed");
    await both(3);
    /* lost once: sent again by itself */
    meets = ["lost"];
    expect(await change(4)).toBe("ok");
    await both(4);
    /* lost twice: kept, but he was told it may not be. Another choice goes on from it */
    meets = ["lost", "lost"];
    expect(await change(5)).toBe("offline");
    expect(await saved("goal")).toEqual({ amount: 5 });
    expect(await change(6)).toBe("ok");
    await both(6);
    /* the same, and another device chose since: that one stays, and he hears of it */
    meets = ["lost", "lost"];
    expect(await change(7)).toBe("offline");
    await otherDevice("goal", { amount: 7 }, { amount: 8 });
    expect(await change(9)).toBe("changed");
    await both(8);
  });

  it("a new item whose answers get lost is there once, with his last words, and deleted and back it is as he left it", async () => {
    const p = await page();
    await p.ready("reminders");
    const { tempId } = await import("@/components/store/item");
    const [id, value] = [tempId(), { name: "One", amount: 2, unit: 1 as const, channel: 0 as const, discount: 0, active: true }];
    meets = ["lost", "lost"];
    expect((await p.addItem("reminders", id, value)).result).toBe("offline");
    expect((await p.addItem("reminders", id, { ...value, name: "Two" })).result).toBe("ok");
    const [made] = p.kindNow("reminders") ?? [];
    expect([made.name, await saved("reminders")]).toEqual(["Two", p.kindNow("reminders")]);
    meets = ["lost"];
    expect((await p.removeItem("reminders", made.id)).result).toBe("ok");
    expect([p.kindNow("reminders"), await saved("reminders")]).toEqual([[], []]);
    expect((await p.restoreItem("reminders", made.id)).result).toBe("ok");
    expect([p.kindNow("reminders"), await saved("reminders")]).toEqual([[made], [made]]);
  });

  it("a design saved with his pages, one of them made on another device since: his next change is not taken for another device's", async () => {
    const p = await page();
    await p.ready("design", "draft", "pages", "themes", "setup");
    const { designMine } = await import("@/components/store/design");
    const { keepOp, workBody } = await import("@/components/designer/publish");
    const { designFrom } = await import("@/components/storefront/designFrom");
    const { defaultConfig } = await import("@/components/storefront/config");
    const { setupIdentity } = await import("@/components/designer/keptIdentity");
    const info = (id: number) => ({ id, type: 0 as const, published: true, footer: false, title: { en: `P${id}`, ar: `ص${id}` }, content: { en: "Hi", ar: "أهلا" }, created: 1 });
    const { created: _created, ...value } = info(1050);
    const { id: _id, ...made } = value;
    expect((await changeAs(cookie, [{ op: "add", kind: "pages", id: "1050", value: made }])).status).toBe(200);
    const saw = p.kindNow("setup");
    const draft = { config: designFrom(defaultConfig), identity: setupIdentity(saw) };
    const save = keepOp({ draft, v: p.versionNow("draft"), saw, pages: { put: [info(1051)], gone: [], was: [] } });
    expect((await p.send([save], { mine: designMine(save) })).result).toBe("ok");
    expect(p.kindNow("pages")?.list?.map((x) => x.id)).toEqual(expect.arrayContaining([1050, 1051]));
    const work = { op: "work" as const, kind: "draft" as const, id: "work" as const, v: p.versionNow("draft"), on: p.versionNow("design"), body: workBody({ draft: { ...draft, config: { ...draft.config, theme: { ...draft.config.theme, primary: "#123456" } } }, saw }) };
    expect((await p.send([work], { mine: designMine(work) })).result).toBe("ok");
  });
});
