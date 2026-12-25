"use client";

/* The store's return page (?account=returns, drawn by ShopperPages.tsx AccountView): a customer sends back products of one
   delivered order. It opens in one of three ways (server/returns.ts checks each):
   - from his orders while signed in: "#o=<order number>";
   - from the private link in the order's "delivered" email (app/return sends it on here): "#r=<token>" (after the "#", so no server or other site sees it);
   - with neither: he types the order's number and a code goes to the email saved on that order. What the page says is the
     same whether that order exists or not.
   He picks the products and how many, says why, adds a note and photos, reads the store's return policy and sends. The page
   then follows the request. All in the store's own colours, fonts and corners (--sf-*). */

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { sendChange } from "../sendChange";
import { useSaid, useSending } from "../useSending";
import { FileDrop } from "../FileDrop";
import { pickPicture } from "../designer/image";
import { codeDigits } from "../digits";
import { PaymentMark } from "../PaymentMethodIcon";
import { longCode, LongCodeInput, longReady } from "../LongCode";
import { imageRules } from "../safe";
import { colourName } from "../safeOrder";
import { lineName } from "../productWords";
import { dateText } from "../jordanTime";
import { RETURN_NOTE_MAX, RETURN_PHOTOS, RETURN_REASONS, returnHad, type ReturnReason, type ReturnState } from "../returnRules";
import { daysWords, RETURN_REASON_WORDS, RETURN_STATE_CUSTOMER } from "../returnsContent";
import type { CustomerOrder } from "@/server/returns";
import { useStoreTone } from "./storeTone";
import { dropWords, useKeptWords } from "./keptWords";
import { Jod } from "../Jod";

type Lang = "ar" | "en";
export type ReturnPolicy = { title: string; text: string } | null;

