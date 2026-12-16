"use client";

import { useId } from "react";
import {
  BASTAH_ARABIC,
  BASTAH_ARABIC_RECTS,
  BASTAH_ARABIC_TRANSFORM,
  BASTAH_B,
  BASTAH_LATIN,
  BASTAH_RATIO,
  BASTAH_STROKE,
  BASTAH_STROKE_GRADIENT,
  BASTAH_TA,
  BASTAH_TA_CLIP,
  BASTAH_TONES,
  BASTAH_VIEWBOX,
  type BastahTone,
} from "./bastahLogoArt";

/* Bastah's logo, the one component every page draws it with (the owner's updated logo spec, 16 Dec 2026:
   Downloads/Bastah-logo-detailed-prompt (1).md). The artwork is the brand files' own shapes (components/bastahLogoArt.ts,
   copied from public/brand/), drawn inline so `currentColor` works and no extra request is made. The name is never
   typed as text: the B exists in no font.

   - variant: "full" (the English name with «بسطة» under it, joined by the B's long stroke running down into the ط),
     "name" (the English name alone), "mark" (the B alone). By room: 40px tall or more, full; 16 to 40px, name; under
     16px or a square spot (the folded sidebar, an avatar), mark. The browser tab and home screen use the app icon files
     instead (app/icon.svg ...). On roomy pages (sign-in, emails) the full logo is 56px tall or more.
   - tone, by what is behind it: "on-light" (white, Neutral, Silver: Purple B fading into a #975CF1 ط, Dark letters),
     "on-dark" (Dark, Royal: Lavender B fading into a #CCA9FF ط, white letters), "on-lavender" (Lavender: Royal B fading
     into a white ط, Dark letters), "one-colour" (everything in the text colour, no fade; Emerald with Dark). The name
     alone exists only on light and dark. The B alone is Purple on light, Lavender on dark, white on Lavender, or the
     text colour.
   - height in px (or any CSS length): the width follows from the artwork's proportions, never set on its own.
   The artwork is the same in Arabic and English: never mirrored. No shadow, outline, hover effect or animation on it.
   Each full logo gets its own gradient and clip ids (useId; the brand files' names bastah-stroke-<tone> and
   bastah-ta-<tone> plus this instance), so the B, the stroke and the ط keep their colours when the logo is on a page
   twice or one copy is hidden. */

type Common = {
  /** the logo's height: px as a number, or a CSS length ("9cqw"); the width follows */
  height?: number | string;
  className?: string;
  /** hide it from screen readers when the link or button around it already says "Bastah" (so it is read once) */
  hidden?: boolean;
  /** its spoken name when not hidden; Bastah by default */
  label?: string;
};
type Props = Common &
  (
    | { variant?: "full"; tone?: BastahTone }
    | { variant: "name"; tone?: "on-light" | "on-dark" }
    | { variant: "mark"; tone?: BastahTone }
  );

const DEFAULT_HEIGHT = { full: 40, name: 24, mark: 24 } as const;
/* the brand files' id names per colourway (bastah-stroke-light, bastah-ta-dark, ...) */
const ID_TONE = { "on-light": "light", "on-dark": "dark", "on-lavender": "lavender", "one-colour": "one" } as const;

export function BastahLogo({ variant = "full", tone = "on-light", height, className, hidden = false, label = "Bastah" }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const strokeId = `bastah-stroke-${ID_TONE[tone]}-${uid}`;
  const clipId = `bastah-ta-${ID_TONE[tone]}-${uid}`;
  const colours = BASTAH_TONES[tone];
  const plain = tone === "one-colour";
  const h = height ?? DEFAULT_HEIGHT[variant];
  const ratio = BASTAH_RATIO[variant];
  const size = typeof h === "number" ? { height: h, width: Math.round(h * ratio * 100) / 100 } : { height: h, width: `calc(${h} * ${ratio})` };
  /* the B: alone, the tone's mark colour; in the name, the name file's solid colour; in the full logo, the gradient that
     fades into the ط (one-colour: the text colour, no fade) */
  const bFill = variant === "mark" ? colours.mark : variant === "name" ? colours.name : plain ? colours.accent : `url(#${strokeId})`;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={BASTAH_VIEWBOX[variant]}
      className={className}
      style={{ ...size, display: "block", flexShrink: 0, overflow: "visible" }}
      focusable="false"
      {...(hidden ? { "aria-hidden": true } : { role: "img", "aria-label": label })}
    >
      {variant === "full" && (
        <>
          {!plain && (
            <defs>
              <linearGradient id={strokeId} gradientUnits="userSpaceOnUse" {...BASTAH_STROKE_GRADIENT}>
                <stop offset="0" stopColor={colours.accent} />
                <stop offset="1" stopColor={colours.ta} />
              </linearGradient>
            </defs>
          )}
          <g transform={BASTAH_ARABIC_TRANSFORM}>
            {BASTAH_ARABIC.map((p, i) => (
              <path key={i} d={p.d} transform={"transform" in p ? p.transform : undefined} fill={colours.ink} />
            ))}
            {BASTAH_ARABIC_RECTS.map((r, i) => (
              <rect key={i} {...r} fill={colours.ink} />
            ))}
            {!plain && (
              <>
                <clipPath id={clipId}>
                  <rect {...BASTAH_TA_CLIP} />
                </clipPath>
                <path d={BASTAH_TA} fill={colours.ta} clipPath={`url(#${clipId})`} />
              </>
            )}
          </g>
        </>
      )}
      <path d={BASTAH_B} fill={bFill} fillRule="evenodd" />
      {variant !== "mark" && <path d={BASTAH_LATIN} fill={colours.ink} />}
      {variant === "full" && <path d={BASTAH_STROKE} fill={plain ? colours.accent : `url(#${strokeId})`} />}
    </svg>
  );
}
