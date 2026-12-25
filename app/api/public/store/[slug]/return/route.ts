import type { NextRequest } from "next/server";
import { answer, guarded, readJsonOr, sameOrigin, tooMany, tooManyFor, unreadable } from "@/server/auth";
import { formOk } from "@/server/forms";
import { askReturn, openForCustomer, RETURN_PHOTO_MAX } from "@/server/returns";
import { returnOrderOf } from "@/server/returnAccess";
import { RETURN_PHOTOS } from "@/components/returnRules";

export const dynamic = "force-dynamic";

/* A customer sends a return request: POST /api/public/store/<link>/return { token | number, lines: [{ i, q }], reason, note?,
   photos? (picture data: addresses) }. Who he is: server/returnAccess.ts. Every rule again: server/returns.ts askReturn.
   Answers: "ok" with the order as it is now; 404 "none"; 409 with why it can't be asked ("off", "not-delivered", "late",
   "open", "many", "not-returnable"); 400 "invalid" or "photos"; 503 "full" (no room for photos now). */

const MAX_BODY = Math.ceil(RETURN_PHOTO_MAX * 1.34) * RETURN_PHOTOS + 20_000;

export async function POST(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  return guarded(async (r) => {
    if (!sameOrigin(r)) return answer({ result: "forbidden" }, 403);
    if (tooMany(r, "return-ask", 10, 15)) return answer({ result: "slow-down" }, 429);
    const read = await readJsonOr(r, MAX_BODY);
    if (!("body" in read)) return unreadable(read.why);
    if (!formOk("returnAsk", read.body)) return answer({ result: "invalid" }, 400);
    const k = await returnOrderOf(r, slug, read.body);
    if (!k) return answer({ result: "none" }, 404);
    if (tooManyFor(`return-ask-order:${k.id}`, 20, 60)) return answer({ result: "slow-down" }, 429);
    const done = await askReturn({ accountId: k.accountId, source: "store", number: k.number }, read.body, "customer");
    if (done.result === "ok") return answer({ result: "ok", order: await openForCustomer(k) });
    return answer(done, done.result === "invalid" || done.result === "photos" ? 400 : done.result === "none" ? 404 : done.result === "full" ? 503 : 409);
  })(req);
}
