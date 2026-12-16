"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { sitePageOf } from "./site/sitePages";

/** A shimmering placeholder block. Size and shape come from className. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`skeleton rounded-xl ${className}`} />;
}

/* The website's skeletons (the landing page and the pages of components/site/): the same frame as the real pages
   (components/home.css: the 72 px header, the 1240 px column, the hero's sizes) on the white page, in Silver blocks that
   shimmer to the Line colour (globals.css .skeleton gives the motion and stops it for reduced motion). Tailwind only, so
   the loading screen does not pull in home.css. */
const SILVER: React.CSSProperties = {
  background: "linear-gradient(100deg, rgb(var(--silver)) 30%, rgb(var(--divider)) 50%, rgb(var(--silver)) 70%)",
  backgroundSize: "300% 100%",
};
function Bone({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`skeleton rounded-xl ${className}`} style={SILVER} />;
}

/** The website's header (components/Nav.tsx): the logo, the menu and, at the end, the language, sign in and start
    buttons; under 1081 px only the logo, the language and the menu button, like the real one */
function SiteBar() {
  return (
    <div className="h-[72px]">
      <div className="mx-auto flex h-full max-w-[1240px] items-center gap-5 px-[18px] min-[521px]:px-6">
        <div className="flex shrink-0 items-center gap-2.5">
          <Bone className="h-8 w-7 !rounded-lg" />
          <Bone className="h-5 w-16" />
        </div>
        <div className="ms-[18px] hidden items-center gap-7 px-3.5 min-[1081px]:flex">
          <Bone className="h-3.5 w-20" />
          <Bone className="h-3.5 w-14" />
          <Bone className="h-3.5 w-16" />
          <Bone className="h-3.5 w-20" />
        </div>
        <div className="ms-auto flex items-center gap-2">
          <Bone className="mx-3 h-3.5 w-16" />
          <Bone className="mx-3 hidden h-3.5 w-16 min-[1081px]:block" />
          <Bone className="hidden h-11 w-32 !rounded-full min-[1081px]:block" />
          <Bone className="h-[46px] w-[46px] !rounded-full min-[1081px]:hidden" />
        </div>
      </div>
    </div>
  );
}

/* the soft Lavender glow the real tops have behind their words (home.css .hero:before, .phero:before) */
const GLOW = <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(600px_380px_at_50%_0%,rgb(var(--lavender)/.10),transparent_70%)]" />;

/** Mirrors the top of the landing page (components/Hero.tsx): the header, the centred title on two lines, the short
    text, the two buttons, the note under them, and the dashboard screenshot in its browser frame with the phone beside it.
    Also the loading screen of the sign-up and setup pages (app/signup, app/onboarding). */
export function PageSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="relative min-h-screen overflow-hidden bg-card">
      {GLOW}
      <SiteBar />
      <div className="relative px-[18px] pt-[clamp(44px,6vw,88px)] min-[521px]:px-6">
        <div className="mx-auto flex max-w-[980px] flex-col items-center">
          <Bone className="h-[30px] w-48 !rounded-full" />
          <Bone className="mt-[30px] h-[clamp(36px,5.4vw,76px)] w-full max-w-[860px]" />
          <Bone className="mt-[clamp(14px,1.6vw,24px)] h-[clamp(36px,5.4vw,76px)] w-3/4 max-w-[600px]" />
          <Bone className="mt-[34px] h-4 w-full max-w-[600px]" />
          <Bone className="mt-3 h-4 w-4/5 max-w-[460px]" />
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Bone className="h-[58px] w-48 !rounded-full" />
            <Bone className="h-[58px] w-40 !rounded-full" />
          </div>
          <Bone className="mt-[18px] h-6 w-56" />
        </div>
        <div className="relative mx-auto mt-[clamp(44px,6vw,72px)] max-w-[1240px] pb-[clamp(24px,4vw,56px)]">
          <div className="mx-auto max-w-[1080px] overflow-hidden rounded-[18px] border border-silver bg-card shadow-[0_2px_4px_rgb(var(--dark)/.06),0_40px_80px_-24px_rgb(var(--dark)/.28)]">
            <div dir="ltr" className="flex h-[38px] items-center gap-2 border-b border-silver bg-page px-3.5">
              <i className="h-[11px] w-[11px] rounded-full bg-divider" />
              <i className="h-[11px] w-[11px] rounded-full bg-divider" />
              <i className="h-[11px] w-[11px] rounded-full bg-divider" />
              <Bone className="mx-auto h-[25px] w-40 !rounded-full" />
            </div>
            {/* the dashboard inside: its side menu, the four numbers, the chart and a list */}
            <div className="flex aspect-[1.6] gap-[2.5%] p-[2.5%]">
              <div className="hidden w-[18%] flex-col gap-3 sm:flex">
                <Bone className="h-8 w-2/3" />
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <Bone key={i} className="h-5 w-full !rounded-lg" />
                ))}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-[3%]">
                <Bone className="h-[6%] w-1/3" />
                <div className="grid h-[18%] grid-cols-2 gap-[2%] sm:grid-cols-4">
                  {[0, 1, 2, 3].map((i) => (
                    <Bone key={i} className="h-full" />
                  ))}
                </div>
                <Bone className="flex-1" />
                <Bone className="h-[16%]" />
              </div>
            </div>
          </div>
          <div className="absolute bottom-0 start-[max(0px,calc(50%_-_600px))] hidden aspect-[390/844] w-[clamp(150px,19vw,250px)] rounded-[34px] border-[9px] border-silver bg-card shadow-[0_2px_4px_rgb(var(--dark)/.06),0_40px_80px_-24px_rgb(var(--dark)/.28)] md:block">
            <div className="flex h-full flex-col gap-3 p-3">
              <Bone className="aspect-square w-full" />
              <Bone className="h-3 w-3/4" />
              <Bone className="h-3 w-1/2" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Mirrors the top of a website page (components/site/parts.tsx PageHero): the header, the way back (Home / page), the
    small label, the big title on two lines, the short text and the two buttons, all at the start of the column */
