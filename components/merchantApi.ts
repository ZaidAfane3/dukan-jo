import { demoActive, signedInAs } from "./demoSandbox";
import { noteNoConnection } from "./connection";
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

/** One call: its status and JSON answer, or null when the server could not be reached (or took longer than
    `wait`: 15 s, FILE_TIMEOUT for a file).
    `headers`: more to send with it (serverSync.ts accountHeader, for a route that checks the call is for this account). */
export async function merchantCall(path: string, method: "GET" | "POST" | "PUT" | "DELETE", body?: unknown, headers?: Record<string, string>, wait = CALL_TIMEOUT): Promise<{ status: number; data: Record<string, any> } | null> {
  try {
    const r = await fetch(path, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      signal: timeoutSignal(wait),
      headers: { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: r.status, data: ((await r.json().catch(() => ({}))) ?? {}) as Record<string, any> };
  } catch {
    noteNoConnection();
    return null;
  }
}
