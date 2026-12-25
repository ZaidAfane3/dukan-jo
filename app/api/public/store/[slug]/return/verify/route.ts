import type { NextRequest } from "next/server";
import { answer, guarded, readJsonOr, sameOrigin, tooMany, tooManyFor, unreadable, visitorIp } from "@/server/auth";
import { db } from "@/server/db";
import { checkCodeOrLong, longReturnRef } from "@/server/emailVerify";
import { formOk } from "@/server/forms";
import { typedCode } from "@/server/longCodes";
import { CODE_LINK_MS, newReturnToken, openForCustomer, orderAt, returnRef } from "@/server/returns";

export const dynamic = "force-dynamic";

/* He types the code: POST /api/public/store/<link>/return/verify { number, code }. The right one answers "ok" with the
   order and a private token good for two hours for that order only (server/returns.ts). Every other answer is the same
   "wrong", whatever the reason: no such order, no code sent, a code that ran out or was used up. */

export async function POST(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  return guarded(async (r) => {
    if (!sameOrigin(r)) return answer({ result: "forbidden" }, 403);
    const read = await readJsonOr(r, 1_000);
    if (!("body" in read)) return unreadable(read.why);
    if (tooMany(r, "return-verify", 30, 60)) return answer({ result: "slow-down" }, 429);
    if (!formOk("returnVerify", read.body)) return answer({ result: "invalid" }, 400);
    const code = typedCode(read.body.code);
    if (!code) return answer({ result: "invalid" }, 400);
    /* counted by what was typed, so the limit says nothing about an order either */
    if (tooManyFor(`return-verify:${slug.toLowerCase().slice(0, 80)}:${String(read.body.number)}|${visitorIp(r)}`, 8, 15)) return answer({ result: "slow-down" }, 429);
    const o = await orderAt(slug, read.body.number);
    if (!o || (await checkCodeOrLong(returnRef(o.id), longReturnRef(o.id), code)).result !== "ok") return answer({ result: "wrong" }, 401);
    const order = await openForCustomer(o);
    if (!order) return answer({ result: "wrong" }, 401);
    return answer({ result: "ok", token: await newReturnToken((await db()) as never, o.accountId, o.id, Date.now() + CODE_LINK_MS), order });
  })(req);
}
