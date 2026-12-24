"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { TWO_STEP_BACK } from "./accounts";
import { CopyButton } from "./CopyButton";
import { pageTab } from "./pageStorage";
import { Select } from "./dash/Select";
import { codeDigits } from "./digits";
import { codeEnds, secondsText } from "./EmailCodeStep";
import { FlagJO } from "./Flag";
import { merchantCall, onServer } from "./merchantApi";
import { isJordanMobile, phoneError, shownMobile, typedPhone } from "./phone";
import { useLeaveGuard } from "./leaveGuard";
import { usePrefs } from "./Prefs";
import { useSending } from "./useSending";
import { whyRefused } from "./whyRefused";
import { arCount } from "./arCount";
import { PASSWORD } from "./safe";

/* Optional 2-step sign-in for merchants: after the password, every sign-in asks for a 6-digit code sent to the account's
   email, or by WhatsApp to a phone he verified (owner, 15 Dec 2026; the phone only while the server says it can be
   chosen: Diwan's two_step_phone switch and WhatsApp set up, server/twoStep.ts. Until then WhatsApp shows in the list
   as soon). WhatsApp can take a message the phone never gets, so where a code went to the phone there is a way to
   email: turning it off, "Email me the code" (the same code's ref to the account's own email); turning it on, "Get the
   codes by email instead" (the email way, password only: a code emailed there would not prove the number is his).
   Two pieces:
   - TwoStepSettings: on the settings page, choosing how to get the code and turning it on (by email the password only:
     the email was confirmed with a code when the account was made or its email changed; by phone first a code sent to
     the number by WhatsApp, then that code and the password) or off (a code sent the way it is on, or a recovery code, and the
     password);
   - the full page asking to turn it on after signing up or in without it is its own piece (TwoStepPrompt.tsx), which
     leads here and starts it at once (/settings#two-step-start, #two-step-start-phone with the phone picked), and is
     taken back to the page it was asked on once it is on (TWO_STEP_BACK).
   The sign-in's own code page is EmailCodeStep.tsx. None of this runs in the platform tour or signed out: the server
   holds everything (app/api/auth/totp). */

const card = "rounded-2xl bg-card p-5 shadow-sm ring-1 ring-fg/10 sm:p-7";
const field =
  "h-12 w-full rounded-xl border border-control bg-card px-4 text-sm outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/25";
const primary = "h-11 rounded-xl bg-ink px-6 text-sm font-semibold text-onink transition hover:bg-deep disabled:cursor-not-allowed disabled:opacity-50";
const ghost = "h-11 rounded-xl border border-fg/20 px-5 text-sm font-semibold transition hover:bg-soft";
const link = "text-sm font-semibold text-primary underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:text-muted disabled:no-underline";

