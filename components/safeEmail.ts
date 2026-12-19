/* A shopper's email as the merchant sees it (owner, 18 Dec 2026: "don't show full email for the merchant for any
   customer"): the first 2 characters of the part before the @ (1 when that part has 3 or fewer), then ***, then the
   whole domain: sara.k@gmail.com → sa***@gmail.com, ali@x.jo → a***@x.jo. Bastah's server masks every customer email
   it gives a merchant (his orders, his abandoned carts, his contact-form messages), so the full address never reaches
   his browser; his pages mask what they show again (an order he added by hand, his own store preview). What needs the
   full address (the order emails, invoices, reminders and campaigns to the customer) is sent by the server from the
   address it keeps. Diwan's staff are not merchants: their pages are not masked by this. */

/** What stands for the hidden part */
export const EMAIL_MASK = "***";

/* characters, not UTF-16 units, so an Arabic or emoji letter is never cut in half */
const chars = (s: string) => Array.from(s);

/** A shopper's email masked for the merchant: "sa***@gmail.com". Lower case, outer spaces gone; the domain is kept whole
    (an Arabic one too). Something with no @ is masked the same way, with no domain ("sa***"); an empty value gives "".
    An address already masked comes back the same, so masking twice changes nothing. */
export function maskEmail(v: unknown): string {
  if (typeof v !== "string") return "";
  const t = v.trim().toLowerCase();
  if (!t) return "";
  const at = t.lastIndexOf("@");
  const local = at < 0 ? t : t.slice(0, at);
  const domain = at < 0 ? "" : t.slice(at + 1);
  /* already masked (a real address the checkout takes has no "*"): what stands before the stars stays as it is */
  const star = local.indexOf("*");
  const shown = star >= 0 ? chars(local.slice(0, star)).slice(0, 2).join("") : chars(local).slice(0, chars(local).length <= 3 ? 1 : 2).join("");
  return `${shown}${EMAIL_MASK}${at < 0 ? "" : `@${domain}`}`;
}

/** The value when it is an email masked as maskEmail gives it ("sa***@gmail.com"), else "": how a page keeps the masked
    address the server sent (components/records.ts cleanOrder) */
export function maskedEmail(v: unknown): string {
  if (typeof v !== "string") return "";
  const t = v.trim().toLowerCase();
  if (!t || t.length > 254) return "";
  return /^[^\s@*]{0,2}\*\*\*@[^\s@*<>"]+$/u.test(t) && maskEmail(t) === t ? t : "";
}

/** Whether a search matches an order's or a cart's email as the merchant has it: a part of what he sees ("gmail",
    "sa***"), or, when he types a whole address, the same masked address. A masked address stands for every email with
    the same first letters and domain, so a whole address typed may also find another customer's (the server's own
    search, which has the full addresses, finds only the exact one). */
export function emailMatches(email: string | undefined, query: string): boolean {
  if (!email) return false;
  const q = query.trim().toLowerCase();
  if (!q) return false;
  const e = email.toLowerCase();
  if (e.includes(q)) return true;
  return q.includes("@") && e.includes(EMAIL_MASK) && maskEmail(q) === e;
}

/** The server's own search over a customer's FULL email, which the merchant only sees masked (server/storeOrders.ts
    findStoreOrders; any other server search over kept addresses must use this too): the whole address typed (case and
    outer spaces aside) finds exactly its orders; anything else is matched against the masked address only, what he
    already sees ("gmail", "sa***"). Matching a part of the full address would let him rebuild the hidden part letter by
    letter ("sar", "sara", "sara." ...) from which orders come back (security review, 19 Dec 2026). */
export function fullEmailMatches(full: string | undefined, query: string): boolean {
  if (!full) return false;
  const q = query.trim().toLowerCase();
  if (!q) return false;
  const f = full.trim().toLowerCase();
  return f === q || maskEmail(f).includes(q);
}
