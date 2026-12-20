import { Skeleton } from "./Skeleton";

/* The merchant dashboard's loading screens (app/<page>/loading.tsx), one per page: the frame (sidebar and top bar) is the
   same everywhere and drawn with the real shell's own classes (DashboardBar.tsx: .dk-side, .dk-logo, .dk-nav, .dk-subs,
   .dk-side-foot, .dk-top in globals.css), so the menu rows and the bar's buttons sit exactly where the page puts them;
   each page then has its own body in its own <main> (the page's own width and padding), shaped like what it draws first,
   so nothing jumps when the page arrives. Greys only (the .skeleton shimmer, bg-soft, dk-line); no brand colour.
   Sizes in px come from the pages measured at 1440 x 900 (16 Dec 2026). */

export type DashVariant =
  | "home"
  | "onboarding"
  | "orders"
  | "archive"
  | "invoice"
  | "products"
  | "reports"
  | "wallet"
  | "objection"
  | "reminders"
  | "repurchase"
  | "delivery"
  | "themes"
  | "myThemes"
  | "discounts"
  | "support"
  | "campaigns"
  | "notices"
  | "abandoned"
  | "settings"
  | "notifications"
  | "design"
  | "link"
  | "policies"
  | "pages"
  | "fromBastah"
  | "fromBastahPage"
  /* the 2-step cover's plain page (TwoStepPrompt.tsx), for the pages without their own shape there */
  | "form";

/* ------------------------------------------------------------------ the frame */

/* the menu holding the open page starts open (DashboardBar openKey): its place among the 8 rows and its sub-pages */
const GROUPS = { orders: [1, 2], products: [2, 2], marketing: [4, 5], store: [5, 5], pages: [6, 2] } as const;
type Group = keyof typeof GROUPS;
/* the 8 rows: Home, Orders, Products, Wallet, Marketing, Store, Info pages, Reports (the 4 groups have a chevron) */
const NAV_W = ["w-11", "w-12", "w-16", "w-12", "w-16", "w-10", "w-[4.5rem]", "w-14"];
const HAS_SUB = [false, true, true, false, true, true, true, false];
const SUB_W = ["w-28", "w-20", "w-24", "w-32", "w-28"];
/* an empty character keeps each row at the real row's line height (14px x 1.55, 13px x 1.55 for sub-pages) */
const Z = "​";

function NavRow({ w, chev = false }: { w: string; chev?: boolean }) {
  return (
    <div className="dk-nav">
      <Skeleton className="h-5 w-5 shrink-0 !rounded-md" />
      <div className="flex min-w-0 flex-1 items-center">
        {Z}
        <Skeleton className={`h-3 !rounded-md ${w}`} />
      </div>
      {chev && <Skeleton className="h-3.5 w-3.5 shrink-0 !rounded" />}
    </div>
  );
}

