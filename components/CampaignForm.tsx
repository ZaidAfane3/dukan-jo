"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { AUDIENCE_DAYS, AUDIENCE_MIN_ORDERS, CAMPAIGN_MAX, campaignLang, campaignProblems, cleanAudience, cleanContent, EVERYONE, mobileText, ordersFiltered, smsParts, storeHome, type CampaignAudience, type CampaignChannel, type CampaignField, type CampaignProblem, type CampaignWho } from "./campaignRules";
import type { Lang } from "./content";
import { countNum } from "./arCount";
import { DashModal as Modal } from "./DashModal";
import { demoOff, demoOffText } from "./demoSandbox";
import { LengthCounter } from "./LengthCounter";
import { cleanLines } from "./safe";
import { useLeaveGuard } from "./leaveGuard";
import { useSaveHold } from "./saveHold";
import type { Answer } from "./sendChange";
import { useSaveState } from "./saveState";
import { StatefulButton } from "./StatefulButton";
import { useMakeOnce } from "./useSending";
import type { Copy } from "./campaignsWords";
import { btn, call, dateOf, type Full, type Info, whyOf } from "./campaignParts";

/* The form of a campaign (Campaigns.tsx): a new one, or a draft opened again */

const field =
  "h-11 w-full rounded-xl border border-control bg-card px-4 text-sm outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/25";
const bad = "!border-rose-500 focus:!ring-rose-500/25";
const label = "mb-2 block text-sm font-semibold";

const ico = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
const icons = {
  email: <svg {...ico} className="h-5 w-5"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></svg>,
  mobile: <svg {...ico} className="h-5 w-5"><path d="M5 18.5V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-4 2.5Z" /><path d="M9 9h6M9 12h4" /></svg>,
  people: <svg {...ico} className="h-5 w-5"><circle cx="9" cy="8" r="3" /><path d="M3 19c0-3 2.7-5 6-5s6 2 6 5M16 5a3 3 0 0 1 0 6M18 14c2 .6 3 2.2 3 5" /></svg>,
  chevron: <svg {...ico} className="h-4 w-4 transition-transform"><path d="m6 9 6 6 6-6" /></svg>,
};
/* the same, as a form's own sending reads it (useSending.ts) */
const sent = async (path: string, method: "POST" | "PUT" | "PATCH", body: unknown): Promise<Answer> => {
  const r = await call(path, method, body);
  return { ok: r?.status === 200, status: r?.status ?? 0, data: r?.data ?? null };
};
const monthText = (lang: Lang, m: { limit: number; used: number }) =>
  lang === "ar" ? `هذا الشهر: أُرسلت ${countNum(m.used)} من ${countNum(m.limit)} رسالة في باقتك.` : `This month: ${countNum(m.used)} of ${countNum(m.limit)} emails in your plan sent.`;

/* how many customers an audience reaches now. The server counts at most two at a time for one account and answers 429
   "slow-down" past that (filters changed quickly, the counts before still running): that is still counting, so it asks
   again a moment later, a few times, before saying it couldn't count. */
async function countOf(channel: CampaignChannel, a: CampaignAudience, signal?: AbortSignal) {
  const path = `/api/campaigns/audience?channel=${channel}&who=${a.who}&days=${a.days}&min=${a.minOrders}`;
  for (let i = 0; ; i++) {
    const r = await call(path, "GET", undefined, signal);
    if (r?.status !== 429 || i >= 5 || signal?.aborted) return r;
    await new Promise((ok) => setTimeout(ok, 700 + i * 400));
  }
}

/* ---------------- the frame of the form and of the details ---------------- */

function Fold({ open, onToggle, children, label: text, id }: { open: boolean; onToggle: () => void; children: React.ReactNode; label: string; id: string }) {
  return (
    <div>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={onToggle} className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
        <span className={open ? "rotate-180" : ""}>{icons.chevron}</span>
        {text}
      </button>
      {open && <div id={id} className="mt-3 space-y-4 rounded-xl bg-soft/60 p-4">{children}</div>}
    </div>
  );
}

/* ---------------- the form ---------------- */

