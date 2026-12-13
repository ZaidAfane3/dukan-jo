import { Skeleton } from "./Skeleton";

/* Loading placeholders that match the page being opened: the dashboard frame
   (sidebar and header) stays the same, and only the content area changes. */

export type DashVariant = "home" | "reports" | "table" | "split" | "invoice" | "form" | "carts" | "cards" | "abandoned" | "settings" | "notifications" | "design" | "link" | "list" | "notices" | "campaigns";

const card = "rounded-2xl bg-card p-5 shadow-sm ring-1 ring-fg/10";

/* The frame is drawn with the real shell's own pieces (DashboardBar.tsx: .dk-side, .dk-top, .dk-ibtn and the search pill's
   sizes in globals.css), so nothing jumps when the page arrives: the sidebar with the logo, the quick switch (kept, an
   owner's choice), the menu rows and Help / Settings / fold at its foot; the top bar with the breadcrumb at the start and
   the search pill, the support and bell buttons and the account chip at the end. `tabs` is how deep the page sits (the
   breadcrumb has one more step: Dukkan). */
/* menu labels are of different lengths */
const ROW_W = ["w-14", "w-16", "w-20", "w-12", "w-24", "w-16", "w-20"];

function Frame({ tabs = 1, children }: { tabs?: number; children: React.ReactNode }) {
  return (
    <div role="status" aria-label="Loading" className="dash min-h-screen bg-page">
      {/* Sidebar */}
      <aside aria-hidden className="dk-side fixed inset-y-0 start-0 z-40 hidden w-[var(--side-w)] flex-col lg:flex">
        <div className="flex items-center gap-[10px] px-2 pb-[18px] pt-2">
          <Skeleton className="h-8 w-7 !rounded-lg" />
          <Skeleton className="h-5 w-16 !rounded-md" />
        </div>
        <Skeleton className="mb-2 h-[46px] w-full" />
        <div className="space-y-[3px]">
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i} className="flex h-[38px] items-center gap-[10px] px-[10px]">
              <Skeleton className="h-5 w-5 !rounded-md" />
              <Skeleton className={`h-3 !rounded-md ${ROW_W[i % ROW_W.length]}`} />
            </div>
          ))}
        </div>
        <div className="dk-side-foot">
          <Skeleton className="h-[38px] w-full !rounded-[10px]" />
          <Skeleton className="h-[38px] w-full !rounded-[10px]" />
          <div className="mt-2 border-t border-[rgb(var(--dk-line))] pt-3">
            <Skeleton className="h-7 w-7 !rounded-lg" />
          </div>
        </div>
      </aside>

      {/* Top bar */}
      <div className="dk-top sticky top-0 z-[35]">
        <div className="flex min-h-[62px] items-center gap-3 px-5 py-3 md:px-7">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {Array.from({ length: tabs + 1 }, (_, i) => (
              <Skeleton key={i} className={`h-3 !rounded-md ${i ? "w-24" : "w-12"}`} />
            ))}
          </div>
          <Skeleton className="hidden h-10 w-[260px] !rounded-full md:block" />
          <Skeleton className="h-[38px] w-[38px] !rounded-full" />
          <Skeleton className="h-[38px] w-[38px] !rounded-full" />
          <Skeleton className="h-[38px] w-[130px] !rounded-full" />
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

/* the home page's own shape (components/Dashboard.tsx): the setup card, the greeting, then the month summary (its chart,
   its four figures in a row and the goal) with the last hour's visitors and the abandoned carts beside it, and the latest
   orders under it */
function Home() {
  return (
    <>
      <Skeleton className="h-[7.5rem] w-full !rounded-[18px]" />
      <div className="space-y-3">
        <Skeleton className="h-7 w-40 !rounded-full" />
        <Skeleton className="h-9 w-72 !rounded-md" />
        <Skeleton className="h-4 w-56 !rounded-md" />
      </div>
      <div className="grid grid-cols-1 gap-[18px] lg:grid-cols-12">
        <div className={`${card} lg:col-span-8`}>
          <Skeleton className="h-5 w-40 !rounded-md" />
          <div className="mt-5 flex h-[118px] items-end gap-[9px]">
            {[30, 42, 38, 55, 47, 60, 52, 66, 58, 49, 71, 63, 77, 69, 58, 82, 74, 90, 68, 79, 85, 72, 95, 88].map((h, i) => (
              <div key={i} className="flex-1" style={{ height: `${h}%` }}>
                <Skeleton className="h-full w-full !rounded-b-sm !rounded-t" />
              </div>
            ))}
          </div>
          <div className="mt-[18px] grid grid-cols-2 gap-3.5 border-t border-fg/10 pt-4 md:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="flex items-center gap-2">
                <Skeleton className="h-7 w-7 shrink-0" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3 w-16 !rounded-md" />
                  <Skeleton className="h-6 w-24" />
                </div>
              </div>
            ))}
          </div>
          <Skeleton className="mt-6 h-2.5 w-full !rounded-full" />
        </div>
        <div className="grid content-start gap-[18px] lg:col-span-4 lg:row-span-2">
          <div className={card}>
            <Skeleton className="h-3 w-32 !rounded-md" />
            <Skeleton className="mt-2 h-8 w-14" />
            <Skeleton className="mt-4 h-[74px] w-full" />
          </div>
          <div className={card}>
            <Skeleton className="h-5 w-32 !rounded-md" />
            <Skeleton className="mt-4 h-9 w-14" />
            <Skeleton className="mt-3 h-4 w-48 !rounded-md" />
            <Skeleton className="mt-5 h-10 w-32 !rounded-full" />
          </div>
        </div>
        <div className={`${card} lg:col-span-8`}>
          <Skeleton className="h-5 w-36 !rounded-md" />
          <div className="mt-5">
            <Rows n={5} h="h-12" />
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

