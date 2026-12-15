import type { NextRequest } from "next/server";
import { hasDoubleDash, reservedForNew, SLUG_RULE } from "@/components/safe";
import { answer, currentAccount, guarded, tooMany } from "@/server/auth";
import { slugTaken } from "@/server/shops";
import { slugHeld } from "@/server/slugHolds";

export const dynamic = "force-dynamic";

/** Whether a store link can be used by the signed-in shop: { result: "available" | "taken" | "reserved" | "invalid" }.
    The shop's own link counts as available, and so does an old link of its own it gave up lately. "reserved" with
    held: true is another store's old link, kept for it for a couple of days (server/slugHolds.ts).

    A visitor who is not signed in gets the same answer as an account with no store yet (the "claim your address" box of
    the example store page, app/your-store): any store's link is taken. It says nothing a visitor can't already learn
    (GET /api/store-exists/<link> and the store's own address say whether a store has a link), and nothing is kept or
    held by asking: a link is only taken when a store saves it. Visitors get a lower limit than signed-in accounts. */
export const GET = guarded(async (req: NextRequest) => {
  const a = await currentAccount(req);
  if (a ? tooMany(req, "slug-check", 120, 10) : tooMany(req, "slug-check-visitor", 60, 10)) return answer({ result: "slow-down" }, 429);
  const slug = (req.nextUrl.searchParams.get("slug") ?? "").slice(0, 40);
  /* two dashes in a row can't be newly chosen (components/safe.ts hasDoubleDash) */
  if (!SLUG_RULE.test(slug) || hasDoubleDash(slug)) return answer({ result: "invalid" });
  if (reservedForNew(slug)) return answer({ result: "reserved" });
  const id = a?.id ?? null;
  /* another store's old link, still held for it (server/slugHolds.ts) */
  if (await slugHeld(slug, id)) return answer({ result: "reserved", held: true });
  return answer({ result: (await slugTaken(slug, id)) ? "taken" : "available" });
});
