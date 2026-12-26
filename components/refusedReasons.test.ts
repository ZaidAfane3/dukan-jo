/* A send that was not kept hands its answer to the page, so the page says why (whyRefused.ts) and not only "try again":
   support tickets (ticketsApi.ts) and the theme checkout (themes.ts buyTheme). */
import { beforeEach, expect, it, vi } from "vitest";
import type { Said } from "./merchantApi";

const next = vi.hoisted(() => ({ said: null as unknown }));
vi.mock("./merchantApi", () => ({ merchantCall: async () => next.said, onServer: () => true }));
const { createTicket } = await import("./ticketsApi");
const { buyTheme } = await import("./themes");
const { whyRefused } = await import("./whyRefused");

const theme = { id: "x", price: 5 } as Parameters<typeof buyTheme>[0];
beforeEach(() => void (next.said = null));

it.each<[string, Said, string]>([
  ["no answer", null, "Couldn't reach Bastah. Check your connection and try again."],
  ["signed out", { status: 401, data: { result: "none" } }, "You were signed out. Sign in again to keep working."],
  ["too many tries", { status: 429, data: { result: "slow-down" } }, "Too many tries. Wait a few minutes and try again."],
])("%s: the ticket and the purchase each keep the reason", async (_what, said, words) => {
  next.said = said;
  const t = await createTicket({ subject: "s", category: 0, message: "m", pictures: [] });
  expect(!t.ok && whyRefused("en", t.said)).toBe(words);
  const b = await buyTheme(theme, "card");
  expect(!b.ok && b.why === "failed" && whyRefused("en", b.said)).toBe(words);
});
