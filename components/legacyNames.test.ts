/* The Dukkan → Bastah rename of cookies and browser keys (legacyNames.ts): a browser that still carries the old names
   stays signed in and keeps what it saved. No database. */
import { NextRequest, NextResponse } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { legacyStorageScript, moveStorageKeys, oldName, readCookie, setCookie } from "./legacyNames";

vi.mock("@/server/db", () => ({ db: async () => { throw new Error("no database in tests"); } }));

const SITE = "https://bastah.co";
const request = (path: string, cookie?: string) => new NextRequest(`${SITE}${path}`, { headers: cookie ? { cookie } : {} });
/* the Set-Cookie lines of a response, by cookie name */
const setCookies = (res: NextResponse) => new Map(res.headers.getSetCookie().map((c) => [c.slice(0, c.indexOf("=")), c]));

class FakeStorage {
  m = new Map<string, string>();
  constructor(o: Record<string, string> = {}) { Object.entries(o).forEach(([k, v]) => this.m.set(k, v)); }
  get length() { return this.m.size; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
  all() { return Object.fromEntries(this.m); }
}

describe("oldName", () => {
  it("only the renamed names have an old one", () => {
    expect(oldName("bastah-session")).toBe("dukkan-session");
    expect(oldName("bastah-outbox:a@b.co")).toBe("dukkan-outbox:a@b.co");
    expect(oldName("seen-lang")).toBeNull();
    expect(oldName("dukkan-session")).toBeNull();
  });
});

describe("readCookie", () => {
  it("the new name first, then the old one, else nothing", () => {
    expect(readCookie(request("/", "bastah-session=new").cookies, "bastah-session")).toBe("new");
    expect(readCookie(request("/", "dukkan-session=old").cookies, "bastah-session")).toBe("old");
    expect(readCookie(request("/", "bastah-session=new; dukkan-session=old").cookies, "bastah-session")).toBe("new");
    expect(readCookie(request("/", "bastah-session=; dukkan-session=old").cookies, "bastah-session")).toBe("old");
    expect(readCookie(request("/", "seen-lang=en").cookies, "bastah-session")).toBeUndefined();
  });
});

describe("setCookie", () => {
  const opts = { httpOnly: true, sameSite: "lax" as const, secure: true, path: "/", maxAge: 3600 };

  it("a request that brought the old name: the new one is set and the old one expired, on the same path", () => {
    const res = NextResponse.json({});
    setCookie(request("/", "dukkan-session=tok"), res, "bastah-session", "tok", opts);
    const c = setCookies(res);
    expect(c.get("bastah-session")).toMatch(/^bastah-session=tok;.*Max-Age=3600/);
    expect(c.get("dukkan-session")).toMatch(/^dukkan-session=;.*Path=\/;.*Max-Age=0/);
  });

  it("no old cookie: only the new one", () => {
    const res = NextResponse.json({});
    setCookie(request("/"), res, "bastah-session", "tok", opts);
    expect([...setCookies(res).keys()]).toEqual(["bastah-session"]);
  });

  it("clearing (a log out): both names expire, even when the old one was not sent", () => {
    const res = NextResponse.json({});
    setCookie(request("/api/auth/signup"), res, "bastah-signup", "", { ...opts, path: "/api/auth/signup", maxAge: 0 });
    const c = setCookies(res);
    expect(c.get("bastah-signup")).toMatch(/Max-Age=0/);
    expect(c.get("dukkan-signup")).toMatch(/^dukkan-signup=;.*Path=\/api\/auth\/signup;.*Max-Age=0/);
  });
});

describe("a merchant signed in before the rename (only the old session cookie)", () => {
  it("middleware lets him into the dashboard, as with the new cookie; with neither he is sent to sign in", async () => {
    const { middleware } = await import("@/middleware");
    const signIn = (r: Response | undefined) => r?.headers.get("location") ?? "";
    expect(signIn(await middleware(request("/dashboard", "dukkan-session=tok")))).not.toMatch(/signin|signup|login/);
    expect(signIn(await middleware(request("/dashboard", "bastah-session=tok")))).not.toMatch(/signin|signup|login/);
    expect(signIn(await middleware(request("/dashboard")))).toMatch(/signin|signup|login/);
  });

  it("a Diwan staff member signed in before the rename keeps Diwan too", async () => {
    const { middleware } = await import("@/middleware");
    /* a staff-only page (the original theme, components/safe.ts pageAccess) without a staff session is the not-found page (404) */
    const status = async (c?: string) => (await middleware(request("/store?original=1", c)))?.status ?? 200;
    expect(await status("dukkan-diwan=tok")).not.toBe(404);
    expect(await status("bastah-diwan=tok")).not.toBe(404);
    expect(await status()).toBe(404);
  });

  it("the session's renewal moves it to the new name and expires the old one", async () => {
    const { renewCookie } = await import("@/server/auth");
    const res = NextResponse.json({});
    renewCookie(res, request("/api/orders", "dukkan-session=tok"));
    const c = setCookies(res);
    expect(c.get("bastah-session")).toMatch(/^bastah-session=tok;/);
    expect(c.get("dukkan-session")).toMatch(/Max-Age=0/);
  });
});

describe("the browser's saved keys", () => {
  const before = {
    "dukkan-outbox:a@b.co": '{"seen-example-list":1}',
    "dukkan-ticket-drafts:a@b.co": '["half a ticket"]',
    "dukkan-account": "a@b.co",
    "acct:a@b.co:seen-products": "[]",
    "seen-lang": "en",
  };
  const after = {
    "bastah-outbox:a@b.co": '{"seen-example-list":1}',
    "bastah-ticket-drafts:a@b.co": '["half a ticket"]',
    "bastah-account": "a@b.co",
    "acct:a@b.co:seen-products": "[]",
    "seen-lang": "en",
  };

  it("moveStorageKeys gives every old key its new name and leaves the rest", () => {
    const s = new FakeStorage(before);
    moveStorageKeys(s);
    expect(s.all()).toEqual(after);
  });

  it("a key that already has its new name is not overwritten, and the old one stays beside it", () => {
    const s = new FakeStorage({ "dukkan-outbox:a@b.co": "old tab", "bastah-outbox:a@b.co": "new tab" });
    moveStorageKeys(s);
    expect(s.all()).toEqual({ "dukkan-outbox:a@b.co": "old tab", "bastah-outbox:a@b.co": "new tab" });
  });

  it("the page's inline script does the same, in localStorage and sessionStorage, and twice is the same as once", () => {
    const window = { localStorage: new FakeStorage(before), sessionStorage: new FakeStorage({ "dukkan-2fa-ask": "1", "seen-tickets": "[]" }) };
    const run = () => new Function("window", legacyStorageScript)(window);
    run();
    run();
    expect(window.localStorage.all()).toEqual(after);
    expect(window.sessionStorage.all()).toEqual({ "bastah-2fa-ask": "1", "seen-tickets": "[]" });
  });

  it("the script never throws, even with storage blocked", () => {
    const blocked = { get length(): number { throw new Error("SecurityError"); } };
    expect(() => new Function("window", legacyStorageScript)({ localStorage: blocked, sessionStorage: blocked })).not.toThrow();
  });
});
