"use client";

import { Bone, card, SkelBlock, SkelCards, SkelChat, SkelFigures, SkelForm, SkelHead, SkelList, SkelPage, SkelTable } from "./ui";

/* Each Diwan page's skeleton, in the page's own shape: the same one is shown by the page's Loaded while its data loads
   (skeleton={<X />}) and by its route's loading.tsx while the route loads (<SkelPage><X /></SkelPage>), so the page
   never changes shape on the way in. Number boxes only where the page has numbers; tables with their columns; cards for
   card pages; fields for settings. Built from the pieces in ./ui.tsx. When a page's layout changes, change its skeleton
   here too. */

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
export const TicketsSkeleton = () => <SkelTable cols={7} />;
export const ShopsSkeleton = () => <SkelTable cols={9} dense />;
/** Staff: one card per member, four in a row, the round initial on top */
export const StaffSkeleton = () => (
  <div className="grid grid-cols-1 gap-[18px] sm:grid-cols-2 xl:grid-cols-4">
    {Array.from({ length: 4 }, (_, i) => (
      <div key={i} className={`${card} flex flex-col items-center gap-2.5`}>
        <Bone className="h-14 w-14 !rounded-full" />
        <Bone className="h-4 w-24" />
        <Bone className="h-3 w-32" />
        <Bone className="h-5 w-28" />
      </div>
    ))}
  </div>
);

/* ---------- lists of cards ---------- */
export const AnnouncementsSkeleton = () => <SkelList n={4} lines={3} side />;
export const PagesSkeleton = () => <SkelList n={4} lines={2} side />;
export const PopupsSkeleton = () => <SkelList n={3} lines={2} side />;
/* Documents and Store reports: the mock-up's one table of four columns */
export const DocumentsSkeleton = () => <SkelTable cols={4} rows={4} />;
export const ComplaintsSkeleton = () => <SkelTable cols={4} rows={5} />;
export const FeedbackSkeleton = () => <SkelCards n={6} lines={3} />;
export const ThemesSkeleton = () => (
  <div className="space-y-4">
    <div className="flex gap-2">
      <Bone className="h-9 w-24" />
      <Bone className="h-9 w-24" />
    </div>
    <SkelCards n={6} lines={1} picture className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(260px,1fr))]" />
  </div>
);

/* ---------- pages of their own ---------- */

/** The funnel: one card of five bars, each shorter than the one before */
export const FunnelSkeleton = () => (
  <div className={`${card} grid max-w-[760px] gap-2.5`}>
    {[62, 42, 32, 21, 13].map((w) => (
      <div key={w} className="flex items-center gap-3">
        <Bone className="h-10 !rounded-[10px]" style={{ width: `${w}%` }} />
        <Bone className="h-3 w-20" />
      </div>
    ))}
  </div>
);

/** The marketplace: the items' table, then the developers' table */
export const MarketplaceSkeleton = () => (
  <div className="space-y-10">
    <div>
      <Bone className="mb-3 h-5 w-40" />
      <SkelTable cols={6} rows={4} />
    </div>
    <div>
      <Bone className="mb-3 h-5 w-40" />
      <SkelTable cols={6} rows={3} />
    </div>
  </div>
);

/** Payments: the ways stores paid as small cards (laid out as the page lays them), then the payments' table */
export const PaymentsSkeleton = () => (
  <div className="space-y-6">
    <div>
      <Bone className="mb-3 h-5 w-44" />
      <SkelCards n={4} lines={1} className="grid grid-cols-2 gap-3 lg:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]" />
    </div>
    <SkelTable cols={8} rows={6} />
  </div>
);

/** Platform settings: the ways to pay across the width (three cards), then the settings' forms */
export const SettingsSkeleton = () => (
  <div className="grid items-start gap-6 xl:grid-cols-2">
    <div className={`${card} space-y-4 p-6 xl:col-span-2`}>
      <Bone className="h-4 w-40" />
      <SkelCards n={3} lines={4} className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" />
    </div>
    <SkelForm cards={2} fields={3} className="contents" />
  </div>
);

/** Dukkan Ship: the price card, the cities and the words side by side, then the stores' table */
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

/** A store's page: the way back, its heading, the action cards, the facts in three cards, then its history */
export const ShopSkeleton = () => (
  <>
    <Bone className="mb-4 h-3.5 w-16" />
    <SkelHead />
    <Bone className="mb-6 h-4 w-72 max-w-full" />
    <div className="mb-6 grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-3">
      {[0, 1, 2].map((i) => (
        <div key={i} aria-hidden className="h-20 rounded-xl bg-fg/10" />
      ))}
    </div>
    <SkelCards n={3} lines={6} className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" />
    <Bone className="mb-4 mt-10 h-6 w-48" />
    <SkelCards n={4} lines={3} className="grid gap-4 lg:grid-cols-2" />
  </>
);

/** Diwan's home: the greeting, the stores in figures, then what waits for the team beside the newest stores */
/** Overview (the mock-up's dhome): the four waiting tiles, then new stores beside the funnel, then sales beside the
    latest tickets */
export const HomeSkeleton = () => (
  <div className="space-y-[18px]">
    <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className={`${card} !p-4 space-y-2`}>
          <Bone className="h-7 w-10" />
          <Bone className="h-3 w-28" />
        </div>
      ))}
    </div>
    <div className="grid grid-cols-1 gap-[18px] xl:grid-cols-12">
      <div className="min-w-0 xl:col-span-8">
        <SkelTable cols={5} rows={4} />
      </div>
      <div className={`${card} space-y-2.5 xl:col-span-4`}>
        {[62, 42, 32, 21, 13].map((w) => (
          <Bone key={w} className="h-10 !rounded-[10px]" style={{ width: `${w}%` }} />
        ))}
      </div>
      <div className="h-[230px] rounded-[18px] bg-fg/10 xl:col-span-6" />
      <div className="min-w-0 xl:col-span-6">
        <SkelBlock lines={3} />
      </div>
    </div>
  </div>
);

/** The greeting card above the home page's figures, while the route loads */
export const WelcomeSkeleton = () => (
  <div aria-hidden className="mb-8 h-28 rounded-2xl bg-fg/10" />
);

/** A ticket or a bug report: the conversation */
export const ChatSkeleton = SkelChat;

export { SkelPage };
