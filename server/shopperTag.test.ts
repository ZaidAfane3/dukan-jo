/* Two shoppers, one browser: a page opened for one never changes or deletes the account signed in since from another tab
   (app/api/shopper/*, server/shoppers.ts shopperTag) */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const did = vi.hoisted(() => ({ list: [] as string[] }));
const A = { id: "11", hash: "phone-print-a" };
const B = { id: "12", hash: "phone-print-b" };
vi.mock("./shoppers", async (real) => ({
  ...(await real<typeof import("./shoppers")>()),
  currentShopper: async () => B,
  shopperProfile: async () => ({ name: "Badr", firstName: "Badr" }),
  shopperOrders: async () => [],
  saveShopperProfile: async (id: string) => (did.list.push(`save ${id}`), { ok: true }),
  setShopperPromo: async (me: { id: string }) => void did.list.push(`promo ${me.id}`),
  deleteShopper: async (me: { id: string }) => void did.list.push(`delete ${me.id}`),
  endShopperSession: async () => {},
}));
vi.mock("./storeRatings", async (real) => ({ ...(await real<object>()), rateOrder: async (me: { id: string }) => (did.list.push(`rate ${me.id}`), { result: "ok" }) }));

const { shopperTag } = await import("./shoppers");
const HOST = "localhost:3999";
let ip = 0;
const call = async (name: string, body?: unknown) => {
  const m = (await import(`../app/api/shopper/${name}/route.ts`)) as Record<string, (r: NextRequest) => Promise<Response>>;
  const method = body === undefined ? "GET" : "POST";
  const r = await m[method](new NextRequest(`http://${HOST}/api/shopper/${name}`, { method, headers: { host: HOST, origin: `http://${HOST}`, "content-type": "application/json", "x-forwarded-for": `10.9.0.${++ip}` }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }));
  return { status: r.status, json: await r.json() };
};
const CHANGES = [
  ["profile", { firstName: "Aya" }, "save 12"],
  ["promo", { on: false }, "promo 12"],
  ["delete", { confirm: "delete" }, "delete 12"],
  ["rating", { key: "s-1", stars: 5, text: "", show: false }, "rate 12"],
] as const;
beforeEach(() => void (did.list = []));

describe("the page's account tag", () => {
  it("names the account without giving its id or its mobile's fingerprint", () => {
    const tag = shopperTag(A.id);
    expect(tag).toHaveLength(24);
    expect(tag).not.toBe(shopperTag(B.id));
    for (const x of [A.id, A.hash]) expect(tag).not.toBe(x);
  });
  it.each(["me", "profile", "orders"])("comes with %s", async (name) => {
    expect((await call(name)).json.account).toBe(shopperTag(B.id));
  });
  it.each(CHANGES)("%s: the other shopper's page changes nothing", async (name, body) => {
    for (const account of [shopperTag(A.id), "", null, 7]) {
      expect(await call(name, { ...body, account })).toEqual({ status: 409, json: { result: "other-account" } });
      expect(did.list).toEqual([]);
    }
  });
  it.each(CHANGES)("%s: the page of the shopper signed in works", async (name, body, done) => {
    expect((await call(name, { ...body, account: shopperTag(B.id) })).status).toBe(200);
    expect(did.list).toEqual([done]);
  });
  it("no tag (a page opened before it existed): a delete is refused, the rest goes on", async () => {
    for (const [name, body, done] of CHANGES) {
      did.list = [];
      expect((await call(name, body)).status).toBe(name === "delete" ? 409 : 200);
      expect(did.list).toEqual(name === "delete" ? [] : [done]);
    }
  });
});
