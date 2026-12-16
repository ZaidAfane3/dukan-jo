import type { NextRequest } from "next/server";
import { answer, guarded, readJsonOr, startRunning, unreadable, visitorIp } from "@/server/auth";
import { INSTAGRAM_ID } from "@/components/records";
import { LIMITS } from "@/components/diwan/platformSettings";
import { fallbackName, productFromCaption } from "@/components/instagramCaption";
import { pictureOrder } from "@/components/instagramEdits";
import { cleanToken, guestImport, guestKey, IgError, listPosts, rememberPosts, tokenAccount } from "@/server/instagram";
import { igGuestCall } from "../guard";

export const dynamic = "force-dynamic";

/* «استيراد من إنستغرام» without an account ("Continue without an account", components/guest.ts; owner, 16 Dec 2026).
   The team's testing mode has no account and no store on the server, so nothing is kept here: the token comes with
   every call, is used for that call only, and is never saved or written to a log (server/instagram.ts guestImport).
   Removed together with guest mode before launch (docs/ON-LAUNCH.md).

   GET: { on, maxPosts }: whether Diwan has the import on (platform setting instagram_import), and the most posts read.
   POST { step: "posts", token, lang }: checks the token and gives { username, more, posts } as GET /api/instagram/posts
     does (imported is always false: the page knows what it imported, in this browser).
   POST { step: "import", token, ids, lang, pick? }: these posts (at most 10) as products, not saved: { products: [{ post,
     name, description, price, pictures (picture data) }], failed: [{ id, why }] }; the page keeps them in this browser,
     with his changes from the review. `pick`: { [post id]: the pictures he kept, in his order } (only those are fetched).
   Refused: 401 "signed-out" (no guest mark), 409 "signed-in" (a merchant uses app/api/instagram), 403 "forbidden" /
   "off", 400 "invalid" / "token", 429 "limit" / "slow-down" / "busy", 502 "down". Every limit is per visitor's address
   (guard.ts igGuestCall). */

const IMPORT_BATCH = 10;
const PAGE_BATCH = 5;
/* as app/api/instagram/import: twice the calls of the largest import Diwan can allow */
const IMPORT_CALLS = Math.ceil(LIMITS.instagramPostsMax / PAGE_BATCH) * 2;

const igAnswer = (e: IgError) => answer({ result: e.problem }, e.problem === "token" ? 400 : e.problem === "limit" ? 429 : 502);

export const GET = guarded(async (req: NextRequest) => {
  const g = await igGuestCall(req, null, true);
  if (!("set" in g)) return g;
  return answer({ result: "ok", on: g.set.on, maxPosts: g.set.maxPosts });
});

export const POST = guarded(async (req: NextRequest) => {
  const read = await readJsonOr(req, 16_000);
  if (!("body" in read)) return unreadable(read.why);
  const b = read.body;
  const step = b.step === "posts" || b.step === "import" ? b.step : null;
  if (!step) return answer({ result: "invalid" }, 400);
  const g = await igGuestCall(req, step === "posts" ? { name: "ig-guest-list", max: 15, minutes: 15 } : { name: "ig-guest-import", max: IMPORT_CALLS, minutes: 15 });
  if (!("set" in g)) return g;
  const token = cleanToken(b.token);
  if (!token) return answer({ result: "invalid" }, 400);
  const lang = b.lang === "en" ? "en" : "ar";

  if (step === "posts") {
    try {
      const acct = await tokenAccount(token);
      const { posts, more } = await listPosts(token, g.set.maxPosts, acct.id);
      rememberPosts(guestKey(token), posts);
      return answer({
        result: "ok",
        username: acct.username,
        more,
        posts: posts.map((p) => {
          const c = productFromCaption(p.caption);
          return { id: p.id, thumb: p.thumb, urls: p.pictures, type: p.type, pictures: p.pictures.length, at: p.at, link: p.permalink, name: c.name || fallbackName(lang, p.at), description: c.description, price: c.price, imported: false };
        }),
      });
    } catch (e) {
      if (e instanceof IgError) return igAnswer(e);
      throw e;
    }
  }

  const ids = Array.isArray(b.ids) ? b.ids : [];
  if (!ids.length || ids.length > IMPORT_BATCH || ids.some((x) => typeof x !== "string" || !INSTAGRAM_ID.test(x)) || new Set(ids).size !== ids.length) return answer({ result: "invalid" }, 400);
  /* the pictures he kept of each post in the review, in his order */
  const pick = new Map<string, number[]>();
  if (b.pick !== undefined) {
    if (!b.pick || typeof b.pick !== "object" || Array.isArray(b.pick)) return answer({ result: "invalid" }, 400);
    for (const id of ids as string[]) if (Object.hasOwn(b.pick, id)) pick.set(id, pictureOrder((b.pick as Record<string, unknown>)[id]));
  }
  /* one import call at a time from one address */
  const done = startRunning(`ig-guest-import:${visitorIp(req)}`, 1);
  if (!done) return answer({ result: "busy" }, 429);
  try {
    return answer({ result: "ok", ...(await guestImport(token, ids as string[], lang, pick)) });
  } catch (e) {
    if (e instanceof IgError) return igAnswer(e);
    throw e;
  } finally {
    done();
  }
});
