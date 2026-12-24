import { demoActive, signedInAs } from "./demoSandbox";
import { noteNoConnection } from "./connection";
import { firstAnswer } from "./firstAnswers";
import { sendChange } from "./sendChange";
import { accountHeader } from "./session";
import { timeoutSignal } from "./timeoutSignal";

/* The calls a merchant's pages make to Bastah's server for things that must reach Bastah itself (a deleted order, a
   theme bought, the account's profile and password), next to what the pages keep in the browser. Only for a
   signed-in account, and never during the platform tour (demoSandbox.ts): signed out or in the tour, nothing is sent. */

/** True when the page should send its changes to the server */
export const onServer = () => !demoActive() && !!signedInAs();

/* a call that has not answered in this long counts as "the server could not be reached", rather than waiting for
   Cloudflare to give up after about 100 s */
const CALL_TIMEOUT = 15_000;
/** The same for a call that sends a file: a 5 MB proof (6.7 MB as it is sent) goes up at half a megabit a second */
export const FILE_TIMEOUT = 120_000;

/** `before`: sendChange.ts Answer */
export type Said = { status: number; data: Record<string, any>; before?: true } | null;

/* his changes on their way. Not what the pages note by themselves (`fresh`), nor the store's own, which has its line
   (store/memory.ts changesDone). */
const going = new Set<Promise<Said>>();
/** Waits for all of them, also those made meanwhile. False: one of them had no answer, so it may not be kept. */
export async function callsDone(): Promise<boolean> {
  let answered = true;
  while (going.size) if ((await Promise.all(going)).some((r) => !r || r.status >= 500)) answered = false;
  return answered;
}

/** One call: its status and JSON answer, or null when the server could not be reached (or took longer than `wait`: 15 s,
    FILE_TIMEOUT for a file). It names the account the page is signed in as (server/auth.ts otherAccount), so a tab left
    on another account never changes this one's. A change goes through sendChange.ts: once, however often it is pressed.
    `leaving`, `fresh`, `anew`, `retry`, `counts`: sendChange.ts. `signal`: stops a read the page no longer needs. */
export async function merchantCall(path: string, method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", body?: unknown, { wait = CALL_TIMEOUT, signal, ...o }: { wait?: number; signal?: AbortSignal; leaving?: boolean; fresh?: boolean; anew?: boolean; retry?: boolean; counts?: boolean } = {}): Promise<Said> {
  if (method !== "GET") {
    const call = sendChange(path, method, body, { ...o, wait, who: signedInAs(), headers: accountHeader() }).then((r): Said => {
      going.delete(call);
      return r.status ? { status: r.status, data: r.data ?? {}, ...(r.before ? { before: r.before } : {}) } : null;
    });
    if (!o.fresh && !path.startsWith("/api/store/change/")) going.add(call);
    return call;
  }
  try {
    const r = await (firstAnswer(path) ??
      fetch(path, {
        credentials: "same-origin",
        cache: "no-store",
        signal: timeoutSignal(wait, signal),
        headers: accountHeader(),
      }));
    return { status: r.status, data: ((await r.json().catch(() => ({}))) ?? {}) as Record<string, any> };
  } catch {
    /* (a read this page stopped itself does not count) */
    if (!signal?.aborted) noteNoConnection();
    return null;
  }
}
