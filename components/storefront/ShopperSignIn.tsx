"use client";

import { useEffect, useRef, useState } from "react";
import { useSaid, useSending } from "../useSending";
import { secondsText } from "../arCount";
import { codeDigits } from "../digits";
import { jordanMobile, phoneError, typedPhone } from "../phone";
import { I, meNow, post, RED, refreshShopper, TINT, type Lang } from "./ShopperAccount";
import { W } from "./shopperWords";
import { P, card, cardRadius, field, fieldRadius, primaryBtn, primaryStyle, Heading } from "./shopperLooks";

/* ---------------- sign-in: the mobile, then the code ---------------- */

export function SignIn({ lang, onDone, onClose }: { lang: Lang; onDone: () => void; onClose: () => void }) {
  const w = W[lang];
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  /* (the mobile and the code can't change while they are sent: what the page says next is about them) */
  const form = useSending();
  const [error, setError] = useSaid([step, phone, code]);
  /* a code sent whose answer was lost */
  const lost = useRef(false);
  const [wait, setWait] = useState(0);
  const codeBox = useRef<HTMLInputElement>(null);
  const phoneBox = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  useEffect(() => {
    (step === "code" ? codeBox : phoneBox).current?.focus({ preventScroll: true });
  }, [step]);
  const why = (status: number, result: unknown) => (result === "slow-down" || status === 429 ? w.slow : result === "off" ? w.off : result === "invalid" ? phoneError[lang] : w.net);

  const send = async () => {
    setError("");
    if (!jordanMobile(phone)) return setError(phoneError[lang]);
    const r = await form.send(() => post("/api/shopper/code", { phone, lang }));
    if (!r) return;
    if (r.json?.result !== "sent") return setError(why(r.status, r.json?.result));
    form.reset();
    setStep("code");
    setCode("");
    setWait(typeof r.json.resend === "number" ? r.json.resend : 60);
  };
  const check = async () => {
    setError("");
    if (!/^\d{6}$/.test(code)) return setError(w.codeShort);
    const r = await form.send(() => post("/api/shopper/verify", { phone, code }));
    if (!r) return;
    const ok = r.json?.result === "ok";
    /* no answer, now or the time before: that try may have signed him in and used the code up, so "wrong" would not be
       true. The server is asked who is signed in */
    const unsure = r.status === 0 || r.status >= 500;
    if (ok || unsure || lost.current) await refreshShopper();
    if (ok || ((unsure || lost.current) && meNow().status === "in")) return onDone();
    lost.current = unsure;
    setError(r.json?.result === "wrong" || r.json?.result === "invalid" ? w.wrong : why(r.status, r.json?.result));
  };
  const shownPhone = `0${jordanMobile(phone)}`.replace(/^(\d{3})(\d{3})(\d{4})$/, "$1 $2 $3");

  return (
    <div className="mx-auto max-w-md">
      <button type="button" onClick={onClose} className="mb-6 inline-flex items-center gap-2 text-sm font-bold text-[var(--sf-accenttext,var(--sf-accent))] hover:underline">
        <span className="rotate-180">{P.chevron}</span>
        {lang === "ar" ? "العودة إلى المتجر" : "Back to the store"}
      </button>
      <div className={`${card} p-6 sm:p-8`} style={cardRadius}>
        <span className="mb-4 grid h-12 w-12 place-items-center rounded-full" style={{ background: TINT }}>{I.user}</span>
        <Heading>{step === "phone" ? w.signIn : w.codeTitle}</Heading>
        <p className="mb-6 text-sm leading-relaxed opacity-75">{w.together}</p>
        <form
          ref={form.hold}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void (step === "phone" ? send() : check());
          }}
        >
          {step === "phone" ? (
            <>
              <label htmlFor="shopper-phone" className="mb-2 block text-sm font-bold">{w.phone}</label>
              <div dir="ltr" className="flex items-stretch">
                <span className="grid place-items-center border border-e-0 border-black/20 bg-black/[0.03] px-3 text-[15px] font-semibold" style={{ borderStartStartRadius: "var(--sf-ri)", borderEndStartRadius: "var(--sf-ri)" }}>+962</span>
                <input
                  ref={phoneBox}
                  id="shopper-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel-national"
                  placeholder="7X XXX XXXX"
                  value={phone}
                  onChange={(e) => setPhone(typedPhone(e.target.value))}
                  aria-invalid={!!error || undefined}
                  aria-describedby="shopper-phone-hint"
                  className={field}
                  style={{ borderStartStartRadius: 0, borderEndStartRadius: 0, borderStartEndRadius: "var(--sf-ri)", borderEndEndRadius: "var(--sf-ri)" }}
                />
              </div>
              <p id="shopper-phone-hint" className="mt-2 text-xs opacity-60">{w.phoneHint}</p>
            </>
          ) : (
            <>
              <p className="mb-4 text-sm leading-relaxed">{w.codeSent.replace("{phone}", "⁦" + shownPhone + "⁩")}</p>
              <label htmlFor="shopper-code" className="mb-2 block text-sm font-bold">{w.code}</label>
              <input
                ref={codeBox}
                id="shopper-code"
                dir="ltr"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="••••••"
                value={code}
                onChange={(e) => setCode(codeDigits(e.target.value))}
                aria-invalid={!!error || undefined}
                className={`${field} text-center text-xl font-bold tracking-[0.5em]`}
                style={fieldRadius}
              />
            </>
          )}
          {error && <p role="alert" className="mt-3 text-sm font-semibold" style={{ color: RED }}>{error}</p>}
          <button type="submit" disabled={form.busy} data-save-state="" className={`${primaryBtn} mt-6 w-full`} style={primaryStyle}>
            {form.busy ? (step === "phone" ? w.sending : w.checking) : step === "phone" ? w.sendCode : w.confirm}
          </button>
        </form>
        {step === "code" ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
            <button type="button" disabled={wait > 0 || form.busy} onClick={() => void send()} className="font-bold text-[var(--sf-primarytext,var(--sf-primary))] hover:underline disabled:font-medium disabled:text-sf-text/50 disabled:no-underline">
              {wait > 0 ? w.resendIn.replace("{s}", secondsText(wait, lang)) : w.resend}
            </button>
            <button type="button" disabled={form.busy} onClick={() => setStep("phone")} className="font-semibold opacity-70 hover:underline">{w.changeNumber}</button>
          </div>
        ) : (
          <p className="mt-5 text-xs leading-relaxed opacity-60">{w.madeByOrder}</p>
        )}
      </div>
    </div>
  );
}
