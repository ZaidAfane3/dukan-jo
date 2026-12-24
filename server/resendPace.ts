/* One clock for Bastah's bulk email to Resend: the stores' campaigns (server/campaigns.ts, one batch request per turn),
   every store's automatic cart reminders (server/storeCarts.ts, one reminder per turn), the emails and invoices of the
   orders merchants move on (server/orderMail.ts, one per turn) and the notices a sweep emails to
   many stores (server/notify.ts sendQueuedNotices, one per turn) take turns on it, one request every
   PACE_MS for all of them together. Resend takes only a few requests a second for the whole of Bastah, and new orders' emails
   and sign-in codes are sent at once (unpaced), so the bulk senders together stay well under that, leaving room for
   them. Kept on globalThis, so Next's reloads of a file in development don't start a second clock. */

/** The wait between two bulk requests to Resend, for all senders together */
export const PACE_MS = 1_200;

const g = globalThis as typeof globalThis & { dukkanResendPace?: { next: number } };
const clock = (g.dukkanResendPace ??= { next: 0 });

/** Waits for the next turn: PACE_MS after the last one any bulk sender booked, and books this one. Call it right
    before each request to Resend. */
export async function resendTurn(): Promise<void> {
  const at = Math.max(Date.now(), clock.next);
  clock.next = at + PACE_MS;
  const wait = at - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
}
