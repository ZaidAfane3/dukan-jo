import type { NextRequest } from "next/server";
import { answer, guarded, readJsonOr, sameOrigin, tooMany, unreadable } from "@/server/auth";
import { formOk } from "@/server/forms";
import { openForCustomer } from "@/server/returns";
import { returnOrderOf } from "@/server/returnAccess";

export const dynamic = "force-dynamic";

/* One order as its return page shows it: POST /api/public/store/<link>/return/open { token } (a private link) or { number }
   (an order of the shopper signed in). A wrong or ended link, another person's order and an order that isn't there all
   answer the same 404 "none". */

export async function POST(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  return guarded(async (r) => {
    if (!sameOrigin(r)) return answer({ result: "forbidden" }, 403);
    if (tooMany(r, "return-open", 60, 15)) return answer({ result: "slow-down" }, 429);
    const read = await readJsonOr(r, 1_000);
    if (!("body" in read)) return unreadable(read.why);
    if (!formOk("returnOpen", read.body)) return answer({ result: "invalid" }, 400);
    const k = await returnOrderOf(r, slug, read.body);
    const order = k && (await openForCustomer(k));
    return order ? answer({ result: "ok", order }) : answer({ result: "none" }, 404);
  })(req);
}
