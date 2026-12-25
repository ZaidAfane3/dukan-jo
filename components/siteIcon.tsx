/* The website's plain line icon and its arrow, apart from the header (Nav.tsx): the pages shown in place of a store use
   the arrow, and must not load the header for it */

/** A line icon of the website (24 x 24, drawn with the text colour) */
export function Icon({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <svg className={className} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}
/* The website's icon drawings come from Keyline Icons (stroke set, https://github.com/keyline-icons/keyline-icons),
   MIT licence, Copyright (c) 2026 Keyline Icons: full text in licenses/keyline-icons-LICENSE.txt. */
/** The arrow after a button's words; `flip`: it turns to point the way the page reads (home.css) */
export const Arrow = ({ flip = true }: { flip?: boolean }) => (
  <Icon className={flip ? "flip" : undefined}>
    <path d="M5 12H18.0587M12.1229 5L18.8261 11.5875C19.058 11.8153 19.058 12.1847 18.8261 12.4125L12.1229 19" />
  </Icon>
);
