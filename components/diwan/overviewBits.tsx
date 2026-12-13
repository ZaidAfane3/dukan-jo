"use client";

import Link from "next/link";
import { ContactCell } from "./Contact";
import { StatusBadge, storeLink, StoreNo, themeNameOf } from "./shopBits";
import { useFmt, useT } from "./ui";

/* Pieces of Diwan's Overview (app/diwan/(console)/page.tsx) that other pages show too: the stores table (Stores list)
   and the funnel's bars (the Onboarding funnel page). */

/* store_number: the store number (shopBits StoreNo), where the list has it (the Stores list) */
export type NewStore = { id: string; name: string; slug: string | null; store_number?: number | null; owner?: string | null; theme_id: string | null; theme_name: { en?: string; ar?: string } | null; created_at: string; setup_done: number; status: string };
export type Funnel = { signed_up: number; setup: number; product: number; published: number; ordered: number };

/** More columns after the mock-up's five, for a page that keeps the app's own figures (the Stores list: products,
    orders, sales, dates). Each cell gets the row. */
export type StoreColumns<R> = { head: string[]; cells: (r: R) => React.ReactNode[] };

/** The stores table of the mock-up (html:1312): the store with its link, the contact (hidden, click to copy after the
    password), the theme, the status and the setup steps n/6. A click anywhere on a row opens the store. `more`: extra
    columns after those five; `empty`: the words when there is no row. */
export function StoresTable<R extends NewStore>({ rows, onOpen, more, empty }: { rows: R[]; onOpen: (id: string) => void; more?: StoreColumns<R>; empty?: string }) {
  const t = useT();
  if (!rows.length) return <p className="py-6 text-center text-[13px] text-dk-muted">{empty ?? t("No new stores in this period.", "لا متاجر جديدة في هذه الفترة.")}</p>;
  const th = "whitespace-nowrap border-b border-dk-line px-1.5 py-2 text-start text-[12px] font-medium text-dk-muted";
  const td = "border-b border-dk-line px-1.5 py-[11px] align-middle";
  return (
    <div className="overflow-x-auto">
      <table className={`w-full text-[13px] ${more ? "min-w-[860px]" : "min-w-[520px]"}`}>
        <thead>
          <tr>
            <th className={th}>{t("Store", "المتجر")}</th>
            <th className={th}>{t("Contact", "التواصل")}</th>
            <th className={th}>{t("Theme", "الثيم")}</th>
            <th className={th}>{t("Status", "الحالة")}</th>
            <th className={th}>{t("Steps", "الخطوات")}</th>
            {more?.head.map((h) => (
              <th key={h} className={th}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&>tr:last-child>td]:border-0">
          {rows.map((r) => (
            <tr key={r.id} onClick={() => onOpen(r.id)} className="cursor-pointer transition-colors hover:bg-dk-soft">
              <td className={`${td} max-w-[14rem]`}>
                <Link href={`/diwan/shops/${r.id}`} onClick={(e) => e.stopPropagation()} title={r.name || undefined} dir="auto" className="block truncate font-bold">
                  {r.name || t("(no name yet)", "(بلا اسم بعد)")}
                </Link>
                {r.slug && (
                  <div dir="ltr" className="truncate text-[11.5px] text-dk-muted rtl:text-end" title={storeLink(r.slug)}>
                    /{r.slug}
                  </div>
                )}
                <StoreNo n={r.store_number} className="block text-[11.5px] text-dk-muted" />
              </td>
              <td className={td}>
                {/* only the hidden mobile, as the mock-up (html:1312); the owner's name is on the store's page and in the
                    password box's title */}
                <ContactCell shopId={r.id} owner={r.owner} />
              </td>
              <td className={`${td} text-dk-muted`}>{themeNameOf(t, r.theme_id, r.theme_name)}</td>
              <td className={td}>
                <StatusBadge status={r.status} />
              </td>
              <td className={`${td} tabular-nums text-dk-muted`}>
                <span dir="ltr">{r.setup_done}/6</span>
              </td>
              {more?.cells(r).map((c, i) => (
                <td key={i} className={`${td} whitespace-nowrap tabular-nums`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The funnel's bars (html:1313, 408-411): each step a bar as long as its share, getting paler, the number inside and the
    step's name beside it; they fill one after another */
export function FunnelBars({ d }: { d: Funnel }) {
  const t = useT();
  const f = useFmt();
  const steps: [string, number][] = [
    [t("New accounts", "حسابات جديدة"), d.signed_up],
    [t("Added a product", "أضافوا منتجاً"), d.product],
    [t("Finished setup", "أكملوا التجهيز"), d.setup],
    [t("Published", "نشروا المتجر"), d.published],
    [t("First order", "أول طلب"), d.ordered],
  ];
  const top = Math.max(1, d.signed_up);
  const shades = ["bg-brand text-white", "bg-[#ea8a44] text-white", "bg-[#ef9e62] text-white", "bg-[#f3b382] text-white", "bg-[#f6c6a1] text-[#8f4512]"];
  return (
    <div className="grid gap-2.5">
      {steps.map(([label, n], i) => (
        <div key={label} className="flex items-center gap-3">
          <div
            className={`diwan-fill flex h-10 min-w-[56px] items-center rounded-[10px] px-3 font-display font-semibold ${shades[i]}`}
            style={{ width: `${(n / top) * 62}%`, animationDelay: `${i * 0.1}s` }}
          >
            {f.num(n)}
          </div>
          <span className="text-[12.5px] text-dk-muted">{label}</span>
        </div>
      ))}
    </div>
  );
}
