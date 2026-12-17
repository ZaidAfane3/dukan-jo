/* The checks every request that changes something goes through (server/auth.ts): it must come from Bastah's own pages
   (CSRF), and the limits on tries count the right visitor, with a fake clock. No database. */
import type { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SITE_HOST } from "@/components/siteAddress";

vi.mock("./db", () => ({ db: async () => { throw new Error("no database in tests"); } }));

const { countTry, limitReached, sameOrigin, tooMany, tooManyAtStore, tooManyFor, visitorIp } = await import("./auth");
type FoundStore = Parameters<typeof tooManyAtStore>[2];

const req = (h: Record<string, string>) => ({ headers: new Headers(h) }) as unknown as NextRequest;

describe("sameOrigin (against cross-site requests)", () => {
  it("Bastah's own https page is accepted", () => {
    expect(sameOrigin(req({ origin: `https://${SITE_HOST}`, host: SITE_HOST }))).toBe(true);
  });

  it("no Origin, a broken one, another site, http, or a look-alike host are refused", () => {
    for (const origin of ["", "null", "not a url", "https://evil.com", `http://${SITE_HOST}`, `https://${SITE_HOST}.evil.com`, `https://evil.com/${SITE_HOST}`, `https://user@evil.com`]) {
      const h: Record<string, string> = { host: SITE_HOST };
      if (origin) h.origin = origin;
      expect(sameOrigin(req(h)), origin || "(none)").toBe(false);
    }
  });

  it("a made-up Host or X-Forwarded-Host header can't make another site's page pass", () => {
    expect(sameOrigin(req({ origin: "https://evil.com", host: "evil.com", "x-forwarded-host": "evil.com" }))).toBe(false);
  });

  it("a copy on this computer: localhost page to a localhost server, the same port only", () => {
    expect(sameOrigin(req({ origin: "http://localhost:3000", host: "localhost:3000" }))).toBe(true);
    expect(sameOrigin(req({ origin: "http://localhost:3000", host: "localhost:3001" }))).toBe(false);
    /* a localhost page talking to the real site is not a local copy */
    expect(sameOrigin(req({ origin: "http://localhost:3000", host: SITE_HOST }))).toBe(false);
  });
});

describe("visitorIp", () => {
  it("Cloudflare's header first, then the first forwarded address", () => {
    expect(visitorIp(req({ "cf-connecting-ip": "1.2.3.4", "x-forwarded-for": "9.9.9.9" }))).toBe("1.2.3.4");
    expect(visitorIp(req({ "x-forwarded-for": " 5.6.7.8 , 9.9.9.9" }))).toBe("5.6.7.8");
    expect(visitorIp(req({}))).toBe("local");
  });
  it("IPv6 by its /64, an IPv4 written as IPv6 as itself", () => {
    expect(visitorIp(req({ "cf-connecting-ip": "2001:db8:1:2::5" }))).toBe("2001:db8:1:2::/64");
    expect(visitorIp(req({ "cf-connecting-ip": "[2001:DB8:1:2:aaaa:bbbb:cccc:dddd]" }))).toBe("2001:db8:1:2::/64");
    expect(visitorIp(req({ "cf-connecting-ip": "::ffff:1.2.3.4" }))).toBe("1.2.3.4");
  });
  it("a very long header is cut, never a crash", () => {
    expect(visitorIp(req({ "x-forwarded-for": "1".repeat(10_000) })).length).toBeLessThanOrEqual(64);
  });
});

describe("limits on tries (fake clock)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-17T10:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  it("tooMany: the try past the limit is refused, and a window later it is free again", () => {
    const r = req({ "cf-connecting-ip": "20.0.0.1" });
    for (let i = 0; i < 5; i++) expect(tooMany(r, "login-test", 5, 10)).toBe(false);
    expect(tooMany(r, "login-test", 5, 10)).toBe(true);
    /* the window slides: just after it, the last window still weighs in */
    vi.advanceTimersByTime(10 * 60_000 + 1);
    expect(tooMany(r, "login-test", 5, 10)).toBe(true);
    vi.advanceTimersByTime(20 * 60_000);
    expect(tooMany(r, "login-test", 5, 10)).toBe(false);
  });

  it("each visitor has his own count", () => {
    for (let i = 0; i < 6; i++) tooMany(req({ "cf-connecting-ip": "20.0.0.2" }), "signup-test", 5, 10);
    expect(tooMany(req({ "cf-connecting-ip": "20.0.0.3" }), "signup-test", 5, 10)).toBe(false);
  });

  it("tooManyAtStore: counted per store, so one store's tries never slow the same address at another", () => {
    const r = req({ "cf-connecting-ip": "20.0.0.4" });
    const a = "1" as FoundStore;
    const b = "2" as FoundStore;
    for (let i = 0; i < 3; i++) tooManyAtStore(r, "contact-test", a, 3, 10);
    expect(tooManyAtStore(r, "contact-test", a, 3, 10)).toBe(true);
    expect(tooManyAtStore(r, "contact-test", b, 3, 10)).toBe(false);
  });

  it("limitReached only looks; countTry counts", () => {
    const key = "orders-test:42";
    for (let i = 0; i < 100; i++) expect(limitReached(key, 2, 10)).toBe(false);
    countTry(key, 10);
    countTry(key, 10);
    expect(limitReached(key, 2, 10)).toBe(true);
  });

  it("zero allowed: the first try is already too many", () => {
    expect(tooManyFor("zero-test:1", 0, 10)).toBe(true);
  });
});
