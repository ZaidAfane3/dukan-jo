import type { NextRequest } from "next/server";
import { answer, guarded, readJsonOr, sameOrigin, tooMany, unreadable } from "@/server/auth";
import { formOk } from "@/server/forms";
import { slugOfReturnToken } from "@/server/returns";

export const dynamic = "force-dynamic";

/* Which store a return's private link is for: POST /api/public/return { token } gives the store's link name as it is now
   (app/return goes on to that store's return page). The token comes in the body, never in an address. A made-up link and
   a suspended store's answer the same 404 "none". */
export const POST = guarded(async (req: NextRequest) => {
  if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
  if (tooMany(req, "return-link", 60, 15)) return answer({ result: "slow-down" }, 429);
  const read = await readJsonOr(req, 1_000);
  if (!("body" in read)) return unreadable(read.why);
  if (!formOk("returnLink", read.body)) return answer({ result: "invalid" }, 400);
  const slug = await slugOfReturnToken(read.body.token);
  return slug ? answer({ result: "ok", slug }) : answer({ result: "none" }, 404);
});
