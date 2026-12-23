"use client";

import { useCallback, useState } from "react";
import { sendNow } from "./serverSync";
import { useSaveState } from "./StatefulButton";

/* The Save of a form whose data goes with the account's saves (serverSync.ts): useSaveState, and what became of the last
   save after the button is back to its own words.
   - `refused`: the server did not keep it. What is on the form is not saved, so leaving asks and Save sends it again.
   - `unsent`: refused, or it did not reach the server and the button still says so: Save can be pressed with nothing
     changed. (A save that did not reach the server goes again on its own, so leaving never asks about it.) */
export function useSendSave() {
  const saving = useSaveState();
  const [refused, setRefused] = useState(false);
  const { run, reset: calm, state } = saving;
  /* `answered`: done once the answer is in, before the button says it */
  const send = useCallback(
    (answered?: (ok: boolean) => void) =>
      run(async () => {
        const r = await sendNow({ linkAside: true });
        setRefused(r === "refused");
        answered?.(r === "ok");
        return r === "ok";
      }),
    [run],
  );
  const reset = useCallback(() => {
    setRefused(false);
    calm();
  }, [calm]);
  return { ...saving, reset, send, refused, unsent: refused || state === "error" || state === "offline" };
}
