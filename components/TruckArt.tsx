import { BASTAH_B, BASTAH_B_IN_ICON } from "./bastahLogoArt";

/* Bastah's B, filled, placed in the 64 square as in the 512 app icon (public/brand/bastah-app-icon-lavender.svg; 64 = 512 ÷ 8) */
const MARK = (
  <g transform="scale(0.125)">
    <path d={BASTAH_B} transform={BASTAH_B_IN_ICON} fill="currentColor" stroke="none" fillRule="evenodd" />
  </g>
);
const PUFF = <path className="puff" d="M6 14a5 5 0 0 1-.6-10A6.5 6.5 0 0 1 17.6 3 5 5 0 1 1 19 14Z" />;

/** The big faded truck with Bastah's B on its side: behind the order tracking card (LiveCards.tsx) and behind the Shipping
    page's title (site/solutionsAParts.tsx ShipArt). `className` places it (home.css .trk-bg, .ship-hero__bg). */
export function TruckArt({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 320 180" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="64" y="30" width="150" height="100" rx="12" />
      <path d="M214 62h44a8 8 0 0 1 6 3l26 31a8 8 0 0 1 2 5v21a8 8 0 0 1-8 8h-70z" />
      <path d="M228 76h26l17 21h-43z" />
      <circle cx="110" cy="140" r="20" />
      <circle cx="110" cy="140" r="7" />
      <circle cx="252" cy="140" r="20" />
      <circle cx="252" cy="140" r="7" />
      <path d="M36 164h276" strokeDasharray="2 10" />
      <g className="smoke" fill="currentColor" fillOpacity=".3">
        <g transform="translate(34 118) scale(1.7)">{PUFF}</g>
        <g transform="translate(20 108) scale(2.1)">{PUFF}</g>
        <g transform="translate(6 96) scale(2.5)">{PUFF}</g>
      </g>
      <g transform="translate(107 48) scale(1)">
        <rect x="0" y="0" width="64" height="64" rx="16" />
        {/* in Arabic the whole truck is mirrored (home.css), so the B there is drawn mirrored to come out the right way round (owner, 16 Dec 2026) */}
        <g className="mark-ltr">{MARK}</g>
        <g className="mark-rtl" transform="translate(64 0) scale(-1 1)">{MARK}</g>
      </g>
    </svg>
  );
}
