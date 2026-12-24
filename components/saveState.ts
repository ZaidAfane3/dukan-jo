"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { connectionMisses, deviceOffline } from "./connection";

/* What a save button says (StatefulButton.tsx), apart from the button and its animation: the public store's forms use
   only this */

/* "offline": not kept because the save never reached the server (no connection), not because the server said no */
export type SaveState = "idle" | "loading" | "success" | "error" | "offline";

/* how long "Saved" / "Try again" / "Check connection" stay before the button says its own words again */
export const SAVE_RESULT_MS = 3000;
/* a form that closes once saved (a dialog) shows "Saved" this long first, so the tick is seen */
export const SAVED_CLOSE_MS = 900;

/** The state of one save button, for a page that sends the save itself:
    `start()` as the request goes, `finish(ok)` when the server answered (or failed), and it goes back to idle after
    SAVE_RESULT_MS. A failure shows "Check connection" instead of "Try again" when the device is offline or a request
    could not reach the server since `start()` (connection.ts), so pages need not tell the two apart themselves. `run(job)` does both around a job that resolves true when the server kept it. `reset()` goes back to
    idle at once (a form that closed, a check that stopped the save before anything was sent). `afterSaved(fn)`: a form
    that closes once saved runs `fn` (its closing) after SAVED_CLOSE_MS, so "Saved" is seen first; never once the form
    is gone. */
export function useSaveState() {
  const [state, setState] = useState<SaveState>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null);
  /* connection.ts's count of requests that never reached the server, as it was when this save started */
  const missesAtStart = useRef<number | null>(null);
  /* which save the button shows: one begun before a `reset` (another item opened) or a newer save no longer ends it */
  const turn = useRef(0);
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(
    () => () => {
      clear();
      if (closing.current) clearTimeout(closing.current);
    },
    [],
  );
  const start = useCallback(() => {
    clear();
    turn.current++;
    missesAtStart.current = connectionMisses();
    setState("loading");
  }, []);
  const finish = useCallback((ok: boolean) => {
    clear();
    const since = missesAtStart.current;
    missesAtStart.current = null;
    const noConnection = !ok && (deviceOffline() || (since !== null && connectionMisses() > since));
    setState(ok ? "success" : noConnection ? "offline" : "error");
    timer.current = setTimeout(() => setState("idle"), SAVE_RESULT_MS);
  }, []);
  const reset = useCallback(() => {
    clear();
    turn.current++;
    /* opened again meanwhile: the last save's closing is not this one's */
    if (closing.current) clearTimeout(closing.current);
    closing.current = null;
    setState("idle");
  }, []);
  const run = useCallback(
    async (job: () => Promise<boolean>) => {
      start();
      const mine = turn.current;
      let ok = false;
      try {
        ok = await job();
      } finally {
        if (turn.current === mine) finish(ok);
      }
      return ok;
    },
    [start, finish],
  );
  const afterSaved = useCallback((fn: () => void) => {
    if (closing.current) clearTimeout(closing.current);
    closing.current = setTimeout(fn, SAVED_CLOSE_MS);
  }, []);
  return { state, start, finish, reset, run, afterSaved };
}
