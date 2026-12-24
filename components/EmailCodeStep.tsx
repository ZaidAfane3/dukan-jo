"use client";

import { secondsText } from "./arCount";
import { useEffect, useRef, useState } from "react";
import type { CodeAnswer } from "./accounts";
import type { Lang } from "./content";
import type { Said } from "./merchantApi";
import { usePrefs } from "./Prefs";
import { useSaveHold } from "./saveHold";
import { whyRefused } from "./whyRefused";
import { LongCodeInput, longReady } from "./LongCode";
import { CodeInput, codeField, RecoveryInput, recoveryReady } from "./TwoStepSettings";

/* The page that asks for the 6-digit code Bastah emailed: at sign-up (the account is made once it is right), at sign-in
   with 2-step on, and in Settings for a new email or for turning 2-step on or off (server/emailVerify.ts). It takes the
   place of the form, in the page's own language. The code box, Continue, "Send a new code" (it waits a minute after
   each code, and after "too many" too, so pressing it again and again can't use the allowance up), and a way back.
   At sign-in, a recovery code can be typed instead (the mailbox can't be reached). With 2-step codes by phone (owner,
   15 Dec 2026), the sign-in's code comes by WhatsApp instead (`by` "phone"): the same page, its words about the
   WhatsApp message (phoneWords). When a WhatsApp message fails, the code goes to the account's email instead
   (server/twoStep.ts): the page then talks about the email and says WhatsApp could not be sent (`where`, read again
   after each new code). WhatsApp can also take a message the phone never gets, so a code that went to the phone comes
   with "Didn't get it on WhatsApp? Email me the code" (`onEmailInstead`): the same code's ref, to the account's own
   email, and the page then names that email. */

/* its countdown, also used by the other pages that send a code */
export { secondsText };

