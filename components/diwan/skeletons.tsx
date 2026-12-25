"use client";

import { Bone, card, SkelBar, SkelBlock, SkelBtn, SkelChat, SkelForm, SkelLine, SkelList, SkelPage, SkelReplyBar, SkelTable, SkelThread } from "./ui";

/* Each Diwan page's skeleton, in the page's own shape: the same one is shown by the page's Loaded while its data loads
   (skeleton={<X />}) and by its route's loading.tsx while the route loads (<SkelPage bar={...}><X /></SkelPage>, the
   heading and what the page draws above its data in grey too), so the page never changes shape on the way in. Number
   boxes only where the page has numbers; tables with their columns; cards for card pages; fields for settings. Built
   from the pieces in ./ui.tsx. When a page's layout changes, change its skeleton here too. */

/* the widths of a row of chips or tabs, close to their words, so the row has the real one's length */
const w = (...ws: number[]) => ws;

/* ---------- tables ---------- */
/** The two logs: the mock-up's timeline in one card (time, diamond, the line) */
export const ActivitySkeleton = () => (
  <div className={`${card} max-w-[820px] space-y-0 py-2`}>
    {Array.from({ length: 9 }, (_, i) => (
      <div key={i} className="grid grid-cols-[70px_18px_1fr] gap-2.5 border-b border-dk-line py-3 last:border-0">
        <Bone className="h-3 w-10" />
        <span aria-hidden className="mt-0.5 h-2.5 w-2.5 rotate-45 bg-fg/10" />
        <Bone className={`h-3 ${i % 3 === 0 ? "w-2/3" : i % 3 === 1 ? "w-1/2" : "w-3/4"}`} />
      </div>
    ))}
  </div>
);
export const CampaignsSkeleton = () => <SkelTable cols={7} />;

/** Plans: the stores by where they stand with their plan */
export const PlansSkeleton = () => <SkelTable cols={5} />;

/** Stores: "N stores match", then the stores' table in its card (StoresTable: a small heading row, rows of two lines) */
export const ShopsSkeleton = () => (
  <>
    <SkelLine text="mb-2 text-[12.5px]" bar="h-3 w-28" />
    <div className={card}>
      <div aria-hidden className="flex gap-3 border-b border-dk-line py-2.5">
        {[24, 16, 14, 12, 10, 10, 10, 10].map((x, i) => (
          <Bone key={i} className="h-3" style={{ width: `${x * 0.6}%` }} />
        ))}
      </div>
      {Array.from({ length: 12 }, (_, r) => (
        <div key={r} aria-hidden className="flex h-[60px] items-center gap-3 border-b border-dk-line last:border-0">
          <div className="w-[14%] space-y-2">
            <Bone className="h-3.5 w-24" />
            <Bone className="h-2.5 w-16" />
          </div>
          {[10, 9, 8, 6, 6, 6, 6].map((x, i) => (
            <Bone key={i} className="h-3" style={{ width: `${x}%`, marginInlineStart: i ? "2%" : "4%" }} />
          ))}
        </div>
      ))}
    </div>
  </>
);

/** Stores' rows above the table while the route loads: the status chips, the search and Filters, then "Sort by" */
export const ShopsBarSkeleton = () => (
  <>
    <div className="mb-3.5 flex flex-wrap gap-2">
      {w(41, 58, 162, 143, 93).map((x, i) => (
        <Bone key={i} className="h-[31px]" style={{ width: x }} />
      ))}
    </div>
    <SkelBar search="w-80 lg:w-[28rem]" className="mb-4" />
    <div className="mb-4 flex items-center gap-2">
      <Bone className="h-3.5 w-11" />
      <Bone className="h-10 w-[235px] !rounded-xl" />
    </div>
  </>
);

/** Staff: one card per member, four in a row: the round initial, the name and email, the labels, the last sign-in, then
    the member's buttons one under the other at the card's foot */
