import { answer, readBytes, startRunning, tooManyFor } from "@/server/auth";
import { db } from "@/server/db";
import { mediaInfo, putMedia, takeDownMedia } from "@/server/media";
import { body, reasonOf, shopNameOf } from "@/server/shopActions";
import { audit, staffRoute } from "@/server/staff";
import { passwordAgain } from "@/server/staffConfirm";
import { isMediaKind, MEDIA_ID, MEDIA_LIMITS } from "@/components/mediaRules";

export const dynamic = "force-dynamic";

/* One store file (a picture or video at /media/<id>, server/media.ts), for staff who look after stores: what it is and
   whose, and taking it down for good. A merchant who uploaded something by mistake (an ID card, a customer's details)
   or a file that breaks the rules: the file goes at once, with every copy of the same bytes, and those bytes can't be
   kept again. Pages that used it show nothing in its place. Browsers that already loaded it may keep it up to 30 days
   (app/media/[id]/route.ts). Cloudflare is told to forget it when CLOUDFLARE_ZONE_ID and CLOUDFLARE_API_TOKEN are set
   (server/media.ts purgeFromCache); without them its copy lasts up to a day. */

/** The file's id from what staff pasted: the id, its address (/media/<id>) or a full link to it */
function idOf(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const m = /(?:\/media\/)?([A-Za-z0-9_-]{24})(?:[?#].*)?$/.exec(v.trim());
  return m && MEDIA_ID.test(m[1]) ? m[1] : null;
}

/** ?file=<id or address>: what the file is and whose (no bytes) */
export const GET = staffRoute("shops.status", async (req) => {
  const id = idOf(req.nextUrl.searchParams.get("file"));
  if (!id) return answer({ result: "invalid" }, 400);
  const file = await mediaInfo(await db(), id);
  if (!file) return answer({ result: "not-found" }, 404);
  return answer({
    result: "ok",
    file: { id: file.id, mime: file.mime, bytes: file.bytes, kind: file.kind, createdAt: file.createdAt, accountId: file.accountId, store: file.accountId ? await shopNameOf(file.accountId) : null },
  });
});

/** Takes a file down: { file (id or address), reason, myPassword }. It can't be undone, so it asks for the staff
    member's own password like suspending a store (server/staffConfirm.ts passwordAgain). */
export const DELETE = staffRoute("shops.status", async (req, staff) => {
  const b = await body(req);
  const id = idOf(b?.file);
  if (!id) return answer({ result: "invalid" }, 400);
  const reason = reasonOf(b?.reason);
  if (!reason) return answer({ result: "reason-needed" }, 400);
  const refused = await passwordAgain(req, staff, b?.myPassword, "media.takedown");
  if (refused) return refused;
  const file = await takeDownMedia(await db(), id, staff.id);
  if (!file) return answer({ result: "not-found" }, 404);
  await audit(req, staff.id, "media.takedown", file.accountId ? { type: "shop", id: file.accountId } : { type: "media", id: file.id }, reason, {
    file: file.id,
    mime: file.mime,
    bytes: file.bytes,
    ...(file.accountId ? { store: await shopNameOf(file.accountId) } : {}),
  });
  return answer({ result: "ok" });
});

/** A picture (or the page background's video) of the starter template or of a theme made in Diwan, sent by the designer
    while staff work on it: ?kind=design|logo|product|background, the file's bytes as the body, answered like
    POST /api/media. The file is the platform's from the start (server/media.ts putMedia, no account), so it needs no
    merchant signed in, uses no store's room and never goes with a store. 503 "space": Bastah has no room left. */
export const POST = staffRoute(null, async (req, staff) => {
  if (tooManyFor(`media-staff:${staff.id}`, 400, 10)) return answer({ result: "slow-down" }, 429);
  const kind = req.nextUrl.searchParams.get("kind");
  if (!isMediaKind(kind)) return answer({ result: "invalid" }, 400);
  /* each file is held in memory whole while it is checked (app/api/media AT_ONCE) */
  const background = kind === "background";
  const done = startRunning(`media-staff-${background ? "background" : "picture"}:${staff.id}`, background ? 2 : 6);
  if (!done) return answer({ result: "slow-down" }, 429);
  try {
    const data = await readBytes(req, background ? MEDIA_LIMITS.video : MEDIA_LIMITS.picture);
    if (!data) return answer({ result: "too-big" }, 413);
    if (!data.length) return answer({ result: "invalid" }, 400);
    const r = await putMedia(await db(), null, kind, data);
    if (!r.ok) return answer({ result: r.problem }, r.problem === "too-big" ? 413 : r.problem === "space" ? 503 : 400);
    return answer({ result: "ok", id: r.id, url: r.url, bytes: r.bytes });
  } finally {
    done();
  }
});
