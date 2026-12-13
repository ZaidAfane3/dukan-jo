"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { dateLocale } from "@/components/content";
import { TextLink } from "@/components/dash/Button";
import { FunnelBars, StoresTable, type Funnel, type NewStore } from "@/components/diwan/overviewBits";
import { STATUS as TICKET_STATUS, type TStatus } from "@/components/diwan/ticketWords";
import { Accent, Badge, card, Figures, Loaded, PageHead, Seg, useApi, useFmt, useStaff, useT } from "@/components/diwan/ui";
import { HomeSkeleton } from "@/components/diwan/skeletons";
import { usePrefs } from "@/components/Prefs";

type Period = "7" | "30" | "all";
type Overview = {
  total: number;
  newWeek: number;
  active: number;
  inactive: number;
  suspended: number;
  published: number;
  waiting: { tickets: number; feedback: number; reports: number; documents: number; proofs: number; payments: number };
  newest: NewStore[];
  sales: { total: string; unit: "day" | "month"; bars: { at: string; total: string }[] };
  tickets: { number: string; subject: string; status: TStatus; updated_at: string; store: string | null }[];
  note: { body: string; created_at: string; author: string | null; store: string | null; shop: string } | null;
};

/* Diwan's first page, the redesign mock-up's dhome (html:1315-1318): the greeting with the date in the pill, the period
   tabs, four tiles of what waits for the team, the newest stores beside the onboarding funnel (with the latest internal
   note), then the sales across all stores beside the latest tickets. The figures row of before stays at the foot.
   Everything is live from the database: counts and totals only (Diwan never looks at a merchant's products, orders or
   customers). */
