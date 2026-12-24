/* A request answered once is answered the same after the server restarted (server/onceKey.ts), against a real database. */
import { NextRequest, NextResponse } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { REQUEST_KEY } from "@/components/sendChange";

const url = process.env.DATABASE_URL ?? "";
const local = process.env.LOCAL_PG === "1" && /@(127\.0\.0\.1|localhost)(:\d+)?\/\w*_test$/.test(url);
const post = (body: string) => new NextRequest("http://localhost/api/x", { method: "POST", body, headers: { [REQUEST_KEY]: "pg-test-key-1" } });

describe.skipIf(!local)("a request's answer outlives the server", () => {
  it("the repeat after a restart gets it, sealed in the database, and makes nothing", async () => {
    const who = `t-${Date.now()}`;
    const make = vi.fn(async () => NextResponse.json({ result: "ok", id: 7, name: "سارة" }, { status: 201 }));
    const first = await import("./onceKey");
    expect((await first.onceByKey(who, post('{"a":1}'), make)).status).toBe(201);
    vi.resetModules();
    const { onceByKey } = await import("./onceKey");
    const r = await onceByKey(who, post('{"a":1}'), make);
    expect([r.status, await r.json()]).toEqual([201, { result: "ok", id: 7, name: "سارة" }]);
    expect(make).toHaveBeenCalledTimes(1);
    const { Client } = await import("pg");
    const c = new Client({ connectionString: url });
    await c.connect();
    const kept = (await c.query(`SELECT body FROM request_answers ORDER BY made_at DESC LIMIT 1`)).rows[0].body;
    await c.end();
    expect(kept).not.toMatch(/سارة|result/);
    await onceByKey(who, post('{"a":2}'), make);
    expect(make).toHaveBeenCalledTimes(2);
  }, 60_000);
});
