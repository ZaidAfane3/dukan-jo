import { useEffect, useRef } from "react";

/** After his last edit, and at most this long after the first one not kept yet */
export const WORK_AFTER_MS = 3_000;
export const WORK_MOST_MS = 6_000;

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
