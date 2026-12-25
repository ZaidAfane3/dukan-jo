/* The free delivery offer of the old page moved into the store's discounts (oldFreeDelivery.ts), on a real Postgres:
   LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_test npx vitest run server/store/oldFreeDelivery.pg.test.ts */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { moveFreeDelivery, offerOf } from "./oldFreeDelivery";

const ok = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();

it("what is an old offer", () => {
  expect(offerOf({ on: true, min: 20 })).toMatchObject({ id: "free-delivery", kind: "shipping", dtype: "ship", method: "auto", minOrder: 20, active: true, name: "توصيل مجاني" });
  expect(offerOf({ on: true, min: 20 }, "en")?.name).toBe("Free delivery");
  expect(offerOf({ on: false, min: 0 })).toMatchObject({ minOrder: 25, active: false });
  for (const v of [null, {}, [], "x", { on: true, min: 20, moved: true }]) expect(offerOf(v)).toBeNull();
});

describe.skipIf(!ok)("moved at a start of the server", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  const store = async (data: Record<string, string>) => {
    const k = ++n;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`f${k}@example.test`, `+9627${k}`])).rows[0].id);
    for (const [key, value] of Object.entries(data)) await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, value]);
    return id;
  };
  const value = async (id: string, key: string) => (await pool.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = $2`, [id, key])).rows[0]?.value as string | undefined;
  const list = async (id: string) => JSON.parse((await value(id, "seen-coupons")) ?? "null");
  const undone = () => pool.query(`DELETE FROM start_seeds WHERE key = 'free-delivery-moved-1'`);

  beforeAll(async () => void (pool = await (await import("../db")).db()), 60_000);
  afterAll(() => pool?.end());

  it("once per store, next to his discounts; a moved one, and a list that can't be read, are left alone", async () => {
    const OFFER = JSON.stringify({ on: true, min: 30 });
    const [none, some, moved, broken] = [
      await store({ "seen-freedelivery": OFFER }),
      await store({ "seen-freedelivery": OFFER, "seen-coupons": JSON.stringify([{ id: "c1", name: "Ten" }]) }),
      await store({ "seen-freedelivery": JSON.stringify({ on: true, min: 30, moved: true }), "seen-coupons": "[]" }),
      await store({ "seen-freedelivery": OFFER, "seen-coupons": "{broken" }),
    ];
    await undone();
    /* (the start of this server may be at it, or have read the stores before these: a whole run of its own comes after it) */
    for (let i = 0; i < 50 && (await moveFreeDelivery(pool)) === null; i++) {
      await new Promise((r) => setTimeout(r, 100));
      await undone();
    }
    for (let i = 0; i < 2; i++) {
      expect(await list(none)).toMatchObject([{ id: "free-delivery", minOrder: 30, active: true }]);
      expect((await list(some)).map((d: { id: string }) => d.id)).toEqual(["c1", "free-delivery"]);
      expect(await list(moved)).toEqual([]);
      expect(await value(broken, "seen-coupons")).toBe("{broken");
      expect(JSON.parse((await value(none, "seen-freedelivery")) ?? "{}")).toEqual({ on: true, min: 30, moved: true });
      await undone();
      await moveFreeDelivery(pool);
    }
    expect(Number((await pool.query(`SELECT rev FROM store_rev WHERE account_id = $1`, [none])).rows[0].rev)).toBe(1);
  }, 30_000);
});
