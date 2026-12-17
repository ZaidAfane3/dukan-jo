import type { NextRequest } from "next/server";
import { answer, guarded } from "@/server/auth";
import { db } from "@/server/db";
import { forgetPosts } from "@/server/instagram";
import { loginReady } from "@/server/instagramLogin";
import { igCall } from "./guard";

export const dynamic = "force-dynamic";

/* «استيراد من إنستغرام» / "Import from Instagram" (owner, 15 Dec 2026; components/InstagramImport.tsx, server/instagram.ts):
   his connection to Instagram.

   GET: { on, maxPosts, connected, username?, login }: whether Diwan has the import on, the most posts it reads, the
   Instagram account his token reads ("@username"), and whether "Connect with Instagram" can be offered (login: the
   server has its Meta settings, server/instagramLogin.ts; the page opens /api/instagram/connect, else the button shows
   switched off). The token itself never comes back. He connects only through Meta's sign-in (app/api/instagram/connect
   and /callback, which keeps the token); there is no pasted token (owner, 16-17 Dec 2026).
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

export const DELETE = guarded(async (req: NextRequest) => {
  const g = await igCall(req, { name: "ig-connect", max: 10, minutes: 15 });
  if (!("a" in g)) return g;
  await (await db()).query(`DELETE FROM instagram_links WHERE account_id = $1`, [g.a.id]);
  forgetPosts(g.a.id);
  return answer({ result: "ok", connected: false });
});
