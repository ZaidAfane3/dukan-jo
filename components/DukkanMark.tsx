/* Dukkan's logo mark (the chamfered «D», "Chamfer 08"). The one drawing every logo on the site and app uses: the menu
   logo, the dashboard and Diwan, the 2-step screen, the home-page cards, store share pictures and the tab icon
   (app/icon.svg). Source files: public/brand/ (PNGs as given + SVGs). Drawn on a 40×46 grid; filled, not stroked. */
import { useId } from "react";

/* the «D» with its hole, and the small cut corner under it; together they are the whole mark */
const DUKKAN_MARK_BODY = "M0 0H24L40 16V30L24 46H16L0 30ZM11 11V35H20L29 26V20L20 11Z";
const DUKKAN_MARK_CUT = "M0 40V46H6Z";
export const DUKKAN_MARK_PATH = DUKKAN_MARK_BODY + DUKKAN_MARK_CUT;

/* where the mark sits inside a 64×64 rounded square, as in the app icon (measured from public/brand/dukkan-app-icon.png) */
export const DUKKAN_MARK_IN_64 = "translate(19.34 16.69) scale(0.6656)";

/** The mark alone, in the current text colour. In the orange 32px logo square it is 16px tall, as in the app icon. */
export function DukkanMark({ className = "h-4 w-[14px]" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 46" className={className} fill="currentColor" aria-hidden>
      <path fillRule="evenodd" d={DUKKAN_MARK_PATH} />
    </svg>
  );
}

/** The mark on its own, no square (the website header, footer and phone menu): a soft orange gradient on the «D», and the
    cut corner as its own part so the page's CSS can move it (components/home.css, .lp .logo). Colours come from --dk-a and
    --dk-b, so light, dark and the night footer each set their own. */
export function DukkanLogoMark({ className }: { className?: string }) {
  const g = `dkg${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <svg viewBox="0 0 40 46" className={className} aria-hidden>
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: "var(--dk-a)" }} />
          <stop offset="1" style={{ stopColor: "var(--dk-b)" }} />
        </linearGradient>
      </defs>
      <path className="dk-body" fill={`url(#${g})`} fillRule="evenodd" d={DUKKAN_MARK_BODY} />
      <path className="dk-cut" d={DUKKAN_MARK_CUT} />
    </svg>
  );
}
