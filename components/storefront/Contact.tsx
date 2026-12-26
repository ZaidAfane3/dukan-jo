"use client";

import { visitorEmail } from "../safeOrder";
import { sendChange } from "../sendChange";
import { useSending } from "../useSending";
import { ANY_PHONE_MAX, anyPhone } from "../phone";
import { useEffect, useRef, useState } from "react";
import type { Bi, SectionConfig } from "./config";
import { CONTACT_LIMITS } from "../limits";
import { useKeptWords } from "./keptWords";
import { type Ctx, section, Say, inLang, Pick, useTitleLook, SIGNUP_TIMEOUT, TitleLine } from "./sectionBase";

/* ---------------- Contact form: name, email or phone, and a message ----------------
   «نموذج تواصل» / "Contact form". On the public store the message goes to Bastah's server for the merchant (POST
   /api/public/store/<link>/contact, server/storeContact.ts): it lands in his bell and his email. A hidden field and the
   time taken to fill it keep simple scripts out; the server limits how many come from one visitor and to one store.
   In the merchant's preview and the tour it answers as it would and sends nothing. */

/* the most a message may be (characters); the server keeps the same */

const contactWords = {
  en: {
    title: "Contact us", text: "", button: "Send", thanks: "We got your email! We'll be in touch soon.",
    name: "Your name", email: "Email", phone: "Phone (optional)", message: "Your message",
    needName: "Write your name.", needEmail: "Write your email, so the store can reply.", badEmail: "Enter a valid email, like name@example.com",
    badPhone: "Enter a valid phone number.", needMessage: "Write your message.", sending: "Sending…",
    error: "Your message couldn't be sent. Check your connection and try again.", slow: "Too many messages. Wait a few minutes and try again.",
    closed: "This store isn't taking messages right now.", preview: "Preview only: on your live store, this message would come to your notifications and your email.",
    another: "Send another message",
  },
  ar: {
    title: "تواصل معنا", text: "", button: "إرسال", thanks: "وصلنا ايميلك بنتواصل معك قريبا!",
    name: "اسمك", email: "البريد الإلكتروني", phone: "الهاتف (اختياري)", message: "رسالتك",
    needName: "اكتب اسمك.", needEmail: "اكتب بريدك ليرد عليك المتجر.", badEmail: "اكتب بريدًا إلكترونيًا صحيحًا، مثل name@example.com",
    badPhone: "اكتب رقم هاتف صحيحًا.", needMessage: "اكتب رسالتك.", sending: "جارٍ الإرسال…",
    error: "تعذّر إرسال رسالتك. تأكّد من اتصالك وحاول مرة أخرى.", slow: "رسائل كثيرة. انتظر بضع دقائق ثم حاول مرة أخرى.",
    closed: "هذا المتجر لا يستقبل رسائل حاليًا.", preview: "معاينة فقط: في متجرك المنشور تصلك هذه الرسالة في الإشعارات وعلى بريدك.",
    another: "أرسل رسالة أخرى",
  },
};