export const StaffSkeleton = () => (
  <div className="grid grid-cols-1 gap-[18px] sm:grid-cols-2 xl:grid-cols-4">
    {Array.from({ length: 4 }, (_, i) => (
      <div key={i} className={`${card} flex min-h-[341px] flex-col items-center`}>
        <Bone className="mb-2.5 h-14 w-14 !rounded-full" />
        <div className="flex h-[21px] items-center"><Bone className="h-4 w-24" /></div>
        <Bone className="mt-1.5 h-3 w-32" />
        <div className="mt-3.5 flex gap-1.5">
          <Bone className="h-[21px] w-12" />
          <Bone className="h-[21px] w-28" />
        </div>
        <Bone className="mt-3.5 h-3 w-36" />
        <Bone className="mt-2 h-3 w-16" />
        <div className="mt-auto flex flex-col items-center gap-1.5 pt-3">
          <Bone className="h-8 w-32" />
          <Bone className="h-8 w-44" />
          <Bone className="h-8 w-28" />
        </div>
      </div>
    ))}
  </div>
);

/* ---------- lists of cards ---------- */
export const AnnouncementsSkeleton = () => <SkelList n={4} lines={3} side />;
export const PagesSkeleton = () => <SkelList n={4} lines={2} side />;

/** Pop-ups: each one a card with its small picture, its words and its four numbers, then its buttons on a strip below */
export const PopupsSkeleton = () => (
  <div className="space-y-3">
    {Array.from({ length: 3 }, (_, i) => (
      <div key={i} className={`${card} overflow-hidden !p-0`}>
        <div className="flex flex-col gap-4 p-4 sm:flex-row">
          <div aria-hidden className="h-28 w-full shrink-0 rounded-xl bg-fg/10 sm:w-40" />
          <div className="min-w-0 flex-1 space-y-3 pt-1">
            <div className="flex gap-2">
              <Bone className="h-[21px] w-14" />
              <Bone className="h-[21px] w-20" />
            </div>
            <Bone className="h-4 w-1/2" />
            <Bone className="h-3 w-3/4" />
            <Bone className="h-3 w-1/3" />
          </div>
          <div className="grid shrink-0 grid-cols-4 gap-2 sm:w-[312px]">
            {[0, 1, 2, 3].map((n) => (
              <div key={n} className="h-[65px] rounded-xl bg-fg/[0.06]" />
            ))}
          </div>
        </div>
        <div className="flex gap-2 border-t border-fg/10 px-4 py-3">
          <Bone className="h-10 w-16" />
          <Bone className="h-10 w-24" />
        </div>
      </div>
    ))}
  </div>
);

/* Documents and Store reports: the mock-up's one table of four columns */
export const DocumentsSkeleton = () => <SkelTable cols={4} rows={4} />;
export const ComplaintsSkeleton = () => <SkelTable cols={4} rows={5} />;

/** Bugs and ideas: cards three in a row (its kind and status, the title, the words, who and when at the foot) */
export const FeedbackSkeleton = () => (
  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
    {Array.from({ length: 6 }, (_, i) => (
      <div key={i} className={`${card} flex min-h-[205px] flex-col gap-3`}>
        <div className="flex items-center gap-2">
          <Bone className="h-[21px] w-12" />
          <Bone className="h-[21px] w-24" />
          <Bone className="ms-auto h-3 w-12" />
        </div>
        <Bone className="h-4 w-2/3" />
        <Bone className="h-3 w-full" />
        <Bone className="h-3 w-1/2" />
        <div className="mt-auto flex items-center gap-2 border-t border-dk-line pt-3">
          <Bone className="h-3 w-24" />
          <Bone className="ms-auto h-3 w-16" />
        </div>
      </div>
    ))}
  </div>
);