export default function OverviewPage() {
  const t = useT();
  const f = useFmt();
  const router = useRouter();
  const [period, setPeriod] = useState<Period>("7");
  const s = useApi<Overview>(`/api/diwan/overview?period=${period}`);
  const funnel = useApi<Funnel>(`/api/diwan/funnel?period=${period}`);
  const periodWord = period === "7" ? t("7 days", "7 أيام") : period === "30" ? t("30 days", "30 يوماً") : t("All", "الكل");

  return (
    <>
      <Welcome
        tabs={
          <Seg
            label={t("Period", "الفترة")}
            value={period}
            onChange={setPeriod}
            options={[
              { value: "7", label: t("7 days", "7 أيام") },
              { value: "30", label: t("30 days", "30 يوماً") },
              { value: "all", label: t("All", "الكل") },
            ]}
          />
        }
      />
      <Loaded s={s} skeleton={<HomeSkeleton />}>
        {(d) => (
          <div className="space-y-[18px]">
            {/* what waits for the team (html:1316, 414-419): four tiles in one row, the first dark, each opening its page */}
            <div className="diwan-stagger grid grid-cols-2 gap-3.5 lg:grid-cols-4">
              {[
                { n: d.waiting.payments, label: t("Payments to confirm", "مدفوعات بانتظار التأكيد"), href: "/diwan/payments", hot: true },
                { n: d.waiting.proofs, label: t("Courier proofs to review", "إثباتات توصيل للمراجعة"), href: "/diwan/documents" },
                { n: d.waiting.tickets, label: t("Open tickets", "تذاكر مفتوحة"), href: "/diwan/tickets" },
                { n: d.waiting.reports, label: t("Store reports", "بلاغات متاجر"), href: "/diwan/complaints" },
              ].map((q) => (
                <Link
                  key={q.href}
                  href={q.href}
                  className={`flex flex-col gap-1.5 rounded-[18px] border p-4 text-start transition-[transform,box-shadow] duration-300 [transition-timing-function:var(--dk-ease)] hover:-translate-y-0.5 hover:shadow-[var(--dk-shadow)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transform-none ${
                    q.hot ? "border-dk-ink bg-dk-ink text-[#f8f5ef]" : "border-dk-line bg-white"
                  }`}
                >
                  <span className={`font-display text-[30px] font-bold leading-none tabular-nums ${q.hot ? "text-brand" : ""}`}>{f.num(q.n)}</span>
                  <span className={`text-[12px] ${q.hot ? "text-[#b5a595]" : "text-dk-muted"}`}>{q.label}</span>
                </Link>
              ))}
            </div>

            <div className="diwan-stagger grid grid-cols-1 gap-[18px] xl:grid-cols-12">
              {/* the newest stores (html:1317): a click on a row opens the store */}
              <section className={`${card} min-w-0 xl:col-span-8`}>
                <div className="mb-3.5 flex items-center justify-between gap-2.5">
                  <h2 className="text-[16px] font-semibold">{t("New stores", "متاجر جديدة")}</h2>
                  <TextLink href="/diwan/shops">{t("All stores", "كل المتاجر")}</TextLink>
                </div>
                <StoresTable rows={d.newest} onOpen={(id) => router.push(`/diwan/shops/${id}`)} />
              </section>
              {/* the onboarding funnel (html:1313, 1317) and, under it, the team's latest internal note about a store */}
              <section className={`${card} min-w-0 xl:col-span-4`}>
                <div className="mb-3.5 flex items-center justify-between gap-2.5">
                  <h2 className="text-[16px] font-semibold">{t("Onboarding funnel", "مراحل البدء")}</h2>
                  <TextLink href="/diwan/funnel">{t("Details", "التفاصيل")}</TextLink>
                </div>
                {funnel.data ? <FunnelBars d={funnel.data} /> : <div className="h-[240px] animate-pulse rounded-[10px] bg-dk-soft motion-reduce:animate-none" />}
                {d.note && (
                  <Link href={`/diwan/shops/${d.note.shop}`} className="sticky-note mt-[18px] block -rotate-[.6deg] rounded-[4px_14px_14px_14px] px-3.5 py-3 text-[13px]">
                    {t("Internal note: ", "ملاحظة داخلية: ")}
                    {d.note.store && <b dir="auto">«{d.note.store}» </b>}
                    <span dir="auto" className="whitespace-pre-line">{d.note.body}</span>
                    {d.note.author && <span className="opacity-70"> — {d.note.author}</span>}
                  </Link>
                )}
              </section>

              {/* sales across all stores (html:1318): the dark patterned card, the total and one bar a day (a month for All) */}
              <section className="diwan-pattern min-w-0 rounded-[18px] border border-dk-ink bg-dk-ink p-5 text-[#f8f5ef] xl:col-span-6">
                <div className="mb-3.5 flex items-center justify-between gap-2.5">
                  <h2 className="text-[16px] font-semibold">{t("Sales across all stores", "مبيعات كل المتاجر")}</h2>
                  <span className="text-[12px] text-[#b5a595]">{periodWord}</span>
                </div>
                <b dir="ltr" className="font-display text-[40px] font-semibold text-white [unicode-bidi:isolate]">
                  {Number(d.sales.total).toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{" "}
                  <small className="text-[14px] text-[#b5a595]">{t("JOD", "د.أ")}</small>
                </b>
                <SalesBars bars={d.sales.bars} unit={d.sales.unit} />
              </section>

              {/* the latest tickets (html:1318): number, subject, status, time ago; a row opens the ticket */}
              <section className={`${card} min-w-0 xl:col-span-6`}>
                <div className="mb-3.5 flex items-center justify-between gap-2.5">
                  <h2 className="text-[16px] font-semibold">{t("Latest tickets", "أحدث التذاكر")}</h2>
                  <TextLink href="/diwan/tickets">{t("All tickets", "كل التذاكر")}</TextLink>
                </div>
                {d.tickets.length ? (
                  <table className="w-full text-[13px]">
                    <tbody>
                      {d.tickets.map((x) => {
                        const st = TICKET_STATUS[x.status] ?? TICKET_STATUS.open;
                        return (
                          <tr key={x.number} onClick={() => router.push(`/diwan/tickets/${x.number}`)} className="cursor-pointer border-b border-dk-line transition-colors last:border-0 hover:bg-dk-soft">
                            <td className="px-1.5 py-[11px] text-dk-muted">
                              <Link href={`/diwan/tickets/${x.number}`} onClick={(e) => e.stopPropagation()}>#{x.number}</Link>
                            </td>
                            <td className="max-w-0 px-1.5 py-[11px]">
                              <span dir="auto" className="block truncate">{x.subject}</span>
                            </td>
                            <td className="px-1.5 py-[11px]">
                              <Badge tone={st.tone}>{t(st.en, st.ar)}</Badge>
                            </td>
                            <td className="whitespace-nowrap px-1.5 py-[11px] text-end text-dk-muted">{f.ago(x.updated_at)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                ) : (
                  <p className="py-6 text-center text-[13px] text-dk-muted">{t("No tickets yet.", "لا تذاكر بعد.")}</p>
                )}
              </section>
            </div>

            {/* the stores in figures, kept from before (not in the mock-up) */}
            <section aria-label={t("Stores in figures", "المتاجر بالأرقام")} className="pt-4">
              <Figures
                items={[
                  { label: t("Stores", "المتاجر"), value: f.num(d.total), note: d.suspended ? t(`${f.num(d.suspended)} suspended`, `${f.num(d.suspended)} موقوف`) : t("none suspended", "لا متجر موقوف") },
                  { label: t("New this week", "جديدة هذا الأسبوع"), value: f.num(d.newWeek), note: t("signed up in the last 7 days", "سجّلت خلال آخر 7 أيام") },
                  { label: t("Active", "النشطة"), value: f.num(d.active), note: t(`owner came in during the last 14 days · ${f.num(d.inactive)} quiet`, `دخلها صاحبها خلال آخر 14 يومًا · ${f.num(d.inactive)} بلا دخول`) },
                  { label: t("Published", "منشورة"), value: f.num(d.published), note: `${t("of", "من")} ${f.count(d.total, ["store", "stores"], { one: "متجر واحد", two: "متجرين", few: "متاجر", many: "متجرًا" })}` },
                  { label: t("Bugs and ideas", "الأخطاء والأفكار"), value: f.num(d.waiting.feedback), note: t("still open", "ما زالت مفتوحة") },
                ]}
              />
            </section>
          </div>
        )}
      </Loaded>
    </>
  );
}

/* the sales bars (html:154-160, 1318): one a day (a month for All), the last one orange; they grow up one after another */
function SalesBars({ bars, unit }: { bars: Overview["sales"]["bars"]; unit: "day" | "month" }) {
  const t = useT();
  const f = useFmt();
  const { lang } = usePrefs();
  const top = Math.max(0, ...bars.map((b) => Number(b.total)));
  return (
    <div className="mt-4 flex h-[110px] items-end gap-[5px]" dir="ltr" role="img" aria-label={t("Sales by day", "المبيعات حسب اليوم")}>
      {bars.map((b, i) => {
        const v = Number(b.total);
        const day = new Date(b.at).toLocaleDateString(dateLocale(lang), unit === "day" ? { day: "numeric", month: "short" } : { month: "short", year: "numeric" });
        return (
          <span
            key={b.at}
            title={`${day}: ${f.jod(v)}`}
            className={`diwan-grow flex-1 rounded-[6px_6px_2px_2px] transition-colors hover:bg-brand-deep ${i === bars.length - 1 ? "bg-brand" : "bg-[#f2c9a6]"}`}
            style={{ height: `${top ? Math.max(4, (v / top) * 100) : 4}%`, animationDelay: `${i * 0.025}s` }}
          />
        );
      })}
    </div>
  );
}

/* The greeting (html:1315): today's date in the pill, «صباح الخير، <name>» with the name as the accent word, and the
   line «ما ينتظر الفريق اليوم، بالأرقام فقط.»; the period tabs at the end */
function Welcome({ tabs }: { tabs: React.ReactNode }) {
  const t = useT();
  const { lang } = usePrefs();
  const staff = useStaff();
  /* the hour is read in the browser only (the server does not know the staff member's clock) */
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);
  const h = now?.getHours() ?? 9;
  const morning = h >= 5 && h < 12;
  const greet = morning ? t("Good morning, ", "صباح الخير، ") : h >= 12 && h < 17 ? t("Good afternoon, ", "مساء الخير، ") : t("Good evening, ", "مساء الخير، ");
  const first = (staff?.name ?? "").split(/\s+/)[0];
  const today = now ? now.toLocaleDateString(dateLocale(lang), { weekday: "long", day: "numeric", month: "long" }) : " ";
  return (
    <PageHead
      title={t("Overview", "نظرة عامة")}
      eyebrow={today}
      headline={
        <>
          {greet}
          {first && <Accent>{first}</Accent>}
        </>
      }
      sub={t("What is waiting for the team today, in counts only.", "ما ينتظر الفريق اليوم، بالأرقام فقط.")}
      actions={tabs}
    />
  );
}
