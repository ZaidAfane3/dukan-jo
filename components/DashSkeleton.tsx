import { Skeleton } from "./Skeleton";

/* Loading placeholders that match the page being opened: the dashboard frame
   (sidebar and header) stays the same, and only the content area changes. */

export type DashVariant = "home" | "reports" | "table" | "split" | "invoice" | "form" | "carts" | "cards" | "settings" | "notifications" | "design" | "link";

const card = "rounded-2xl bg-card p-5 shadow-sm ring-1 ring-fg/10";

function Frame({ tabs = 1, children }: { tabs?: number; children: React.ReactNode }) {
  return (
    <div role="status" aria-label="Loading" className="dash min-h-screen bg-page">
      {/* Sidebar */}
      <aside aria-hidden className="fixed inset-y-0 start-0 z-40 hidden w-[var(--side-w)] flex-col border-e border-fg/10 bg-card lg:flex">
        <div className="flex h-16 items-center border-b border-fg/10 px-4">
          <Skeleton className="h-8 w-28" />
        </div>
        <Skeleton className="mx-4 mt-4 h-12" />
        <div className="mt-6 space-y-2 px-3">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-11 w-full" />
          ))}
        </div>
      </aside>

      {/* Header strip */}
      <div className="sticky top-0 z-[35] border-b border-fg/10 bg-card/90">
        <div className="flex min-h-16 items-center justify-between gap-4 px-5 md:px-10">
          <div className="flex gap-6">
            {Array.from({ length: tabs }, (_, i) => (
              <Skeleton key={i} className="my-5 h-4 w-24 !rounded-md" />
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-9 w-28" />
            <Skeleton className="h-9 w-9" />
            <Skeleton className="h-9 w-9" />
            <Skeleton className="h-9 w-9 !rounded-full" />
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-[1720px] space-y-5 px-5 py-8 md:px-10">{children}</main>
    </div>
  );
}

const Search = () => <Skeleton className="h-12 w-full" />;

function Stat() {
  return (
    <div className={card}>
      <Skeleton className="h-4 w-28 !rounded-md" />
      <Skeleton className="mt-4 h-9 w-32" />
      <Skeleton className="mt-4 h-2 w-full !rounded-full" />
    </div>
  );
}

function Rows({ n, h = "h-14" }: { n: number; h?: string }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: n }, (_, i) => (
        <Skeleton key={i} className={`${h} w-full`} />
      ))}
    </div>
  );
}

function Home() {
  return (
    <>
      <div className={`${card} flex items-center justify-between gap-4`}>
        <div className="flex-1 space-y-3">
          <Skeleton className="h-5 w-44 !rounded-md" />
          <Skeleton className="h-3 w-32 !rounded-md" />
          <Skeleton className="h-2 w-full max-w-md !rounded-full" />
        </div>
        <Skeleton className="h-11 w-36" />
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <div className={`${card} lg:col-span-2`}>
          <Skeleton className="h-5 w-40 !rounded-md" />
          <div className="mt-6 flex h-44 items-end gap-2">
            {[40, 55, 45, 70, 60, 85, 75, 95, 65, 80, 50, 70].map((h, i) => (
              <Skeleton key={i} className="flex-1 !rounded-b-none !rounded-t-md" />
            ))}
          </div>
        </div>
        <div className={card}>
          <Skeleton className="h-5 w-32 !rounded-md" />
          <div className="mt-5">
            <Rows n={4} h="h-12" />
          </div>
        </div>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className={card}>
          <Skeleton className="h-5 w-36 !rounded-md" />
          <div className="mt-5">
            <Rows n={3} />
          </div>
        </div>
        <div className={card}>
          <Skeleton className="h-5 w-36 !rounded-md" />
          <div className="mt-5">
            <Rows n={3} />
          </div>
        </div>
      </div>
    </>
  );
}

function Reports() {
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <div className={`${card} space-y-3`}>
        {Array.from({ length: 7 }, (_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
      <div className="space-y-5">
        <div className="flex gap-3">
          <Skeleton className="h-11 w-48" />
          <Skeleton className="h-11 w-36" />
        </div>
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Stat key={i} />
          ))}
        </div>
      </div>
    </div>
  );
}