/** Themes: All / Live / Hidden, then the theme cards (the preview picture with its name on it, its label, its numbers) */
export const ThemesSkeleton = () => (
  <div className="space-y-10">
    <section>
      <div className="mb-3 flex gap-2">
        {w(41, 51, 69).map((x, i) => (
          <Bone key={i} className="h-[31px]" style={{ width: x }} />
        ))}
      </div>
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(260px,1fr))]">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="min-w-0">
            <div aria-hidden className="aspect-[4/3] rounded-[18px] bg-fg/10" />
            <Bone className="ms-1 mt-2 h-[21px] w-12" />
            <Bone className="ms-1 mt-1.5 h-3 w-40" />
          </div>
        ))}
      </div>
    </section>
  </div>
);

/** What Live and Hidden mean, above the themes (the page's Steps): two short explanations between two lines */
export const ThemeStepsSkeleton = () => (
  <div aria-hidden className="mb-6 grid gap-x-6 gap-y-3 border-y border-fg/10 py-4 sm:grid-cols-2">
    {[0, 1].map((i) => (
      <div key={i} className="text-sm">
        <SkelLine text="leading-5" bar="h-3.5 w-16" />
        <SkelLine text="mt-0.5 leading-5" bar="h-3 w-4/5" />
      </div>
    ))}
  </div>
);

/* ---------- pages of their own ---------- */

/** The funnel: one card of five bars, each shorter than the one before, the lines under it, then "How they heard about
    Bastah" with its answers' bars */
export const FunnelSkeleton = () => (
  <div className="max-w-[760px] space-y-3">
    <div className={`${card} grid gap-2.5`}>
      {[62, 42, 32, 21, 13].map((x) => (
        <div key={x} className="flex items-center gap-3">
          <Bone className="h-10 !rounded-[10px]" style={{ width: `${x}%` }} />
          <Bone className="h-3 w-20" />
        </div>
      ))}
    </div>
    <div className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
      {[0, 1, 2, 3].map((i) => (
        <SkelLine key={i} text="text-[12px] leading-[18px]" bar="h-2.5 w-48" className={i < 2 ? "min-h-[37px]" : ""} />
      ))}
    </div>
    <section className={`${card} !mt-6`}>
      <SkelLine text="text-base font-bold" bar="h-4 w-52" />
      <SkelLine text="mt-0.5 text-sm" bar="h-3 w-80 max-w-full" />
      <div className="mt-4 space-y-2.5">
        {[70, 52, 38, 24, 12].map((x) => (
          <div key={x}>
            <div className="flex justify-between">
              <Bone className="h-3.5 w-28" />
              <Bone className="h-3 w-16" />
            </div>
            <div aria-hidden className="mt-1 h-2 rounded-full bg-fg/[.06]">
              <div className="h-full rounded-full bg-fg/10" style={{ width: `${x}%` }} />
            </div>
          </div>
        ))}
      </div>
      <SkelLine text="mt-4 text-xs" bar="h-2.5 w-56" />
    </section>
  </div>
);

/** The marketplace: each section's title with its "Add" button, then its table: the items', then the developers' */
export const MarketplaceSkeleton = () => (
  <div className="space-y-10">
    {[4, 3].map((rows, i) => (
      <section key={i}>
        <div className="mb-3 flex items-end justify-between gap-2">
          <SkelLine text="text-lg font-bold" bar="h-5 w-32" />
          <SkelBtn w={i ? "w-36" : "w-28"} />
        </div>
        <SkelTable cols={6} rows={rows} />
      </section>
    ))}
  </div>
);

/** The yellow notice above the marketplace (there is no developer portal yet), while the route loads */
export const MarketplaceNoteSkeleton = () => <div aria-hidden className="mb-6 h-9 rounded-xl bg-fg/[0.07]" />;

/** Payments: the ways stores paid as small tiles (laid out as the page lays them), then the payments' table under its
    totals line */
