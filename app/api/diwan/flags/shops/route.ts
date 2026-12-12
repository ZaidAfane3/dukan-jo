import type { NextRequest } from "next/server";
import { cleanLine } from "@/components/safe";
import { answer } from "@/server/auth";
import { lookupKeys } from "@/server/crypto";
import { db } from "@/server/db";
import { can, staffRoute } from "@/server/staff";

export const dynamic = "force-dynamic";

/** Shops whose store name or link holds ?q= (or whose owner's full email or mobile it is) (at least 2 letters), to turn a flag on for them. At most 20. */
export const GET = staffRoute("flags", async (req: NextRequest, me) => {
  const q = cleanLine(req.nextUrl.searchParams.get("q") ?? "", 80);
  if (q.length < 2) return answer({ shops: [] });
  /* % and _ typed in the search are letters, not wildcards */
  const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const { rows } = await (await db()).query(
    `SELECT a.id::text AS id, COALESCE(NULLIF(sh.name, ''), a.name) AS name, a.email
       FROM accounts a LEFT JOIN shops sh ON sh.account_id = a.id
      WHERE sh.name ILIKE $1 OR sh.slug ILIKE $1 OR a.email_hash = $2 OR a.phone_hash = $3
      ORDER BY a.id DESC LIMIT 20`,
    [like, ...lookupKeys(q)],
  );
  /* a merchant's email is contact detail: only for staff who may open stores (not the Marketing role) */
  return answer({ shops: can(me, "shops.read") ? rows : rows.map((r) => ({ ...r, email: "" })) });
});
