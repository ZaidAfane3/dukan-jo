"use client";

import Link from "next/link";
import { saveFail, saveFailWords } from "@/components/diwan/saveFail";
import { useRef, useState, use } from "react";
import { ActivityText, type ActivityRow } from "@/components/diwan/ActivityLine";
import { MerchantLineText, type MerchantLine } from "@/components/diwan/merchantLogWords";
import { usePrefs } from "@/components/Prefs";
import { askShopContacts, ContactCell, ContactDialog, type ContactInfo } from "@/components/diwan/Contact";
import { ShopNotes } from "@/components/diwan/ShopNotes";
import { DkIcon } from "@/components/dash/Icon";
import { ticketHref } from "@/components/diwan/TicketChat";
import { MethodBadge, MethodSelect, Select, STATUS_LOOK, StatusBadge, StatusIcon, storeLink, storeLinkHref, StoreNo, type ShopStatus } from "@/components/diwan/shopBits";
import { PRIORITY, STATUS as TICKET_STATUS, KIND, type TKind, type TPriority, type TStatus } from "@/components/diwan/ticketWords";
import { area, Badge, Btn, card, Empty, field, Loaded, send, useApi, useFmt, useT, type Tone } from "@/components/diwan/ui";
import { THEME_CHECKOUT_CHARGES } from "@/components/diwan/platformSettings";
import { timeLeftText } from "@/components/diwan/planBits";
import { ShopSkeleton } from "@/components/diwan/skeletons";
import { useSaveHold } from "@/components/saveHold";
import { EditPaymentDialog } from "@/components/diwan/PaymentEdit";
import { useAskUnsaved, useUnsaved } from "@/components/diwan/useUnsaved";
import { OwnPasswordField, passwordAgainWords } from "@/components/diwan/passwordAgain";
import { REASON_WORDS, type ReportReason } from "@/components/storeReports";
import type { Bi } from "@/components/storefront/config";
import { domainForPeople, type DomainError, type DomainState } from "@/components/customDomain";
import { findTheme } from "@/components/themes";
import { typedMoney } from "@/components/records";
import { storeToday, dateText, jordanDaysAgo } from "@/components/jordanTime";
import { extendPaidUntil, isPlanId, PLAN_IDS, PLAN_NAMES, type FreeStart, type MerchantPlan, type PlanId } from "@/components/plans";
import { RETURN_STATE_WORDS } from "@/components/returnsContent";
import type { ReturnState } from "@/components/returnRules";
import { spanText } from "@/components/arCount";
import { STAFF_TEXT } from "@/components/limits";

type Shop = {
  id: string;
  name: string;
  slug: string | null;
  /* the store number (server/storeNumber.ts): on the merchant's Bastah Card and in his transfer note; not its id */
  store_number: number | null;
  color: string;
  store_phone: string;
  setup_done: number;
  published: boolean;
  paused: boolean;
  ship_mode: string;
  /* its own courier's name (ship_mode "own"), and whether customers may pick up their orders */
  ship_name?: string;
  pickup?: boolean;
  /* the ways to pay the merchant chose ("cliq,cash", "" none yet); null: never chosen, every way Bastah has on */
  store_pays?: string | null;
  pickup_city: string;
  pickup_address: string;
  shop_status: string;
  suspend_reason: string | null;
  suspended_at: string | null;
  product_count: number;
  order_count: number;
  /* order_count and total_sales are the merchant's Home's numbers (his own orders and his store page's, no test orders) */
  /* of order_count, the orders customers placed on its public page */
  storefront_orders: number;
  /* the same apart: through the store page (store_orders) and added by the merchant (his saved orders) */
  store_orders?: number;
  store_sales?: string;
  hand_orders?: number;
  hand_sales?: string;
  /* card and CliQ orders placed on its page while payment is not open: test orders, in neither number */
  storefront_test?: number;
  /* visitors of its store at its link over the last 30 days (each day's visitors added up) */
  visitors_30?: number;
  /* what it still needs before it can sell (safeOrder readyToSell): no way to pay on, no way to get orders */
  not_ready?: ("pay" | "delivery" | "setup")[];
  total_sales: string;
  first_product_at: string | null;
  published_at: string | null;
  first_order_at: string | null;
  last_seen_at: string | null;
  created_at: string;
  owner: string;
  last_login_at: string | null;
  login_count: number;
  totp_on: boolean;
  /* how its 2-step codes come while on: by email, or by WhatsApp to a phone the merchant verified */
  two_step_method: "email" | "phone" | null;
  signed_up: string;
  /* «كيف سمعت عن بسطة؟» (components/HeardAbout.tsx): a choice's id, "other", "skip", or null (not answered yet, or never
     asked when heard_about_at is set: an account made before the question); heard_label: the choice's words */
  heard_about: string | null;
  heard_about_note: string | null;
  heard_about_at: string | null;
  heard_label: Bi | null;
  /* the domain it connected (components/CustomDomainCard.tsx), punycode, and where it stands; null: none */
  custom_domain?: string | null;
  custom_domain_status?: DomainState | null;
  custom_domain_problem?: DomainError | null;
  /* the plan given to it (null: none, the free start) and its last paid day */
  plan: PlanId | null;
  plan_paid_until: string | null;
  plan_day: number | null;
  status: string;
};
/* a part of the store's history: its newest rows and how many there are; null when this role can't see that part */
type Part<R> = { rows: R[]; count: number } | null;
type PayRow = { id: string; amount: string; method: string; reference: string; paid_on: string; note: string; marked_by: string | null };
type ThemeRow = { id: string; theme_id: string; theme_name: Bi | null; price: string; method: string | null; paid_at: string };
type TicketRow = { number: number; subject: string; kind: TKind; status: TStatus; priority: TPriority; created_at: string; updated_at: string };
type DocRow = {
  id: string; kind: "courier_proof" | "commercial_registration" | "other"; status: "waiting" | "approved" | "rejected"; created_at: string; seq: number;
  /* when the merchant removed it (the row stays as a record, without its file), or null */
  removed_at: string | null;
};
type ReportRow = { id: string; reason: ReportReason; status: "new" | "checking" | "closed"; reporter_kind: "customer" | "staff"; created_at: string };
type ReturnRow = { id: string; order_no: number; status: ReturnState; created_at: string };
type DeletionRow = { order_no: string; reason: string; deleted_by: string; deleted_at: string };
/* the theme the store uses now (app/api/diwan/shops/[id]/route.ts ThemeInUse): when it was chosen is not saved, so not shown */
type ThemeInUse = { id: string; name: Bi | null; kind: "free" | "listed" | "code" | "removed"; how: "free" | "bought" | "not_bought"; shownFree?: boolean };
type Detail = {
  shop: Shop;
  /* its plan as the merchant sees it (server/plans.ts planForMerchant) */
  plan: MerchantPlan | null;
  /* where its free start would stand without its plan (null: it has none now) */
  noPlan: FreeStart | null;
  /* who changed its plan and when, newest first */
  planHistory: Part<ActivityRow>;
  theme: ThemeInUse | null;
  payments: (Part<PayRow> & { total: string | null }) | null;
  themes: Part<ThemeRow>;
  tickets: Part<TicketRow>;
  documents: Part<DocRow>;
  reports: Part<ReportRow>;
  deletions: Part<DeletionRow>;
  returns: Part<ReturnRow>;
  activity: Part<ActivityRow>;
  merchantLog: Part<MerchantLine>;
  can: { status: boolean; billing: boolean; themes?: boolean };
};

type Panel = null | "suspend" | "reactivate" | "paid" | "plan" | "totp";

const docTone: Record<DocRow["status"], Tone> = { waiting: "amber", approved: "green", rejected: "red" };
const reportTone: Record<ReportRow["status"], Tone> = { new: "red", checking: "amber", closed: "grey" };

/* One shop: who owns it, how far it got, and its whole history with Bastah (payments, themes bought, tickets,
   documents, reports about it, deleted orders, the activity log), each part with its count, its newest rows and a "See
   all" to the full list narrowed to this store. A part shows only to staff whose role may open its own page (the server
   sends nothing for the others). The actions are only shown to staff whose role allows them (the server checks again).
   The owner's email and mobile are behind the Contact button and the staff member's password, not sent with the page. */
