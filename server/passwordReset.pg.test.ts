/* A forgotten password on a real Postgres: a stranger can't close the owner's reset, guesses and messages stay bounded,
   nothing tells whether an account exists, and no sign-in of the old password outlives a new one. It writes rows, so it
   runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment (never read from .env.local) of a database on
   this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_reset_test npx vitest run server/passwordReset.pg.test.ts */
import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { typedCode } from "./longCodes";

const mailbox = vi.hoisted(() => ({ codes: [] as string[], fail: false }));
vi.mock("./sendCode", () => ({
  canSendCode: () => true,
  phoneCodesByEmail: () => true,
  sendCode: async (_by: string, _to: string, code: string) => {
    if (mailbox.fail) throw new Error("refused");
    mailbox.codes.push(code);
    return "sent";
  },
}));

const url = process.env.DATABASE_URL ?? "";
const ok = (() => {
  try {
    const u = new URL(url);
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();
const HOST = "localhost:3999";
const sha = (t: string) => createHash("sha256").update(t).digest("hex");

describe.skipIf(!ok)("a forgotten password", () => {
  let pool: import("pg").Pool;
  let reset: typeof import("./passwordReset");
  let auth: typeof import("./auth");
  let crypto: typeof import("./crypto");
  let login: (r: NextRequest) => Promise<Response>;
  let totp: (r: NextRequest) => Promise<Response>;
  let change: (r: NextRequest) => Promise<Response>;
  let n = Date.now() % 10_000_000;
  let net = 0;
  /* a connection nobody used yet */
  const place = () => `2001:db8:${(++net).toString(16)}:1::1`;
  const req = (ip: string, body: unknown = {}, cookie = "") =>
    new NextRequest(`http://${HOST}/x`, {
      method: "POST",
      headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json", "x-forwarded-for": ip },
      body: JSON.stringify(body),
    });
  async function merchant(twoStep = false) {
    const email = `r${++n}@example.test`;
    const { rows } = await pool.query(
      `INSERT INTO accounts (name, email, email_hash, phone, phone_hash, password_hash, totp_on) VALUES ('T', $1, $2, $3, $4, $5, $6) RETURNING id`,
      [email, crypto.emailKey(email), `+9627${n}`, `p${n}`, await auth.hashPassword("the old password"), twoStep],
    );
    return { id: String(rows[0].id), email, contact: reset.contactOf(email)! };
  }
  const ask = (ip: string, c: ReturnType<typeof reset.contactOf>) => reset.requestCode(req(ip), c!, "en");
  const type = (ip: string, c: ReturnType<typeof reset.contactOf>, code: string) => reset.checkCode(req(ip), c!, typedCode(code)!);
  const newest = () => mailbox.codes[mailbox.codes.length - 1];
  const wrongFor = () => (mailbox.codes.includes("123456") ? "654321" : "123456");
  /* the account's reset codes as if `minutes` had passed */
  const later = (key: string, minutes: number) =>
    pool.query(`UPDATE password_resets SET created_at = created_at - make_interval(mins => $2), expires_at = expires_at - make_interval(mins => $2) WHERE contact_hash = $1`, [key, minutes]);
  async function token(id: string, key: string, t: string) {
    await pool.query(
      `INSERT INTO password_resets (account_id, contact_hash, code_hash, channel, expires_at, verified_at, token_hash, token_expires_at)
       VALUES ($1, $2, 'x', 'email', now(), now(), $3, now() + interval '5 minutes')`,
      [id, key, sha(t)],
    );
  }
  const sessions = async (id: string) => (await pool.query(`SELECT 1 FROM sessions WHERE account_id = $1`, [id])).rowCount;

  beforeAll(async () => {
    process.env.DUKKAN_DATA_KEY ??= Buffer.alloc(32, 7).toString("base64");
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    [reset, auth, crypto] = await Promise.all([import("./passwordReset"), import("./auth"), import("./crypto")]);
    login = (await import("@/app/api/auth/login/route")).POST as typeof login;
    totp = (await import("@/app/api/auth/totp/route")).POST as typeof totp;
    change = (await import("@/app/api/account/password/route")).POST as typeof change;
  }, 60_000);
  afterAll(async () => void (await pool?.end()));

  it("a stranger's codes and wrong tries leave the owner's own code working", async () => {
    const m = await merchant();
    const [owner, stranger] = [place(), place()];
    expect(await ask(owner, m.contact)).toEqual({ long: false });
    const his = newest();
    await ask(stranger, m.contact);
    for (let i = 0; i < 20; i++) await type(stranger, m.contact, wrongFor());
    expect((await type(owner, m.contact, his)).result).toBe("ok");
  });
  it("asked on the laptop, typed on the phone", async () => {
    const m = await merchant();
    await ask(place(), m.contact);
    expect((await type(place(), m.contact, newest())).result).toBe("ok");
    expect((await type(place(), m.contact, newest())).result).toBe("expired");
  });
  it("fifty connections: the owner still gets a code, long now, and it works from any connection", async () => {
    const m = await merchant();
    const many = Array.from({ length: 50 }, place);
    const before = mailbox.codes.length;
    await Promise.all(many.map((ip) => ask(ip, m.contact)));
    /* six short and one long, however many asked at once */
    expect(mailbox.codes.length - before).toBe(reset.SHORT_CODES.all.hour + 1);
    await Promise.all(many.flatMap((ip) => Array.from({ length: 4 }, () => type(ip, m.contact, wrongFor()))));
    const { rows } = await pool.query(`SELECT sum(shared_tries)::int AS shared, max(attempts)::int AS own FROM password_resets WHERE contact_hash = $1`, [m.contact.key]);
    expect(rows[0].shared).toBeLessThanOrEqual(reset.SHARED_TRIES.hour);
    expect(rows[0].own).toBeLessThanOrEqual(reset.CODE_TRIES);
    expect(await ask(place(), m.contact)).toEqual({ long: true });
    expect(newest()).toMatch(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
    expect((await type(place(), m.contact, "ABCDEFGHJK")).result).toBe("wrong");
    expect((await type(place(), m.contact, newest().toLowerCase())).result).toBe("ok");
  });
  it("a long code is sent once an hour at most, again at once when its message failed or it was used", async () => {
    const m = await merchant();
    const me = place();
    for (let i = 0; i < 3; i++) await ask(me, m.contact);
    mailbox.fail = true;
    await ask(me, m.contact);
    await new Promise((r) => setTimeout(r, 20));
    mailbox.fail = false;
    const before = mailbox.codes.length;
    await ask(me, m.contact);
    await ask(me, m.contact);
    expect(mailbox.codes.length - before).toBe(1);
    await later(m.contact.key, 61);
    for (let i = 0; i < 3; i++) await ask(me, m.contact);
    /* the hour is over: two more short ones of the day's five, then a long one */
    expect(mailbox.codes.length - before).toBe(4);
    expect((await type(me, m.contact, newest())).result).toBe("ok");
    await ask(me, m.contact);
    expect(mailbox.codes.length - before).toBe(5);
  });
  it("an email nobody has is answered like a real one", async () => {
    const m = await merchant();
    const run = async (c: ReturnType<typeof reset.contactOf>) => {
      const [a, b] = [place(), place()];
      const got: unknown[] = [];
      for (let i = 0; i < 6; i++) got.push(await ask(i % 2 ? a : b, c));
      for (let i = 0; i < 40; i++) got.push((await type(i % 2 ? a : b, c, "000000")).result);
      got.push((await type(a, c, "ABCDEFGHJK")).result, (await type(place(), c, "000000")).result);
      return got;
    };
    expect(await run(reset.contactOf(`nobody${n}@example.test`))).toEqual(await run(m.contact));
  });
  it.each([false, true])("a sign-in with the old password, still being checked when the password is reset, makes no session (2-step %s)", async (twoStep) => {
    const m = await merchant(twoStep);
    await token(m.id, m.contact.key, `token-${m.id}-long-enough`);
    const ip = place();
    for (let i = 0; i < 6; i++) await login(req(place(), { id: m.email, password: "not it" }));
    const old = login(req(ip, { id: m.email, password: "the old password" }));
    await new Promise((r) => setTimeout(r, 50));
    expect(await reset.setNewPassword(`token-${m.id}-long-enough`, "a brand new one")).toBe("ok");
    const r = await old;
    expect(r.status).toBe(401);
    expect(r.headers.get("set-cookie")).toBeNull();
    expect(await sessions(m.id)).toBe(0);
    if (!twoStep) expect((await login(req(ip, { id: m.email, password: "a brand new one" }))).status).toBe(200);
  }, 30_000);
  it("a 2-step sign-in finishing beside the reset leaves no session", async () => {
    for (let i = 0; i < 8; i++) {
      const m = await merchant(true);
      const code = "ABCD2345";
      await pool.query(`UPDATE accounts SET totp_recovery = ARRAY[$2] WHERE id = $1`, [m.id, (await import("./recovery")).recoveryHash(m.id, code)]);
      const t = `waiting-${m.id}`;
      await pool.query(`INSERT INTO sessions (token_hash, account_id, expires_at, pending_totp) VALUES ($1, $2, now() + interval '5 minutes', true)`, [sha(t), m.id]);
      await token(m.id, m.contact.key, `token-${m.id}-long-enough`);
      await Promise.all([totp(req(place(), { code }, `bastah-session=${t}`)), reset.setNewPassword(`token-${m.id}-long-enough`, "a brand new one")]);
      expect(await sessions(m.id)).toBe(0);
    }
  }, 30_000);
  it("a password change with the old password never goes over a reset", async () => {
    const m = await merchant();
    const t = `open-${m.id}`;
    await pool.query(`INSERT INTO sessions (token_hash, account_id, expires_at) VALUES ($1, $2, now() + interval '5 minutes')`, [sha(t), m.id]);
    await token(m.id, m.contact.key, `token-${m.id}-long-enough`);
    const hash = await auth.hashPassword("a brand new one");
    const c = await pool.connect();
    await c.query("BEGIN");
    await auth.lockSignIns(c, m.id);
    const late = change(req(place(), { current: "the old password", next: "the thief's one" }, `bastah-session=${t}`));
    await new Promise((r) => setTimeout(r, 700));
    await c.query(`UPDATE accounts SET password_hash = $2 WHERE id = $1`, [m.id, hash]);
    await c.query(`DELETE FROM sessions WHERE account_id = $1`, [m.id]);
    await c.query("COMMIT");
    c.release();
    expect((await late).status).toBe(401);
    expect((await pool.query(`SELECT password_hash FROM accounts WHERE id = $1`, [m.id])).rows[0].password_hash).toBe(hash);
  });
});
