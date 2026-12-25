"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { brandName } from "./content";
import { DashboardBar } from "./DashboardBar";
import { INVOICE_SEND_AT, defaultInvoice, invoiceCopy, invoiceIn, invoiceWords, ordersCopy, type InvoiceSettings, type Pos, type StatusKey } from "./ordersContent";
import { usePrefs } from "./Prefs";
import { pickPicture } from "./designer/image";
import { PictureDrop } from "./FileDrop";
import { imageRules, uploadProblemFor, type UploadProblem } from "./safe";
import { cleanInvoice, taxNumber } from "./records";
import { dropUndos, offerUndo } from "./undo";
import type { Lang } from "./content";
import { usePageTitle } from "./pageTitle";
import { useLeaveGuard } from "./leaveGuard";
import { keepNewPicture } from "./media";
import { pictureLimitWords, type PictureLimit } from "./mediaRules";
import { usePublicSettings } from "./platformPublic";
import { StatefulButton } from "./StatefulButton";
import { useSaid, useSending } from "./useSending";
import { onTop } from "./store/apply";
import { change as saveChange, kindNow, undone, useKind } from "./store/memory";
import { KindFailed, notKept } from "./store/words";
import { InvoiceShape } from "./DashSkeleton";
import { useReturnDays } from "./storeReturnsNow";
import { InvoiceSheet, sampleSheet } from "./InvoiceSheet";
import { useStoreLanguage, useStoreLanguageWaits } from "./storefront/storeLanguageNow";
import { INVOICE_MAX } from "./records";

/* «تخصيص الفواتير»: the settings of the merchant's one invoice, the A4 invoice, with a live preview beside them. Built from
   the owner's mock-up of 13 Dec 2026: the same boxes in the same order (the
   show/hide options, the invoice settings, design and branding, then how it is issued with Save), the same words in
   both languages, and the sheet the order's «الفاتورة» prints (components/InvoiceSheet.tsx). */

/* the undo note at the bottom (UndoToast.tsx) */
const undoSaved: Record<Lang, string> = { en: "Invoice settings saved", ar: "حُفظت إعدادات الفاتورة" };
const card = "grid gap-[18px] rounded-[18px] border border-fg/10 bg-card px-[26px] py-6 max-[620px]:p-[18px]";
const h2 = "text-[17px] font-bold leading-[1.3]";
const field = "h-[46px] w-full rounded-xl border border-control bg-card px-[14px] text-[14px] outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/25";
const label = "mb-[7px] block text-[13px] font-semibold leading-[1.4]";
const hint = "-mt-[3px] mb-[9px] text-[12px] leading-[1.55] text-muted";
/* a box of choices, the ones after the first split off by a dashed line */
const group = "grid gap-3 [&+&]:border-t [&+&]:border-dashed [&+&]:border-fg/10 [&+&]:pt-4";

const tick = (
  <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M5 12L9.66667 17L19 7" />
  </svg>
);

function Check({ checked, onChange, text, sub }: { checked: boolean; onChange: (v: boolean) => void; text: string; sub?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-[11px]">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-[7px] border-[1.6px] border-control text-transparent transition peer-checked:border-ink peer-checked:bg-ink peer-checked:text-onink peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary">
        {tick}
      </span>
      <span className="pt-px text-[13.5px] leading-[1.5]">
        {text}
        {sub && <small className="mt-0.5 block text-[12px] text-muted">{sub}</small>}
      </span>
    </label>
  );
}

/** Two or three choices side by side, the chosen one raised (`dark`: the chosen one filled, inside a grey box) */
function Seg<T extends string>({ value, options, onChange, label: name, dark }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string; dark?: boolean }) {
  return (
    <div role="group" aria-label={name} className={`inline-grid auto-cols-fr grid-flow-col gap-1 rounded-[14px] p-1 max-[620px]:w-full max-[620px]:min-w-0 ${dark ? "min-w-[170px] bg-card" : "min-w-[220px] bg-soft"}`}>
      {options.map(([v, t]) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          onClick={() => onChange(v)}
          className={`h-[38px] rounded-[10px] px-[14px] text-[13px] font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary ${value === v ? (dark ? "bg-fg text-white" : "bg-card text-fg shadow-[0_1px_3px_rgb(var(--dark)/.14)]") : "text-muted"}`}
        >
          {t}
        </button>
      ))}
    </div>
  );
}

