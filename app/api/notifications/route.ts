import { answer } from "@/server/auth";
import { db } from "@/server/db";
import { FOR_ACCOUNT } from "@/server/announce";
import { merchantRoute } from "@/server/tickets";
import { maskEmail } from "@/components/safeEmail";

export const dynamic = "force-dynamic";

/* The merchant's bell from the server: what Bastah sent this shop (server/notify.ts), its newest 50, plus the newest 20
   messages from his store's contact form counted apart (so a flood of them, which strangers can send, never pushes a
   ticket reply or a suspension notice out of the bell) and up to 60 more of them he has not read yet (one saved without
   an email, when the all-stores email ceiling was reached, lives only here: it never drops out unseen), and every live announcement meant for it (never pushed out by
   a busy store's own notices: the home page's banner and the bell need them all), newest first, each with whether it
   was read. The page words each one from its kind and params.
   Old "domainStatus" notices (from when Bastah connected merchants' own domains) stay in the table but are left out:
   every store now lives at the site address/<its link>, so they would point to something that no longer exists. Old
   "planChanged" notices ("Your plan is now ...") are left out the same way: Bastah has no plans or free trial.
   An announcement is dated from when it reached the store (its start, or when "Start again" sent it out again): never
   before the store existed. */

/* a contact-form message's email masked ("sa***@gmail.com"): the merchant never gets a customer's full email (owner,
   18 Dec 2026). New ones are kept masked (server/storeContact.ts); this also covers the ones kept before. The visitor's
   full address (`email`, kept only so Bastah can send the merchant's reply: server/customerMail.ts) and his language
   never leave the server: the page gets `canReply` (a reply can be sent) and `replied` (how many were) instead. */
function shownParams(kind: unknown, p: Record<string, unknown>): Record<string, unknown> {
  if (kind !== "contactMessage") return p;
  const { email, lang: _lang, ...rest } = p;
  return {
    ...rest,
    ...(typeof rest.subject === "string" ? { subject: rest.subject.split(" · ").map((x) => (x.includes("@") ? maskEmail(x) : x)).join(" · ") } : {}),
    canReply: typeof email === "string" && email.includes("@"),
  };
}

export const GET = merchantRoute(async (_req, me) => {
  const { rows } = await (await db()).query(
    `SELECT x.id, x.kind, x.params, x.ts,
            EXISTS (SELECT 1 FROM notification_reads r WHERE r.notification_id = x.id AND r.account_id = $1) AS read
       FROM (
         (SELECT n.id, n.kind, n.params, n.created_at AS ts FROM notifications n
           WHERE n.account_id = $1 AND n.kind NOT IN ('domainStatus', 'planChanged', 'contactMessage')
           ORDER BY n.created_at DESC LIMIT 50)
         UNION ALL
         (SELECT n.id, n.kind, n.params, n.created_at AS ts FROM notifications n WHERE n.account_id = $1 AND n.kind = 'contactMessage'
           ORDER BY n.created_at DESC, n.id DESC LIMIT 20)
         UNION ALL
         (SELECT n.id, n.kind, n.params, n.created_at AS ts FROM notifications n WHERE n.account_id = $1 AND n.kind = 'contactMessage'
             AND NOT EXISTS (SELECT 1 FROM notification_reads r WHERE r.notification_id = n.id AND r.account_id = $1)
             AND n.id NOT IN (SELECT c.id FROM notifications c WHERE c.account_id = $1 AND c.kind = 'contactMessage'
                               ORDER BY c.created_at DESC, c.id DESC LIMIT 20)
           ORDER BY n.created_at DESC, n.id DESC LIMIT 60)
         UNION ALL
         SELECT n.id, 'announcement', jsonb_build_object('id', a.id::text, 'titleEn', a.title_en, 'titleAr', a.title_ar,
                  'bodyEn', a.body_en, 'bodyAr', a.body_ar, 'banner', a.banner),
                /* dated when it reached this store: its start (or its restart), or when the store joined if that was
                   later (GREATEST skips a null restarted_at) */
                GREATEST(a.starts_at, a.restarted_at, (SELECT ac.created_at FROM accounts ac WHERE ac.id = $1))
           FROM announcements a JOIN notifications n ON n.announcement_id = a.id AND n.account_id IS NULL
          WHERE ${FOR_ACCOUNT(1)}
       ) x
      ORDER BY x.ts DESC`,
    [me.id],
  );
  return answer({
    result: "ok",
    items: rows.map((r) => ({ id: String(r.id), kind: r.kind, params: shownParams(r.kind, r.params ?? {}), ts: new Date(r.ts).getTime(), read: r.read })),
  });
});
