import { useEffect } from "react";
import { SAVES_CONFIRMED } from "./serverSync";
import { kindNow, reload } from "./store/memory";
import { STEP } from "./store/setup";

/** The server finishes the setup's product step as it keeps the first product: the setup is read again then, whichever
    page he is on (in the dashboard's bar and the designer). */
export function useProductStep() {
  useEffect(() => {
    const onKept = (e: Event) => {
      if ((e as CustomEvent<string[]>).detail.includes("seen-products") && kindNow("setup")?.done[STEP.product] === false) void reload(["setup"]);
    };
    window.addEventListener(SAVES_CONFIRMED, onKept);
    return () => window.removeEventListener(SAVES_CONFIRMED, onKept);
  }, []);
}
