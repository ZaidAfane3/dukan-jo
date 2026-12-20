import { useId } from "react";
import "./storeMissing.css";

/* The "store not found" picture (owner's brief Bastah-store-not-found-prompt.md, 19 Dec 2026; styles in
   storeMissing.css): a big 404 whose 0 is a magnifying glass. On load the glass sweeps right and left over the dashed
   outline of a missing stall (which stays still, seen only through the lens), stops as the 0, and the two 4s slide out
   from behind it, once. Left to right in both languages, and hidden from screen readers: the title says the same. The
   lens's clip path gets an id of its own, so two of these on one page never share it. A store's own "page not found"
   (storefront/StorefrontTheme.tsx NotFoundView) draws it too, in the store's colours (.nf-store, storeMissing.css). */
export function StoreMissingArt() {
  const lens = `nf-lens-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <div className="nf-art" dir="ltr" aria-hidden="true">
      <span className="nf-four nf-four-a">4</span>
      <svg className="nf-zero" viewBox="0 0 176 200">
        <defs><clipPath id={lens}><circle cx="80" cy="92" r="57" /></clipPath></defs>
        <g className="nf-glass">
          <circle className="nf-lens" cx="80" cy="92" r="62" />
          <g clipPath={`url(#${lens})`}>
            <g className="nf-ghost">
              <svg x="40" y="56" width="80" height="74.7" viewBox="45 14 150 140">
                <path d="M64 18 H176 L190 44 a10 8 0 0 1 -20 0 a10 8 0 0 1 -20 0 a10 8 0 0 1 -20 0 a10 8 0 0 1 -20 0 a10 8 0 0 1 -20 0 a10 8 0 0 1 -20 0 a10 8 0 0 1 -20 0 L64 18 Z M72.5 54 V96 M167.5 54 V96 M62 96 H178 a4 4 0 0 1 4 4 V104 a4 4 0 0 1 -4 4 H62 a4 4 0 0 1 -4 -4 V100 a4 4 0 0 1 4 -4 Z M66 108 V151 H174 V108" fill="none" stroke="currentColor" strokeWidth="3.5" strokeDasharray="7 7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </g>
          </g>
          <circle className="nf-ring" cx="80" cy="92" r="62" strokeWidth="12" />
          <path className="nf-handle" d="M126.7 138.7 L166.3 178.3" strokeWidth="20.4" strokeLinecap="round" />
          <path className="nf-grip" d="M141.7 153.7 L166.3 178.3" strokeWidth="12.4" strokeLinecap="round" />
        </g>
      </svg>
      <span className="nf-four nf-four-b">4</span>
    </div>
  );
}

/** The raised key's arrow (the website's arrow, components/Nav.tsx Arrow), drawn pointing right; the key's CSS turns it
    to point left in Arabic */
export function KeyArrow() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12H18.0587M12.1229 5L18.8261 11.5875C19.058 11.8153 19.058 12.1847 18.8261 12.4125L12.1229 19" />
    </svg>
  );
}
