/* Dukkan's logo mark (the chamfered «D», "Chamfer 08"). The one drawing every logo on the site and app uses: the menu
   logo, the dashboard and Diwan, the 2-step screen, the home-page cards, store share pictures and the tab icon
   (app/icon.svg). Source files: public/brand/ (PNGs as given + SVGs). Drawn on a 40×46 grid; filled, not stroked. */
export const DUKKAN_MARK_PATH = "M0 0H24L40 16V30L24 46H16L0 30ZM11 11V35H20L29 26V20L20 11ZM0 40V46H6Z";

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