function Frame({ main, group, crumb = "w-20", children }: { main: string; group?: Group; crumb?: string; children: React.ReactNode }) {
  const open = group ? GROUPS[group] : null;
  return (
    <div role="status" aria-label="Loading" className="dash min-h-screen bg-page">
      {/* Sidebar: the logo (40px tall in its 4/8/14 padding), the 8 rows 3px apart with the open menu's sub-pages under its
          row, then Help and Settings, a line and the fold button at the foot */}
      <aside aria-hidden className="dk-side fixed inset-y-0 start-0 z-40 hidden w-[var(--side-w)] flex-col lg:flex">
        <div className="dk-logo">
          <Skeleton className="h-10 w-[72px] !rounded-lg" />
        </div>
        <div className="flex flex-1 flex-col gap-[3px] overflow-hidden">
          {NAV_W.map((w, i) => (
            <div key={i}>
              <NavRow w={w} chev={HAS_SUB[i]} />
              {open && open[0] === i && (
                <div className="dk-subs open">
                  <ul>
                    {Array.from({ length: open[1] }, (_, j) => (
                      <li key={j}>
                        <span>
                          {Z}
                          <Skeleton className={`h-2.5 !rounded-md ${SUB_W[j % SUB_W.length]}`} />
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="dk-side-foot">
          <NavRow w="w-12" />
          <NavRow w="w-16" />
          <div className="dk-sf-row">
            <Skeleton className="me-1.5 h-8 w-8 !rounded-[9px]" />
          </div>
        </div>
      </aside>

      {/* Top bar: the trail (Bastah / page) at the start; the search pill, support, bell and the account chip at the end */}
      <div className="dk-top sticky top-0 z-[35]">
        <div className="flex min-h-[62px] items-center gap-x-3 px-5 py-3 md:px-7">
          <Skeleton className="h-[38px] w-[38px] shrink-0 !rounded-full lg:hidden" />
          <div className="flex min-w-0 items-center gap-1.5">
            <Skeleton className="h-3 w-11 !rounded-md" />
            <Skeleton className="h-3 w-1 !rounded-sm" />
            <Skeleton className={`h-3 !rounded-md ${crumb}`} />
          </div>
          <Skeleton className="ms-auto hidden h-[40px] w-[260px] flex-none !rounded-full md:block" />
          <div className="ms-auto flex shrink-0 items-center gap-2.5 md:ms-0">
            <Skeleton className="h-[38px] w-[38px] !rounded-full" />
            <Skeleton className="h-[38px] w-[38px] !rounded-full" />
            <Skeleton className="h-[38px] w-[130px] !rounded-full" />
          </div>
        </div>
      </div>

      <main className={main}>{children}</main>
    </div>
  );
}

/* the pages' own <main> boxes */
const WIDE = "mx-auto max-w-[1720px] px-5 py-8 md:px-10";
const MID = "mx-auto max-w-[1280px] px-5 pb-[60px] pt-[26px] md:px-7";
const NARROW = "mx-auto max-w-[860px] px-5 py-8 md:px-10";
const THEMES = "mx-auto max-w-[1100px] px-5 py-8 md:px-10";

/* ------------------------------------------------------------------ shared pieces */

/** a line of text of height `h` (its line box) with a bar of `bar` in it */
/* Arabic words sit on taller lines than English ones (the Arabic fonts are taller): `ar` is the line's height in Arabic,
   by default 12px more for a title and 6px more for a line of words, as the pages measure */
function Line({ h, ar, w, bar = "h-4", className = "" }: { h: number; ar?: number; w: string; bar?: string; className?: string }) {
  const hAr = ar ?? h + (h >= 36 ? 12 : 6);
  return (
    <div
      className={`flex h-[var(--lh)] items-center rtl:h-[var(--lh-ar)] ${className}`}
      style={{ "--lh": `${h}px`, "--lh-ar": `${hAr}px` } as React.CSSProperties}
    >
      <Skeleton className={`${bar} ${w} max-w-full !rounded-md`} />
    </div>
  );
}

/** the eyebrow chip over a page title (12.5px words in 7/14 padding: 29px) */
const Chip = ({ w = "w-24", className = "" }: { w?: string; className?: string }) => <Skeleton className={`h-[29px] ${w} !rounded-full ${className}`} />;

/** A page head as most pages draw it (PageHead / .ob-head / .dk-phead / .pp-phead): the chip, then 10px under it the title
    (`th` tall) with its line(s) under it, and the page's buttons at the end of the row, on the title's last line */
function Head({
  chip,
  title,
  th = 42,
  tha,
  line,
  lines = 1,
  lh = 23,
  lha,
  end,
  mt = 10,
  mb = 22,
}: {
  chip: string;
  title: string;
  th?: number;
  tha?: number;
  line?: string;
  lines?: number;
  lh?: number;
  lha?: number;
  end?: React.ReactNode;
  mt?: number;
  mb?: number;
}) {
  return (
    <>
      <Chip w={chip} />
      <div className="flex flex-wrap items-end justify-between gap-4" style={{ marginTop: mt, marginBottom: mb }}>
        <div className="min-w-0 max-w-[620px] flex-1">
          <Line h={th} ar={tha} w={title} bar="h-8" />
          {line && (
            /* the words under the title: `lh` tall in English, `lha` in Arabic (often fewer, taller lines) */
            <div
              className="mt-1.5 flex h-[var(--lh)] flex-col justify-around rtl:h-[var(--lh-ar)]"
              style={{ "--lh": `${lh}px`, "--lh-ar": `${lha ?? lh + 6}px` } as React.CSSProperties}
            >
              {Array.from({ length: lines }, (_, i) => (
                <Skeleton key={i} className={`h-3.5 ${i === lines - 1 && lines > 1 ? "w-2/3" : line} max-w-full !rounded-md`} />
              ))}
            </div>
          )}
        </div>
        {end}
      </div>
    </>
  );
}

const Pill = ({ w, h = "h-[40px]", className = "" }: { w: string; h?: string; className?: string }) => <Skeleton className={`${h} ${w} shrink-0 !rounded-full ${className}`} />;

/** a white card with a thin line, as the pages' cards (border dk-line, 18px corners) */
const box = "rounded-[18px] border border-dk-line bg-card";

/* ------------------------------------------------------------------ the pages */

/* Home (components/Dashboard.tsx): the launch ribbon (LaunchRibbon: 26/36/18 padding, its 42px head and the 1328:176
   picture), the date chip with the greeting and the Monthly/Daily switch, then the month summary (8 of 12) with the
   visitors and abandoned carts beside it (4 of 12) and the latest orders under it */
function Home() {
  return (
    <>
      <div className="skeleton rounded-[28px] px-9 pb-[18px] pt-[26px]" aria-hidden>
        <div className="h-[42px]" />
        <div className="mt-[18px] aspect-[1328/176] min-w-[680px]" />
      </div>
      <div>
        <Pill w="w-48" h="h-[33px]" />
        <div className="mb-1 mt-2.5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <Line h={38} w="w-64" bar="h-8" />
            <Line h={23} w="w-60" className="mt-1.5" />
          </div>
          <Pill w="w-[133px]" h="h-[35px]" />
        </div>
      </div>
      <div className="grid grid-cols-1 items-start gap-[18px] lg:grid-cols-12">
        <div className={`${box} !border-fg/10 p-5 lg:col-span-8`}>
          <div className="mb-3.5 flex h-[30px] items-center justify-between">
            <Skeleton className="h-4 w-44 !rounded-md" />
            <Skeleton className="h-[30px] w-24 !rounded-full" />
          </div>
          <div className="flex h-[118px] items-end gap-[9px]">
            {[30, 42, 38, 55, 47, 60, 52, 66, 58, 49, 71, 63, 77, 69, 58, 82, 74, 90, 68, 79, 85, 72, 95, 88].map((h, i) => (
              <div key={i} className="flex-1" style={{ height: `${h}%` }}>
                <Skeleton className="h-full w-full !rounded-b-sm !rounded-t" />
              </div>
            ))}
          </div>
          <div className="mt-[18px] grid h-16 grid-cols-4 gap-3.5 border-t border-fg/10 pt-4">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="flex items-center gap-2">
                <Skeleton className="h-7 w-7 shrink-0" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3 w-16 !rounded-md" />
                  <Skeleton className="h-5 w-20" />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 h-[104px] border-t border-fg/10 pt-4">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="mt-3 h-7 w-[115px] !rounded-full" />
          </div>
          <Line h={23} w="w-28" bar="h-3.5" className="mt-3.5" />
        </div>
        <div className="grid content-start gap-[18px] lg:col-span-4 lg:row-span-2">
          <div className={`${box} !border-fg/10 h-[206px] p-5`}>
            <Skeleton className="h-3 w-32 !rounded-md" />
            <Skeleton className="h-[151px] w-full !rounded-[18px]" />
          </div>
          <div className="h-[224px] rounded-[18px] bg-soft p-5">
            <Line h={23} w="w-32" className="mb-3.5" />
            <Skeleton className="h-[151px] w-full !rounded-[18px]" />
          </div>
        </div>
        <div className={`${box} !border-fg/10 h-[213px] p-5 lg:col-span-8`}>
          <div className="mb-3.5 flex h-[30px] items-center justify-between">
            <Skeleton className="h-4 w-28 !rounded-md" />
            <Skeleton className="h-4 w-24 !rounded-md" />
          </div>
          <Skeleton className="h-[125px] w-full !rounded-[18px]" />
        </div>
      </div>
    </>
  );
}

/* Setup (components/Onboarding.tsx): the title with the 0/6 count, then the six task rows; the task he is on is open
   under its row (its fields beside its preview) */
function Onboarding() {
  return (
    <>
      <div className="flex items-end justify-between gap-4">
        <Line h={30} ar={35} w="w-[30rem]" bar="h-6" />
        <Skeleton className="mb-1 h-5 w-10 !rounded-md" />
      </div>
      <div className="mt-8 space-y-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i}>
            <div className={`flex h-[62px] items-center gap-3.5 border border-dk-line bg-card px-5 ${i ? "rounded-2xl" : "rounded-t-2xl"}`}>
              <Skeleton className="h-6 w-6 shrink-0 !rounded-md" />
              <Skeleton className="h-4 w-40 !rounded-md" />
              <Skeleton className="ms-auto h-6 w-6 shrink-0 !rounded-full" />
              <Skeleton className="h-8 w-8 shrink-0 !rounded-full" />
            </div>
            {i === 0 && (
              <div className="h-[876px] overflow-hidden rounded-b-2xl border border-t-0 border-dk-line bg-card px-7 pt-[19px]">
                <div className="grid gap-8 lg:grid-cols-[1fr_1.15fr]">
                  {/* the drawn store (its header and footer) comes first, the step's fields beside it */}
                  <Skeleton className="h-[560px] w-full !rounded-[22px]" />
                  <div className="space-y-6">
                    {Array.from({ length: 5 }, (_, j) => (
                      <div key={j}>
                        <Skeleton className="mb-2 h-4 w-32 !rounded-md" />
                        <Skeleton className={`${j === 2 ? "h-32" : "h-12"} w-full`} />
                      </div>
                    ))}
                    <Skeleton className="h-11 w-36 !rounded-full" />
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  );
}

/* Orders (components/Orders.tsx): the head with Filter, Select, Board/Table and + Manual order; the board of five status
   columns fitted to the window as the page fits it (100vh minus the head, the archive strip and the page's padding,
   240 to 640 px), each with its status pill and the page's own two loading cards; then the dashed archive strip */
function Orders() {
  return (
    <>
      <Head
        chip="w-[90px]"
        title="w-[26rem]"
        th={38}
        tha={43}
        line="w-[27rem]"
        end={
          <div className="flex flex-wrap items-center gap-2.5">
            <Pill w="w-[92px]" />
            <Pill w="w-[72px]" />
            <Pill w="w-[124px]" h="h-[35px]" />
            <Pill w="w-[123px]" h="h-[38px]" />
          </div>
        }
      />
      <div className="grid grid-cols-5 gap-3.5 pb-1.5">
        {["w-11", "w-28", "w-20", "w-28", "w-[4.5rem]"].map((w, i) => (
          <div key={i} className="h-[clamp(240px,calc(100vh-346px),640px)] overflow-hidden rounded-[18px] bg-soft p-3">
            <div className="-mx-3 -mt-3 mb-2.5 px-4 pb-2.5 pt-3.5">
              <Skeleton className={`h-[22px] ${w} !rounded-[7px]`} />
            </div>
            <Skeleton className="mb-2 h-[86px] w-full !rounded-[14px]" />
            <Skeleton className="mb-2 h-[86px] w-full !rounded-[14px]" />
          </div>
        ))}
      </div>
      <div className="mt-3.5 flex min-h-[75px] items-center gap-4 rounded-[18px] border-2 border-dashed border-divider px-[22px] py-3">
        <Skeleton className="h-[30px] w-[30px] shrink-0" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-20 !rounded-md" />
          <Skeleton className="h-3 w-80 max-w-full !rounded-md" />
        </div>
        <Skeleton className="h-4 w-28 !rounded-md" />
      </div>
    </>
  );
}

/* Orders > Archive (components/OrdersArchive.tsx): the head (its line runs to three lines) with Back to orders, the
   "move delivered orders" row with its choice, then the list box */
function Archive() {
  return (
    <>
      <Head chip="w-[90px]" title="w-40" th={38} tha={38} line="w-[36rem]" lines={3} lh={68} lha={57} end={<Pill w="w-[139px]" h="h-[34px]" />} />
      <div className="flex h-[74px] items-center gap-3.5 rounded-[14px] border border-dk-line bg-card p-3.5">
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-64 !rounded-md" />
          <Skeleton className="h-3 w-80 max-w-full !rounded-md" />
        </div>
        <Skeleton className="h-11 w-[194px] shrink-0" />
      </div>
      <div className={`${box} mt-3.5 h-[209px] space-y-3 p-5`}>
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </div>
    </>
  );
}

/* Orders > Invoices (components/Invoices.tsx): the head with Restore defaults, then the settings cards on 5 of 12 columns
   and the sticky preview (its title, its line and the A4 sheet in a window-high frame) on the other 7 */
function Invoice() {
  return (
    <>
      <Head chip="w-[99px]" title="w-80" tha={59} line="w-[21rem]" end={<Pill w="w-[130px]" />} />
      <div className="grid grid-cols-12 items-start gap-[18px]">
        <div className="col-span-5 grid content-start gap-[18px] max-[1100px]:col-span-12">
          {[534, 623].map((h, i) => (
            <div key={i} className={`${box} !border-fg/10 grid content-start gap-[18px] p-[26px]`} style={{ height: h }}>
              <Skeleton className="h-5 w-44 !rounded-md" />
              {Array.from({ length: i ? 5 : 4 }, (_, j) => (
                <div key={j} className="space-y-2.5">
                  <Skeleton className="h-4 w-36 !rounded-md" />
                  <Skeleton className="h-11 w-full" />
                  {j % 2 === 0 && <Skeleton className="h-11 w-full" />}
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="col-span-7 grid gap-2.5 rounded-[18px] bg-soft p-[19px] max-[1100px]:col-span-12">
          <Line h={24} w="w-24" />
          <Line h={18} w="w-72" bar="h-3" />
          <div className="h-[calc(100vh-190px)] overflow-hidden rounded-[18px] p-[15px]">
            <div className="mx-auto aspect-[210/297] w-full rounded-md border border-dk-line bg-card p-8">
              <div className="flex justify-between">
                <Skeleton className="h-12 w-12" />
                <Skeleton className="h-8 w-40" />
              </div>
              <Skeleton className="mt-10 h-4 w-1/2 !rounded-md" />
              <Skeleton className="mt-3 h-4 w-1/3 !rounded-md" />
              <Skeleton className="mt-10 h-48 w-full" />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

/* Products (components/Products.tsx): the head with Import from Instagram and + New product, then the 370px list card
   (search, its second row, Select all, the rows) beside the dashed "pick a product" panel */
function Products() {
  return (
    <>
      <Head
        chip="w-[107px]"
        title="w-[27rem]"
        th={46}
        tha={46}
        line="w-[27rem]"
        end={
          <div className="flex flex-wrap items-center gap-2">
            <Pill w="w-[215px]" />
            <Pill w="w-[127px]" h="h-[34px]" />
          </div>
        }
      />
      <div className="grid grid-cols-[minmax(0,370px)_minmax(0,1fr)] items-start gap-5">
        <div className={`${box} !border-fg/10 flex h-[436px] flex-col overflow-hidden`}>
          <div className="grid gap-2.5 border-b border-dk-line px-3.5 pb-3 pt-3.5">
            <Skeleton className="h-[42px] w-full !rounded-full" />
            <div className="flex h-[38px] gap-2">
              <Skeleton className="h-full flex-1" />
              <Skeleton className="h-full w-24" />
            </div>
          </div>
          <div className="flex min-h-[49px] items-center gap-2 border-b border-dk-line px-3.5">
            <Skeleton className="h-4 w-20 !rounded-md" />
            <Skeleton className="h-8 w-8 !rounded-full" />
          </div>
          <div className="space-y-3 px-5 py-5">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        </div>
        <div className="grid h-[262px] place-content-center justify-items-center gap-3 rounded-[18px] border border-dashed border-divider px-6 py-16">
          <Skeleton className="h-12 w-12" />
          <Skeleton className="h-4 w-[19rem] max-w-full !rounded-md" />
          <Pill w="w-[127px]" h="h-[34px]" />
        </div>
      </div>
    </>
  );
}

/* Reports (components/Reports.tsx): the head, then its bar of switches and buttons on its own row (kept loose: it wraps,
   so a new control there only adds to it), the four figures in a row, then the charts: 8 + 4 columns, then 7 + 5 */
function Reports() {
  return (
    <>
      <Chip w="w-[100px]" />
      <div className="mb-[22px] mt-2.5">
        <Line h={42} ar={46} w="w-72" bar="h-8" />
        <Line h={23} w="w-80" bar="h-3.5" className="mt-1.5" />
        <div className="mt-[15px] flex min-h-10 flex-wrap items-center gap-2">
          <Pill w="w-[230px]" h="h-[34px]" />
          <Pill w="w-[180px]" h="h-[34px]" />
          <Pill w="w-[140px]" h="h-[34px]" />
          <Pill w="w-[120px]" h="h-[34px]" />
        </div>
      </div>
      <div className="mb-[18px] grid grid-cols-4 gap-3.5">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className={`${box} flex h-[93px] items-center gap-3 p-5`}>
            <Skeleton className="h-9 w-9 shrink-0" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3 w-20 !rounded-md" />
              <Skeleton className="h-6 w-24" />
            </div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-12 gap-[18px]">
        {(
          [
            ["col-span-8", 220],
            ["col-span-4", 220],
            ["col-span-7", 235],
            ["col-span-5", 235],
          ] as const
        ).map(([span, h], i) => (
          <div key={i} className={`${box} ${span} p-5`} style={{ height: h }}>
            <div className="flex items-center justify-between">
              <Skeleton className="h-4 w-32 !rounded-md" />
              {i !== 1 && <Skeleton className="h-6 w-40 !rounded-full" />}
            </div>
            <Skeleton className="mt-5 h-[calc(100%-44px)] w-full !rounded-xl" />
          </div>
        ))}
      </div>
    </>
  );
}

/* Wallet (components/Wallet.tsx, wallet.css): the head with its two round buttons, the month's card (the Bastah card's
   picture and its caption beside the month's sales, its figures and the commission strip), the payment methods (four
   cards), then the payments */
function Wallet() {
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Chip w="w-[89px]" className="mb-3 rtl:h-[38px]" />
          <Line h={42} ar={59} w="w-[26rem]" bar="h-8" />
          <Line h={21} ar={27} w="w-72" bar="h-3.5" className="mt-1.5" />
        </div>
        <div className="mb-1 flex gap-2">
          <Skeleton className="h-8 w-8 !rounded-full" />
          <Skeleton className="h-8 w-8 !rounded-full" />
        </div>
      </div>
      <div className={`${box} p-10`}>
        <div className="grid grid-cols-[260px_minmax(0,1fr)] items-center gap-12">
          <div className="grid justify-items-center gap-4">
            <Skeleton className="h-[164px] w-full !rounded-2xl" />
            <Skeleton className="h-4 w-48 !rounded-md" />
          </div>
          <div className="grid min-w-0 gap-7">
            <div className="flex h-[35px] items-center justify-between gap-4">
              <Skeleton className="h-6 w-56 !rounded-md" />
              <div className="flex items-center gap-3">
                <Pill w="w-[120px]" h="h-[33px]" />
                <Skeleton className="h-8 w-8 !rounded-full" />
              </div>
            </div>
            <div className="grid h-[130px] grid-cols-[1.35fr_1fr_1fr] items-end gap-8">
              {[0, 1, 2].map((i) => (
                <div key={i} className="space-y-2.5">
                  <Skeleton className="h-3.5 w-32 max-w-full !rounded-md" />
                  <Skeleton className={i ? "h-7 w-24" : "h-11 w-40"} />
                  <Skeleton className="h-3 w-36 max-w-full !rounded-md" />
                </div>
              ))}
            </div>
            <div className="grid h-[149px] content-center gap-4 rounded-[18px] bg-soft px-7">
              <Skeleton className="h-4 w-60 !rounded-md" />
              <Skeleton className="h-8 w-32" />
              <Skeleton className="h-3.5 w-56 !rounded-md" />
            </div>
          </div>
        </div>
      </div>
      <div className={`${box} px-[30px] py-7`}>
        <div className="mb-5 h-[46px] space-y-2.5">
          <Skeleton className="h-4 w-36 !rounded-md" />
          <Skeleton className="h-3 w-80 max-w-full !rounded-md" />
        </div>
        <div className="grid grid-cols-4 gap-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className={`${box} h-[210px] px-[22px] pb-5 pt-[22px]`}>
              <div className="flex justify-between">
                <Skeleton className="h-[34px] w-[38px]" />
                <Skeleton className="h-[22px] w-[38px] !rounded-full" />
              </div>
              <Skeleton className="mt-4 h-4 w-28 !rounded-md" />
              <Skeleton className="mt-3 h-3 w-full !rounded-md" />
              <Skeleton className="mt-2 h-3 w-2/3 !rounded-md" />
            </div>
          ))}
        </div>
      </div>
      <div className={`${box} h-[231px] px-[30px] py-7`}>
        <div className="mb-5 h-[46px] space-y-2.5">
          <Skeleton className="h-4 w-24 !rounded-md" />
          <Skeleton className="h-3 w-96 max-w-full !rounded-md" />
        </div>
        <Skeleton className="h-11 w-full" />
        <Skeleton className="mt-3 h-11 w-full" />
      </div>
    </>
  );
}

/* Wallet > Question this commission (components/WalletObjection.tsx): the head with the way back to the Wallet, the
   steps (three numbered circles) in their card, then the first step's card */
function Objection() {
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Chip w="w-[89px]" className="mb-3 rtl:h-[38px]" />
          <Line h={38} w="w-[24rem]" bar="h-8" />
        </div>
        <Skeleton className="mb-1 h-4 w-[69px] !rounded-md" />
      </div>
      <div className={`${box} px-6 pb-[22px] pt-[26px]`}>
        <div className="mx-auto grid max-w-[880px] grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="grid justify-items-center gap-2.5">
              <Skeleton className="h-[46px] w-[46px] !rounded-full" />
              <Skeleton className="h-3 w-12 !rounded-md" />
              <Skeleton className="h-4 w-28 !rounded-md" />
            </div>
          ))}
        </div>
      </div>
      <div className={`${box} grid gap-[22px] px-[30px] py-7`}>
        <Skeleton className="h-6 w-96 max-w-full !rounded-md" />
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
        <Skeleton className="h-28 w-full !rounded-[18px]" />
      </div>
    </>
  );
}

/* Marketing > Automatic reminders and Repurchase reminders (components/Reminders.tsx): the head with + New reminder,
   then one card: the note, the search and the list (empty: its icon, words and button) */
function Reminders({ lines = 1 }: { lines?: number }) {
  return (
    <>
      <Head
        chip="w-[106px]"
        title="w-80"
        tha={59}
        line="w-[30rem]"
        lines={lines}
        lh={lines === 1 ? 23 : 45}
        lha={29}
        end={<Pill w="w-[213px]" h="h-[38px]" />}
      />
      <div className={`${box} p-[18px]`}>
        <Skeleton className="mb-4 h-11 w-full !rounded-xl" />
        <div className="grid h-[300px] content-center justify-items-center gap-3 rounded-[28px] bg-soft px-5">
          <Skeleton className="h-12 w-12" />
          <Skeleton className="h-4 w-36 !rounded-md" />
          <Skeleton className="h-3 w-80 max-w-full !rounded-md" />
          <Skeleton className="h-3 w-56 !rounded-md" />
          <Pill w="w-[213px]" h="h-[38px]" className="mt-2" />
        </div>
      </div>
    </>
  );
}

/* Delivery options (components/Delivery.tsx): one card at the start of a 42rem column: the title and its line, the
   question with its two choices, the pickup choice, then Save */
function Delivery() {
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,42rem)_minmax(0,26rem)]">
      <div className="max-w-2xl space-y-6 rounded-2xl bg-card p-5 shadow-sm ring-1 ring-fg/10 sm:p-7">
        <div>
          <Line h={26} ar={40} w="w-44" bar="h-5" />
          <Line h={19} ar={29} w="w-80" bar="h-3.5" className="mt-1" />
          <Skeleton className="mt-3 h-[38px] w-full" />
        </div>
        <div className="space-y-3">
          <Skeleton className="mb-3 h-4 w-52 !rounded-md" />
          <Skeleton className="h-[68px] w-full !rounded-2xl" />
          <Skeleton className="h-[170px] w-full !rounded-2xl" />
        </div>
        <Skeleton className="h-[68px] w-full !rounded-2xl" />
        <Skeleton className="h-11 w-32" />
      </div>
    </div>
  );
}

/* Theme store (components/ThemeStore.tsx): the head in the 1100px column, then one wide card per theme (the picture on
   one side, the words, the list of what is inside and Buy / Preview on the other) */
function Themes() {
  return (
    <>
      <Chip w="w-[120px]" />
      <div className="mb-[22px] mt-2.5">
        <Line h={38} w="w-[30rem]" bar="h-8" />
        <Line h={22} ar={27} w="w-[26rem]" bar="h-3.5" className="mt-1.5" />
      </div>
      <div className="grid gap-[22px]">
        {[0, 1].map((i) => (
          <div key={i} className="grid h-[558px] gap-[26px] rounded-[28px] border border-dk-line bg-card p-3.5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)]">
            <Skeleton className="h-full w-full !rounded-[18px]" />
            <div className="flex flex-col px-3 pb-3 pt-[18px]">
              <div className="flex gap-2">
                <Pill w="w-28" h="h-[34px]" />
                <Pill w="w-20" h="h-[34px]" />
              </div>
              <Skeleton className="mt-4 h-4 w-72 !rounded-md" />
              <Skeleton className="mt-4 h-3 w-full !rounded-md" />
              <Skeleton className="mt-3 h-3 w-full !rounded-md" />
              <Skeleton className="mt-3 h-3 w-2/3 !rounded-md" />
              <Skeleton className="mt-8 h-3.5 w-28 !rounded-md" />
              <div className="mt-4 grid grid-cols-2 gap-x-[18px] gap-y-3">
                {Array.from({ length: 8 }, (_, j) => (
                  <Skeleton key={j} className="h-3.5 w-4/5 !rounded-md" />
                ))}
              </div>
              <div className="mt-auto flex gap-2.5 pt-[22px]">
                <Pill w="w-32" h="h-11" />
                <Pill w="w-28" h="h-11" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

/* My themes (components/MyThemes.tsx): the head with its save button, the four filter chips, the theme cards (300px and
   up) and the "want more designs" card */
function MyThemes() {
  return (
    <>
      <Chip w="w-[111px]" />
      <div className="mb-[22px] mt-2.5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Line h={38} w="w-72" bar="h-8" />
          <Line h={22} w="w-96" bar="h-3.5" className="mt-1.5" />
        </div>
        <Pill w="w-[239px]" />
      </div>
      <div className="mb-[18px] flex flex-wrap gap-2">
        {["w-[62px]", "w-[121px]", "w-[88px]", "w-[112px]"].map((w) => (
          <Pill key={w} w={w} h="h-[34px]" />
        ))}
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))] gap-[17px]">
        {[0, 1].map((i) => (
          <div key={i} className="flex h-[475px] flex-col rounded-[28px] border border-dk-line bg-card p-3">
            <Skeleton className="h-[230px] w-full !rounded-[18px]" />
            <div className="flex flex-1 flex-col px-2 pt-3.5">
              <Pill w="w-24" h="h-7" />
              <Skeleton className="mt-4 h-3 w-full !rounded-md" />
              <Skeleton className="mt-2 h-3 w-2/3 !rounded-md" />
              <div className="mt-auto flex gap-2 pb-1">
                <Pill w="w-28" />
                <Pill w="w-24" />
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-[18px] flex h-[88px] items-center justify-between gap-4 rounded-[28px] border border-dk-line bg-card px-6">
        <div className="flex items-center gap-3.5">
          <Skeleton className="h-12 w-12" />
          <div className="space-y-2">
            <Skeleton className="h-4 w-40 !rounded-md" />
            <Skeleton className="h-3 w-72 !rounded-md" />
          </div>
        </div>
        <Pill w="w-[154px]" h="h-[38px]" />
      </div>
    </>
  );
}

/* Marketing > Discounts (components/DiscountsPage.tsx): the head (title only), then the discounts box (with none yet:
   its icon, words and Create discount) */
function Discounts() {
  return (
    <>
      <Head chip="w-[105px]" title="w-[22rem]" tha={59} />
      <div className="flex h-[261px] flex-col items-center justify-center gap-2.5 rounded-[28px] bg-soft">
        <Skeleton className="mb-1.5 h-12 w-12" />
        <Skeleton className="h-3.5 w-[22rem] max-w-full !rounded-md" />
        <Skeleton className="mb-2.5 h-3.5 w-60 !rounded-md" />
        <Pill w="w-[135px]" h="h-[38px]" />
      </div>
    </>
  );
}

/* Support (components/Support.tsx): the head with + New ticket, then one card: the reply-time chip and the tickets */
function Support() {
  return (
    <>
      <Head chip="w-[102px]" title="w-48" tha={51} line="w-[25rem]" lh={22} lha={22} end={<Pill w="w-[115px]" />} />
      <div className={`${box} h-[358px] p-[18px]`}>
        <Pill w="w-52" h="h-[23px]" />
        <div className="mt-5 space-y-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      </div>
    </>
  );
}

/* Marketing > Campaigns (components/Campaigns.tsx): the head with + New campaign, the note, the campaign cards (the
   email's picture, name and status, three numbers, the buttons), the three totals and who stopped the emails */
function Campaigns() {
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <Chip w="w-[112px]" />
          <Line h={42} ar={59} w="w-[28rem]" bar="h-8" className="mt-2.5" />
          <Line h={23} w="w-[26rem]" bar="h-3.5" className="mt-1.5" />
        </div>
        <Pill w="w-[129px]" h="h-[38px]" />
      </div>
      <Skeleton className="h-[41px] w-full rtl:h-[47px]" />
      <div className={`${box} overflow-hidden`}>
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className={`flex h-[68.5px] items-center gap-6 px-[18px] ${i ? "border-t border-dk-line" : ""}`}>
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <Skeleton className="h-4 w-40 !rounded-md" />
              <Pill w="w-12" h="h-5" />
            </div>
            <div className="grid w-[166px] shrink-0 grid-cols-3 gap-6">
              {Array.from({ length: 3 }, (_, j) => (
                <div key={j} className="space-y-1.5">
                  <Skeleton className="h-4 w-9 !rounded-md" />
                  <Skeleton className="h-3 w-9 !rounded-md" />
                </div>
              ))}
            </div>
            <Skeleton className="h-[34px] w-[50px] shrink-0 !rounded-lg" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="h-[116px] rounded-2xl bg-card p-5 shadow-sm ring-1 ring-fg/10">
            <Skeleton className="h-3.5 w-28 !rounded-md" />
            <Skeleton className="mt-3 h-8 w-16" />
            <Skeleton className="mt-2.5 h-3 w-36 !rounded-md" />
          </div>
        ))}
      </div>
      <div className="h-[206px] rounded-2xl bg-card p-5 shadow-sm ring-1 ring-fg/10">
        <Skeleton className="h-4 w-60 !rounded-md" />
        <div className="mt-4 flex gap-8">
          {[0, 1].map((i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-3.5 w-24 !rounded-md" />
              <Skeleton className="h-6 w-8" />
            </div>
          ))}
        </div>
        <Skeleton className="mt-5 h-3.5 w-32 !rounded-md" />
        <div className="mt-3 flex gap-2">
          {Array.from({ length: 3 }, (_, i) => (
            <Pill key={i} w="w-28" h="h-[23px]" />
          ))}
        </div>
      </div>
    </>
  );
}

/* Marketing > Customer notifications (components/CustomerEmails.tsx): the head, the five step cards in one row (icon,
   name, Edit and the switch), then what visitors left in the store (its two tabs and its list) */
function Notices() {
  return (
    <>
      <div>
        <Chip w="w-[179px]" />
        <Line h={42} ar={59} w="w-[26rem]" bar="h-8" className="mt-2.5" />
        <Line h={23} w="w-[30rem]" bar="h-3.5" className="mt-1.5" />
      </div>
      <div className="grid gap-[18px] min-[1100px]:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className={`${box} h-[151px] p-5`}>
            <Skeleton className="h-12 w-12" />
            <Skeleton className="mt-4 h-4 w-28 !rounded-md" />
            <div className="mt-3 flex items-center justify-between">
              <Skeleton className="h-3.5 w-12 !rounded-md" />
              <Skeleton className="h-[22px] w-[38px] !rounded-full" />
            </div>
          </div>
        ))}
      </div>
      <div className="h-[560px] rounded-2xl bg-card p-5 shadow-sm ring-1 ring-fg/10">
        <Skeleton className="mb-4 h-4 w-60 !rounded-md" />
        <div className="flex gap-2">
          <Skeleton className="h-[38px] w-24" />
          <Skeleton className="h-[38px] w-44" />
        </div>
        <Skeleton className="mt-5 h-3.5 w-96 max-w-full !rounded-md" />
        <Skeleton className="mt-5 h-[66px] w-full" />
        <Skeleton className="mt-5 h-11 w-full" />
        <div className="mt-4 grid grid-cols-3 gap-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[73px] w-full" />
          ))}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Skeleton className="h-[111px] w-full" />
          <Skeleton className="h-[111px] w-full" />
        </div>
      </div>
    </>
  );
}

/* Marketing > Abandoned carts (components/AbandonedCarts.tsx, carts.css): the head with the period switch, the dark card
   (231px: its figure, words and buttons beside the ring), the cart's road, then the box with its tools and the cards */
function Abandoned() {
  return (
    <>
      <div className="mb-[22px] mt-1 flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-[620px] flex-1">
          <Chip w="w-[109px]" className="mb-3.5" />
          <Line h={42} ar={46} w="w-[27rem]" bar="h-8" />
          <Line h={21} ar={27} w="w-full" bar="h-3.5" className="mt-1.5" />
          <Line h={21} w="w-2/3" bar="h-3.5" className="rtl:hidden" />
        </div>
        <Pill w="w-[304px]" h="h-[42px]" />
      </div>
      {/* the summary card: the dark side (the figure, its words and Automatic reminders) and the cart's road in three
          pictures, each with its number and words under it */}
      <div className="mb-4 flex h-[316px] overflow-hidden rounded-[28px] border border-dk-line bg-card">
        <Skeleton className="h-full w-[400px] shrink-0 !rounded-none" />
        <div className="grid flex-1 grid-cols-3 content-start gap-[30px] px-7 pt-[51px]">
          {[0, 1, 2].map((i) => (
            <div key={i}>
              <Skeleton className="h-[141px] w-full !rounded-[22px]" />
              <div className="mt-[13px] flex h-[58px] gap-2.5">
                <Skeleton className="h-6 w-5 !rounded-md" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-20 !rounded-md" />
                  <Skeleton className="h-3 w-full !rounded-md" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className={`${box} h-[240px] overflow-hidden px-[22px] py-5`}>
        <div className="mb-4 flex flex-wrap gap-2.5">
          <Skeleton className="h-10 min-w-[220px] flex-1 !rounded-full" />
          {Array.from({ length: 4 }, (_, i) => (
            <Pill key={i} w="w-24" />
          ))}
        </div>
        <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(300px,1fr))]">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-[190px] w-full !rounded-[18px]" />
          ))}
        </div>
      </div>
    </>
  );
}

