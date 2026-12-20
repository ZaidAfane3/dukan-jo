"use client";

import { useEffect, useRef } from "react";
import type { Lang } from "./content";
import { menuEntries, menuFoot } from "./dashMenu";

/* The landing page's dashboard row (components/Sections.tsx Experience): instead of a screenshot, the dashboard's side menu
   drawn large, with three of its items lifted out as tilted tiles (owner's brief Bastah-dashboard-section-prompt.md, 19 Dec
   2026). The rows are the real menu's own list (components/dashMenu.tsx: same items, order, names and icons, so the two never
   drift); the styles are in components/home.css (.dm). Decorative: the text beside it says the same, so it is hidden from
   screen readers and nothing in it can be clicked. */

/** the row shown as the open page */
const CURRENT = "products";
/** the three tiles: the menu item each is lifted out of, and its look (home.css .dm-tile-a Lavender, -b Emerald, -c white) */
const TILES = [
  { from: "orders", look: "a" },
  { from: "reports", look: "b" },
  { from: "wallet", look: "c" },
] as const;

/** the centre of an element inside the stage, from its layout only (its transforms left out) */
function centre(el: HTMLElement, stage: HTMLElement) {
  let x = el.offsetWidth / 2;
  let y = el.offsetHeight / 2;
  let at: HTMLElement | null = el;
  while (at && at !== stage) {
    x += at.offsetLeft;
    y += at.offsetTop;
    at = at.offsetParent as HTMLElement | null;
  }
  return { x, y };
}

/** each tile starts on top of the icon of the row it comes out of */
function measure(stage: HTMLElement) {
  stage.querySelectorAll<HTMLElement>(".dm-tile").forEach((tile) => {
    const from = stage.querySelector<HTMLElement>(`.dm-row[data-item="${tile.dataset.from}"] .dm-ico`);
    if (!from) return;
    const a = centre(from, stage);
    const b = centre(tile, stage);
    tile.style.setProperty("--fx", `${a.x - b.x}px`);
    tile.style.setProperty("--fy", `${a.y - b.y}px`);
  });
}

export function DashMenuPicture({ lang }: { lang: Lang }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const rows = [...menuEntries(lang), ...menuFoot(lang)];
  const tiles = TILES.flatMap((t) => {
    const e = rows.find((r) => r.key === t.from);
    return e ? [{ ...t, e }] : [];
  });

  /* The entrance plays once, the first time the picture is on screen (about two seconds): the card rises in, the rows appear
     one after another, the open row's Lavender wash fades in (the real menu's open row, not the brief's Dark one), then the tiles fly out of their rows. With reduced motion,
     or no IntersectionObserver, nothing is hidden and the picture is simply shown. */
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
        measure(stage);
        void stage.offsetWidth;
        stage.classList.remove("is-waiting");
        stage.classList.add("is-playing");
        timer = window.setTimeout(() => stage.classList.remove("is-playing"), 2600);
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
  }, []);

  return (
    <div className="dm" aria-hidden="true">
      <div className="dm-stage" ref={stageRef}>
        <div className="dm-menu">
          {rows.map((e, i) => (
            <div key={e.key} className={`dm-row${e.key === CURRENT ? " is-active" : ""}`} data-item={e.key} style={{ "--i": i } as React.CSSProperties}>
              <span className="dm-ico">{e.icon}</span>
              <span className="dm-label">{e.label}</span>
            </div>
          ))}
        </div>
        {tiles.map((t, n) => (
          <div key={t.from} className={`dm-tile dm-tile-${t.look}`} data-from={t.from} style={{ "--n": n } as React.CSSProperties}>
            <span className="dm-ico">{t.e.icon}</span>
            <span className="dm-label">{t.e.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
