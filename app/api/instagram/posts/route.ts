import type { NextRequest } from "next/server";
import { answer, guarded } from "@/server/auth";
import { db } from "@/server/db";
import { fallbackName, productFromCaption } from "@/components/instagramCaption";
import { IgError, importedOf, listPosts, readLink, rememberPosts, renewToken } from "@/server/instagram";
import { igCall } from "../guard";
import { langOr } from "@/components/langs";

export const dynamic = "force-dynamic";

/* GET ?lang=ar|en: his newest Instagram posts to pick from (components/InstagramImport.tsx), at most Diwan's maxPosts
   (platform setting instagram_import), newest first. Each: { id, thumb (the picture to show while he picks, on
   Instagram's picture servers), urls (each picture the product can get, on Instagram's picture servers: shown in the
   review, where he picks and orders them; they stop working after a while, so the import fetches the post again),
   type, pictures (how many the product will get), at, link, name, description, price (what the product will be called,
   say and cost: components/instagramCaption.ts; price null when the caption gives none clearly), imported (made into a
   product before: skipped) }, and `more`: he has more posts than that.
   Refused: 409 "not-connected" (no token kept), 400 "token" (Instagram no longer takes it: expired or taken back),
   429 "limit" / "slow-down", 502 "down". The list is kept on the server half an hour for the import
   (server/instagram.ts rememberPosts). */

export const GET = guarded(async (req: NextRequest) => {
  const g = await igCall(req, { name: "ig-list", max: 15, minutes: 15 });
  if (!("a" in g)) return g;
  const lang = langOr(req.nextUrl.searchParams.get("lang"));
  const pool = await db();
  const link = await readLink(pool, g.a.id);
  if (!link) return answer({ result: "not-connected" }, 409);
  try {
    const { posts, more } = await listPosts(link.token, g.set.maxPosts, link.igUserId);
    rememberPosts(g.a.id, posts);
    /* a long-lived token is renewed now and then, after an answer showed it still works */
    if (link.renewDue) void renewToken(pool, g.a.id, link.token);
    const done = await importedOf(pool, g.a.id, posts.map((p) => p.id));
    return answer({
      result: "ok",
      username: link.username,
      more,
      posts: posts.map((p) => {
        const c = productFromCaption(p.caption);
        return { id: p.id, thumb: p.thumb, urls: p.pictures, type: p.type, pictures: p.pictures.length, at: p.at, link: p.permalink, name: c.name || fallbackName(lang, p.at), description: c.description, price: c.price, imported: done.has(p.id) };
      }),
    });
  } catch (e) {
    if (e instanceof IgError) return answer({ result: e.problem }, e.problem === "token" ? 400 : e.problem === "limit" ? 429 : 502);
    throw e;
  }
});
