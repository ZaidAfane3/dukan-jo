/* What is asked before an uploaded file is read through (server/mediaBytes.ts): the plan for a video, room for one more
   proof, and how many files of one account are on their way at the same moment. Real routes, a stand-in database. */
import { NextRequest } from "next/server";
import { expect, it, vi } from "vitest";
import { SITE_HOST } from "@/components/siteAddress";

let id = 0;
let proofs = 0;
const connects = vi.fn();
const query = async (sql: string) => {
  if (sql.includes("FROM sessions s JOIN accounts")) return { rows: [{ id, email: `a${id}@b.co`, name: "S", phone: "", totp_on: false, pending_totp: false, stale: false, suspended: false }] };
  if (sql.includes("AS kind_n")) return { rows: [{ all_n: proofs, kind_n: proofs, used: 0, next_seq: 1 }] };
  return { rows: [], rowCount: 0 };
};
const pool = { query, connect: async () => { connects(); throw new Error("no transaction expected"); } };
vi.mock("@/server/db", () => ({ db: async () => pool }));
const read = vi.fn((..._a: unknown[]) => null);
vi.mock("@/server/documents", async (real) => ({ ...(await real<typeof import("@/server/documents")>()), checkUpload: (...a: unknown[]) => read(...a) }));

const media = await import("@/app/api/media/route");
const documents = await import("@/app/api/documents/route");
const { putMedia } = await import("@/server/media");

const headers = { host: SITE_HOST, origin: `https://${SITE_HOST}`, cookie: "bastah-session=good", "cf-connecting-ip": "40.0.0.2" };
const post = (path: string, body: BodyInit, type: string) =>
  new NextRequest(`https://${SITE_HOST}${path}`, { method: "POST", headers: { ...headers, "content-type": type }, body, duplex: "half" } as ConstructorParameters<typeof NextRequest>[1]);

it("a video on a plan without it is refused before it is read: even one that is not a real video", async () => {
  const notReal = Buffer.from("\0\0\0\x18ftypisom\0\0\0\0isommp42broken", "latin1");
  expect(await putMedia(pool as never, "1", "background", notReal)).toEqual({ ok: false, problem: "plan" });
  expect(connects).not.toHaveBeenCalled();
});

it("a sixth proof is refused before the file is read", async () => {
  id = 11;
  const send = () => documents.POST(post("/api/documents", JSON.stringify({ kind: "courier_proof", data: "AAAA" }), "application/json"));
  proofs = 5;
  const r = await send();
  expect([r.status, await r.json()]).toEqual([409, { result: "too-many" }]);
  expect(read).not.toHaveBeenCalled();
  proofs = 4;
  expect((await send()).status).toBe(400);
  expect(read).toHaveBeenCalledTimes(1);
});

it("one account has two background files on their way at most; the place is given back when one ends", async () => {
  id = 12;
  const ends: (() => void)[] = [];
  const open = () => media.POST(post("/api/media?kind=background", new ReadableStream({ start: (c) => void ends.push(() => c.close()) }), "video/mp4"));
  const first = [open(), open()];
  await vi.waitFor(async () => expect((await media.POST(post("/api/media?kind=background", "", "video/mp4"))).status).toBe(429));
  /* a picture is not held back by them */
  expect((await media.POST(post("/api/media?kind=product", "x", "image/png"))).status).toBe(400);
  ends.forEach((end) => end());
  expect((await Promise.all(first)).map((r) => r.status)).toEqual([400, 400]);
  expect((await media.POST(post("/api/media?kind=background", "x", "video/mp4"))).status).toBe(400);
});
