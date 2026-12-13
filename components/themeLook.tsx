/* The look My themes and the theme store share (the redesign mock-up, redesign/wip/themes-account.js and the main file's
   .btn / .ta-pill / .ta-ib): pill buttons that lift a pixel on hover and press in a little, small rounded labels, round
   icon buttons, thin warm lines and the soft shadow. Colours the dashboard has no token for yet are the mock-up's own:
   line #ebe4da, the pale orange #fdebdc with its words #8f4512, green #1f7a4d on #e3f2ea, red #c0362c on #fbe6e4. */

import { TwoTone, type KLName } from "./themeIcons";

/* PARITY: use <EspressoButton> (build-shared-2026-12-13): the dark espresso pill. Until it lands the main button keeps the
   dashboard's `ink` colour (orange), in the mock-up's pill shape. */
const btn = "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold transition duration-200 hover:-translate-y-px active:scale-[.97] disabled:pointer-events-none disabled:opacity-60";
export const btnInk = `${btn} bg-ink text-onink hover:bg-deep`;
export const btnGhost = `${btn} border border-[#ebe4da] bg-card text-fg hover:bg-soft`;
export const btnBad = `${btn} bg-[#c0362c] text-white hover:brightness-110`;

/* the round 32px icon buttons beside a theme's name (rename, preview) and the windows' × */
export const roundBtn = "grid h-8 w-8 shrink-0 place-items-center rounded-full border border-[#ebe4da] bg-card text-muted transition hover:bg-soft hover:text-fg";

/* the small labels («قيد الاستخدام», «نسختك», «مميّز», «تصميم دكان») */
const pill = "inline-flex items-center gap-[5px] whitespace-nowrap rounded-full px-2.5 py-[3px] text-[11.5px] font-semibold leading-normal";
export const pillSoft = `${pill} bg-soft text-[#34251a]`;
export const pillBrand = `${pill} bg-[#fdebdc] text-[#8f4512]`;
export const pillGood = `${pill} bg-[#e3f2ea] text-[#1f7a4d]`;
export const pillFeatured = `${pill} bg-brand text-white`;

export const line = "border-[#ebe4da]";
export const shadow = "shadow-[0_1px_2px_rgba(27,18,12,.06),0_12px_40px_-12px_rgba(27,18,12,.18)]";
export const shadowLg = "shadow-[0_2px_4px_rgba(27,18,12,.06),0_40px_80px_-24px_rgba(27,18,12,.28)]";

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
    whose last words are in the orange script style, a short line, and the page's own button on the right.
    PARITY: use <PageHead> (build-shared-2026-12-13): the dashboard-wide head replaces this one when it lands. */
export function ThemesHead({ icon, chip, title, sub, lang, children }: { icon: KLName; chip: string; title: readonly string[]; sub: string; lang: "en" | "ar"; children?: React.ReactNode }) {
  return (
    <header>
      <span className="inline-flex items-center gap-2 rounded-full bg-[#fdebdc] px-3.5 py-[7px] text-[12.5px] font-semibold leading-none text-[#8f4512]">
        <TwoTone name={icon} size={15} />
        {chip}
      </span>
      <div className="mb-[22px] mt-2.5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] font-bold leading-[1.2] tracking-[-.01em]">
            {title[0]}
            <span className={`sp-calli !text-brand ${lang === "ar" ? "!text-[1.12em]" : ""}`}>{title[1]}</span>
          </h1>
          <p className="mt-1.5 max-w-[620px] text-[14px] leading-[1.55] text-muted">{sub}</p>
        </div>
        {children}
      </div>
    </header>
  );
}
