import { BastahLogo } from "./BastahLogo";

/** Bastah's logo as the sign-in and sign-up pages and the suspended-store notice show it, at the top of a light page: the
    full logo (components/BastahLogo.tsx, on light; on dark with `light`), a link home. The link is named "Bastah" and the
    drawing hidden, so it is read once. 56px tall: the logo spec's height for roomy pages (sign-in, splash, emails). */
export function Logo({ light = false }: { light?: boolean }) {
  return (
    <a href="/" data-nav-item aria-label="Bastah" className="flex items-center">
      <BastahLogo tone={light ? "on-dark" : "on-light"} height={56} hidden />
    </a>
  );
}
