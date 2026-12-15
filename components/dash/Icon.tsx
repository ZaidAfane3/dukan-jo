import { createElement } from "react";
import { DK_ICONS, type DkIconName, type IconPiece } from "./iconData";

export type { DkIconName };

const piece = ([tag, attrs]: IconPiece, key: number, tint = false) =>
  createElement(tag, { key, ...attrs, ...(tint ? { className: "dk-tn", stroke: "none" } : null) });

/** A two-tone dashboard icon (mock-up TT/I2, html:1119-1129): the espresso outline at 1.5 over one pale-orange shape,
    nothing behind it. `size` in px (the mock-up uses 20 in the menu, 22 in lists, 48 in empty states). `plain` draws the
    outline only, in the text colour (for icons on dark or coloured grounds). */
export function DkIcon({ name, size = 20, className = "", plain = false }: { name: DkIconName; size?: number; className?: string; plain?: boolean }) {
  const icon = DK_ICONS[name];
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`${plain ? "" : "dk-i2 "}shrink-0 ${className}`}
    >
      {!plain && icon.t && piece(icon.t as IconPiece, -1, true)}
      {(icon.p as readonly IconPiece[]).map((p, i) => piece(p, i))}
    </svg>
  );
}
