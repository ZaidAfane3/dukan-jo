"use client";

import { useServerInsertedHTML } from "next/navigation";
import { useEffect, useRef } from "react";
import type { Lang } from "./content";
import { signedInAs } from "./demoSandbox";
import { pageLocal } from "./pageStorage";

/* The room of what a dashboard page knows only once the server answered. It was put in then, and everything under it
   moved down. This browser keeps how much it took the last time, for the account, and the page starts with that room:
   - `above`, `greet`: what stands over the home page's cards (his plan, the setup's ribbon) and the greeting with the
     store's name, two heights for this width and language (Dashboard.tsx);
   - `mark`: the bar has the courier proof's mark, which takes a row more on a phone (DashboardBar.tsx ProofMark). */
const KEPT = "bastah-room:";
type Room = { w?: number; l?: string; above?: number; greet?: number; mark?: boolean };

/* for the first paint, long before the page's own code runs: globals.css .dk-proof-room and useHomeRoom draw from it */
const code = `try{var d=document.documentElement,m=localStorage.getItem("bastah-account"),r=m&&JSON.parse(localStorage.getItem("${KEPT}"+m)||"null");if(r){if(r.mark)d.dataset.proofRoom="1";if(r.w===innerWidth&&r.l===d.lang){d.style.setProperty("--home-above",(+r.above||0)+"px");d.style.setProperty("--home-greet",(+r.greet||0)+"px")}}}catch(e){}`;
export function KeptRoomScript() {
  const sent = useRef(false);
  useServerInsertedHTML(() => {
    if (sent.current) return null;
    sent.current = true;
    return <script dangerouslySetInnerHTML={{ __html: code }} />;
  });
  return null;
}

/** Keeps it for the account's next page */
export function keepRoom(room: Room) {
  const who = signedInAs();
  if (!who) return;
  try {
    pageLocal.setItem(KEPT + who, JSON.stringify({ ...(JSON.parse(pageLocal.getItem(KEPT + who) ?? "{}") as Room), ...room }));
  } catch {
    /* storage blocked: the page moves, as before */
  }
}

/** The home page's. `settled`: what stands there is known now. Gives the empty room the page starts with, and what its
    greeting takes. */
export function useHomeRoom(settled: boolean, lang: Lang) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    const page = el?.parentElement;
    if (!settled || !el || !page || typeof ResizeObserver === "undefined") return;
    const who = signedInAs();
    const keep = () => {
      /* (logged out meanwhile: nothing of him is kept again) */
      if (!who || signedInAs() !== who) return;
      const above = el.offsetTop - page.offsetTop - parseFloat(getComputedStyle(page).paddingTop);
      keepRoom({ w: window.innerWidth, l: lang, above: Math.max(0, Math.round(above)), greet: el.offsetHeight });
    };
    /* a line shut or the ribbon gone changes the page's height */
    const seen = new ResizeObserver(keep);
    seen.observe(page);
    return () => seen.disconnect();
  }, [settled, lang]);
  return {
    /* the space the next one keeps from it is taken back: with nothing kept it takes no room at all */
    above: settled ? null : <div aria-hidden className="-mb-6 h-[var(--home-above,0px)]" />,
    greet: { ref, style: settled ? undefined : { minHeight: "var(--home-greet)" } },
  };
}
