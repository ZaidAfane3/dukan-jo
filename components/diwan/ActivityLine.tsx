"use client";

import Link from "next/link";
import { REASON_WORDS, type ReportReason } from "../storeReports";
import { actionWords } from "./activityWords";
import { can, roleName } from "./perms";
import { methodText } from "./shopBits";
import { PRIORITY, STATUS, type TPriority, type TStatus } from "./ticketWords";
import { useFmt, useStaff, useT } from "./ui";

/* One activity-log line in full words: what was done, to which ticket (a link to it), and what changed from what to
   what ("Changed ticket #1001 priority: Normal → High", "Assigned ticket #1001 to Sara"). The facts come from the
   server (server/activityDetail.ts), which sends only safe ones; this file only puts them into words, with the same
   names for statuses and priorities as the pages they belong to. Shared by the activity page and a store's page. */

export type Change = { field: string; from: string | null; to: string | null };
export type Detail = { changes?: Change[]; title?: string; amount?: string; method?: string; member?: string; count?: number; changedFields?: string[] };
export type ActivityRow = {
  id: string;
  at: string;
  staffId: string | null;
  staffName: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  reason: string | null;
  shop: { id: string; name: string } | null;
  detail: Detail | null;
};

type T = (en: string, ar: string) => string;

const FIELD: Record<string, [string, string]> = {
  status: ["status", "الحالة"],
  priority: ["priority", "الأولوية"],
  assignee: ["assigned to", "مسندة إلى"],
  role: ["role", "الدور"],
  active: ["access", "الدخول"],
  notes: ["notes", "الملاحظات"],
  note: ["note", "الملاحظة"],
  name: ["name", "الاسم"],
  description: ["description", "الوصف"],
  price: ["price", "السعر"],
  mode: ["who has it", "لمن تعمل"],
  accountIds: ["stores", "المتاجر"],
  version: ["version", "الإصدار"],
  featured: ["featured", "مميز"],
  sort: ["order", "الترتيب"],
  reason: ["reason", "السبب"],
  tagline: ["tagline", "الشعار"],
  about: ["about", "الوصف"],
  features: ["features", "المزايا"],
  tags: ["tags", "الوسوم"],
  demo: ["demo store", "المتجر التجريبي"],
  title: ["title", "العنوان"],
  body: ["text", "النص"],
  slug: ["address", "العنوان في الرابط"],
  /* a page's fields (Diwan > Pages) */
  titleEn: ["title (English)", "العنوان (إنجليزي)"],
  titleAr: ["title (Arabic)", "العنوان (عربي)"],
  summaryEn: ["summary (English)", "الملخص (إنجليزي)"],
  summaryAr: ["summary (Arabic)", "الملخص (عربي)"],
  bodyEn: ["text (English)", "النص (إنجليزي)"],
  bodyAr: ["text (Arabic)", "النص (عربي)"],
  inMenu: ["in the menu", "في القائمة"],
  audience: ["who sees it", "من يراها"],
  /* the parts of the platform settings (Dukkan Ship, ways to pay, the store legal pages) */
  cities: ["cities", "المدن"],
  policy: ["short line", "السطر القصير"],
  returns: ["return policy", "سياسة الاسترجاع"],
  terms: ["terms", "الأحكام والشروط"],
  privacy: ["privacy policy", "سياسة الخصوصية"],
};

/* the platform settings by name, as their pages call them */
const SETTING: Record<string, [string, string]> = {
  dukkan_ship: ["Dukkan Ship", "دكّان شب"],
  payment_methods: ["Ways to pay", "طرق الدفع"],
  store_legal_templates: ["Store legal pages", "الصفحات القانونية للمتاجر"],
};

/* statuses of the other things Diwan changes (store reports, documents, pop-ups, pages, themes, developers' work) */
const OTHER_STATUS: Record<string, [string, string]> = {
  checking: ["Checking", "قيد التحقق"],
  waiting: ["Waiting", "بانتظار المراجعة"],
  approved: ["Approved", "مقبول"],
  rejected: ["Rejected", "مرفوض"],
  draft: ["Draft", "مسودة"],
  live: ["Live", "منشور"],
  hidden: ["Hidden", "مخفي"],
  ended: ["Ended", "منتهٍ"],
  review: ["In review", "قيد المراجعة"],
  sent: ["Sent", "مُرسل"],
  removed: ["Removed", "محذوف"],
  blocked: ["Blocked", "محظور"],
};

/** A value in words: the ticket page's names for a ticket's status and priority, a role's name, and so on */
function valueWords(t: T, action: string, field: string, v: string | null): string {
  if (v == null || v === "") return t("none", "لا شيء");
  if (action.startsWith("ticket.")) {
    if (field === "status" && STATUS[v as TStatus]) return t(STATUS[v as TStatus].en, STATUS[v as TStatus].ar);
    if (field === "priority" && PRIORITY[v as TPriority]) return t(PRIORITY[v as TPriority].en, PRIORITY[v as TPriority].ar);
  }
  if (field === "role") {
    const r = roleName(v as never);
    return t(r.en, r.ar);
  }
  if (field === "reason" && REASON_WORDS[v as ReportReason]) return t(REASON_WORDS[v as ReportReason].en, REASON_WORDS[v as ReportReason].ar);
  if (field === "active") return v === "true" ? t("has access", "له دخول") : t("no access", "بلا دخول");
  if (field === "featured") return v === "true" ? t("yes", "نعم") : t("no", "لا");
  if (field === "status") {
    if (v === "new") return t("New", "جديد");
    if (v === "closed") return t("Closed", "مغلق");
    if (OTHER_STATUS[v]) return t(OTHER_STATUS[v][0], OTHER_STATUS[v][1]);
  }
  return v;
}

