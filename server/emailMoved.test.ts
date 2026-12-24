/* A merchant's new email, the last step (app/api/account/email POST { code }): the account moved, but the answer was
   lost. The page still names the account by the email before, so typing the same code again must hear "ok" with the new
   email, and nothing else may pass under another account's name. */
import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";

const at = { email: "new@example.test", moved: true, waiting: "new@example.test" };
const checked: string[] = [];

vi.mock("./auth", async (real) => ({
  ...(await real<typeof import("./auth")>()),
  sameOrigin: () => true,
  currentAccount: async () => ({ id: "7", email: at.email, name: "T" }),
}));
vi.mock("./crypto", async (real) => ({ ...(await real<typeof import("./crypto")>()), emailKey: (e: string) => `h:${e.trim().toLowerCase()}`, seal: (v: string) => v }));
vi.mock("./db", async (real) => ({
  ...(await real<typeof import("./db")>()),
  db: async () => ({
    query: async (sql: string) => {
      if (sql.includes("AS moved FROM email_codes")) return { rows: [{ email_hash: `h:${at.waiting}`, moved: at.moved }] };
      if (sql.includes("SELECT email_hash FROM accounts")) return { rows: [{ email_hash: `h:${at.email}` }] };
      return { rows: [], rowCount: 0 };
    },
  }),
}));
vi.mock("./emailVerify", async (real) => ({
  ...(await real<typeof import("./emailVerify")>()),
  codeRouteBusy: () => false,
  checkCodeFor: async (_ref: string, code: string) => (checked.push(code), { result: "ok", emailHash: `h:${at.waiting}`, newEmail: at.waiting, again: true }),
}));

const { POST } = await import("@/app/api/account/email/route");
const send = async (body: object, named = "old@example.test") => {
  const r = await POST(new NextRequest("http://localhost:3000/api/account/email", { method: "POST", headers: { "x-dukkan-account": encodeURIComponent(named) }, body: JSON.stringify(body) }));
  return [r.status, await r.json()];
};

beforeEach(() => {
  Object.assign(at, { email: "new@example.test", moved: true, waiting: "new@example.test" });
  checked.length = 0;
});

it("the same code again, under the email before: ok, with the new one", async () => {
  expect(await send({ code: "123456" })).toEqual([200, { result: "ok", email: "new@example.test" }]);
});

it("nothing but the code passes under another name", async () => {
  expect((await send({ cancel: true }))[0]).toBe(409);
  expect((await send({ oldCode: "123456" }))[0]).toBe(409);
});

it("an account that did not move just now, or has another change waiting, stays another account", async () => {
  at.moved = false;
  expect((await send({ code: "123456" }))[0]).toBe(409);
  Object.assign(at, { moved: true, waiting: "third@example.test" });
  expect((await send({ code: "123456" }))[0]).toBe(409);
  expect(checked).toEqual([]);
});
