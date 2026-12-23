/* A new password whose answer was lost on the way (app/api/account/password): sent again it is "ok", never "this isn't
   your current password" about the change it made itself. With a stand-in database. */
import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";
import { SITE_HOST } from "@/components/siteAddress";

vi.hoisted(() => {
  process.env.DUKKAN_DATA_KEY ??= Buffer.alloc(32, 7).toString("base64");
});
const state = { hash: "", changed: 0, kept: new Map<string, { status: number; body: string }>() };
const query = async (sql: string, params: unknown[] = []) => {
  if (sql.includes("FROM sessions s JOIN accounts")) return { rows: [{ id: 1, email: "sara@example.test", name: "S", phone: "", totp_on: false, pending_totp: false, stale: false, suspended: false }] };
  if (sql.includes("FROM request_answers WHERE id")) {
    const k = state.kept.get(String(params[0]));
    return { rows: k ? [k] : [] };
  }
  if (sql.includes("INSERT INTO request_answers")) {
    const { open } = await import("@/server/crypto");
    state.kept.set(String(params[0]), { status: Number(params[1]), body: String(open(params[2] as string)) });
  }
  if (sql.startsWith("SELECT password_hash")) return { rows: [{ password_hash: state.hash }] };
  if (sql.startsWith("UPDATE accounts SET password_hash")) {
    if (params[2] !== state.hash) return { rows: [], rowCount: 0 };
    state.hash = String(params[1]);
    state.changed++;
    return { rows: [], rowCount: 1 };
  }
  return { rows: [], rowCount: 0 };
};
vi.mock("@/server/db", () => ({ db: async () => ({ query, connect: async () => ({ query, release: () => {} }) }) }));

const { hashPassword } = await import("@/server/auth");
const { POST } = await import("@/app/api/account/password/route");
const post = (body: unknown, more: Record<string, string> = {}) => {
  const text = JSON.stringify(body);
  return (POST as unknown as (r: NextRequest) => Promise<Response>)(
    new NextRequest(`https://${SITE_HOST}/api/account/password`, {
      method: "POST",
      headers: { host: SITE_HOST, origin: `https://${SITE_HOST}`, cookie: "bastah-session=good", "cf-connecting-ip": "40.0.0.3", "content-type": "application/json", "content-length": String(text.length), ...more },
      body: text,
    }),
  );
};
const both = { current: "old password 1", next: "new password 2" };
beforeEach(async () => {
  state.hash = await hashPassword(both.current);
  state.changed = 0;
  state.kept.clear();
});

it("the same request again gets the first one's answer, and changes nothing twice", async () => {
  const key = { "x-request-key": "same-press-1" };
  expect((await post(both, key)).status).toBe(200);
  const again = await post(both, key);
  expect([again.status, (await again.json()).result]).toEqual([200, "ok"]);
  expect(state.changed).toBe(1);
});
it("a wrong current password is still refused, also under a key that was answered", async () => {
  const key = { "x-request-key": "same-press-2" };
  expect((await post(both, key)).status).toBe(200);
  expect((await post({ ...both, current: "a guess 12345" }, key)).status).toBe(400);
});
it("a tab left on another account changes nothing", async () => {
  expect((await post(both, { "x-dukkan-account": "omar@example.test" })).status).toBe(409);
  expect(state.changed).toBe(0);
});