const words = {
  en: {
    title: "2-step sign-in",
    offHint: "Optional, and strongly suggested. After your password, Bastah also asks for a 6-digit code it sends you, so a stolen password alone can't open your store.",
    onHint: "On. Every sign-in asks for your password and a code we email you.",
    onHintPhone: "On. Every sign-in asks for your password and a code we send to your phone on WhatsApp.",
    on: "On",
    off: "Off",
    how: "Get the code by",
    email: "Email",
    whatsapp: "WhatsApp (coming soon)",
    phone: "WhatsApp on my phone",
    phoneIntro: "We'll send a 6-digit code to this number on WhatsApp to check it's yours. After that, each sign-in sends the code there.",
    phoneLabel: "Mobile number",
    sendCode: "Send code",
    phoneSent: (to: string) => `We sent a 6-digit code to ${to} on WhatsApp. Type it and your password to turn 2-step sign-in on.`,
    otherNumber: "Use another number",
    yourPhone: "your phone",
    start: "Turn on",
    onIntro: (to: string) => `From now on, each sign-in will also ask for a 6-digit code we email to ${to}. Type your password to turn 2-step sign-in on.`,
    offNoCode: "We couldn't send a code to your email just now. Type one of your recovery codes and your password to turn 2-step sign-in off, or send a new code.",
    offNoCodePhone: "We couldn't send a code to your phone just now. Type one of your recovery codes and your password to turn 2-step sign-in off, or send a new code.",
    sentToOff: (to: string) => `We sent a 6-digit code to ${to}. Type it (or a recovery code) and your password to turn 2-step sign-in off.`,
    sentToOffInstead: (to: string) => `We couldn't send the WhatsApp message, so we emailed a 6-digit code to ${to}. Type it (or a recovery code) and your password to turn 2-step sign-in off.`,
    yourEmail: "your email",
    code: "6-digit code",
    password: "Your password",
    confirm: "Turn on",
    cancel: "Cancel",
    resend: "Send a new code",
    resendIn: (n: number) => `Send a new code in ${secondsText(n, "en")}`,
    resent: "We sent a new code. Use the code in the newest email.",
    resentPhone: "We sent a new code. Use the code in the newest WhatsApp message.",
    nowOn: "2-step sign-in is on.",
    nowOff: "2-step sign-in is off.",
    turnOff: "Turn off",
    offTitle: "Turn off 2-step sign-in",
    wrongCode: "That code isn't right. Use the code in the newest email from Bastah.",
    wrongCodePhone: "That code isn't right. Use the code in the newest WhatsApp message from Bastah.",
    expired: "This code has expired. Send a new code.",
    tooMany: "Too many wrong tries for this code. Send a new code.",
    locked: "Too many wrong tries. For your safety, wait an hour and try again.",
    wrongPassword: "The password isn't right.",
    slow: "Too many tries. Wait a few minutes and try again.",
    sendFailed: "We couldn't send the email just now. Try again in a moment.",
    sendFailedPhone: "We couldn't send the WhatsApp message just now. Try again in a moment.",
    unavailable: "Bastah can't send email right now. Try again later.",
    unavailablePhone: "Codes by WhatsApp aren't available right now. Choose email, or try again later.",
    server: "We couldn't reach Bastah right now. Try again.",
    lost: "Can't reach your email? Use one of your recovery codes instead of the emailed code, or contact Bastah support.",
    lostPhone: "Can't reach your phone? Use one of your recovery codes instead of the code we send you on WhatsApp, or contact Bastah support.",
    useRecovery: "Use a recovery code instead",
    useEmail: "Use the code from the email",
    usePhone: "Use the code from the WhatsApp message",
    emailMe: "Didn't get it on WhatsApp? Email me the code",
    emailInstead: "Didn't get it on WhatsApp? Get the codes by email instead",
    recovery: "Recovery code",
    codesTitle: "Your recovery codes",
    codesHint: "If you can't reach your email, each of these opens your store once instead of the emailed code. Save them somewhere safe now: they won't be shown again.",
    codesHintPhone: "If you can't reach your phone, each of these opens your store once instead of the code we send you on WhatsApp. Save them somewhere safe now: they won't be shown again.",
    copyAll: "Copy all",
    copied: "Copied",
    saved: "I saved them",
    left: (n: number) => (n === 1 ? "1 recovery code left." : `${n} recovery codes left.`),
    alreadyOn: "2-step sign-in is already on (turned on from another tab or device).",
    codesLost: "2-step sign-in is on, but we couldn't show your recovery codes. Turn it off and on again to get new ones.",
    wrongRecovery: "That recovery code isn't right, or it was already used.",
    retry: "Try again",
  },
  ar: {
    title: "التحقق بخطوتين",
    offHint: "اختياري، وننصح به بشدة. بعد كلمة المرور تطلب بسطة أيضًا رمزًا من 6 أرقام ترسله إليك، فلا تكفي كلمة مرور مسروقة وحدها لفتح متجرك.",
    onHint: "مفعّل. يطلب كل تسجيل دخول كلمة المرور ورمزًا نرسله إلى بريدك.",
    onHintPhone: "مفعّل. يطلب كل تسجيل دخول كلمة المرور ورمزًا نرسله إلى جوالك عبر واتساب.",
    on: "مفعّل",
    off: "غير مفعّل",
    how: "استلام الرمز عبر",
    email: "البريد الإلكتروني",
    whatsapp: "واتساب (قريبًا)",
    phone: "واتساب على جوالي",
    phoneIntro: "سنرسل رمزًا من 6 أرقام عبر واتساب إلى هذا الرقم لنتأكد أنه لك. بعدها يُرسَل الرمز إليه في كل تسجيل دخول.",
    phoneLabel: "رقم الجوال",
    sendCode: "إرسال الرمز",
    /* the number kept left to right inside the Arabic sentence (\u2066 … \u2069) */
    phoneSent: (to: string) => `أرسلنا رمزًا من 6 أرقام عبر واتساب إلى \u2066${to}\u2069. اكتبه مع كلمة المرور لتفعيل التحقق بخطوتين.`,
    otherNumber: "استخدام رقم آخر",
    yourPhone: "جوالك",
    start: "تفعيل",
    onIntro: (to: string) => `من الآن سيطلب كل تسجيل دخول أيضًا رمزًا من 6 أرقام نرسله إلى ${to}. اكتب كلمة المرور لتفعيل التحقق بخطوتين.`,
    offNoCode: "لم نتمكّن من إرسال رمز إلى بريدك الآن. اكتب أحد رموز الاسترداد مع كلمة المرور لإيقاف التحقق بخطوتين، أو أرسل رمزًا جديدًا.",
    offNoCodePhone: "لم نتمكّن من إرسال رمز إلى جوالك الآن. اكتب أحد رموز الاسترداد مع كلمة المرور لإيقاف التحقق بخطوتين، أو أرسل رمزًا جديدًا.",
    sentToOff: (to: string) => `أرسلنا رمزًا من 6 أرقام إلى \u2066${to}\u2069. اكتبه (أو رمز استرداد) مع كلمة المرور لإيقاف التحقق بخطوتين.`,
    sentToOffInstead: (to: string) => `لم نتمكّن من إرسال رسالة واتساب، فأرسلنا رمزًا من 6 أرقام إلى بريدك \u2066${to}\u2069. اكتبه (أو رمز استرداد) مع كلمة المرور لإيقاف التحقق بخطوتين.`,
    yourEmail: "بريدك الإلكتروني",
    code: "رمز من 6 أرقام",
    password: "كلمة المرور",
    confirm: "تفعيل",
    cancel: "إلغاء",
    resend: "إرسال رمز جديد",
    resendIn: (n: number) => `إرسال رمز جديد بعد ${secondsText(n, "ar")}`,
    resent: "أرسلنا رمزًا جديدًا. استخدم الرمز الموجود في أحدث رسالة.",
    resentPhone: "أرسلنا رمزًا جديدًا. استخدم الرمز الموجود في أحدث رسالة واتساب.",
    nowOn: "تم تفعيل التحقق بخطوتين.",
    nowOff: "تم إيقاف التحقق بخطوتين.",
    turnOff: "إيقاف",
    offTitle: "إيقاف التحقق بخطوتين",
    wrongCode: "الرمز غير صحيح. استخدم الرمز الموجود في أحدث رسالة من بسطة.",
    wrongCodePhone: "الرمز غير صحيح. استخدم الرمز الموجود في أحدث رسالة واتساب من بسطة.",
    expired: "انتهت صلاحية هذا الرمز. أرسل رمزًا جديدًا.",
    tooMany: "محاولات خاطئة كثيرة لهذا الرمز. أرسل رمزًا جديدًا.",
    locked: "محاولات خاطئة كثيرة. حفاظًا على أمانك، انتظر ساعة ثم حاول مرة أخرى.",
    wrongPassword: "كلمة المرور غير صحيحة.",
    slow: "محاولات كثيرة. انتظر بضع دقائق ثم حاول مرة أخرى.",
    sendFailed: "لم نتمكّن من إرسال الرسالة الآن. حاول مرة أخرى بعد قليل.",
    sendFailedPhone: "لم نتمكّن من إرسال رسالة واتساب الآن. حاول مرة أخرى بعد قليل.",
    unavailable: "لا تستطيع بسطة إرسال البريد الآن. حاول لاحقًا.",
    unavailablePhone: "إرسال الرمز عبر واتساب غير متاح الآن. اختر البريد الإلكتروني، أو حاول لاحقًا.",
    server: "تعذّر الاتصال ببسطة الآن. حاول مرة أخرى.",
    lost: "لا يمكنك الوصول إلى بريدك؟ استخدم أحد رموز الاسترداد بدل الرمز المرسَل، أو تواصل مع دعم بسطة.",
    lostPhone: "لا يمكنك الوصول إلى جوالك؟ استخدم أحد رموز الاسترداد بدل الرمز الذي نرسله إليه عبر واتساب، أو تواصل مع دعم بسطة.",
    useRecovery: "استخدم رمز استرداد بدلًا منه",
    useEmail: "استخدم الرمز من الرسالة",
    usePhone: "استخدم الرمز من رسالة واتساب",
    emailMe: "لم يصلك على واتساب؟ أرسل الرمز إلى بريدي",
    emailInstead: "لم يصلك على واتساب؟ استلم الرموز عبر البريد الإلكتروني بدلًا منه",
    recovery: "رمز الاسترداد",
    codesTitle: "رموز الاسترداد",
    codesHint: "إذا لم تستطع الوصول إلى بريدك، يفتح كل رمز منها متجرك مرة واحدة بدل الرمز المرسَل. احفظها في مكان آمن الآن: لن تظهر مرة أخرى.",
    codesHintPhone: "إذا لم تستطع الوصول إلى جوالك، يفتح كل رمز منها متجرك مرة واحدة بدل الرمز الذي نرسله إليه عبر واتساب. احفظها في مكان آمن الآن: لن تظهر مرة أخرى.",
    copyAll: "نسخ الكل",
    copied: "تم النسخ",
    saved: "حفظتها",
    /* the counted noun as Arabic needs it: one, two, 3 to 10 (plural), 11 and up (singular, accusative) */
    left: (n: number) =>
      n === 0 ? "لم يبقَ لديك أي رمز استرداد."
      : n === 1 ? "بقي لديك رمز استرداد واحد."
      : n === 2 ? "بقي لديك رمزان للاسترداد."
      : `${n <= 10 ? "بقيت" : "بقي"} لديك ${arCount(n, { one: "", two: "", few: "رموز", many: "رمزًا" })} للاسترداد.`,
    alreadyOn: "التحقق بخطوتين مفعّل بالفعل (فُعّل من علامة تبويب أو جهاز آخر).",
    codesLost: "التحقق بخطوتين مفعّل، لكن تعذّر عرض رموز الاسترداد. أوقفه ثم فعّله من جديد لتحصل على رموز جديدة.",
    wrongRecovery: "رمز الاسترداد غير صحيح، أو سبق استخدامه.",
    retry: "حاول مجددًا",
  },
};

