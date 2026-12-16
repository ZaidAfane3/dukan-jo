import type { NextRequest } from "next/server";
import { answer, guarded, readJsonOr, unreadable } from "@/server/auth";
import { db } from "@/server/db";
import { cleanToken, forgetPosts, IgError, saveLink, tokenAccount } from "@/server/instagram";
import { loginReady } from "@/server/instagramLogin";
import { igCall } from "./guard";

export const dynamic = "force-dynamic";

/* «استيراد من إنستغرام» / "Import from Instagram" (owner, 15 Dec 2026; components/InstagramImport.tsx, server/instagram.ts):
   his connection to Instagram.

   GET: { on, maxPosts, connected, username?, login }: whether Diwan has the import on, the most posts it reads, the
   Instagram account his token reads ("@username"), and whether "Connect with Instagram" can be offered (login: the
   server has its Meta settings, server/instagramLogin.ts; the page opens /api/instagram/connect, else only the pasted
   token). The token itself never comes back.
   PUT { token }: checks the token with Instagram (GET /me) and keeps it, sealed, in place of any he had. Refused:
   400 "invalid" (not a token's shape), 400 "token" (Instagram does not take it: wrong, expired, or not a business or
   creator account's), 429 "limit" (Instagram asks to wait) or "slow-down", 502 "down" (Instagram could not be reached).
   DELETE: forgets his token. The posts he imported stay remembered, so they are never imported twice.
   Every call: see guard.ts (403 "off" while Diwan has it off; GET answers then with on false). */

export const GET = guarded(async (req: NextRequest) => {
  const g = await igCall(req, null, true);
  if (!("a" in g)) return g;
  if (!g.set.on) return answer({ result: "ok", on: false, maxPosts: g.set.maxPosts, connected: false, login: false });
  const { rows } = await (await db()).query(`SELECT username FROM instagram_links WHERE account_id = $1`, [g.a.id]);
  const username = rows[0]?.username as string | undefined;
  return answer({ result: "ok", on: true, maxPosts: g.set.maxPosts, connected: !!username, ...(username ? { username } : {}), login: loginReady() });
});

export const PUT = guarded(async (req: NextRequest) => {
  const g = await igCall(req, { name: "ig-connect", max: 10, minutes: 15 });
  if (!("a" in g)) return g;
  const read = await readJsonOr(req, 4_000);
  if (!("body" in read)) return unreadable(read.why);
  const token = cleanToken(read.body.token);
  if (!token) return answer({ result: "invalid" }, 400);
  try {
    const acct = await tokenAccount(token);
    await saveLink(await db(), g.a.id, token, acct);
    forgetPosts(g.a.id);
    return answer({ result: "ok", connected: true, username: acct.username });
  } catch (e) {
    if (e instanceof IgError) return answer({ result: e.problem }, e.problem === "token" ? 400 : e.problem === "limit" ? 429 : 502);
    throw e;
  }
});

export const DELETE = guarded(async (req: NextRequest) => {
  const g = await igCall(req, { name: "ig-connect", max: 10, minutes: 15 });
  if (!("a" in g)) return g;
  await (await db()).query(`DELETE FROM instagram_links WHERE account_id = $1`, [g.a.id]);
  forgetPosts(g.a.id);
  return answer({ result: "ok", connected: false });
});