const W = {
  ar: {
    title: "طلب إرجاع",
    yours: "حالة الإرجاع",
    back: "العودة إلى المتجر",
    loading: "جارٍ التحميل…",
    find: "اكتب رقم طلبك، ويصل رمز إلى البريد الذي طلبت به.",
    number: "رقم الطلب",
    numberBad: "اكتب رقم الطلب كما وصلك، مثل 1042.",
    send: "أرسل الرمز",
    sending: "جارٍ الإرسال",
    sent: "إذا كان الطلب {n} مسجَّلًا ببريد إلكتروني، فسيصل الرمز إليه خلال دقائق.",
    code: "الرمز المكوّن من 6 أرقام",
    codeLong: "الرمز الموجود في الرسالة",
    toLong: "رمزي فيه أحرف وأرقام",
    toDigits: "رمزي من 6 أرقام",
    longBad: "اكتب الرمز كما هو في الرسالة.",
    confirm: "تأكيد",
    checking: "جارٍ التحقق",
    wrong: "الرمز غير صحيح أو انتهت مدته.",
    codeBad: "اكتب الأرقام الستة.",
    again: "أرسل رمزًا جديدًا",
    againIn: "رمز جديد بعد {s} ث",
    other: "رقم طلب آخر",
    noEmail: "طلبت بلا بريد إلكتروني؟ تواصل مع المتجر ليفتح لك الإرجاع.",
    ended: "انتهت مدة هذا الرابط أو أنه غير صحيح. اكتب رقم طلبك ليصلك رمز.",
    lost: "لم يعد هذا الطلب مفتوحًا هنا. أرسل رمزًا إلى بريده لتكمل، وما اخترته وكتبته ما زال محفوظًا.",
    slow: "محاولات كثيرة. حاول بعد قليل.",
    net: "تعذّر الاتصال. حاول مرة أخرى.",
    retry: "حاول مرة أخرى",
    order: "الطلب {n}",
    until: "يمكنك طلب الإرجاع حتى {d}",
    which: "ماذا تريد أن ترجع؟",
    notThis: "لا يمكن إرجاعه",
    gone: "أُرجع من قبل",
    of: "{q} من {n}",
    less: "أقل",
    more: "أكثر",
    why: "ما السبب؟",
    note: "أخبر المتجر بالتفاصيل (اختياري)",
    photos: "صور (اختياري)",
    photosHint: "تساعد المتجر على الرد أسرع",
    addPhotos: "أضف صورًا للمنتج",
    photoBad: "تعذّرت قراءة هذه الصورة. جرّب صورة أخرى.",
    remove: "أزل الصورة",
    policy: "سياسة الإرجاع في هذا المتجر",
    noPolicy: "لم يكتب المتجر سياسة إرجاع. اسأله من يدفع توصيل الإرجاع قبل أن ترسل المنتج.",
    submit: "أرسل طلب الإرجاع",
    submitting: "جارٍ الإرسال",
    pick: "اختر منتجًا واحدًا على الأقل.",
    pickWhy: "اختر السبب.",
    done: "وصل طلبك إلى المتجر",
    doneText: "سيراجعه المتجر، ونرسل لك بريدًا عند الرد.",
    doneNoMail: "سيراجعه المتجر، ويظهر الرد في هذه الصفحة.",
    follow: "طلب الإرجاع",
    steps: ["أُرسل", "قُبل", "وصل المتجر", "أُعيد المبلغ"],
    refuse: "سبب المتجر",
    backMoney: "أُعيد إليك",
    states: {
      off: "لا يستقبل هذا المتجر طلبات إرجاع هنا. تواصل معه مباشرة.",
      "not-delivered": "يمكنك طلب الإرجاع بعد استلام الطلب.",
      refunded: "أُعيد مبلغ هذا الطلب، فلا يوجد ما يُرجع.",
      cancelled: "أُلغي هذا الطلب، فلا يوجد ما يُرجع.",
      late: "انتهت مدة الإرجاع لهذا الطلب ({d} بعد التوصيل).",
      none: "لا يوجد في هذا الطلب ما يمكن إرجاعه.",
      many: "لكل طلب إرجاع واحد فقط. تواصل مع المتجر إن احتجت شيئًا آخر.",
    },
    failed: "لم يُرسل الطلب. حاول مرة أخرى.",
    changed: "تغيّر ما يمكن إرجاعه من هذا الطلب. راجع اختيارك ثم أرسله.",
    full: "تعذّر حفظ الصور الآن. أرسل الطلب بلا صور.",
  },
  en: {
    title: "Request a return",
    yours: "Your return",
    back: "Back to the store",
    loading: "Loading…",
    find: "Type your order number, and a code goes to the email you ordered with.",
    number: "Order number",
    numberBad: "Type the order number as you got it, such as 1042.",
    send: "Send the code",
    sending: "Sending",
    sent: "If order {n} was placed with an email, the code reaches it within minutes.",
    code: "The 6-digit code",
    codeLong: "The code from the email",
    toLong: "My code has letters and numbers",
    toDigits: "My code is 6 digits",
    longBad: "Type the code as it is in the email.",
    confirm: "Confirm",
    checking: "Checking",
    wrong: "The code is wrong or has expired.",
    codeBad: "Type the six digits.",
    again: "Send a new code",
    againIn: "New code in {s}s",
    other: "Another order number",
    noEmail: "Ordered without an email? Contact the store and it can open the return for you.",
    ended: "This link has ended or isn't right. Type your order number to get a code.",
    lost: "This order is no longer open here. Send a code to its email to go on. What you chose and wrote is still kept.",
    slow: "Too many tries. Try again shortly.",
    net: "Couldn't connect. Try again.",
    retry: "Try again",
    order: "Order {n}",
    until: "You can ask for a return until {d}",
    which: "What do you want to return?",
    notThis: "Can't be returned",
    gone: "Already returned",
    of: "{q} of {n}",
    less: "Fewer",
    more: "More",
    why: "Why?",
    note: "Tell the store more (optional)",
    photos: "Photos (optional)",
    photosHint: "They help the store answer sooner",
    addPhotos: "Add photos of the product",
    photoBad: "This picture couldn't be read. Try another one.",
    remove: "Remove the photo",
    policy: "This store's return policy",
    noPolicy: "This store hasn't written a return policy. Ask it who pays the return delivery before you send the product.",
    submit: "Send the return request",
    submitting: "Sending",
    pick: "Choose at least one product.",
    pickWhy: "Choose why.",
    done: "Your request reached the store",
    doneText: "The store will look at it, and you'll get an email with its answer.",
    doneNoMail: "The store will look at it, and its answer shows on this page.",
    follow: "Return request",
    steps: ["Sent", "Accepted", "At the store", "Money returned"],
    refuse: "The store's reason",
    backMoney: "Returned to you",
    states: {
      off: "This store doesn't take return requests here. Contact it directly.",
      "not-delivered": "You can ask for a return once you have received the order.",
      refunded: "This order was refunded, so there is nothing to return.",
      cancelled: "This order was cancelled, so there is nothing to return.",
      late: "The time to return this order has passed ({d} after delivery).",
      none: "Nothing in this order can be returned.",
      many: "Each order can have one return. Contact the store if you need anything else.",
    },
    failed: "The request wasn't sent. Try again.",
    changed: "What can be returned in this order has changed. Check your choice, then send it.",
    full: "The photos can't be kept right now. Send the request without photos.",
  },
} as const;

