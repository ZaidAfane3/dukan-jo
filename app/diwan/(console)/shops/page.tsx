"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Select, statusOptions, storeLink } from "@/components/diwan/shopBits";
import { Accent, Btn, card, chip, downloadCsv, Empty, field, Loaded, PageHead, send, LoadMore, useFmt, useMore, useT } from "@/components/diwan/ui";
import { tell } from "@/components/diwan/dialogs";
import { cutNote } from "@/components/diwan/exportCut";
import { PLAN_STATES, type FreeStart, type PlanId } from "@/components/plans";
import { PLAN_STATE_WORDS, PlanCell } from "@/components/diwan/planBits";
import { StoresTable } from "@/components/diwan/overviewBits";
import { askOwnPassword, passwordAgainWords } from "@/components/diwan/passwordAgain";
import { ShopsSkeleton } from "@/components/diwan/skeletons";
import { FilterBar } from "@/components/diwan/Filters";
import { oneOf, typedText, useListScroll, useListState } from "@/components/diwan/useListState";
import { storeToday } from "@/components/jordanTime";
import { SEARCH_BOX_MAX } from "@/components/limits";

type Row = {
  id: string;
  name: string;
  slug: string | null;
  /* the store number (server/storeNumber.ts): what the merchant writes in his transfer note */
  store_number: number | null;
  owner: string;
  /* only in the export's rows (behind the password), never in the list's */
  email?: string;
  phone?: string;
  status: string;
  setup_done: number;
  published: boolean;
  /* opened to customers at least once: what the list's «منشور» filter and the export's "published" mean (server/shops.ts) */
  opened: boolean;
  paused: boolean;
  ship_mode: string;
  product_count: number;
  /* through the store page (counted by the server) and added by the merchant himself (server/shops.ts STORE_PAGE_SQL) */
  store_orders: number;
  store_sales: string;
  hand_orders: number;
  hand_sales: string;
  last_seen_at: string | null;
  created_at: string;
  theme_id: string | null;
  theme_name: { en?: string; ar?: string } | null;
  /* its plan (null: none given, the free start), its last paid day and whether that has passed */
  plan: PlanId | null;
  plan_paid_until: string | null;
  overdue: boolean;
  /* where it is on the free start (components/plans.ts freeStart), null once it has a plan; not in the export's rows */
  free?: FreeStart | null;
};
type List = { rows: Row[]; total: number; page: number; pages: number; canExport: boolean };

type FilterKey = "status" | "setup" | "published" | "ship" | "plan" | "sort";
type Filters = Record<FilterKey, string>;
/* the search, filters and sort, kept in the address so Back from a store brings the list back as it was */
const LIST = {
  q: typedText(100),
  status: oneOf(["", "open", "ready", "paused", "suspended"]),
  setup: oneOf(["", "done", "partial", "none"]),
  published: oneOf(["", "yes", "no"]),
  ship: oneOf(["", "yes", "no"]),
  plan: oneOf(["", ...PLAN_STATES]),
  sort: oneOf(["newest", "seen", "name", "products", "orders", "sales"]),
};

/* Every shop, searched and filtered by the server (the redesign mock-up's Stores, html:1319): the heading, the status
   chips, then the mock-up's table (store, contact, theme, status, steps). The app's own figures (products, orders, sales,
   dates) stay as columns after those five, and the search, filters, sort, CSV and Load more stay as they were. A click
   anywhere on a row opens the store's page. */
