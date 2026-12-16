/* The icons of My themes and the theme store (the redesign mock-up, redesign/wip/themes-account.js KL). The drawings come
   from Keyline Icons (stroke set, https://github.com/keyline-icons/keyline-icons), MIT licence, Copyright (c) 2026 Keyline
   Icons: full text in licenses/keyline-icons-LICENSE.txt.

   Two kinds, as in the mock-up:
   - TwoTone: wherever an icon stands beside words (a button, a row, a heading). The icon rule (owner, 9 Dec): an espresso
     outline (--icon-line, Dark) at 1.5 over one pale shape (--icon-tint, Lavender tint), with nothing behind it (no tile).
   - Glyph: one colour, for the small round buttons (rename, preview, close) and on dark or orange surfaces (the picture's
     dark «معاينة» label, the orange «مميّز» pill), where a pale shape would not show. */

const LINE = "var(--icon-line)";
const TINT = "var(--icon-tint)";

export const KL = {
  eye: ["M2 12C3.0523 7.3229 7.206 4 12 4C16.794 4 20.9477 7.3229 22 12C20.9477 16.6771 16.794 20 12 20C7.206 20 3.0523 16.6771 2 12ZM15 12C15 13.6569 13.6569 15 12 15C10.3431 15 9 13.6569 9 12C9 10.3431 10.3431 9 12 9C13.6569 9 15 10.3431 15 12Z"],
  /* «إعادة التسمية»: Keyline has no pencil; «type» (the name's letters) is the closest, as in the mock-up */
  type: ["M4 6L4 5C4 3.8954 4.8954 3 6 3L18 3C19.1046 3 20 3.8954 20 5L20 6M12 3L12 21M8 21L16 21"],
  copy: ["M15.8284 4C15.4046 2.8015 14.2714 2 13 2H5C3.34315 2 2 3.34315 2 5V13C2 14.2714 2.8015 15.4046 4 15.8284M11 8H19C20.65684 8 22 9.34316 22 11V19C22 20.65684 20.65684 22 19 22H11C9.34316 22 8 20.65684 8 19V11C8 9.34316 9.34316 8 11 8Z"],
  reset: ["M3.2117 10.0593C3.071 10.6966 3 11.3473 3 12C3 16.9706 7.0294 21 12 21C16.9706 21 21 16.9706 21 12C21 7.0294 16.9706 3 12 3C9.5169 3 7.1441 4.0259 5.4432 5.8349M4.2857 3L4.7293 6.105C4.7683 6.3784 5.0216 6.5683 5.295 6.5293L8.4 6.0857"],
  trash: ["M10 2H14M4 7H20M6 7H18V19C18 20.6569 16.6569 22 15 22H9C7.34315 22 6 20.6569 6 19V7ZM10 11L10 18M14 11L14 18"],
  x: ["M7 7L17 17M17 7L7 17"],
  star: ["M11.5349 2.3165C11.6102 2.1255 11.7947 2 12 2C12.2053 2 12.3898 2.1255 12.4651 2.3165L14.8592 8.3875C14.9289 8.5643 15.0929 8.6863 15.2822 8.7023L21.5421 9.2315C21.801 9.2534 22 9.4699 22 9.7298C22 9.8712 21.9401 10.006 21.8352 10.1008L17.0274 14.4444C16.9225 14.5392 16.8626 14.674 16.8626 14.8154C16.8626 14.8525 16.8667 14.8895 16.8749 14.9257L18.3368 21.3897C18.345 21.4259 18.3491 21.4629 18.3491 21.5C18.3491 21.7761 18.1253 22 17.8491 22C17.7531 22 17.6591 21.9723 17.5784 21.9203L12.2708 18.5012C12.19 18.4492 12.096 18.4215 12 18.4215C11.904 18.4215 11.81 18.4492 11.7292 18.5012L6.4216 21.9203C6.3409 21.9723 6.2469 22 6.1509 22C5.8747 22 5.6509 21.7761 5.6509 21.5C5.6509 21.4629 5.655 21.4259 5.6632 21.3897L7.1251 14.9257C7.1333 14.8895 7.1374 14.8525 7.1374 14.8154C7.1374 14.674 7.0775 14.5392 6.9726 14.4444L2.1648 10.1008C2.0599 10.006 2 9.8712 2 9.7298C2 9.4699 2.199 9.2534 2.4579 9.2315L8.7178 8.7023C8.9071 8.6863 9.0711 8.5643 9.1408 8.3875L11.5349 2.3165Z"],
  card: ["M2 9H22M2 7C2 5.3431 3.3431 4 5 4H19C20.6569 4 22 5.3431 22 7V17C22 18.6569 20.6569 20 19 20H5C3.3431 20 2 18.6569 2 17V7Z"],
  /* CliQ: a paper plane (owner's pick, 8 Dec) */
  cliq: ["M22 2L17.4921 17.236C17.3665 17.6608 16.9762 17.9523 16.5332 17.9523C16.2028 17.9523 15.8937 17.7891 15.7074 17.5162L12.2841 12.502C12.0733 12.1933 11.8067 11.9267 11.498 11.7159L6.4838 8.2926C6.2109 8.1063 6.0477 7.7972 6.0477 7.4668C6.0477 7.0238 6.3392 6.6335 6.764 6.5079L22 2ZM11.9652 12.0348L22 2M2 22L6.5 17.5M2 16L5.5 12.5M8 22L11.5 18.5"],
  info: ["M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2Z", "M12 12V16"],
  check: ["M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2Z", "M8 12L10.6667 15L16 9"],
  palette: ["M15.2184 21.4679C14.1819 21.8203 13.0947 22 12 22C6.4772 22 2 17.5228 2 12C2 6.4772 6.4772 2 12 2C17.5228 2 22 6.4772 22 12C22 13.7005 20.6215 15.079 18.921 15.079C18.7666 15.079 18.6124 15.0674 18.4598 15.0443C18.3111 15.0217 18.1608 15.0104 18.0104 15.0104C16.3536 15.0104 15.0104 16.3536 15.0104 18.0104C15.0104 18.6956 15.2449 19.3601 15.675 19.8935C15.8184 20.0713 15.8965 20.2928 15.8965 20.5212C15.8965 20.9494 15.6238 21.3301 15.2184 21.4679Z"],
  /* the theme store's page icon (the mock-up's sidebar icon for «متجر الثيمات»): a paint roller; My themes uses the palette */
  roller: ["M4 2L16 2C17.1046 2 18 2.8954 18 4L18 7C18 8.1046 17.1046 9 16 9L4 9C2.8954 9 2 8.1046 2 7L2 4C2 2.8954 2.8954 2 4 2ZM11.5 16L14.5 16C14.7761 16 15 16.2239 15 16.5L15 21.5C15 21.7761 14.7761 22 14.5 22L11.5 22C11.2239 22 11 21.7761 11 21.5L11 16.5C11 16.2239 11.2239 16 11.5 16ZM18 5.5L20 5.5C21.1046 5.5 22 6.3954 22 7.5L22 11C22 12.1046 21.1046 13 20 13L15 13C13.8954 13 13 13.8954 13 15L13 16"],
} as const;
export type KLName = keyof typeof KL;