const RED = "#c0262d"; /* an error's red (not a store colour), readable on white */
const TINT = "color-mix(in srgb, var(--sf-primary) 10%, white)";
const card = "bg-white text-[var(--sf-cardtext,#1c1917)] ring-1 ring-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.04)]";
const cardStyle: CSSProperties = { borderRadius: "min(var(--sf-r2), 22px)" };
const field = "h-12 w-full border border-black/35 bg-white px-4 text-[15px] text-[#1c1917] outline-none transition focus:border-[var(--sf-primary)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--sf-primary)_25%,transparent)]";
const ri: CSSProperties = { borderRadius: "var(--sf-ri)" };
const primaryBtn = "inline-flex min-h-12 items-center justify-center gap-2 px-6 py-3 text-[15px] font-bold transition hover:brightness-95 disabled:opacity-60";
const primaryStyle: CSSProperties = { background: "var(--sf-primary)", color: "var(--sf-on)", borderRadius: "var(--sf-pill)" };
const linkCls = "font-bold text-[var(--sf-primarytext,var(--sf-primary))] hover:underline disabled:no-underline disabled:opacity-50";
const STEP_AT: Record<ReturnState, number> = { requested: 0, accepted: 1, received: 2, refunded: 3, refused: 0, closed: 0 };

/** What he picked, wrote and attached for one order of one store: kept while a new code opens that order again */
export type Draft = { slug: string; number: number; picked: Record<number, number>; reason: ReturnReason | null; note: string; photos: string[] };
/* his choice with only what can still be returned */
const stillThere = (picked: Draft["picked"], o: CustomerOrder): Draft["picked"] =>
  Object.fromEntries(Object.entries(picked).flatMap(([i, q]) => (o.lines[Number(i)]?.ok ? [[i, Math.min(q, o.lines[Number(i)].left)]] : [])));
/** The kept draft for the order just opened, or null: never another order's, nor another store's */
export const draftFor = (d: Draft | null, slug: string, o: CustomerOrder): Draft | null => (d && d.slug === slug && d.number === o.number ? { ...d, picked: stillThere(d.picked, o) } : null);

type Reply = { /* 0: no answer came */ status: number; json: (Record<string, unknown> & { order?: CustomerOrder }) | null };
async function ask(slug: string, what: string, body: unknown): Promise<Reply> {
  const r = await sendChange(`/api/public/store/${encodeURIComponent(slug)}/return${what}`, "POST", body, /* only reads the order: always asked anew */ { fresh: what === "/open" });
  return { status: r.status, json: r.data as Reply["json"] };
}
const digits = (v: string) => v.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "");

export type Key = { token: string } | { number: number };
/** Sends the request. `order`: as it is now (sent, or why it can't be asked any more); `lost`: this page may not open the
    order any more (its link ended, or he signed out), so a new code has to; `error`: the words to say, the form stays */
export async function sendReturn(slug: string, who: Key, d: Draft): Promise<{ order: CustomerOrder } | { lost: true } | { error: "net" | "slow" | "full" | "photoBad" | "failed" }> {
  const lines = Object.entries(d.picked).flatMap(([i, q]) => (q > 0 ? [{ i: Number(i), q }] : []));
  const r = await ask(slug, "", { ...who, lines, reason: d.reason, note: d.note, ...(d.photos.length ? { photos: d.photos } : {}) });
  if (r.json?.result === "ok" && r.json.order) return { order: r.json.order };
  if (r.status === 404) return { lost: true };
  if (r.status === 409) {
    /* it can't be asked as this page shows it (sent already, his days ended, the store changed its choices): the order as it is now */
    const now = await ask(slug, "/open", who);
    return now.json?.order ? { order: now.json.order } : now.status === 404 ? { lost: true } : { error: now.status === 429 ? "slow" : "net" };
  }
  return { error: r.status === 0 ? "net" : r.status === 429 ? "slow" : r.json?.result === "full" ? "full" : r.json?.result === "photos" ? "photoBad" : "failed" };
}
/* what the address says after its "#" */
function keyInAddress(): Key | null {
  const h = new URLSearchParams(window.location.hash.slice(1));
  const token = h.get("r") ?? "";
  if (/^[A-Za-z0-9_-]{43}$/.test(token)) return { token };
  const n = Number(h.get("o"));
  return Number.isSafeInteger(n) && n > 0 ? { number: n } : null;
}