function Table() {
  return (
    <div className={card}>
      <Skeleton className="h-6 w-44 !rounded-md" />
      <Skeleton className="mt-5 h-12 w-full" />
      <Skeleton className="mt-5 h-11 w-full" />
      <div className="mt-3">
        <Rows n={5} h="h-16" />
      </div>
    </div>
  );
}

function Carts() {
  return (
    <>
      <div className={card}>
        <Skeleton className="h-5 w-40 !rounded-md" />
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      </div>
      <Table />
    </>
  );
}

function Split() {
  return (
    <>
      <Search />
      <div className="grid items-start gap-5 lg:grid-cols-[16rem_minmax(0,24rem)_minmax(0,1fr)]">
        <div className={`${card} space-y-3 !p-3`}>
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
        <div className={`${card} space-y-3`}>
          <Skeleton className="h-9 w-full" />
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="h-12 w-12 shrink-0" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-3/4 !rounded-md" />
                <Skeleton className="h-3 w-1/2 !rounded-md" />
              </div>
            </div>
          ))}
        </div>
        <div className={`${card} space-y-5`}>
          <Skeleton className="h-6 w-40 !rounded-md" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <div className="grid grid-cols-2 gap-4">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    </>
  );
}

function Invoice() {
  return (
    /* the settings on 5 of 12 columns and the A4 preview on 7, as the page draws them (components/Invoices.tsx) */
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="space-y-5">
        {[4, 5, 3].map((n, i) => (
          <div key={i} className={card}>
            <Skeleton className="h-5 w-44 !rounded-md" />
            <div className="mt-5 space-y-4">
              {Array.from({ length: n }, (_, j) => (
                <div key={j} className="flex items-center gap-3">
                  <Skeleton className="h-6 w-6 shrink-0 !rounded-md" />
                  <Skeleton className="h-4 w-2/3 !rounded-md" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className={card}>
        <Skeleton className="h-8 w-40" />
        <Skeleton className="mt-3 h-12 w-full" />
        <Skeleton className="mt-3 h-[34rem] w-full" />
      </div>
    </div>
  );
}

function Form() {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <div className={`${card} hidden space-y-3 lg:block`}>
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
      <div className={`${card} space-y-5`}>
        <Skeleton className="h-6 w-40 !rounded-md" />
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i}>
            <Skeleton className="mb-2 h-4 w-28 !rounded-md" />
            <Skeleton className="h-12 w-full" />
          </div>
        ))}
        <Skeleton className="h-11 w-32" />
      </div>
    </div>
  );
}

/* a grid of cards with a picture each (the theme store, my themes, Dukkan's guides) */
function Cards() {
  return (
    <>
      <Skeleton className="h-6 w-44 !rounded-md" />
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className={card}>
            <Skeleton className="aspect-[4/3] w-full" />
            <Skeleton className="mt-4 h-5 w-2/3 !rounded-md" />
            <Skeleton className="mt-3 h-4 w-full !rounded-md" />
            <Skeleton className="mt-4 h-10 w-32" />
          </div>
        ))}
      </div>
    </>
  );
}

/* The two settings pages (components/Settings.tsx, NotificationPrefs.tsx): the chip, the title and the two tabs, then
   their own shape: Account details beside Password with Save under them, or the table of 7 events with 2 switches each */
