"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ShopOnly, useUrlParam } from "./shopBits";
import { Accent, Badge, Btn, Busy, Empty, field, Loaded, LoadMore, PageHead, useFmt, useMore, useT, chip } from "./ui";
import { PRIORITY, PRIORITY_ORDER, STATUS, STATUS_ORDER } from "./ticketWords";
import type { TicketRow } from "./TicketBits";
import { TicketChat, type TicketNow } from "./TicketChat";
import { ChatPaneSkeleton, TicketListSkeleton } from "./skeletons";
import { FilterBar } from "./Filters";
import { oneOf, shaped, typedText, useListScroll, useListState } from "./useListState";

/* Support tickets as the redesign mock-up's V.tickets (html:1323-1324, css html:323-336): one white box split in two,
   the tickets on one side (320px) and the chosen one's conversation beside it, so the team answers one after another
   without leaving the list. The app's tabs, search and filters stay above the box (they are extras the mock-up doesn't
   draw). The chosen ticket is in the address: /diwan/tickets?t=<n> while choosing in the list (the path stays the same,
   so the list is not loaded again), and /diwan/tickets/<n> (older links, the search, a store's page) opens the same box
   with that ticket chosen. Bug reports and ideas have their own board (/diwan/feedback). */

type Data = {
  rows: TicketRow[]; total: number; page: number; pageSize: number; counts: Record<string, number>;
  staff: { id: string; name: string }[]; me: string;
};
type Filters = { status: string; priority: string; assignee: string; q: string; sort: string };
/* the tab, filters, search and sort, kept in the address so the list comes back as it was */
const LIST = {
  status: oneOf(["active", "", ...STATUS_ORDER]),
  priority: oneOf(["", ...PRIORITY_ORDER]),
  assignee: shaped(/^(mine|unassigned|[0-9]{1,12})$/),
  q: typedText(100),
  sort: oneOf(["updated", "created", "priority"]),
};

