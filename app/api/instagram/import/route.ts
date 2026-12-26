import type { NextRequest } from "next/server";
import { answer, guarded, readJsonOr, startRunning, unreadable } from "@/server/auth";
import { db } from "@/server/db";
import { INSTAGRAM_ID } from "@/components/records";
import { LIMITS } from "@/components/diwan/platformSettings";
import { IgError, importPosts, readLink } from "@/server/instagram";
import { cleanImportEdit, type ImportEdit } from "@/components/instagramEdits";
import { igCall } from "../guard";
import { langOr } from "@/components/langs";

export const dynamic = "force-dynamic";

/* POST { ids, lang, start, ranks, edits? }: imports these posts as hidden products (components/InstagramImport.tsx sends
   the posts he reviewed a few at a time, IMPORT_BATCH, and shows the progress; server/instagram.ts importPosts).
   `start`: when the import began; `ranks`: each post's place in it (0 the first), so the products keep his order.
   `edits`: { [post id]: what he set for its product in the review } (components/instagramEdits.ts cleanImportEdit:
   name, price, sale, quantity, unlimited, description, categories, pictures), checked here and made into the product
   through records.ts cleanProduct; a post without one is imported from its caption. Answers { added, skipped (already imported), failed: [{ id, why }] }: each post on its own, one that failed
   does not stop the rest.
   Refused: 400 "invalid", 409 "not-connected", 400 "token" (Instagram no longer takes the token), 429 "busy" (an import
   of his is running already), "limit" or "slow-down", 502 "down". */

/* the most posts one call takes: the page sends 5 (components/InstagramImport.tsx IMPORT_BATCH) */
const IMPORT_BATCH = 10;
const PAGE_BATCH = 5;
/* the calls one import may make in 15 minutes: twice the calls of the largest import Diwan can allow
   (LIMITS.instagramPostsMax posts, 1,000 at 5 a call is 200), so the page's tries again after a refusal fit too */
const IMPORT_CALLS = Math.ceil(LIMITS.instagramPostsMax / PAGE_BATCH) * 2;

export const POST = guarded(async (req: NextRequest) => {
  /* a whole import is many calls (200 posts at 5 a call is 40) */
  const g = await igCall(req, { name: "ig-import", max: IMPORT_CALLS, minutes: 15 });
  if (!("a" in g)) return g;
  /* 5 posts with his edits (a description is up to 2,000 letters, Arabic ones two bytes each) */
  const read = await readJsonOr(req, 64_000);
  if (!("body" in read)) return unreadable(read.why);
  const b = read.body;
  const ids = Array.isArray(b.ids) ? b.ids : [];
  if (!ids.length || ids.length > IMPORT_BATCH || ids.some((x) => typeof x !== "string" || !INSTAGRAM_ID.test(x)) || new Set(ids).size !== ids.length) return answer({ result: "invalid" }, 400);
  const lang = langOr(b.lang);
  const edits = new Map<string, ImportEdit>();
  if (b.edits !== undefined) {
    if (!b.edits || typeof b.edits !== "object" || Array.isArray(b.edits)) return answer({ result: "invalid" }, 400);
    for (const id of ids as string[]) {
      if (!Object.hasOwn(b.edits, id)) continue;
      const e = cleanImportEdit((b.edits as Record<string, unknown>)[id]);
      if (!e) return answer({ result: "invalid" }, 400);
      edits.set(id, e);
    }
  }
  /* the import's start: now, or a moment ago (a long import), never a made-up date */
  const now = Date.now();
  const start = typeof b.start === "number" && Number.isFinite(b.start) ? Math.min(now, Math.max(now - 6 * 3_600_000, Math.floor(b.start))) : now;
  const ranks = b.ranks && typeof b.ranks === "object" && !Array.isArray(b.ranks) ? (b.ranks as Record<string, unknown>) : {};
  const rankOf = (id: string) => {
    const r = ranks[id];
    return typeof r === "number" && Number.isInteger(r) && r >= 0 && r < 10_000 ? r : 0;
  };
  const pool = await db();
  const link = await readLink(pool, g.a.id);
  if (!link) return answer({ result: "not-connected" }, 409);
  /* one import call of his at a time: two tabs can't fetch the same pictures twice over */
  const done = startRunning(`ig-import:${g.a.id}`, 1);
  if (!done) return answer({ result: "busy" }, 429);
  try {
    const r = await importPosts(pool, g.a.id, link.token, ids as string[], { lang, created: (id) => start - rankOf(id), edits });
    return answer({ result: "ok", ...r });
  } catch (e) {
    if (e instanceof IgError) return answer({ result: e.problem }, e.problem === "token" ? 400 : e.problem === "limit" ? 429 : 502);
    throw e;
  } finally {
    done();
  }
});
