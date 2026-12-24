import { NextResponse } from "next/server";
import { answer } from "@/server/auth";
import { returnPhoto } from "@/server/returns";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* A photo a customer sent with his request, for the merchant of that store only (sealed in the database). Kept by no
   cache, the browser's neither ("no-store", as ticket pictures and documents): on a shared computer it can't be opened
   again after he signs out */
export const GET = merchantRoute(async (_req, me, ctx) => {
  const p = await returnPhoto(me.id, String(ctx.params.id ?? ""));
  if (!p) return answer({ result: "none" }, 404);
  return new NextResponse(new Uint8Array(p.bytes), {
    headers: { "Content-Type": p.mime, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Disposition": "inline", "Content-Security-Policy": "default-src 'none'; sandbox" },
  });
});
