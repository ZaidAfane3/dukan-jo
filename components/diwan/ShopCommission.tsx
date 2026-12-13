"use client";

import { useRef, useState } from "react";
import { LEVELS, rateText, type ObjectionDecision, type ObjectionReason } from "@/components/commission";
import { latin } from "@/components/digits";
import type { CommissionSettings } from "@/components/diwan/platformSettings";
import { OwnPasswordField, passwordAgainWords } from "@/components/diwan/passwordAgain";
import { Select, todayJo } from "@/components/diwan/shopBits";
import { useSaveState } from "@/components/StatefulButton";
import { area, Badge, Btn, card, field, Loaded, SaveBtn, send, useApi, useFmt, useT, type Tone } from "@/components/diwan/ui";

/* One store's part of Dukkan's commission on its Diwan page (app/diwan/(console)/shops/[id]): its Dukkan Card, what it
   owes Dukkan (all time), its own commission values (empty: Diwan's default, Settings), the payment notices its
   merchant sent from his Wallet, each confirmed (a payment toward the commission is marked received) or not (with a
   reason he reads), and his objections to the commission, answered order by order. Every change asks for the staff
   member's own password (server/staffConfirm.ts). */

type Notice = {
  id: string;
  amount: string;
  note: string;
  name: string;
  mime: string;
  bytes: number;
  status: "waiting" | "confirmed" | "rejected";
  reason: string;
  payment: string | null;
  at: string;
  reviewedAt: string | null;
  reviewer: string | null;
};
type Data = {
  defaults: CommissionSettings;
  own: Partial<CommissionSettings>;
  settings: CommissionSettings;
  card: { delivered: number; index: 0 | 1 | 2 | 3; kept: boolean; cliqOpen: boolean };
  owed: number;
  paid: number;
  due: number;
  late: number;
  payBy: number | null;
  /* the commission set aside while an objection is open (not in `due`) */
  held: number;
  objections: Objection[];
  notices: Notice[];
};
/* a merchant's objection to the commission (his Wallet's «اعترض على العمولة»), with each disputed order: Dukkan's count
   (its products after discount × its own rate = the commission) beside what he says, and the decision once answered */
type ObjectionRow = {
  n: number;
  base: string;
  bp: number;
  fee: string;
  covered: string;
  delivered: string | null;
  reason: ObjectionReason;
  claimed: string | null;
  decision: ObjectionDecision | null;
  corrected: string | null;
};
type Objection = {
  n: number;
  id: string;
  amount: string;
  note: string;
  file: { name: string; mime: string; bytes: number } | null;
  status: "open" | "answered";
  result: "accepted" | "partly" | "rejected" | null;
  answer: string;
  at: string;
  reviewedAt: string | null;
  reviewer: string | null;
  lines: ObjectionRow[];
};

const CARD_NAMES: Record<(typeof LEVELS)[number], [string, string]> = {
  orange: ["Orange", "البرتقالية"],
  silver: ["Silver", "الفضية"],
  gold: ["Gold", "الذهبية"],
  black: ["Black", "السوداء"],
};