/** The look of a code field */
export { field as codeField };

/** The 6-digit code field (also the forgotten-password code, ForgotPassword.tsx, and EmailCodeStep.tsx). invalid /
    describedBy: its mistake, for screen readers. */
export function CodeInput({ value, onChange, id, label, invalid, describedBy }: { value: string; onChange: (v: string) => void; id: string; label: string; invalid?: boolean; describedBy?: string }) {
  return (
    <input
      id={id}
      dir="ltr"
      inputMode="numeric"
      autoComplete="one-time-code"
      aria-label={label}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      /* six blanks, not a sample code: a sample looked like a code already filled in */
      placeholder="______"
      value={value}
      onChange={(e) => onChange(codeDigits(e.target.value))}
      className={`${field} text-center !text-lg tracking-[0.4em]`}
    />
  );
}

/* a recovery code as typed: letters and digits, upper case, at most XXXX-XXXX */
const typedRecovery = (v: string) =>
  v
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "")
    .slice(0, 9);
export const recoveryReady = (v: string) => v.replace(/-/g, "").length === 8;

export function RecoveryInput({ value, onChange, id, label }: { value: string; onChange: (v: string) => void; id: string; label: string }) {
  return (
    <input
      id={id}
      dir="ltr"
      autoComplete="off"
      spellCheck={false}
      aria-label={label}
      placeholder="ABCD-EFGH"
      value={value}
      onChange={(e) => onChange(typedRecovery(e.target.value))}
      className={`${field} text-center !text-lg tracking-[0.2em]`}
    />
  );
}

