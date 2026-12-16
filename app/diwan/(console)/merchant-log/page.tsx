"use client";

import { useMemo, useState } from "react";
import { usePrefs } from "@/components/Prefs";
import { MerchantLineText, merchantActionWords, type MerchantLine } from "@/components/diwan/merchantLogWords";
import { ShopLink, ShopOnly, useUrlParam } from "@/components/diwan/shopBits";
import { Accent, Btn, field, Loaded, LoadMore, PageHead, Timeline, useMore, useT } from "@/components/diwan/ui";
import { ActivitySkeleton } from "@/components/diwan/skeletons";
import { FilterBar } from "@/components/diwan/Filters";
import { oneOf, shaped, useListScroll, useListState } from "@/components/diwan/useListState";

/* The merchant log: what merchants did with their accounts and stores (signing up and in, their password, email,
   mobile and 2-step, their setup steps, going live, their store's name, link, theme and delivery), newest first. Never
   their products, orders or customers. It is only added to, so this page only reads it; "Load more" adds older lines. */

type Data = { rows: MerchantLine[]; next: string | null; actions: string[]; shopName: string | null };
type Filters = { kind: string; action: string; from: string; to: string };
const none: Filters = { kind: "", action: "", from: "", to: "" };
const DAY = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const LIST = { kind: oneOf(["", "account", "store"]), action: shaped(/^[\w.:-]{1,80}$/), from: shaped(DAY), to: shaped(DAY) };

export default function MerchantLogPage() {
  const t = useT();
  const { lang } = usePrefs();
  const [filters, setFilters] = useListState(LIST);
  const [draft, setDraft] = useState<Filters>(filters);
  /* one store's lines only, from its page's "See all" (?shop=) */
  const [shopParam, setShop] = useUrlParam("shop");
  const shop = /^\d+$/.test(shopParam) ? shopParam : "";
  const url = useMemo(() => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(filters)) if (v.trim()) q.set(k, v.trim());
    if (shop) q.set("shop", shop);
    return `/api/diwan/merchant-log?${q}`;
  }, [filters, shop]);
  const s = useMore<Data>(url, (d) => (d.next ? `before=${d.next}` : null));
  useListScroll(s);

  const apply = (e?: React.FormEvent) => {
    e?.preventDefault();
    setFilters(draft);
  };
  const clear = () => (setDraft(none), setFilters(none));
  const label = "mb-1 block text-xs font-medium text-muted";
  const choice = draft.kind ? `@${draft.kind}` : draft.action;
  const actions = s.data?.actions ?? [];

  return (
    <div>
      {/* the mock-up's heading (html:1339): «ماذا حدث», no line under it */}
      <PageHead
        title={t("Merchant log", "سجل التجار")}
        headline={
          <>
            {t("What ", "ماذا ")}
            <Accent>{t("happened", "حدث")}</Accent>
          </>
        }
      />

      <ShopOnly id={shop} name={s.data?.shopName} onClear={() => setShop("")} />

      {/* hidden while the log has nothing at all (no filter set and no line), only the empty state then (owner, 16 Dec 2026) */}
      {!(s.data && s.data.rows.length === 0 && !Object.values(filters).some((v) => v.trim())) && (
      <FilterBar count={Object.values(filters).filter((v) => v.trim()).length} onClear={clear}>
        <form onSubmit={apply} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="ml-action" className={label}>{t("What", "ماذا")}</label>
            {/* PARITY: use <Gooey> for the list and <DatePicker> for the dates */}
            <select
              id="ml-action"
              className={field}
              value={choice}
              onChange={(e) => {
                const v = e.target.value;
                setDraft({ ...draft, kind: v.startsWith("@") ? v.slice(1) : "", action: v.startsWith("@") ? "" : v });
              }}
            >
              <option value="">{t("Everything", "كل شيء")}</option>
              <option value="@account">{t("Account only", "الحساب فقط")}</option>
              <option value="@store">{t("Store only", "المتجر فقط")}</option>
              {actions.map((a) => (
                <option key={a} value={a}>
                  {merchantActionWords(t, a)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ml-from" className={label}>{t("From", "من")}</label>
            <input id="ml-from" type="date" className={field} value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} />
          </div>
          <div>
            <label htmlFor="ml-to" className={label}>{t("To", "إلى")}</label>
            <input id="ml-to" type="date" className={field} value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} />
          </div>
          <div className="flex items-end gap-2">
            <Btn type="submit">{t("Show", "عرض")}</Btn>
            <Btn type="button" kind="ghost" onClick={clear}>{t("Clear", "مسح")}</Btn>
          </div>
        </form>
      </FilterBar>
      )}

      <Loaded s={s} skeleton={<ActivitySkeleton />}>
        {(d) => (
          <>
            {/* the mock-up's timeline (html:1339): time · diamond · «<store> · <what>» */}
            <Timeline
              empty={t("Nothing in the log matches yet.", "لا يوجد في السجل ما يطابق بعد.")}
              rows={d.rows.map((r) => ({
                id: r.id,
                at: r.at,
                who: r.shop ? <ShopLink id={r.shop.id}><bdi>{r.shop.name || t("Unnamed store", "متجر بلا اسم")}</bdi></ShopLink> : undefined,
                what: <MerchantLineText row={r} t={t} lang={lang} />,
              }))}
            />
            <LoadMore s={s} />
          </>
        )}
      </Loaded>
    </div>
  );
}