/** The Tickets page. `fixed`: the ticket of a /diwan/tickets/<n> address. */
export function TicketDesk({ fixed }: { fixed?: string }) {
  const t = useT();
  /* one store's tickets only, from its page's "See all" (?shop=); every status then, not only the open ones */
  const [shopParam, setShop] = useUrlParam("shop");
  const shop = /^\d+$/.test(shopParam) ? shopParam : "";
  const [filters, setFilters] = useListState(LIST, undefined, shop ? { status: "" } : undefined);
  const [q, setQ] = useState(filters.q);
  /* the address changed by itself (Back, a link with other filters): the box says what the list is searched for */
  useEffect(() => setQ(filters.q), [filters.q]);
  const sp = useSearchParams();
  const url = useMemo(() => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(filters)) if (v) p.set(k, v);
    if (shop) p.set("shop", shop);
    return `/api/diwan/tickets?${p}`;
  }, [filters, shop]);
  const s = useMore<Data>(url, (d, n) => (n * d.pageSize < d.total ? `page=${n + 1}` : null));
  useListScroll(s);
  const set = (k: keyof Filters, v: string) => setFilters({ [k]: v });
  /* the tabs show no numbers (the owner's call, 2026-11-19) */
  const tabs: { key: string; label: string }[] = [
    { key: "active", label: t("Needs work", "قيد العمل") },
    ...STATUS_ORDER.map((x) => ({ key: x, label: t(STATUS[x].en, STATUS[x].ar) })),
    { key: "", label: t("All", "الكل") },
  ];
  const label = "mb-1 block text-xs font-medium text-muted";
  /* no ticket at all (the counts are every status's, for the same filters and search): not "none match", so the tabs,
     search and filters hide and the page is only the empty state, until there is one (owner, 16 Dec 2026) */
  const nothingAtAll =
    !fixed && !!s.data && Object.values(s.data.counts).every((n) => !n) && !filters.q && !q.trim() && !filters.priority && !filters.assignee;

  /* the chosen ticket: the address's, else the first in the list (the mock-up opens on the first one) */
  const asked = fixed ?? sp?.get("t") ?? "";
  const top = s.data?.rows[0] ? String(s.data.rows[0].number) : "";
  /* the first one stays open once shown: the list loading again with another ticket on top never takes a conversation
     (and a reply being written) away. Other filters open their own first ticket, once their list is in. */
  const [pin, setPin] = useState("");
  const pinned = useRef<{ url: string; old: Data | null; done: boolean }>({ url: "", old: null, done: false });
  useEffect(() => {
    if (pinned.current.url !== url) pinned.current = { url, old: s.data, done: false };
    const p = pinned.current;
    if (p.done || !s.data || s.data === p.old) return;
    p.done = !!top;
    setPin(top);
  }, [url, s.data, top]);
  const picked = /^\d{1,12}$/.test(asked) ? asked : pin || top;
  /* the open ticket changed (a reply, a status): the list loads again; one grown with "Load more" keeps its rows and
     only this ticket's line changes, so the list is never cut short under the staff member */
  const [fresh, setFresh] = useState<Record<number, TicketNow>>({});
  const onChanged = (now: TicketNow) => {
    if (s.data && s.data.rows.length > s.data.pageSize) setFresh((x) => ({ ...x, [now.number]: now }));
    else s.reload();
  };
  const rowOf = (r: TicketRow): TicketRow => {
    const now = fresh[r.number];
    return now && now.updated > r.updated ? { ...r, status: now.status, priority: now.priority, updated: now.updated } : r;
  };
  /* a ticket's address in the list: the list's own query (tabs, filters, store) with t=<n>, on /diwan/tickets */
  const hrefOf = (n: number) => {
    const p = new URLSearchParams(Array.from(sp?.entries() ?? []));
    p.set("t", String(n));
    return `/diwan/tickets?${p}`;
  };

  return (
    <div>
      <PageHead
        title={t("Tickets", "التذاكر")}
        headline={
          <>
            {t("Every ticket ", "كل تذكرة ")}
            <Accent>{t("gets an answer", "لها رد")}</Accent>
          </>
        }
      />

      <ShopOnly id={shop} name={s.data?.rows[0] ? s.data.rows[0].shop || s.data.rows[0].owner : null} onClear={() => setShop("")} />

      {nothingAtAll ? (
        <Empty title={t("No tickets yet.", "لا تذاكر بعد.")} />
      ) : (
      <>
      {/* the status tabs at the start of the row, the search and filters at its end (FilterBar) */}
      <FilterBar
        tabs={
          // PARITY: use <Pill> (the gliding pill) around this chip row once build-shared-2026-12-13 has it
          <div role="tablist" className="flex flex-wrap gap-2">
            {tabs.map((x) => (
              <button key={x.key || "all"} role="tab" aria-selected={filters.status === x.key} onClick={() => set("status", x.key)} className={chip(filters.status === x.key)}>
                {x.label}
              </button>
            ))}
          </div>
        }
        count={(filters.priority ? 1 : 0) + (filters.assignee ? 1 : 0) + (filters.sort !== "updated" ? 1 : 0)}
        onClear={() => setFilters({ priority: "", assignee: "", sort: "updated" })}
        search={
          <form
            onSubmit={(e) => {
              e.preventDefault();
              set("q", q.trim());
            }}
            className="flex gap-2"
          >
            <input id="tq" className={field} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t("Store, full email, mobile or ticket number", "المتجر أو البريد كاملًا أو الجوال أو رقم التذكرة")} placeholder={t("Store, full email, mobile or ticket number…", "المتجر أو البريد كاملًا أو الجوال أو رقم التذكرة…")} />
            <Btn kind="ghost" type="submit">{t("Find", "بحث")}</Btn>
          </form>
        }
      >
        {/* PARITY: use <Gooey> for these three lists once build-shared-2026-12-13 has it */}
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className={label} htmlFor="tp">{t("Priority", "الأولوية")}</label>
            <select id="tp" className={field} value={filters.priority} onChange={(e) => set("priority", e.target.value)}>
              <option value="">{t("Any", "الكل")}</option>
              {PRIORITY_ORDER.map((p) => <option key={p} value={p}>{t(PRIORITY[p].en, PRIORITY[p].ar)}</option>)}
            </select>
          </div>
          <div>
            <label className={label} htmlFor="ta">{t("Assigned to", "مسندة إلى")}</label>
            <select id="ta" className={field} value={filters.assignee} onChange={(e) => set("assignee", e.target.value)}>
              <option value="">{t("Anyone", "أي أحد")}</option>
              <option value="mine">{t("Me", "أنا")}</option>
              <option value="unassigned">{t("No one yet", "غير مسندة")}</option>
              {s.data?.staff.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </div>
          <div>
            <label className={label} htmlFor="ts">{t("Sort by", "الترتيب")}</label>
            <select id="ts" className={field} value={filters.sort} onChange={(e) => set("sort", e.target.value)}>
              <option value="updated">{t("Latest activity", "آخر نشاط")}</option>
              <option value="created">{t("Newest", "الأحدث")}</option>
              <option value="priority">{t("Priority", "الأولوية")}</option>
            </select>
          </div>
        </div>
      </FilterBar>

      {/* the split box (css html:323): the list beside the conversation; one column under 1100px wide (html:423) */}
      <div className="grid min-h-[560px] overflow-hidden rounded-[18px] border border-dk-line bg-white min-[1100px]:h-[max(560px,min(760px,calc(100dvh-300px)))] min-[1100px]:grid-cols-[320px_minmax(0,1fr)]">
        <div className="diwan-scroll min-h-0 overflow-y-auto border-dk-line max-[1099px]:max-h-[340px] max-[1099px]:border-b min-[1100px]:border-e" aria-label={t("Tickets", "التذاكر")}>
          <Loaded s={s} skeleton={<TicketListSkeleton />}>
            {(d) =>
              d.rows.length ? (
                <>
                  {d.rows.map((r) => (
                    <Row key={r.number} r={rowOf(r)} on={String(r.number) === picked} href={hrefOf(r.number)} />
                  ))}
                  <div className="px-3 pb-4">
                    <LoadMore s={s} total={d.total} />
                  </div>
                </>
              ) : (
                <div className="p-3">
                  <Empty title={t("No tickets match.", "لا توجد تذاكر مطابقة.")} compact />
                </div>
              )
            }
          </Loaded>
        </div>
        <div className="flex min-h-0 min-w-0 flex-col">
          {picked ? (
            <TicketChat area="tickets" number={picked} embedded onChanged={onChanged} />
          ) : s.data ? (
            <p className="m-auto px-6 py-16 text-center text-[13px] text-dk-muted">{t("Choose a ticket to read it here.", "اختر تذكرة لتقرأها هنا.")}</p>
          ) : (
            /* while the list loads, the conversation's place in grey too (the first ticket opens here once it has) */
            !s.error && <Busy className="flex min-h-0 flex-1 flex-col"><ChatPaneSkeleton /></Busy>
          )}
        </div>
      </div>
      </>
      )}
    </div>
  );
}

