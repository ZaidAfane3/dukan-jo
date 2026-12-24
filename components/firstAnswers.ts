import { signedInAs } from "./demoSandbox";
import { accountHeader } from "./session";
import { timeoutSignal } from "./timeoutSignal";

/* What the page about to run needs from the server, asked for before its code asks (opening.ts): the first ask of the same
   address takes that answer instead of asking again (merchantApi.ts merchantCall, the orders' own reads). */

/* an answer nobody took by then is old: the page asks again */
const FRESH_MS = 30_000;
const early = new Map<string, { who: string | null; at: number; answer: Promise<Response> }>();
/* what the page asked for by itself already: its code came first */
const passed = new Set<string>();

/** Asks for `url` now, for the account signed in here */
export function askEarly(url: string): void {
  if (passed.has(url)) return;
  const answer = fetch(url, { credentials: "same-origin", cache: "no-store", headers: accountHeader(), signal: timeoutSignal(FRESH_MS) });
  /* one that nobody takes fails quietly */
  answer.catch(() => {});
  early.set(url, { who: signedInAs(), at: Date.now(), answer });
}
/** The answer already asked for, given once: only to the account it was asked for, and only while it is new */
export function firstAnswer(url: string): Promise<Response> | null {
  passed.add(url);
  const had = early.get(url);
  early.delete(url);
  return had && had.who === signedInAs() && Date.now() - had.at < FRESH_MS ? had.answer : null;
}