function Slider({ id, text, value, onChange, onWhite }: { id: string; text: string; value: number; onChange: (v: number) => void; onWhite?: boolean }) {
  return (
    <div>
      <label htmlFor={id} className={label}>{text}</label>
      <div dir="ltr" className="flex items-center gap-[14px]">
        <input id={id} type="range" min={0} max={100} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-1 flex-1 cursor-pointer accent-[rgb(var(--brand))]" />
        <output htmlFor={id} className={`min-w-[48px] rounded-[10px] py-1.5 text-center text-[13px] font-semibold ${onWhite ? "bg-card" : "bg-soft"}`}>{value}</output>
      </div>
    </div>
  );
}

/** Right, center, left: each tile shows where the mark sits on the paper */
function PosPicker({ value, onChange, labels, name }: { value: Pos; onChange: (p: Pos) => void; labels: Record<Pos, string>; name: string }) {
  const at: Record<Pos, string> = { right: "justify-end", center: "justify-center", left: "justify-start" };
  return (
    <div role="group" aria-label={name} className="grid grid-cols-3 gap-2">
      {(["right", "center", "left"] as Pos[]).map((p) => (
        <button
          key={p}
          type="button"
          aria-pressed={value === p}
          onClick={() => onChange(p)}
          className={`grid justify-items-center gap-1.5 rounded-[14px] border px-1.5 py-2.5 text-[12.5px] font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${value === p ? "border-primary bg-brand-mist text-fg" : "border-fg/10 bg-card text-muted"}`}
        >
          <span dir="ltr" className={`flex h-[22px] w-[34px] rounded-[5px] border border-fg/10 bg-soft p-1 ${at[p]}`}>
            <i className={`h-[9px] w-[9px] rounded-[3px] ${value === p ? "bg-brand" : "bg-fg/35"}`} />
          </span>
          {labels[p]}
        </button>
      ))}
    </div>
  );
}

function FontBox({ title, bold, color, onBold, onColor, c }: { title: string; bold: boolean; color: string; onBold: (b: boolean) => void; onColor: (x: string) => void; c: (typeof invoiceCopy)[Lang] }) {
  return (
    <div className="grid gap-2.5 rounded-[14px] bg-soft p-[14px]">
      <b className="text-[13px] font-semibold">{title}</b>
      <div className="flex flex-wrap items-center gap-2.5">
        <Seg dark label={title} value={bold ? "1" : "0"} options={[["1", c.bold], ["0", c.regular]]} onChange={(v) => onBold(v === "1")} />
        {/* the colour box only: he presses it and slides, no hex code (owner, 9 Dec) */}
        <input type="color" value={color} onChange={(e) => onColor(e.target.value)} aria-label={`${title} · ${c.colorLabel}`} className="ms-auto h-[38px] w-[38px] cursor-pointer rounded-[10px] border border-control bg-transparent p-[3px] max-[620px]:ms-0" />
      </div>
    </div>
  );
}

function Switch({ on, onChange, name }: { on: boolean; onChange: (v: boolean) => void; name: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={name} onClick={() => onChange(!on)} className={`relative h-[22px] w-[38px] shrink-0 rounded-full transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${on ? "bg-ink" : "bg-fg/15"}`}>
      <span className={`absolute top-[3px] h-4 w-4 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,.25)] transition-all ${on ? "start-[19px]" : "start-[3px]"}`} />
    </button>
  );
}

/* why a picture is not taken: another kind of file, or its size */
const pictureProblem = (p: UploadProblem, lang: Lang) => (p === "type" || p === "broken" ? invoiceCopy[lang].badImage : uploadProblemFor(p, imageRules.invoice, lang));

/** The watermark or the stamp: a switch, and while it is on the picture (printed on the store's invoices), its opacity
    and (the stamp) its place */
