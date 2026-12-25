"use client";

import { LIMITS, wholeIn } from "@/components/diwan/platformSettings";
import { ARCHIVE_HOURS } from "@/components/orderArchive";
import { boardCopy } from "@/components/ordersContent";
import { RETURN_DAYS_MAX } from "@/components/returnRules";
import { latin } from "@/components/digits";
import { countNum } from "@/components/arCount";
import { field, useT } from "@/components/diwan/ui";
import { type Entry, OnOffLine, Section, Switch, SwitchRow, useBox, useSaver } from "./parts";

/* The cards about a store's orders: the archive, returns, and the emails its customers get */

/* The merchants' order archive (components/orderArchive.ts): whether the Orders page has one (off: every order stays on
   the board, the Archive page and its drop box go away and the server refuses to archive), and the time a delivered order
   leaves the board by itself until a merchant chooses his own on his Archive page. The time is a sample (owner, 13 Dec
   2026: not decided). Orders already archived come back to the board while it is off; nothing is deleted. */
export function OrderArchive({ e }: { e: Entry<"order_archive"> }) {
  const t = useT();
  const s = useSaver("order_archive", e);
  const on = s.value.on;
  /* the same words the merchant reads on his Archive page */
  const when = (h: number) => t(boardCopy.en.archiveWhen(h), boardCopy.ar.archiveWhen(h));
  return (
    <Section
      title={t("Order archive", "أرشيف الطلبات")}
      sub={t("Delivered orders leave the merchant's order board for the archive: when he drags them there, or by themselves after a time. Off: there is no archive and every order stays on the board.", "تنتقل الطلبات المسلَّمة من لوحة طلبات التاجر إلى الأرشيف: عندما يسحبها إليه، أو وحدها بعد مدة. عند الإيقاف: لا يوجد أرشيف وتبقى كل الطلبات على اللوحة.")}
      s={s}
      onSave={() => s.save()}
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">{t("The archive", "الأرشيف")}</p>
          <p className={`text-xs font-semibold ${on ? "text-success" : "text-muted"}`}>{on ? t("On", "مفعّل") : t("Off", "متوقف")}</p>
        </div>
        <Switch on={on} label={t("The archive", "الأرشيف")} onFlip={() => s.setValue({ ...s.value, on: !on })} />
      </div>
      <div>
        <label htmlFor="order-archive-hours" className="mb-1 block text-xs font-semibold text-muted">{t("A store starts with (sample)", "يبدأ المتجر بـ (قيمة مبدئية)")}</label>
        <select id="order-archive-hours" className={`${field} w-auto`} disabled={!on} value={s.value.hours} onChange={(x) => s.setValue({ ...s.value, hours: Number(x.target.value) })}>
          {ARCHIVE_HOURS.map((h) => <option key={h} value={h}>{when(h)}</option>)}
        </select>
        <p className="mt-1 text-xs text-muted">{t("A merchant can choose his own time on his Archive page; this is used until he does.", "يستطيع التاجر اختيار مدته من صفحة الأرشيف؛ وتُستخدم هذه حتى يختار.")}</p>
      </div>
    </Section>
  );
}

/* Return requests («طلبات الإرجاع», server/returns.ts): the whole feature on or off, and what a store starts with until its
   merchant chooses on his own page: whether customers may ask, and for how many days after delivery (7: the owner's
   number, 22 Dec 2026). Off: the server refuses every request and step; nothing is deleted. */