export default function ShopPage(props: { params: Promise<{ id: string }> }) {
  const params = use(props.params);
  const t = useT();
  const f = useFmt();
  const { lang } = usePrefs();
  const s = useApi<Detail>(`/api/diwan/shops/${encodeURIComponent(params.id)}`);
  const [panel, setPanel] = useState<Panel>(null);
  /* another action, or Cancel, asks first when something typed in the open one would go */
  const askPanel = useAskUnsaved("panel");
  const openPanel = (p: Panel) => p !== panel && askPanel(() => setPanel(p));
  /* the owner's email and mobile, once asked for with the staff member's password (security F08) */
  const [contact, setContact] = useState<ContactInfo | null>(null);
  /* the payment being corrected (testing D-5) */
  const [editing, setEditing] = useState<string | null>(null);
  /* a suspend or reactivate the server just confirmed, shown at once over the page it was made on: loading the whole
     page again takes a few seconds, and until then it would still show the old state. The fresh page replaces it. */
  const [changed, setChanged] = useState<{ on: Detail; shop: Partial<Shop> } | null>(null);

  return (
    <Loaded
      s={s}
      skeleton={<ShopSkeleton />}
      missing={{ title: t("This store doesn't exist or was deleted.", "هذا المتجر غير موجود أو حُذف."), back: { href: "/diwan/shops", label: t("Back to stores", "العودة إلى المتاجر") } }}
    >
      {(d) => {
        const updating = !!changed && changed.on === d;
        const sh: Shop = updating ? { ...d.shop, ...changed.shop } : d.shop;
        const id = sh.id;
        const suspended = sh.shop_status === "suspended";
        const themeName = (r: ThemeRow) => {
          const n = r.theme_name ?? findTheme(r.theme_id)?.name;
          return (n && t(n.en, n.ar)) || r.theme_id;
        };
        const docName = (k: DocRow["kind"]) =>
          ({ courier_proof: t("Proof of delivery", "إثبات التوصيل"), commercial_registration: t("Commercial registration", "السجل التجاري"), other: t("Other document", "مستند آخر") })[k];
        const docStatus = (x: DocRow["status"]) => ({ waiting: t("Waiting", "بانتظار المراجعة"), approved: t("Approved", "مقبول"), rejected: t("Rejected", "مرفوض") })[x];
        const reportStatus = (x: ReportRow["status"]) => ({ new: t("New", "جديد"), checking: t("Checking", "قيد التحقق"), closed: t("Closed", "مغلق") })[x];
        return (
          <>
            {/* the page's pill (every Diwan page has one) is the way back to the list it belongs to */}
            <Link href="/diwan/shops" className="dk-eyebrow transition-[filter] hover:brightness-95">
              <DkIcon name="store" size={15} />
              <span aria-hidden className="inline-block rtl:-scale-x-100">←</span> {t("Stores", "المتاجر")}
            </Link>
            {/* the head of the mock-up's store panel (html:1422): the store's initial on a dark tile, its name, its address
                and its state on the far side. The app keeps a whole page for a store (its history, payments, documents
                and actions don't fit a side panel), so the head opens the page. */}
            <header className="mb-[18px] mt-2.5 flex items-center gap-3 border-b border-dk-line pb-4">
              <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-dk-ink font-display text-[18px] font-bold text-white">
                {(sh.name || "?").trim().charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <h1 dir="auto" className="truncate font-display text-[24px] font-bold leading-tight">
                  {sh.name || t("(no store name yet)", "(لا اسم للمتجر بعد)")}
                </h1>
                <div dir="ltr" className="truncate text-[12px] text-dk-muted rtl:text-end">
                  {sh.slug ? storeLink(sh.slug) : t("No store link chosen yet", "لم يُختر رابط المتجر بعد")}
                </div>
                <StoreNo n={sh.store_number} className="block text-[12px] text-dk-muted" />
              </div>
              <span className="flex flex-wrap items-center gap-1.5">
                {/* its free start ended with no plan, or its plan's days after the paid date did: the store is open, but takes
                    no new orders */}
                {(d.plan?.free?.paused || d.plan?.renewal?.state === "paused") && <Badge tone="red">{t("Orders paused", "الطلبات متوقفة")}</Badge>}
                <StatusBadge status={sh.status} />
              </span>
            </header>

            {/* three soft tiles (html:1422): orders (through the store page, the figure Bastah counts itself), products and
                setup steps */}
            <div className="mb-5 grid grid-cols-3 gap-2.5">
              {[
                { label: t("Orders", "طلبات"), value: f.num(sh.store_orders ?? 0) },
                { label: t("Products", "منتجات"), value: f.num(sh.product_count) },
                { label: t("Steps", "الخطوات"), value: <span dir="ltr">{sh.setup_done}/6</span> },
              ].map((x) => (
                <div key={x.label} className="rounded-[18px] bg-dk-soft p-3.5">
                  <div className="text-[12px] text-dk-muted">{x.label}</div>
                  <b className="font-display text-[22px] tabular-nums">{x.value}</b>
                </div>
              ))}
            </div>

            {/* the contact (html:1423): the mobile hidden, a click shows and copies it after the staff member's own
                password (security F08 stays: the owner decides about the mock-up's open number) */}
            <section aria-labelledby="shop-contact" className="mb-5">
              <h3 id="shop-contact" className="mb-2 text-[14px] font-semibold">
                {t("Contact", "التواصل")}
              </h3>
              <div className="flex flex-wrap items-center gap-x-1.5 text-[13px]">
                <ContactCell shopId={id} owner={sh.owner} />
                <span className="text-dk-muted">· {t("Full number after your password", "يظهر الرقم كاملًا بعد كلمة المرور")}</span>
              </div>
            </section>

            {/* the team's internal notes about the store: yellow sticky notes (html:1423) */}
            <ShopNotes shopId={id} />

            {/* «السجل» (html:1423): one short timeline of what happened, the merchant's own steps and the team's, newest
                first. The full logs stay further down. */}
            <History merchant={d.merchantLog?.rows ?? []} staff={d.activity?.rows ?? []} />

            {/* where the store stands, said in one line with its mark: open since when, under maintenance, or suspended
                and why (the merchant reads that reason word for word) */}
            {(() => {
              const key = (["open", "ready", "paused", "suspended"].includes(sh.status) ? sh.status : "open") as ShopStatus;
              const look = STATUS_LOOK[key];
              const line =
                key === "suspended"
                  ? t(`Suspended by Bastah on ${f.date(sh.suspended_at)}`, `أوقفته بسطة في ${f.date(sh.suspended_at)}`)
                  : key === "ready"
                    ? t(`Ready, not opened yet: set up on ${f.date(sh.published_at)}, waiting for its merchant to open it`, `جاهز، لم يُفتح بعد: أنهى التاجر إعداده في ${f.date(sh.published_at)} ولم يفتحه بعد`)
                  : key === "paused"
                    ? t("Under maintenance: its merchant paused the store", "تحت الصيانة: أوقف التاجر متجره مؤقتًا")
                    : sh.published
                      ? t(`Open, published since ${f.date(sh.published_at)}`, `مفتوح، منشور منذ ${f.date(sh.published_at)}`)
                      : t(`Open since ${f.date(sh.created_at)}, not published yet`, `مفتوح منذ ${f.date(sh.created_at)}، لم يُنشر بعد`);
              return (
                <div className={`mb-6 flex items-center gap-4 rounded-2xl px-5 py-4 ring-1 ${look.band}`}>
                  <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${look.icon}`}>
                    <StatusIcon status={key} className="h-6 w-6" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-bold">{line}</p>
                    {key === "suspended" && sh.suspend_reason && <p className="mt-0.5 break-words text-sm opacity-90">{sh.suspend_reason}</p>}
                    {/* the store can't take an order: no way to pay is on, or customers have no way to get their orders */}
                    {!!sh.not_ready?.length && (
                      <p className="mt-0.5 text-sm font-semibold opacity-90">
                        {t("Not ready to sell: ", "غير جاهز للبيع: ")}
                        {sh.not_ready.map((m) => (m === "pay" ? t("no way to pay is on", "لا طريقة دفع مفعّلة") : m === "setup" ? t("setup steps not all done", "خطوات الإعداد لم تكتمل") : t("no delivery or pickup", "لا توصيل ولا استلام"))).join(t(" · ", " · "))}
                      </p>
                    )}
                    {key === "suspended" && <p className="mt-1 text-xs opacity-75">{t("The merchant sees this reason when they try to sign in.", "يرى التاجر هذا السبب عند محاولة الدخول.")}</p>}
                    {updating && (
                      <p role="status" className="mt-1 text-xs opacity-75">
                        {t("Done. Updating the rest of the page…", "تم. جارٍ تحديث بقية الصفحة…")}
                      </p>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* what staff can do for this store: roomy cards, each saying what it does */}
            <section aria-label={t("Actions", "الإجراءات")} className="mb-6 grid grid-cols-[repeat(auto-fit,minmax(15rem,1fr))] gap-3">
              <ActionCard
                icon="mail"
                title={t("Contact the merchant", "التواصل مع التاجر")}
                line={t("The owner's email and mobile, after your own password.", "بريد المالك وجواله، بعد كتابة كلمة مرورك.")}
                onClick={async () => {
                  const got = await askShopContacts(t, id, { owner: sh.owner, storePhone: sh.store_phone });
                  if (got) setContact(got);
                }}
              />
              {d.can.billing && (
                <ActionCard
                  icon="cash"
                  title={t("Mark a payment as received", "تسجيل دفعة مستلمة")}
                  line={t("Record money the store paid Bastah.", "سجّل مبلغًا دفعه المتجر لبسطة.")}
                  onClick={() => openPanel("paid")}
                />
              )}
              {d.can.billing && (
                <ActionCard icon="plan" title={t("Change the plan", "تغيير الباقة")} line={t("The store's plan and how long it is paid.", "باقة المتجر والمدة المدفوعة.")} onClick={() => openPanel("plan")} />
              )}
              {d.can.status && sh.totp_on && (
                <ActionCard
                  icon="key"
                  title={t("Turn off the 2-step code", "إيقاف رمز التحقق")}
                  line={t("Only after checking it is really the owner.", "فقط بعد التأكد أنه المالك فعلًا.")}
                  onClick={() => openPanel("totp")}
                />
              )}
              {d.can.status &&
                (suspended ? (
                  <ActionCard
                    icon="unlock"
                    title={t("Reactivate the store", "إعادة تفعيل المتجر")}
                    line={t("The merchant can sign in and sell again.", "يستطيع التاجر الدخول والبيع من جديد.")}
                    onClick={() => openPanel("reactivate")}
                  />
                ) : (
                  <ActionCard
                    icon="lock"
                    danger
                    title={t("Suspend the store", "إيقاف المتجر")}
                    line={t("Signs the merchant out and closes the store.", "يُخرج التاجر ويغلق المتجر.")}
                    onClick={() => openPanel("suspend")}
                  />
                ))}
            </section>
            {contact && <ContactDialog info={contact} onClose={() => setContact(null)} />}

            {panel && (
              <ActionPanel
                key={panel}
                panel={panel}
                d={d}
                close={() => openPanel(null)}
                done={(shop) => {
                  setPanel(null);
                  if (shop) setChanged({ on: d, shop });
                  s.reload();
                }}
              />
            )}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {d.plan && <PlanInfo p={d.plan} />}
              <Info title={t("Owner", "المالك")}>
                <Line k={t("Name", "الاسم")} v={sh.owner} />
                <Line k={t("Signed up", "التسجيل")} v={f.dateTime(sh.signed_up)} />
                <Line k={t("Last sign-in", "آخر تسجيل دخول")} v={f.dateTime(sh.last_login_at)} />
                <Line k={t("Sign-ins", "مرات الدخول")} v={f.num(sh.login_count)} />
                {/* "seen" is noted at most every 5 minutes (touchShop), so a sign-in can be newer: never older than it */}
                <Line k={t("Last seen", "آخر ظهور")} v={f.ago(sh.last_login_at && (!sh.last_seen_at || sh.last_login_at > sh.last_seen_at) ? sh.last_login_at : sh.last_seen_at)} />
                <Line
                  k={t("2-step code", "رمز التحقق بخطوتين")}
                  v={!sh.totp_on ? t("Off", "غير مفعّل") : sh.two_step_method === "phone" ? t("On, by WhatsApp to the phone", "مفعّل، عبر واتساب إلى الجوال") : t("On, by email", "مفعّل، عبر البريد الإلكتروني")}
                />
                <Line k={t("Heard about Bastah", "سمع عن بسطة")} v={heardText(t, sh)} />
                <p className="pt-2 text-xs text-muted">{t("Email and mobile: Contact the merchant, above.", "البريد والجوال: «التواصل مع التاجر» في الأعلى.")}</p>
              </Info>
              <Info title={t("Store", "المتجر")}>
                {/* the store's address at Bastah: Bastah's, followed by its link name (its own domain, if any, is the next line) */}
                <Line
                  k={t("Store link", "رابط المتجر")}
                  v={
                    sh.slug ? (
                      /* on one line, cut with "…" when the card is narrow (the whole address in its tooltip), never broken
                         in the middle of a word */
                      <a href={storeLinkHref(sh.slug)} target="_blank" rel="noopener noreferrer" title={storeLink(sh.slug)} className="block truncate text-primary hover:underline">
                        {storeLink(sh.slug)}
                      </a>
                    ) : (
                      "-"
                    )
                  }
                  ltr
                />
                {/* the domain the merchant connected and where it stands (read-only: he connects and removes it himself) */}
                {sh.custom_domain && (
                  <Line
                    k={t("Own domain", "النطاق الخاص")}
                    v={
                      <span className="flex min-w-0 items-center gap-2">
                        <span dir="ltr" className="min-w-0 truncate" title={domainForPeople(sh.custom_domain)}>{domainForPeople(sh.custom_domain)}</span>
                        <span className="shrink-0 text-xs text-muted">· {domainStateText(t, sh.custom_domain_status ?? "pending", sh.custom_domain_problem ?? null)}</span>
                      </span>
                    }
                  />
                )}
                <Line
                  k={t("Color", "اللون")}
                  v={
                    sh.color ? (
                      <span className="inline-flex items-center gap-2" dir="ltr">
                        <span className="h-4 w-4 rounded-full ring-1 ring-fg/20" style={{ background: /^#[0-9a-f]{6}$/i.test(sh.color) ? sh.color : undefined }} />
                        {sh.color}
                      </span>
                    ) : (
                      "-"
                    )
                  }
                />
                <Line k={t("Setup", "الإعداد")} v={`${sh.setup_done}/6`} />
                <Line
                  k={t("Published", "منشور")}
                  v={sh.published ? `${t("Yes", "نعم")}${sh.published_at ? ` · ${f.date(sh.published_at)}` : ""}` : t("No", "لا")}
                />
                {d.theme && <ThemeLine theme={d.theme} link={!!d.can.themes} />}
                <Line k={t("Paused for maintenance", "متوقف للصيانة")} v={sh.paused ? t("Yes", "نعم") : t("No", "لا")} />
                {/* the way it delivers, as the merchant chose it: Bastah Ship, its own courier (by name), pickup only, or none yet
                    (nothing is chosen for him: owner, 16 Dec 2026) */}
                <Line
                  k={t("Delivery", "التوصيل")}
                  v={(() => {
                    const way =
                      sh.ship_mode === "seen"
                        ? t("Bastah Ship", "شحن بسطة")
                        : sh.ship_mode === "own"
                          ? sh.ship_name
                            ? t(`Own courier: ${sh.ship_name}`, `مندوب خاص: ${sh.ship_name}`)
                            : t("Own courier", "مندوب خاص")
                          : null;
                    if (way) return sh.pickup ? `${way}${t(" · pickup too", " · والاستلام من المتجر")}` : way;
                    return sh.pickup ? t("Pickup only", "استلام من المتجر فقط") : t("Not chosen yet", "لم يُختر بعد");
                  })()}
                />
                <Line
                  k={t("Ways to pay", "طرق الدفع")}
                  v={sh.store_pays == null ? t("All Bastah has on (not chosen)", "كل ما تتيحه بسطة (لم يختر)") : sh.store_pays === "" ? t("None yet", "لا شيء بعد") : <span className="inline-flex flex-wrap items-center justify-end gap-x-4 gap-y-1">{sh.store_pays.split(",").map((p) => <MethodBadge key={p} method={p === "cash" ? "cod" : p} className="text-sm" />)}</span>}
                />
                {sh.ship_mode === "seen" && (
                  <>
                    <Line k={t("Pickup city", "مدينة الاستلام")} v={sh.pickup_city || "-"} />
                    <Line k={t("Pickup address", "عنوان الاستلام")} v={sh.pickup_address || "-"} />
                  </>
                )}
              </Info>
              <Info title={t("Status and numbers", "الحالة والأرقام")}>
                <Line k={t("Status", "الحالة")} v={<StatusBadge status={sh.status} />} />
                <Line k={t("Products", "المنتجات")} v={f.num(sh.product_count)} />
                {/* two figures, each labelled: what came through the store page (counted by Bastah's server) and what the
                    merchant added himself (server/shops.ts STORE_PAGE_SQL) */}
                <Line k={t("Orders through the store page", "الطلبات عبر صفحة المتجر")} v={f.num(sh.store_orders ?? 0)} />
                <Line k={t("Orders the merchant added", "طلبات أضافها التاجر")} v={f.num(sh.hand_orders ?? 0)} />
                {(sh.storefront_test ?? 0) > 0 && <Line k={t("Test orders not counted", "طلبات تجريبية غير محسوبة")} v={f.num(sh.storefront_test ?? 0)} />}
                <Line k={t("Visitors, last 30 days", "الزوار، آخر 30 يومًا")} v={f.num(sh.visitors_30 ?? 0)} />
                <Line k={t("Sales through the store page", "المبيعات عبر صفحة المتجر")} v={f.jod(sh.store_sales ?? "0")} />
                <Line k={t("Sales the merchant added", "مبيعات أضافها التاجر")} v={f.jod(sh.hand_sales ?? "0")} />
                {/* a date, or why there is none: none yet, or some counted without the date of the first being recorded */}
                <Line
                  k={t("First product", "أول منتج")}
                  v={sh.first_product_at ? f.date(sh.first_product_at) : sh.product_count > 0 ? t("Not recorded", "غير مسجّل") : t("No products yet", "لا منتجات بعد")}
                />
                <Line
                  k={t("First order", "أول طلب")}
                  v={sh.first_order_at ? f.date(sh.first_order_at) : sh.order_count > 0 || (sh.storefront_orders ?? 0) > 0 ? t("Not recorded", "غير مسجّل") : t("No orders yet", "لا طلبات بعد")}
                />
                <p className="pt-2 text-xs text-muted">
                  {t(
                    "Store page figures are counted by Bastah from the orders customers placed; added figures are the orders the merchant added himself, which Bastah can't check. Card and CliQ test orders are not counted, and sales are the paid orders (delivered, or marked paid when added by hand), without cancelled and refunded ones.",
                    "أرقام صفحة المتجر تحسبها بسطة من الطلبات التي قدّمها العملاء، والأرقام المضافة هي طلبات أضافها التاجر بنفسه ولا تستطيع بسطة التحقق منها. الطلبات التجريبية بالبطاقة وكليك غير محسوبة، والمبيعات هي الطلبات المدفوعة (المُسلَّمة، أو المدفوعة إن أُضيفت يدويًا)، دون الملغاة والمستردة.",
                  )}
                </p>
              </Info>
            </div>

            {/* the store's history with Bastah, newest first in each part */}
            <h2 className="mb-4 mt-10 text-xl font-extrabold tracking-tight">{t("History with Bastah", "السجل مع بسطة")}</h2>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {d.payments && (
                <Part
                  title={t("Payments", "المدفوعات")}
                  count={d.payments.count}
                  note={d.payments.count ? t(`total ${f.jod(d.payments.total)}`, `المجموع ${f.jod(d.payments.total)}`) : undefined}
                  all={[{ href: `/diwan/payments?tab=store&shop=${id}`, label: t("See all", "عرض الكل") }]}
                  empty={t("No payments marked yet.", "لم تُسجَّل أي دفعة بعد.")}
                >
                  {d.payments.rows.map((r) => (
                    <Item key={r.id} lead={<b className="tabular-nums">{f.jod(r.amount)}</b>} sub={
                      <>
                        {[
                          f.date(r.paid_on),
                          r.marked_by ? t(`marked by ${r.marked_by}`, `سجّلها ${r.marked_by}`) : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                        {/* the reference (DK-2026-0001) kept whole and in its own direction, also in Arabic */}
                        {r.reference && <> · <bdi dir="ltr" className="whitespace-nowrap">{r.reference}</bdi></>}
                      </>
                    }>
                      <span className="flex items-center gap-2">
                        <MethodBadge method={r.method} />
                        <Btn kind="ghost" className="h-7 px-2 text-xs" onClick={() => setEditing(String(r.id))}>
                          {t("Correct", "تصحيح")}
                        </Btn>
                      </span>
                    </Item>
                  ))}
                </Part>
              )}
              {editing && (
                <EditPaymentDialog
                  id={editing}
                  onClose={() => setEditing(null)}
                  onSaved={() => {
                    setEditing(null);
                    s.reload();
                  }}
                />
              )}
              {d.themes && (
                <Part
                  title={t("Themes bought", "الثيمات المشتراة")}
                  count={d.themes.count}
                  all={[{ href: `/diwan/payments?tab=themes&shop=${id}`, label: t("See all", "عرض الكل") }]}
                  empty={t("No themes bought yet.", "لم تُشترَ أي ثيمات بعد.")}
                >
                  {d.themes.rows.map((r) => (
                    <Item
                      key={r.id}
                      lead={<b>{themeName(r)}</b>}
                      /* the theme checkout takes no money yet (THEME_CHECKOUT_CHARGES): the price is the listed one, not paid */
                      sub={[f.date(r.paid_at), Number(r.price) > 0 ? (THEME_CHECKOUT_CHARGES ? f.jod(r.price) : t(`${f.jod(r.price)}, not charged`, `${f.jod(r.price)}، دون تحصيل`)) : t("Free", "مجاني")].join(" · ")}
                    >
                      <span className="flex flex-col items-end gap-1">
                        {Number(r.price) > 0 ? <MethodBadge method={r.method} /> : <Badge>{t("Free", "مجاني")}</Badge>}
                        {d.theme?.id === r.theme_id && <Badge tone="primary">{t("In use", "مستخدم")}</Badge>}
                      </span>
                    </Item>
                  ))}
                </Part>
              )}
              {d.planHistory && (
                <Part title={t("Plan history", "سجل الباقة")} count={d.planHistory.count} empty={t("No plan given yet.", "لم تُعطَ باقة بعد.")}>
                  {d.planHistory.rows.map((r) => (
                    <Item key={r.id} lead={<span className="font-medium"><ActivityText row={r} /></span>} sub={[f.dateTime(r.at), r.staffName ?? "", r.reason ?? ""].filter(Boolean).join(" · ")} />
                  ))}
                </Part>
              )}
              {d.tickets && (
                <Part
                  title={t("Tickets", "التذاكر")}
                  count={d.tickets.count}
                  all={[
                    { href: `/diwan/tickets?shop=${id}`, label: t("Support tickets", "تذاكر الدعم") },
                    { href: `/diwan/feedback?shop=${id}`, label: t("Bugs and ideas", "الأخطاء والأفكار") },
                  ]}
                  empty={t("No tickets yet.", "لا توجد تذاكر بعد.")}
                >
                  {d.tickets.rows.map((r) => (
                    <Item
                      key={r.number}
                      lead={
                        <Link href={ticketHref(r.kind, r.number)} className="font-semibold hover:text-primary hover:underline">
                          <span dir="ltr" className="text-primary">#{r.number}</span>{" "}
                          <bdi>{r.subject}</bdi>
                        </Link>
                      }
                      sub={[
                        r.kind !== "support" ? t(KIND[r.kind].en, KIND[r.kind].ar) : "",
                        t(PRIORITY[r.priority]?.en ?? r.priority, PRIORITY[r.priority]?.ar ?? r.priority),
                        t(`updated ${f.ago(r.updated_at)}`, `آخر تحديث ${f.ago(r.updated_at)}`),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    >
                      {TICKET_STATUS[r.status] && <Badge tone={TICKET_STATUS[r.status].tone}>{t(TICKET_STATUS[r.status].en, TICKET_STATUS[r.status].ar)}</Badge>}
                    </Item>
                  ))}
                </Part>
              )}
              {d.documents && (
                <Part
                  title={t("Documents", "المستندات")}
                  count={d.documents.count}
                  all={[{ href: `/diwan/documents?shop=${id}&status=all`, label: t("See all", "عرض الكل") }]}
                  empty={t("No documents sent yet.", "لم تُرسل أي مستندات بعد.")}
                >
                  {d.documents.rows.map((r) => (
                    <Item
                      key={r.id}
                      lead={
                        <Link href={`/diwan/documents?shop=${id}&status=all#doc-${r.id}`} className="font-semibold hover:text-primary hover:underline">
                          {docName(r.kind)} <span dir="ltr" className="text-muted">#{String(r.seq).padStart(3, "0")}</span>
                        </Link>
                      }
                      sub={
                        r.removed_at
                          ? t(`sent ${f.date(r.created_at)} · removed ${f.date(r.removed_at)}`, `أُرسل ${f.date(r.created_at)} · حُذف ${f.date(r.removed_at)}`)
                          : t(`sent ${f.date(r.created_at)}`, `أُرسل ${f.date(r.created_at)}`)
                      }
                    >
                      <div className="flex flex-col items-end gap-1">
                        <Badge tone={docTone[r.status]}>{docStatus(r.status)}</Badge>
                        {r.removed_at && <Badge tone="grey">{t("Removed by the merchant", "حذفه التاجر")}</Badge>}
                      </div>
                    </Item>
                  ))}
                </Part>
              )}
              {d.reports && (
                <Part
                  title={t("Reports about this store", "بلاغات عن هذا المتجر")}
                  count={d.reports.count}
                  all={[{ href: `/diwan/complaints?shop=${id}`, label: t("See all", "عرض الكل") }]}
                  empty={t("No reports about this store.", "لا توجد بلاغات عن هذا المتجر.")}
                >
                  {d.reports.rows.map((r) => (
                    <Item
                      key={r.id}
                      lead={<b>{REASON_WORDS[r.reason] ? t(REASON_WORDS[r.reason].en, REASON_WORDS[r.reason].ar) : r.reason}</b>}
                      sub={[f.date(r.created_at), r.reporter_kind === "staff" ? t("found by staff", "وجده الفريق") : t("from a customer", "من عميل")].join(" · ")}
                    >
                      <Badge tone={reportTone[r.status]}>{reportStatus(r.status)}</Badge>
                    </Item>
                  ))}
                </Part>
              )}
              {d.deletions && (
                <Part title={t("Deleted orders", "الطلبات المحذوفة")} count={d.deletions.count} empty={t("No orders deleted.", "لم تُحذف أي طلبات.")}>
                  {d.deletions.rows.map((r, i) => (
                    <Item key={`${r.order_no}-${i}`} lead={<b dir="ltr">#{r.order_no}</b>} sub={[f.dateTime(r.deleted_at), r.deleted_by].filter(Boolean).join(" · ")}>
                      <span dir="auto" className="max-w-[12rem] truncate text-xs text-muted ltr:text-left rtl:text-right">{r.reason}</span>
                    </Item>
                  ))}
                </Part>
              )}
              {/* its customers' return requests: how many and where each stands, never who asked or for what */}
              {d.returns && (
                <Part title={t("Return requests", "طلبات الإرجاع")} count={d.returns.count} empty={t("No return requests yet.", "لا توجد طلبات إرجاع بعد.")}>
                  {d.returns.rows.map((r) => (
                    <Item key={r.id} lead={<b dir="ltr">#{r.order_no}</b>} sub={f.dateTime(r.created_at)}>
                      <span className="text-xs font-semibold text-muted">{r.status === "requested" ? t("Waiting for the merchant", "بانتظار رد التاجر") : RETURN_STATE_WORDS[r.status][lang]}</span>
                    </Item>
                  ))}
                </Part>
              )}
              {/* what the merchant did: signing in, password and email changes, setup steps, going live... */}
              {d.merchantLog && (
              <Part
                wide
                title={t("Merchant log", "سجل التاجر")}
                count={d.merchantLog.count}
                all={[{ href: `/diwan/merchant-log?shop=${id}`, label: t("See all", "عرض الكل") }]}
                empty={t("Nothing logged yet.", "لا يوجد شيء مسجّل بعد.")}
              >
                {d.merchantLog.rows.slice(0, 5).map((r) => (
                  <Item key={r.id} lead={<span className="font-medium"><MerchantLineText row={r} t={t} lang={lang} /></span>} sub={f.dateTime(r.at)} />
                ))}
              </Part>
              )}
              {d.activity && (
                <Part
                  wide
                  title={t("Staff log about this store", "سجل الفريق عن هذا المتجر")}
                  count={d.activity.count}
                  all={[{ href: `/diwan/activity?shop=${id}`, label: t("See all", "عرض الكل") }]}
                  empty={t("Nothing logged yet.", "لا يوجد نشاط مسجّل بعد.")}
                >
                  {d.activity.rows.slice(0, 5).map((r) => (
                    <Item key={r.id} lead={<span className="font-medium"><ActivityText row={r} /></span>} sub={[f.dateTime(r.at), r.staffName ?? "", r.reason ?? ""].filter(Boolean).join(" · ")} />
                  ))}
                </Part>
              )}
            </div>
          </>
        );
      }}
    </Loaded>
  );
}

/** The store's short history (the mock-up's «السجل», html:1423, and its .logline, html:412-413): a line each, its time,
    a small Lavender diamond, then what happened. What the merchant did and what the team did are put together, newest
    first, the team's lines starting with who did it. The time is the hour today, «أمس» yesterday, else the date. */
function History({ merchant, staff }: { merchant: MerchantLine[]; staff: ActivityRow[] }) {
  const t = useT();
  const f = useFmt();
  const { lang } = usePrefs();
  const lines = [
    ...merchant.map((r) => ({ key: `m${r.id}`, at: r.at, what: <MerchantLineText row={r} t={t} lang={lang} /> })),
    ...staff.map((r) => ({
      key: `s${r.id}`,
      at: r.at,
      what: (
        <>
          {r.staffName && <b>{r.staffName} · </b>}
          <ActivityText row={r} />
        </>
      ),
    })),
  ]
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
    /* the server sends the newest 8 of each (HISTORY in its route), so none between them is missing */
    .slice(0, 8);
  const when = (v: string) => {
    const ago = jordanDaysAgo(new Date(v).getTime());
    if (ago === 0) return dateText(v, lang, "time24");
    if (ago === 1) return t("Yesterday", "أمس");
    return f.date(v);
  };
  return (
    <section aria-labelledby="shop-history" className="mb-6">
      <h3 id="shop-history" className="mb-2 text-[14px] font-semibold">
        {t("History", "السجل")}
      </h3>
      {lines.length ? (
        <div className={`${card} max-w-[820px] py-1`}>
          {lines.map((l) => (
            <div key={l.key} className="grid grid-cols-[70px_18px_1fr] gap-2.5 border-b border-dk-line py-2.5 text-[13px] last:border-0">
              <span className="whitespace-nowrap text-dk-muted">{when(l.at)}</span>
              <i aria-hidden className="mt-[5px] h-2.5 w-2.5 rotate-45 bg-brand" />
              <div className="min-w-0">{l.what}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className="max-w-[820px]">
          <Empty title={t("Nothing logged yet.", "لا يوجد شيء مسجّل بعد.")} compact />
        </div>
      )}
    </section>
  );
}

const actionIcons: Record<string, React.ReactNode> = {
  plan: (
    <>
      <path d="M12 3 4 7.5l8 4.5 8-4.5L12 3Z" />
      <path d="m4 12 8 4.5 8-4.5M4 16.5 12 21l8-4.5" />
    </>
  ),
  mail: (
    <>
      <path d="M4 6h16v12H4z" />
      <path d="m4 7 8 6 8-6" />
    </>
  ),
  cash: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <circle cx="12" cy="12" r="2.5" />
    </>
  ),
  key: (
    <>
      <circle cx="8" cy="15" r="4" />
      <path d="m11 12 9-9M17 6l3 3" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  unlock: (
    <>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 7.5-2" />
    </>
  ),
};

/** One action for the store: a large, clear button with its mark, its name and a line on what it does */
function ActionCard({ icon, title, line, onClick, danger = false }: { icon: string; title: string; line: string; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      /* the mock-up's card (html:118-119): white, a thin Silver line, 18px corners, lifting 3px under the pointer; the
         suspend card in the soft red of the mock-up's «إيقاف المتجر» button (.btn--bad) */
      className={`group flex min-h-[5.5rem] items-start gap-3.5 rounded-[18px] border bg-white p-4 text-start transition-[transform,box-shadow,border-color] duration-[350ms] [transition-timing-function:var(--dk-ease)] hover:-translate-y-[3px] hover:shadow-[var(--dk-shadow)] focus-visible:outline-none focus-visible:ring-2 motion-reduce:hover:translate-y-0 ${
        danger ? "border-dk-bad/30 hover:border-dk-bad/60 focus-visible:ring-dk-bad" : "border-dk-line hover:border-brand/50 focus-visible:ring-primary"
      }`}
    >
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-[12px] ${danger ? "bg-dk-bad-tint text-dk-bad" : "bg-dk-tint text-dk-brand-ink"}`}>
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          {actionIcons[icon]}
        </svg>
      </span>
      <span className="min-w-0">
        <span className={`block text-[15px] font-bold ${danger ? "text-dk-bad" : ""}`}>{title}</span>
        <span className="mt-0.5 block text-sm leading-snug text-dk-muted">{line}</span>
      </span>
    </button>
  );
}

/** The store's plan: its name, price, paid until, and what it used of its limits; or its free start */
function PlanInfo({ p }: { p: MerchantPlan }) {
  const t = useT();
  const f = useFmt();
  const mb = (n: number) => (n >= 1_000_000_000 ? `${Math.round(n / 100_000_000) / 10} GB` : `${Math.round(n / 1_000_000)} MB`);
  const of = (used: string, limit: string) => (
    <span dir="ltr" className="tabular-nums">
      {used} / {limit}
    </span>
  );
  return (
    <Info title={t("Plan", "الباقة")}>
      {p.free ? (
        <>
          <Line k={t("Plan", "الباقة")} v={t("None yet (free start)", "لا باقة بعد (بداية مجانية)")} />
          <Line k={t("Free orders used", "الطلبات المجانية المستخدمة")} v={of(f.num(p.free.used), f.num(p.free.total))} />
          {p.free.done && (
            <Line
              k={p.free.paused ? t("New orders", "الطلبات الجديدة") : t("Time to choose a plan", "المدة لاختيار باقة")}
              v={
                <span className="inline-flex flex-wrap items-center gap-1.5">
                  <Badge tone={p.free.paused ? "red" : "amber"}>{p.free.paused ? t("Paused", "متوقفة مؤقتًا") : timeLeftText(t, p.free.endsAt)}</Badge>
                  {p.free.endsAt && f.dateTime(p.free.endsAt)}
                </span>
              }
            />
          )}
        </>
      ) : (
        <>
          <Line k={t("Plan", "الباقة")} v={`${t(PLAN_NAMES[p.plan].en, PLAN_NAMES[p.plan].ar)} · ${f.jod(p.price)}`} />
          <Line k={t("Since", "منذ")} v={f.date(p.since)} />
          <Line
            k={t("Paid until", "مدفوعة حتى")}
            v={
              <span className="inline-flex flex-wrap items-center gap-1.5">
                {p.paidUntil ? f.date(p.paidUntil) : t("Not set", "غير محدد")}
                {p.renewal?.state === "ending" && <Badge tone="amber">{t("Ending soon", "تنتهي قريبًا")}</Badge>}
                {p.overdue && <Badge tone="red">{p.renewal?.state === "paused" ? t("Orders paused", "الطلبات متوقفة") : t("Overdue", "متأخرة")}</Badge>}
              </span>
            }
          />
          {p.active !== p.plan && <Line k={t("Limits now", "الحدود الآن")} v={t(PLAN_NAMES[p.active].en, PLAN_NAMES[p.active].ar)} />}
        </>
      )}
      <Line k={t("Products", "المنتجات")} v={of(f.num(p.used.products), f.num(p.limits.products))} />
      <Line k={t("Pictures", "الصور")} v={of(mb(p.used.pictureBytes), mb(p.pictureBytes))} />
      <Line k={t("Campaign emails this month", "رسائل الحملات هذا الشهر")} v={of(f.num(p.used.campaignEmails), f.num(p.limits.campaignEmails))} />
    </Info>
  );
}

function Info({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className={card}>
      <h2 className="mb-3 font-bold">{title}</h2>
      <dl className="space-y-2 text-sm">{children}</dl>
    </section>
  );
}

/** "Theme in use": its name (to the Themes page, for staff who may open it), and whether it is free or bought. A store
    that never chose a theme uses Bastah's default design, so it shows that one's name. */
function ThemeLine({ theme: th, link }: { theme: ThemeInUse; link: boolean }) {
  const t = useT();
  const n = th.name ?? findTheme(th.id)?.name;
  const name = (n && t(n.en, n.ar)) || th.id;
  const how =
    th.how === "bought" ? <Badge tone="primary">{t("Bought", "مُشترى")}</Badge>
    /* a paid theme with no purchase: customers see the store with the free theme (server/publicStore.ts) */
    : th.how === "not_bought" && th.shownFree ? <Badge tone="amber">{t("No purchase recorded: customers see the free theme", "لا يوجد شراء مسجّل: يرى العملاء الثيم المجاني")}</Badge>
    : th.how === "not_bought" ? <Badge tone="amber">{t("No purchase recorded", "لا يوجد شراء مسجّل")}</Badge>
    : <Badge tone="green">{t("Free", "مجاني")}</Badge>;
  return (
    <Line
      k={t("Theme in use", "الثيم المستخدم")}
      v={
        <span className="inline-flex flex-wrap items-center justify-end gap-x-2 gap-y-1">
          {link && th.kind !== "removed" ? (
            <Link href="/diwan/themes" className="text-primary hover:underline">
              <bdi>{name}</bdi>
            </Link>
          ) : (
            <bdi>{name}</bdi>
          )}
          {how}
          {th.kind === "removed" && <span className="w-full text-xs font-normal text-muted">{t("No longer in the theme list", "لم يعد في قائمة الثيمات")}</span>}
        </span>
      }
    />
  );
}

/* where a store's own domain stands, in the words the merchant sees on his Store link page (components/CustomDomainCard.tsx) */
function domainStateText(t: (en: string, ar: string) => string, s: DomainState, problem: DomainError | null): string {
  if (s === "active") return t("Working", "يعمل");
  if (s === "found") return t("Record found, certificate not ready yet", "تم العثور على السجل، الشهادة لم تجهز بعد");
  if (s === "pending") return t("Waiting for its DNS record", "بانتظار سجل DNS");
  return problem === "taken"
    ? t("Error: another store connected it first", "خطأ: ربطه متجر آخر أولًا")
    : problem === "elsewhere"
      ? t("Error: its record points elsewhere", "خطأ: سجله يشير إلى مكان آخر")
      : problem === "www"
        ? t("Error: its www record is wrong", "خطأ: سجل www غير صحيح")
        : t("Error: it points to another server", "خطأ: يشير إلى خادم آخر");
}

/* how the merchant heard about Bastah, in words (his own words with «أخرى» in quotes) */
function heardText(t: (en: string, ar: string) => string, sh: Shop): string {
  const a = sh.heard_about;
  if (!a) return sh.heard_about_at ? t("Not asked (older account)", "لم يُسأل (حساب أقدم)") : t("Not answered yet", "لم يجب بعد");
  if (a === "skip") return t("Skipped the question", "تخطّى السؤال");
  if (a === "other") return sh.heard_about_note ? t(`Other: “${sh.heard_about_note}”`, `أخرى: «${sh.heard_about_note}»`) : t("Other", "أخرى");
  return sh.heard_label ? t(sh.heard_label.en, sh.heard_label.ar) : t(`${a} (a choice since removed)`, `${a} (خيار محذوف)`);
}

function Line({ k, v, ltr }: { k: string; v: React.ReactNode; ltr?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="shrink-0 text-muted">{k}</dt>
      <dd className="min-w-0 break-words text-end font-medium" dir={ltr ? "ltr" : undefined}>
        {typeof v === "string" && v ? <bdi>{v}</bdi> : v || "-"}
      </dd>
    </div>
  );
}

/** A part of the store's history: its title and count, its newest rows, and the links to the full lists */
function Part({ title, count, note, all, empty, wide, children }: { title: string; count: number; note?: string; all?: { href: string; label: string }[]; empty: string; wide?: boolean; children: React.ReactNode }) {
  const t = useT();
  const f = useFmt();
  return (
    <section className={`${card} flex flex-col p-0 ${wide ? "lg:col-span-2" : ""}`}>
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-fg/[0.07] px-5 py-3.5">
        <h3 className="font-bold">{title}</h3>
        <span className="rounded-full bg-fg/[0.06] px-2 py-0.5 text-xs font-semibold tabular-nums text-muted">{f.num(count)}</span>
        {note && <span className="text-xs text-muted">{note}</span>}
        {!!count && !!all?.length && (
          <span className="ms-auto flex flex-wrap gap-3">
            {all.map((a) => (
              <Link key={a.href} href={a.href} className="text-sm font-semibold text-primary hover:underline">
                {a.label}
              </Link>
            ))}
          </span>
        )}
      </header>
      {count ? (
        <ul className="divide-y divide-fg/[0.06]">{children}</ul>
      ) : (
        <div className="p-4">
          <Empty title={empty} compact />
        </div>
      )}
      {count > 5 && <p className="border-t border-fg/[0.06] px-5 py-2 text-xs text-muted">{t(`The newest 5 of ${f.num(count)}`, `أحدث 5 من ${f.num(count)}`)}</p>}
    </section>
  );
}

function Item({ lead, sub, children }: { lead: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <li className="flex flex-wrap items-start gap-x-3 gap-y-2 px-5 py-3 text-sm">
      {/* on a phone what is beside it goes under it, when the words would have no room */}
      <div className="min-w-[10rem] flex-1">
        <div className="break-words">{lead}</div>
        {sub && <p className="mt-0.5 break-words text-xs text-muted">{sub}</p>}
      </div>
      {children && <div className="shrink-0">{children}</div>}
    </li>
  );
}

/* ---------------- actions ---------------- */

function ActionPanel({ panel, d, close, done }: { panel: Exclude<Panel, null>; d: Detail; close: () => void; done: (shop?: Partial<Shop>) => void }) {
  const t = useT();
  const f = useFmt();
  const sh = d.shop;
  const base = `/api/diwan/shops/${sh.id}`;
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [pay, setPay] = useState({ amount: "", method: "cliq", reference: "", paidOn: storeToday() });
  /* how many months a payment adds to "paid until" (0: none) and the plan it is for ("" while none is picked) */
  const [months, setMonths] = useState("1");
  const [payPlan, setPayPlan] = useState<string>(sh.plan ?? "");
  /* the plan as this form showed it when it opened, sent as `was`: the page can load again under an open form (a payment
     corrected), and what is typed here still goes by the older one, so a change made meanwhile is refused, not undone */
  const [opened] = useState({ plan: sh.plan, paidUntil: sh.plan_paid_until, day: sh.plan_day });
  const was = { plan: opened.plan, paidUntil: opened.paidUntil };
  /* the plan panel: the plan given ("" none) and its last paid day */
  const [planTo, setPlanTo] = useState<string>(sh.plan ?? "");
  const [until, setUntil] = useState(sh.plan_paid_until ?? "");
  const [busy, setBusy] = useState(false);
  /* every action here needs the staff member's own password with it (server/staffConfirm.ts passwordAgain) */
  const [myPassword, setMyPassword] = useState("");
  /* the boxes can't change while it goes: words typed then would be lost as the panel closes */
  const hold = useSaveHold<HTMLElement>(busy);
  /* a second press before the first answer is ignored at once (the busy state can arrive a frame late) */
  const sending = useRef(false);
  /* this form's key for a payment: the server saves one payment per key, however many times it arrives */
  const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, "0")).join("");
  const [payKey, setPayKey] = useState(newKey);
  /* the payment he was told is recorded already: confirming that same one again records it as another */
  const [twinTold, setTwinTold] = useState("");
  const [error, setError] = useState("");
  useUnsaved({ reason, note, pay, months, payPlan, planTo, until }, 0, busy, "panel");

  const errors: Record<string, string> = {
    "reason-needed": t("Write a reason (at least 5 characters).", "اكتب السبب (5 أحرف على الأقل)."),
    invalid: t("Check the fields.", "تحقق من الحقول."),
    already: t("Already done.", "تم ذلك بالفعل."),
    /* Mark a payment pressed again with other details after an answer that never came: the first one is saved */
    "key-used": t("A payment from this form was already saved, with other details. Reload the page to see it, and edit it there if it is wrong.", "حُفظت دفعة من هذا النموذج من قبل بتفاصيل أخرى. أعد تحميل الصفحة لتراها، وعدّلها من هناك إن كانت خاطئة."),
    "not-allowed": t("Your role can't do this.", "صلاحياتك لا تسمح بذلك."),
    "key-used-plan": t("This payment was already saved, with other months or another plan. Reload the page, then set the plan and “Paid until” with “Change the plan”.", "حُفظت هذه الدفعة من قبل بعدد أشهر آخر أو باقة أخرى. أعد تحميل الصفحة، ثم اضبط الباقة و«مدفوعة حتى» من «تغيير الباقة»."),
    changed: t("Someone changed this store's plan meanwhile. Reload the page and try again.", "غيّر أحد باقة هذا المتجر في هذه الأثناء. أعد تحميل الصفحة وحاول مجددًا."),
    "same-payment": t(
      "A payment with this amount, method, date and reference is already recorded for this store. If this is another payment, press Confirm again.",
      "سُجلت لهذا المتجر من قبل دفعة بهذا المبلغ والطريقة والتاريخ والمرجع. إذا كانت هذه دفعة أخرى، فاضغط «تأكيد» مرة أخرى.",
    ),
    "no-plan": t("Choose the plan this payment is for.", "اختر الباقة التي تخصها هذه الدفعة."),
  };

  /* shop: what the store's state is once the server said yes, for the page to show before it has loaded again */
  const go = async (url: string, body: unknown, shop?: Partial<Shop>) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError("");
    const r = await send(url, "POST", { ...(body as object), myPassword });
    sending.current = false;
    setBusy(false);
    if (r.data?.result === "same-payment") setTwinTold(JSON.stringify(pay));
    if (!r.ok) return setError(passwordAgainWords(t, r.data) ?? errors[r.data?.about === "plan" ? "key-used-plan" : r.data?.result] ?? saveFailWords(t, saveFail(r)));
    setMyPassword("");
    /* the next payment marked from this form is a new one */
    setPayKey(newKey());
    setTwinTold("");
    done(shop);
  };

  const reasonBox = (label: string, required = true) => (
    <label className="block">
      <span className="mb-1 block text-sm font-medium">
        {label}
        {required && " *"}
      </span>
      {/* dir="auto": a reason written in Arabic runs right to left from its first letter */}
      <textarea rows={2} maxLength={STAFF_TEXT.reason} dir="auto" value={reason} onChange={(e) => setReason(e.target.value)} className={area} />
    </label>
  );

  let title = "";
  let body: React.ReactNode = null;
  let submit: () => void = () => {};
  let ok = true;
  let danger = false;

  if (panel === "suspend") {
    title = t("Suspend this store", "إيقاف هذا المتجر");
    danger = true;
    ok = reason.trim().length >= 5;
    body = (
      <>
        <p className="text-sm text-muted">
          {t(
            "The merchant is signed out everywhere, can't sign in and can't save anything until the store is reactivated.",
            "يُسجَّل خروج التاجر من كل الأجهزة، ولا يستطيع الدخول أو الحفظ حتى يُعاد تفعيل المتجر.",
          )}
        </p>
        {/* the merchant reads it word for word on the suspended-store page (components/SuspendedNotice.tsx) */}
        <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-sm text-amber-800">
          {t(
            "The merchant sees this reason exactly as you write it: when they try to sign in, in any tab they had open, and in their notifications. Write it for them, calmly and clearly, and say what they can do.",
            "يرى التاجر هذا السبب كما تكتبه تمامًا: عند محاولة الدخول، وفي أي صفحة كانت مفتوحة لديه، وفي إشعاراته. اكتبه موجّهًا إليه بهدوء ووضوح، واذكر ما يمكنه فعله.",
          )}
        </p>
        {reasonBox(t("Reason shown to the merchant", "السبب الذي يظهر للتاجر"))}
      </>
    );
    submit = () =>
      go(`${base}/status`, { action: "suspend", reason }, { shop_status: "suspended", status: "suspended", suspend_reason: reason.trim(), suspended_at: new Date().toISOString() });
  } else if (panel === "reactivate") {
    title = t("Reactivate this store", "إعادة تفعيل هذا المتجر");
    body = reasonBox(t("Note (optional)", "ملاحظة (اختياري)"), false);
    submit = () =>
      go(`${base}/status`, { action: "reactivate", reason }, { shop_status: "active", status: sh.paused ? "paused" : "open", suspend_reason: null, suspended_at: null });
  } else if (panel === "totp") {
    title = t("Turn off the merchant's 2-step code", "إيقاف رمز التحقق للتاجر");
    ok = reason.trim().length >= 5;
    body = (
      <>
        <p className="text-sm text-muted">
          {t(
            "Only after checking it is really the owner (for example a call to the mobile on the account). Their next sign-in needs only the password. The merchant is told in Bastah and by email.",
            "فقط بعد التأكد من أنه المالك فعلًا (مثلًا باتصال على جوال الحساب). يحتاج دخوله التالي إلى كلمة المرور فقط. يُبلَّغ التاجر بذلك في بسطة وبالبريد.",
          )}
        </p>
        {reasonBox(t("How you checked it is the owner", "كيف تأكدت من أنه المالك"))}
      </>
    );
    submit = () => go(`${base}/totp`, { reason });
  } else if (panel === "plan") {
    title = t("Change the store's plan", "تغيير باقة المتجر");
    ok = (planTo || null) !== opened.plan || (until || null) !== opened.paidUntil;
    body = (
      <>
        {!planTo && d.noPlan?.done && (
          <p role="alert" className="text-sm font-semibold text-red-600">
            {d.noPlan.paused
              ? t("This store already used its free start: its new orders pause at once.", "استخدم هذا المتجر بدايته المجانية من قبل: تتوقف طلباته الجديدة فورًا.")
              : d.noPlan.endsAt
                ? t(`This store already used its free orders: its new orders pause on ${f.dateTime(d.noPlan.endsAt)}.`, `استخدم هذا المتجر طلباته المجانية من قبل: تتوقف طلباته الجديدة في ${f.dateTime(d.noPlan.endsAt)}.`)
                : t("This store already has all its free orders: its days to choose a plan start now, then its new orders pause.", "استخدم هذا المتجر كل طلباته المجانية: تبدأ الآن أيام اختيار الباقة، ثم تتوقف طلباته الجديدة.")}
          </p>
        )}
        <p className="text-sm text-muted">
          {!planTo ? t("Counts at once. Nothing in the store is deleted.", "يسري فورًا. لا يُحذف شيء من المتجر.") : t(
            "Counts at once. A lower plan never deletes anything and never stops the store selling: it only stops adding more, and pauses what the plan doesn't have.",
            "يسري فورًا. الباقة الأقل لا تحذف شيئًا ولا توقف البيع أبدًا: تمنع إضافة المزيد فقط، وتوقف مؤقتًا ما ليس ضمنها.",
          )}
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{t("Plan", "الباقة")}</span>
            <Select
              label={t("Plan", "الباقة")}
              value={planTo}
              onChange={(v) => {
                setPlanTo(v);
                if (!v) setUntil("");
              }}
              className="w-full"
              options={[{ value: "", label: t("None (free start)", "بلا باقة (بداية مجانية)") }, ...PLAN_IDS.map((x) => ({ value: x, label: t(PLAN_NAMES[x].en, PLAN_NAMES[x].ar) }))]}
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{t("Paid until (the last day)", "مدفوعة حتى (آخر يوم)")}</span>
            <input type="date" value={until} min="2020-01-01" max="2100-12-31" disabled={!planTo} onChange={(e) => setUntil(e.target.value)} className={`${field} disabled:opacity-50`} />
          </label>
        </div>
        <input maxLength={STAFF_TEXT.payNote} dir="auto" placeholder={t("Note (optional)", "ملاحظة (اختياري)")} value={note} onChange={(e) => setNote(e.target.value)} className={field} />
      </>
    );
    submit = () => go(`${base}/plan`, { plan: planTo || null, paidUntil: until || null, note, was });
  } else if (panel === "paid") {
    /* "paid until" after this payment: shown, and sent with it (the server saves this date or nothing) */
    const paidTo = extendPaidUntil(opened.paidUntil, Number(months), storeToday(), opened.day);
    title = t("Mark a payment as received", "تسجيل دفعة مستلمة");
    ok = /^\d{1,7}(\.\d{1,3})?$/.test(pay.amount) && Number(pay.amount) > 0 && !!pay.paidOn && pay.paidOn <= storeToday() && (months === "0" || isPlanId(payPlan));
    const P = (k: keyof typeof pay) => (v: string) => setPay((x) => ({ ...x, [k]: v }));
    body = (
      <>
        {/* the number the merchant writes in his transfer note, to check the money is from this store */}
        {sh.store_number != null && (
          <p className="text-sm text-muted">
            {t("This store's number, to match the transfer note:", "رقم هذا المتجر، لمطابقته مع ملاحظة التحويل:")}{" "}
            <bdi dir="ltr" className="font-semibold tabular-nums text-fg">
              {sh.store_number}
            </bdi>
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{t("Amount (JOD) *", "المبلغ (د.أ) *")}</span>
            <input inputMode="decimal" dir="ltr" value={pay.amount} onChange={(e) => P("amount")(typedMoney(e.target.value))} className={field} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{t("Method *", "الطريقة *")}</span>
            <MethodSelect value={pay.method} onChange={P("method")} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{t("Paid on *", "تاريخ الدفع *")}</span>
            <input type="date" value={pay.paidOn} max={storeToday()} onChange={(e) => P("paidOn")(e.target.value)} className={field} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{t("Reference", "المرجع")}</span>
            <input maxLength={STAFF_TEXT.reference} dir="ltr" value={pay.reference} onChange={(e) => P("reference")(e.target.value)} className={field} />
          </label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{t("Pays for", "تدفع عن")}</span>
            <Select
              label={t("Pays for", "تدفع عن")}
              value={months}
              onChange={setMonths}
              className="w-full"
              options={[
                { value: "0", label: t("Nothing on the plan", "لا شيء من الباقة") },
                ...[1, 2, 3, 6, 12].map((n) => ({ value: String(n), label: t(spanText(n, "month", "en"), spanText(n, "month", "ar")) })),
              ]}
            />
          </label>
          {months !== "0" && (
            <label className="block text-sm">
              <span className="mb-1 block font-medium">{t("Plan *", "الباقة *")}</span>
              <Select
                label={t("Plan", "الباقة")}
                value={payPlan}
                onChange={setPayPlan}
                className="w-full"
                options={[...(payPlan ? [] : [{ value: "", label: t("Choose the plan", "اختر الباقة") }]), ...PLAN_IDS.map((x) => ({ value: x, label: t(PLAN_NAMES[x].en, PLAN_NAMES[x].ar) }))]}
              />
            </label>
          )}
        </div>
        {months !== "0" && isPlanId(payPlan) && (
          <p className="text-sm text-muted">
            {t("Paid until after this payment:", "مدفوعة حتى، بعد هذه الدفعة:")} <b className="text-fg">{f.date(paidTo)}</b>
          </p>
        )}
        <input maxLength={STAFF_TEXT.payNote} dir="auto" placeholder={t("Note (optional)", "ملاحظة (اختياري)")} value={note} onChange={(e) => setNote(e.target.value)} className={field} />
      </>
    );
    /* with months, it also moves "paid until" on (components/plans.ts extendPaidUntil, worked out again on the server) */
    submit = () => go(`${base}/payments`, { ...pay, note, key: payKey, again: twinTold === JSON.stringify(pay), months: Number(months), ...(months !== "0" ? { plan: payPlan, was, until: paidTo } : {}) });
  }

  return (
    <section ref={hold} className={`${card} mb-6 space-y-4 ring-2 ${danger ? "ring-red-500/40" : "ring-primary/30"}`}>
      <h2 className="text-lg font-bold">{title}</h2>
      {body}
      <div className="max-w-sm">
        <OwnPasswordField t={t} value={myPassword} onChange={setMyPassword} />
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Btn kind={danger ? "danger" : "primary"} disabled={busy || !ok || !myPassword} onClick={submit}>
          {busy ? t("Working…", "جارٍ التنفيذ…") : t("Confirm", "تأكيد")}
        </Btn>
        <Btn kind="ghost" onClick={close}>
          {t("Cancel", "إلغاء")}
        </Btn>
      </div>
    </section>
  );
}