const fieldWords = (t: T, f: string) => (FIELD[f] ? t(FIELD[f][0], FIELD[f][1]) : methodText(t, f));
/* an arrow that points the way the text reads */
const arrow = (t: T) => t(" → ", " ← ");

/** "status: Open → Solved" */
function changeWords(t: T, action: string, c: Change, withName = true): string {
  const from = c.from == null || c.from === "" ? null : valueWords(t, action, c.field, c.from);
  const to = valueWords(t, action, c.field, c.to);
  return `${withName ? `${fieldWords(t, c.field)}: ` : ""}${from ? `${from}${arrow(t)}` : ""}${to}`;
}

/** The ticket's number as a link, for staff who may open tickets */
function TicketRef({ n }: { n: string }) {
  const staff = useStaff();
  const label = <span dir="ltr">#{n}</span>;
  return staff && can(staff, "tickets") ? (
    <Link href={`/diwan/tickets/${n}`} className="font-semibold text-primary hover:underline">
      {label}
    </Link>
  ) : (
    <b>{label}</b>
  );
}

/** One line of the log, in words */
export function ActivityText({ row }: { row: ActivityRow }) {
  const t = useT();
  const f = useFmt();
  const d = row.detail ?? {};
  const changes = d.changes ?? [];
  const ticket = row.targetType === "ticket" && row.targetId && /^\d+$/.test(row.targetId) ? row.targetId : null;
  const more = d.changedFields?.length ? t(`changed: ${d.changedFields.map((x) => fieldWords(t, x)).join(", ")}`, `تغيّر: ${d.changedFields.map((x) => fieldWords(t, x)).join("، ")}`) : "";

  if (ticket && row.action === "ticket.update") {
    const assign = changes.find((c) => c.field === "assignee");
    const rest = changes.filter((c) => c.field !== "assignee");
    /* one change says itself in one sentence; several are listed after the ticket */
    if (assign && !rest.length)
      return assign.to ? (
        <>
          {t("Assigned ticket ", "أسند التذكرة ")}
          <TicketRef n={ticket} />
          {t(` to ${assign.to}`, ` إلى ${assign.to}`)}
          {assign.from && <span className="text-muted">{t(` (was ${assign.from})`, ` (كانت مع ${assign.from})`)}</span>}
        </>
      ) : (
        <>
          {t("Unassigned ticket ", "ألغى إسناد التذكرة ")}
          <TicketRef n={ticket} />
          {assign.from && <span className="text-muted">{t(` (was ${assign.from})`, ` (كانت مع ${assign.from})`)}</span>}
        </>
      );
    if (rest.length === 1 && !assign)
      return (
        <>
          {t("Changed ticket ", "غيّر التذكرة ")}
          <TicketRef n={ticket} /> {changeWords(t, row.action, rest[0])}
        </>
      );
    const parts = [
      ...rest.map((c) => changeWords(t, row.action, c)),
      ...(assign ? [assign.to ? t(`assigned to ${assign.to}`, `أُسندت إلى ${assign.to}`) : t("unassigned", "أُلغي الإسناد")] : []),
    ];
    return (
      <>
        {t("Changed ticket ", "غيّر التذكرة ")}
        <TicketRef n={ticket} />
        {parts.length ? `: ${parts.join(" · ")}` : ""}
      </>
    );
  }
  if (ticket && (row.action === "ticket.reply" || row.action === "ticket.note"))
    return (
      <>
        {row.action === "ticket.reply" ? t("Replied to ticket ", "ردّ على التذكرة ") : t("Added a team note to ticket ", "أضاف ملاحظة داخلية للتذكرة ")}
        <TicketRef n={ticket} />
        {d.count ? t(` with ${d.count} picture${d.count > 1 ? "s" : ""}`, ` مع ${d.count} صورة`) : ""}
      </>
    );

  /* every other line: what was done, on what, then what changed */
  const bits: string[] = [];
  if (d.member) bits.push(d.member);
  if (d.title) bits.push(`“${d.title}”`);
  if (row.action === "shop.payment" && d.amount) bits.push(`${f.jod(d.amount)}${d.method ? `, ${methodText(t, d.method)}` : ""}`);
  if (row.action === "settings.change" && row.targetId) bits.push(SETTING[row.targetId] ? t(SETTING[row.targetId][0], SETTING[row.targetId][1]) : row.targetId);
  const said = [
    ...changes.map((c) => changeWords(t, row.action, c, !(row.action === "document.review" || (row.action === "staff.role" && c.field === "role")))),
    ...(more ? [more] : []),
  ];
  if (typeof d.count === "number" && (row.action === "shops.export" || row.action === "payments.export")) said.push(t(`${f.num(d.count)} rows`, `${f.num(d.count)} صف`));
  if (typeof d.count === "number" && row.action === "tickets.canned.save") said.push(t(`${f.num(d.count)} ready replies`, `${f.num(d.count)} رد جاهز`));
  return (
    <>
      {actionWords(t, row.action)}
      {bits.length ? `: ${bits.join(" · ")}` : ""}
      {said.length > 0 && <span className="block text-[13px] font-normal text-muted">{said.join(" · ")}</span>}
    </>
  );
}
