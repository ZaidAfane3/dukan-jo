/* Meta's passing faults come as an "OAuthException" too: they are "down" (try again), never "token" (connect again) */
import { afterEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { tokenAccount } from "./instagram";

vi.stubEnv("META_APP_ID", "123456789012345");
vi.stubEnv("META_LOGIN_CONFIG_ID", "123456789012345");
vi.stubEnv("META_APP_SECRET", "a".repeat(32));
afterEach(() => vi.unstubAllGlobals());

const CASES: [string, number, Record<string, unknown>, string][] = [
  ["code 1", 400, { code: 1, type: "OAuthException" }, "down"],
  ["code 2, passing", 500, { code: 2, type: "OAuthException", is_transient: true }, "down"],
  ["marked as passing", 400, { code: 99, type: "OAuthException", is_transient: true }, "down"],
  ["a 503", 503, { type: "OAuthException" }, "down"],
  ["an ended token", 400, { code: 190, type: "OAuthException" }, "token"],
  ["an ended token in a 5xx", 500, { code: 190, type: "OAuthException" }, "token"],
  ["another OAuth error", 400, { code: 100, type: "OAuthException" }, "token"],
  ["too many calls, passing", 400, { code: 4, type: "OAuthException", is_transient: true }, "limit"],
];
const answers = (status: number, error: unknown) => {
  const f = vi.fn(async () => Response.json({ error }, { status }));
  vi.stubGlobal("fetch", f);
  vi.spyOn(console, "error").mockImplementation(() => {});
  return f;
};

it.each(CASES)("reading with a token: %s", async (_n, status, error, problem) => {
  const f = answers(status, error);
  await expect(tokenAccount("IGAA" + "x".repeat(40))).rejects.toMatchObject({ problem });
  /* asked once: nothing tries again by itself */
  expect(f).toHaveBeenCalledTimes(1);
});

it.each(CASES)("swapping the code: %s", async (_n, status, error, problem) => {
  const f = answers(status, error);
  const { codeToToken } = await import("./instagramLogin");
  expect(await codeToToken(new NextRequest("https://bastah.co/api/instagram/callback"), "code-1234567890")).toBe(problem);
  expect(f).toHaveBeenCalledTimes(1);
});
