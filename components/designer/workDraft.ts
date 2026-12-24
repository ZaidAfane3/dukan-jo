import { useEffect, useRef } from "react";
import { unsure, type Outcome } from "../store/backend";
import type { DesignOp } from "../store/design";
import { same } from "../store/item";

/** After his last edit, and at most this long after the first one not kept yet */
const WORK_AFTER_MS = 3_000;
const WORK_MOST_MS = 6_000;

/** The work to keep, as text; "" when he took his changes back, so what was kept of them goes. `left`: this page let go of
    the work with it kept (another tab took over, or he left with "keep"): it counts as saved here, but it is still his
    unsaved work, never taken back. */
export const workToKeep = (dirty: boolean, text: string, left: boolean) => (dirty || left ? text : "");

/** Keeps what he did here and did not save (store/design.ts `work`), by itself a moment after he stops: `work` is his
    design as text, null while there is nothing to keep. `held`: not now (a picture is being cut or read, or a Save is on
    its way), so it is tried again. */
export function useWorkDraft(work: string | null, held: () => boolean, keep: () => Promise<void>) {
  const now = useRef({ held, keep });
  now.current = { held, keep };
  /* when the first edit not kept yet was made, and what was kept last */
  const since = useRef<number | null>(null);
  const kept = useRef<string | null>(null);
  useEffect(() => {
    if (work === null || work === kept.current) {
      since.current = null;
      return;
    }
    since.current ??= Date.now();
    let timer: ReturnType<typeof setTimeout>;
    const go = () => {
      /* kept meanwhile another way (isKept) */
      if (work === kept.current) return void (since.current = null);
      if (now.current.held()) return void (timer = setTimeout(go, 1_000));
      since.current = null;
      kept.current = work;
      void now.current.keep();
    };
    timer = setTimeout(go, Math.max(0, Math.min(WORK_AFTER_MS, since.current + WORK_MOST_MS - Date.now())));
    return () => clearTimeout(timer);
  }, [work]);
  /** This is kept already (work brought back as it opens) */
  return { isKept: (text: string) => void (kept.current = text) };
}

/** Pressed by himself: it reaches his store */
export const isSave = (op: DesignOp) => op.op === "publish" || op.op === "keep";

/** Sends his changes of the design, each naming the version the one before it made. One whose answer never came may be done
    all the same, and the next would be refused as changed elsewhere, though only he changed it: so that one is sent again
    first, as it was (the server answers with what it did, or does it now), and the next is made on it. `make` gives the
    change as of now; `kept` hears of the earlier one that turned out to be kept. `owed`: a Save has no answer yet, so the
    store may show it. */
export function inTurn(send: (op: DesignOp) => Promise<Outcome>) {
  let lost: DesignOp | null = null;
  const go = async (op: DesignOp): Promise<Outcome> => {
    const r = await send(op);
    /* (his work taken back says nothing of a Save before it) */
    if (op.op !== "drop" || !lost || !isSave(lost)) lost = unsure(r) ? op : null;
    return r;
  };
  const next = async (make: () => DesignOp, kept: (op: DesignOp) => void): Promise<Outcome> => {
    const op = make();
    if (!lost || op.op === "drop" || same(lost, op)) return go(op);
    const before = lost;
    /* a Save goes again with his own press only */
    if (isSave(before) && !isSave(op)) return { result: "offline" };
    const r = await go(before);
    if (unsure(r)) return r;
    if (r.result === "ok") kept(before);
    return go(make());
  };
  return Object.assign(next, { owed: () => !!lost && isSave(lost) });
}