export function OrderReturnsCard({ e }: { e: Entry<"order_returns"> }) {
  const t = useT();
  const s = useSaver("order_returns", e);
  const { on, ask, days } = s.value;
  return (
    <Section
      title={t("Return requests", "طلبات الإرجاع")}
      sub={t("Customers ask to return products of a delivered order, and the merchant answers. Off: no store takes or handles return requests, and the ones already sent stay as they are.", "يطلب العملاء إرجاع منتجات من طلب وصلهم، ويرد التاجر. عند الإيقاف: لا يستقبل أي متجر طلبات إرجاع ولا يعالجها، وتبقى الطلبات المرسلة كما هي.")}
      s={s}
      onSave={() => s.save()}
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">{t("Return requests", "طلبات الإرجاع")}</p>
          <p className={`text-xs font-semibold ${on ? "text-success" : "text-muted"}`}>{on ? t("On", "مفعّل") : t("Off", "متوقف")}</p>
        </div>
        <Switch on={on} label={t("Return requests", "طلبات الإرجاع")} onFlip={() => s.setValue({ ...s.value, on: !on })} />
      </div>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">{t("A new store starts with customers able to ask", "يبدأ المتجر الجديد بالسماح للعملاء بالطلب")}</p>
          <p className={`text-xs font-semibold ${ask ? "text-success" : "text-muted"}`}>{ask ? t("On", "مفعّل") : t("Off", "متوقف")}</p>
        </div>
        <Switch on={ask} label={t("A new store starts with customers able to ask", "يبدأ المتجر الجديد بالسماح للعملاء بالطلب")} disabled={!on} onFlip={() => s.setValue({ ...s.value, ask: !ask })} />
      </div>
      <div>
        <label htmlFor="order-returns-days" className="mb-1 block text-xs font-semibold text-muted">{t("Days after delivery a store starts with", "عدد الأيام بعد التوصيل الذي يبدأ به المتجر")}</label>
        <input id="order-returns-days" type="number" inputMode="numeric" min={1} max={RETURN_DAYS_MAX} disabled={!on} className={`${field} w-28`} value={days || ""} onChange={(x) => s.setValue({ ...s.value, days: Math.min(RETURN_DAYS_MAX, Math.max(0, Math.floor(Number(x.target.value) || 0))) })} />
        <p className="mt-1 text-xs text-muted">{t("A merchant can choose his own on his return requests page; this is used until he does.", "يستطيع التاجر اختيار مدته من صفحة طلبات الإرجاع، وتُستخدم هذه حتى يختار.")}</p>
      </div>
    </Section>
  );
}

/* Whether a store's invoice is emailed to its customer at the order status the merchant chose («متى تُرسل الفاتورة»), as
   a link to the invoice's page (server/invoiceEmails.ts). Off: the choice is gone from the merchant's invoice settings,
   nothing is sent, and invoice links already sent open no invoice. Owner's rule: every new feature has its switch here.
   Under the switch: how many days a link keeps opening its invoice (1 to 365), counted from when its email was sent. */
export function InvoiceEmails({ e }: { e: Entry<"invoice_emails"> }) {
  const t = useT();
  const s = useSaver("invoice_emails", e);
  const v = s.value;
  const name = t("Invoice emails", "إرسال الفواتير بالبريد");
  /* the box keeps what is typed; the saved value changes only on Save */
  const [days, setDays] = useBox(s, (x) => String(x.days));
  const n = wholeIn(days, 1, LIMITS.invoiceLinkDaysMax);
  return (
    <Section
      title={name}
      sub={t("When an order reaches the status the merchant chose, the customer gets an email from the store with a link to view and print the invoice (only if they gave an email).", "عندما يصل الطلب إلى الحالة التي اختارها التاجر، يصل الزبون بريد من المتجر فيه رابط لعرض الفاتورة وطباعتها (إن كتب بريده).")}
      s={s}
      /* a number that fails the rules is still sent (NaN goes as null), so the server refuses it and the card says so */
      onSave={() => void s.save({ on: v.on, days: n ?? NaN })}
    >
      <OnOffLine on={v.on} name={name} feminine onFlip={() => s.setValue({ ...v, on: !v.on })} />
      <div>
        <label htmlFor="invoice-link-days" className="mb-1 block text-xs font-semibold text-muted">
          {t("How long an invoice link works (days)", "مدة صلاحية رابط الفاتورة (أيام)")}
        </label>
        <input
          id="invoice-link-days"
          dir="ltr"
          type="text"
          inputMode="numeric"
          maxLength={3}
          className={`${field} w-32`}
          value={days}
          aria-invalid={n === null}
          aria-describedby={n === null ? "invoice-link-days-bad" : undefined}
          onChange={(x) => setDays(latin(x.target.value))}
        />
        {n === null && <p id="invoice-link-days-bad" className="mt-1 text-xs text-red-600">{t(`A whole number of days from 1 to ${LIMITS.invoiceLinkDaysMax}.`, `عدد أيام صحيح من 1 إلى ${LIMITS.invoiceLinkDaysMax}.`)}</p>}
        <p className="mt-1 text-xs text-muted">{t("Counted from when the email was sent. After it, the link shows that it has expired; a change here applies to links already sent too.", "تُحسب من وقت إرسال البريد. بعدها يُظهر الرابط أن صلاحيته انتهت، والتغيير هنا يسري على الروابط المرسلة أيضًا.")}</p>
      </div>
    </Section>
  );
}

