"use client";

import { useRef, useState } from "react";
import { sendChange } from "../sendChange";
import { useBoxErrors, useSending } from "../useSending";
import { REASON_WORDS, REPORT_LIMITS, REPORT_REASONS, reportContact, type ReportReason } from "../storeReports";
import { visibleLength } from "../safe";
import { useWindowFocus } from "./useWindowFocus";

/* "Report this store": a small link beside "Made with Bastah" in every store's footer (StorefrontTheme.tsx), for
   customers who think a store is a scam or sells fake or banned goods. It opens a short form that goes to Bastah's
   team (app/api/store-reports → Diwan's Store reports). The store's owner, the designer and the theme previews never
   show it. Its words are its own, in both languages, and it keeps plain colors so it reads the same in every theme. */

const words = {
  en: {
    link: "Report this store",
    title: "Report this store to Bastah",
    intro: "Tell Bastah's team what is wrong. The store is not told who sent this.",
    reason: "What is the problem?",
    details: "What happened?",
    detailsPh: "For example: I paid and never got my order, and the store doesn't answer.",
    detailsShort: `Write at least ${REPORT_LIMITS.min} characters.`,
    contact: "Your email or phone (optional)",
    contactHint: "Only if you want Bastah to be able to reach you about it.",
    contactBad: "Enter an email (name@example.com) or a Jordan mobile number (07X XXX XXXX), or leave it empty.",
    send: "Send report",
    sending: "Sending…",
    cancel: "Cancel",
    close: "Close",
    thanks: "Thank you. Bastah's team will look into it.",
    slow: "You sent several reports already. Try again later.",
    failed: "Couldn't send. Check your connection and try again.",
  },
  ar: {
    link: "الإبلاغ عن المتجر",
    title: "الإبلاغ عن هذا المتجر لبسطة",
    intro: "أخبر فريق بسطة بالمشكلة. لن يعرف المتجر من أرسل البلاغ.",
    reason: "ما المشكلة؟",
    details: "ماذا حدث؟",
    detailsPh: "مثال: دفعت ولم يصلني طلبي، والمتجر لا يرد.",
    detailsShort: `اكتب ${REPORT_LIMITS.min} أحرف على الأقل.`,
    contact: "بريدك أو رقمك (اختياري)",
    contactHint: "فقط إن أردت أن يتواصل معك فريق بسطة بخصوص البلاغ.",
    contactBad: "اكتب بريدًا إلكترونيًا (name@example.com) أو رقم هاتف أردني (07X XXX XXXX)، أو اتركه فارغًا.",
    send: "إرسال البلاغ",
    sending: "جارٍ الإرسال…",
    cancel: "إلغاء",
    close: "إغلاق",
    thanks: "شكرًا لك. سيراجع فريق بسطة البلاغ.",
    slow: "أرسلت عدة بلاغات بالفعل. حاول لاحقًا.",
    failed: "تعذّر الإرسال. تحقق من اتصالك وحاول مجددًا.",
  },
};

export function ReportStore({ slug, lang }: { slug: string; lang: "en" | "ar" }) {
  const w = words[lang];
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason>("scam");
  const [body, setBody] = useState("");
  const [contact, setContact] = useState("");
  const [done, setDone] = useState(false);
  const form = useSending();
  const [errs, setErrs] = useBoxErrors<{ body?: string; contact?: string }>({ body, contact });

  const box = useRef<HTMLDivElement>(null);
  const close = () => { if (!form.busy || done) setOpen(false); };
  useWindowFocus(open, box, close);

  /* closed before it was sent: what he wrote is still there when he opens it again */
  const start = () => {
    if (done) {
      setReason("scam");
      setBody("");
      setContact("");
      setDone(false);
    }
    setErrs({});
    setOpen(true);
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (visibleLength(body) < REPORT_LIMITS.min) return setErrs({ body: w.detailsShort });
    if (reportContact(contact) === null) {
      setErrs({ contact: w.contactBad });
      document.getElementById("report-contact")?.focus();
      return;
    }
    setErrs({});
    const r = await form.send(() => sendChange("/api/store-reports", "POST", { slug, reason, body, contact }));
    if (!r) return;
    if (r.ok) {
      form.reset();
      return setDone(true);
    }
    if (r.status === 400 && r.data?.field === "contact") setErrs({ contact: w.contactBad });
    else setErrs({ body: r.status === 429 ? w.slow : r.status === 400 ? w.detailsShort : w.failed });
  };

  const input = "w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 outline-none focus:border-neutral-900 focus:ring-2 focus:ring-neutral-900/15";

  return (
    <>
      <button type="button" onClick={start} className="underline-offset-2 hover:underline">
        {w.link}
      </button>
      {open && (
        <div className="fixed inset-0 z-[80] grid place-items-center overflow-y-auto bg-black/60 p-4" onMouseDown={(e) => e.target === e.currentTarget && close()}>
          <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={w.title} dir={lang === "ar" ? "rtl" : "ltr"} className="my-8 outline-none w-full max-w-md rounded-2xl bg-white p-6 text-start text-sm text-neutral-900 shadow-2xl">
            {done ? (
              <div className="text-center">
                <p role="status" className="text-base font-bold">{w.thanks}</p>
                <button type="button" onClick={() => setOpen(false)} className="mt-5 h-11 rounded-lg bg-neutral-900 px-6 font-semibold text-white hover:bg-neutral-700">{w.close}</button>
              </div>
            ) : (
              <form ref={form.hold} onSubmit={send} noValidate>
                <h2 className="text-lg font-bold">{w.title}</h2>
                <p className="mt-1 text-neutral-600">{w.intro}</p>
                <fieldset className="mt-5">
                  <legend className="mb-2 font-semibold">{w.reason}</legend>
                  <div className="space-y-2">
                    {REPORT_REASONS.map((r) => (
                      <label key={r} className="flex cursor-pointer items-center gap-2.5">
                        <input type="radio" name="report-reason" value={r} checked={reason === r} onChange={() => setReason(r)} className="h-4 w-4 accent-neutral-900" />
                        {REASON_WORDS[r][lang]}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <label htmlFor="report-body" className="mb-2 mt-5 block font-semibold">{w.details}</label>
                <textarea id="report-body" value={body} onChange={(e) => setBody(e.target.value)} maxLength={REPORT_LIMITS.body} rows={4} placeholder={w.detailsPh} aria-invalid={!!errs.body} className={`${input} py-2`} />
                <label htmlFor="report-contact" className="mb-2 mt-4 block font-semibold">{w.contact}</label>
                <input id="report-contact" value={contact} onChange={(e) => setContact(e.target.value)} maxLength={REPORT_LIMITS.contact} dir="ltr" autoComplete="email" aria-invalid={!!errs.contact} aria-describedby="report-contact-hint" className={`${input} h-11 text-start`} />
                <p id="report-contact-hint" className={`mt-1 text-xs ${errs.contact ? "font-semibold text-rose-600" : "text-neutral-500"}`}>{errs.contact || w.contactHint}</p>
                {errs.body && <p role="alert" className="mt-4 text-sm font-semibold text-rose-600">{errs.body}</p>}
                <div className="mt-6 flex gap-3">
                  <button type="submit" disabled={form.busy} data-save-state="" className="h-11 flex-1 rounded-lg bg-neutral-900 font-semibold text-white hover:bg-neutral-700 disabled:opacity-60">{form.busy ? w.sending : w.send}</button>
                  <button type="button" disabled={form.busy} onClick={close} className="h-11 rounded-lg border border-neutral-300 px-5 font-semibold hover:bg-neutral-100">{w.cancel}</button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