export function SitePageSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="relative min-h-screen overflow-hidden bg-card">
      {GLOW}
      <SiteBar />
      <div className="relative mx-auto max-w-[1240px] px-[18px] pb-[clamp(40px,5vw,64px)] pt-[clamp(48px,7vw,96px)] min-[521px]:px-6">
        <div className="mb-5 flex items-center gap-2">
          <Bone className="h-3.5 w-14" />
          <Bone className="h-3.5 w-1.5" />
          <Bone className="h-3.5 w-20" />
        </div>
        <div className="max-w-[760px]">
          <Bone className="h-[30px] w-40 !rounded-full" />
          <Bone className="mt-[26px] h-[clamp(32px,4.4vw,58px)] w-full" />
          <Bone className="mt-[clamp(12px,1.4vw,20px)] h-[clamp(32px,4.4vw,58px)] w-2/3" />
          <Bone className="mt-[30px] h-4 w-full max-w-[640px]" />
          <Bone className="mt-3 h-4 w-11/12 max-w-[600px]" />
          <Bone className="mt-3 h-4 w-3/5 max-w-[400px]" />
          <div className="mt-8 flex flex-wrap gap-3">
            <Bone className="h-[58px] w-48 !rounded-full" />
            <Bone className="h-[58px] w-40 !rounded-full" />
          </div>
        </div>
      </div>
      {/* where the page's first part starts (a screenshot in its frame or the soft band of rows): a quiet Neutral box */}
      <div className="relative mx-auto max-w-[1240px] px-[18px] min-[521px]:px-6">
        <div aria-hidden className="h-64 w-full rounded-[18px] border border-silver bg-page" />
      </div>
    </div>
  );
}

/** The loading screen of app/loading.tsx, by the address: a website page gets its own frame, the landing page and
    every other page without a loading screen of its own the landing page's (as before) */
export function RouteSkeleton() {
  const at = sitePageOf(usePathname() ?? "/");
  return at && at !== "/" ? <SitePageSkeleton /> : <PageSkeleton />;
}

/**
 * Covers the page until fonts and saved preferences are ready, then fades out.
 * The real content stays in the DOM underneath, so nothing is hidden from
 * search engines or from visitors without JavaScript (see the noscript rule).
 */
export function SkeletonOverlay() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(true);
  const [mounted, setMounted] = useState(true);

  useEffect(() => {
    let cancelled = false;
    /* only as long as the fonts take (no fixed wait when they are already in), and never more than 1.2 s on a slow line */
    const fonts = document.fonts?.ready ?? Promise.resolve();
    const longest = new Promise((r) => setTimeout(r, 1200));
    Promise.race([fonts, longest]).then(() => {
      if (!cancelled) setVisible(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  /* The skeleton mirrors the landing page, so only show it there (in Arabic and in English). */
  if (!mounted || (pathname !== "/" && pathname !== "/en")) return null;

  return (
    <div
      data-skeleton-overlay
      onTransitionEnd={() => !visible && setMounted(false)}
      className={`fixed inset-0 z-[100] overflow-hidden bg-page transition-opacity duration-500 ${
        visible ? "opacity-100" : "pointer-events-none opacity-0"
      }`}
    >
      <PageSkeleton />
    </div>
  );
}
