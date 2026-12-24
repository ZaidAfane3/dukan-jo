"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { PLAN_STATES, type FreeStart, type PlanId, type PlanState, type Renewal } from "@/components/plans";
import { PLAN_STATE_WORDS, timeLeftText } from "@/components/diwan/planBits";
import { ShopAndOwner } from "@/components/diwan/shopBits";
import { PlansSkeleton } from "@/components/diwan/skeletons";
import { Accent, Badge, chip, DataTable, ListBar, Loaded, LoadMore, PageHead, td, useFmt, useMore, useT, type Tone } from "@/components/diwan/ui";
import { oneOf, useListScroll, useListState } from "@/components/diwan/useListState";
import { SEARCH_BOX_MAX } from "@/components/limits";

/* The stores by plan (owner, 22 Dec 2026): on the free start, in their days to choose a plan, with their orders paused,
   on each plan, and near or past their paid-until date (server/freeStart.ts, server/planRenewals.ts, components/plans.ts). A row opens the store's page,
   where its plan is given or changed, a payment recorded and its plan history shown. The plans' prices, limits and
   features are changed in one place only, the platform settings, linked at the top. No counts beside the tabs (owner). */

type Row = { id: string; name: string; owner: string; plan: PlanId | null; state: Exclude<PlanState, "overdue" | "ending">; free: FreeStart | null; renewal: Renewal | null; paidUntil: string | null; overdue: boolean };
type Data = { rows: Row[]; total: number; page: number; pages: number };

const LIST = { state: oneOf(["", ...PLAN_STATES]) };
const TONE: Record<Row["state"], Tone> = { free: "grey", choosing: "amber", paused: "red", basic: "primary", growth: "primary", pro: "primary" };

export default function PlansPage() {
  const t = useT();
  const f = useFmt();
  const [list, setList] = useListState(LIST);
  const [q, setQ] = useState("");
  const url = useMemo(() => {
    const p = new URLSearchParams();
    if (list.state) p.set("state", list.state);
    if (q.trim()) p.set("q", q.trim());
    return `/api/diwan/plans?${p}`;
  }, [list.state, q]);
  const s = useMore<Data>(url, (d, n) => (n < d.pages ? `page=${n + 1}` : null));
  useListScroll(s);

  return (
    <div>
      <PageHead
        title={t("Plans", "الباقات")}
        headline={
          <>
            {t("Each store's ", "باقة ")}
            <Accent>{t("plan", "كل متجر")}</Accent>
          </>
        }
        sub={t("Open a store to give or change its plan.", "افتح المتجر لتعطيه باقة أو تغيّرها.")}
        actions={
          <Link href="/diwan/settings#plans" className="dk-btn dk-btn--ghost">
            {t("Prices, limits and features", "الأسعار والحدود والمزايا")}
          </Link>
        }
      />
      <ListBar
        tabs={["" as const, ...PLAN_STATES].map((x) => (
          <button key={x || "all"} type="button" aria-pressed={list.state === x} onClick={() => setList({ state: x })} className={chip(list.state === x)}>
            {x ? t(PLAN_STATE_WORDS[x].en, PLAN_STATE_WORDS[x].ar) : t("All", "الكل")}
          </button>
        ))}
        filters={
          <input
            type="search"
            maxLength={SEARCH_BOX_MAX}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("Store or its number", "المتجر أو رقمه")}
            aria-label={t("Search stores", "البحث في المتاجر")}
            className="w-full rounded-xl border border-control bg-white px-3 py-2 text-sm sm:w-56"
          />
        }
      />
      <Loaded s={s} skeleton={<PlansSkeleton />}>
        {(d) => (
          <>
            <DataTable
              head={[t("Store", "المتجر"), t("Plan", "الباقة"), t("Free orders used", "الطلبات المجانية المستخدمة"), t("Time to choose", "المدة لاختيار باقة"), t("Paid until", "مدفوعة حتى")]}
              empty={d.rows.length === 0 && t("No stores here.", "لا توجد متاجر هنا.")}
            >
              {d.rows.map((r) => (
                <tr key={r.id}>
                  <td className={td}>
                    <ShopAndOwner id={r.id} shop={r.name} owner={r.owner} truncate className="max-w-[16rem]" />
                  </td>
                  <td className={td}>
                    <Badge tone={TONE[r.state]}>{t(PLAN_STATE_WORDS[r.state].en, PLAN_STATE_WORDS[r.state].ar)}</Badge>
                  </td>
                  <td className={`${td} tabular-nums`}>{r.free ? t(`${f.num(r.free.used)} of ${f.num(r.free.total)}`, `${f.num(r.free.used)} من ${f.num(r.free.total)}`) : ""}</td>
                  <td className={td}>
                    {r.free?.done && (
                      <>
                        {r.free.paused ? t("Ended", "انتهت") : timeLeftText(t, r.free.endsAt)}
                        {r.free.endsAt && <p className="mt-0.5 text-xs text-muted">{f.dateTime(r.free.endsAt)}</p>}
                      </>
                    )}
                  </td>
                  <td className={td}>
                    {r.paidUntil && <span className={r.overdue ? "font-semibold text-dk-bad" : ""}>{f.date(r.paidUntil)}</span>}
                    {r.renewal && (
                      <p className={`mt-0.5 text-xs ${r.renewal.state === "ending" ? "text-muted" : "text-dk-bad"}`}>
                        {r.renewal.state === "ending"
                          ? t("Ends soon", "تنتهي قريبًا")
                          : r.renewal.state === "late" && r.renewal.stopsOn
                            ? t(`Orders pause ${f.date(r.renewal.stopsOn)}`, `تتوقف الطلبات ${f.date(r.renewal.stopsOn)}`)
                            : t("Date has passed", "انتهى التاريخ")}
                      </p>
                    )}
                  </td>
                </tr>
              ))}
            </DataTable>
            <LoadMore s={s} total={d.total} />
          </>
        )}
      </Loaded>
    </div>
  );
}