export default function ShopsPage() {
  const t = useT();
  const f = useFmt();
  const router = useRouter();
  const [list, setList] = useListState(LIST);
  const typed = list.q;
  const setTyped = (q: string) => setList({ q });
  const [q, setQ] = useState(typed.trim());
  const filters: Filters = { status: list.status, setup: list.setup, published: list.published, ship: list.ship, plan: list.plan, sort: list.sort };
  const [exporting, setExporting] = useState(false);

  /* the search runs a moment after typing stops */
  useEffect(() => {
    const h = setTimeout(() => {
      setQ(typed.trim());
    }, 350);
    return () => clearTimeout(h);
  }, [typed]);

  const params = new URLSearchParams({ ...(q ? { q } : {}), ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) });
  const s = useMore<List>(`/api/diwan/shops?${params}`, (d, n) => (n < d.pages ? `page=${n + 1}` : null));
  useListScroll(s);
  const setFilter = (k: keyof Filters) => (v: string) => setList({ [k]: v });

  /* the file holds every merchant's contacts: the staff member's own password first (server/staffConfirm.ts passwordAgain) */
  const exportCsv = async () => {
    const myPassword = await askOwnPassword(t, {
      title: t("Export the store list", "تصدير قائمة المتاجر"),
      body: t("The file holds the merchants' names, emails and mobiles. Type your own password to confirm.", "يحوي الملف أسماء التجار وبريدهم وجوالاتهم. اكتب كلمة مرورك للتأكيد."),
      confirm: t("Export", "تصدير"),
    });
    if (myPassword === null) return;
    setExporting(true);
    const r = await send(`/api/diwan/shops/export?${params}`, "POST", { myPassword });
    const j = r.data;
    setExporting(false);
    if (!r.ok || !j?.rows) {
      if (r.status !== 401) await tell({ title: t("Not exported", "لم يتم التصدير"), body: passwordAgainWords(t, j, { exporting: true }) ?? t("That did not work. Try again.", "لم ينجح ذلك. حاول مجددًا.") });
      return;
    }
    downloadCsv(`bastah-stores-${storeToday()}.csv`, [
      ["id", "store number", "store", "link", "owner", "email", "phone", "status", "plan", "paid until", "setup", "published", "bastah ship", "products", "store page orders", "store page sales JOD", "orders added by merchant", "sales added by merchant JOD", "last seen", "signed up"],
      ...(j.rows as Row[]).map((r) => [
        r.id,
        r.store_number ?? "",
        r.name,
        storeLink(r.slug),
        r.owner,
        r.email,
        r.phone,
        r.status,
        r.plan ?? "free start",
        r.plan_paid_until ?? "",
        `${r.setup_done}/6`,
        r.opened ? "yes" : "no",
        r.ship_mode === "seen" ? "yes" : "no",
        r.product_count,
        r.store_orders,
        r.store_sales,
        r.hand_orders,
        r.hand_sales,
        r.last_seen_at ?? "",
        r.created_at,
      ]),
    ]);
    const cut = cutNote(t, j.rows.length, j.total);
    if (cut) await tell(cut);
  };

  const all = t("All", "الكل");
  /* no store has signed up at all (not "none match"): the chips, the search, the filters and the sort hide until there
     is one (owner, 16 Dec 2026: nothing to filter, only the empty state) */
  const nothingAtAll = !!s.data && s.data.total === 0 && !q && !typed && !Object.entries(filters).some(([k, v]) => k !== "sort" && v);
  return (
    <>
      <PageHead
        title={t("Stores", "المتاجر")}
        headline={
          <>
            {t("Every ", "كل ")}
            <Accent>{t("store", "متجر")}</Accent>
            {t(" in one place", " في مكان واحد")}
          </>
        }
        sub={t("Click a store to see its history and notes.", "انقر على متجر لترى سجله وملاحظاته.")}
        actions={
          s.data?.canExport ? (
            <Btn kind="ghost" onClick={exportCsv} disabled={exporting || !s.data.total}>
              {exporting ? t("Preparing…", "جارٍ التجهيز…") : t("Export CSV", "تصدير CSV")}
            </Btn>
          ) : undefined
        }
      />

      {/* the status chips (html:1319). The states stay the app's three (open, under maintenance, suspended): the mock-up's
          «مباشر / بانتظار الإثبات / قيد التجهيز / متوقف» mix publishing and setup, which waits for the owner's decision.
          They set the same status filter as the list in «التصفية». */}
      {/* PARITY: use <Pill> (the gliding pill, wip/pill-nav.js) once build-shared-2026-12-13 has it */}
      {!nothingAtAll && (
      <>
      <div role="group" aria-label={t("Status", "الحالة")} className="mb-3.5 flex flex-wrap gap-2">
        {[{ value: "", label: all }, ...statusOptions(t)].map((o) => (
          <button key={o.value || "all"} type="button" aria-pressed={filters.status === o.value} onClick={() => setFilter("status")(o.value)} className={chip(filters.status === o.value)}>
            {o.label}
          </button>
        ))}
      </div>

      <FilterBar
        className="mb-4"
        count={(["status", "setup", "published", "ship", "plan"] as const).filter((k) => filters[k]).length}
        onClear={() => {
          setList({ status: "", setup: "", published: "", ship: "", plan: "" });
        }}
        search={
          <input
            type="search"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            maxLength={SEARCH_BOX_MAX}
            placeholder={t("Store name, link or number, owner's name, or the full email or mobile", "اسم المتجر أو رابطه أو رقمه، اسم المالك، أو البريد أو الجوال كاملًا")}
            aria-label={t("Search stores", "البحث في المتاجر")}
            className={field}
          />
        }
      >
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        <Select label={t("Status", "الحالة")} value={filters.status} onChange={setFilter("status")} options={[{ value: "", label: `${t("Status", "الحالة")}: ${all}` }, ...statusOptions(t)]} />
        <Select
          label={t("Setup", "الإعداد")}
          value={filters.setup}
          onChange={setFilter("setup")}
          options={[
            { value: "", label: `${t("Setup", "الإعداد")}: ${all}` },
            { value: "done", label: t("Setup finished (6/6)", "اكتمل الإعداد (6/6)") },
            { value: "partial", label: t("Setup started", "بدأ الإعداد") },
            { value: "none", label: t("Setup not started", "لم يبدأ الإعداد") },
          ]}
        />
        <Select
          label={t("Published", "منشور")}
          value={filters.published}
          onChange={setFilter("published")}
          options={[
            { value: "", label: `${t("Published", "النشر")}: ${all}` },
            { value: "yes", label: t("Published", "منشور") },
            { value: "no", label: t("Not published", "غير منشور") },
          ]}
        />
        <Select
          label={t("Bastah Ship", "شحن بسطة")}
          value={filters.ship}
          onChange={setFilter("ship")}
          options={[
            { value: "", label: `${t("Bastah Ship", "شحن بسطة")}: ${all}` },
            { value: "yes", label: t("Uses Bastah Ship", "يستخدم شحن بسطة") },
            { value: "no", label: t("Own delivery", "توصيل خاص") },
          ]}
        />
        <Select
          label={t("Plan", "الباقة")}
          value={filters.plan}
          onChange={setFilter("plan")}
          options={[
            { value: "", label: `${t("Plan", "الباقة")}: ${all}` },
            ...PLAN_STATES.map((x) => ({ value: x, label: t(PLAN_STATE_WORDS[x].en, PLAN_STATE_WORDS[x].ar) })),
          ]}
        />
      </div>
      </FilterBar>
      <div className="mb-4 flex items-center gap-2 text-sm">
        <span className="text-muted">{t("Sort by", "الترتيب حسب")}</span>
        <Select
          label={t("Sort by", "الترتيب حسب")}
          value={filters.sort}
          onChange={setFilter("sort")}
          options={[
            { value: "newest", label: t("Newest", "الأحدث") },
            { value: "seen", label: t("Last seen", "آخر ظهور") },
            { value: "name", label: t("Name", "الاسم") },
            { value: "products", label: t("Products", "المنتجات") },
            { value: "orders", label: t("Orders through the store page", "الطلبات عبر صفحة المتجر") },
            { value: "sales", label: t("Sales through the store page", "المبيعات عبر صفحة المتجر") },
          ]}
        />
      </div>
      </>
      )}

      <Loaded s={s} skeleton={<ShopsSkeleton />}>
        {(d) => (
          <>
            {/* how many match, the line the heading had before (the mock-up's heading has its own line now) */}
            <p className="mb-2 text-[12.5px] text-dk-muted">
              {f.count(d.total, ["store matches", "stores match"], { one: "متجر واحد مطابق", two: "متجران مطابقان", few: "متاجر مطابقة", many: "متجرًا مطابقًا" })}
            </p>
            <div className={d.rows.length ? card : undefined}>
              {d.rows.length ? (
                <StoresTable
                  rows={d.rows}
                  onOpen={(id) => router.push(`/diwan/shops/${id}`)}
                  more={{
                    head: [t("Plan", "الباقة"), t("Products", "المنتجات"), t("Orders (store page / added)", "الطلبات (صفحة المتجر / مضافة)"), t("Sales (store page / added)", "المبيعات (صفحة المتجر / مضافة)"), t("Dates", "التواريخ")],
                    cells: (r) => [
                      <PlanCell key="plan" plan={r.plan} free={r.free ?? null} paidUntil={r.plan_paid_until} overdue={r.overdue} />,
                      f.num(r.product_count),
                      /* through the store page, and under it what the merchant added himself */
                      <>
                        {f.num(r.store_orders)}
                        <p className="mt-0.5 text-xs text-dk-muted">
                          {t("Added", "مضافة")} {f.num(r.hand_orders)}
                        </p>
                      </>,
                      <>
                        {f.jod(r.store_sales)}
                        <p className="mt-0.5 text-xs text-dk-muted">
                          {t("Added", "مضافة")} {f.jod(r.hand_sales)}
                        </p>
                      </>,
                      <span className="text-xs">
                        <span className="block">
                          <span className="text-dk-muted">{t("Seen", "ظهر")}</span> {f.ago(r.last_seen_at)}
                        </span>
                        <span className="mt-0.5 block">
                          <span className="text-dk-muted">{t("Joined", "سجّل")}</span> {f.date(r.created_at)}
                        </span>
                      </span>,
                    ],
                  }}
                />
              ) : (
                <Empty
                  title={
                    q || Object.entries(filters).some(([k, v]) => k !== "sort" && v)
                      ? q
                        ? t(
                            "No stores found. You can search by store name, link, the owner's name (full words), the full email, or the full mobile number.",
                            "لا توجد متاجر. يمكنك البحث باسم المتجر أو الرابط أو اسم المالك (كلمات كاملة) أو البريد الإلكتروني كاملًا أو رقم الجوال كاملًا.",
                          )
                        : t("No stores match these filters.", "لا توجد متاجر مطابقة لهذه الفلاتر.")
                      : t("No stores have signed up yet.", "لم يسجّل أي متجر بعد.")
                  }
                />
              )}
            </div>
            <LoadMore s={s} total={d.total} />
          </>
        )}
      </Loaded>
    </>
  );
}
