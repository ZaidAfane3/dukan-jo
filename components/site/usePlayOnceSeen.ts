import { useEffect, type RefObject } from "react";

/** The entrance of the Payments page's receipt and the Shipping page's signpost (their specs' rcWatch and spWatch): the
    picture is hidden until mostly on screen, then its entrance plays once per page load; reduce motion (or no
    IntersectionObserver) shows it finished. One addition: on the site the card itself fades and slides in (home.css
    [data-rv], 0.9 s), so the entrance waits until that is mostly done (half a second after it starts); otherwise it
    would play while the card is still faint. */
export function usePlayOnceSeen(stage: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !("IntersectionObserver" in window)) return;
    el.classList.add("is-waiting");
    const reveal = el.closest<HTMLElement>("[data-rv]");
    const revealing = () => !!reveal && document.documentElement.hasAttribute("data-rv-on");
    let shownAt = reveal?.classList.contains("in") ? 0 : -1;
    const mo = new MutationObserver(() => {
      if (shownAt < 0 && reveal?.classList.contains("in")) shownAt = performance.now();
    });
    if (reveal) mo.observe(reveal, { attributes: true, attributeFilter: ["class"] });
    let timer = 0;
    let waiting = false;
    const play = () => {
      el.classList.remove("is-waiting");
      el.classList.add("is-playing");
      io.disconnect();
      mo.disconnect();
    };
    const tryPlay = () => {
      if (!revealing()) return play();
      if (shownAt < 0) return void (timer = window.setTimeout(tryPlay, 100));
      const wait = shownAt + 500 - performance.now();
      if (wait <= 0) play();
      else timer = window.setTimeout(play, wait);
    };
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting || waiting) return;
          waiting = true;
          tryPlay();
        });
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      mo.disconnect();
      window.clearTimeout(timer);
    };
  }, [stage]);
}
