import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { REQUEST_KEY } from "@/components/sendChange";
import { seal } from "./crypto";
import { db } from "./db";

type Conn = { query: (sql: string, params: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> };

/* A change is done once even when its request comes twice: a double click, or a retry after an answer that got lost.
   Every change the pages send carries a key (components/sendChange.ts); the same request with the same key from the same
   person gets the first one's answer instead of being done again, so it neither makes a second thing nor hears "already
   exists" about its own. Every route of a signed-in merchant or staff member has it from its wrapper (server/tickets.ts
   merchantRoute, server/documents.ts documentsRoute, server/staff.ts staffRoute); a route without a wrapper calls it
   itself. The answers are kept in the database (request_answers, sealed, under a hash), so a restart of the server in
   between changes nothing. While the first one is still running, a repeat waits for it (one server). A server that stops
   between doing the change and keeping its answer (a moment) loses that answer, unless the route keeps it in the change's
   own transaction (InTx below): then both are there or neither is. */

/* minutes an answer is kept: a day for a POST (something made, sent or changed in the store: store/memory.ts knows an old
   answer by its number); a PUT, PATCH or DELETE is asked again sooner, as somebody else may have set it since */
const KEEP = { made: 24 * 60, set: 10 };
/* an answer larger than any change gives is not kept */
const MAX_ANSWER = 64_000;
/* the body (its start, when it is this big) is part of what makes a request the same one: other words, or another
   password, under the same key are another request */
const MAX_BOUND = 200_000;
async function startOf(req: NextRequest): Promise<Buffer> {
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    const r = req.clone().body?.getReader();
    while (r && size < MAX_BOUND) {
      const { done, value } = await r.read();
      if (done) break;
      parts.push(value);
      size += value.length;
    }
    /* the rest is the route's to read; this copy of it is let go */
    if (size >= MAX_BOUND) void r?.cancel().catch(() => {});
  } catch {
    /* cut off on the way: the route says so */
  }
  return Buffer.concat(parts).subarray(0, MAX_BOUND);
}
type Kept = { status: number; body: string; headers: [string, string][] };
const making = new Map<string, Promise<Kept | NextResponse>>();
const answerOf = (k: Kept) => new NextResponse(k.body, { status: k.status, headers: k.headers });

/** A key the page may send: letters, digits, "-" and "_", 8 to 80 long (anything else: no key, the request runs as usual) */
export const okKey = (k: unknown): k is string => typeof k === "string" && /^[A-Za-z0-9_-]{8,80}$/.test(k);
/** The key this request came with */
export const requestKey = (req: { headers: Pick<Headers, "get"> }): string | undefined => {
  const k = req.headers.get(REQUEST_KEY);
  return okKey(k) ? k : undefined;
};

/** For a change that keeps its answer in its own transaction, through its open connection `c`. No key: both do nothing. */
export type InTx = {
  /** the answer of this same request, when it is done already: asked under the change's lock, so a repeat that ran on
      another server at the same moment is seen too */
  had: (c: Conn) => Promise<NextResponse | null>;
  /** keeps the answer with the change. A failure is the change's failure: the caller rolls back */
  keep: (c: Conn, status: number, body: unknown) => Promise<void>;
};

const JSON_HEADERS: [string, string][] = [["content-type", "application/json"], ["cache-control", "no-store"]];
const HAD = `SELECT status, body FROM request_answers WHERE id = $1 AND made_at > now() - make_interval(mins => $2)`;
const KEEP_IT = `INSERT INTO request_answers (id, status, body) VALUES ($1, $2, $3) ON CONFLICT (id) DO UPDATE SET status = $2, body = $3, made_at = now()`;
const CLEAR_OLD = `DELETE FROM request_answers WHERE made_at < now() - make_interval(mins => $1)`;