function SettingsHead() {
  return (
    <>
      <Skeleton className="h-7 w-28 !rounded-full" />
      <Skeleton className="mt-3 h-10 w-80 !rounded-md" />
      <div className="mt-5 flex gap-2">
        <Skeleton className="h-9 w-32 !rounded-full" />
        <Skeleton className="h-9 w-36 !rounded-full" />
      </div>
    </>
  );
}
const setCard = "rounded-[28px] border border-fg/10 bg-card p-6";
function SetField() {
  return (
    <div>
      <Skeleton className="mb-2 h-4 w-24 !rounded-md" />
      <Skeleton className="h-[46px] w-full" />
    </div>
  );
}
function SettingsBody() {
  return (
    <div className="mx-auto max-w-[1020px]">
      <SettingsHead />
      <div className="mt-[18px] grid items-start gap-[18px] min-[1000px]:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className={`${setCard} space-y-4`}>
          <Skeleton className="mb-5 h-6 w-40 !rounded-md" />
          <SetField />
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="grid gap-3.5 sm:grid-cols-2">
              <SetField />
              <SetField />
            </div>
          ))}
        </div>
        <div className={`${setCard} space-y-4`}>
          <Skeleton className="mb-5 h-6 w-32 !rounded-md" />
          {Array.from({ length: 3 }, (_, i) => (
            <SetField key={i} />
          ))}
          <Skeleton className="h-16 w-full !rounded-[14px]" />
        </div>
      </div>
      <div className="mt-[18px] flex justify-end">
        <Skeleton className="h-12 w-[132px] !rounded-full" />
      </div>
    </div>
  );
}
function NotificationsBody() {
  return (
    <div className="mx-auto max-w-[1020px]">
      <SettingsHead />
      <div className="mt-[18px] overflow-hidden rounded-[28px] border border-fg/10 bg-card">
        <div className="px-[22px] py-5">
          <Skeleton className="h-4 w-96 max-w-full !rounded-md" />
        </div>
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className={`flex items-center gap-3 border-t border-fg/10 px-[22px] ${i === 0 ? "py-3" : "py-[13px]"}`}>
            {i > 0 && <Skeleton className="h-[22px] w-[22px] !rounded-md" />}
            <Skeleton className="h-4 w-48 !rounded-md" />
            <span className="ms-auto flex">
              <span className="grid w-[62px] place-items-center sm:w-[120px]">
                <Skeleton className="h-6 w-[42px] !rounded-full" />
              </span>
              <span className="grid w-[62px] place-items-center sm:w-[140px]">
                <Skeleton className="h-6 w-[42px] !rounded-full" />
              </span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* The Store design page (components/StoreDesign.tsx): the head, the wide dark card (its words and button beside the
   drawn designer), and the two buttons under it */
function PageHeadShape() {
  return (
    <>
      <Skeleton className="h-7 w-32 !rounded-full" />
      <Skeleton className="mt-3 h-10 w-80 max-w-full !rounded-md" />
      <Skeleton className="mt-3 h-4 w-96 max-w-full !rounded-md" />
    </>
  );
}
function DesignBody() {
  return (
    <div className="mx-auto max-w-[1280px]">
      <PageHeadShape />
      <Skeleton className="mt-[22px] h-[310px] w-full !rounded-[28px]" />
      <div className="mt-[18px] flex gap-2.5">
        <Skeleton className="h-10 w-28 !rounded-full" />
        <Skeleton className="h-10 w-32 !rounded-full" />
      </div>
    </div>
  );
}
/* The Store link page (components/StoreLink.tsx): the head, then the link card (7 of 12) beside the QR code card (5) */
function LinkBody() {
  return (
    <div className="mx-auto max-w-[1280px]">
      <PageHeadShape />
      <div className="mt-[22px] grid items-start gap-[18px] lg:grid-cols-12">
        <div className="rounded-[18px] border border-fg/10 bg-card p-5 lg:col-span-7">
          <Skeleton className="mb-3 h-5 w-32 !rounded-md" />
          <Skeleton className="h-12 w-full !rounded-[14px]" />
          <Skeleton className="mt-2 h-4 w-48 !rounded-md" />
        </div>
        <div className="rounded-[18px] border border-fg/10 bg-card p-5 lg:col-span-5">
          <Skeleton className="mb-3 h-5 w-40 !rounded-md" />
          <div className="flex gap-[18px]">
            <Skeleton className="h-[250px] w-[190px] flex-none !rounded-[18px]" />
            <div className="flex-1 space-y-3">
              <Skeleton className="h-10 w-full !rounded-md" />
              <Skeleton className="h-8 w-40 !rounded-full" />
              <Skeleton className="h-[38px] w-32 !rounded-full" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const bodies: Record<DashVariant, () => React.JSX.Element> = { home: Home, reports: Reports, table: Table, carts: Carts, split: Split, invoice: Invoice, form: Form, cards: Cards, settings: SettingsBody, notifications: NotificationsBody, design: DesignBody, link: LinkBody };

export function DashSkeleton({ variant, tabs = 1 }: { variant: DashVariant; tabs?: number }) {
  const Body = bodies[variant];
  return (
    <Frame tabs={tabs}>
      <Body />
    </Frame>
  );
}
