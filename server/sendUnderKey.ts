import { sendEmailBatch, type Email } from "./email";
import { resendTurn } from "./resendPace";

/* Sending a campaign's emails once and never twice: the stores' campaigns (server/campaigns.ts) and Bastah's own to
   merchants (server/merchantCampaigns.ts). Each request goes under a key, which Resend answers without sending twice. */

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/* an answer that doesn't say whether the emails went out: none came (a timeout, no connection, or the same key still
   being answered: Resend's 409 concurrent_idempotent_requests) or Resend's own trouble */
export const unclear = (status: number) => status === 0 || status >= 500;

/** Sends one request under its key, and again under the same key (which Resend answers without sending twice) while the
    answer is unclear, a few times; every try on its turn of the shared clock (resendTurn). `maybe`: whether any try under
    this key, this time or before, may have gone out. */
export async function sendUnderKey(emails: Email[], key: string, maybe: boolean): Promise<{ status: number; maybe: boolean }> {
  await resendTurn();
  let status = await sendEmailBatch(emails, key);
  maybe ||= unclear(status);
  for (let i = 0; i < 2 && unclear(status); i++) {
    await sleep(5_000 * (i + 1));
    await resendTurn();
    status = await sendEmailBatch(emails, key);
  }
  return { status, maybe };
}

/* What an answer means for the readers of one request:
   - "sent": Resend took it. A 409 on a key used before means that key already carried a request with other content
     (Resend's invalid_idempotent_request: the email's look changed with an update while the batch was waiting to be
     sent again): that first request is taken as accepted, as Resend keeps the key of a request it answered; sending it
     under another key could send it twice;
   - "keep": it may have gone out and it can't be settled now: it stays in its batch ('sending') under the same key,
     sent again with that key once stale (resumeStale), or skipped if the campaign stopped meanwhile;
   - "back": nothing went out (too many for now, or email turned off): back in line, a new key next time;
   - "refused": refused, and nothing of it ever went out. That holds after a try that may have gone out too, for a
     refusal of the request itself (an address Resend won't take, 400 / 422): under the same key, with the very same
     request, Resend answers a request it took again with its first answer (a 2xx), so a refusal under that key means
     it never took one;
   - "failed": refused after a try that may have gone out, by a refusal that comes before Resend looks at the key (the
     API key refused, 401 / 403) or one not understood: it says nothing of the earlier try, so it is never sent under
     another key, and counted failed. */
export function verdictOf(status: number, maybe: boolean): "sent" | "keep" | "back" | "failed" | "refused" {
  if (status >= 200 && status < 300) return "sent";
  if (status === 409) return maybe ? "sent" : "keep";
  if (status === 429 || status === -1 || unclear(status)) return maybe ? "keep" : "back";
  if (!maybe) return "refused";
  return status >= 400 && status < 500 && status !== 401 && status !== 403 ? "refused" : "failed";
}
