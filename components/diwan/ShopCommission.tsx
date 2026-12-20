"use client";

import { useEffect, useRef, useState } from "react";
import { LEVELS, rateText, type ObjectionDecision, type ObjectionReason } from "@/components/commission";
import { latin } from "@/components/digits";
import type { CommissionSettings } from "@/components/diwan/platformSettings";
import { OwnPasswordField, passwordAgainWords } from "@/components/diwan/passwordAgain";
import { Select, StoreNo, todayJo } from "@/components/diwan/shopBits";
import { useSaveState } from "@/components/StatefulButton";
import { area, Badge, Btn, card, Empty, field, Loaded, SaveBtn, send, useApi, useFmt, useT, type ApiState, type Tone } from "@/components/diwan/ui";

/* One store's part of Bastah's commission on its Diwan page (app/diwan/(console)/shops/[id]): its Bastah Card, what it
   owes Bastah (all time), its own commission values (empty: Diwan's default, Settings; the Bastah Card thresholds are
   the same for every store, owner 14 Dec 2026, so they are set only in Settings and not here), the payment notices its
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
/* a merchant's objection to the commission (his Wallet's «اعترض على العمولة»), with each disputed order: Bastah's count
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
  orange: ["Purple", "البنفسجية"],
  silver: ["Silver", "الفضية"],
  gold: ["Gold", "الذهبية"],
  black: ["Royal", "الملكية"],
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
  /* a link to #shop-commission or #shop-objections (the Payments page's notices and objections): this part shows only
     after the store and then its commission have loaded, long after the browser looked for the address's target, so it
     is brought into view here once, when the data is in (as on the Documents page) */
  const [jumped, setJumped] = useState(false);
  useEffect(() => {
    if (jumped || !s.data || typeof window === "undefined") return;
    const hash = window.location.hash;
    if (hash !== "#shop-commission" && hash !== "#shop-objections") return;
    setJumped(true);
    document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" });
  }, [s.data, jumped]);

  return (
    <section aria-labelledby="shop-commission" className="mt-10">
      <h2 id="shop-commission" className="mb-4 scroll-mt-24 text-xl font-extrabold tracking-tight">
        {t("Commission and Bastah Card", "العمولة وبطاقة بسطة")}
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
                  {d.card.kept && <Badge tone="blue">{t("CliQ kept for this store", "كليك محفوظ لهذا المتجر")}</Badge>}
                </div>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  <dt className="text-muted">{t("Bastah Card", "بطاقة بسطة")}</dt>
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
                  <Empty title={t("No notices yet.", "لا إشعارات بعد.")} compact />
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
    ? t("Check the fields.", "تحقق من الحقول.")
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
          "Leave a box empty to use Diwan's default (shown in grey). A new commission, hours to pay or grace days applies to orders placed from now on; orders placed before keep theirs.",
          "اترك الخانة فارغة لاستخدام القيمة الافتراضية في الديوان (الظاهرة بالرمادي). تسري العمولة أو ساعات الدفع أو أيام السماح الجديدة على الطلبات من الآن فصاعدًا، وتبقى للطلبات السابقة قيمها.",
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
export type WaitingNotices = { notices: { id: string; shopId: string; shop: string; number: number | null; amount: string; at: string }[] };
/** `s`: the notices when the page loads them itself (Payments waits for them before drawing its list, so the list does
    not move down when they arrive) */
export function WaitingCommissionNotices({ s: given }: { s?: ApiState<WaitingNotices> } = {}) {
  const t = useT();
  const f = useFmt();
  const own = useApi<WaitingNotices>(given ? null : "/api/diwan/commission-notices");
  const s = given ?? own;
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
              {/* the store number beside the name: the one the merchant wrote in his transfer note (shopBits StoreNo) */}
              <b>{n.shop || t("(no store name yet)", "(لا اسم للمتجر بعد)")}</b> <StoreNo n={n.number} /> · <span className="tabular-nums">{f.jod(n.amount)}</span> · <span className="text-muted">{f.ago(n.at)}</span>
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

/* ---------------- objections to the commission ----------------
   As the mock-up's Diwan part of the objection (redesign/wip/payments.js W.objQueue, W.objStore): the open ones in a
   table on Payments; on the store's page each case with, per order, Bastah's count beside what the merchant says and
   the three decisions; «أرسل الرد» with a note (required when an order is kept) and the staff member's password. */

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
/* the mock-up's own colours for these blocks: its beige surface, its hairline, the merchant's side outlined in rose,
   the outcome pills green (waived, corrected) and red (kept) */
const SOFT = "bg-dk-soft";
const LINE = "border-dk-line";

/** «اعتراض #N» */
const caseTitle = (t: ReturnType<typeof useT>, n: number) => (
  <>
    {t("Objection ", "اعتراض ")}
    <bdi dir="ltr">#{n}</bdi>
  </>
);

/** The store's objections to the commission: the open one answered here, order by order; the answered ones as decided */
function Objections({ id, list, reload }: { id: string; list: Objection[]; reload: () => void }) {
  const t = useT();
  return (
    <div id="shop-objections" className={`${card} space-y-3 scroll-mt-24 lg:col-span-2`}>
      <h3 className="text-sm font-bold">{t("Commission objections", "اعتراضات على العمولة")}</h3>
      {list.length === 0 ? (
        <Empty title={t("No objections.", "لا اعتراضات.")} compact />
      ) : (
        <div className="space-y-4">
          {list.map((o) => (
            <ObjectionCase key={o.id} id={id} o={o} saved={reload} />
          ))}
        </div>
      )}
    </div>
  );
}

/** An objection card's "Bastah's count": the order's base × the rate = the commission charged, each amount to the fils
    with Diwan's money writer (f.jod, as the card's "Paid" line and the Wallet and statement write them), never rounded
    to 2 decimals */
export function BastahCount({ base, bp, fee }: { base: string; bp: number; fee: string }) {
  const f = useFmt();
  return (
    <span className="font-mono text-[12.5px]" dir="ltr">
      {f.jod(base)} × {rateText(bp)}% = <b>{f.jod(fee)}</b>
    </span>
  );
}

/* the outcome of one order once answered */
function Outcome({ r }: { r: ObjectionRow }) {
  const t = useT();
  const f = useFmt();
  if (!r.decision) return null;
  const kept = r.decision === "keep";
  return (
    <span className={`whitespace-nowrap rounded-lg px-2.5 py-0.5 text-[12.5px] font-semibold leading-6 ${kept ? "bg-[#f6dcd7] text-[#b93a2b]" : "bg-success-tint text-success"}`}>
      {r.decision === "waive" ? t("Commission waived", "أُلغيت العمولة") : r.decision === "correct" ? `${t("Corrected to ", "صُحّح المبلغ إلى ")}${f.jod(r.corrected)}` : t("Kept as it is", "تبقى كما هي")}
    </span>
  );
}

function ObjectionCase({ id, o, saved }: { id: string; o: Objection; saved: () => void }) {
  const t = useT();
  const f = useFmt();
  const open = o.status === "open";
  const [picks, setPicks] = useState<Record<number, { decision: ObjectionDecision | null; corrected: string }>>(() =>
    Object.fromEntries(o.lines.map((r) => [r.n, { decision: null, corrected: "" }])),
  );
  const [note, setNote] = useState("");
  const [myPassword, setMyPassword] = useState("");
  const [error, setError] = useState("");
  const sending = useRef(false);
  const button = useSaveState();
  const kept = o.lines.some((r) => picks[r.n]?.decision === "keep");
  const amountOk = (v: string) => /^\d{1,7}(\.\d{1,3})?$/.test(v.trim());
  /* the orders whose corrected amount is above Bastah's own count on them */
  const tooHighWords = (ns: number[]) => {
    const list = ns.map((n) => `#${n}`).join(t(", ", "، "));
    return t(
      `The corrected amount can't be more than Bastah's count on the order${ns.length === 1 ? "" : "s"} (${list}). Write a lower amount, or keep it as it is.`,
      `لا يمكن أن يزيد المبلغ المصحّح على حساب بسطة للطلب (${list}). اكتب مبلغًا أقل، أو أبقِه كما هو.`,
    );
  };
  /* «أرسل الرد»: every order decided, a corrected amount where one is corrected, a note when one is kept, the password;
     the mock-up's words for each miss. The server checks all of it again. */
  const go = async () => {
    if (sending.current) return;
    if (o.lines.some((r) => !picks[r.n]?.decision)) return setError(t("Pick a decision for each order.", "اختر قرارًا لكل طلب."));
    if (o.lines.some((r) => picks[r.n].decision === "correct" && !amountOk(picks[r.n].corrected))) return setError(t("Write the corrected amount.", "اكتب المبلغ المصحّح."));
    /* a corrected commission is a lower one (25 typed for 2.5 would raise what he owes under an "accepted") */
    const over = o.lines.filter((r) => picks[r.n].decision === "correct" && Number(picks[r.n].corrected.trim()) > Number(r.fee)).map((r) => r.n);
    if (over.length) return setError(tooHighWords(over));
    if (kept && !note.trim()) return setError(t("Write a note: an order is kept as it is.", "اكتب ملاحظة: بقي طلب كما هو."));
    if (!myPassword) return setError(t("Type your password.", "اكتب كلمة مرورك."));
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
        r.data?.result === "too-high"
          ? tooHighWords(Array.isArray(r.data?.orders) ? r.data.orders : [])
          : r.data?.result === "invalid" && r.data?.fields?.includes?.("note")
            ? t("Write a note of at least 5 characters: the merchant reads it when an order is kept.", "اكتب ملاحظة من 5 أحرف على الأقل: يقرؤها التاجر إذا بقي طلب كما هو.")
            : failWords(t, r),
      );
    // PARITY: use Toast («أُرسل الرد» · the store · #N · the result) once the shared toasts land
    button.afterSaved(saved);
  };
  return (
    <section aria-label={`${t("Objection #", "اعتراض #")}${o.n}`} className={`grid gap-3 rounded-[18px] border ${LINE} bg-card p-3.5`}>
      <div className="flex flex-wrap items-center gap-2.5">
        <b className="text-[15px] font-bold">{caseTitle(t, o.n)}</b>
        <Badge tone={open ? "amber" : "green"}>{open ? t("Under review", "قيد المراجعة") : t("Answered", "رُدّ عليه")}</Badge>
        <span className="ms-auto text-xs text-muted">{f.ago(o.at)}</span>
      </div>
      {o.lines.map((r) => {
        const p = picks[r.n];
        return (
          <div key={r.n} className={`grid gap-2 rounded-[14px] p-3 ${SOFT}`}>
            <p className="m-0 flex items-baseline gap-2.5 text-[12.5px]">
              <b className="font-mono text-sm font-bold" dir="ltr">
                #{r.n}
              </b>
              <span className="text-muted">{f.date(r.delivered)}</span>
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className={`grid content-start gap-1 rounded-xl border ${LINE} bg-card px-3 py-2.5 text-[13px]`}>
                <small className="text-[11.5px] text-muted">{t("Bastah's count", "حساب بسطة")}</small>
                <BastahCount base={r.base} bp={r.bp} fee={r.fee} />
                {Number(r.covered) > 0 && (
                  <span className="text-xs text-muted">
                    {t("Paid ", "مدفوع ")}
                    {f.jod(r.covered)}
                  </span>
                )}
              </div>
              <div className="grid content-start gap-1 rounded-xl border border-[#ebc3bc] bg-card px-3 py-2.5 text-[13px]">
                <small className="text-[11.5px] text-muted">{t("What the merchant says", "ما يقوله التاجر")}</small>
                <span>{t(REASONS[r.reason][0], REASONS[r.reason][1])}</span>
                {r.reason === "wrong_amount" && r.claimed !== null && <b className="whitespace-nowrap">{f.jod(r.claimed)}</b>}
              </div>
            </div>
            {!open ? (
              <p className="m-0">
                <Outcome r={r} />
              </p>
            ) : (
              <>
                <div role="radiogroup" aria-label={`${t("Decision · ", "القرار · ")}#${r.n}`} className="flex flex-wrap gap-1.5">
                  {(["waive", "correct", "keep"] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      role="radio"
                      aria-checked={p.decision === k}
                      onClick={() => {
                        setPicks((x) => ({ ...x, [r.n]: { ...x[r.n], decision: k } }));
                        setError("");
                      }}
                      className={`rounded-full border px-3.5 py-1.5 text-[13.5px] font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                        p.decision === k ? "border-dk-ink bg-dk-ink text-white" : `${LINE} bg-card text-dk-ink-2 hover:border-brand`
                      }`}
                    >
                      {t(DECISION_WORDS[k][0], DECISION_WORDS[k][1])}
                    </button>
                  ))}
                </div>
                {p.decision === "correct" && (
                  <label className="flex items-center gap-2">
                    <input
                      inputMode="decimal"
                      dir="ltr"
                      maxLength={11}
                      autoFocus
                      aria-label={t("Correct the amount", "تصحيح المبلغ")}
                      value={p.corrected}
                      onChange={(e) => setPicks((x) => ({ ...x, [r.n]: { ...x[r.n], corrected: latin(e.target.value).replace(/[^\d.]/g, "") } }))}
                      className={`${field} h-9 max-w-[140px]`}
                    />
                    <small className="text-xs text-muted">
                      {t("JOD, at most ", "د.أ، بحدّ أقصى ")}
                      {f.jod(r.fee)}
                    </small>
                  </label>
                )}
              </>
            )}
          </div>
        );
      })}
      {o.note && (
        <p dir="auto" className={`m-0 whitespace-pre-wrap break-words border-s-[3px] ${LINE} px-3 py-2.5 text-[13px] leading-relaxed text-dk-ink-2`}>
          {o.note}
        </p>
      )}
      {o.file && (
        <a
          href={`/api/diwan/commission-objections/${o.id}/file`}
          target="_blank"
          rel="noopener noreferrer"
          className={`flex w-fit items-center gap-2.5 rounded-[10px] border ${LINE} bg-card px-3 py-2 text-sm hover:border-brand`}
        >
          <span className="grid h-8 w-10 place-items-center rounded-md bg-dk-soft text-[10px] font-bold text-muted">{o.file.mime === "application/pdf" ? "PDF" : "IMG"}</span>
          <span className="grid">
            <bdi className="font-medium">{o.file.name || t("Proof", "إثبات")}</bdi>
            <small className="text-xs text-muted">{t("The merchant's proof", "إثبات التاجر")}</small>
          </span>
        </a>
      )}
      {!open ? (
        o.answer && (
          <p dir="auto" className="m-0 whitespace-pre-wrap break-words border-s-[3px] border-success px-3 py-2.5 text-[13px] leading-relaxed text-dk-ink-2">
            {o.answer}
          </p>
        )
      ) : (
        <div className="grid gap-1">
          <label htmlFor={`ob-note-${o.id}`} className="mt-1.5 text-sm font-medium">
            {t("Note with the answer", "ملاحظة الرد")} <span className="font-normal text-muted">{kept ? t("(required)", "(مطلوبة)") : t("(optional)", "(اختياري)")}</span>
          </label>
          <textarea id={`ob-note-${o.id}`} rows={2} maxLength={500} dir="auto" value={note} onChange={(e) => (setNote(e.target.value), setError(""))} className={area} />
          <label htmlFor={`ob-pw-${o.id}`} className="mt-1.5 text-sm font-medium">
            {t("Your password", "كلمة مرورك")}
          </label>
          <input id={`ob-pw-${o.id}`} type="password" dir="ltr" autoComplete="current-password" maxLength={128} value={myPassword} onChange={(e) => (setMyPassword(e.target.value), setError(""))} className={field} />
          {error && (
            <p role="alert" className="mt-1 text-sm text-red-600">
              {error}
            </p>
          )}
          {/* PARITY: the mock-up's dark button, once Diwan's own buttons take it; until then Diwan's primary */}
          <SaveBtn
            state={button.state}
            loadingText={t("Sending", "جارٍ الإرسال")}
            successText={t("Sent", "أُرسل الرد")}
            className="mt-2 justify-self-end"
            onClick={() => void go()}
          >
            {t("Send the answer", "أرسل الرد")}
          </SaveBtn>
        </div>
      )}
      {/* the case's own log: raised, and answered */}
      <ol className="m-0 grid list-none p-0 text-[13px]">
        {!open && (
          <li className={`flex items-baseline gap-3 border-b ${LINE} py-2`}>
            <span className="w-24 shrink-0 text-xs text-muted">{f.ago(o.reviewedAt)}</span>
            <i aria-hidden className="h-2 w-2 shrink-0 rotate-45 self-center bg-success" />
            <span>
              {o.reviewer ? t(`${o.reviewer} sent the answer to objection `, `أرسل ${o.reviewer} الرد على الاعتراض `) : t("The answer was sent to objection ", "أُرسل الرد على الاعتراض ")}
              <bdi dir="ltr">#{o.n}</bdi>
            </span>
          </li>
        )}
        <li className="flex items-baseline gap-3 py-2">
          <span className="w-24 shrink-0 text-xs text-muted">{f.ago(o.at)}</span>
          <i aria-hidden className="h-2 w-2 shrink-0 rotate-45 self-center bg-brand" />
          <span>
            {t("The merchant raised objection ", "رفع التاجر الاعتراض ")}
            <bdi dir="ltr">#{o.n}</bdi>
          </span>
        </li>
      </ol>
    </section>
  );
}