/* The two settings pages (components/Settings.tsx, NotificationPrefs.tsx) in their 860px column: the chip, the title and
   the two tabs, then their own shape: Account details, Password under it and Save; or the events table (its line, its
   head row and the 6 events with 2 switches each) */
function SettingsHead() {
  return (
    <>
      <Chip w="w-[102px]" />
      <Line h={42} ar={51} w="w-80" bar="h-8" className="mb-[22px] mt-2.5" />
      <div className="mb-[18px] flex gap-2">
        <Pill w="w-[131px]" h="h-[34px]" />
        <Pill w="w-[172px]" h="h-[34px]" />
      </div>
    </>
  );
}
const setCard = "rounded-[28px] border border-fg/10 bg-card p-6";
/* a field: its 20px label, 7px, then the 46px box */
function SetField() {
  return (
    <div className="grid gap-[7px]">
      <Line h={20} w="w-24" bar="h-3.5" />
      <Skeleton className="h-[46px] w-full" />
    </div>
  );
}
const SetPair = () => (
  <div className="grid gap-3.5 sm:grid-cols-2">
    <SetField />
    <SetField />
  </div>
);
function Settings() {
  return (
    <>
      <SettingsHead />
      <div className="grid gap-[18px]">
        <div className={setCard}>
          <Line h={26} w="w-40" bar="h-5" className="mb-5" />
          <div className="grid gap-[15px]">
            <SetField />
            {/* the phone and email, and the 15px line that opens under them */}
            <div>
              <SetPair />
              <div className="h-[15px]" />
            </div>
            <SetPair />
            <SetPair />
          </div>
        </div>
        <div className={setCard}>
          <Line h={26} w="w-32" bar="h-5" className="mb-5" />
          <div className="grid gap-[14.5px]">
            <SetField />
            <SetField />
            <SetField />
            <Skeleton className="h-11 w-full !rounded-[14px]" />
          </div>
        </div>
      </div>
      <div className="mt-[18px] flex justify-end">
        <Skeleton className="h-[41px] w-[132px] !rounded-full" />
      </div>
    </>
  );
}
function Notifications() {
  const cols = (
    <span className="flex">
      <span className="grid w-[62px] place-items-center sm:w-[120px]">
        <Skeleton className="h-6 w-[42px] !rounded-full" />
      </span>
      <span className="grid w-[62px] place-items-center sm:w-[140px]">
        <Skeleton className="h-6 w-[42px] !rounded-full" />
      </span>
    </span>
  );
  return (
    <>
      <SettingsHead />
      <div className="overflow-hidden rounded-[28px] border border-fg/10 bg-card">
        <div className="flex h-[57px] items-center px-[22px]">
          <Skeleton className="h-3.5 w-96 max-w-full !rounded-md" />
        </div>
        <div className="flex h-[58px] items-center gap-1.5 border-t border-fg/10 bg-soft/60 px-[22px]">
          <Skeleton className="h-4 w-32 !rounded-md" />
          <span className="ms-auto">{cols}</span>
        </div>
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex h-[49.5px] items-center gap-3 border-t border-fg/10 px-[22px]">
            <Skeleton className="h-[22px] w-[22px] !rounded-md" />
            <Skeleton className="h-3.5 w-48 !rounded-md" />
            <span className="ms-auto">{cols}</span>
          </div>
        ))}
      </div>
    </>
  );
}