type Answer = { status: number; data: Record<string, unknown> } | null;
/** What the section shows for the server's answer to "is it on?": hidden only for someone signed out; any other failure
    says so, with "Try again" */
export const twoStepShown = (r: Answer): "on" | "off" | "hidden" | "failed" => (r?.status === 200 ? (r.data.on ? "on" : "off") : r?.status === 401 ? "hidden" : "failed");
const leaveCodes = {
  en: "These recovery codes won't be shown again. Leave without saving them?",
  ar: "لن تظهر رموز الاسترداد هذه مرة أخرى. هل تريد الخروج دون حفظها؟",
};

/** Whether a press on "Turn on" may have worked without its answer (and its recovery codes) reaching this page. `was`:
    so for an earlier press; a refusal that comes from checking the form shows it is still off ("unavailable" too). */
export const turnOnUnsure = (r: Answer, was: boolean): boolean => !r || (r.status >= 500 && r.data.result !== "unavailable") || (was && (r.status >= 500 || r.status === 429 || r.status === 401));
/** The words for a wrong code when turning it off or on */
export const wrongCodeWord = (recovery: boolean, phone: boolean): "wrongRecovery" | "wrongCodePhone" | "wrongCode" => (recovery ? "wrongRecovery" : phone ? "wrongCodePhone" : "wrongCode");

/** The one-minute wait after a code was sent: `wait` counts its seconds down to 0 */
export function useMinuteWait() {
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
  return { wait, startWait, endWait: () => setUntil(0) };
}

