"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CLOSE_NOTE_MAX, CLOSE_REASONS } from "./closeReasons";
import { DashModal } from "./DashModal";
import { demoOff, demoOffText, useDemo } from "./demoSandbox";
import { secondsText } from "./EmailCodeStep";
import { merchantCall, onServer } from "./merchantApi";
import { newAttempt } from "./ticketsApi";
import { pushNotification } from "./notifications";
import { usePrefs } from "./Prefs";
import { useLeaveGuard } from "./leaveGuard";
import { useSaveHold } from "./saveHold";
import { StatefulButton, useSaveState } from "./StatefulButton";
import { CodeInput } from "./TwoStepSettings";

/* "Close my account", on the settings page. The privacy policy and the terms (legalContent.ts) say a merchant can ask
   Bastah to close his account and delete his data. Closing it is not done by the app yet: Bastah's support team does it
   by hand, so the request goes to them as a support ticket (app/api/account/close), and the merchant follows it in
   Support like any other ticket. When the app can close an account by itself, this is the place to change.
   Before it goes (owner, 15 Dec 2026): a reason, chosen from a short list (components/closeReasons.ts) with an optional
   note, and a 6-digit code emailed to the account's address (server/emailVerify.ts, purpose "close"); the server checks
   both. While a request is open the button is hidden and the page points to its ticket instead. The button is red, like
   log out.
   Signed in only: the tour shows it switched off, and signed out there is no account to close. */

const card = "rounded-2xl bg-card p-5 shadow-sm ring-1 ring-fg/10 sm:p-7";
/* red like log out (LogOut.tsx), in the settings page's button size */
const red = "h-11 rounded-xl border border-rose-500/50 px-5 text-sm font-semibold text-rose-600 transition hover:bg-rose-500/10";
const ghost = "h-11 rounded-xl border border-fg/20 px-5 text-sm font-semibold transition hover:bg-soft";
const sendCls = "inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 text-sm font-semibold text-white transition hover:bg-rose-700";
const link = "text-sm font-semibold text-primary underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:text-muted disabled:no-underline";
const field = "w-full rounded-xl border border-control bg-card px-4 py-3 text-sm outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/25";

const words = {
  en: {
    title: "Close account",
    hint: "Your store, products and orders will be deleted, except what the law requires us to keep.",
    open: "Close my account",
    askTitle: "Close your account?",
    askBody: "Accounts are closed by Bastah's support team. Send the request and they'll contact you in a support ticket before anything is deleted.",
    why: "Why are you leaving?",
    note: "Anything else you'd like to tell us? (optional)",
    sentTo: (to: string) => `To confirm it's you, we sent a 6-digit code to ${to}. Type it here.`,
    notSent: "We couldn't send a code to your email just now. Send a new code to continue.",
    yourEmail: "your email",
    code: "6-digit code",
    resend: "Send a new code",
    resendIn: (n: number) => `Send a new code in ${secondsText(n, "en")}`,
    resent: "We sent a new code. Use the code in the newest email.",
    send: "Send the request",
    sending: "Sending",
    done: "Sent",
    cancel: "Cancel",
    close: "Close",
    pickReason: "Choose a reason.",
    typeCode: "Type the 6-digit code from the email.",
    wrongCode: "That code isn't right. Use the code in the newest email from Bastah.",
    expired: "This code has expired. Send a new code.",
    tooMany: "Too many wrong tries for this code. Send a new code.",
    locked: "Too many wrong tries. For your safety, wait an hour and try again.",
    slow: "Too many tries. Wait a few minutes and try again.",
    sendFailed: "We couldn't send the email just now. Try again in a moment.",
    unavailable: "Bastah can't send email right now. Try again later.",
    server: "We couldn't reach Bastah right now. Try again.",
    pending: (n: number) => `Your request to close this account is open as ticket #${n}. Bastah's team will contact you there.`,
    see: "Open the ticket",
  },
  ar: {
    title: "إغلاق الحساب",
    hint: "سيُحذف متجرك ومنتجاتك وطلباتك، باستثناء ما يُلزمنا القانون بالاحتفاظ به.",
    open: "إغلاق حسابي",
    askTitle: "إغلاق حسابك؟",
    askBody: "يُغلق فريق دعم بسطة الحسابات بنفسه. أرسل الطلب وسيتواصل معك الفريق في تذكرة دعم قبل حذف أي شيء.",
    why: "لماذا تغادر؟",
    note: "هل تودّ إخبارنا بشيء آخر؟ (اختياري)",
    sentTo: (to: string) => `للتأكد من أنك صاحب الحساب، أرسلنا رمزًا من 6 أرقام إلى ${to}. اكتبه هنا.`,
    notSent: "لم نتمكّن من إرسال رمز إلى بريدك الآن. أرسل رمزًا جديدًا للمتابعة.",
    yourEmail: "بريدك الإلكتروني",
    code: "رمز من 6 أرقام",
    resend: "إرسال رمز جديد",
    resendIn: (n: number) => `إرسال رمز جديد بعد ${secondsText(n, "ar")}`,
    resent: "أرسلنا رمزًا جديدًا. استخدم الرمز الموجود في أحدث رسالة.",
    send: "إرسال الطلب",
    sending: "جارٍ الإرسال",
    done: "تم الإرسال",
    cancel: "إلغاء",
    close: "إغلاق",
    pickReason: "اختر سببًا.",
    typeCode: "اكتب الرمز المكوّن من 6 أرقام من الرسالة.",
    wrongCode: "الرمز غير صحيح. استخدم الرمز الموجود في أحدث رسالة من بسطة.",
    expired: "انتهت صلاحية هذا الرمز. أرسل رمزًا جديدًا.",
    tooMany: "محاولات خاطئة كثيرة لهذا الرمز. أرسل رمزًا جديدًا.",
    locked: "محاولات خاطئة كثيرة. حفاظًا على أمانك، انتظر ساعة ثم حاول مرة أخرى.",
    slow: "محاولات كثيرة. انتظر بضع دقائق ثم حاول مرة أخرى.",
    sendFailed: "لم نتمكّن من إرسال الرسالة الآن. حاول مرة أخرى بعد قليل.",
    unavailable: "لا تستطيع بسطة إرسال البريد الآن. حاول لاحقًا.",
    server: "تعذّر الاتصال ببسطة الآن. حاول مرة أخرى.",
    pending: (n: number) => `طلب إغلاق هذا الحساب مفتوح في التذكرة رقم ${n}. سيتواصل معك فريق بسطة فيها.`,
    see: "فتح التذكرة",
  },
};