export const PaymentsSkeleton = () => (
  <div className="space-y-6">
    <section>
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <SkelLine text="text-lg font-extrabold" bar="h-5 w-40" />
        <Bone className="h-3 w-64" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className={`${card} !p-4`}>
            <div className="flex items-center gap-2.5">
              <div aria-hidden className="h-9 w-14 rounded-lg bg-fg/10" />
              <Bone className="h-3.5 w-16" />
            </div>
            <SkelLine text="mt-3 text-2xl" bar="h-6 w-24" />
            <SkelLine text="mt-1 text-xs" bar="h-2.5 w-28" />
          </div>
        ))}
      </div>
    </section>
    <section className="space-y-3">
      <div className="flex h-5 items-center justify-end">
        <Bone className="h-3 w-48" />
      </div>
      <SkelTable cols={8} rows={6} />
    </section>
  </div>
);

/** Platform settings: the ways to pay across the width (the period list, then three tall cards, each with its switch, its
    numbers and its two notes, then Save), then the settings' cards in two columns */
export const SettingsSkeleton = () => (
  <div className="grid items-start gap-6 xl:grid-cols-2">
    <div className={`${card} xl:col-span-2`}>
      <SkelLine text="text-base font-bold" bar="h-4 w-40" />
      <SkelLine text="mt-0.5 text-sm" bar="h-3 w-96 max-w-full" />
      <div className="mt-4 space-y-3">
        <div>
          <SkelLine text="text-sm" bar="h-3.5 w-40" />
          <div aria-hidden className="mt-2 h-9 rounded-xl bg-fg/10" />
        </div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex min-h-[395px] flex-col gap-3 rounded-2xl p-4 ring-1 ring-fg/10">
              <div className="flex items-center justify-between">
                <Bone className="h-4 w-28" />
                <Bone className="h-6 w-11" />
              </div>
              <Bone className="h-3 w-2/3" />
              <div className="grid grid-cols-2 gap-2">
                <div aria-hidden className="h-14 rounded-xl bg-fg/[0.06]" />
                <div aria-hidden className="h-14 rounded-xl bg-fg/[0.06]" />
              </div>
              {[0, 1].map((n) => (
                <div key={n} className="space-y-2">
                  <Bone className="h-3 w-24" />
                  <div aria-hidden className="h-[72px] rounded-xl bg-fg/10" />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-5 flex items-center gap-3">
        <SkelBtn w="w-16" />
        <Bone className="ms-auto h-3 w-44" />
      </div>
    </div>
    <SkelForm cards={1} fields={1} className="contents" />
    <SkelForm cards={1} fields={4} className="contents" />
  </div>
);

/** Bastah Ship's Settings tab: the price card, the cities and the words side by side, then the stores' table */
export const ShipSkeleton = () => (
  <div className="space-y-6">
    <div className={`${card} space-y-4 p-6`}>
      <Bone className="h-4 w-48" />
      <Bone className="h-12 w-32" />
      <Bone className="h-3 w-2/3" />
      <Bone className="h-3 w-1/2" />
    </div>
    <SkelForm cards={2} fields={2} />
    <SkelTable cols={5} rows={4} />
  </div>
);

/** Bastah Ship's orders while they load (ShipOrders): one card per order, its number and labels on top, then where to
    pick up, where to deliver and what to collect side by side */
export const ShipOrderCardsSkeleton = () => (
  <ul className="space-y-3">
    {Array.from({ length: 4 }, (_, i) => (
      <li key={i} className={`${card} p-0`}>
        <div className="p-4 sm:p-5">
          <div className="flex h-7 items-center gap-3">
            <Bone className="h-7 w-14 !rounded-lg" />
            <Bone className="h-[21px] w-16" />
            <Bone className="h-[21px] w-20" />
            <Bone className="h-3 w-24" />
            <Bone className="ms-auto h-3.5 w-12" />
          </div>
          <div className="mt-3 grid h-[52px] gap-3 sm:grid-cols-3">
            {[0, 1, 2].map((c) => (
              <div key={c} className="space-y-2 pt-0.5">
                <Bone className="h-2.5 w-16" />
                <Bone className="h-3.5 w-24" />
                <Bone className="h-2.5 w-14" />
              </div>
            ))}
          </div>
        </div>
      </li>
    ))}
  </ul>
);

/** Bastah Ship while its route loads: the Orders / Settings tabs, then the Orders tab it opens on (its heading beside the
    speed buttons, the delivery tabs and the search, then the order cards) */
export const ShipRouteSkeleton = () => (
  <>
    <div className="mb-6 flex gap-2">
      <Bone className="h-8 w-[75px]" />
      <Bone className="h-8 w-[85px]" />
    </div>
    <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
      <div>
        <SkelLine text="text-base font-bold" bar="h-4 w-36" />
        <SkelLine text="mt-0.5 text-sm" bar="h-3 w-60" />
      </div>
      <div className="flex gap-1.5">
        {w(46, 87, 79, 91).map((x, i) => (
          <Bone key={i} className="h-9" style={{ width: x }} />
        ))}
      </div>
    </div>
    <SkelBar tabs={w(96, 94, 122, 156, 45)} chips={false} search="w-72" filters={false} className="mb-4" />
    <ShipOrderCardsSkeleton />
  </>
);

/** A store's internal notes while they load: the place of the notes' box (as tall as the "No notes yet" box, the most
    common case), used by the store's skeleton and by ShopNotes itself */
export const NotesSkeleton = () => <div aria-hidden className="h-[107px] rounded-[18px] bg-fg/[0.06]" />;

/** A store's page: the way back, its head (the round initial, the name, the link and number, the state on the far side),
    the three small number tiles, Contact, the internal notes with their box, the history's timeline, the state's band,
    then the action cards */
export const ShopSkeleton = () => (
  <>
    <Bone className="h-[29px] w-24" />
    <div className="mb-[18px] mt-2.5 flex items-center gap-3 border-b border-dk-line pb-4">
      <Bone className="h-11 w-11 shrink-0 !rounded-full" />
      <div className="min-w-0 flex-1">
        <SkelLine text="font-display text-[24px] font-bold leading-tight" bar="h-6 w-48" />
        <SkelLine text="text-[12px]" bar="h-2.5 w-44" />
        <SkelLine text="text-[12px]" bar="h-2.5 w-24" />
      </div>
      <Bone className="h-[21px] w-12" />
    </div>
    <div className="mb-5 grid grid-cols-3 gap-2.5">
      {[0, 1, 2].map((i) => (
        <div key={i} aria-hidden className="rounded-[18px] bg-dk-soft p-3.5">
          <SkelLine text="text-[12px]" bar="h-3 w-16" />
          <SkelLine text="font-display text-[22px] font-bold" bar="h-5 w-10" />
        </div>
      ))}
    </div>
    <section className="mb-5">
      <SkelLine text="mb-2 text-[14px] font-semibold" bar="h-3.5 w-16" />
      <SkelLine text="text-[13px] leading-[21px]" bar="h-3 w-60" />
    </section>
    <section className="mb-6">
      <SkelLine text="mb-2 text-[14px] font-semibold" bar="h-3.5 w-24" />
      <NotesSkeleton />
      <div className="mt-3 flex items-end gap-2">
        <div aria-hidden className="h-[58px] min-w-0 flex-1 rounded-xl bg-fg/10" />
        <Bone className="mb-[6px] h-10 w-24" />
      </div>
    </section>
    <section className="mb-6">
      <SkelLine text="mb-2 text-[14px] font-semibold" bar="h-3.5 w-16" />
      <div className={`${card} max-w-[820px] py-1`}>
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="grid h-[41px] grid-cols-[70px_18px_1fr] items-center gap-2.5 border-b border-dk-line last:border-0">
            <Bone className="h-3 w-16" />
            <span aria-hidden className="h-2.5 w-2.5 rotate-45 bg-fg/10" />
            <Bone className={`h-3 ${i % 2 ? "w-1/3" : "w-1/2"}`} />
          </div>
        ))}
      </div>
    </section>
    <div aria-hidden className="mb-6 flex h-[76px] items-center gap-4 rounded-2xl bg-fg/[0.06] px-5">
      <div className="h-11 w-11 rounded-xl bg-fg/10" />
      <Bone className="h-4 w-56" />
    </div>
    <div className="mb-6 grid grid-cols-[repeat(auto-fit,minmax(15rem,1fr))] gap-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className={`${card} flex min-h-[97px] gap-3.5 !p-4`}>
          <Bone className="h-10 w-10 shrink-0 !rounded-[12px]" />
          <div className="flex-1 space-y-2.5 pt-1">
            <Bone className="h-4 w-40" />
            <Bone className="h-3 w-full" />
          </div>
        </div>
      ))}
    </div>
  </>
);