/** Runs `make` once per `who` (the staff member or account), address, key and body; a repeat gets the same answer. An
    answer that is not a success (4xx/5xx) is not kept, so a corrected or later try runs again. No key: it just runs.
    `again`: what a repeat does before it gets the kept answer (its body): the server may have stopped after keeping it.
    When it answers false, the kept answer is not true any more and the request runs as a new one (Still below). */
export async function onceByKey(who: string, req: NextRequest, make: (kept: InTx) => Promise<NextResponse>, again?: (body: string) => Promise<void | boolean>): Promise<NextResponse> {
  const minutes = KEEP[req.method === "POST" ? "made" : "set"];
  const key = requestKey(req);
  if (!key || req.method === "GET" || req.method === "HEAD") return make({ had: async () => null, keep: async () => {} });
  const id = createHash("sha256").update(JSON.stringify([who, req.method, req.nextUrl.pathname, req.nextUrl.search, key])).update(await startOf(req)).digest("base64url");
  const read = async (c: Conn): Promise<Kept | null> => {
    const had = (await c.query(HAD, [id, minutes])).rows[0];
    return had ? { status: Number(had.status), body: String(had.body), headers: JSON_HEADERS } : null;
  };
  let inside = false;
  const kept: InTx = {
    had: async (c) => {
      const k = await read(c);
      if (k) inside = true;
      return k && answerOf(k);
    },
    keep: async (c, status, body) => {
      const text = JSON.stringify(body);
      if (status >= 300 || text.length > MAX_ANSWER) return;
      await c.query(KEEP_IT, [id, status, seal(text)]);
      inside = true;
    },
  };
  const going = making.get(id);
  if (going) {
    const k = await going;
    return k instanceof NextResponse ? make(kept) : answerOf(k);
  }
  const answer = (async (): Promise<Kept | NextResponse> => {
    const had = await read(await db());
    if (had && (await again?.(had.body)) !== false) return had;
    const r = await make(kept);
    /* a file is not an answer to keep */
    if (!(r.headers.get("content-type") ?? "").includes("json")) return r;
    const k: Kept = { status: r.status, body: await r.text(), headers: [...r.headers.entries()] };
    if (k.status < 300 && k.body.length <= MAX_ANSWER) await (inside ? clearOld() : keepAnswer(id, k));
    return k;
  })();
  making.set(id, answer);
  try {
    const k = await answer;
    return k instanceof NextResponse ? k : answerOf(k);
  } finally {
    making.delete(id);
  }
}

/** Whether what a kept answer (its body) says is still so. A repeat can come hours later, when what was done has been
    undone by another request, device or person: he then wants it done now, and an old "ok" would be untrue. `req`: read
    only through a clone, the route reads it after. */
export type Still<Me = string> = (kept: Record<string, any>, me: Me, params: Record<string, string>, req: NextRequest) => Promise<boolean>;
/** For a change that is right to do again: harmless twice, or its route knows its own repeat */
export const doneAgain = async () => false;
/** For something made: it has not been deleted since (`id`: where the answer names it) */
export const stillThere = (table: "store_campaigns" | "merchant_campaigns" | "announcements" | "popups" | "dukkan_pages" | "catalog_themes", id: (kept: Record<string, any>) => unknown = (k) => k.id): Still<unknown> =>
  async (kept) => !!(await (await db()).query(`SELECT 1 FROM ${table} WHERE id = $1`, [id(kept)])).rows.length;

/* what was done is done: an answer that can't be kept is only said in the log */
async function keepAnswer(id: string, k: Kept): Promise<void> {
  try {
    await (await db()).query(KEEP_IT, [id, k.status, seal(k.body)]);
    await clearOld();
  } catch (e) {
    console.error("[once] an answer was not kept:", (e as Error)?.message ?? e);
  }
}
async function clearOld(): Promise<void> {
  await (await db()).query(CLEAR_OLD, [KEEP.made]).catch((e) => console.error("[once] old answers were not cleared:", (e as Error)?.message ?? e));
}