export function ReturnRequest({ slug, lang, prices, compact, policy, onClose }: { slug: string; lang: Lang; prices: Lang; compact: boolean; policy: ReturnPolicy; /* left out: no way back (a paused store has nothing else to open) */ onClose?: () => void }) {
  const w = W[lang];
  const [key, setKey] = useState<Key | null>(null);
  const [order, setOrder] = useState<CustomerOrder | null>(null);
  const [state, setState] = useState<"loading" | "find" | "order" | "net" | "slow">("loading");
  /* why the order number is asked: its link ended, or access ended while he filled in the form */
  const [ended, setEnded] = useState<"ended" | "lost" | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [number, setNumber] = useState("");
  const [just, setJust] = useState(false);

  /* the address opened last: a slower answer about the one before it never shows over it */
  const opening = useRef(0);
  const open = async () => {
    const mine = ++opening.current;
    const k = keyInAddress();
    if (!k) return setState("find");
    setState("loading");
    const r = await ask(slug, "/open", k);
    if (mine !== opening.current) return;
    if (r.json?.order) {
      const o = r.json.order;
      setKey(k);
      setDraft((d) => draftFor(d, slug, o));
      setOrder(o);
      return setState("order");
    }
    if (r.status !== 404) return setState(r.status === 429 ? "slow" : "net");
    /* not signed in (or not his): his number is already in the form, and a code opens it */
    if ("number" in k) setNumber(String(k.number));
    setEnded("token" in k ? "ended" : null);
    setState("find");
  };
  useEffect(() => {
    void open();
    const onHash = () => void open();
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [slug]); // eslint-disable-line react-hooks/exhaustive-deps -- once per store: the address is read when it opens or changes

  const found = (token: string, o: CustomerOrder) => {
    setKey({ token });
    setJust(false);
    setDraft((d) => draftFor(d, slug, o));
    setOrder(o);
    setState("order");
    try {
      /* a reload opens the same order while the link lasts */
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}#r=${token}`);
    } catch {
      /* the address stays; the page works */
    }
  };

  return (
    <div className="mx-auto max-w-2xl">
      {onClose && (
        <button type="button" onClick={onClose} className="mb-6 inline-flex items-center gap-2 text-sm font-bold text-[var(--sf-accenttext,var(--sf-accent))] hover:underline">
          <span aria-hidden>{lang === "ar" ? "→" : "←"}</span>
          {w.back}
        </button>
      )}
      <h1 className="mb-5 text-3xl font-extrabold text-[var(--sf-title,var(--sf-text))]" style={{ fontFamily: "var(--sf-heading)" }}>{state === "order" && order && returnHad(order.returns) ? w.yours : w.title}</h1>
      {state === "loading" ? (
        <p role="status" className="py-12 text-center text-sm opacity-60">{w.loading}</p>
      ) : state === "net" || state === "slow" ? (
        <div className="py-12 text-center text-sm">
          <p role="alert">{w[state]}</p>
          <button type="button" onClick={() => void open()} className={`${linkCls} mt-3`}>{w.retry}</button>
        </div>
      ) : state === "find" ? (
        <Find slug={slug} lang={lang} ended={ended} number={number} setNumber={setNumber} onFound={found} />
      ) : (
        order &&
        key && (
          <OrderView
            key={order.returns.length} slug={slug} lang={lang} prices={prices} compact={compact} order={order} who={key} policy={policy} just={just} draft={draft}
            onLost={(d) => {
              setDraft(d);
              setNumber(String(d.number));
              setEnded("lost");
              setState("find");
              window.scrollTo({ top: 0, behavior: "auto" });
            }}
            onOrder={(o) => {
              /* a request of his own waits for the store: sent now, or saved before when its answer got lost on the way */
              setJust(o.returns[0]?.status === "requested");
              setDraft(null);
              setOrder(o);
              /* still asking: he stays by the button, where the page says what changed */
              if (o.state !== "ok") window.scrollTo({ top: 0, behavior: "auto" });
            }}
          />
        )
      )}
    </div>
  );
}