/** The settings page section. email: the account's address, named when a code is sent to it. */
export function TwoStepSettings({ email }: { email?: string }) {
  const { lang } = usePrefs();
  const w = words[lang];
  const router = useRouter();
  const [state, setState] = useState<"hidden" | "loading" | "failed" | "off" | "on">("loading");
  /* the form that is open: turning it on (the password; by phone first the number and its code), or off (a code and
     the password) */
  const [step, setStep] = useState<"on" | "off" | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  /* one request at a time; the open form holds still meanwhile (a wrong code is emptied when the answer comes) */
  const form = useSending();
  const { busy } = form;
  const ask = async (job: () => Promise<Answer>): Promise<Answer | undefined> => {
    const r = await form.send(job);
    /* the section stays open: ready for the next press at once */
    if (r !== undefined) form.reset();
    return r;
  };
  /* turning it on answers with recovery codes shown once: nothing leaves the page before they are here */
  const [turning, setTurning] = useState(false);
  const [byRecovery, setByRecovery] = useState(false);
  /* turning it off: whether the last code asked for really went (if not, the form still opens for a recovery code),
     and where it went as the server names it (the email, or the phone partly hidden). `offInstead`: the code went to the
     account's email although 2-step is by phone: WhatsApp failed (server/twoStep.ts), or he asked for it ("Email me the
     code": `offAsked`, and new codes then keep going there); 2-step itself stays by phone. */
  const [offSent, setOffSent] = useState(false);
  const [offTo, setOffTo] = useState("");
  const [offInstead, setOffInstead] = useState(false);
  const [offAsked, setOffAsked] = useState(false);
  const [codes, setCodes] = useState<string[] | null>(null);
  /* the codes on screen, until he copied them (or said he saved them): leaving asks, as they are never shown again */
  const [copied, setCopied] = useState(false);
  useLeaveGuard(!!codes && !copied, turning, leaveCodes);
  /* a press on "Turn on" got no answer: it may be on, with recovery codes nobody saw (turnOnUnsure) */
  const unsure = useRef(false);
  const [left, setLeft] = useState<number | null>(null);
  /* the phone can be chosen now (the server's answer), the account's own mobile to start the number with, how it is
     on ("email" / "phone"), and the way picked to turn it on */
  const [phoneOk, setPhoneOk] = useState(false);
  const [mobile, setMobile] = useState("");
  const [method, setMethod] = useState<"email" | "phone">("email");
  const [by, setBy] = useState<"email" | "phone">("email");
  /* turning it on by phone: the number typed (the 9 digits after +962), and where its code went once sent (partly
     hidden; "" while the number is still being typed) */
  const [number, setNumber] = useState("");
  const [numberTo, setNumberTo] = useState("");
  /* the one-minute wait after a code: kept across Cancel, so closing and opening the form again never sends another
     code at once. Turning off and checking a new number each have their own. */
  const { wait, startWait, endWait } = useMinuteWait();
  const { wait: phoneWait, startWait: startPhoneWait } = useMinuteWait();
  const passwordBox = useRef<HTMLInputElement>(null);
  const numberBox = useRef<HTMLInputElement>(null);
  const codeBox = useRef<HTMLDivElement>(null);

  /* the codes go (or would go) by phone: the words say "WhatsApp" instead of "email" */
  const phoneOn = state === "on" && method === "phone";
  const turningOnByPhone = step === "on" && by === "phone";

  const load = async () => {
    const r = await ask(() => merchantCall("/api/auth/totp/setup", "GET"));
    if (r === undefined) return;
    setState(twoStepShown(r));
    if (r?.status !== 200) return;
    if (typeof r.data.recoveryLeft === "number") setLeft(r.data.recoveryLeft);
    setPhoneOk(r.data.phone === true);
    if (typeof r.data.mobile === "string") setMobile(r.data.mobile);
    if (r.data.method === "phone" || r.data.method === "email") setMethod(r.data.method);
  };
  useEffect(() => {
    if (!onServer()) return setState("hidden");
    void load();
  }, []);

  const fail = (r: Answer, phone = false, recovery = false) => {
    const result = r?.data.result;
    setError(
      result === "wrong" || result === "wrong-code" ? w[wrongCodeWord(recovery, phone)]
      : result === "expired" ? w.expired
      : result === "too-many" ? w.tooMany
      : result === "locked" ? w.locked
      : result === "wrong-password" ? w.wrongPassword
      : result === "bad-phone" ? phoneError[lang]
      : result === "slow-down" ? w.slow
      : result === "send-failed" ? (phone ? w.sendFailedPhone : w.sendFailed)
      : result === "unavailable" ? (phone ? w.unavailablePhone : w.unavailable)
      : whyRefused(lang, r) || w.server,
    );
  };

  const reset = () => {
    setStep(null);
    setCode("");
    setPassword("");
    setError("");
    setByRecovery(false);
    setNumberTo("");
  };
  /* it is off: the code sent to turn it off is over, so turning it off again later asks for a new one at once */
  const nowOff = () => {
    reset();
    endWait();
    setOffSent(false);
    setOffInstead(false);
    setOffAsked(false);
    setLeft(null);
    setState("off");
  };
  /* it was on already: from another tab or device, or by this page's own press whose answer was lost with its recovery
     codes (they are kept only scrambled, so they can't be shown again) */
  const foundOn = () => {
    const lost = unsure.current;
    unsure.current = false;
    reset();
    setMethod(by);
    setLeft(null);
    setState("on");
    setNote(lost ? w.codesLost : w.alreadyOn);
    /* how it is really on, and how many codes are left (not said about codes nobody saw) */
    void merchantCall("/api/auth/totp/setup", "GET").then((r) => {
      if (r?.status !== 200 || !r.data.on) return;
      if (r.data.method === "phone" || r.data.method === "email") setMethod(r.data.method);
      if (!lost && typeof r.data.recoveryLeft === "number") setLeft(r.data.recoveryLeft);
    });
  };

  /* turning it on: by email only the password is asked (the form opens with the cursor in it); by phone first the
     number, starting with the account's own mobile */
  const openOn = (way: "email" | "phone" = by) => {
    reset();
    setNote("");
    setBy(way);
    setStep("on");
    if (way === "phone") {
      setNumber((n) => n || shownMobile(mobile));
      requestAnimationFrame(() => numberBox.current?.focus({ preventScroll: true }));
    } else requestAnimationFrame(() => passwordBox.current?.focus({ preventScroll: true }));
  };

  /* turning it on by phone: a code to the number typed. Within a minute of the last one to the same number nothing new
     is sent (the server says so too): the code already sent still works. */
  const sendNumber = async (again = false) => {
    if (busy) return;
    if (!isJordanMobile(number)) return setError(phoneError[lang]);
    if (phoneWait && (again || numberTo)) return;
    setError("");
    setNote("");
    const r = await ask(() => merchantCall("/api/auth/totp/setup", "POST", { method: "phone", phone: number, send: true, lang }, { fresh: true }));
    if (r === undefined) return;
    if (r?.data.result === "already-on") return foundOn();
    if (r?.data.result === "slow-down") startPhoneWait();
    if (r?.status !== 200) return fail(r, true);
    startPhoneWait();
    setNumberTo(typeof r.data.to === "string" ? r.data.to : number);
    setCode("");
    if (again) setNote(w.resentPhone);
    requestAnimationFrame(() => codeBox.current?.querySelector("input")?.focus({ preventScroll: true }));
  };

  /* turning it off: a code sent the way it is on (the email, or the phone). When it can't be sent (refused, failed,
     locked), the form opens anyway with a recovery code: a merchant who can't get the code can still turn it off.
     Within a minute of the last code, opening the form again sends nothing: the code already sent still works.
     `toEmail`: "Email me the code" (the account's own email, not held by the minute's wait; the server's caps still
     count it); once asked, "Send a new code" keeps sending there. */
  const sendOff = async (again = false, toEmail = false) => {
    if (busy) return;
    if (wait && !again && !toEmail) {
      setStep("off");
      setByRecovery(!offSent);
      return;
    }
    if (again && wait && !toEmail) return;
    const byEmail = toEmail || (again && offAsked);
    setError("");
    setNote("");
    const r = await ask(() => merchantCall("/api/auth/totp/disable", "POST", { send: true, lang, ...(byEmail ? { by: "email" } : {}) }, { fresh: true }));
    if (r === undefined) return;
    /* already off (in another tab) */
    if (r?.status === 200 && r.data.on === false) return nowOff();
    /* the email asked for could not go: the code already sent (to the phone) still works, so nothing else changes */
    if (byEmail && r?.status !== 200) {
      if (r?.data.result === "slow-down") startWait();
      return fail(r);
    }
    const instead = r?.status === 200 && (r.data.instead === true || byEmail);
    setOffInstead(instead);
    setOffAsked(instead && byEmail);
    if (!instead && (r?.data.by === "phone" || r?.data.by === "email")) setMethod(r.data.by);
    if (typeof r?.data.to === "string") setOffTo(r.data.to);
    /* refused for asking too often: the button waits a minute too */
    if (r?.data.result === "slow-down") startWait();
    setStep("off");
    setCode("");
    if (r?.status !== 200) {
      setOffSent(false);
      setByRecovery(true);
      return fail(r, r?.data.by === "phone");
    }
    startWait();
    setOffSent(true);
    setByRecovery(false);
    if (again || byEmail) setNote(r.data.by === "phone" && !instead ? w.resentPhone : w.resent);
  };

  /* opened with a link to it: #two-step scrolls to it; #two-step-start (the full page after signing in,
     TwoStepPrompt.tsx) also opens the form to turn it on, with the cursor in the password, so one press there goes
     straight into it; #two-step-start-phone the same with the phone picked (its number first) */
  const ready = state === "on" || state === "off";
  const failed = state === "failed";
  useEffect(() => {
    const hash = window.location.hash;
    const start = hash === "#two-step-start" || hash === "#two-step-start-phone";
    if ((!ready && !failed) || (hash !== "#two-step" && !start)) return;
    const el = document.getElementById("two-step");
    el?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    const focusFirst = () => el?.querySelector<HTMLElement>("input, button, select")?.focus({ preventScroll: true });
    /* it could not be read: the form opens after a "Try again" that works */
    if (!start || state !== "off") return void focusFirst();
    /* started once: a reload or the browser's back does not start it again */
    history.replaceState(history.state, "", `${window.location.pathname}${window.location.search}#two-step`);
    openOn(hash === "#two-step-start-phone" && phoneOk ? "phone" : "email");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, failed]);

  if (state === "hidden" || state === "loading") return null;
  if (state === "failed")
    return (
      <section id="two-step" className={`${card} scroll-mt-24`}>
        <h2 className="text-xl font-bold">{w.title}</h2>
        <p role="alert" className="mt-2 text-sm text-rose-600">{w.server}</p>
        <button type="button" disabled={busy} onClick={() => void load()} className={`${ghost} mt-4 disabled:cursor-not-allowed disabled:opacity-50`}>
          {w.retry}
        </button>
      </section>
    );

  const finish = async () => {
    setError("");
    setNote("");
    setTurning(true);
    const r = await ask(() =>
      step === "on"
        ? by === "phone"
          ? merchantCall("/api/auth/totp/setup", "POST", { method: "phone", phone: number, code, password, lang })
          : merchantCall("/api/auth/totp/setup", "POST", { password, method: "email", lang })
        : merchantCall("/api/auth/totp/disable", "POST", { code, password }),
    );
    if (r === undefined) return;
    setTurning(false);
    /* turned on meanwhile from another tab or device: nothing to do here */
    if (step === "on" && r?.data.result === "already-on") return foundOn();
    if (step === "on") unsure.current = turnOnUnsure(r, unsure.current);
    if (r?.status !== 200) {
      /* emptied only when the code itself was the matter: no answer, a wrong password or a busy server is one press more */
      if (codeEnds(r?.data.result)) setCode("");
      /* turning it off: by where the code really went (by email when WhatsApp failed or he asked, offInstead) */
      return fail(r, step === "on" ? by === "phone" : offByPhone, step === "off" && byRecovery);
    }
    const turnedOn = step === "on";
    if (turnedOn) {
      setMethod(r.data.method === "phone" ? "phone" : "email");
      reset();
      setState("on");
    } else nowOff();
    setNote(turnedOn ? w.nowOn : w.nowOff);
    if (turnedOn && Array.isArray(r.data.recoveryCodes)) {
      setCodes(r.data.recoveryCodes);
      setCopied(false);
      setLeft(r.data.recoveryCodes.length);
    }
  };

  /* the codes are saved: back to the page the ask after signing in was answered from (the setup steps, say), if any */
  const savedCodes = () => {
    setCodes(null);
    let back = "";
    try {
      back = pageTab.getItem(TWO_STEP_BACK) ?? "";
      pageTab.removeItem(TWO_STEP_BACK);
    } catch {
      /* storage blocked: he stays here */
    }
    if (back.startsWith("/") && !back.startsWith("//") && !back.startsWith("/settings")) router.push(back);
  };

  /* by phone the code box shows once the number's code was sent */
  const askCode = step === "off" || (turningOnByPhone && !!numberTo);
  const ready6 = (step === "on" && !turningOnByPhone) || (byRecovery ? recoveryReady(code) : code.length === 6);
  const offByPhone = method === "phone" && !offInstead;
  /* the choice of how to get the code: the phone only while it can be chosen (otherwise WhatsApp shows as soon); while
     on, how it is on */
  const options = [
    { value: "email", label: w.email },
    phoneOk || phoneOn ? { value: "phone", label: w.phone } : { value: "whatsapp", label: w.whatsapp, disabled: true },
  ];

  return (
    <section id="two-step" className={`${card} scroll-mt-24`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">{w.title}</h2>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${state === "on" ? "bg-success-tint text-success" : "bg-fg/10"}`}>
          {state === "on" ? w.on : w.off}
        </span>
      </div>
      <p className="mt-2 text-sm text-muted">{state === "on" ? (phoneOn ? w.onHintPhone : w.onHint) : w.offHint}</p>

      {!step && !codes && (
        <div className="mt-5 flex flex-wrap items-end gap-3">
          <div className="block">
            <span id="two-step-how" className="mb-1.5 block text-xs font-semibold text-muted">{w.how}</span>
            <Select
              aria-labelledby="two-step-how"
              value={state === "on" ? method : by}
              disabled={state === "on"}
              onChange={(v) => setBy(v === "phone" ? "phone" : "email")}
              options={options}
              className="w-64"
            />
          </div>
          {state === "off" ? (
            <button type="button" disabled={busy} onClick={() => openOn()} className={primary}>
              {w.start}
            </button>
          ) : (
            <button type="button" disabled={busy} onClick={() => void sendOff()} className={ghost}>
              {w.turnOff}
            </button>
          )}
        </div>
      )}

      {/* turning it on by phone, first the number: a code goes to it */}
      {turningOnByPhone && !numberTo && (
        <form
          ref={form.hold}
          className="mt-5 max-w-md space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void sendNumber();
          }}
        >
          <p className="text-sm">{w.phoneIntro}</p>
          <span dir="ltr" className={`flex h-12 items-center overflow-hidden rounded-xl border bg-card text-sm transition focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/25 ${error ? "border-rose-600" : "border-control"}`}>
            <span className="flex h-full items-center gap-2 border-e border-fg/15 bg-soft px-3 font-semibold">
              <FlagJO />+962
            </span>
            <input
              ref={numberBox}
              id="two-step-phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              aria-label={w.phoneLabel}
              aria-invalid={!!error || undefined}
              placeholder="7X XXX XXXX"
              value={number}
              onChange={(e) => (setNumber(typedPhone(e.target.value)), setError(""))}
              className="h-full min-w-0 flex-1 bg-transparent px-3.5 tracking-[.02em] outline-none placeholder:text-muted/70"
            />
          </span>
          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={busy || !number} className={primary}>
              {w.sendCode}
            </button>
            <button type="button" onClick={reset} className={ghost}>
              {w.cancel}
            </button>
          </div>
        </form>
      )}

      {step && (!turningOnByPhone || numberTo) && (
        <form
          ref={form.hold}
          className="mt-5 max-w-md space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy && ready6 && password) void finish();
          }}
        >
          {step === "off" && <p className="text-sm font-semibold">{w.offTitle}</p>}
          <p className="text-sm">
            {step === "on"
              ? turningOnByPhone
                ? w.phoneSent(numberTo)
                : w.onIntro(email || w.yourEmail)
              : offSent
                ? offInstead
                  ? offAsked
                    ? w.sentToOff(offTo || email || w.yourEmail)
                    : w.sentToOffInstead(offTo || email || w.yourEmail)
                  : w.sentToOff(offByPhone ? offTo || w.yourPhone : email || offTo || w.yourEmail)
                : offByPhone
                  ? w.offNoCodePhone
                  : w.offNoCode}
          </p>
          {askCode && (
            <div ref={codeBox}>
              {byRecovery ? (
                <RecoveryInput id="two-step-code" label={w.recovery} value={code} onChange={(v) => (setCode(v), setError(""))} />
              ) : (
                <CodeInput id="two-step-code" label={w.code} value={code} onChange={(v) => (setCode(v), setError(""))} />
              )}
            </div>
          )}
          <input ref={passwordBox} id="two-step-password" type="password" autoComplete="current-password" aria-label={w.password} placeholder={w.password} value={password} maxLength={PASSWORD.max} onChange={(e) => (setPassword(e.target.value), setError(""))} className={field} />
          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={busy || !ready6 || !password} className={primary}>
              {step === "on" ? w.confirm : w.turnOff}
            </button>
            <button type="button" onClick={reset} className={ghost}>
              {w.cancel}
            </button>
          </div>
          {turningOnByPhone && (
            <div className="flex flex-col items-start gap-2">
              <button type="button" disabled={busy || phoneWait > 0} onClick={() => void sendNumber(true)} className={link}>
                {phoneWait > 0 ? w.resendIn(phoneWait) : w.resend}
              </button>
              <button type="button" onClick={() => (setNumberTo(""), setCode(""), setError(""), setNote(""), requestAnimationFrame(() => numberBox.current?.focus({ preventScroll: true })))} className={link}>
                {w.otherNumber}
              </button>
              {/* no WhatsApp on that number: the email way instead (the password only), not a code by email, which would
                  not show the number is his */}
              <button type="button" disabled={busy} onClick={() => openOn("email")} className={link}>
                {w.emailInstead}
              </button>
            </div>
          )}
          {step === "off" && (
            <div className="flex flex-col items-start gap-2">
              {!byRecovery && (
                <button type="button" disabled={busy || wait > 0} onClick={() => void sendOff(true)} className={link}>
                  {wait > 0 ? w.resendIn(wait) : w.resend}
                </button>
              )}
              {/* the code went (or was meant to go) to the phone by WhatsApp: the account's email instead */}
              {!byRecovery && offByPhone && (
                <button type="button" disabled={busy} onClick={() => void sendOff(true, true)} className={link}>
                  {w.emailMe}
                </button>
              )}
              <button type="button" onClick={() => (setByRecovery((v) => !v), setCode(""), setError(""))} className={link}>
                {byRecovery ? (offByPhone ? w.usePhone : w.useEmail) : w.useRecovery}
              </button>
            </div>
          )}
        </form>
      )}

      {state === "on" && codes && (
        <div className="mt-5 space-y-3 rounded-xl bg-soft p-4">
          <p className="text-sm font-semibold">{w.codesTitle}</p>
          <p className="text-sm text-muted">{phoneOn ? w.codesHintPhone : w.codesHint}</p>
          <ul dir="ltr" onCopy={() => setCopied(true)} className="grid select-all grid-cols-2 gap-2 font-mono text-sm sm:grid-cols-5">
            {codes.map((c) => (
              <li key={c} className="rounded-lg bg-card px-2 py-1.5 text-center">
                {c}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-3">
            {/* the big copy button (components/CopyButton.tsx), one code per line; when the browser refuses, the codes
                can still be selected (the list is select-all) */}
            <CopyButton value={codes.join("\n")} onCopied={() => setCopied(true)} label={w.copyAll} copiedLabel={w.copied} frame={ghost} />
            <button type="button" onClick={savedCodes} className={primary}>
              {w.saved}
            </button>
          </div>
        </div>
      )}

      {state === "on" && !codes && !step && (
        <div className="mt-3 space-y-1">
          {left !== null && <p className="text-xs text-muted">{w.left(left)}</p>}
          <p className="text-xs text-muted">{phoneOn ? w.lostPhone : w.lost}</p>
        </div>
      )}

      {error && <p role="alert" className="mt-3 text-sm text-rose-600">{error}</p>}
      {note && <p role="status" className="mt-3 text-sm font-semibold text-primary">{note}</p>}
    </section>
  );
}