/** Diwan's home (the mock-up's dhome): the four waiting tiles, then new stores beside the funnel, then sales beside the
    latest tickets */
export const HomeSkeleton = () => (
  <div className="space-y-[18px]">
    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className={`${card} !p-4 flex min-h-[88px] flex-col justify-center gap-2.5`}>
          <Bone className="h-7 w-10" />
          <Bone className="h-3 w-28" />
        </div>
      ))}
    </div>
    <div className="grid grid-cols-1 gap-[18px] xl:grid-cols-12">
      <div className="min-w-0 xl:col-span-8 [&>*]:min-h-[403px]">
        <SkelTable cols={5} rows={4} />
      </div>
      <div className={`${card} min-h-[403px] space-y-2.5 xl:col-span-4`}>
        {[62, 42, 32, 21, 13].map((x) => (
          <Bone key={x} className="h-10 !rounded-[10px]" style={{ width: `${x}%` }} />
        ))}
      </div>
      <div className="h-[268px] rounded-[18px] bg-fg/10 xl:col-span-6" />
      <div className="min-w-0 xl:col-span-6 [&>*]:min-h-[268px]">
        <SkelBlock lines={3} />
      </div>
    </div>
  </div>
);

/** Overview's period switch (7 days / 30 days / All) at the end of its heading, while the route loads */
export const PeriodSkeleton = () => <Bone className="h-[35px] w-[186px]" />;

