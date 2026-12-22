import { ratePercent, wholePercent } from "./storeNumbers";

/* The funnel on a sent campaign's card (components/Campaigns.tsx, components/campaignsList.css): one SVG path, 720 by 64,
   a ribbon that narrows from everyone it was sent to, to those who opened it, to those who clicked. The owner's
   cmFunnelPath of 19 Dec 2026 (Downloads/Bastah-campaigns-prompt.md section 6), as written. opened and clicked are
   percentages (38 and 4.1, not 0.38); the thin end never goes below 5 units, so a very small "Clicked" stays visible. */
export function cmFunnelPath(opened: number, clicked: number): string {
  const W = 720, H = 64, c = H / 2;
  const h1 = H, h2 = (H * opened) / 100, h3 = Math.max((H * clicked) / 100, 5);
  const x1 = W * 0.36, x2 = W * 0.7, t = W * 0.07;
  const n = (v: number) => Math.round(v * 10) / 10;
  const top = (h: number) => n(c - h / 2);
  const bot = (h: number) => n(c + h / 2);
  return "M0 " + top(h1) + " H" + n(x1 - t) +
    " C" + n(x1) + " " + top(h1) + " " + n(x1) + " " + top(h2) + " " + n(x1 + t) + " " + top(h2) + " H" + n(x2 - t) +
    " C" + n(x2) + " " + top(h2) + " " + n(x2) + " " + top(h3) + " " + n(x2 + t) + " " + top(h3) + " H" + W +
    " V" + bot(h3) + " H" + n(x2 + t) +
    " C" + n(x2) + " " + bot(h3) + " " + n(x2) + " " + bot(h2) + " " + n(x2 - t) + " " + bot(h2) + " H" + n(x1 + t) +
    " C" + n(x1) + " " + bot(h2) + " " + n(x1) + " " + bot(h1) + " " + n(x1 - t) + " " + bot(h1) + " H0 Z";
}

/* a share of the readers as the cards write it: whole at 10% and above (38), one decimal below (4.1) */
export const sharePct = (part: number, whole: number) => (part * 10 >= whole ? wholePercent(part, whole) : ratePercent(part, whole));