/* the head of the store pages (StoreDesign.tsx, StoreLink.tsx): the chip, the 44px title and its line */
function StoreHead({ chip }: { chip: string }) {
  return (
    <>
      <Chip w={chip} />
      <div className="mb-[22px] mt-2.5">
        <Line h={44} ar={59} w="w-[28rem]" bar="h-8" />
        <Line h={23} w="w-96" bar="h-3.5" className="mt-1.5" />
      </div>
    </>
  );
}
/* Store design (components/StoreDesign.tsx): the head, the wide dark card (its words and button beside the drawn
   designer), and the two buttons under it */
function Design() {
  return (
    <>
      <StoreHead chip="w-[120px]" />
      <Skeleton className="h-[310px] w-full !rounded-[28px]" />
      <div className="mt-[18px] flex gap-2.5">
        <Pill w="w-[103px]" />
        <Pill w="w-[113px]" />
      </div>
    </>
  );
}
/* Store link (components/StoreLink.tsx): the head, the link card across the page (as the page draws it first, before it
   knows the link: the QR card joins beside it only then), and the own-domain card under it (CustomDomainCard.tsx) */
function StoreLinkBody() {
  return (
    <>
      <StoreHead chip="w-[103px]" />
      <div className="grid content-start gap-[18px]">
        <div className={`${box} h-[147px] p-5`}>
          <Skeleton className="mb-3 h-4 w-32 !rounded-md" />
          <Skeleton className="h-[74px] w-full !rounded-[14px]" />
        </div>
        <div className={`${box} h-[240px] p-5`}>
          <div className="flex items-start gap-3">
            <Skeleton className="h-11 w-11 shrink-0" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-48 !rounded-md" />
              <Skeleton className="h-3 w-96 max-w-full !rounded-md" />
            </div>
          </div>
          <Skeleton className="mt-6 h-12 w-full" />
          <Skeleton className="mt-3 h-12 w-full" />
        </div>
      </div>
    </>
  );
}