/* one ticket in the list (html:1323): the store in bold with the time since its last activity, the subject, the status
   pill and the number; the chosen one on the Lavender wash. Urgent and high priority add their pill (an app extra). The
   link replaces the address (the same page, a new ?t=) and keeps the window where it is. */
function Row({ r, on, href }: { r: TicketRow; on: boolean; href: string }) {
  const t = useT();
  const f = useFmt();
  const st = STATUS[r.status];
  const pr = PRIORITY[r.priority];
  return (
    <Link
      href={href}
      replace
      scroll={false}
      aria-current={on ? "true" : undefined}
      className={`block border-b border-dk-line px-4 py-3.5 text-start transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${on ? "bg-dk-tint" : "hover:bg-dk-soft"}`}
    >
      <div className="flex items-baseline justify-between gap-2">
        <b dir="auto" className="min-w-0 truncate font-display text-[13px] font-semibold">{r.shop || r.owner}</b>
        <span className="shrink-0 text-[11px] text-dk-muted">{f.ago(r.updated)}</span>
      </div>
      <div dir="auto" className="mb-1.5 mt-0.5 line-clamp-2 text-[13px] [overflow-wrap:anywhere] ltr:text-left rtl:text-right">{r.subject}</div>
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge tone={st.tone}>{t(st.en, st.ar)}</Badge>
        {(r.priority === "urgent" || r.priority === "high") && <Badge tone={pr.tone}>{t(pr.en, pr.ar)}</Badge>}
        <span dir="ltr" className="text-[11px] text-dk-muted">#{r.number}</span>
      </div>
    </Link>
  );
}