export function ShopCommission({ id, onChange }: { id: string; onChange?: () => void }) {
  const t = useT();
  const f = useFmt();
  const s = useApi<Data>(`/api/diwan/shops/${id}/commission`);
  const [editing, setEditing] = useState(false);
  const [answering, setAnswering] = useState<{ notice: Notice; action: "confirm" | "reject" } | null>(null);
  const reload = () => {
    s.reload();
    onChange?.();
  };

  return (
    <section aria-labelledby="shop-commission" className="mt-10">
      <h2 id="shop-commission" className="mb-4 text-xl font-extrabold tracking-tight">
        {t("Commission and Dukkan Card", "العمولة وبطاقة دكان")}
      </h2>
      <Loaded s={s}>
        {(d) => {
          const level = LEVELS[d.card.index];
          const waiting = d.notices.filter((n) => n.status === "waiting");
          return (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className={`${card} space-y-3`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold">{t("Where the store stands", "وضع المتجر")}</h3>
                  {d.card.kept && <Badge tone="blue">{t("CliQ kept from before the cards", "كليك محفوظ من قبل البطاقات")}</Badge>}
                </div>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  <dt className="text-muted">{t("Dukkan Card", "بطاقة دكان")}</dt>
                  <dd className="font-semibold">{t(`${CARD_NAMES[level][0]} card`, `البطاقة ${CARD_NAMES[level][1]}`)}</dd>
                  <dt className="text-muted">{t("Delivered orders", "الطلبات المُسلَّمة")}</dt>
                  <dd className="tabular-nums">{f.num(d.card.delivered)}</dd>
                  <dt className="text-muted">{t("CliQ for its customers", "كليك لعملائه")}</dt>
                  <dd>{d.card.cliqOpen ? <Badge tone="green">{t("Open", "مفتوح")}</Badge> : <Badge>{t(`Opens at ${d.settings.silver} delivered`, `يُفتح عند ${d.settings.silver} مُسلَّمًا`)}</Badge>}</dd>
                  <dt className="text-muted">{t("Commission owed (all time)", "العمولة المستحقة (منذ البداية)")}</dt>
                  <dd className="tabular-nums">{f.jod(d.owed)}</dd>
                  <dt className="text-muted">{t("Paid toward it", "المدفوع منها")}</dt>
                  <dd className="tabular-nums">{f.jod(d.paid)}</dd>
                  <dt className="text-muted">{t("Due now", "المستحق الآن")}</dt>
                  <dd className="font-bold tabular-nums">{f.jod(d.due)}</dd>
                  <dt className="text-muted">{t("Of it late", "منها متأخر")}</dt>
                  <dd className={`tabular-nums ${d.late > 0 ? "font-semibold text-red-700" : ""}`}>{f.jod(d.late)}</dd>
                  {d.held > 0 && (
                    <>
                      <dt className="text-muted">{t("Set aside by an objection", "معلّق بسبب اعتراض")}</dt>
                      <dd className="tabular-nums font-semibold text-amber-800">{f.jod(d.held)}</dd>
                    </>
                  )}
                  {d.payBy !== null && (
                    <>
                      <dt className="text-muted">{t("Pay by", "الدفع قبل")}</dt>
                      <dd>{f.dateTime(d.payBy)}</dd>
                    </>
                  )}
                </dl>
              </div>

              <div className={`${card} space-y-3`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold">{t("This store's values", "قيم هذا المتجر")}</h3>
                  {!editing && (
                    <Btn kind="ghost" className="h-8 px-3 text-xs" onClick={() => setEditing(true)}>
                      {t("Change", "تغيير")}
                    </Btn>
                  )}
                </div>
                {editing ? (
                  <ValuesForm id={id} d={d} close={() => setEditing(false)} saved={() => (setEditing(false), reload())} />
                ) : (
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                    {(
                      [
                        ["rateBp", t("Commission", "العمولة"), (v: number) => `${rateText(v)}%`],
                        ["payHours", t("Hours to pay", "ساعات الدفع"), (v: number) => f.num(v)],
                        ["graceDays", t("Grace days", "أيام السماح"), (v: number) => f.num(v)],
                        ["silver", t("Silver card at", "البطاقة الفضية عند"), (v: number) => f.num(v)],
                        ["gold", t("Gold card at", "البطاقة الذهبية عند"), (v: number) => f.num(v)],
                        ["black", t("Black card at", "البطاقة السوداء عند"), (v: number) => f.num(v)],
                      ] as const
                    ).map(([k, label, show]) => (
                      <div key={k} className="contents">
                        <dt className="text-muted">{label}</dt>
                        <dd>
                          <span className="tabular-nums font-semibold">{show(d.settings[k])}</span>{" "}
                          <span className="text-xs text-muted">{d.own[k] !== undefined ? t("(this store)", "(لهذا المتجر)") : t("(default)", "(الافتراضي)")}</span>
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>

              <Objections id={id} list={d.objections} reload={reload} />

              <div className={`${card} space-y-3 lg:col-span-2`}>
                <h3 className="font-bold">{t("Commission payment notices", "إشعارات دفع العمولة")}</h3>
                <p className="text-sm text-muted">
                  {t(
                    "What the merchant sent from his Wallet after paying. Confirm it once the money arrived: it is marked received toward the commission.",
                    "ما أرسله التاجر من محفظته بعد الدفع. أكّده بعد وصول المبلغ: يُسجَّل مستلمًا من العمولة.",
                  )}
                </p>
                {d.notices.length === 0 ? (
                  <p className="text-sm text-muted">{t("No notices yet.", "لا إشعارات بعد.")}</p>
                ) : (
                  <ul className="divide-y divide-fg/10">
                    {d.notices.map((n) => (
                      <li key={n.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                        <div className="min-w-0 space-y-1 text-sm">
                          <p className="flex flex-wrap items-center gap-2">
                            <b className="tabular-nums">{f.jod(n.amount)}</b>
                            <NoticeBadge status={n.status} />
                            <span className="text-muted">{f.dateTime(n.at)}</span>
                          </p>
                          {n.note && (
                            <p dir="auto" className="whitespace-pre-wrap break-words">
                              {n.note}
                            </p>
                          )}
                          {n.status === "rejected" && n.reason && (
                            <p className="text-red-700">
                              {t("Reason: ", "السبب: ")}
                              <bdi>{n.reason}</bdi>
                            </p>
                          )}
                          {n.reviewer && <p className="text-xs text-muted">{t(`Answered by ${n.reviewer}`, `ردّ عليه ${n.reviewer}`)} · {f.dateTime(n.reviewedAt)}</p>}
                          <a href={`/api/diwan/commission-notices/${n.id}/file`} target="_blank" rel="noopener noreferrer" className="inline-block font-semibold text-primary underline-offset-2 hover:underline">
                            {n.mime === "application/pdf" ? t("Download the proof (PDF)", "تنزيل الإثبات (PDF)") : t("Open the proof", "فتح الإثبات")}
                          </a>
                        </div>
                        {n.status === "waiting" && (
                          <div className="flex gap-2">
                            <Btn className="h-8 px-3 text-xs" onClick={() => setAnswering({ notice: n, action: "confirm" })}>
                              {t("Confirm", "تأكيد")}
                            </Btn>
                            <Btn kind="ghost" className="h-8 px-3 text-xs" onClick={() => setAnswering({ notice: n, action: "reject" })}>
                              {t("Reject", "رفض")}
                            </Btn>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                {answering && waiting.some((n) => n.id === answering.notice.id) && (
                  <AnswerForm id={id} notice={answering.notice} action={answering.action} close={() => setAnswering(null)} saved={() => (setAnswering(null), reload())} />
                )}
              </div>
            </div>
          );
        }}
      </Loaded>
    </section>
  );
}

function NoticeBadge({ status }: { status: Notice["status"] }) {
  const t = useT();
  const [tone, en, ar]: [Tone, string, string] =
    status === "waiting" ? ["amber", "Awaiting confirmation", "بانتظار التأكيد"] : status === "confirmed" ? ["green", "Confirmed", "مؤكَّد"] : ["red", "Not accepted", "غير مقبول"];
  return <Badge tone={tone}>{t(en, ar)}</Badge>;
}

/* the words for a refusal: the password's own, else the fields, else a general one */
const failWords = (t: (en: string, ar: string) => string, r: { status: number; data: any }) =>
  passwordAgainWords(t, r.data) ??
  (r.data?.result === "invalid"
    ? r.data?.fields?.includes?.("levels")
      ? t("The cards must go up: Silver below Gold, Gold below Black.", "يجب أن تتصاعد البطاقات: الفضية قبل الذهبية، والذهبية قبل السوداء.")
      : t("Check the fields.", "تحقق من الحقول.")
    : r.data?.result === "answered"
      ? t("This notice was already answered. Reload the page.", "تمّ الرد على هذا الإشعار من قبل. أعد تحميل الصفحة.")
      : r.status === 0
        ? t("Diwan can't be reached right now. Check the connection and try again.", "تعذّر الوصول إلى الديوان الآن. تحقّق من الاتصال وحاول مجددًا.")
        : t("That did not work. Try again.", "لم ينجح ذلك. حاول مجددًا."));

function ValuesForm({ id, d, close, saved }: { id: string; d: Data; close: () => void; saved: () => void }) {
  const t = useT();
  const own = d.own;
  const [v, setV] = useState({
    rate: own.rateBp !== undefined ? rateText(own.rateBp) : "",
    payHours: own.payHours !== undefined ? String(own.payHours) : "",
    graceDays: own.graceDays !== undefined ? String(own.graceDays) : "",
    silver: own.silver !== undefined ? String(own.silver) : "",
    gold: own.gold !== undefined ? String(own.gold) : "",
    black: own.black !== undefined ? String(own.black) : "",
  });
  const [myPassword, setMyPassword] = useState("");
  const [error, setError] = useState("");
  const sending = useRef(false);
  /* Save shows the save reaching the server (StatefulButton.tsx), and the form closes a moment after "Saved" */
  const button = useSaveState();
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const x = latin(e.target.value).replace(k === "rate" ? /[^\d.,٫]/g : /[^\d]/g, "");
    setV((o) => ({ ...o, [k]: x }));
  };
  const def = d.defaults;
  const fields: [keyof typeof v, string, string][] = [
    ["rate", t("Commission (%)", "العمولة (%)"), rateText(def.rateBp)],
    ["payHours", t("Hours to pay", "ساعات الدفع"), String(def.payHours)],
    ["graceDays", t("Grace days", "أيام السماح"), String(def.graceDays)],
    ["silver", t("Silver card at (delivered)", "البطاقة الفضية عند (مُسلَّمًا)"), String(def.silver)],
    ["gold", t("Gold card at (delivered)", "البطاقة الذهبية عند (مُسلَّمًا)"), String(def.gold)],
    ["black", t("Black card at (delivered)", "البطاقة السوداء عند (مُسلَّمًا)"), String(def.black)],
  ];
  const save = async () => {
    if (sending.current) return;
    sending.current = true;
    setError("");
    button.start();
    const r = await send(`/api/diwan/shops/${id}/commission`, "PUT", { ...v, myPassword });
    sending.current = false;
    button.finish(r.ok);
    if (!r.ok) return setError(failWords(t, r));
    button.afterSaved(saved);
  };
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        {t(
          "Leave a box empty to use Diwan's default (shown in grey). A new commission or hours to pay applies to orders placed from now on.",
          "اترك الخانة فارغة لاستخدام القيمة الافتراضية في الديوان (الظاهرة بالرمادي). تسري العمولة أو ساعات الدفع الجديدة على الطلبات من الآن فصاعدًا.",
        )}
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {fields.map(([k, label, ph]) => (
          <label key={k} className="block text-sm">
            <span className="mb-1 block font-medium">{label}</span>
            <input inputMode={k === "rate" ? "decimal" : "numeric"} dir="ltr" maxLength={k === "rate" ? 5 : 6} placeholder={ph} value={v[k]} onChange={set(k)} className={field} />
          </label>
        ))}
      </div>
      <div className="max-w-sm">
        <OwnPasswordField t={t} value={myPassword} onChange={setMyPassword} />
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <SaveBtn disabled={!myPassword} state={button.state} onClick={() => void save()}>
          {t("Save", "حفظ")}
        </SaveBtn>
        <Btn kind="ghost" onClick={close}>
          {t("Cancel", "إلغاء")}
        </Btn>
      </div>
    </div>
  );
}

function AnswerForm({ id, notice, action, close, saved }: { id: string; notice: Notice; action: "confirm" | "reject"; close: () => void; saved: () => void }) {
  const t = useT();
  const f = useFmt();
  const [amount, setAmount] = useState(notice.amount.includes(".") ? notice.amount.replace(/\.?0+$/, "") : notice.amount);
  const [method, setMethod] = useState("cliq");
  const [paidOn, setPaidOn] = useState(todayJo());
  const [reference, setReference] = useState("");
  const [reason, setReason] = useState("");
  const [myPassword, setMyPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const sending = useRef(false);
  const confirm = action === "confirm";
  const ok = confirm ? /^\d{1,7}(\.\d{1,3})?$/.test(amount) && Number(amount) > 0 && !!paidOn && paidOn <= todayJo() : reason.trim().length >= 5;
  const go = async () => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError("");
    const r = await send(`/api/diwan/shops/${id}/commission/notices/${notice.id}`, "POST", confirm ? { action, amount, method, paidOn, reference, myPassword } : { action, reason, myPassword });
    sending.current = false;
    setBusy(false);
    if (!r.ok) return setError(failWords(t, r));
    saved();
  };
  return (
    <div className={`${card} space-y-3 ring-2 ${confirm ? "ring-primary/30" : "ring-red-500/40"}`}>
      <h4 className="font-bold">
        {confirm ? t(`Confirm the payment of ${f.jod(notice.amount)}`, `تأكيد دفعة بقيمة ${f.jod(notice.amount)}`) : t("Don't accept this payment", "عدم قبول هذه الدفعة")}
      </h4>
      {confirm ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{t("Amount received (JOD) *", "المبلغ المستلم (د.أ) *")}</span>
            <input inputMode="decimal" dir="ltr" value={amount} onChange={(e) => setAmount(latin(e.target.value).replace(/[^\d.]/g, ""))} className={field} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{t("Method *", "الطريقة *")}</span>
            <Select
              label={t("Method", "الطريقة")}
              value={method}
              onChange={setMethod}
              className="w-full"
              options={[
                { value: "cliq", label: t("CliQ", "كليك") },
                { value: "bank", label: t("Bank transfer", "حوالة بنكية") },
              ]}
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{t("Paid on *", "تاريخ الدفع *")}</span>
            <input type="date" value={paidOn} max={todayJo()} onChange={(e) => setPaidOn(e.target.value)} className={field} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{t("Reference", "المرجع")}</span>
            <input maxLength={100} dir="ltr" value={reference} onChange={(e) => setReference(e.target.value)} className={field} />
          </label>
        </div>
      ) : (
        <label className="block">
          <span className="mb-1 block text-sm font-medium">{t("Reason the merchant reads *", "السبب الذي يقرؤه التاجر *")}</span>
          <textarea rows={2} maxLength={500} dir="auto" value={reason} onChange={(e) => setReason(e.target.value)} className={area} />
        </label>
      )}
      <div className="max-w-sm">
        <OwnPasswordField t={t} value={myPassword} onChange={setMyPassword} />
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Btn kind={confirm ? "primary" : "danger"} disabled={busy || !ok || !myPassword} onClick={go}>
          {busy ? t("Working…", "جارٍ التنفيذ…") : confirm ? t("Confirm", "تأكيد") : t("Don't accept", "عدم القبول")}
        </Btn>
        <Btn kind="ghost" onClick={close}>
          {t("Cancel", "إلغاء")}
        </Btn>
      </div>
    </div>
  );
}

/** The commission payment notices still waiting, across stores, at the top of Diwan's Payments page: each opens its
    store's page, where it is confirmed or not. Nothing shows while none waits. */
export function WaitingCommissionNotices() {
  const t = useT();
  const f = useFmt();
  const s = useApi<{ notices: { id: string; shopId: string; shop: string; amount: string; at: string }[] }>("/api/diwan/commission-notices");
  const list = s.data?.notices ?? [];
  if (!list.length) return null;
  return (
    <section aria-labelledby="waiting-notices" className={`${card} mb-6 space-y-2 ring-amber-500/30`}>
      <h2 id="waiting-notices" className="font-bold">
        {t("Commission payments to confirm", "دفعات عمولة بانتظار التأكيد")}
      </h2>
      <ul className="divide-y divide-fg/10 text-sm">
        {list.map((n) => (
          <li key={n.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span>
              <b>{n.shop || t(`Store #${n.shopId}`, `متجر رقم ${n.shopId}`)}</b> · <span className="tabular-nums">{f.jod(n.amount)}</span> · <span className="text-muted">{f.ago(n.at)}</span>
            </span>
            <a href={`/diwan/shops/${n.shopId}#shop-commission`} className="font-semibold text-primary underline-offset-2 hover:underline">
              {t("Open the store", "فتح المتجر")}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ---------------- objections to the commission ---------------- */

const REASONS: Record<ObjectionReason, [string, string]> = {
  cancelled: ["Order was cancelled", "الطلب أُلغي"],
  returned: ["Order was returned", "الطلب أُرجع"],
  not_delivered: ["Not delivered", "لم يُسلَّم"],
  wrong_amount: ["Wrong amount", "المبلغ غير صحيح"],
  other: ["Other", "سبب آخر"],
};
const DECISION_WORDS: Record<ObjectionDecision, [string, string]> = {
  waive: ["Waive the commission", "إلغاء العمولة"],
  correct: ["Correct the amount", "تصحيح المبلغ"],
  keep: ["Keep as it is", "تبقى كما هي"],
};

function ObjectionBadge({ o }: { o: Objection }) {
  const t = useT();
  const [tone, en, ar]: [Tone, string, string] =
    o.status === "open"
      ? ["amber", "Open", "مفتوح"]
      : o.result === "accepted"
        ? ["green", "Accepted", "مقبول"]
        : o.result === "partly"
          ? ["blue", "Partly accepted", "مقبول جزئيًا"]
          : ["red", "Turned down", "مرفوض"];
  return <Badge tone={tone}>{t(en, ar)}</Badge>;
}

/** The store's objections to the commission: the open one answered here, order by order; the answered ones as they
    were decided */
function Objections({ id, list, reload }: { id: string; list: Objection[]; reload: () => void }) {
  const t = useT();
  const f = useFmt();
  return (
    <div id="shop-objections" className={`${card} space-y-3 scroll-mt-24 lg:col-span-2`}>
      <h3 className="font-bold">{t("Commission objections", "اعتراضات على العمولة")}</h3>
      <p className="text-sm text-muted">
        {t(
          "What the merchant disputes from his Wallet. While it is open, the disputed orders' commission is set aside: not due and never late. Answer each order; a kept order's time to pay runs again from where it stopped.",
          "ما يعترض عليه التاجر من محفظته. ما دام الاعتراض مفتوحًا تبقى عمولة الطلبات المعترض عليها معلّقة: غير مستحقة ولا تتأخر. ردّ على كل طلب؛ والطلب الذي يبقى كما هو تعود مهلة دفعه من حيث توقفت.",
        )}
      </p>
      {list.length === 0 ? (
        <p className="text-sm text-muted">{t("No objections.", "لا اعتراضات.")}</p>
      ) : (
        <ul className="divide-y divide-fg/10">
          {list.map((o) => (
            <li key={o.id} className="space-y-3 py-4 first:pt-1">
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <b dir="ltr">#{o.n}</b>
                <ObjectionBadge o={o} />
                <span className="tabular-nums">
                  {f.count(o.lines.length, ["order", "orders"], { one: "طلب واحد", two: "طلبان", few: "طلبات", many: "طلبًا" })} · {f.jod(o.amount)}
                </span>
                <span className="text-muted">{f.dateTime(o.at)}</span>
              </p>
              {o.status === "open" ? (
                <AnswerObjection id={id} o={o} saved={reload} />
              ) : (
                <>
                  <ObjectionTable o={o} />
                  {o.answer && (
                    <p className="text-sm">
                      {t("Answer: ", "الرد: ")}
                      <bdi>{o.answer}</bdi>
                    </p>
                  )}
                  {o.reviewer && <p className="text-xs text-muted">{t(`Answered by ${o.reviewer}`, `ردّ عليه ${o.reviewer}`)} · {f.dateTime(o.reviewedAt)}</p>}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* Dukkan's count beside what the merchant says, per order; `decide` adds the decision column (the open case) */
function ObjectionTable({ o, decide }: { o: Objection; decide?: (r: ObjectionRow) => React.ReactNode }) {
  const t = useT();
  const f = useFmt();
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-lg ring-1 ring-fg/10">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-soft/60 text-start text-xs text-muted">
            <tr>
              <th className="px-3 py-2 text-start font-semibold">#</th>
              <th className="px-3 py-2 text-start font-semibold">{t("Dukkan's count", "حساب دكان")}</th>
              <th className="px-3 py-2 text-start font-semibold">{t("What the merchant says", "ما يقوله التاجر")}</th>
              <th className="px-3 py-2 text-start font-semibold">{decide ? t("Your decision", "قرارك") : t("Decision", "القرار")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-fg/10">
            {o.lines.map((r) => (
              <tr key={r.n} className="align-top">
                <td className="px-3 py-3 font-semibold" dir="ltr">
                  #{r.n}
                </td>
                <td className="px-3 py-3">
                  <span className="block font-mono tabular-nums" dir="ltr">
                    {Number(r.base).toFixed(3)} × {rateText(r.bp)}% = <b>{Number(r.fee).toFixed(3)}</b>
                  </span>
                  <span className="text-xs text-muted">
                    {t("Delivered ", "سُلِّم ")}
                    {f.date(r.delivered)}
                    {Number(r.covered) > 0 && ` · ${t("paid", "مدفوع")} ${f.jod(r.covered)}`}
                  </span>
                </td>
                <td className="px-3 py-3">
                  <span className="font-semibold">{t(REASONS[r.reason][0], REASONS[r.reason][1])}</span>
                  {r.claimed !== null && (
                    <span className="block text-xs text-muted">
                      {t("His amount: ", "المبلغ برأيه: ")}
                      <span className="tabular-nums">{f.jod(r.claimed)}</span>
                    </span>
                  )}
                </td>
                <td className="px-3 py-3">
                  {decide
                    ? decide(r)
                    : r.decision && (
                        <span className="font-semibold">
                          {t(DECISION_WORDS[r.decision][0], DECISION_WORDS[r.decision][1])}
                          {r.decision === "correct" && r.corrected !== null && <span className="tabular-nums"> · {f.jod(r.corrected)}</span>}
                        </span>
                      )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {o.note && (
        <p dir="auto" className="whitespace-pre-wrap break-words text-sm">
          <span className="text-muted">{t("His note: ", "ملاحظته: ")}</span>
          {o.note}
        </p>
      )}
      {o.file && (
        <a href={`/api/diwan/commission-objections/${o.id}/file`} target="_blank" rel="noopener noreferrer" className="inline-block text-sm font-semibold text-primary underline-offset-2 hover:underline">
          {o.file.mime === "application/pdf" ? t("Download the proof (PDF)", "تنزيل الإثبات (PDF)") : t("Open the proof", "فتح الإثبات")}
        </a>
      )}
    </div>
  );
}

function AnswerObjection({ id, o, saved }: { id: string; o: Objection; saved: () => void }) {
  const t = useT();
  const [picks, setPicks] = useState<Record<number, { decision: ObjectionDecision | null; corrected: string }>>(() =>
    Object.fromEntries(o.lines.map((r) => [r.n, { decision: null, corrected: r.claimed ?? "" }])),
  );
  const [note, setNote] = useState("");
  const [myPassword, setMyPassword] = useState("");
  const [error, setError] = useState("");
  const sending = useRef(false);
  const button = useSaveState();
  const kept = o.lines.some((r) => picks[r.n]?.decision === "keep");
  const amountOk = (v: string) => /^\d{1,7}(\.\d{1,3})?$/.test(v.trim());
  const ready =
    o.lines.every((r) => picks[r.n]?.decision && (picks[r.n].decision !== "correct" || amountOk(picks[r.n].corrected))) && (!kept || note.trim().length >= 5) && !!myPassword;
  const go = async () => {
    if (sending.current) return;
    sending.current = true;
    setError("");
    button.start();
    const r = await send(`/api/diwan/shops/${id}/commission/objections/${o.id}`, "POST", {
      decisions: o.lines.map((l) => ({ n: l.n, decision: picks[l.n].decision, ...(picks[l.n].decision === "correct" ? { corrected: picks[l.n].corrected.trim() } : {}) })),
      note,
      myPassword,
    });
    sending.current = false;
    button.finish(r.ok);
    if (!r.ok)
      return setError(
        r.data?.result === "invalid" && r.data?.fields?.includes?.("note")
          ? t("Write a note of at least 5 characters: the merchant reads it when an order is kept.", "اكتب ملاحظة من 5 أحرف على الأقل: يقرؤها التاجر إذا بقي طلب كما هو.")
          : failWords(t, r),
      );
    button.afterSaved(saved);
  };
  return (
    <div className="space-y-3">
      <ObjectionTable
        o={o}
        decide={(r) => {
          const p = picks[r.n];
          return (
            <div className="space-y-2">
              <div role="radiogroup" aria-label={t(`Decision for order #${r.n}`, `القرار للطلب #${r.n}`)} className="flex flex-wrap gap-1.5">
                {(["waive", "correct", "keep"] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={p.decision === k}
                    onClick={() => setPicks((x) => ({ ...x, [r.n]: { ...x[r.n], decision: k } }))}
                    className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                      p.decision === k ? "bg-ink text-onink ring-ink" : "bg-card ring-fg/15 hover:ring-fg/40"
                    }`}
                  >
                    {t(DECISION_WORDS[k][0], DECISION_WORDS[k][1])}
                  </button>
                ))}
              </div>
              {p.decision === "correct" && (
                <label className="flex items-center gap-2 text-xs">
                  <span className="text-muted">{t("Commission it owes (JOD)", "العمولة المستحقة (د.أ)")}</span>
                  <input
                    inputMode="decimal"
                    dir="ltr"
                    maxLength={11}
                    value={p.corrected}
                    onChange={(e) => setPicks((x) => ({ ...x, [r.n]: { ...x[r.n], corrected: latin(e.target.value).replace(/[^\d.]/g, "") } }))}
                    className={`${field} h-8 w-28`}
                  />
                </label>
              )}
            </div>
          );
        }}
      />
      <label className="block">
        <span className="mb-1 block text-sm font-medium">
          {kept ? t("Note to the merchant *", "ملاحظة للتاجر *") : t("Note to the merchant (optional)", "ملاحظة للتاجر (اختيارية)")}
        </span>
        <textarea rows={2} maxLength={500} dir="auto" value={note} onChange={(e) => setNote(e.target.value)} className={area} />
        <span className="mt-1 block text-xs text-muted">{t("Needed when any order is kept: he reads why.", "مطلوبة إذا بقي أي طلب كما هو: يقرأ السبب.")}</span>
      </label>
      <div className="max-w-sm">
        <OwnPasswordField t={t} value={myPassword} onChange={setMyPassword} />
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      <SaveBtn disabled={!ready} state={button.state} onClick={() => void go()}>
        {t("Send the answer", "أرسل الرد")}
      </SaveBtn>
    </div>
  );
}

/** The merchants' objections to the commission still open, across stores, at the top of Diwan's Payments page: each
    opens its store's page, where it is answered. Nothing shows while none is open. */
export function OpenCommissionObjections() {
  const t = useT();
  const f = useFmt();
  const s = useApi<{ objections: { n: number; shopId: string; shop: string; orders: number; amount: string; at: string }[] }>("/api/diwan/commission-objections");
  const list = s.data?.objections ?? [];
  if (!list.length) return null;
  return (
    <section aria-labelledby="open-objections" className={`${card} mb-6 space-y-2`}>
      <h2 id="open-objections" className="font-bold">
        {t("Commission objections", "اعتراضات على العمولة")}
      </h2>
      <ul className="divide-y divide-fg/10 text-sm">
        {list.map((o) => (
          <li key={o.n} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span>
              <b>{o.shop || t(`Store #${o.shopId}`, `متجر رقم ${o.shopId}`)}</b> · <span dir="ltr">#{o.n}</span> ·{" "}
              {f.count(o.orders, ["order", "orders"], { one: "طلب واحد", two: "طلبان", few: "طلبات", many: "طلبًا" })} · <span className="tabular-nums">{f.jod(o.amount)}</span> ·{" "}
              <span className="text-muted">{f.ago(o.at)}</span>
            </span>
            <a href={`/diwan/shops/${o.shopId}#shop-objections`} className="font-semibold text-primary underline-offset-2 hover:underline">
              {t("Open the store", "فتح المتجر")}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