/* Marketing > Abandoned carts (components/AbandonedCarts.tsx): the heading with the period, the dark card, the cart's
   road, then the box with its tools and the cards */
function Abandoned() {
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-3">
          <Skeleton className="h-7 w-28 !rounded-full" />
          <Skeleton className="h-9 w-80 !rounded-md" />
          <Skeleton className="h-4 w-96 max-w-full !rounded-md" />
        </div>
        <Skeleton className="h-10 w-72 !rounded-full" />
      </div>
      <Skeleton className="h-[210px] w-full !rounded-[18px]" />
      <Skeleton className="h-[132px] w-full !rounded-[22px]" />
      <div className={`${card} space-y-4`}>
        <div className="flex flex-wrap gap-3">
          <Skeleton className="h-10 min-w-[220px] flex-1 !rounded-full" />
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-9 w-24 !rounded-full" />
          ))}
          <Skeleton className="h-9 w-40 !rounded-full" />
          <Skeleton className="h-9 w-24 !rounded-full" />
        </div>
        <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(300px,1fr))]">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-[190px] w-full !rounded-[18px]" />
          ))}
        </div>
      </div>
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

/** A page head (its group pill, title, line and main button) above one card of rows: the info pages' policies and
    pages lists (components/InfoPages.tsx shows it too while it reads the pages) */
export function ListBody({ rows = 3 }: { rows?: number }) {
  return (
    <div aria-busy="true">
      <Skeleton className="h-7 w-36 !rounded-full" />
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-9 w-56 !rounded-md" />
          <Skeleton className="h-4 w-80 max-w-full !rounded-md" />
        </div>
        <Skeleton className="h-10 w-36 !rounded-full" />
      </div>
      <div className="mt-6 rounded-2xl border border-fg/10 bg-card p-2">
        {Array.from({ length: rows }, (_, i) => (
          <Skeleton key={i} className="my-1 h-12 w-full" />
        ))}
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

/* the mock-up's page head: the chip, the big title and its line (PARITY: follow PageHead once it is shared) */
function Head() {
  return (
    <div>
      <Skeleton className="h-7 w-36 !rounded-full" />
      <Skeleton className="mt-3 h-9 w-80 max-w-full !rounded-lg" />
      <Skeleton className="mt-2.5 h-4 w-64 max-w-full !rounded-md" />
    </div>
  );
}

/* Customer notifications: the head, then the four step cards in one row (icon, name, Edit and the switch) */
function Notices() {
  return (
    <>
      <Head />
      <div className="grid gap-[18px] min-[1100px]:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="rounded-[18px] border border-[#ebe4da] bg-white p-5">
            <Skeleton className="h-12 w-12" />
            <Skeleton className="mt-3 h-5 w-32 !rounded-md" />
            <div className="mt-3 flex items-center justify-between">
              <Skeleton className="h-4 w-14 !rounded-md" />
              <Skeleton className="h-[22px] w-[38px] !rounded-full" />
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

/* Campaigns: the head with its button, then the grid of campaign cards (the email's picture, name and three numbers) */
function Campaigns() {
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <Head />
        <Skeleton className="h-11 w-36" />
      </div>
      <div className="grid gap-[18px] min-[1100px]:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="rounded-[18px] border border-[#ebe4da] bg-white p-5">
            <Skeleton className="h-[130px] w-full !rounded-xl" />
            <Skeleton className="mt-4 h-5 w-2/3 !rounded-md" />
            <div className="mt-3 grid grid-cols-3 gap-2">
              {Array.from({ length: 3 }, (_, j) => <Skeleton key={j} className="h-9 w-16 !rounded-md" />)}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}


const bodies: Record<DashVariant, () => React.JSX.Element> = { home: Home, reports: Reports, table: Table, carts: Carts, abandoned: Abandoned, split: Split, invoice: Invoice, form: Form, cards: Cards, settings: SettingsBody, notifications: NotificationsBody, design: DesignBody, link: LinkBody, list: () => <ListBody />, notices: Notices, campaigns: Campaigns };

export function DashSkeleton({ variant, tabs = 1 }: { variant: DashVariant; tabs?: number }) {
  const Body = bodies[variant];
  return (
    <Frame tabs={tabs}>
      <Body />
    </Frame>
  );
}
