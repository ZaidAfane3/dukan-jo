import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";

/** The visitor asked for less motion */
export const calm = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** An entrance the page plays with two classes on `root`: "is-waiting" (nothing shown yet), then "is-playing" for `ms`.
    `play` starts it, again too; with less motion asked for it does nothing. When to play is the page's own. */
export function usePlay(root: RefObject<HTMLElement | null>, ms: number) {
  const [phase, setPhase] = useState<"" | "is-waiting" | "is-playing">("");
  const [go, setGo] = useState(0);
  const pending = useRef(false);
  const timer = useRef(0);
  const play = useCallback(() => {
    if (calm()) return;
    pending.current = true;
    setPhase("is-waiting");
    setGo((n) => n + 1);
  }, []);
  /* from waiting to playing, with a layout read between, so the animations start again */
  useLayoutEffect(() => {
    if (!pending.current || phase !== "is-waiting") return;
    pending.current = false;
    void root.current?.getBoundingClientRect();
    setPhase("is-playing");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setPhase(""), ms);
  }, [phase, go, root, ms]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return { phase, setPhase, play };
}