const words = {
  en: {
    sentTo: "We sent a 6-digit code to",
    notSentTo: "We couldn't send the code to",
    sentInstead: "We couldn't send the WhatsApp message, so we emailed a 6-digit code to",
    notSentHow: "Press “Send a new code” to try again.",
    recoveryHow: "Type one of the recovery codes you saved when you turned on 2-step sign-in. Each code works once.",
    label: "6-digit code",
    sentToLong: "Many codes were asked for this email, so for your safety the code is now 10 letters and numbers, and we send one an hour at most. It works for at least 30 minutes from now. Look for the newest code of that length, not a 6-digit one, in the messages we sent to",
    labelLong: "Code from the email",
    shortLong: "Type the code as it is in the email.",
    wrongLong: "That code isn't right. Use the newest code of 10 letters and numbers from Bastah.",
    verify: "Continue",
    checking: "Checking…",
    resend: "Send a new code",
    resendIn: (s: number) => `Send a new code in ${secondsText(s, "en")}`,
    sending: "Sending…",
    sent: "We sent a new code. Use the code in the newest email; it works for 10 minutes.",
    short: "Type the 6 digits from the email.",
    shortRecovery: "Type the 8 letters and digits of the recovery code.",
    wrong: "That code isn't right. Use the code in the newest email from Bastah.",
    wrongRecovery: "That recovery code isn't right, or it was already used.",
    expired: "This code has expired. Send a new code.",
    tooMany: "Too many wrong tries for this code. Send a new code.",
    locked: "Too many wrong tries. For your safety, wait an hour and try again.",
    lockedRecovery: "Too many wrong tries with emailed codes. You can still sign in with a recovery code.",
    slowDown: "Too many codes were sent to this email. Try again later.",
    recoveryWait: "Too many wrong recovery codes. Wait 15 minutes and try again.",
    sendFailed: "We couldn't send the email. Check the address is right, or try again in a moment.",
    taken: "This email is already in use.",
    takenPhone: "This mobile number is already in use.",
    gone: "This took too long. Start again.",
    noAnswer: "No answer from Bastah. Check your connection and try again.",
    spam: "Can't find it? Check your spam or junk folder.",
    useRecovery: "Can't reach your email? Use a recovery code",
    useEmail: "Use the code from the email",
    recovery: "Recovery code",
    emailMe: "Didn't get it on WhatsApp? Email me the code",
  },
  ar: {
    sentTo: "أرسلنا رمزًا من 6 أرقام إلى",
    notSentTo: "لم نتمكّن من إرسال الرمز إلى",
    sentInstead: "لم نتمكّن من إرسال رسالة واتساب، فأرسلنا رمزًا من 6 أرقام إلى بريدك",
    notSentHow: "اضغط «إرسال رمز جديد» لتحاول مرة أخرى.",
    recoveryHow: "اكتب أحد رموز الاسترداد التي حفظتها عند تفعيل التحقّق بخطوتين. يصلح كل رمز مرة واحدة.",
    label: "رمز من 6 أرقام",
    sentToLong: "طُلبت رموز كثيرة لهذا البريد، لذلك أصبح الرمز من 10 أحرف وأرقام حفاظًا على أمانك، ونرسل رمزًا واحدًا كل ساعة على الأكثر، وهو صالح لمدة 30 دقيقة على الأقل من الآن. ابحث عن أحدث رمز بهذا الطول، لا رمز من 6 أرقام، في الرسائل التي أرسلناها إلى",
    labelLong: "الرمز الموجود في الرسالة",
    shortLong: "اكتب الرمز كما هو في الرسالة.",
    wrongLong: "الرمز غير صحيح. استخدم أحدث رمز من 10 أحرف وأرقام وصلك من بسطة.",
    verify: "متابعة",
    checking: "جارٍ التحقّق…",
    resend: "إرسال رمز جديد",
    resendIn: (s: number) => `إرسال رمز جديد بعد ${secondsText(s, "ar")}`,
    sending: "جارٍ الإرسال…",
    sent: "أرسلنا رمزًا جديدًا. استخدم الرمز الموجود في أحدث رسالة، وهو صالح لمدة 10 دقائق.",
    short: "اكتب الأرقام الستة الموجودة في الرسالة.",
    shortRecovery: "اكتب الأحرف والأرقام الثمانية في رمز الاسترداد.",
    wrong: "الرمز غير صحيح. استخدم الرمز الموجود في أحدث رسالة من بسطة.",
    wrongRecovery: "رمز الاسترداد غير صحيح، أو سبق استخدامه.",
    expired: "انتهت صلاحية هذا الرمز. اطلب رمزًا جديدًا.",
    tooMany: "محاولات خاطئة كثيرة لهذا الرمز. اطلب رمزًا جديدًا.",
    locked: "محاولات خاطئة كثيرة. حفاظًا على أمانك، انتظر ساعة ثم حاول مرة أخرى.",
    lockedRecovery: "محاولات خاطئة كثيرة بالرموز المُرسَلة إلى بريدك. لا يزال بإمكانك الدخول برمز استرداد.",
    slowDown: "أُرسلت رموز كثيرة إلى هذا البريد. حاول مرة أخرى لاحقًا.",
    recoveryWait: "رموز استرداد خاطئة كثيرة. انتظر 15 دقيقة ثم حاول مرة أخرى.",
    sendFailed: "لم نتمكّن من إرسال الرسالة. تأكّد من صحة البريد، أو حاول مرة أخرى بعد قليل.",
    taken: "هذا البريد مستخدم بالفعل.",
    takenPhone: "رقم الجوال هذا مستخدم بالفعل.",
    gone: "استغرق الأمر وقتًا طويلًا. ابدأ من جديد.",
    noAnswer: "لا يوجد رد من بسطة. تحقّق من اتصالك وحاول مرة أخرى.",
    spam: "لم تجده؟ تحقّق من مجلد الرسائل غير المرغوب فيها.",
    useRecovery: "لا يمكنك الوصول إلى بريدك؟ الدخول برمز استرداد",
    useEmail: "الدخول بالرمز المُرسَل إلى بريدك",
    recovery: "رمز الاسترداد",
    emailMe: "لم يصلك على واتساب؟ أرسل الرمز إلى بريدي",
  },
};