/* Info pages, Policies and Pages (components/InfoPages.tsx): the head with its + button, then the policies' rows with the
   note under them, or the pages' box with its search and filter */
function InfoHead({ th, button }: { th: number; button: string }) {
  return (
    <>
      <Chip w="w-[109px]" />
      <div className="mb-[22px] mt-2.5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Line h={42} ar={52} w="w-80" bar="h-8" />
          <Line h={th - 48} ar={29} w="w-[30rem]" bar="h-3.5" className="mt-1.5" />
        </div>
        <Pill w={button} h="h-[38px]" />
      </div>
    </>
  );
}
function Policies() {
  return (
    <>
      <InfoHead th={89} button="w-[106px]" />
      <div className="mt-3.5 rounded-2xl border border-dk-line bg-card py-1">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="flex h-14 items-center gap-3 px-5">
            <Skeleton className="h-8 w-8 shrink-0" />
            <Skeleton className="h-4 w-44 !rounded-md" />
            <Skeleton className="ms-auto h-6 w-16 !rounded-full" />
          </div>
        ))}
      </div>
      <Skeleton className="mx-1 mt-2.5 h-3 w-[36rem] max-w-full !rounded-md" />
    </>
  );
}
function Pages() {
  return (
    <>
      <InfoHead th={67} button="w-[100px]" />
      <div className="overflow-hidden rounded-[18px] border border-dk-line bg-card">
        <div className="flex gap-2 border-b border-dk-line p-3">
          <Skeleton className="h-[38px] flex-1" />
          <Skeleton className="h-[38px] w-[119px]" />
        </div>
        <div className="grid h-[141px] content-center justify-items-center gap-2.5 px-5">
          <Skeleton className="h-4 w-28 !rounded-md" />
          <Skeleton className="h-3 w-80 max-w-full !rounded-md" />
        </div>
      </div>
    </>
  );
}

