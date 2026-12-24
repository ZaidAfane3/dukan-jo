/* Requests that never reached the server: no connection, the line dropped, or no answer in time. The places that send
   saves (merchantApi.ts, sendChange.ts, diwan/ui.tsx send, storefront/storage.ts) count each one here, so a Save button
   that failed (StatefulButton.tsx) can tell "no connection" apart from the server saying no: it then reads
   «تحقّق من الاتصال» / "Check connection" instead of "Try again". */
let missed = 0;

/** A request could not reach the server (fetch threw: offline, network error, timed out) */
export function noteNoConnection() {
  missed += 1;
}

/** How many requests could not reach the server since the page opened (compare two readings) */
export function connectionMisses() {
  return missed;
}

/** The device says it has no connection at all */
export function deviceOffline() {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}