function ImageBox({ title, choose, on, onToggle, url, onPick, onBusy, opacity, onOpacity, id, c, children }: {
  title: string; choose: string; on: boolean; onToggle: (v: boolean) => void; url: string; onPick: (u: string) => void; onBusy: (busy: boolean) => void; opacity: number; onOpacity: (v: number) => void; id: string; c: (typeof invoiceCopy)[Lang]; children?: React.ReactNode;
}) {
  const { lang } = usePrefs();
  const [problem, setProblem] = useState<UploadProblem | null>(null);
  /* no room for pictures in the store, or none today */
  const [limit, setLimit] = useState<PictureLimit | null>(null);
  /* a PNG or JPG only (the mock-up's words), read and checked from its bytes and drawn again (its hidden data, such as
     GPS, is dropped). Then it is kept on Bastah's server like the store's other pictures (components/media.ts, POST
     /api/media, the logo's limits and checks) and the settings keep its address; when it can't be sent now, Save sends
     it first (components/store/backend.ts), and signed out or in the tour the picture itself is kept. */
  const take = async (f: File) => {
    const picked = await pickPicture(f, imageRules.invoice, 1600, "image/png");
    setProblem("problem" in picked ? picked.problem : null);
    setLimit(null);
    if (!("url" in picked)) return;
    const kept = await keepNewPicture(picked.url, "logo");
    if ("problem" in kept) return void setLimit(kept.problem);
    return () => onPick(kept.url);
  };
  return (
    <div className="grid gap-3 rounded-[14px] bg-soft p-[14px]">
      <div className="flex items-center justify-between gap-2.5">
        <b className="text-[13.5px] font-semibold">{title}</b>
        <Switch on={on} onChange={onToggle} name={title} />
      </div>
      {on && (
        <div className="grid animate-[fadeIn_.25s_ease_both] gap-3">
          <PictureDrop lang={lang} fit="contain" accept="image/png,image/jpeg" value={url} name={choose} label={c.drop} hint={c.dropHint} onFile={take} onBusy={onBusy} onRemove={() => onPick("")} />
          {problem && <p role="alert" className="text-[12px] text-rose-600">{pictureProblem(problem, lang)}</p>}
          {limit && <p role="alert" className="text-[12px] text-rose-600">{pictureLimitWords[lang][limit]}</p>}
          <Slider id={id} text={c.opacity} value={opacity} onChange={onOpacity} onWhite />
          {children}
        </div>
      )}
    </div>
  );
}

/* ---------------- Page ---------------- */

