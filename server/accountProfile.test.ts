/* Saving the profile (app/api/account PUT) with a stand-in database: a field that is left out keeps its saved value, and
   one sent empty on purpose is cleared. */
import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";
import { SITE_HOST } from "@/components/siteAddress";

vi.hoisted(() => {
  process.env.DUKKAN_DATA_KEY ??= Buffer.alloc(32, 7).toString("base64");
});
const updates: { sql: string; params: unknown[] }[] = [];
const row = { name: "Sara Ali", email: "sara@example.test", phone: "+962790000000", dob: "1990-01-02", gender: "female", city: "Amman" };
const hashes = { email_hash: "", phone_hash: "", password_hash: "x" };
vi.mock("@/server/db", () => ({
  db: async () => ({
    query: async (sql: string, params: unknown[] = []) => {
      if (sql.includes("FROM sessions s JOIN accounts")) return { rows: [{ id: 1, email: row.email, name: "S", phone: "", totp_on: false, pending_totp: false, stale: false, suspended: false }] };
      if (sql.startsWith("UPDATE accounts SET")) updates.push({ sql, params });
      if (/FROM accounts WHERE id|UPDATE accounts SET/.test(sql)) return { rows: [{ ...row, ...hashes }], rowCount: 1 };
      return { rows: [], rowCount: 0 };
    },
  }),
}));

const { emailKey, phoneKey } = await import("@/server/crypto");
const { PUT } = await import("@/app/api/account/route");
hashes.email_hash = emailKey(row.email) ?? "";
hashes.phone_hash = phoneKey(row.phone) ?? "";

const put = (body: unknown, more: Record<string, string> = {}) =>
  (PUT as unknown as (r: NextRequest) => Promise<Response>)(
    new NextRequest(`https://${SITE_HOST}/api/account`, {
      method: "PUT",
      headers: { host: SITE_HOST, origin: `https://${SITE_HOST}`, cookie: "bastah-session=good", "cf-connecting-ip": "40.0.0.2", "content-type": "application/json", ...more },
      body: JSON.stringify(body),
    }),
  );
const columns = () => updates.flatMap((u) => [...u.sql.split("WHERE")[0].matchAll(/(\w+) = \$/g)].map((m) => m[1]));
beforeEach(() => void updates.splice(0));

it("writes only the fields that were sent", async () => {
  expect((await put({ name: "Sara Omar" })).status).toBe(200);
  expect(columns()).toEqual(["name", "name_keys", "name_keys_v"]);
});
it("an old page's whole profile still saves, with the same email and mobile and no password", async () => {
  expect((await put(row)).status).toBe(200);
  expect(columns()).toEqual(["name", "name_keys", "name_keys_v", "phone", "phone_hash", "dob", "gender", "city"]);
});
it("a field sent empty is cleared", async () => {
  expect((await put({ dob: "", gender: "", city: "" })).status).toBe(200);
  expect(columns()).toEqual(["dob", "gender", "city"]);
});
it("nothing sent: nothing written, and the saved profile comes back", async () => {
  const r = await put({ lang: "en" });
  expect(r.status).toBe(200);
  expect((await r.json()).profile).toEqual(row);
  expect(updates).toEqual([]);
});
it("a wrong or empty name, email or mobile is still refused, and a new one still needs the password", async () => {
  for (const bad of [{ name: "" }, { name: null }, { email: "" }, { phone: "12" }, { dob: "x" }, { gender: "x" }]) expect((await put(bad)).status).toBe(400);
  expect((await put({ email: "new@example.test" })).status).toBe(403);
  expect((await put({ phone: "+962791111111" })).status).toBe(403);
  expect(updates).toEqual([]);
});
it("a tab left on another account changes nothing of this one's", async () => {
  expect((await put({ name: "Omar", city: "Irbid" }, { "x-dukkan-account": "omar@example.test" })).status).toBe(409);
  expect(updates).toEqual([]);
  expect((await put({ name: "Sara Omar" }, { "x-dukkan-account": row.email })).status).toBe(200);
});
