import type { NextRequest } from "next/server";
import { answer, currentAccount, guarded, otherAccount, readBytes, sameOrigin, signedOut, startRunning, tooManyFor } from "@/server/auth";
import { db } from "@/server/db";
import { putMedia } from "@/server/media";
import { isMediaKind, MEDIA_LIMITS, type MediaKind } from "@/components/mediaRules";

export const dynamic = "force-dynamic";

/* A merchant's store keeps a picture (or the page background's video) as a file: POST /api/media?kind=product|logo|design|
   background with the file's bytes as the body. Answers { result: "ok", id, url, bytes }, and the page saves the url
   ("/media/<id>") in place of the picture (components/media.ts). Sending the same bytes again gives the same file.

   Refused like saving the store (app/api/store/change): 401 signed out, 403 "forbidden" (not from Bastah's own pages),
   423 "suspended", 409 "other-account" (the page names another account than the session's, server/auth.ts
   otherAccount). Also 400 "invalid" (not a picture or video this kind takes, read from its bytes), 413 "too-big" (over the file's limit), 403 "plan" (a video, and the
   store's plan has no background video), 409 "full" (the store's plan's space for files is used up) or "day" (what it may send in a day is), 503 "space" (Bastah as a whole has no room left
   for now, server/media.ts storageFull: the page tries again later) and 429 "slow-down" (too many in a while, or at the
   same moment). */

/* Each file is held in memory whole and read through in one go in the one server process (server/mediaBytes.ts), so one
   account has at most this many on their way at the same moment (the pages send theirs one after the other), and at
   most BIG_MANY big ones in 10 minutes: pages shrink a picture far below BIG, so only moving pictures and videos reach it */
const AT_ONCE = 6;
const VIDEOS_AT_ONCE = 2;
const BIG = 2_000_000;
const BIG_MANY = 60;

export const POST = guarded(async (req: NextRequest) => {
  if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
  const a = await currentAccount(req);
  if (!a) return signedOut(req);
  /* a tab still on the account signed in before must not store its pictures under this one */
  if (otherAccount(req, a)) return answer({ result: "other-account" }, 409);
  if (a.suspended) return answer({ result: "suspended" }, 423);
  /* a big store's first save sends many pictures at once (each its own request), so the limit is generous */
  if (tooManyFor(`media:${a.id}`, 400, 10)) return answer({ result: "slow-down" }, 429);
  const kind = req.nextUrl.searchParams.get("kind");
  if (!isMediaKind(kind)) return answer({ result: "invalid" }, 400);
  const background = kind === "background";
  const done = startRunning(`media-${background ? "background" : "picture"}:${a.id}`, background ? VIDEOS_AT_ONCE : AT_ONCE);
  if (!done) return answer({ result: "slow-down" }, 429);
  try {
    return await keep(req, a.id, kind);
  } finally {
    done();
  }
});

async function keep(req: NextRequest, accountId: string, kind: MediaKind) {
  const data = await readBytes(req, kind === "background" ? MEDIA_LIMITS.video : MEDIA_LIMITS.picture);
  if (!data) return answer({ result: "too-big" }, 413);
  if (!data.length) return answer({ result: "invalid" }, 400);
  if (data.length > BIG && tooManyFor(`media-big:${accountId}`, BIG_MANY, 10)) return answer({ result: "slow-down" }, 429);
  const r = await putMedia(await db(), accountId, kind, data);
  if (!r.ok) return answer({ result: r.problem }, r.problem === "plan" ? 403 : r.problem === "too-big" ? 413 : r.problem === "full" || r.problem === "day" ? 409 : r.problem === "space" ? 503 : 400);
  return answer({ result: "ok", id: r.id, url: r.url, bytes: r.bytes });
}
