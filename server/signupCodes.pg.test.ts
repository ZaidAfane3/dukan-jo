/* A sign-up's emailed code on a real Postgres: strangers asking for codes to someone's address never keep that person
   from signing up. It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment (never
   read from .env.local) of a database on this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_signup_test npx vitest run server/signupCodes.pg.test.ts */
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const mail = vi.hoisted(() => ({ codes: [] as { to: string; code: string }[], fail: false, ip: "" }));
vi.mock("next/headers", async (real) => ({ ...(await real<object>()), headers: async () => new Headers({ "x-forwarded-for": mail.ip }) }));
vi.mock("./email", async (real) => ({
  ...(await real<object>()),
  emailOn: () => true,
  sendEmail: async (e: { to: string; code: string }) => {
    if (mail.fail) throw new Error("refused");
    mail.codes.push(e);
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

describe.skipIf(!ok)("a sign-up's code", () => {
  let pool: import("pg").Pool;
  let start: (r: NextRequest) => Promise<Response>;
  let code: { GET: (r: NextRequest) => Promise<Response>; POST: (r: NextRequest) => Promise<Response> };
  let n = Date.now() % 1_000_000;
  let net = 0;
  const place = () => `2001:db8:${(++net).toString(16)}:2::1`;
  const req = (ip: string, body?: unknown, cookie = "") => {
    mail.ip = ip;
    return new NextRequest(`http://${HOST}/x`, {
      method: body ? "POST" : "GET",
      headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json", "x-forwarded-for": ip },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  };
  const cookieOf = (r: Response) => r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  const signUp = async (ip: string, email: string) => {
    const r = await start(req(ip, { email, name: "Sara Test", phone: `079${String(1_000_000 + ++n)}`, password: "a good password", lang: "en" }));
    return { status: r.status, body: await r.json(), cookie: cookieOf(r) };
  };
  const type = async (ip: string, cookie: string, c: string) => {
    const r = await code.POST(req(ip, { code: c }, cookie));
    return { status: r.status, body: await r.json() };
  };
  const to = (email: string) => mail.codes.filter((c) => c.to === email).map((c) => c.code);

  beforeAll(async () => {
    process.env.DUKKAN_DATA_KEY ??= Buffer.alloc(32, 7).toString("base64");
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    start = (await import("@/app/api/auth/signup/route")).POST as typeof start;
    code = (await import("@/app/api/auth/signup/code/route")) as unknown as typeof code;
  }, 60_000);
  afterAll(async () => void (await pool?.end()));

  it("strangers from many connections: the owner of the address still gets a code that works, in his own browser only", async () => {
    const email = `v${++n}@example.test`;
    const strangers: string[] = [];
    for (let i = 0; i < 12; i++) strangers.push((await signUp(place(), email)).cookie);
    /* six short, then one long for everyone after */
    expect(to(email)).toHaveLength(7);
    const me = place();
    const mine = await signUp(me, email);
    expect(mine.body).toEqual({ result: "code", email, long: true });
    expect(to(email)).toHaveLength(7);
    expect(await (await code.GET(req(me, undefined, mine.cookie))).json()).toEqual({ pending: true, email, long: true });
    /* a stranger's guesses, on his own sign-up of the same address, take nothing from the owner */
    for (let i = 0; i < 20; i++) expect((await type(place(), strangers[11], "ABCDEFGHJK")).body.result).toBe("wrong");
    const long = to(email)[6];
    expect((await type(me, mine.cookie, long)).body).toMatchObject({ result: "ok", account: { email } });
    /* the answer was lost, or a second tab: made; and a stranger's waiting sign-up can't use it after */
    expect((await type(me, mine.cookie, long)).body.result).toBe("made");
    expect((await type(place(), strangers[0], long)).body.result).toBe("taken");
  }, 60_000);
  it("the same right long code sent twice at once makes one account", async () => {
    const email = `w${++n}@example.test`;
    for (let i = 0; i < 7; i++) await signUp(place(), email);
    const me = place();
    const { cookie } = await signUp(me, email);
    const long = to(email).at(-1)!;
    const both = await Promise.all([type(me, cookie, long), type(me, cookie, long)]);
    expect(both.map((b) => b.body.result).sort()).toEqual(["made", "ok"]);
  }, 60_000);
  it("a long code whose email failed is sent again, and one address's code is wrong for another", async () => {
    const [a, b] = [`x${++n}@example.test`, `y${++n}@example.test`];
    for (const e of [a, b]) for (let i = 0; i < 6; i++) await signUp(place(), e);
    mail.fail = true;
    expect((await signUp(place(), a)).body.result).toBe("send-failed");
    mail.fail = false;
    const me = place();
    const mine = await signUp(me, a);
    expect(mine.body.long).toBe(true);
    await signUp(place(), b);
    expect((await type(me, mine.cookie, to(b).at(-1)!)).body.result).toBe("wrong");
    expect((await type(me, mine.cookie, to(a).at(-1)!)).body.result).toBe("ok");
  }, 60_000);
});
