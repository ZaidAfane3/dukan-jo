"use client";

import { BASTAH_B } from "./bastahLogoArt";
import { usePrefs } from "./Prefs";

/**
 * The Bastah Ship mark: a parcel in the palette's Lavender wash and tint with Bastah's B on it (the brand's own B,
 * components/bastahLogoArt.ts, in Purple text as on light), little wheels and a trail of speed lines. It is meant
 * to look a bit odd and friendly on purpose.
 */
export function SeenShipMark({ className = "h-12 w-12" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} role="img" aria-label="Bastah Ship">
      <defs>
        <linearGradient id="ssBg" x1="0" y1="0" x2="1" y2="1">
          {/* Purple to Lavender (owner, 20 Dec 2026: the mark is purple; it began on Dark, which looked black) */}
          <stop offset="0" style={{ stopColor: "rgb(var(--purple-text))" }} />
          <stop offset="1" style={{ stopColor: "rgb(var(--brand))" }} />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill="url(#ssBg)" />

      {/* speed lines */}
      <g className="stroke-brand-light" strokeWidth="2.6" strokeLinecap="round">
        <path d="M5 27h8" />
        <path d="M3 34h10" opacity="0.8" />
        <path d="M6 41h7" opacity="0.6" />
      </g>

      {/* the box, tilted forward like it is in a hurry */}
      <g transform="rotate(-4 36 36)">
        {/* flaps standing up like ears */}
        <path d="M22 24 19 15l8 4Z" style={{ fill: "rgb(var(--lavender-tint))" }} />
        <path d="M46 24l3-9-8 4Z" style={{ fill: "rgb(var(--lavender-tint))" }} />
        <rect x="18" y="22" width="36" height="25" rx="5" style={{ fill: "rgb(var(--lavender-wash))" }} />
        {/* tape */}
        <rect x="32" y="22" width="8" height="25" style={{ fill: "rgb(var(--lavender-tint))" }} opacity="0.7" />

        {/* Bastah's B on the box (the brand's own shape, never typed: it exists in no font) */}
        <path d={BASTAH_B} transform="translate(18.8 39.8) scale(0.19)" fillRule="evenodd" style={{ fill: "rgb(var(--purple-text))" }} />

        {/* a tiny smile on the tape side */}
        <path d="M44 41c1.6 1.8 4 1.8 5.6 0" fill="none" className="stroke-brand-ink" strokeWidth="1.8" strokeLinecap="round" />
      </g>

      {/* wheels */}
      <g className="fill-brand-light stroke-brand-ink" strokeWidth="1.6">
        <circle cx="25" cy="52" r="4.5" />
        <circle cx="47" cy="52" r="4.5" />
      </g>
      <g className="fill-brand-ink">
        <circle cx="25" cy="52" r="1.4" />
        <circle cx="47" cy="52" r="1.4" />
      </g>
    </svg>
  );
}

/** Mark plus wordmark. In Arabic the brand is بسطة, so the name reads "شحن بسطة". */
export function SeenShipLogo({ className = "" }: { className?: string }) {
  const { lang } = usePrefs();
  return (
    <span className={`inline-flex items-center gap-3 ${className}`}>
      <SeenShipMark />
      {lang === "ar" ? (
        <span className="text-xl font-extrabold leading-none">
          شحن <span className="inline-block -rotate-6 text-primary">بسطة</span>
        </span>
      ) : (
        <span className="text-xl font-extrabold leading-none tracking-tight">
          Bastah<span className="ms-1.5 inline-block -rotate-3 italic text-primary">Ship</span>
        </span>
      )}
    </span>
  );
}
