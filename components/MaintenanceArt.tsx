import { useId } from "react";

/* The big, playful drawing on a store's "under maintenance" pages (MaintenancePage.tsx, and StoreNotice.tsx while the
   store is not open yet): a little shop with a goofy face and a tilted hard hat, a traffic cone, a wrench, caution tape
   and two turning gears. Drawn here (no picture file), in the store's own colour when the page has it (`color`), in
   Bastah's Lavender otherwise. The gears turn, the dots blink and the hat wobbles, all still for visitors who ask their
   device for less motion. Made for the light page those notices always use. */

/* the outline in Dark and the gears' holes in Neutral (globals.css palette); the hat and the cone keep their own colours */
const INK = "rgb(var(--dark))";
const PAPER = "rgb(var(--neutral))";
const HAT = "#f6b51e";
const CONE = "#f97316";

const css = `
.dkm-spin{transform-box:fill-box;transform-origin:center;animation:dkm-spin 9s linear infinite}
.dkm-spin-back{transform-box:fill-box;transform-origin:center;animation:dkm-spin 6s linear infinite reverse}
.dkm-blink{animation:dkm-blink 1.4s ease-in-out infinite}
.dkm-wobble{transform-box:fill-box;transform-origin:50% 100%;animation:dkm-wobble 3.2s ease-in-out infinite}
@keyframes dkm-spin{to{transform:rotate(360deg)}}
@keyframes dkm-blink{0%,100%{opacity:.25}50%{opacity:1}}
@keyframes dkm-wobble{0%,100%{transform:rotate(-4deg)}50%{transform:rotate(4deg)}}
@media (prefers-reduced-motion:reduce){.dkm-spin,.dkm-spin-back,.dkm-blink,.dkm-wobble{animation:none}}
`;

