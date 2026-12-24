"use client";

import { useCallback, useRef, useState } from "react";
import { sendNow } from "./serverSync";
import { useSaveState } from "./StatefulButton";
import { changeRefused } from "./undo";

/* The Save of a form whose data goes with the account's saves (serverSync.ts): useSaveState, and what became of the last
   save after the button is back to its own words.
   - `refused`: the server did not keep it. What is on the form is not saved, so leaving asks and Save sends it again.
   - `unsent`: refused, or it did not reach the server and the button still says so: Save can be pressed with nothing
     changed. (A save that did not reach the server goes again on its own, so leaving never asks about it.) */
export function useSendSave() {
  const saving = useSaveState();
  const [refused, setRefused] = useState(false);
  const { start, finish, reset: calm, state } = saving;
  /* the send this form waits for: `reset` (another item opened) lets go of it, so its answer is not shown on that one */
  const going = useRef<object | null>(null);
  /* `answered`: done once the answer is in, before the button says it. `beside`: whether what the form sent on its own
     (store/memory.ts) was kept: the button waits for both. */
  const send = useCallback(
    async (answered?: (ok: boolean) => void, beside?: Promise<boolean>) => {
      const mine = (going.current = {});
      const pressed = Date.now();
      start();
      let r: Awaited<ReturnType<typeof sendNow>> | null = null;
      try {
        r = await sendNow();
        if ((await beside) === false) r = "refused";
        if (r === "refused") changeRefused(pressed);
        if (going.current === mine) setRefused(r === "refused");
        answered?.(r === "ok");
      } finally {
        if (going.current === mine) finish(r === "ok");
      }
      return r === "ok";
    },
    [start, finish],
  );
  const reset = useCallback(() => {
    going.current = null;
    setRefused(false);
    calm();
  }, [calm]);
  return { ...saving, reset, send, refused, unsent: refused || state === "error" || state === "offline" };
}
