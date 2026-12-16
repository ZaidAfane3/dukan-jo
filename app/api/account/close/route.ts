import { latin } from "@/components/digits";
import { CLOSE_NOTE_MAX, CLOSE_REASONS, isCloseReason } from "@/components/closeReasons";
import { cleanLines } from "@/components/safe";
import { SITE_HOST } from "@/components/siteAddress";
import { answer, readJson, tooManyFor } from "@/server/auth";
import { seal } from "@/server/crypto";
import { db } from "@/server/db";
import { checkCodeFor, sendCodeEmail, verifyLang } from "@/server/emailVerify";
import { logMerchant } from "@/server/merchantLog";
import { onceByKey } from "@/server/onceKey";
import { ticketChanged } from "@/server/ticketEvents";
import { addMessage, inTransaction, merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* "Close my account" (components/CloseAccount.tsx, on the settings page). Closing is done by Bastah's team by hand for
   now, so this sends them the request as a support ticket (tickets.close_request), never deletes anything itself.
   GET: { open: <ticket number> | null }: the request still open (not resolved or closed), so the page hides the button.
   POST { send: true, lang? }: a 6-digit code to the account's email (ref "x:<account id>", purpose "close"; its own
   10 minutes, 5 tries, one use, locks and caps on sending: server/emailVerify.ts). Pressed again within a minute it
   sends nothing new: the code just sent still works.
   POST { reason, note?, code, lang?, requestKey? }: reason is one of components/closeReasons.ts (required), note
   optional; the code must be the emailed one. Only then the ticket is made, and only when no request is open already
   (also held by the unique index tickets_one_close_request, so two at once make one).
   Answers "ok" { number }, "already-open" { number }, "bad" (field: reason), "wrong-code", "expired", "too-many",
   "locked", "slow-down", "send-failed". */

/* "Other" in the support categories (content.ts support.categories): closing an account is none of the others */
const OTHER_CATEGORY = 5;

const words = {
  en: {
    subject: "Close my account",
    message: (reason: string, note: string, store: string, link: string, number: string) =>
      `Please close my account and delete my data.\n\nReason: ${reason}${note ? `\nNote: ${note}` : ""}${store ? `\n\nStore: ${store}` : ""}${number ? `\nStore number: ${number}` : ""}${link ? `\nStore link: ${link}` : ""}`,
    where: "Settings > Close account",
  },
  ar: {
    subject: "إغلاق حسابي",
    message: (reason: string, note: string, store: string, link: string, number: string) =>
      `أرجو إغلاق حسابي وحذف بياناتي.\n\nالسبب: ${reason}${note ? `\nملاحظة: ${note}` : ""}${store ? `\n\nالمتجر: ${store}` : ""}${number ? `\nرقم المتجر: ${number}` : ""}${link ? `\nرابط المتجر: ${link}` : ""}`,
    where: "الإعدادات > إغلاق الحساب",
  },
};

/** The account's close request still open, or null */
async function openRequest(accountId: string | number): Promise<number | null> {
  const { rows } = await (await db()).query(
    `SELECT number FROM tickets WHERE account_id = $1 AND close_request AND status NOT IN ('resolved', 'closed') ORDER BY id DESC LIMIT 1`,
    [accountId],
  );
  return rows[0] ? Number(rows[0].number) : null;
}

export const GET = merchantRoute(async (_req, me) => answer({ result: "ok", open: await openRequest(me.id) }));

export const POST = merchantRoute(async (req, me) => {
  const body = await readJson(req, 4_000);
  if (!body) return answer({ result: "bad" }, 400);
  const ref = `x:${me.id}`;
  const lang = verifyLang(req, body.lang);

  /* one open request at a time: no code is sent for a second one either */
  const open = await openRequest(me.id);
  if (open !== null) return answer({ result: "already-open", number: open }, 409);

  if (body.send === true) {
    const sent = await sendCodeEmail(req, "close", ref, me.email, lang);
    if (sent === "sent") return answer({ result: "ok", sent: true });
    return answer({ result: sent === "failed" ? "send-failed" : sent === "locked" ? "locked" : sent === "off" ? "unavailable" : "slow-down" }, sent === "failed" ? 502 : sent === "off" ? 503 : 429);
  }

  if (tooManyFor(`close-account:${me.id}`, 10, 15)) return answer({ result: "slow-down" }, 429);
  if (!isCloseReason(body.reason)) return answer({ result: "bad", field: "reason" }, 400);
  const note = cleanLines(body.note, CLOSE_NOTE_MAX);
  const typed = typeof body.code === "string" ? latin(body.code).replace(/\s+/g, "") : "";
  if (!/^\d{6}$/.test(typed)) return answer({ result: "wrong-code" }, 400);

  /* sent twice (a double click, a retry after a lost answer) with the same key: one answer (server/onceKey.ts) */
  return onceByKey(`close-account:${me.id}`, body.requestKey, async () => {
    const c = await checkCodeFor(ref, typed);
    if (c.result !== "ok") return answer({ result: c.result === "wrong" ? "wrong-code" : c.result }, 400);
    const w = words[lang];
    /* the store as Bastah keeps it, so the team knows which one without asking */
    const { rows: shop } = await (await db()).query(`SELECT name, slug, store_number FROM shops WHERE account_id = $1`, [me.id]);
    const s = shop[0] ?? {};
    const message = w.message(
      CLOSE_REASONS[lang][body.reason as number],
      note,
      String(s.name ?? "").trim(),
      s.slug ? `https://${SITE_HOST}/${s.slug}` : "",
      s.store_number ? String(s.store_number) : "",
    );
    let number: number;
    try {
      number = await inTransaction(async (q) => {
        const { rows } = await q.query(
          `INSERT INTO tickets (account_id, kind, category, subject, where_text, close_request) VALUES ($1, 'support', $2, $3, $4, true) RETURNING id, number`,
          [me.id, OTHER_CATEGORY, seal(w.subject), seal(w.where)],
        );
        await addMessage(q, String(rows[0].id), { author: "merchant", body: message });
        return Number(rows[0].number);
      });
    } catch (e) {
      /* another request was made at the same moment (tickets_one_close_request): that one stands */
      if ((e as { code?: string })?.code === "23505") return answer({ result: "already-open", number: await openRequest(me.id) }, 409);
      throw e;
    }
    logMerchant(me.id, "ticket.opened", { number });
    /* Diwan's red numbers count it at once (server/ticketEvents.ts) */
    await ticketChanged(number, me.id, "merchant");
    return answer({ result: "ok", number });
  });
});
