import { answer } from "@/server/auth";
import { lookupKeys } from "@/server/crypto";
import { db } from "@/server/db";
import { foldLike, foldSql } from "@/server/foldSql";
import { staffRoute } from "@/server/staff";
import { readStoreNumber } from "@/server/storeNumber";

export const dynamic = "force-dynamic";

/** Shops to pick for an announcement: ?q= matches the store name or link, its store number (server/storeNumber.ts), or the
    owner's full email or mobile (at most 20).
    Each comes with its link to tell it apart, never the owner's email (security F08: a short search would list 20 at a time). */
export const GET = staffRoute("announce", async (req) => {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100);
  if (q.length < 2) return answer({ result: "ok", shops: [] });
  const { rows } = await (await db()).query(
    `SELECT a.id, COALESCE(NULLIF(s.name, ''), a.name) AS name, s.slug
       FROM accounts a LEFT JOIN shops s ON s.account_id = a.id
      WHERE ${foldSql("s.name")} LIKE $1 OR s.slug LIKE $1 OR a.email_hash = $2 OR a.phone_hash = $3 OR s.store_number = $4
      ORDER BY a.created_at DESC LIMIT 20`,
    [foldLike(q), ...lookupKeys(q), readStoreNumber(q)],
  );
  return answer({ result: "ok", shops: rows.map((r) => ({ id: String(r.id), name: r.name, slug: r.slug ?? null })) });
});