/* ---------------- the order number, then the code ---------------- */

export function Find({ slug, lang, ended, number, setNumber, onFound }: { slug: string; lang: Lang; ended: "ended" | "lost" | null; number: string; setNumber: (n: string) => void; onFound: (token: string, o: CustomerOrder) => void }) {
  const w = W[lang];
  const [step, setStep] = useState<"number" | "code">("number");
  const [code, setCode] = useState("");
  /* the code is one of letters and digits, sent when many were asked for (server/longCodes.ts). The answer never says
     so (it would tell whether the order exists): he says it, or pastes it. */
  const [long, setLong] = useState(false);
  /* (the number and the code can't change while they are sent: what the page says next is about them) */
  const form = useSending();
  const [error, setError] = useSaid([step, number, code, long]);
  const [wait, setWait] = useState(0);
  const codeBox = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  useEffect(() => {
    if (step === "code") codeBox.current?.focus({ preventScroll: true });
  }, [step, long]);
  const send = async () => {
    if (!Number(number)) return setError(w.numberBad);
    setError("");
    const r = await form.send(() => ask(slug, "/code", { number, lang }));
    if (!r) return;
    if (r.json?.result !== "sent") return setError(r.status === 429 ? w.slow : w.net);
    form.reset();
    setStep("code");
    setCode("");
    setWait(typeof r.json.again === "number" ? r.json.again : 60);
  };
  const check = async () => {
    if (!(long ? longReady(code) : /^\d{6}$/.test(code))) return setError(long ? w.longBad : w.codeBad);
    setError("");
    const r = await form.send(() => ask(slug, "/verify", { number, code }));
    if (!r) return;
    if (r.json?.order && typeof r.json.token === "string") return onFound(r.json.token, r.json.order);
    setError(r.status === 429 ? w.slow : r.status === 401 || r.status === 400 ? w.wrong : w.net);
  };
  return (
    <form
      ref={form.hold}
      noValidate
      className={`${card} p-6 sm:p-8`}
      style={cardStyle}
      onSubmit={(e) => {
        e.preventDefault();
        void (step === "number" ? send : check)();
      }}
    >
      {ended && step === "number" && <p role="status" className="mb-4 px-4 py-3 text-sm" style={{ background: TINT, ...ri }}>{w[ended]}</p>}
      {step === "number" ? (
        <>
          <p className="mb-5 text-sm leading-relaxed opacity-80">{w.find}</p>
          <label htmlFor="ret-number" className="mb-2 block text-sm font-bold">{w.number}</label>
          <input id="ret-number" dir="ltr" inputMode="numeric" autoComplete="off" maxLength={10} placeholder="1042" value={number} onChange={(e) => setNumber(digits(e.target.value))} aria-invalid={!!error || undefined} className={field} style={ri} />
        </>
      ) : (
        <>
          <p className="mb-5 text-sm leading-relaxed">{w.sent.replace("{n}", `\u2066#${number}\u2069`)}</p>
          <label htmlFor="ret-code" className="mb-2 block text-sm font-bold">{long ? w.codeLong : w.code}</label>
          {long ? (
            <LongCodeInput ref={codeBox} id="ret-code" value={code} onChange={setCode} aria-invalid={!!error || undefined} className={`${field} text-lg font-bold`} style={ri} />
          ) : (
          <input
            ref={codeBox} id="ret-code" dir="ltr" inputMode="numeric" autoComplete="one-time-code" placeholder="••••••" value={code}
            onChange={(e) => {
              if (/[a-z]/i.test(e.target.value)) {
                setLong(true);
                setCode(longCode(e.target.value));
              } else setCode(codeDigits(e.target.value));
            }} aria-invalid={!!error || undefined} className={`${field} text-center text-xl font-bold tracking-[0.5em]`} style={ri}
          />
          )}
          <button type="button" onClick={() => { setLong(!long); setCode(""); }} className={`${linkCls} mt-3 text-sm`}>{long ? w.toDigits : w.toLong}</button>
        </>
      )}
      {error && <p role="alert" className="mt-3 text-sm font-semibold" style={{ color: RED }}>{error}</p>}
      <button type="submit" disabled={form.busy} data-save-state="" className={`${primaryBtn} mt-6 w-full`} style={primaryStyle}>
        {form.busy ? (step === "number" ? w.sending : w.checking) : step === "number" ? w.send : w.confirm}
      </button>
      {step === "code" ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
          <button type="button" disabled={wait > 0 || form.busy} onClick={() => void send()} className={linkCls}>{wait > 0 ? w.againIn.replace("{s}", String(wait)) : w.again}</button>
          <button type="button" onClick={() => setStep("number")} className="font-semibold opacity-70 hover:underline">{w.other}</button>
        </div>
      ) : null}
      <p className="mt-5 text-xs leading-relaxed opacity-70">{w.noEmail}</p>
    </form>
  );
}

