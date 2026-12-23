/* Signing in or up when an answer got lost on the way (accounts.ts `step`): the same step again never says "taken" or
   "wrong code" about what its own first try did. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const me = { email: "sara@example.test", name: "Sara", phone: "+962790001111" };
type Said = [status: number, body: object] | "lost";
let server: (path: string, method: string, n: number) => Said;
let asked: string[] = [];
const store = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: (i: number) => [...m.keys()][i] ?? null, get length() { return m.size; } };
};
let accounts: typeof import("./accounts");
beforeEach(async () => {
  vi.resetModules();
  asked = [];
  vi.stubGlobal("localStorage", store());
  vi.stubGlobal("sessionStorage", store());
  vi.stubGlobal("window", Object.assign(new EventTarget(), { localStorage, sessionStorage, location: { pathname: "/signup", search: "", hash: "" }, setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => undefined }));
  vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible", cookie: "", documentElement: { lang: "ar" } }));
  vi.stubGlobal("fetch", async (path: string, o?: { method?: string }) => {
    const method = o?.method ?? "GET";
    const name = `${method} ${path}`;
    asked.push(name);
    const said = path.startsWith("/api/store") ? ([200, { result: "ok", data: {}, rev: 1, versions: {} }] as Said) : server(path, method, asked.filter((x) => x === name).length);
    if (said === "lost") throw new TypeError("Failed to fetch");
    return new Response(JSON.stringify(said[1]), { status: said[0] });
  });
  accounts = await import("./accounts");
});
const details = { ...me, password: "Zebra-lamp-4417", lang: "en" as const };

describe("an answer lost while signing in or up", () => {
  it("sign-up made the account at once and its answer was lost: again is signed in, not taken", async () => {
    server = (path, _m, n) => (path === "/api/auth/signup" ? (n === 1 ? "lost" : [409, { result: "taken" }]) : path === "/api/auth/login" ? [200, { result: "ok", account: me }] : [401, { result: "none" }]);
    expect(await accounts.createAccount(details)).toBe("error");
    expect(await accounts.createAccount(details)).toBe("ok");
  });

  it("an email that is really taken stays taken, and nobody is signed in for it", async () => {
    server = (path) => (path === "/api/auth/signup" ? [409, { result: "taken" }] : [200, { result: "ok", account: me }]);
    expect(await accounts.createAccount(details)).toBe("taken");
    expect(asked).toEqual(["POST /api/auth/signup"]);
  });

  it("the sign-up's code used by the lost try: signed in with it", async () => {
    server = (path, _m, n) => (path === "/api/auth/signup" ? [200, { result: "code", email: me.email }] : path === "/api/auth/signup/code" ? (n === 1 ? "lost" : [410, { result: "gone" }]) : [200, { result: "ok", account: me }]);
    expect(await accounts.createAccount(details)).toBe("code");
    expect(await accounts.signupCode("123456")).toBe("error");
    expect(await accounts.signupCode("123456")).toBe("ok");
    expect(accounts.madeProfile()?.email).toBe(me.email);
  });

  it("another account signed in here is not this sign-up's", async () => {
    server = (path, _m, n) => (path === "/api/auth/signup" ? [200, { result: "code", email: me.email }] : path === "/api/auth/signup/code" ? (n === 1 ? "lost" : [409, { result: "made" }]) : [200, { result: "ok", account: { ...me, email: "omar@example.test" } }]);
    await accounts.createAccount(details);
    await accounts.signupCode("123456");
    expect(await accounts.signupCode("123456")).toBe("made");
  });

  it("the 2-step code used by the lost try: signed in; a wrong code stays wrong", async () => {
    let signedIn = true;
    server = (path, _m, n) => (path === "/api/auth/totp" ? (n === 1 ? "lost" : [401, { result: "wrong" }]) : signedIn ? [200, { result: "ok", account: me }] : [401, { result: "none" }]);
    expect(await accounts.logInCode("123456")).toBe("error");
    expect(await accounts.logInCode("123456")).toBe("ok");
    signedIn = false;
    expect(await accounts.logInCode("999999")).toBe("wrong");
  });

  it("pressed twice, the step goes once", async () => {
    server = (path) => (path === "/api/auth/signup" ? [200, { result: "code", email: me.email }] : [401, { result: "none" }]);
    expect(await Promise.all([accounts.createAccount(details), accounts.createAccount(details)])).toEqual(["code", "code"]);
    expect(asked).toEqual(["POST /api/auth/signup"]);
  });
});