/* the words that change when the code came by WhatsApp (2-step sign-in by phone) */
const phoneWords = {
  en: {
    sent: "We sent a new code. Use the code in the newest WhatsApp message; it works for 10 minutes.",
    short: "Type the 6 digits from the WhatsApp message.",
    wrong: "That code isn't right. Use the code in the newest WhatsApp message from Bastah.",
    lockedRecovery: "Too many wrong tries with codes sent to your phone. You can still sign in with a recovery code.",
    slowDown: "Too many codes were sent to this number. Try again later.",
    sendFailed: "We couldn't send the WhatsApp message. Try again in a moment.",
    useRecovery: "Can't reach your phone? Use a recovery code",
    useEmail: "Use the code sent to WhatsApp",
  },
  ar: {
    sent: "أرسلنا رمزًا جديدًا. استخدم الرمز الموجود في أحدث رسالة واتساب، وهو صالح لمدة 10 دقائق.",
    short: "اكتب الأرقام الستة الموجودة في رسالة واتساب.",
    wrong: "الرمز غير صحيح. استخدم الرمز الموجود في أحدث رسالة واتساب من بسطة.",
    lockedRecovery: "محاولات خاطئة كثيرة بالرموز المُرسَلة إلى جوالك. لا يزال بإمكانك الدخول برمز استرداد.",
    slowDown: "أُرسلت رموز كثيرة إلى هذا الرقم. حاول مرة أخرى لاحقًا.",
    sendFailed: "لم نتمكّن من إرسال رسالة واتساب. حاول مرة أخرى بعد قليل.",
    useRecovery: "لا يمكنك الوصول إلى جوالك؟ الدخول برمز استرداد",
    useEmail: "الدخول بالرمز المُرسَل على واتساب",
  },
};

type W = (typeof words)["en"];
export const codeProblem = (w: W, r: CodeAnswer | undefined): string =>
  r === "wrong" ? w.wrong
  : r === "expired" ? w.expired
  : r === "too-many" ? w.tooMany
  : r === "locked" ? w.locked
  : r === "slow-down" ? w.slowDown
  : r === "recovery-wait" ? w.recoveryWait
  : r === "send-failed" ? w.sendFailed
  : r === "taken" ? w.taken
  : r === "taken-phone" ? w.takenPhone
  : r === "gone" ? w.gone
  : w.noAnswer;

/** What a code's check or a new code came to; `refused`: an answer about the merchant himself (signed out, another account
    in another tab), said in whyRefused.ts's words */
export type StepAnswer = CodeAnswer | { refused: Said };

/* What the note under the box says, kept as what happened, not as words: it is put in words when drawn, so switching
   the page's language changes it too. `recovery`: said about a recovery code (a wrong one is not "the newest email").
   `byEmail`: about a code asked for by email ("Email me the code") that could not be sent: said with the email's words,
   while the page still talks about the WhatsApp message. */
type Note = { ok: true; what: "sent" } | { ok: false; what: StepAnswer | "short"; recovery?: boolean; byEmail?: boolean };
const noteText = (w: W, n: Note, lang: Lang): string =>
  n.ok ? w.sent
  : typeof n.what === "object" ? whyRefused(lang, n.what.refused) || w.noAnswer
  : n.what === "short" ? (n.recovery ? w.shortRecovery : w.short)
  : n.recovery && n.what === "wrong" ? w.wrongRecovery
  : codeProblem(w, n.what);

/** Whether the code typed stays in its box after a check: only when no answer came ("check your connection and try
    again" is then one press, not six digits again). Any real answer means this code is no use, or used. */
export const codeStays = (r: StepAnswer): boolean => r === "error";

/** The same for a form that asks for the code and something else (2-step settings): whether this answer ends the code */
export const codeEnds = (result: unknown): boolean =>
  result === "wrong" || result === "wrong-code" || result === "expired" || result === "too-many" || result === "locked";

/* a minute between codes */
const WAIT_SECONDS = 60;