export function MaintenanceArt({ color, className = "" }: { color?: string; className?: string }) {
  /* the caution tape's stripes are clipped to it; the id must be unique on the page and safe inside url(#...) */
  const tape = `dkm-tape-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg
      viewBox="0 22 280 200"
      aria-hidden
      focusable="false"
      className={`mx-auto block h-auto w-[200px] max-w-full sm:w-[260px] ${color ? "" : "text-lavender"} ${className}`}
      style={color ? { color } : undefined}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <style>{css}</style>
      <defs>
        <clipPath id={tape}>
          <rect x="62" y="180" width="158" height="16" rx="3" />
        </clipPath>
      </defs>

      {/* the ground */}
      <ellipse cx="140" cy="212" rx="120" ry="9" fill={INK} opacity="0.08" />

      {/* two gears turning, in the store's colour */}
      <g className="dkm-spin">
        <circle cx="232" cy="54" r="19" stroke="currentColor" strokeWidth="8" strokeDasharray="7.46 7.46" strokeLinecap="butt" />
        <circle cx="232" cy="54" r="16" fill="currentColor" />
        <circle cx="232" cy="54" r="6" fill={PAPER} />
      </g>
      <g className="dkm-spin-back">
        <circle cx="260" cy="88" r="11" stroke="currentColor" strokeWidth="6" strokeDasharray="5.76 5.76" strokeLinecap="butt" opacity="0.7" />
        <circle cx="260" cy="88" r="9" fill="currentColor" opacity="0.7" />
        <circle cx="260" cy="88" r="3.5" fill={PAPER} />
      </g>

      {/* the shop: a body with little feet */}
      <ellipse cx="112" cy="208" rx="12" ry="5" fill={INK} />
      <ellipse cx="168" cy="208" rx="12" ry="5" fill={INK} />
      <rect x="70" y="88" width="140" height="118" rx="12" fill="#fff" stroke={INK} strokeWidth="4" />

      {/* its sign, with three dots blinking like it's thinking */}
      <rect x="72" y="60" width="136" height="30" rx="8" fill="#fff" stroke={INK} strokeWidth="4" />
      <circle className="dkm-blink" cx="124" cy="75" r="4.5" fill="currentColor" />
      <circle className="dkm-blink" cx="140" cy="75" r="4.5" fill="currentColor" style={{ animationDelay: "0.2s" }} />
      <circle className="dkm-blink" cx="156" cy="75" r="4.5" fill="currentColor" style={{ animationDelay: "0.4s" }} />

      {/* the striped awning */}
      <path d="M62 90H218V104a13 13 0 0 1-26 0a13 13 0 0 1-26 0a13 13 0 0 1-26 0a13 13 0 0 1-26 0a13 13 0 0 1-26 0a13 13 0 0 1-26 0Z" fill="currentColor" />
      <path d="M88 90h26v14a13 13 0 0 1-26 0Z M140 90h26v14a13 13 0 0 1-26 0Z M192 90h26v14a13 13 0 0 1-26 0Z" fill="#fff" />
      <path d="M62 90H218V104a13 13 0 0 1-26 0a13 13 0 0 1-26 0a13 13 0 0 1-26 0a13 13 0 0 1-26 0a13 13 0 0 1-26 0a13 13 0 0 1-26 0Z" stroke={INK} strokeWidth="4" />

      {/* a goofy face: eyes looking two ways, rosy cheeks, a grin with its tongue out */}
      <circle cx="118" cy="138" r="10" fill="#fff" stroke={INK} strokeWidth="3.5" />
      <circle cx="162" cy="138" r="10" fill="#fff" stroke={INK} strokeWidth="3.5" />
      <circle cx="121" cy="141" r="4.5" fill={INK} />
      <circle cx="159" cy="134" r="4.5" fill={INK} />
      <ellipse cx="101" cy="157" rx="8" ry="5" fill="currentColor" opacity="0.25" />
      <ellipse cx="179" cy="157" rx="8" ry="5" fill="currentColor" opacity="0.25" />
      <path d="M124 154q16 20 32 0Z" fill={INK} stroke={INK} strokeWidth="3.5" />
      <ellipse cx="144.5" cy="160" rx="6" ry="3.2" fill="#f2797b" />

      {/* caution tape across its middle */}
      <g transform="rotate(-6 140 188)">
        <rect x="62" y="180" width="158" height="16" rx="3" fill={HAT} />
        <g clipPath={`url(#${tape})`} stroke={INK} strokeWidth="5" strokeLinecap="butt">
          <path d="M58 200l14-24M74 200l14-24M90 200l14-24M106 200l14-24M122 200l14-24M138 200l14-24M154 200l14-24M170 200l14-24M186 200l14-24M202 200l14-24M218 200l14-24" />
        </g>
        <rect x="62" y="180" width="158" height="16" rx="3" stroke={INK} strokeWidth="3" />
      </g>

      {/* a hard hat, a little crooked, wobbling */}
      <g className="dkm-wobble">
        <g transform="rotate(-9 140 60)">
          <path d="M114 58a26 25 0 0 1 52 0Z" fill={HAT} stroke={INK} strokeWidth="4" />
          <path d="M140 35v20" stroke={INK} strokeWidth="3" />
          <rect x="104" y="54" width="72" height="9" rx="4.5" fill={HAT} stroke={INK} strokeWidth="4" />
        </g>
      </g>

      {/* a traffic cone */}
      <rect x="22" y="199" width="48" height="9" rx="3" fill={CONE} stroke={INK} strokeWidth="3.5" />
      <path d="M32 200L42 148h8l10 52Z" fill={CONE} stroke={INK} strokeWidth="3.5" />
      <path d="M38.6 166h14.8l1.6 8H37Z M35.4 182h21.2l1.6 8H33.8Z" fill="#fff" />

      {/* a big wrench leaning on the shop */}
      <g transform="rotate(18 236 165)">
        <rect x="230" y="136" width="12" height="66" rx="6" fill="#d5dae0" stroke={INK} strokeWidth="3.5" />
        <path d="M231 113V124H241V113A14 14 0 1 1 231 113Z" fill="#d5dae0" stroke={INK} strokeWidth="3.5" />
      </g>
    </svg>
  );
}