export function Contact({ id, s, ctx }: { id: string; s: Extract<SectionConfig, { type: "contact" }>["settings"]; ctx: Ctx }) {
  const l = ctx.lang;
  const w = contactWords[l];
  const lookStyle = useTitleLook(ctx);
  /* his words in the page's language; empty: the store's own (never the other language's) */
  const own = (b: Bi | undefined, def: string) => inLang(b, l) || def;
  const askPhone = s.phone !== false;
  const [form, setForm] = useState({ name: "", email: "", phone: "", message: "" });
  /* a field no person sees or fills: a script that fills every field is answered as if sent, and nothing goes */
  const [trap, setTrap] = useState("");
  const opened = useRef(0);
  /* how long this message took to write, the same when it is sent again after a lost answer (one message, not two) */
  const took = useRef(0);
  useEffect(() => { opened.current = Date.now(); }, []);
  const [errs, setErrs] = useState<Partial<Record<"name" | "way" | "email" | "phone" | "message", string>>>({});
  /* (nothing in the form changes while it goes) */
  const sending = useSending();
  const [note, setNote] = useState<"" | "error" | "slow" | "closed" | "preview">("");
  const [done, setDone] = useState(false);
  /* words not sent yet come back after a reload (keptWords.ts), with how long they took: the same message sent again after
     a lost answer is then still one message */
  useKeptWords(ctx.signupTo ? `contact:${ctx.signupTo.slug}` : null, { form, opened: opened.current, took: took.current }, !Object.values(form).some((v) => v.trim()), (k) => {
    setForm({ name: "", email: "", phone: "", message: "", ...k?.form });
    opened.current = k?.opened || Date.now();
    took.current = k?.took ?? 0;
  });
  const field = "w-full rounded-[min(var(--sf-r),12px)] border border-sf-text/25 bg-[var(--sf-bg)] px-4 text-sm text-[var(--sf-text)] outline-none transition placeholder:text-sf-text/45 focus:border-[var(--sf-text)] focus:ring-2 focus:ring-sf-text/15";
  const label = "mb-1.5 block text-sm font-semibold";
  const set = (k: keyof typeof form, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrs((e) => ({ ...e, [k]: undefined, ...(k === "email" || k === "phone" ? { way: undefined } : {}) }));
    if (note !== "preview") setNote("");
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    /* the designer's preview answers as the store does (its checks, then the thank-you with "preview only"): nothing is sent,
       it has no store address to send to (signupTo) */
    if ((!ctx.design && !ctx.interactive) || sending.busy) return;
    const email = form.email.trim() ? visitorEmail(form.email) : "";
    /* read, checked and sent the one way the server reads it (components/phone.ts anyPhone): Arabic digits «٠٧٩…» as Latin
       ones and a pasted number's invisible direction marks dropped, as at checkout; null: not a phone number */
    const phone = askPhone ? anyPhone(form.phone) : "";
    const bad: typeof errs = {};
    if (!form.name.trim()) bad.name = w.needName;
    /* the email is always asked (the store replies by email); the phone is optional (owner, 17 Dec 2026) */
    if (!form.email.trim()) bad.email = w.needEmail;
    else if (!email) bad.email = w.badEmail;
    if (phone === null) bad.phone = w.badPhone;
    if (!form.message.trim()) bad.message = w.needMessage;
    setErrs(bad);
    setNote("");
    if (Object.keys(bad).length) return;
    const to = ctx.signupTo;
    /* sent: the form empties */
    const finish = () => { took.current = 0; setDone(true); setForm({ name: "", email: "", phone: "", message: "" }); };
    if (!to) {
      setNote("preview");
      finish();
      return;
    }
    took.current ||= Date.now() - opened.current;
    const r = await sending.send(() => sendChange(`/api/public/store/${encodeURIComponent(to.slug)}/contact`, "POST", { name: form.name.trim(), email, phone: phone ?? "", message: form.message.trim(), lang: l, website: trap, took: took.current, ...(to.page !== null ? { page: to.page } : {}) }, { wait: SIGNUP_TIMEOUT }));
    if (!r) return;
    sending.reset();
    const j = r.data as { result?: string; fields?: string[] } | null;
    if (r.ok && j?.result === "ok") return finish();
    if (r.status === 400 && j?.result === "invalid") {
      const f = j.fields ?? [];
      const said = { ...(f.includes("name") ? { name: w.needName } : {}), ...(f.includes("email") ? { email: w.badEmail } : {}), ...(f.includes("phone") ? { phone: w.badPhone } : {}), ...(f.includes("way") ? { email: w.needEmail } : {}), ...(f.includes("message") ? { message: w.needMessage } : {}) };
      /* refused without naming a box (a body the server could not read): still said, never nothing */
      if (!Object.keys(said).length) setNote("error");
      return setErrs(said);
    }
    setNote(r.status === 429 ? "slow" : r.status === 409 || r.status === 404 ? "closed" : "error");
  };
  const title = own(s.title, w.title);
  const text = own(s.text, w.text);
  const err = (m?: string) => (m ? <p role="alert" className="mt-1 text-xs font-semibold text-rose-600">{m}</p> : null);
  return (
    <section className={section(ctx.compact)}>
      <div className="mx-auto max-w-2xl">
        <TitleLine at="eyebrow" ctx={ctx} />
        <Pick ctx={ctx} id={id} field="title" block>
          <h2 className="text-center font-extrabold leading-tight" style={lookStyle(32)}><Say>{title}</Say></h2>
        </Pick>
        <TitleLine at="sub" ctx={ctx} />
        {(text || ctx.design) && (
          <Pick ctx={ctx} id={id} field="text" block>
            <p data-sub className="mx-auto mt-2 max-w-xl whitespace-pre-line text-center text-sm opacity-75"><Say>{text}</Say></p>
          </Pick>
        )}
        {done ? (
          <div role="status" className="mt-6 rounded-[var(--sf-r2)] bg-sf-text/[0.04] p-6 text-center ring-1 ring-sf-text/10">
            <p className="font-bold"><Say>{own(s.thanks, w.thanks)}</Say></p>
            {note === "preview" && <p className="mt-1 text-xs opacity-75">{w.preview}</p>}
            <button type="button" onClick={() => { setDone(false); setNote(""); opened.current = Date.now(); }} className="mt-4 text-sm font-semibold underline underline-offset-4 hover:opacity-70">{w.another}</button>
          </div>
        ) : (
          <form ref={sending.hold} noValidate onSubmit={(e) => void submit(e)} className="mt-6 grid gap-4">
            {/* the trap: out of sight and out of the tab order; people never fill it */}
            <div aria-hidden className="sr-only">
              <label>Website<input tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} name="website" /></label>
            </div>
            <div>
              <label className={label} htmlFor={`${id}-name`}>{w.name}</label>
              <input id={`${id}-name`} value={form.name} onChange={(e) => set("name", e.target.value)} maxLength={CONTACT_LIMITS.name} autoComplete="name" aria-invalid={!!errs.name} className={`${field} h-12`} />
              {err(errs.name)}
            </div>
            <div className={`grid gap-4 ${askPhone && !ctx.compact ? "grid-cols-2" : ""}`}>
              <div>
                <label className={label} htmlFor={`${id}-email`}>{w.email}</label>
                <input id={`${id}-email`} type="email" dir="ltr" value={form.email} onChange={(e) => set("email", e.target.value)} maxLength={CONTACT_LIMITS.email} autoComplete="email" aria-invalid={!!errs.email || !!errs.way} className={`${field} h-12 rtl:text-right`} />
                {err(errs.email)}
              </div>
              {askPhone && (
                <div>
                  <label className={label} htmlFor={`${id}-phone`}>{w.phone}</label>
                  <input id={`${id}-phone`} type="tel" dir="ltr" value={form.phone} onChange={(e) => set("phone", e.target.value)} maxLength={ANY_PHONE_MAX * 2} autoComplete="tel" aria-invalid={!!errs.phone || !!errs.way} className={`${field} h-12 rtl:text-right`} />
                  {err(errs.phone)}
                </div>
              )}
            </div>
            {err(errs.way)}
            <div>
              <label className={label} htmlFor={`${id}-message`}>{w.message}</label>
              <textarea id={`${id}-message`} value={form.message} onChange={(e) => set("message", e.target.value)} maxLength={CONTACT_LIMITS.message} rows={5} aria-invalid={!!errs.message} className={`${field} resize-y py-3`} />
              {err(errs.message)}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" disabled={sending.busy} aria-busy={sending.busy} data-save-state="" className="inline-flex h-12 min-w-[9rem] items-center justify-center rounded-[var(--sf-pill)] bg-[var(--sf-primary)] px-8 text-sm font-bold text-[var(--sf-on)] transition hover:opacity-90 disabled:cursor-wait disabled:opacity-70">
                {sending.busy ? w.sending : <Say>{own(s.button, w.button)}</Say>}
              </button>
              {note && note !== "preview" && <p role="alert" className="text-xs font-semibold text-rose-600">{w[note]}</p>}
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
