import type { NextRequest } from "next/server";
import { isKind, isList, KINDS, readKind, type OneKind } from "@/components/store/kinds";
import { answer, currentAccount, guarded, otherAccount, signedOut, tooManyFor } from "@/server/auth";
import { db } from "@/server/db";
import { savedAtRev } from "@/server/store/read";

export const dynamic = "force-dynamic";

/** The signed-in store's values of the kinds asked for (?of=goal,pause), each checked as it is read, with the number of
    the store's last change (`rev`), which a change's answer carries too: a page never puts an older answer over a newer
    one. Changed by POST /api/store/change/<kind>/<id>. */
export const GET = guarded(async (req: NextRequest) => {
  const a = await currentAccount(req);
  if (!a) return signedOut(req);
  if (otherAccount(req, a)) return answer({ result: "other-account" }, 409);
  if (tooManyFor(`store-read:${a.id}`, 600, 10)) return answer({ result: "slow-down" }, 429);
  const kinds = [...new Set((req.nextUrl.searchParams.get("of") ?? "").split(","))].filter((k): k is OneKind => isKind(k) && !isList(k));
  if (!kinds.length) return answer({ result: "invalid" }, 400);
  const { values, rev } = await savedAtRev(await db(), a.id, kinds.map((k) => KINDS[k].key));
  const read = (k: OneKind) => readKind(k, values.get(KINDS[k].key) ?? null);
  return answer({ result: "ok", rev, values: Object.fromEntries(kinds.map((k) => [k, read(k)])) });
});