export function Invoices() {
  const { lang } = usePrefs();
  const c = invoiceCopy[lang];
  const o = ordersCopy[lang];

  const [saved, setSaved] = useState<InvoiceSettings>(defaultInvoice);
  const [s, setS] = useState<InvoiceSettings>(defaultInvoice);
  const setup = useKind("setup");
  const store = setup.value.name;
  const kind = useKind("invoice");
  /* the settings are on the form (the ones he saw when he started changing them are `saved`) */
  const [ready, setReady] = useState(false);
  /* the title and store name boxes show the default words until he types in them (the mock-up's boxes start filled) */
  const [typed, setTyped] = useState({ title: false, store: false });
  /* Save shows the settings reaching the server (StatefulButton.tsx) */
  const saving = useSending();
  const [why, say] = useSaid(s);
  /* the watermark or the stamp on its way to the server: Save waits for it */
  const [busy, setBusy] = useState({ watermark: false, stamp: false });
  const uploading = busy.watermark || busy.stamp;
  /* Diwan's switch for the watermark and the stamp (platform setting invoice_marks): off, both boxes are gone */
  const platform = usePublicSettings();
  const marks = platform.invoice_marks.on;
  /* Diwan's switch for invoice emails (platform setting invoice_emails): off, «متى تُرسل الفاتورة» is gone */
  const emails = platform.invoice_emails.on;

  usePageTitle(`${brandName(lang)} | ${c.title}`);

  const dirty = ready && JSON.stringify(s) !== JSON.stringify(saved);
  const dirtyNow = useRef(dirty);
  dirtyNow.current = dirty;
  /* read, or changed elsewhere since: shown, unless he is changing them here */
  useEffect(() => {
    if (kind.state !== "ready" || dirtyNow.current) return;
    setSaved(kind.value);
    setS(kind.value);
    setReady(true);
  }, [kind]);
  /* only while it is on its way: words typed as the button still says "Saved" are asked about */
  useLeaveGuard(dirty, saving.state === "loading");
  const set = <K extends keyof InvoiceSettings>(k: K, v: InvoiceSettings[K]) => setS((x) => ({ ...x, [k]: v }));
  /* the sample's return line says his days */
  const returnDays = useReturnDays();
  /* and names his first products */
  const products = useKind("products").value;
  /* as his customers get it: in the language he chose for it, else his store's */
  const shown = invoiceIn(s, useStoreLanguage());
  const waits = useStoreLanguageWaits() && !s.invoiceLang;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sample = useMemo(() => (ready && !waits ? sampleSheet(shown.invoiceLang) : null), [ready, waits, shown.invoiceLang, returnDays, setup, products]);

  /* only this page can put its settings back: its undo goes when it closes */
  useEffect(() => () => dropUndos("invoices"), []);

  const save = async () => {
    /* nothing changed since the last save, or a picture is still on its way */
    if (!dirty || uploading) return;
    say("");
    /* saved the way it is read back: cleaned, so what he sees is what was kept */
    const [typedNow, was, next] = [s, saved, cleanInvoice(s)];
    const r = await saving.send(() => saveChange("invoice", was, next), (x) => x.result === "ok");
    if (r === undefined) return;
    const now = kindNow("invoice") ?? next;
    if (r.result !== "ok") {
      /* changed elsewhere: what he changed stays, on what is there now, and the next Save goes over it */
      if (r.result === "changed") {
        setSaved(now);
        setS((cur) => onTop("invoice", was, cur, now));
      }
      /* the watermark or the stamp could not go */
      const picture = r.result === "refused" ? r.picture : undefined;
      if (picture === "full" || picture === "day") return say(pictureLimitWords[lang][picture]);
      if (picture && picture !== "refused") return say(pictureProblem(picture, lang));
      return say(notKept[lang][r.result]);
    }
    setSaved(now);
    /* changes typed since stay */
    setS((cur) => (cur === typedNow ? now : cur));
    if (JSON.stringify(was) === JSON.stringify(now)) return;
    /* an Undo puts the settings saved before back, unless they were saved again since */
    offerUndo({
      scope: "invoices",
      label: (l) => undoSaved[l],
      undo: async () => {
        const there = kindNow("invoice");
        if (JSON.stringify(there) !== JSON.stringify(now)) return false;
        const back = undone(await saveChange("invoice", now, was));
        if (back === true) {
          setSaved(was);
          setS((cur) => (JSON.stringify(cur) === JSON.stringify(now) ? was : cur));
          saving.reset();
        }
        return back;
      },
    });
  };

  const reset = () => {
    setS(defaultInvoice);
    setTyped({ title: false, store: false });
  };

  const sendAt = s.sendStatuses[s.sendStatuses.length - 1] ?? "delivered";
  /* the invoice's own words, in its language, never the page's */
  const { thanks: thanksPh, title: titlePh } = invoiceWords[shown.invoiceLang];

  return (
    <div className="dash min-h-screen bg-page">
      <DashboardBar active="orders" subtabs={o.tabs} activeSub={1} />

      <main data-lang-fade className="mx-auto max-w-[1720px] px-5 py-8 md:px-10">
        {/* the page's head: its name, the title with its last words in the brand's script, and Restore defaults */}
        <span className="inline-flex items-center gap-2 rounded-full bg-brand-mist px-[14px] py-[7px] text-[12.5px] font-semibold leading-none text-primary">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" fill="var(--icon-tint)" stroke="none" />
            <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3ZM9 8h6M9 12h6" stroke="var(--icon-line)" />
          </svg>
          {c.eyebrow}
        </span>
        <div className="mb-[22px] mt-[10px] flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[32px] font-bold leading-[1.2] tracking-[-.01em]">
              {c.headTitle}
              <span className={`font-bold text-primary ${lang === "ar" ? "text-[1.12em] [font-family:var(--font-ruqaa),serif]" : "italic [font-family:var(--font-elegant-ar),Georgia,serif]"}`}>{c.headAccent}</span>
            </h1>
            <p className="mt-1.5 max-w-[620px] text-muted">{c.headSub}</p>
          </div>
          <button type="button" onClick={reset} disabled={!ready} className="inline-flex items-center gap-2 rounded-full border border-fg/10 bg-card px-4 py-[9px] text-[13px] font-semibold transition hover:bg-soft disabled:cursor-not-allowed disabled:opacity-45">
            {c.reset}
          </button>
        </div>

        {!ready && kind.state === "failed" && <KindFailed lang={lang} />}
        {!ready && kind.state !== "failed" && (
          <div aria-busy="true">
            <InvoiceShape />
          </div>
        )}
        <div className={`grid grid-cols-12 items-start gap-[18px] ${ready ? "" : "hidden"}`}>
          <div className="col-span-5 grid content-start gap-[18px] max-[1100px]:col-span-12">
            {/* the show/hide options: the box with the order rows first (owner, 9 Dec) */}
            <section className={card}>
              {c.groups.map((g) => (
                <div key={g.title} className={group}>
                  <b className="text-[13.5px] font-semibold">{g.title}</b>
                  {g.rows.map((r) => (
                    <Check key={r.key} checked={s[r.key] as boolean} onChange={(v) => set(r.key, v as never)} text={r.label} sub={r.hint} />
                  ))}
                </div>
              ))}
            </section>

            <section className={card}>
              <h2 className={h2}>{c.shared}</h2>
              {/* one box, «فاتورة» to start with (owner, 9 Dec); left empty, the invoice says «فاتورة» / "Invoice" in its own language */}
              <div>
                <label htmlFor="iv-title" className={label}>{c.invoiceTitle}</label>
                <p className={hint}>{c.invoiceTitleHint}</p>
                <input
                  id="iv-title"
                  value={typed.title ? s.customTitle : s.customTitle || titlePh}
                  onChange={(e) => { setTyped((t) => ({ ...t, title: true })); set("customTitle", e.target.value); }}
                  placeholder={titlePh}
                  maxLength={INVOICE_MAX.title}
                  className={field}
                />
              </div>
              <div>
                <p className={label}>{c.language}</p>
                <Seg label={c.language} value={shown.invoiceLang} options={[["ar", c.langs[0]], ["en", c.langs[1]]]} onChange={(v) => set("invoiceLang", v)} />
              </div>
              {/* off to start with; on opens its box (owner, 9 Dec) */}
              <div className={group}>
                <Check checked={s.taxOn} onChange={(v) => set("taxOn", v)} text={c.taxNumber} sub={c.taxNumberHint} />
                {s.taxOn && (
                  <input dir="ltr" inputMode="numeric" value={s.taxNumber} onChange={(e) => set("taxNumber", taxNumber(e.target.value))} maxLength={INVOICE_MAX.taxNumber} placeholder="-" aria-label={c.taxNumber} className={`${field} mt-2 text-start`} />
                )}
              </div>
              <div className={group}>
                <Check checked={s.logo} onChange={(v) => set("logo", v)} text={c.showLogo} />
                <Check checked={s.thanks} onChange={(v) => set("thanks", v)} text={c.thanks} />
                {/* the note's own words while «ملاحظة شكر» is on (owner, 9 Dec) */}
                {s.thanks && (
                  <div className="mb-2 mt-0.5">
                    <label htmlFor="iv-thx" className={label}>{c.thanksText}</label>
                    <input id="iv-thx" value={s.thanksText} onChange={(e) => set("thanksText", e.target.value.slice(0, INVOICE_MAX.thanks))} maxLength={INVOICE_MAX.thanks} autoComplete="off" placeholder={thanksPh} className={field} />
                    <small className="mt-1.5 flex justify-between gap-2.5 text-[11.5px] text-muted">
                      <span>{c.thanksHint}</span>
                      <span dir="ltr">{s.thanksText.length}/60</span>
                    </small>
                  </div>
                )}
                <Check checked={s.qr} onChange={(v) => set("qr", v)} text={c.qr} sub={c.qrHint} />
              </div>
            </section>

            <section className={card}>
              <h2 className={h2}>{c.design}</h2>
              <Slider id="iv-logoSize" text={c.logoSize} value={s.logoSize} onChange={(v) => set("logoSize", v)} />
              <div>
                <p className={label}>{c.logoPos}</p>
                <PosPicker name={c.logoPos} value={s.logoPos} onChange={(p) => set("logoPos", p)} labels={c.positions} />
              </div>
              <FontBox title={c.primaryFont} bold={s.primaryBold} color={s.primaryColor} onBold={(b) => set("primaryBold", b)} onColor={(x) => set("primaryColor", x)} c={c} />
              <FontBox title={c.secondaryFont} bold={s.secondaryBold} color={s.secondaryColor} onBold={(b) => set("secondaryBold", b)} onColor={(x) => set("secondaryColor", x)} c={c} />
              {marks && (
                <>
                  <ImageBox id="iv-wmOpacity" title={c.watermark} choose={c.chooseWatermark} on={s.watermarkOn} onToggle={(v) => set("watermarkOn", v)} url={s.watermarkImage} onPick={(u) => set("watermarkImage", u)} onBusy={(b) => setBusy((x) => ({ ...x, watermark: b }))} opacity={s.watermarkOpacity} onOpacity={(v) => set("watermarkOpacity", v)} c={c} />
                  <ImageBox id="iv-stampOpacity" title={c.stamp} choose={c.chooseStamp} on={s.stampOn} onToggle={(v) => set("stampOn", v)} url={s.stampImage} onPick={(u) => set("stampImage", u)} onBusy={(b) => setBusy((x) => ({ ...x, stamp: b }))} opacity={s.stampOpacity} onOpacity={(v) => set("stampOpacity", v)} c={c}>
                    <div>
                      <p className={label}>{c.stampPos}</p>
                      <PosPicker name={c.stampPos} value={s.stampPos} onChange={(p) => set("stampPos", p)} labels={c.positions} />
                    </div>
                  </ImageBox>
                </>
              )}
            </section>

            <section className={card}>
              <h2 className={h2}>{c.issueTitle}</h2>
              <div>
                <label htmlFor="iv-store" className={label}>{c.storeName}</label>
                <p className={hint}>{c.storeNameHint}</p>
                <input
                  id="iv-store"
                  value={typed.store ? s.storeName : s.storeName || store}
                  onChange={(e) => { setTyped((t) => ({ ...t, store: true })); set("storeName", e.target.value); }}
                  placeholder={store || brandName(lang)}
                  maxLength={INVOICE_MAX.store}
                  className={field}
                />
              </div>
              {emails && (
                <div>
                  <p className={label}>{c.sendWhen}</p>
                  <p className={hint}>{c.sendWhenHint}</p>
                  {/* one status: pressing one picks it, pressing the one picked keeps it */}
                  <div role="radiogroup" aria-label={c.pickStatuses} className="flex flex-wrap gap-2">
                    {INVOICE_SEND_AT.map((k: StatusKey) => {
                      const on = sendAt === k;
                      return (
                        <button
                          key={k}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          onClick={() => set("sendStatuses", [k])}
                          className={`inline-flex h-9 items-center gap-[7px] rounded-full border px-[14px] text-[13px] font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${on ? "border-fg bg-fg text-white" : "border-fg/10 text-fg"}`}
                        >
                          <i className={`grid h-4 w-4 place-items-center rounded-full border-[1.5px] transition ${on ? "border-ink bg-ink text-onink" : "border-control text-transparent"}`}>{tick}</i>
                          {o.statuses[k]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              {/* Save closes the page, under the last box */}
              <div className="flex items-center gap-3 pt-1.5">
                {/* always dark, as in the mock-up: with nothing changed it does nothing */}
                <StatefulButton type="button" onClick={() => void save()} state={saving.state} successText={c.saved} className="h-[46px] rounded-full bg-btn-ink px-[26px] text-[13px] font-semibold text-white transition hover:-translate-y-0.5 enabled:hover:bg-btn-ink-hover">
                  {c.save}
                </StatefulButton>
                {why && <p role="alert" className="text-xs font-semibold text-rose-600">{why}</p>}
              </div>
            </section>
          </div>

          <aside className="sticky top-[84px] col-span-7 grid gap-2.5 rounded-[18px] bg-soft p-5 max-[1100px]:static max-[1100px]:col-span-12 max-[620px]:p-[14px]">
            <h2 className="text-[16px] font-bold">{c.preview}</h2>
            <p className="text-[12px] text-muted">{c.sampleNote}</p>
            <div className="max-h-[calc(100vh-190px)] overflow-auto rounded-[18px] bg-[repeating-linear-gradient(135deg,transparent_0_10px,rgb(var(--fg)/0.06)_10px_11px)] p-4 [scrollbar-width:thin] max-[1100px]:max-h-none max-[620px]:p-2">
              {sample && <InvoiceSheet s={shown} data={sample} marks={marks} />}
            </div>
          </aside>
        </div>

        {/* changes not saved yet: a bar at the start side, under the settings (owner, 9 Dec), light Dark like every note at the bottom (.dk-snack, owner 15 Dec) */}
        {dirty && saving.state !== "loading" && (
          <div role="status" className="sticky bottom-[18px] z-20 me-auto mt-[18px] flex w-max max-w-[calc(100%-24px)] animate-[fadeIn_.45s_ease_both] items-center gap-[14px] rounded-full py-2 pe-2 ps-[18px] dk-snack">
            <span className="flex items-center gap-2 text-[13px] font-semibold">
              <span className="h-2 w-2 rounded-full bg-brand shadow-[0_0_0_4px_rgb(var(--brand)/0.3)]" />
              {/* why the last Save was not kept: said here too, as Save may be far above or below */}
              {why || c.unsaved}
            </span>
            <button type="button" onClick={() => void save()} className="h-[38px] rounded-full bg-ink px-5 text-[13px] font-semibold text-onink transition hover:bg-deep">{c.save}</button>
          </div>
        )}
      </main>
    </div>
  );
}