/* From Bastah (components/FromBastah.tsx): the head in the 860px column, then the list of guides and news (cards of the
   page's own loading height: their date chips, title and summary) */
function FromBastah() {
  return (
    <>
      <div className="-mb-6">
        <Chip w="w-[129px]" />
        <div className="mb-[22px] mt-2.5">
          <Line h={42} ar={51} w="w-72" bar="h-8" />
          <Line h={22} ar={22} w="w-96" bar="h-3.5" className="mt-1.5" />
        </div>
      </div>
      <div className="space-y-3">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="h-24 rounded-2xl bg-card p-5 shadow-sm ring-1 ring-fg/10">
            <Skeleton className="h-3 w-24 !rounded-md" />
            <Skeleton className="mt-3 h-4 w-2/3 !rounded-md" />
            <Skeleton className="mt-2.5 h-3 w-5/6 !rounded-md" />
          </div>
        ))}
      </div>
    </>
  );
}
/* one of Bastah's pages opened (FromDukkanPage): the way back, then the article */
function FromBastahPage() {
  return (
    <>
      <Skeleton className="h-4 w-16 !rounded-md" />
      <div className="rounded-2xl bg-card p-6 shadow-sm ring-1 ring-fg/10 md:p-8">
        <Skeleton className="h-3 w-24 !rounded-md" />
        <Skeleton className="mt-3 h-7 w-2/3" />
        <Skeleton className="mt-3 h-4 w-5/6 !rounded-md" />
        <div className="mt-6 space-y-3">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className={`h-3.5 !rounded-md ${i === 4 ? "w-1/2" : "w-full"}`} />
          ))}
        </div>
      </div>
    </>
  );
}

