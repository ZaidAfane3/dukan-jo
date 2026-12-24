"use client";

import { useMemo, useState } from "react";
import { FilterBar } from "./Filters";
import { ShopOnly, useUrlParam } from "./shopBits";
import { ActivitySkeleton } from "./skeletons";
import { Accent, Btn, field, Loaded, LoadMore, PageHead, Timeline, useMore, useT, type MoreState } from "./ui";
import { shaped, useListScroll, useListState, type ListField } from "./useListState";

/* What Diwan's two logs share (Staff log, Merchant log): the filters, applied with "Show" and kept in the address so Back
   from a store brings the log back as it was, one store's lines only (?shop=), and the lines as a timeline, newest first,
   with "Load more". Each page brings its own choices and its own line. */

type LogData = { rows: { id: string; at: string }[]; next: string | null; shopName: string | null };
type Days = "from" | "to";
type Line = React.ComponentProps<typeof Timeline>["rows"][number];

const DAY = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
export const LOG_DAYS: Record<Days, ListField> = { from: shaped(DAY), to: shaped(DAY) };

export const logLabel = "mb-1 block text-xs font-medium text-muted";

/** `list`: the page's filters and LOG_DAYS, the same object on every render */
export function useLog<D extends LogData, K extends string>(address: string, list: Record<K | Days, ListField>) {
  const [filters, setFilters] = useListState(list);
  const [draft, setDraft] = useState(filters);
  /* one store's lines only, from its page's "See all" (?shop=) */
  const [shopParam, setShop] = useUrlParam("shop");
  const shop = /^\d+$/.test(shopParam) ? shopParam : "";
  const url = useMemo(() => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries<string>(filters)) if (v.trim()) q.set(k, v.trim());
    if (shop) q.set("shop", shop);
    return `${address}?${q}`;
  }, [address, filters, shop]);
  const s = useMore<D>(url, (d) => (d.next ? `before=${d.next}` : null));
  useListScroll(s);
  const clear = () => {
    const none = Object.fromEntries(Object.keys(list).map((k) => [k, ""])) as typeof filters;
    setDraft(none);
    setFilters(none);
  };
  const pickDay = (k: Days, v: string) => setDraft({ ...draft, [k]: v });
  return { s, draft, setDraft, pickDay, apply: () => setFilters(draft), clear, on: Object.values<string>(filters).filter((v) => v.trim()).length, shop, setShop };
}

type Log<D extends LogData> = {
  s: MoreState<D>; draft: Record<Days, string>; pickDay: (k: Days, v: string) => void; apply: () => void; clear: () => void; on: number; shop: string; setShop: (v: string) => void;
};

/** `id`: starts the boxes' ids; `choices`: the page's own lists, before the days; `buttons`: the place of Show and Clear */
export function LogPage<D extends LogData>({ title, id, log, choices, buttons = "", line }: { title: string; id: string; log: Log<D>; choices: React.ReactNode; buttons?: string; line: (row: D["rows"][number]) => Omit<Line, "id" | "at"> }) {
  const t = useT();
  const { s, draft } = log;
  const day = (k: Days, label: string) => (
    <div>
      <label htmlFor={`${id}-${k}`} className={logLabel}>{label}</label>
      <input id={`${id}-${k}`} type="date" className={field} value={draft[k]} onChange={(e) => log.pickDay(k, e.target.value)} />
    </div>
  );
  return (
    <div>
      <PageHead
        title={title}
        headline={
          <>
            {t("What ", "ماذا ")}
            <Accent>{t("happened", "حدث")}</Accent>
          </>
        }
      />

      <ShopOnly id={log.shop} name={s.data?.shopName} onClear={() => log.setShop("")} />

      {/* hidden while the log has nothing at all (no filter set and no line), only the empty state then (owner, 16 Dec 2026) */}
      {!(s.data && s.data.rows.length === 0 && !log.on) && (
        <FilterBar count={log.on} onClear={log.clear}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              log.apply();
            }}
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
          >
            {choices}
            {day("from", t("From", "من"))}
            {day("to", t("To", "إلى"))}
            <div className={`flex items-end gap-2 ${buttons}`}>
              <Btn type="submit">{t("Show", "عرض")}</Btn>
              <Btn type="button" kind="ghost" onClick={log.clear}>{t("Clear", "مسح")}</Btn>
            </div>
          </form>
        </FilterBar>
      )}

      <Loaded s={s} skeleton={<ActivitySkeleton />}>
        {(d) => (
          <>
            {/* one line each: time · diamond · «<who> · <what>». Nothing here can be edited or deleted. */}
            <Timeline empty={t("Nothing in the log matches yet.", "لا يوجد في السجل ما يطابق بعد.")} rows={d.rows.map((r) => ({ id: r.id, at: r.at, ...line(r) }))} />
            <LoadMore s={s} />
          </>
        )}
      </Loaded>
    </div>
  );
}
