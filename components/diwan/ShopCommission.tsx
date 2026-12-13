"use client";

import { useRef, useState } from "react";
import { LEVELS, rateText } from "@/components/commission";
import { latin } from "@/components/digits";
import type { CommissionSettings } from "@/components/diwan/platformSettings";
import { OwnPasswordField, passwordAgainWords } from "@/components/diwan/passwordAgain";
import { Select, todayJo } from "@/components/diwan/shopBits";
import { useSaveState } from "@/components/StatefulButton";
import { area, Badge, Btn, card, field, Loaded, SaveBtn, send, useApi, useFmt, useT, type Tone } from "@/components/diwan/ui";

/* One store's part of Dukkan's commission on its Diwan page (app/diwan/(console)/shops/[id]): its Dukkan Card, what it
   owes Dukkan (all time), its own commission values (empty: Diwan's default, Settings) and the payment notices its
   merchant sent from his Wallet, each confirmed (a payment toward the commission is marked received) or not (with a
   reason he reads). Every change asks for the staff member's own password (server/staffConfirm.ts). */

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
  notices: Notice[];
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