/* audience.who is the email choice, kept as it is while the type is SMS / WhatsApp (which reaches buyers only: the server
   keeps it as buyers, cleanAudience), so going back to email gives back what was chosen instead of quietly leaving the
   newsletter subscribers out. A mobile draft is kept as "buyers", which says nothing of an email choice: everyone. */
type FormState = { channel: CampaignChannel; subject: string; heading: string; body: string; buttonLabel: string; buttonUrl: string; audience: CampaignAudience };
const stateOf = (d: Full | null): FormState =>
  d
    ? { channel: d.channel, subject: d.subject, heading: d.heading, body: d.body, buttonLabel: d.buttonLabel, buttonUrl: d.buttonUrl, audience: d.channel === "mobile" ? { ...cleanAudience(d.audience), who: EVERYONE.who } : cleanAudience(d.audience) }
    : { channel: "email", subject: "", heading: "", body: "", buttonLabel: "", buttonUrl: "", audience: EVERYONE };
/* a draft's words and audience, as the server compares them (server/campaigns.ts wordsOf) */
const wordsOf = ({ channel, subject, heading, body, buttonLabel, buttonUrl, audience }: Full) => ({ channel, subject, heading, body, buttonLabel, buttonUrl, audience });

export function CampaignForm({ c, lang, info, draft, tour, onClose, onDone, onSaved }: {
  c: Copy; lang: Lang; info: Info; draft: Full | null; tour: boolean; onClose: () => void; onDone: (id?: string) => void; onSaved: (id: string) => void;
}) {
  const f = c.form;
  const [s, setS] = useState<FormState>(() => stateOf(draft));
  const opened = useRef(JSON.stringify(stateOf(draft)));
  /* the draft this form saves into (null: not saved yet) */
  const [id, setId] = useState<string | null>(draft?.id ?? null);
  const makeOnce = useMakeOnce();
  const saved = useRef(opened.current);
  /* the draft as the server last gave it here: a save is refused when another tab saved it since. `tried`: the words of
     the saves sent since then whose answers were lost: a draft holding them is this form's own save, not another tab's */
  const kept = useRef(draft);
  const tried = useRef<string[]>([]);
  /* a "Send now" whose answer was lost: a campaign that started then is this form's own */
  const startLost = useRef(false);
  const [buttonOpen, setButtonOpen] = useState(!!(draft?.buttonLabel || draft?.buttonUrl));
  const [filtersOpen, setFiltersOpen] = useState(!!draft && JSON.stringify(cleanAudience(draft.audience, draft.channel)) !== JSON.stringify(cleanAudience(EVERYONE, draft.channel)));
  const [errors, setErrors] = useState<Partial<Record<CampaignField | "empty", string>>>({});
  const [busy, setBusy] = useState<null | "save" | "send" | "test" | "start">(null);
  /* "Save as draft" shows the draft reaching the server (StatefulButton.tsx); the editor closes once it says "Saved" */
  const draftSave = useSaveState();
  /* nothing typed while it saves, or as it closes, is lost: the fields wait */
  const hold = useSaveHold<HTMLFormElement>(!!busy || draftSave.state === "success");
  /* a draft just saved: the form is closing, nothing more is sent from it */
  const closing = draftSave.state === "success";
  /* plan: what stopped it is his plan, so a link to it follows the words */
  const [message, setMessage] = useState<{ tone: "bad" | "good"; text: string; plan?: boolean; newer?: Full } | null>(null);
  /* the question before sending: how many get it, and the draft as saved, which is what it shows and what is sent */
  const [step, setStep] = useState<{ confirm: number; draft: Full } | null>(null);
  const [count, setCount] = useState<{ n: number | null; state: "counting" | "ok" | "failed" }>({ n: null, state: "counting" });
  const home = storeHome(info.slug || "your-store");
  const content = useMemo(() => cleanContent({ ...s }), [s]);
  const dirty = JSON.stringify(s) !== saved.current;

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setS((x) => ({ ...x, [k]: v }));
    setMessage(null);
    if (k in errors || errors.empty) setErrors((e) => ({ ...e, [k]: undefined, empty: undefined }));
  };
  /* the "who" stays as chosen for email (see stateOf); the audience as it goes is this channel's */
  const setAudience = (a: Partial<CampaignAudience>) => set("audience", cleanAudience({ ...s.audience, ...a }));
  const aud = cleanAudience(s.audience, s.channel);

  /* the customers it would reach now, counted by the server a moment after the last change; a count still on its way
     when the filters change again is dropped */
  const audKey = `${s.channel}|${aud.who}|${aud.days}|${aud.minOrders}`;
  useEffect(() => {
    let gone = false;
    const stop = new AbortController();
    setCount((x) => ({ n: x.n, state: "counting" }));
    const t = setTimeout(async () => {
      if (tour) {
        const base = s.channel === "mobile" ? 186 : 248;
        const n = Math.round(base * (aud.who === "subscribers" ? 0.35 : aud.who === "buyers" ? 0.8 : 1) * (aud.days ? Math.min(1, aud.days / 400 + 0.2) : 1) / aud.minOrders);
        /* a sample: a few got the tour's last campaign within the gap */
        return !gone && setCount({ n, state: "ok" });
      }
      const r = await countOf(s.channel, aud, stop.signal);
      if (gone) return;
      if (r?.status === 200 && typeof r.data.count === "number") setCount({ n: r.data.count, state: "ok" });
      else setCount((x) => ({ n: x.n, state: "failed" }));
    }, 350);
    return () => {
      gone = true;
      clearTimeout(t);
      stop.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audKey, tour]);

  /* leaving with unsaved changes asks first (the page too) */
  const leave = useLeaveGuard(dirty && !tour, !!busy);
  const tryClose = () => leave(onClose);

  const fieldIds: Record<CampaignField, string> = { subject: "cp-subject", heading: "cp-heading", body: "cp-body", buttonLabel: "cp-blabel", buttonUrl: "cp-burl" };
  /* the server's or the page's problems, under their fields; the first one comes into view */
  const show = (problems: CampaignProblem[]) => {
    const next: Partial<Record<CampaignField | "empty", string>> = {};
    for (const p of problems) {
      const words = c.problems[p.field] as Record<string, string>;
      if (!next[p.field]) next[p.field] = words[p.why] ?? c.why.error;
      if (p.field === "buttonLabel" || p.field === "buttonUrl") setButtonOpen(true);
    }
    setErrors(next);
    const first = (Object.keys(fieldIds) as CampaignField[]).find((k) => next[k]);
    if (first) {
      setTimeout(() => {
        const el = document.getElementById(fieldIds[first]);
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
        el?.focus({ preventScroll: true });
        /* a moment later: after a refused save the form lets go of its fields first (saveHold.ts) */
      }, 60);
    }
    return problems.length > 0;
  };

  /* the form takes the draft as another tab saved it, so what is saved or sent next is what he sees */
  const load = (d: Full, text = c.why.changed) => {
    const now = stateOf(d);
    setS(now);
    saved.current = JSON.stringify(now);
    kept.current = d;
    setErrors({});
    if (now.buttonLabel || now.buttonUrl) setButtonOpen(true);
    if (JSON.stringify(cleanAudience(d.audience, d.channel)) !== JSON.stringify(cleanAudience(EVERYONE, d.channel))) setFiltersOpen(true);
    setMessage(text ? { tone: "bad", text } : null);
  };

  /* saves the form as a draft (new, or the one it is); the draft as saved, or null when it was refused */
  const save = async (): Promise<Full | null> => {
    const words = JSON.stringify({ ...content, audience: aud });
    const send = (to: string) => sent(`/api/campaigns/${encodeURIComponent(to)}`, "PUT", { ...s, ...(kept.current ? { was: wordsOf(kept.current) } : {}) });
    /* saves over the draft as it was last given here, or over this form's own save whose answer was lost */
    const put = async (to: string): Promise<Answer> => {
      const r = await send(to);
      const own = r.data?.result === "changed" && r.data.campaign && tried.current.includes(JSON.stringify(wordsOf(r.data.campaign as Full)));
      if (own) kept.current = r.data.campaign as Full;
      const last = own ? await send(to) : r;
      if (last.status === 0 || last.status >= 500) tried.current.push(words);
      return last;
    };
    const a = id
      ? await put(id)
      : await makeOnce("/api/campaigns", { ...s }, sent, (made: { campaign: Full }) => {
          /* the first save, whose answer was lost, made it: the words as they are now go to it */
          kept.current = made.campaign;
          setId(String(made.campaign.id));
          return put(String(made.campaign.id));
        });
    const r = a.status ? { status: a.status, data: (a.data ?? {}) as Record<string, any> } : null;
    if (r?.status === 200 && r.data.campaign?.id) {
      const nid = String(r.data.campaign.id);
      setId(nid);
      kept.current = r.data.campaign as Full;
      tried.current = [];
      saved.current = JSON.stringify(s);
      onSaved(nid);
      return r.data.campaign as Full;
    }
    if (r?.status === 400 && Array.isArray(r.data.problems)) show(r.data.problems as CampaignProblem[]);
    else if (id && r?.data.result === "not-draft" && startLost.current) onDone(id);
    else if (id && r?.data.result === "not-draft") {
      /* it started meanwhile (another tab): its row in the list is read again so it shows that */
      setMessage({ tone: "bad", text: f.started });
      onSaved(id);
    } else if (id && r?.data.result === "changed" && r.data.campaign) {
      /* something typed here: it stays until he chooses; nothing typed: the newer one at once */
      if (dirty) setMessage({ tone: "bad", text: c.newer.text, newer: r.data.campaign as Full });
      else load(r.data.campaign as Full);
      onSaved(id);
    } else setMessage({ tone: "bad", text: whyOf(c, lang, r) });
    return null;
  };

  const onSave = async () => {
    if (tour || busy || closing) return;
    /* an empty draft is not kept */
    if (!content.subject && !content.body) return setErrors({ empty: c.problems.empty });
    if (show(campaignProblems(content, info.slug, false))) return;
    setBusy("save");
    draftSave.start();
    const ok = await save();
    setBusy(null);
    draftSave.finish(!!ok);
    if (ok) draftSave.afterSaved(() => onDone(ok.id));
  };

  const onSend = async () => {
    if (tour || busy || closing || s.channel !== "email") return;
    if (show(campaignProblems(content, info.slug, true))) return;
    setBusy("send");
    setMessage(null);
    const kept = await save();
    if (!kept) return setBusy(null);
    const r = await countOf(kept.channel, kept.audience);
    setBusy(null);
    if (r?.status !== 200 || typeof r.data.count !== "number") return setMessage({ tone: "bad", text: whyOf(c, lang, r) });
    if (r.data.count === 0) return setMessage({ tone: "bad", text: c.why["no-recipients"] });
    setCount({ n: r.data.count, state: "ok" });
    setStep({ confirm: r.data.count, draft: kept });
  };

  const onStart = async () => {
    if (!id || !step || busy) return;
    setBusy("start");
    const r = await call(`/api/campaigns/${encodeURIComponent(id)}/send`, "POST", { was: wordsOf(step.draft) });
    setBusy(null);
    if (r?.status === 200) return onDone(id);
    startLost.current = !r || r.status >= 500;
    setStep(null);
    /* it started already (a second tab, a lost answer): the list shows it */
    if (r?.data.result === "not-draft") return onDone(id);
    /* another tab saved this draft meanwhile (what was here is saved, so nothing typed is lost) */
    if (r?.data.result === "changed" && r.data.campaign) {
      load(r.data.campaign as Full);
      return onSaved(id);
    }
    if (r?.status === 400 && Array.isArray(r.data.problems)) show(r.data.problems as CampaignProblem[]);
    else setMessage({ tone: "bad", text: whyOf(c, lang, r), plan: r?.data.result === "orders-paused" });
  };

  const onTest = async () => {
    if (tour || busy || closing || s.channel !== "email") return;
    if (show(campaignProblems(content, info.slug, true))) return;
    setBusy("test");
    setMessage(null);
    const r = await call("/api/campaigns/test", "POST", s);
    setBusy(null);
    if (r?.status === 200) setMessage({ tone: "good", text: f.testDone(String(r.data.to ?? "")) });
    else if (r?.status === 400 && Array.isArray(r.data.problems)) show(r.data.problems as CampaignProblem[]);
    else setMessage({ tone: "bad", text: whyOf(c, lang, r) });
  };

  const err = (k: CampaignField) => (errors[k] ? <p className="mt-1.5 text-xs text-rose-600">{errors[k]}</p> : null);
  const bodyMax = s.channel === "mobile" ? CAMPAIGN_MAX.mobileBody : CAMPAIGN_MAX.body;
  const bodyLen = cleanLines(s.body, 100_000).length;
  const sms = smsParts(mobileText({ body: cleanLines(s.body, 100_000), buttonUrl: s.buttonUrl.trim() }));
  const off = tour ? demoOffText(lang) : undefined;
  const labelId = "campaign-form-title";
  const dir = s.subject || s.body ? (campaignLang(content) === "ar" ? "rtl" : "ltr") : undefined;

  const footer = step ? (
    <>
      <button type="button" data-autofocus onClick={() => void onStart()} disabled={busy === "start"} className={`${btn} bg-ink text-onink hover:bg-deep`}>
        {busy === "start" ? f.starting : f.confirmSend(step.confirm)}
      </button>
      <button type="button" onClick={() => setStep(null)} disabled={busy === "start"} className={`${btn} border border-fg/20 hover:bg-soft`}>{f.back}</button>
    </>
  ) : (
    <>
      <button type="button" onClick={() => void onSend()} disabled={tour || !!busy || closing || s.channel !== "email" || !info.emailOn} title={off} className={`${btn} bg-ink text-onink hover:bg-deep ${demoOff}`}>
        {busy === "send" ? f.saving : f.send}
      </button>
      <StatefulButton type="button" onClick={() => void onSave()} state={draftSave.state} disabled={tour || (!!busy && busy !== "save")} title={off} className={`${btn} border border-fg/20 hover:bg-soft ${demoOff}`}>
        {f.save}
      </StatefulButton>
      <button type="button" onClick={tryClose} disabled={!!busy} className={`${btn} border border-fg/20 hover:bg-soft`}>{f.cancel}</button>
      {s.channel === "email" && (
        <button type="button" onClick={() => void onTest()} disabled={tour || !!busy || closing || !info.emailOn} title={off} className={`${btn} ms-auto px-2 text-primary hover:underline ${demoOff} max-sm:ms-0`}>
          {busy === "test" ? f.testing : f.test}
        </button>
      )}
    </>
  );

  return (
    <Modal title={draft ? f.editTitle : f.newTitle} onClose={step ? () => setStep(null) : tryClose} footer={footer} labelId={labelId} closeLabel={c.details.close}>
      {step ? (
        <div className="space-y-3" role="alert">
          <p className="text-base font-bold">{f.confirmTitle}</p>
          <p className="text-sm leading-relaxed text-muted">{f.confirmBody(step.confirm)}</p>
          <p className="rounded-xl bg-soft px-4 py-3 text-sm font-semibold" dir="auto">{step.draft.subject}</p>
          <p className="text-xs text-muted">{f.limit(info.gapDays, info.nextAt ? dateOf(info.nextAt, lang) : "")}{info.month && ` ${monthText(lang, info.month)}`}</p>
        </div>
      ) : (
        <form ref={hold} noValidate onSubmit={(e) => e.preventDefault()} className="space-y-5">
          <fieldset>
            <legend className={label}>{f.type}</legend>
            <div className="grid grid-cols-2 gap-3">
              {(["email", "mobile"] as const).map((ch) => (
                <button
                  key={ch}
                  type="button"
                  aria-pressed={s.channel === ch}
                  data-autofocus={s.channel === ch ? true : undefined}
                  onClick={() => {
                    /* only the type changes: the email "who" is kept for coming back (stateOf) */
                    setS((x) => ({ ...x, channel: ch }));
                    setErrors({});
                    setMessage(null);
                  }}
                  className={`relative flex flex-col items-center gap-1.5 rounded-2xl border-2 px-3 py-4 text-sm font-semibold transition ${s.channel === ch ? "border-primary bg-primary/[0.07] text-primary" : "border-fg/10 hover:border-fg/25"}`}
                >
                  {icons[ch]}
                  {c.channel[ch]}
                  {ch === "mobile" && !info.mobileOn && <span className="rounded-full bg-dk-tint px-2 py-0.5 text-[11px] font-bold text-dk-brand-ink">{f.soon}</span>}
                </button>
              ))}
            </div>
            {s.channel === "mobile" && !info.mobileOn && <p className="mt-3 rounded-xl bg-amber-500/10 px-4 py-3 text-sm text-amber-800">{f.mobileNote}</p>}
          </fieldset>

          {s.channel === "email" && (
            <>
              <div>
                <label className={label} htmlFor="cp-subject">{f.subject}</label>
                <input id="cp-subject" dir="auto" value={s.subject} onChange={(e) => set("subject", e.target.value)} placeholder={f.subjectPh} maxLength={CAMPAIGN_MAX.subject * 2} aria-invalid={!!errors.subject} className={`${field} ${errors.subject ? bad : ""}`} />
                {err("subject")}
                <LengthCounter value={s.subject} max={CAMPAIGN_MAX.subject} lang={lang} hideMessage />
              </div>
              <div>
                <label className={label} htmlFor="cp-heading">{f.heading} <span className="font-normal text-muted">{f.optional}</span></label>
                <input id="cp-heading" dir="auto" value={s.heading} onChange={(e) => set("heading", e.target.value)} placeholder={f.headingPh} maxLength={CAMPAIGN_MAX.heading * 2} aria-invalid={!!errors.heading} className={`${field} ${errors.heading ? bad : ""}`} />
                {err("heading")}
                <LengthCounter value={s.heading} max={CAMPAIGN_MAX.heading} lang={lang} hideMessage />
              </div>
            </>
          )}

          <div>
            <label className={label} htmlFor="cp-body">{f.body}</label>
            <textarea id="cp-body" dir={dir ?? "auto"} value={s.body} onChange={(e) => set("body", e.target.value)} placeholder={s.channel === "mobile" ? f.mobileBodyPh : f.bodyPh} rows={s.channel === "mobile" ? 4 : 7} maxLength={bodyMax * 2} aria-invalid={!!errors.body} aria-describedby="cp-body-count" className={`${field} h-auto resize-y py-3 leading-relaxed ${errors.body ? bad : ""}`} />
            {err("body")}
            <div id="cp-body-count" className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
              <span>{s.channel === "mobile" ? f.sms(sms.chars, sms.parts) : f.bodyHint}</span>
              <span dir="ltr" className={`tabular-nums ${bodyLen > bodyMax ? "font-semibold text-rose-600" : ""}`}>{bodyLen}/{bodyMax}</span>
            </div>
          </div>

          <Fold open={buttonOpen} onToggle={() => setButtonOpen((o) => !o)} label={s.channel === "mobile" ? f.addLink : f.addButton} id="cp-button">
            {s.channel === "email" && (
              <div>
                <label className={label} htmlFor="cp-blabel">{f.buttonLabel}</label>
                <input id="cp-blabel" dir="auto" value={s.buttonLabel} onChange={(e) => set("buttonLabel", e.target.value)} placeholder={f.buttonLabelPh} maxLength={CAMPAIGN_MAX.buttonLabel * 2} aria-invalid={!!errors.buttonLabel} className={`${field} ${errors.buttonLabel ? bad : ""}`} />
                {err("buttonLabel")}
                <LengthCounter value={s.buttonLabel} max={CAMPAIGN_MAX.buttonLabel} lang={lang} hideMessage />
              </div>
            )}
            <div>
              <label className={label} htmlFor="cp-burl">{f.buttonUrl}</label>
              <input id="cp-burl" dir="ltr" inputMode="url" value={s.buttonUrl} onChange={(e) => set("buttonUrl", e.target.value)} placeholder={home} maxLength={CAMPAIGN_MAX.buttonUrl} aria-invalid={!!errors.buttonUrl} className={`${field} text-start ${errors.buttonUrl ? bad : ""}`} />
              {err("buttonUrl")}
              <p className="mt-1.5 text-xs text-muted">{s.channel === "mobile" ? f.linkHint : f.urlHint(home)}</p>
              <div className="mt-2 flex flex-wrap gap-3">
                {s.buttonUrl !== home && (
                  <button type="button" onClick={() => set("buttonUrl", home)} className="text-xs font-semibold text-primary hover:underline">{f.useHome}</button>
                )}
                {(s.buttonUrl || s.buttonLabel) && (
                  <button type="button" onClick={() => { setS((x) => ({ ...x, buttonLabel: "", buttonUrl: "" })); setErrors((e) => ({ ...e, buttonLabel: undefined, buttonUrl: undefined })); }} className="text-xs font-semibold text-rose-600 hover:underline">{f.removeButton}</button>
                )}
              </div>
            </div>
          </Fold>

          <Fold open={filtersOpen} onToggle={() => setFiltersOpen((o) => !o)} label={f.filters} id="cp-filters">
            {s.channel === "email" ? (
              <fieldset>
                <legend className={label}>{f.who}</legend>
                <div className="space-y-2">
                  {([["all", f.whoAll], ["subscribers", f.whoSubs], ["buyers", f.whoBuyers]] as [CampaignWho, string][]).map(([w, text]) => (
                    <label key={w} className="flex cursor-pointer items-center gap-2.5 text-sm">
                      <input type="radio" name="cp-who" checked={s.audience.who === w} onChange={() => setAudience({ who: w })} className="h-4 w-4 accent-[rgb(var(--primary))]" />
                      {text}
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : (
              <p className="text-sm text-muted">{f.mobileWho}</p>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={label} htmlFor="cp-days">{f.days}</label>
                <select id="cp-days" value={s.audience.days} onChange={(e) => setAudience({ days: Number(e.target.value) })} className={`${field} pe-8`}>
                  {AUDIENCE_DAYS.map((d) => <option key={d} value={d}>{d ? f.dayN(d) : f.anyTime}</option>)}
                </select>
              </div>
              <div>
                <label className={label} htmlFor="cp-min">{f.minOrders}</label>
                <select id="cp-min" value={s.audience.minOrders} onChange={(e) => setAudience({ minOrders: Number(e.target.value) })} className={`${field} pe-8`}>
                  {AUDIENCE_MIN_ORDERS.map((n) => <option key={n} value={n}>{f.orders(n)}</option>)}
                </select>
              </div>
            </div>
            {ordersFiltered(aud) && <p className="text-xs text-muted">{f.ordersNote}</p>}
          </Fold>

          <div className="flex items-start gap-3 rounded-xl bg-dk-tint px-4 py-3 text-sm text-dk-brand-ink" aria-live="polite">
            <span className="mt-0.5 shrink-0">{icons.people}</span>
            <div>
              <p className="font-semibold">
                {count.state === "failed" ? f.countFail : count.state === "counting" && count.n === null ? f.counting : (s.channel === "mobile" ? f.willMobile : f.willEmail)(count.n ?? 0)}
              </p>
              <p className="mt-0.5 text-xs opacity-80">{f.unsubNote}</p>
            </div>
          </div>

          {errors.empty && <p role="alert" className="text-sm text-rose-600">{errors.empty}</p>}
          {s.channel === "email" && <p className="text-xs text-muted">{f.limit(info.gapDays, info.nextAt ? dateOf(info.nextAt, lang) : "")}{info.month && ` ${monthText(lang, info.month)}`}</p>}
          {message && (
            /* the end of a form longer than its box: brought into view as it appears */
            <p key={message.text} ref={intoView} role={message.tone === "bad" ? "alert" : "status"} className={`rounded-xl px-4 py-3 text-sm ${message.tone === "bad" ? "bg-rose-500/10 text-rose-700" : "bg-success-tint text-success"}`}>
              {message.text}
              {message.plan && <> <Link href="/settings#plan" className="font-semibold text-primary hover:underline">{c.seePlan}</Link></>}
              {message.newer && (
                <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                  <button type="button" onClick={() => load(message.newer!, "")} className="font-semibold underline">{c.newer.load}</button>
                  {/* he saw it was changed and wants his: saved over that one, and only that one */}
                  <button type="button" onClick={() => { kept.current = message.newer!; setMessage(null); void onSave(); }} className="font-semibold underline">{c.newer.mine}</button>
                </span>
              )}
            </p>
          )}
        </form>
      )}
    </Modal>
  );
}

const intoView = (el: HTMLElement | null) => el?.scrollIntoView({ block: "nearest" });