/* the 2-step cover's plain page (TwoStepPrompt.tsx): a card of fields */
function Form() {
  return (
    <div className="max-w-2xl space-y-5 rounded-2xl bg-card p-7 shadow-sm ring-1 ring-fg/10">
      <Skeleton className="h-6 w-40 !rounded-md" />
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i}>
          <Skeleton className="mb-2 h-4 w-28 !rounded-md" />
          <Skeleton className="h-12 w-full" />
        </div>
      ))}
      <Skeleton className="h-11 w-32" />
    </div>
  );
}

/* each page: its body, its <main> (the page's own classes), the menu its sidebar has open and its name's width in the
   top bar's trail */
const PAGES: Record<DashVariant, { body: () => React.JSX.Element; main: string; group?: Group; crumb?: string }> = {
  home: { body: Home, main: `${WIDE} space-y-6`, crumb: "w-10" },
  onboarding: { body: Onboarding, main: "mx-auto max-w-[1720px] px-5 py-10 md:px-10" },
  orders: { body: Orders, main: WIDE, group: "orders", crumb: "w-24" },
  archive: { body: Archive, main: WIDE, group: "orders", crumb: "w-14" },
  invoice: { body: Invoice, main: WIDE, group: "orders", crumb: "w-32" },
  products: { body: Products, main: WIDE, group: "products", crumb: "w-16" },
  reports: { body: Reports, main: WIDE, crumb: "w-14" },
  wallet: { body: Wallet, main: `${WIDE} space-y-7`, crumb: "w-12" },
  objection: { body: Objection, main: `${WIDE} space-y-6`, crumb: "w-12" },
  reminders: { body: () => <Reminders />, main: WIDE, group: "marketing", crumb: "w-28" },
  repurchase: { body: () => <Reminders lines={2} />, main: WIDE, group: "marketing", crumb: "w-36" },
  delivery: { body: Delivery, main: `${WIDE} space-y-5`, group: "store", crumb: "w-28" },
  themes: { body: Themes, main: THEMES, group: "store", crumb: "w-24" },
  myThemes: { body: MyThemes, main: THEMES, group: "store", crumb: "w-20" },
  discounts: { body: Discounts, main: WIDE, group: "marketing", crumb: "w-16" },
  support: { body: Support, main: WIDE, crumb: "w-16" },
  campaigns: { body: Campaigns, main: `${WIDE} space-y-5`, group: "marketing", crumb: "w-20" },
  notices: { body: Notices, main: `${WIDE} space-y-5`, group: "marketing", crumb: "w-36" },
  abandoned: { body: Abandoned, main: WIDE, group: "marketing", crumb: "w-28" },
  settings: { body: Settings, main: NARROW, crumb: "w-28" },
  notifications: { body: Notifications, main: NARROW, crumb: "w-40" },
  design: { body: Design, main: MID, group: "store", crumb: "w-24" },
  link: { body: StoreLinkBody, main: MID, group: "store", crumb: "w-20" },
  policies: { body: Policies, main: MID, group: "pages", crumb: "w-16" },
  pages: { body: Pages, main: MID, group: "pages", crumb: "w-12" },
  fromBastah: { body: FromBastah, main: `${NARROW} space-y-6`, crumb: "w-24" },
  fromBastahPage: { body: FromBastahPage, main: `${NARROW} space-y-6`, crumb: "w-24" },
  form: { body: Form, main: `${WIDE} space-y-5` },
};

/** The loading screen of a dashboard page: the shared frame with the page's own body. `tabs` is no longer used (the top
    bar draws a trail, not tabs); kept so older callers still build. */
export function DashSkeleton({ variant }: { variant: DashVariant; tabs?: number }) {
  const p = PAGES[variant];
  const Body = p.body;
  return (
    <Frame main={p.main} group={p.group} crumb={p.crumb}>
      <Body />
    </Frame>
  );
}