export function EmailCodeStep({
  title,
  to: toAtStart,
  sent = true,
  onSubmit,
  onResend,
  onBack,
  backLabel,
  recovery = false,
  compact = false,
  locked: lockedAtStart = false,
  by: byAtStart = "email",
  where,
  onEmailInstead,
  long: longNow,
}: {
  title: string;
  /** the address the code went to (partly hidden at sign-in) */
  to: string;
  /** false: the first code could not be sent */
  sent?: boolean;
  onSubmit: (code: string) => Promise<StepAnswer>;
  onResend: () => Promise<StepAnswer>;
  onBack: () => void;
  backLabel: string;
  /** a recovery code may be typed instead (2-step sign-in) */
  recovery?: boolean;
  /** inside a settings card, not a page of its own */
  compact?: boolean;
  /** no code was sent because of too many wrong codes this hour: the page opens locked */
  locked?: boolean;
  /** how the code came: by email, or by WhatsApp (2-step sign-in by phone) */
  by?: "email" | "phone";
  /** where the newest code went, read again after each new code (2-step sign-in: by WhatsApp, or by email when
      WhatsApp failed: `instead`, or when he asked for it) */
  where?: () => { by: "email" | "phone"; to: string; instead?: boolean };
  /** "Didn't get it on WhatsApp? Email me the code": the same code's ref to the account's own email (`where` then
      names it) */
  onEmailInstead?: () => Promise<CodeAnswer>;
  /** whether the newest code is a long one, of letters and digits (signing up: server/longCodes.ts), read again after
      each new code */
  long?: () => boolean;
}) {
  const { lang } = usePrefs();
  const at = where?.();
  const by = at?.by ?? byAtStart;
  const to = at?.to || toAtStart;
  const instead = by === "email" && !!at?.instead;
  const w: W = by === "phone" ? { ...words[lang], ...phoneWords[lang] } : words[lang];
  const long = !!longNow?.();
  const [code, setCode] = useState("");
  const [byRecovery, setByRecovery] = useState(false);
  const [busy, setBusy] = useState<"check" | "send" | null>(null);
  const [note, setNote] = useState<Note | null>(lockedAtStart ? { ok: false, what: "locked" } : null);
  /* whether a code went out: false when the first one could not be sent, until a new one is */
  const [delivered, setDelivered] = useState(sent);
  const [until, setUntil] = useState(() => (sent ? Date.now() + WAIT_SECONDS * 1000 : 0));
  const [now, setNow] = useState(() => Date.now());
  /* too many wrong emailed codes this hour: the emailed code is refused, so its box and "Send a new code" stop. A
     recovery code is checked on its own, so that way stays open. */
  const [locked, setLocked] = useState(lockedAtStart);
  const stopped = locked && !byRecovery;
  const box = useRef<HTMLFieldSetElement>(null);
  /* the code is not changed under its own check: a wrong one is emptied when the answer comes */
  const hold = useSaveHold<HTMLFormElement>(busy !== null);
  const left = Math.max(0, Math.ceil((until - now) / 1000));
  useEffect(() => {
    if (!left || locked) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [left, locked]);
  useEffect(() => box.current?.querySelector("input")?.focus(), [byRecovery]);

  const ready = byRecovery ? recoveryReady(code) : long ? longReady(code) : code.length === 6;
  const wait = () => {
    setUntil(Date.now() + WAIT_SECONDS * 1000);
    setNow(Date.now());
  };
  const problem = (what: StepAnswer | "short"): Note => ({ ok: false, what, recovery: byRecovery });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || stopped) return;
    if (!ready) return setNote(problem("short"));
    setBusy("check");
    setNote(null);
    const r = await onSubmit(code);
    setBusy(null);
    if (r === "ok") return;
    if (!codeStays(r)) setCode("");
    if (r === "locked" && !byRecovery) setLocked(true);
    setNote(problem(r));
  };

  const resend = async () => {
    if (busy || left || locked) return;
    setBusy("send");
    setNote(null);
    const r = await onResend();
    setBusy(null);
    /* after a code, and after being refused for asking too often, the button waits a minute either way */
    if (r === "ok" || r === "slow-down") wait();
    if (r === "ok") setDelivered(true);
    if (r === "locked") setLocked(true);
    setCode("");
    setNote(r === "ok" ? { ok: true, what: "sent" } : problem(r));
  };

  /* the code went to the phone but never came: a new one to the account's email. Not held by the minute's wait (that
     is for the same way again); the server's caps on codes still count it. */
  const emailInstead = async () => {
    if (busy || locked || !onEmailInstead) return;
    setBusy("send");
    setNote(null);
    const r = await onEmailInstead();
    setBusy(null);
    if (r === "ok" || r === "slow-down") wait();
    if (r === "ok") setDelivered(true);
    if (r === "locked") setLocked(true);
    setCode("");
    setNote(r === "ok" ? { ok: true, what: "sent" } : { ok: false, what: r, recovery: byRecovery, byEmail: true });
  };

  /* between the emailed code and a recovery code: a locked emailed code says so again when it comes back */
  const switchWay = () => {
    const toRecovery = !byRecovery;
    setByRecovery(toRecovery);
    setCode("");
    setNote(locked && !toRecovery ? { ok: false, what: "locked" } : null);
  };
  const typed = (v: string) => {
    setCode(v);
    if (note && !note.ok) setNote(null);
  };

  return (
    <div className={compact ? "space-y-4" : "space-y-6"}>
      <div>
        <span aria-hidden className="grid h-12 w-12 place-items-center rounded-2xl bg-primary/10 text-primary">
          {by === "phone" ? (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} className="h-6 w-6"><rect x="6.5" y="2.5" width="11" height="19" rx="2.5" /><path d="M10.5 18.5h3" strokeLinecap="round" /></svg>
          ) : (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} className="h-6 w-6"><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="m3.5 7 8.5 6 8.5-6" strokeLinejoin="round" /></svg>
          )}
        </span>
        <h1 className={`mt-4 font-extrabold ${compact ? "text-lg" : "text-2xl"}`}>{title}</h1>
        {/* what the box wants: a recovery code, or the emailed code (and whether it could be sent at all). Locked before any
            code went out: nothing to say about one, the message under the box says why */}
        {(byRecovery || delivered || !locked) && <p className="mt-2 text-sm text-muted">
          {byRecovery ? (
            w.recoveryHow
          ) : (
            <>
              {delivered ? (long ? w.sentToLong : instead ? w.sentInstead : w.sentTo) : w.notSentTo} <bdi dir="ltr" className="font-semibold text-fg [overflow-wrap:anywhere]">{to}</bdi>
              {!delivered && <>. {w.notSentHow}</>}
            </>
          )}
        </p>}
      </div>
      <form ref={hold} onSubmit={submit} className="space-y-4" noValidate>
        {/* a fieldset, so the box (whichever it is) can't be typed in while the emailed code is locked */}
        <fieldset ref={box} disabled={stopped} className={`m-0 min-w-0 border-0 p-0 disabled:opacity-50 ${compact ? "max-w-xs" : ""}`}>
          {byRecovery ? (
            <RecoveryInput id="email-code" label={w.recovery} value={code} onChange={typed} />
          ) : long ? (
            <>
              <label htmlFor="email-code" className="mb-2 block text-sm font-semibold">{w.labelLong}</label>
              <LongCodeInput id="email-code" value={code} aria-invalid={(!!note && !note.ok) || undefined} aria-describedby={note ? "email-code-note" : undefined} onChange={typed} className={codeField} />
            </>
          ) : (
            <CodeInput id="email-code" label={w.label} value={code} invalid={!!note && !note.ok} describedBy={note ? "email-code-note" : undefined} onChange={typed} />
          )}
        </fieldset>
        {/* a long code: the line above already says all there is to say about a new one */}
        {note && !(long && note.ok) && (
          <p id="email-code-note" role={note.ok ? "status" : "alert"} className={`text-sm font-medium ${note.ok ? "text-success" : "text-rose-600"}`}>
            {long && !note.ok && note.what === "short" ? w.shortLong : long && !note.ok && note.what === "wrong" ? w.wrongLong : noteText(!note.ok && note.byEmail ? words[lang] : w, note, lang)}
          </p>
        )}
        {/* a locked emailed code at 2-step sign-in: the way that still works is named under the message */}
        {stopped && recovery && <p className="text-sm text-muted">{w.lockedRecovery}</p>}
        <button type="submit" disabled={!!busy || stopped} className={`h-12 rounded-xl bg-ink px-6 text-sm font-semibold text-onink transition hover:bg-deep disabled:cursor-not-allowed disabled:opacity-50 ${compact ? "" : "w-full"}`}>
          {busy === "check" ? w.checking : w.verify}
        </button>
      </form>
      <div className="flex flex-col items-start gap-3 text-sm">
        {/* no new code helps while locked: the button goes, and the message says how long to wait */}
        {!byRecovery && !locked && (
          <button type="button" onClick={() => void resend()} disabled={!!busy || left > 0} className="font-semibold text-primary underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:text-muted disabled:no-underline">
            {busy === "send" ? w.sending : left > 0 ? w.resendIn(left) : w.resend}
          </button>
        )}
        {/* by WhatsApp: the account's email instead, for a message that never came */}
        {by === "phone" && onEmailInstead && !byRecovery && !locked && (
          <button type="button" onClick={() => void emailInstead()} disabled={!!busy} className="font-semibold text-primary underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:text-muted disabled:no-underline">
            {w.emailMe}
          </button>
        )}
        {recovery && (
          <button type="button" onClick={switchWay} disabled={!!busy} className="font-semibold text-primary underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:text-muted disabled:no-underline">
            {byRecovery ? w.useEmail : w.useRecovery}
          </button>
        )}
        <button type="button" onClick={onBack} className="font-semibold text-muted underline-offset-4 hover:text-fg hover:underline">
          {backLabel}
        </button>
        {!byRecovery && delivered && by === "email" && <p className="text-xs text-muted">{w.spam}</p>}
      </div>
    </div>
  );
}