/* ---------------- the order: what comes back, or the request being followed ---------------- */

function Picture({ src, className = "h-16 w-16" }: { src?: string; className?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className={`${className} shrink-0 object-cover`} style={ri} />
  ) : (
    <span aria-hidden className={`${className} shrink-0`} style={{ background: TINT, ...ri }} />
  );
}

export function OrderView({ slug, lang, prices, compact, order, who, policy, just, draft, onOrder, onLost }: { slug: string; lang: Lang; prices: Lang; compact: boolean; order: CustomerOrder; who: Key; policy: ReturnPolicy; just: boolean; /* what he had in the form before a new code opened this order again */ draft: Draft | null; onOrder: (o: CustomerOrder) => void; onLost: (d: Draft) => void }) {
  const w = W[lang];
  const money = (n: number): ReactNode => <Jod n={n} lang={prices} curAs="span" />;
  const day = (t: number) => dateText(t, lang, "dayMonth");
  const [picked, setPicked] = useState<Draft["picked"]>(draft?.picked ?? {});
  const [reason, setReason] = useState<ReturnReason | null>(draft?.reason ?? null);
  const [note, setNote] = useState(draft?.note ?? "");
  const [photos, setPhotos] = useState<string[]>(draft?.photos ?? []);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  /* (nothing in the form changes while it is sent: what the store got is what he sees) */
  const form = useSending();
  const tone = useStoreTone(form.hold, true);
  const chosen = Object.entries(picked).filter(([, q]) => q > 0);
  /* what he chose and wrote comes back after a reload (keptWords.ts); his pictures don't */
  const words = `return:${slug}:${order.number}`;
  useKeptWords(order.state === "ok" ? words : null, { picked, reason, note }, !chosen.length && !reason && !note.trim(), (k) => {
    setPicked(k ? stillThere(k.picked, order) : {});
    setReason(k?.reason ?? null);
    setNote(k?.note ?? "");
    if (!k) setPhotos([]);
  });
  /* sent (its answer may have been lost), or it can't be asked any more */
  useEffect(() => {
    if (order.state !== "ok") dropWords(words);
  }, [order.state, words]);

  const add = async (files: File[]) => {
    setReading(true);
    setError("");
    for (const f of files.slice(0, RETURN_PHOTOS - photos.length)) {
      const p = await pickPicture(f, imageRules.ticket, 1600, "image/jpeg", 0.82).catch(() => null);
      if (p && "url" in p) setPhotos((l) => [...l, p.url].slice(0, RETURN_PHOTOS));
      else setError(w.photoBad);
    }
    setReading(false);
  };
  const send = async () => {
    if (!chosen.length) return setError(w.pick);
    if (!reason) return setError(w.pickWhy);
    setError("");
    const d: Draft = { slug, number: order.number, picked, reason, note, photos };
    const r = await form.send(() => sendReturn(slug, who, d));
    if (!r) return;
    if ("lost" in r) return onLost(d);
    if ("error" in r) return setError(w[r.error]);
    if (r.order.state === "ok") {
      setPicked((p) => stillThere(p, r.order));
      setError(w.changed);
    }
    onOrder(r.order);
  };

  const nameOf = (i: number) => {
    const l = order.lines[i];
    return l ? lineName(l, lang) : "";
  };
  return (
    <div className="grid gap-5">
      {just && order.state === "open" && (
        <div role="status" className={`${card} flex items-center gap-4 p-5`} style={cardStyle}>
          <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-full text-xl font-bold motion-safe:animate-[sfRetPop_0.5s_cubic-bezier(0.34,1.56,0.64,1)_both]" style={{ background: "var(--sf-primary)", color: "var(--sf-on)" }}>✓</span>
          <div>
            <p className="font-extrabold">{w.done}</p>
            <p className="text-sm opacity-75">{order.mail ? w.doneText : w.doneNoMail}</p>
          </div>
        </div>
      )}
      {/* the requests of this order, newest first */}
      {order.returns.map((r, k) => {
        const at = STEP_AT[r.status];
        const off = r.status === "refused" || r.status === "closed";
        return (
          <section key={k} className={`${card} p-5`} style={cardStyle}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold">{w.follow} · <bdi dir="ltr">#{order.number}</bdi></h2>
              <span className="px-3 py-1 text-xs font-bold" style={{ borderRadius: 999, background: off ? "#f1e5e4" : r.status === "refunded" ? "#daf8d8" : TINT }}>{RETURN_STATE_CUSTOMER[r.status][lang]}</span>
            </div>
            <ul className="mt-4 flex flex-wrap gap-3">
              {r.lines.map((l) => (
                <li key={l.i} className="flex min-w-0 max-w-full items-center gap-3 text-sm">
                  <Picture src={order.lines[l.i]?.image} className="h-14 w-14" />
                  <span className="min-w-0"><b className="block truncate"><bdi className="cut-end">{nameOf(l.i)}</bdi></b><span dir="ltr" className="opacity-65">×{l.q}</span></span>
                </li>
              ))}
            </ul>
            {!off && (
              <ol className="mt-5 grid grid-cols-4 gap-2 text-center text-[11px] sm:text-xs">
                {w.steps.map((s, i) => (
                  <li key={s} className={i <= at ? "font-bold" : "opacity-60"} aria-current={i === at ? "step" : undefined}>
                    <span aria-hidden className="mb-1.5 block h-1.5 rounded-full bg-black/10"><span className="block h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none" style={{ width: i <= at ? "100%" : 0, background: "var(--sf-primary)" }} /></span>
                    {s}
                  </li>
                ))}
              </ol>
            )}
            {r.refuse && <p dir="auto" className="mt-4 px-4 py-3 text-sm" style={{ background: "#f8f1f0", ...ri }}><b>{w.refuse}: </b>{r.refuse}</p>}
            {r.status === "refunded" && r.amount !== undefined && (
              <p className="mt-4 flex flex-wrap items-center gap-2 text-sm font-bold">{w.backMoney} {money(r.amount)} {r.pay && <PaymentMark method={r.pay} name={r.pay === "cash" ? (lang === "ar" ? "نقدًا" : "Cash") : lang === "ar" ? "كليك" : "CliQ"} />}</p>
            )}
          </section>
        );
      })}

      {/* why he can't ask now; nothing to add once every piece came back and its money too */}
      {order.state !== "ok" && order.state !== "open" && !(order.state === "refunded" && order.lines.every((l) => !l.left)) && (
        <p role="status" className={`${card} p-5 text-sm`} style={cardStyle}>
          {w.states[order.state].replace("{d}", daysWords(order.days, lang))}
        </p>
      )}

      {order.state === "ok" && (
        <div ref={form.hold} className={`${card} grid gap-7 ${compact ? "p-5" : "p-8"}`} style={{ ...cardStyle, ...tone }}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-extrabold">{w.order.split("{n}")[0]}<bdi dir="ltr">#{order.number}</bdi></h2>
            {order.until && <p className="text-sm opacity-75">{w.until.replace("{d}", day(order.until - 1))}</p>}
          </div>

          <fieldset>
            <legend className="mb-3 font-bold">{w.which}</legend>
            <ul className="grid gap-2.5">
              {order.lines.map((l) => {
                const q = picked[l.i] ?? 0;
                const set = (n: number) => {
                  setPicked((p) => ({ ...p, [l.i]: Math.max(0, Math.min(l.left, n)) }));
                  setError("");
                };
                const more = [l.size, l.colour && colourName(l.colour as Parameters<typeof colourName>[0], lang)].filter(Boolean).join(" · ");
                return (
                  <li key={l.i} className={`flex items-center gap-3 p-3 ring-1 transition ${q ? "ring-2 ring-[var(--sf-primary)]" : "ring-black/10"} ${l.ok ? "" : "opacity-60"}`} style={{ ...ri, ...(q ? { background: TINT } : {}) }}>
                    <Picture src={l.image} />
                    <span className="min-w-0 flex-1 text-sm">
                      <b className="line-clamp-2"><bdi>{lineName(l, lang)}</bdi></b>
                      {more && <span className="block text-xs opacity-70">{more}</span>}
                      <span className="block text-xs opacity-70">{money(l.price)}{l.left > 1 && l.ok ? ` · ${w.of.replace("{q}", String(q)).replace("{n}", String(l.left))}` : ""}</span>
                    </span>
                    {!l.ok ? (
                      <span className="shrink-0 text-xs font-semibold">{l.left ? w.notThis : w.gone}</span>
                    ) : l.left === 1 ? (
                      <input type="checkbox" checked={q > 0} onChange={(e) => set(e.target.checked ? 1 : 0)} aria-label={lineName(l, lang)} className="h-6 w-6 shrink-0" style={{ accentColor: "var(--sf-primary)" }} />
                    ) : (
                      <span role="group" aria-label={lineName(l, lang)} className="inline-flex shrink-0 items-center gap-1">
                        <button type="button" onClick={() => set(q - 1)} disabled={!q} aria-label={w.less} className="h-9 w-9 rounded-full border border-black/35 bg-white text-lg leading-none disabled:opacity-35">−</button>
                        <span aria-live="polite" className="min-w-6 text-center text-sm font-bold">{q}</span>
                        <button type="button" onClick={() => set(q + 1)} disabled={q >= l.left} aria-label={w.more} className="h-9 w-9 rounded-full border border-black/35 bg-white text-lg leading-none disabled:opacity-35">+</button>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </fieldset>

          <fieldset>
            <legend className="mb-3 font-bold">{w.why}</legend>
            <div role="radiogroup" className="flex flex-wrap gap-2">
              {RETURN_REASONS.map((r) => (
                <button key={r} type="button" role="radio" aria-checked={reason === r} onClick={() => { setReason(r); setError(""); }} className="min-h-10 border px-4 py-2 text-sm font-semibold transition" style={{ borderRadius: "var(--sf-pill)", ...(reason === r ? primaryStyle : {}), borderColor: reason === r ? "var(--sf-primary)" : "rgb(0 0 0 / 0.3)" }}>
                  {RETURN_REASON_WORDS[r][lang]}
                </button>
              ))}
            </div>
          </fieldset>

          <label className="block">
            <span className="mb-2 block font-bold">{w.note}</span>
            <textarea dir="auto" rows={3} maxLength={RETURN_NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} className={`${field} !h-auto py-3 leading-relaxed`} style={ri} />
          </label>

          <div>
            <p className="mb-2 font-bold">{w.photos}</p>
            <FileDrop
              lang={lang} accept="image/jpeg,image/png,image/webp" multiple compact busy={reading} onFiles={(f) => void add(f)} label={w.addPhotos} hint={w.photosHint} note={`${photos.length}/${RETURN_PHOTOS}`} full={photos.length >= RETURN_PHOTOS}
              tiles={
                photos.length
                  ? photos.map((p, i) => (
                      <span key={i} className="relative block aspect-square overflow-hidden" style={ri}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p} alt="" className="h-full w-full object-cover" />
                        <button type="button" onClick={() => { setPhotos((l) => l.filter((_, k) => k !== i)); setError(""); }} aria-label={w.remove} className="absolute end-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-black/70 text-sm text-white">×</button>
                      </span>
                    ))
                  : undefined
              }
            />
          </div>

          {policy?.text.trim() ? (
            <section className="p-4 text-sm" style={{ background: TINT, ...ri }}>
              <h3 className="font-bold">{w.policy}</h3>
              <div className="mt-2 max-h-52 space-y-2 overflow-y-auto leading-relaxed" tabIndex={0} role="region" aria-label={policy.title}>
                {policy.text.split("\n").map((l) => l.trim()).filter(Boolean).map((l, i) => <p key={i} dir="auto">{l}</p>)}
              </div>
            </section>
          ) : (
            <p className="p-4 text-sm" style={{ background: TINT, ...ri }}>{w.noPolicy}</p>
          )}

          <div>
            {error && <p role="alert" className="mb-3 text-sm font-semibold" style={{ color: RED }}>{error}</p>}
            <button type="button" disabled={form.busy || reading} data-save-state="" onClick={() => void send()} className={`${primaryBtn} w-full`} style={primaryStyle}>{form.busy ? w.submitting : w.submit}</button>
          </div>
        </div>
      )}
    </div>
  );
}