/* small solid marks drawn in the outline's colour (the info dot, the palette's paint dots) */
const DOTS: Partial<Record<KLName, string>> = {
  info: "M13 8C13 8.5523 12.5523 9 12 9C11.4477 9 11 8.5523 11 8C11 7.4477 11.4477 7 12 7C12.5523 7 13 7.4477 13 8Z",
  palette: "M11.6189 17.1683C11.6189 17.9967 10.9473 18.6683 10.1189 18.6683C9.2905 18.6683 8.6189 17.9967 8.6189 17.1683C8.6189 16.3399 9.2905 15.6683 10.1189 15.6683C10.9473 15.6683 11.6189 16.3399 11.6189 17.1683ZM8.1304 13.1904C8.1304 14.0188 7.4588 14.6904 6.6304 14.6904C5.8019 14.6904 5.1304 14.0188 5.1304 13.1904C5.1304 12.362 5.8019 11.6904 6.6304 11.6904C7.4588 11.6904 8.1304 12.362 8.1304 13.1904ZM9.6109 8.1109C9.6109 8.9393 8.9393 9.6109 8.1109 9.6109C7.2825 9.6109 6.6109 8.9393 6.6109 8.1109C6.6109 7.2825 7.2825 6.6109 8.1109 6.6109C8.9393 6.6109 9.6109 7.2825 9.6109 8.1109ZM14.6904 6.6304C14.6904 7.4588 14.0188 8.1304 13.1904 8.1304C12.362 8.1304 11.6904 7.4588 11.6904 6.6304C11.6904 5.8019 12.362 5.1304 13.1904 5.1304C14.0188 5.1304 14.6904 5.8019 14.6904 6.6304ZM18.6683 10.1189C18.6683 10.9473 17.9967 11.6189 17.1683 11.6189C16.3399 11.6189 15.6683 10.9473 15.6683 10.1189C15.6683 9.2905 16.3399 8.6189 17.1683 8.6189C17.9967 8.6189 18.6683 9.2905 18.6683 10.1189Z",
};

/* the pale shape when it is not the drawing's own biggest closed part: the reset arrow's circle */
const OWN_TINT: Partial<Record<KLName, string>> = {
  reset: "M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18Z",
};

/** The pale shape under a drawing: the longest closed part of its outline (a part that ends in Z), as the mock-up's TT()
    picks it: the eye's outline, the front sheet of the copy icon, the bin's body, the card, the plane. */
function tintOf(name: KLName): string {
  if (OWN_TINT[name]) return OWN_TINT[name]!;
  let best = "";
  for (const d of KL[name]) for (const part of d.match(/M[^M]*/g) ?? []) if (/z\s*$/i.test(part.trim()) && part.trim().length > best.length) best = part.trim();
  return best;
}

const svgProps = (size: number) => ({ viewBox: "0 0 24 24", width: size, height: size, fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true });

/** A two-tone icon: espresso outline over one pale-orange shape, no tile */
export function TwoTone({ name, size = 20, className = "" }: { name: KLName; size?: number; className?: string }) {
  const tint = tintOf(name);
  return (
    <svg {...svgProps(size)} className={`shrink-0 ${className}`} style={{ color: LINE }}>
      {tint && <path d={tint} fill={TINT} stroke="none" />}
      {KL[name].map((d) => <path key={d} d={d} />)}
      {DOTS[name] && <path d={DOTS[name]} fill="currentColor" stroke="none" />}
    </svg>
  );
}

/** A one-colour icon (it takes the colour of the words around it) */
export function Glyph({ name, size = 16, className = "" }: { name: KLName; size?: number; className?: string }) {
  return (
    <svg {...svgProps(size)} strokeWidth={1.8} className={`shrink-0 ${className}`}>
      {KL[name].map((d) => <path key={d} d={d} />)}
      {DOTS[name] && <path d={DOTS[name]} fill="currentColor" stroke="none" />}
    </svg>
  );
}