/* The four order emails (components/orderNoticeRules.ts): a step switched off here disappears from every merchant's
   Customer notifications page and is never sent, whatever the store chose. perDay: the most one store sends in a day. */
const NOTICE_NAMES = {
  received: ["Order received", "وصلنا طلبك", "Sent the moment a customer places an order on the store's page, to the email he gave.", "يُرسل فور أن يطلب العميل من صفحة المتجر، إلى البريد الذي كتبه."],
  confirmed: ["Order confirmed", "تأكيد الطلب", "Sent when the merchant confirms an order (Processing).", "يُرسل حين يؤكّد التاجر الطلب (قيد التنفيذ)."],
  shipping: ["Out for delivery", "خرج للتوصيل", "Sent when an order goes out for delivery (not for pickup).", "يُرسل حين يخرج الطلب للتوصيل (ليس للاستلام من المتجر)."],
  delivered: ["Delivered + review", "تم التوصيل + تقييم", "Sent when an order is delivered, by the merchant or by Bastah Ship; asks how it went.", "يُرسل حين يُسلَّم الطلب، من التاجر أو من شحن بسطة، ويسأل العميل عن تجربته."],
  refund: ["Refund", "استرجاع المبلغ", "Sent when the merchant marks an order refunded.", "يُرسل حين يجعل التاجر الطلب مسترجعًا."],
} as const;

export function OrderNotices({ e }: { e: Entry<"order_notices"> }) {
  const t = useT();
  const s = useSaver("order_notices", e);
  /* the box keeps what is typed; the saved value changes only on Save */
  const [text, setText] = useBox(s, (x) => String(x.perDay));
  const typed = latin(text).trim();
  const n = /^\d{1,6}$/.test(typed) ? Number(typed) : NaN;
  const ok = Number.isInteger(n) && n >= 1 && n <= LIMITS.noticesPerDayMax;
  return (
    <Section
      title={t("Customer notifications", "إشعارات العملاء")}
      sub={t(
        "The emails a store's customers get after each step of their order. Off here: merchants don't see it and it is never sent. On: each merchant still chooses for his own store.",
        "الرسائل التي تصل عملاء المتجر بعد كل خطوة في طلبهم. إن أوقفتها هنا: لا يراها التجار ولا تُرسل أبدًا. وإن فعّلتها: يختار كل تاجر لمتجره.",
      )}
      s={s}
      /* a number that fails the rules is still sent (NaN goes as null), so the server refuses it and the card says so */
      onSave={() => void s.save({ ...s.value, perDay: ok ? n : NaN })}
    >
      {(Object.keys(NOTICE_NAMES) as (keyof typeof NOTICE_NAMES)[]).map((k) => (
        <SwitchRow key={k} id={`notice-${k}`} on={s.value[k]} onChange={(v) => s.setValue({ ...s.value, [k]: v })} title={t(NOTICE_NAMES[k][0], NOTICE_NAMES[k][1])} sub={t(NOTICE_NAMES[k][2], NOTICE_NAMES[k][3])} />
      ))}
      <div>
        <label htmlFor="notices-per-day" className="mb-1 block text-xs font-semibold text-muted">{t("Most emails one store sends in a day", "أكثر عدد من هذه الرسائل يرسله متجر واحد في اليوم")}</label>
        <input
          id="notices-per-day"
          dir="ltr"
          type="text"
          inputMode="numeric"
          maxLength={6}
          className={`${field} w-32`}
          value={text}
          aria-invalid={!ok}
          aria-describedby={ok ? undefined : "notices-per-day-bad"}
          onChange={(x) => setText(x.target.value)}
        />
        {!ok && <p id="notices-per-day-bad" className="mt-1 text-xs text-red-600">{t(`A whole number from 1 to ${countNum(LIMITS.noticesPerDayMax)}.`, `عدد صحيح من 1 إلى ${countNum(LIMITS.noticesPerDayMax)}.`)}</p>}
        <p className="mt-1 text-xs text-muted">{t("A sample value: past it, that day's order emails of the store aren't sent.", "قيمة مبدئية: بعدها لا تُرسل رسائل الطلبات لذلك المتجر في ذلك اليوم.")}</p>
      </div>
    </Section>
  );
}
