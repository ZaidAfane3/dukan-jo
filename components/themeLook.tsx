/* The look My themes and the theme store share (the redesign mock-up, redesign/wip/themes-account.js and the main file's
   .btn / .ta-pill / .ta-ib): pill buttons that lift a pixel on hover and press in a little, small rounded labels, round
   icon buttons, thin Silver lines and the soft shadow. Colours the dashboard has no token for yet are the mock-up's own:
   line dk-line, the pale purple dk-tint with its words dk-brand-ink, green dk-good on dk-good-tint, red #c0362c on #fbe6e4. */

import { TwoTone, type KLName } from "./themeIcons";

/* PARITY: use the shared dark button (build-shared-2026-12-13): the dark pill. Until it lands the main button keeps the
   dashboard's `ink` colour (Lavender), in the mock-up's pill shape. */
const btn = "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold transition duration-200 hover:-translate-y-px active:scale-[.97] disabled:pointer-events-none disabled:opacity-60";
export const btnInk = `${btn} bg-ink text-onink hover:bg-deep`;
export const btnGhost = `${btn} border border-dk-line bg-card text-fg hover:bg-soft`;
export const btnBad = `${btn} bg-[#c0362c] text-white hover:brightness-110`;

/* the round 32px icon buttons beside a theme's name (rename, preview) and the windows' × */
export const roundBtn = "grid h-8 w-8 shrink-0 place-items-center rounded-full border border-dk-line bg-card text-muted transition hover:bg-soft hover:text-fg";

/* the small labels («قيد الاستخدام», «نسختك», «مميّز», «تصميم بسطة») */
const pill = "inline-flex items-center gap-[5px] whitespace-nowrap rounded-full px-2.5 py-[3px] text-[11.5px] font-semibold leading-normal";
export const pillSoft = `${pill} bg-soft text-dk-ink-2`;
export const pillBrand = `${pill} bg-dk-tint text-dk-brand-ink`;
export const pillGood = `${pill} bg-dk-good-tint text-dk-good`;
export const pillFeatured = `${pill} bg-brand text-onink`;

/* The theme store's card buttons (owner, 18 Dec 2026: "more creative"): taller pills with an icon, and a soft light that
   sweeps across once each time the mouse comes onto them (never on a loop, and not at all with reduced motion). The
   button is the group `buy`: its icon and the sweep react to it. */
const cardBtn = "group/buy relative isolate inline-flex items-center justify-center gap-2 overflow-hidden whitespace-nowrap rounded-full font-bold transition duration-300 hover:-translate-y-px active:scale-[.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none motion-reduce:hover:translate-y-0";
/* Buy: the Lavender fill (Dark words), lit from above, with a Lavender glow under it on hover */
export const buyBtn = `${cardBtn} bg-ink text-onink shadow-[inset_0_1px_0_rgb(255_255_255/.35),0_6px_16px_-8px_rgb(var(--lavender)/.9)] hover:bg-deep hover:shadow-[inset_0_1px_0_rgb(255_255_255/.35),0_12px_24px_-10px_rgb(var(--lavender))]`;
/* Owned (or free): the pale Lavender wash with Purple words, so it never reads as another Buy */
export const ownedBtn = `${cardBtn} border border-brand-2 bg-dk-tint text-dk-brand-ink hover:bg-dk-hover`;
/* the light that sweeps across a card button once on hover (drawn for left to right, mirrored in Arabic) */
export const shine = "pointer-events-none absolute inset-y-0 -start-[60%] -z-[1] w-[45%] -skew-x-[20deg] bg-gradient-to-r from-transparent via-white/45 to-transparent transition-transform duration-[900ms] ease-out group-hover/buy:translate-x-[360%] rtl:group-hover/buy:-translate-x-[360%] motion-reduce:hidden";

export const line = "border-dk-line";
export const shadowLg = "shadow-[0_2px_4px_rgb(var(--dark)/.06),0_40px_80px_-24px_rgb(var(--dark)/.28)]";

/* the mock-up's easing (--ease) and its spring (--spring), for framer-motion */
export const EASE = [0.22, 1, 0.36, 1] as const;
export const SPRING = [0.34, 1.56, 0.64, 1] as const;

/* a block that fades up as it appears (the mock-up's taIn: 12px up, then still) */
export const fadeUp = (delay = 0, duration = 0.45) => ({
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration, delay, ease: EASE },
});

/** The head both pages open with (mock-up html:1132 head()): an eyebrow chip with the page's own sidebar icon (owner, 12 Dec), a big title
    whose last words are in the brand's script style, a short line, and the page's own button on the right.
    PARITY: use <PageHead> (build-shared-2026-12-13): the dashboard-wide head replaces this one when it lands. */
export function ThemesHead({ icon, chip, title, sub, lang, children }: { icon: KLName; chip: string; title: readonly string[]; sub?: string; lang: "en" | "ar"; children?: React.ReactNode }) {
  return (
    <header>
      <span className="inline-flex items-center gap-2 rounded-full bg-dk-tint px-3.5 py-[7px] text-[12.5px] font-semibold leading-none text-dk-brand-ink">
        <TwoTone name={icon} size={15} />
        {chip}
      </span>
      <div className="mb-[22px] mt-2.5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] font-bold leading-[1.2] tracking-[-.01em]">
            {title[0]}
            <span className={`sp-calli !text-primary ${lang === "ar" ? "!text-[1.12em]" : ""}`}>{title[1]}</span>
          </h1>
          {sub && <p className="mt-1.5 max-w-[620px] text-[14px] leading-[1.55] text-muted">{sub}</p>}
        </div>
        {children}
      </div>
    </header>
  );
}