/** The settings page section. email: the account's address, named when the code is sent to it. */
export function CloseAccount({ email }: { email?: string }) {
  const { lang } = usePrefs();
  const w = words[lang];
  const tour = useDemo();
  /* known after the first render (the browser's sign-in is not known on the server) */
  const [signedIn, setSignedIn] = useState(false);
  /* the request still open (its ticket number): the button is hidden while there is one; undefined until known */
  const [open, setOpen] = useState<number | null | undefined>(undefined);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [code, setCode] = useState("");
  /* whether the last code asked for really went */
  const [codeSent, setCodeSent] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);
  const [info, setInfo] = useState("");
  const [error, setError] = useState("");
  /* one key per request being written, so a double press or a retry after a lost answer makes one ticket */
  const [attempt, setAttempt] = useState("");
  const saving = useSaveState();
  const busy = saving.state === "loading";
  /* nothing typed while it saves, or as it closes, is lost: the fields wait */
  const hold = useSaveHold<HTMLFormElement>(busy || saving.state === "success");
  const leave = useLeaveGuard(asking && saving.state !== "success" && (reason !== null || note.trim() !== "" || code !== ""), busy);
  /* the one-minute wait after a code: kept across Cancel, so opening the dialog again never sends another at once */
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const wait = Math.max(0, Math.ceil((until - now) / 1000));
  useEffect(() => {
    if (!wait) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [wait]);
  const startWait = () => {
    setUntil(Date.now() + 60_000);
    setNow(Date.now());
  };

  useEffect(() => {
    const on = onServer();
    setSignedIn(on);
    if (!on) return;
    void merchantCall("/api/account/close", "GET").then((r) => setOpen(r?.status === 200 && typeof r.data.open === "number" ? r.data.open : null));
  }, []);

  if (!signedIn && !tour) return null;

  const why = (result: unknown) =>
    result === "wrong-code" ? w.wrongCode
    : result === "expired" ? w.expired
    : result === "too-many" ? w.tooMany
    : result === "locked" ? w.locked
    : result === "slow-down" ? w.slow
    : result === "send-failed" ? w.sendFailed
    : result === "unavailable" ? w.unavailable
    : w.server;

  /* the request was already open (another tab or device): the dialog closes and the page points to it */
  const alreadyOpen = (n: unknown) => {
    setAsking(false);
    setOpen(typeof n === "number" ? n : null);
  };

  /* a code to the account's email; within a minute of the last one nothing new is sent (that code still works) */
  const sendCode = async (again: boolean) => {
    if (sendingCode || wait) return;
    setSendingCode(true);
    setError("");
    setInfo("");
    const r = await merchantCall("/api/account/close", "POST", { send: true, lang });
    setSendingCode(false);
    if (r?.data.result === "already-open") return alreadyOpen(r.data.number);
    if (r?.status !== 200) {
      if (r?.data.result === "slow-down") startWait();
      setCodeSent(false);
      return setError(why(r?.data.result));
    }
    startWait();
    setCodeSent(true);
    if (again) setInfo(w.resent);
  };

  const start = () => {
    if (tour || !signedIn) return;
    setReason(null);
    setNote("");
    setCode("");
    setError("");
    setInfo("");
    setAttempt(newAttempt());
    saving.reset();
    setAsking(true);
    if (wait) return;
    void sendCode(false);
  };

  const submit = async () => {
    if (saving.state === "loading" || saving.state === "success") return;
    if (reason === null) return setError(w.pickReason);
    if (code.length !== 6) return setError(w.typeCode);
    setError("");
    setInfo("");
    saving.start();
    const r = await merchantCall("/api/account/close", "POST", { reason, note, code, lang, requestKey: attempt });
    if (r?.data.result === "already-open") {
      saving.reset();
      return alreadyOpen(r.data.number);
    }
    if (r?.status !== 200 || typeof r.data.number !== "number") {
      saving.finish(false);
      if (r?.data.result === "wrong-code" || r?.data.result === "expired" || r?.data.result === "too-many") setCode("");
      /* a refused code: the next press is a new try, so it gets a new key */
      setAttempt(newAttempt());
      return setError(why(r?.data.result));
    }
    const n = r.data.number;
    saving.finish(true);
    pushNotification("ticketCreated", { id: `#${n}` });
    saving.afterSaved(() => {
      setAsking(false);
      setOpen(n);
    });
  };

  const cancel = () => leave(() => setAsking(false));

  return (
    <section id="close-account" className={`${card} scroll-mt-24`}>
      <h2 className="text-xl font-bold">{w.title}</h2>
      <p className="mt-2 text-sm text-muted">{w.hint}</p>

      {typeof open === "number" ? (
        <p role="status" className="mt-5 text-sm font-semibold">
          {w.pending(open)}{" "}
          <Link href={`/support?ticket=${open}`} className="text-primary underline underline-offset-4">
            {w.see}
          </Link>
        </p>
      ) : (open === null || tour) && (
        <div className="mt-5">
          <button type="button" onClick={start} disabled={tour} title={tour ? demoOffText(lang) : undefined} className={`${red} ${demoOff}`}>
            {w.open}
          </button>
        </div>
      )}

      {asking && (
        <DashModal
          title={w.askTitle}
          onClose={cancel}
          locked={busy}
          labelId="close-account-ask"
          closeLabel={w.close}
          footer={
            <>
              <StatefulButton type="submit" form="close-account-form" state={saving.state} loadingText={w.sending} successText={w.done} className={sendCls}>
                {w.send}
              </StatefulButton>
              <button type="button" onClick={cancel} className={ghost}>
                {w.cancel}
              </button>
            </>
          }
        >
          <form
            ref={hold}
            id="close-account-form"
            noValidate
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <p className="text-sm text-muted">{w.askBody}</p>

            <fieldset>
              <legend className="mb-2 text-sm font-semibold">
                {w.why} <span aria-hidden className="text-rose-600">*</span>
              </legend>
              <div className="space-y-1">
                {CLOSE_REASONS[lang].map((text, i) => (
                  <label key={i} className="flex cursor-pointer items-center gap-2.5 py-1 text-sm">
                    <input
                      type="radio"
                      name="close-reason"
                      required
                      data-autofocus={i === 0 ? true : undefined}
                      checked={reason === i}
                      onChange={() => (setReason(i), setError(""))}
                      className="h-4 w-4 accent-[rgb(var(--primary))]"
                    />
                    {text}
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold">{w.note}</span>
              <textarea value={note} maxLength={CLOSE_NOTE_MAX} rows={3} onChange={(e) => setNote(e.target.value)} className={`${field} resize-y`} />
            </label>

            <div className="space-y-2">
              <p className="text-sm">{codeSent ? w.sentTo(email || w.yourEmail) : sendingCode ? "…" : w.notSent}</p>
              <CodeInput id="close-account-code" label={w.code} value={code} onChange={(v) => (setCode(v), setError(""))} invalid={!!error && code.length > 0} describedBy={error ? "close-account-error" : undefined} />
              <button type="button" disabled={sendingCode || wait > 0} onClick={() => void sendCode(true)} className={link}>
                {wait > 0 ? w.resendIn(wait) : w.resend}
              </button>
            </div>

            {info && <p role="status" className="text-sm text-muted">{info}</p>}
            {error && <p id="close-account-error" role="alert" className="text-sm text-rose-600">{error}</p>}
          </form>
        </DashModal>
      )}
    </section>
  );
}
