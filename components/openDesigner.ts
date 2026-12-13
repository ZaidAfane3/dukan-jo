import { stepAside } from "./oneTab";

/* The store designer opens in a new tab, and the dashboard stays where it was (mock-up themes-account.js TA.openDesigner,
   owner's Store design page, 13 Dec 2026). Only one Dukkan tab may change a store at a time (oneTab.ts), so this tab first
   hands its place to the new one: otherwise the designer would open on "Dukkan is open in another tab". The tab is
   opened at once, while the click still counts as his (a browser blocks a window opened later), and sent to the designer
   once this tab has stepped aside. */

/** Where the designer lives */
export const DESIGNER_PATH = "/design";

/** Opens the designer in a new tab. False when the browser blocked the new tab: then nothing changed here. */
export function openDesigner(): boolean {
  const w = window.open("", "_blank");
  if (!w) return false;
  /* the designer gets no handle on this page (what "noopener" would do; with it the browser gives back no window to send on) */
  w.opener = null;
  void stepAside().then(() => {
    w.location.href = DESIGNER_PATH;
  });
  return true;
}