/** The merchants' objections to the commission still open, across stores, at the top of Diwan's Payments page, as the
    mock-up's table (store, case, its orders, the amount, how long ago); a row opens its store's page, where it is
    answered. Nothing shows while none is open. */
export type OpenObjections = { objections: { n: number; shopId: string; shop: string; number: number | null; orders: number; numbers?: number[]; amount: string; at: string }[] };
/** `s`: as WaitingCommissionNotices */
export function OpenCommissionObjections({ s: given }: { s?: ApiState<OpenObjections> } = {}) {
  const t = useT();
  const f = useFmt();
  const own = useApi<OpenObjections>(given ? null : "/api/diwan/commission-objections");
  const s = given ?? own;
  const list = s.data?.objections ?? [];
  if (!list.length) return null;
  const openCase = (shopId: string) => (window.location.href = `/diwan/shops/${shopId}#shop-objections`);
  const th = "border-b border-dk-line px-2.5 py-2 text-start text-[12.5px] font-medium text-muted";
  return (
    <section aria-labelledby="open-objections" className={`${card} mb-6 max-w-[860px] px-6 py-5`}>
      <h2 id="open-objections" className="mb-2.5 text-[17px] font-bold">
        {t("Commission objections", "اعتراضات على العمولة")}
      </h2>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th className={th}>{t("Store", "المتجر")}</th>
              <th className={th}>#</th>
              <th className={th}>{t("Orders", "الطلبات")}</th>
              <th className={`${th} text-end`}>{t("Amount", "المبلغ")}</th>
              <th className={th}>{t("Age", "منذ")}</th>
            </tr>
          </thead>
          <tbody>
            {list.map((o) => (
              <tr
                key={o.n}
                tabIndex={0}
                aria-label={`${o.shop} · ${t("Objection #", "اعتراض #")}${o.n}`}
                onClick={() => openCase(o.shopId)}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), openCase(o.shopId))}
                className="cursor-pointer border-b border-dk-line last:border-b-0 hover:bg-dk-soft focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
              >
                <td className="px-2.5 py-3">
                  <b>{o.shop || (o.number ? t(`Store ${o.number}`, `المتجر ${o.number}`) : t("(no store name yet)", "(لا اسم للمتجر بعد)"))}</b>
                </td>
                <td className="px-2.5 py-3 font-mono text-[13px]" dir="ltr">
                  #{o.n}
                </td>
                <td className="px-2.5 py-3 font-mono text-[13px]" dir="ltr">
                  {(o.numbers ?? []).length ? (o.numbers ?? []).map((x) => `#${x}`).join(", ") : f.num(o.orders)}
                </td>
                <td className="whitespace-nowrap px-2.5 py-3 text-end font-semibold tabular-nums">{f.jod(o.amount)}</td>
                <td className="px-2.5 py-3 text-muted">{f.ago(o.at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
