/* Shown while Diwan itself loads (its frame checks the staff session first): Diwan's own frame in grey, the side menu
   (Diwan's logo itself, then the pages under their group names, who is signed in), the top bar (the trail, the search pill, the round
   buttons, "New announcement", the language) and a page's heading and lists, at the real frame's sizes
   (components/diwan/Shell.tsx), instead of the shop-front skeleton of app/loading.tsx.
   Plain markup on purpose, with no client code (not even components/diwan/ui.tsx): coming from the website, Diwan's code
   isn't downloaded yet, and a loading picture that needs it would wait for it, so the website's picture showed instead.
   The words for screen readers come in both languages; the one not in use is hidden (the page's lang decides). */
const bone = "block rounded-full bg-fg/10";

export default function Loading() {
  return (
    <div role="status" className="flex min-h-screen animate-pulse bg-white motion-reduce:animate-none">
      <span className="sr-only [html[lang=en]_&]:hidden">جارٍ التحميل…</span>
      <span className="sr-only hidden [html[lang=en]_&]:block">Loading…</span>
      <div aria-hidden className="sticky top-0 hidden h-screen w-[268px] shrink-0 flex-col border-e border-dk-line px-3.5 py-[18px] lg:flex">
        {/* Diwan's logo already, where the frame shows it (a plain picture, no client code) */}
        <div className="flex items-center px-2 pb-[18px] pt-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/diwan/svg/diwan-lockup-horizontal.svg" alt="" width={192} height={40} draggable={false} className="block h-10 w-auto max-w-none select-none" />
        </div>
        <div className="flex flex-col gap-[3px]">
          {[0, 3, 3, 3, 3, 4].map((n, g) => (
            <div key={g} className="flex flex-col gap-[3px]">
              {g > 0 && <span className={`${bone} mx-2.5 mb-2 mt-4 h-2.5 w-14`} />}
              {Array.from({ length: n || 1 }, (_, i) => (
                <span key={i} className="flex h-9 items-center gap-2.5 px-2.5">
                  <span className="h-5 w-5 shrink-0 rounded-md bg-fg/10" />
                  <span className={`${bone} h-3 ${(g + i) % 3 === 0 ? "w-28" : (g + i) % 3 === 1 ? "w-20" : "w-24"}`} />
                </span>
              ))}
            </div>
          ))}
        </div>
        <div className="mt-auto flex items-center gap-2.5 border-t border-dk-line pt-3">
          <span className="h-8 w-8 shrink-0 rounded-full bg-fg/10" />
          <span className="flex-1 space-y-1.5">
            <span className={`${bone} h-3 w-20`} />
            <span className={`${bone} h-2.5 w-32`} />
          </span>
        </div>
      </div>
      <div aria-hidden className="min-w-0 flex-1">
        <div className="flex h-[65px] items-center gap-3 border-b border-dk-line px-4 sm:px-7">
          <span className={`${bone} h-3 w-28 max-sm:hidden`} />
          <span className="ms-auto h-10 w-[260px] rounded-full bg-fg/[0.07] max-sm:flex-1" />
          <span className="h-[38px] w-[38px] rounded-full bg-fg/10 max-sm:hidden" />
          <span className="h-[38px] w-[38px] rounded-full bg-fg/10" />
          <span className="h-10 w-[150px] rounded-full bg-fg/10 max-md:hidden" />
          <span className="h-9 w-9 rounded-lg bg-fg/10" />
        </div>
        <div className="max-w-[1280px] px-4 pb-[60px] pt-[26px] sm:px-7">
          <span className={`${bone} h-[29px] w-40`} />
          <span className={`${bone} mt-[21px] h-[34px] w-80 max-w-full`} />
          <span className={`${bone} mb-[26px] mt-[15px] h-3.5 w-72 max-w-full`} />
          <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="h-[86px] rounded-[18px] border border-dk-line" />
            ))}
          </div>
          <div className="mt-[18px] grid grid-cols-1 gap-[18px] xl:grid-cols-12">
            <span className="h-[403px] rounded-[18px] border border-dk-line xl:col-span-8" />
            <span className="h-[403px] rounded-[18px] border border-dk-line xl:col-span-4" />
          </div>
        </div>
      </div>
    </div>
  );
}
