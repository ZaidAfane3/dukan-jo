import { randomInt } from "node:crypto";
import { latin } from "@/components/digits";

/* Long codes: sent instead of a 6-digit one once an email's, a mobile's or an order's 6-digit codes of the day are used
   up, by anyone (server/passwordReset.ts, and server/emailVerify.ts sendCodeOrLong). A 6-digit code needs a limit on its
   tries and on how many are sent, and a stranger can use both up. A long one is 1 of 2^50, so its tries need no limit;
   and it lives long enough to be shared by everyone who asks: while it has LONG_LEFT minutes left, asking again sends
   nothing new (the code already in the mailbox is the answer), so one mailbox gets at most one an hour. */
export const LONG_LENGTH = 10;
export const LONG_MINUTES = 90;
export const LONG_LEFT = 30;
/* letters and digits that can't be mistaken for each other */
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const newLongCode = () => Array.from({ length: LONG_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
/** As the message shows it, in two halves (the dash is not needed when typed) */
export const shownLong = (code: string) => `${code.slice(0, 5)}-${code.slice(5)}`;
export const isLong = (code: string) => code.length === LONG_LENGTH;

/** A code as typed: 6 digits, or a long code in capitals without its dash; null when it can be neither */
export function typedCode(v: unknown): string | null {
  if (typeof v !== "string" || v.length > 64) return null;
  const c = latin(v).replace(/[\s-]/g, "").toUpperCase();
  return /^\d{6}$/.test(c) || (isLong(c) && [...c].every((x) => ALPHABET.includes(x))) ? c : null;
}
