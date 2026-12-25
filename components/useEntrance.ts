import { useEffect, type RefObject } from "react";

/** The one-time entrance of the landing page's dashboard menu (DashMenuPicture.tsx) and registration certificate
    (Sections.tsx): the picture waits (is-waiting) until it is on screen, then plays (is-playing) for `ms`; `before` runs
    just before it plays. With reduced motion, or no IntersectionObserver, nothing is hidden and it is simply shown. */
export function useEntrance(stageRef: RefObject<HTMLElement | null>, ms: number, before?: (stage: HTMLElement) => void) {
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer = 0;
    const show = () => stage.classList.remove("is-waiting", "is-playing");
    stage.classList.add("is-waiting");
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((x) => x.isIntersecting)) return;
        io.disconnect();
        before?.(stage);
        void stage.offsetWidth;
        stage.classList.remove("is-waiting");
        stage.classList.add("is-playing");
        timer = window.setTimeout(() => stage.classList.remove("is-playing"), ms);
      },
      { threshold: 0.35 },
    );
    io.observe(stage);
    /* printed before it was reached: shown as it ends */
    window.addEventListener("beforeprint", show);
    return () => {
      io.disconnect();
      window.clearTimeout(timer);
      window.removeEventListener("beforeprint", show);
      show();
    };
  }, [stageRef, ms, before]);
}