/** The announcement editor that opens the Announcements page: the fields on one side (both languages' title and text,
    who sees it, the dates, the banner, the buttons), how merchants see it on the other (the bell's card, then the whole
    dashboard's preview) */
export const AnnounceEditorSkeleton = () => (
  <div className="mb-8 grid gap-[18px] xl:grid-cols-2">
    <div className={`${card} min-w-0 space-y-4`}>
      {[0, 1].map((i) => (
        <div key={i} className="h-[204px] space-y-2 rtl:h-[236px]">
          <Bone className="h-3.5 w-28" />
          <div aria-hidden className="h-10 rounded-xl bg-fg/10" />
          <Bone className="!mt-4 h-3.5 w-24" />
          <div aria-hidden className="h-[106px] rounded-xl bg-fg/10" />
        </div>
      ))}
      <div className="h-[76px] space-y-3">
        <Bone className="h-3.5 w-24" />
        <div className="flex flex-wrap gap-2">
          {w(102, 208, 157).map((x, i) => (
            <Bone key={i} className="h-11 !rounded-xl" style={{ width: x }} />
          ))}
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className="h-16 space-y-2">
            <Bone className="h-3.5 w-16" />
            <div aria-hidden className="h-10 rounded-xl bg-fg/10" />
          </div>
        ))}
      </div>
      <Bone className="h-5 w-56" />
      <div className="flex gap-2">
        <SkelBtn w="w-20" />
        <SkelBtn w="w-24" />
      </div>
    </div>
    <div className="min-w-0 space-y-[18px]">
      <div aria-hidden className="h-[150px] rounded-[18px] bg-dk-soft p-5 rtl:h-[155px]">
        <Bone className="h-3 w-32" />
        <div className="mt-2.5 h-[82px] max-w-[360px] rounded-[16px] bg-white p-4">
          <Bone className="h-3.5 w-40" />
          <Bone className="mt-2.5 h-3 w-56" />
        </div>
      </div>
      <div aria-hidden className="h-[432px] rounded-2xl bg-soft/60 p-3 ring-1 ring-fg/10 rtl:h-[423px]">
        <div className="mb-3 flex justify-between">
          <Bone className="h-8 w-40" />
          <Bone className="h-8 w-24" />
        </div>
        <div className="h-[324px] rounded-xl bg-fg/[0.07]" />
      </div>
    </div>
  </div>
);

