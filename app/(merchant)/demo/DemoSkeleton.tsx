import { DashSkeleton } from "@/components/DashSkeleton";

/* The platform tour's loading screen (/demo opens the tour's dashboard): the dashboard's own (components/DashSkeleton.tsx)
   with room for the dark tour bar the dashboard shows under its top bar during the tour (components/DemoBoot.tsx
   DemoStrip, 43 px tall at the desktop size: its label and its two small buttons), so the content does not move down
   when the dashboard arrives. The bar is drawn in its own colour with quiet blocks for its words. */
export function DemoSkeleton() {
  return (
    <div className="relative [&_.dk-top]:mb-[43px]">
      <DashSkeleton variant="home" />
      <div aria-hidden className="absolute inset-x-0 top-[63px] z-[36] flex h-[43px] items-center justify-center gap-x-4 bg-brand-dark px-5 md:px-10 lg:start-[var(--side-w)]">
        <span className="h-3.5 w-[165px] rounded-md bg-white/20" />
        <span className="flex gap-2">
          <span className="h-[30px] w-[103px] rounded-lg bg-white/30" />
          <span className="h-[30px] w-[80px] rounded-lg border border-white/30" />
        </span>
      </div>
    </div>
  );
}
