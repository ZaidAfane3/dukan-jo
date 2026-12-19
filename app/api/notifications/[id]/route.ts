import { answer } from "@/server/auth";
import { db } from "@/server/db";
import { bellParams } from "@/server/storeContact";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* One message from the signed-in merchant's store contact form, by its id: GET /api/notifications/<id> -> { item } as
   GET /api/notifications gives each one ({ id, kind, params, ts, read }). The «الرد في بسطة» / "Reply in Bastah" button
   of its email opens /dashboard?reply=<id>; the bell holds only the newest messages (and the unread ones), so an older
   one is fetched here to open its reply dialog (components/DashboardBar.tsx). Only a contactMessage of his own account
   (any other id, or another kind, answers 404 "none", as one that does not exist); its params as the bell shows them
   (server/storeContact.ts bellParams: the visitor's address masked, the kept one and his language left out). */
export const GET = merchantRoute(async (_req, me, ctx) => {
  const id = String(ctx.params.id ?? "");
  if (!/^\d{1,18}$/.test(id)) return answer({ result: "none" }, 404);
  const { rows } = await (await db()).query(
    `SELECT n.id, n.kind, n.params, n.created_at AS ts,
            EXISTS (SELECT 1 FROM notification_reads r WHERE r.notification_id = n.id AND r.account_id = $2) AS read
       FROM notifications n WHERE n.id = $1 AND n.account_id = $2 AND n.kind = 'contactMessage'`,
    [id, me.id],
  );
  const r = rows[0];
  if (!r) return answer({ result: "none" }, 404);
  return answer({ result: "ok", item: { id: String(r.id), kind: r.kind, params: bellParams(r.kind, r.params ?? {}), ts: new Date(r.ts).getTime(), read: r.read } });
});
