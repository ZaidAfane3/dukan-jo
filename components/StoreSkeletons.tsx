import { Skeleton } from "./Skeleton";

/* The store designer's placeholder, shown while it opens. A store's own loading screen is the store itself, drawn from its
   design with its words and pictures held back (StorefrontTheme `skeleton`, globals.css [data-sf-skeleton]). */

/* Drawn as the designer draws itself (components/designer, measured at 1440 x 900): the 45px top bar (Theme store, the
   theme's name and chip, the page choice; undo/redo, the note, Save, more, language, Preview, Exit), the 48px icon rail,
   the 320px panel (Page header, the open Page elements with its rows and Add element, Page footer, the note at its foot)
   and the canvas whose store preview fills the space beside the panel (20px around it). The "not ready to sell" list
   over it is left out: only a store not ready yet has it. */
export function DesignerSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="dash flex h-screen flex-col overflow-hidden bg-page">
      {/* Top bar */}
      <div className="flex h-[45px] shrink-0 items-center gap-[11px] border-b border-fg/10 bg-card px-4">
        <Skeleton className="h-[34px] w-[119px] !rounded-lg" />
        <Skeleton className="h-4 w-24 !rounded-md" />
        <Skeleton className="h-5 w-20 !rounded-full" />
        <Skeleton className="h-[34px] w-[114px] !rounded-lg" />
        <div className="flex-1" />
        <Skeleton className="hidden h-6 w-[68px] !rounded-md md:block" />
        <Skeleton className="hidden h-6 w-[200px] !rounded-md xl:block" />
        <Skeleton className="h-[34px] w-[137px]" />
        <Skeleton className="h-[34px] w-[34px] !rounded-lg" />
        <Skeleton className="hidden h-[34px] w-[56px] !rounded-lg sm:block" />
        <Skeleton className="h-[34px] w-[99px] !rounded-lg" />
        <Skeleton className="h-[34px] w-[72px] !rounded-lg" />
      </div>
      <div className="flex min-h-0 flex-1">
        {/* Icon rail */}
        <div className="hidden w-12 shrink-0 flex-col items-center gap-2 border-e border-fg/10 bg-card px-2 pt-[11px] lg:flex">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-9 w-9" />
          ))}
        </div>
        {/* Panel */}
        <div className="hidden w-[320px] shrink-0 flex-col border-e border-fg/10 bg-card lg:flex">
          <div className="min-h-0 flex-1 overflow-hidden">
            <div className="flex h-[46px] items-center justify-between border-b border-fg/10 px-[15px]">
              <Skeleton className="h-4 w-24 !rounded-md" />
              <Skeleton className="h-5 w-5 !rounded-full" />
            </div>
            <div className="border-b border-fg/10 px-[15px] pb-[15px]">
              <div className="flex h-[46px] items-center justify-between">
                <Skeleton className="h-4 w-28 !rounded-md" />
                <Skeleton className="h-5 w-5 !rounded-full" />
              </div>
              <Skeleton className="h-3 w-full !rounded-md" />
              <Skeleton className="mb-4 mt-2 h-3 w-1/3 !rounded-md" />
              <div className="space-y-[7px]">
                {["h-[58px]", "h-11", "h-11", "h-11", "h-11", "h-[34px]"].map((h, i) => (
                  <Skeleton key={i} className={`${h} w-full !rounded-[10px]`} />
                ))}
              </div>
              <Skeleton className="mt-[15px] h-[42px] w-full !rounded-[10px]" />
            </div>
            <div className="flex h-[46px] items-center justify-between border-b border-fg/10 px-[15px]">
              <Skeleton className="h-4 w-24 !rounded-md" />
              <Skeleton className="h-5 w-5 !rounded-full" />
            </div>
          </div>
          <div className="shrink-0 border-t border-fg/10 p-3">
            <Skeleton className="h-[90px] w-full !rounded-lg" />
            <Skeleton className="mt-2 h-3 w-5/6 !rounded-md" />
            <Skeleton className="mt-2 h-3 w-2/3 !rounded-md" />
          </div>
        </div>
        {/* Canvas: the store preview across the space beside the panel */}
        <div className="min-w-0 flex-1 bg-soft p-5">
          <div className="h-full overflow-hidden rounded-[18px] border border-dk-line bg-card px-7">
            <div className="flex h-[68px] items-center gap-3">
              <Skeleton className="h-9 w-9 !rounded-full" />
              <Skeleton className="h-9 w-9 !rounded-full" />
              <Skeleton className="h-6 w-40 !rounded-md" />
              <Skeleton className="mx-auto h-10 w-2/5 !rounded-full" />
              <Skeleton className="h-10 w-20 !rounded-full" />
            </div>
            <Skeleton className="mt-5 h-[274px] w-full !rounded-[22px]" />
            <div className="mt-5 grid grid-cols-2 gap-3">
              <Skeleton className="h-[68px] w-full !rounded-[22px]" />
              <Skeleton className="h-[68px] w-full !rounded-[22px]" />
            </div>
            <Skeleton className="mt-12 h-7 w-44 !rounded-md" />
          </div>
        </div>
      </div>
    </div>
  );
}
