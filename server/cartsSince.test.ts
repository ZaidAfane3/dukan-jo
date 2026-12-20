/* Abandoned carts "Last 7 / 30 days" (server/storeCarts.ts listStoreCarts) start at 00:00 Jordan time 6 / 29 days
   before today, like every other report period (components/storeNumbers.ts periodSpans lastDays), not 168 / 720 hours
   back from now. The SQL itself runs only on a developer's own Postgres (LOCAL_PG=1, a DATABASE_URL on 127.0.0.1 /
   localhost from .env.local), in a read-only SELECT. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { periodSpans } from "@/components/storeNumbers";

vi.mock("./db", () => ({ db: async () => ({}) }));
const { cartsSince } = await import("./storeCarts");

function localUrl(): string | null {
  if (process.env.LOCAL_PG !== "1") return null;
  let url = process.env.DATABASE_URL ?? "";
  if (!url) {
    try {
      url = readFileSync(path.resolve(__dirname, "../.env.local"), "utf8").match(/^DATABASE_URL=(.*)$/m)?.[1]?.trim() ?? "";
    } catch {
      return null;
    }
  }
  try {
    const host = new URL(url).hostname;
    return host === "127.0.0.1" || host === "localhost" ? url : null;
  } catch {
    return null;
  }
}
const URL_ = localUrl();

describe("abandoned carts: the range starts on a Jordan day", () => {
  it("counts whole Jordan days back, never a rolling number of hours", () => {
    const sql = cartsSince("$2::int");
    expect(sql).not.toMatch(/now\(\)\s*-\s*interval '(7|30) days'/);
    expect(sql).toContain("date_trunc('day', now() AT TIME ZONE 'Asia/Amman') - interval '6 days') AT TIME ZONE 'Asia/Amman'");
    expect(sql).toContain("date_trunc('day', now() AT TIME ZONE 'Asia/Amman') - interval '29 days') AT TIME ZONE 'Asia/Amman'");
    expect(sql).toContain("date_trunc('month', now() AT TIME ZONE 'Asia/Amman') AT TIME ZONE 'Asia/Amman'");
  });

  it.skipIf(!URL_)("on a local Postgres: the same start as periodSpans for last 7 / 30 days and this month", async () => {
    const { Client } = await import("pg");
    const c = new Client({ connectionString: URL_ as string });
    await c.connect();
    try {
      for (const nowText of ["2026-12-19T15:00:00+03:00", "2026-12-19T00:30:00+03:00", "2026-12-18T23:59:00+03:00", "2026-03-01T02:00:00+03:00"]) {
        const now = Date.parse(nowText);
        const sql = cartsSince("$1::int", "$2::timestamptz");
        const at = async (range: number) => ((await c.query(`SELECT (${sql}) AS since`, [range, new Date(now)])).rows[0].since as Date).getTime();
        expect(await at(0)).toBe(periodSpans({ kind: "last7" }, now).span.from);
        expect(await at(1)).toBe(periodSpans({ kind: "last30" }, now).span.from);
        expect(await at(2)).toBe(periodSpans({ kind: "thisMonth" }, now).span.from);
      }
    } finally {
      await c.end();
    }
  });
});