/** Campaigns to merchants' daily line under its heading ("Started today: n of m a day"), while it loads */
export const DailyLineSkeleton = () => <SkelLine text="-mt-3 mb-5 text-sm" bar="h-3 w-56" />;

/* ---------- tickets ---------- */

/** The tickets' list while it loads: the same rows, in grey (TicketDesk's Row: the store and the time, the subject, the
    status pill and the number) */
export function TicketListSkeleton() {
  return (
    <div aria-hidden>
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="h-[99px] space-y-2.5 border-b border-dk-line px-4 py-3.5">
          <div className="flex justify-between">
            <Bone className="h-3.5 w-28" />
            <Bone className="h-3 w-12" />
          </div>
          <Bone className="h-3.5 w-44" />
          <div className="flex gap-1.5">
            <Bone className="h-[21px] w-12" />
            <Bone className="h-3 w-10 self-center" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** A ticket's conversation inside the Tickets page's split box while it loads (TicketChat embedded): its header (the
    store's tile, name and subject, Details and Close), the messages on the soft ground, the reply bar. As tall as the
    box (its own height: Loaded's wrapper doesn't stretch it) */
export function ChatPaneSkeleton() {
  return (
    <div aria-hidden className="flex h-[558px] min-h-0 flex-1 flex-col min-[1100px]:h-[calc(max(560px,min(760px,100dvh_-_300px))_-_2px)]">
      <div className="flex h-[69px] shrink-0 items-center gap-2.5 border-b border-dk-line px-[18px]">
        <Bone className="h-7 w-7 shrink-0 !rounded-[8px]" />
        <div className="min-w-0 flex-1 space-y-2">
          <Bone className="h-3.5 w-28" />
          <Bone className="h-3 w-48" />
        </div>
        <Bone className="h-8 w-16" />
        <Bone className="h-8 w-24" />
      </div>
      <SkelThread className="min-h-[300px] flex-1 max-[1099px]:max-h-[470px]" />
      <SkelReplyBar />
    </div>
  );
}

/** The Tickets page's split box (the list beside the conversation), the same size as the real one, while the route
    loads or the list loads */
export function DeskSkeleton() {
  return (
    <div className="grid min-h-[560px] overflow-hidden rounded-[18px] border border-dk-line bg-white min-[1100px]:h-[max(560px,min(760px,calc(100dvh-300px)))] min-[1100px]:grid-cols-[320px_minmax(0,1fr)]">
      <div className="min-h-0 overflow-hidden border-dk-line max-[1099px]:max-h-[340px] max-[1099px]:border-b min-[1100px]:border-e">
        <TicketListSkeleton />
      </div>
      <div className="flex min-h-0 min-w-0 flex-col">
        <ChatPaneSkeleton />
      </div>
    </div>
  );
}

/** The Tickets page's top row while its route loads: the status chips, the search with its Find button, Filters */
export const TicketsBarSkeleton = () => <SkelBar tabs={w(97, 53, 58, 110, 153, 66, 66, 41)} search="w-56 2xl:w-64" />;

/** A ticket or a bug report: the conversation */
export const ChatSkeleton = SkelChat;

export { SkelBar, SkelBtn, SkelPage };
