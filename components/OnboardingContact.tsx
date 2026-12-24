"use client";

import { pageTab } from "./pageStorage";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { content } from "./content";
import { usePrefs } from "./Prefs";
import { useKind } from "./store/memory";
import { useLeaveGuard } from "./leaveGuard";
import { isJordanNumber, jordanNumber, numberError, shownMobile } from "./phone";
import { savedPhone } from "./safeAccount";
import { loadConfig, storeIsLive } from "./storefront/storage";
import { useStoreLanguage } from "./storefront/storeLanguageNow";
import { StorefrontTheme } from "./storefront/StorefrontTheme";
import { card3d, FieldError, focusFirst, Label, PhoneField, PreviewPanel, SaveButton, type StepProps, StepSave } from "./OnboardingParts";

/* The setup's second step (Onboarding.tsx): how customers reach the store */

/* the width the store is drawn at for the footer preview, then scaled down into the preview's frame */
const FOOTER_WIDTH = 600;

/** His store's footer as customers will see it: the storefront itself (StorefrontTheme, his saved design or Bastah's
    default), only its bottom shown, scaled to the frame. The WhatsApp and call numbers are the ones typed in this step. */
function FooterPreview({ name, lang, description, color, whatsapp, phone }: { name: string; /* the language the store is drawn in */ lang: "ar" | "en"; description: string; color: string; whatsapp: string; phone: string }) {
  const box = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  /* the footer's height in the drawn store (unscaled): from its top to the store's end */
  const [tall, setTall] = useState(320);
  const design = useKind("design").value.config;
  const config = useMemo(() => {
    const cfg = loadConfig();
    return { ...cfg, footer: { ...cfg.footer, showContact: true, whatsapp: whatsapp ? `+962 ${whatsapp}` : "" } };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [whatsapp, design]);
  const shown = useMemo(() => ({ name, description, color, phone }), [name, description, color, phone]);
  useEffect(() => {
    page.current?.setAttribute("inert", "");
    const el = box.current;
    const inner = page.current;
    if (!el || !inner) return;
    const measure = () => {
      setScale(el.clientWidth / FOOTER_WIDTH);
      const footer = inner.querySelector<HTMLElement>('[data-sf="footer"]');
      if (!footer) return;
      /* offsets, not on-screen boxes: the preview's tilt and scale don't change them */
      let top = 0;
      for (let n: HTMLElement | null = footer; n && n !== inner; n = n.offsetParent as HTMLElement | null) top += n.offsetTop;
      setTall(Math.max(120, inner.offsetHeight - top));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    ro.observe(inner);
    measure();
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={box} aria-hidden className="pointer-events-none relative overflow-hidden rounded-b-2xl" style={{ height: Math.round(tall * scale) }}>
      {/* the store's top bar stays at the store's top (it is sticky in the store, and here it came down over the footer) */}
      <div ref={page} className="absolute bottom-0 left-0 [&_header]:!static" style={{ width: FOOTER_WIDTH, transform: `scale(${scale})`, transformOrigin: "bottom left", position: "absolute" }}>
        <div className="relative">
          <StorefrontTheme config={config} device="desktop" interactive={false} store={shown} onlyLang={lang} />
        </div>
      </div>
    </div>
  );
}

/* ====================================================================
   Step 2: Customer service number
   ==================================================================== */

export function ServiceStep({ store, onSave }: StepProps) {
  const { lang } = usePrefs();
  const c = content[lang].onboarding;
  const sv = c.service;
  /* the footer preview shows the store in its language (a store in one language: that one; components/storeEnglish.ts) */
  const storeLang = useStoreLanguage();
  const footLang = storeLang === "both" ? lang : storeLang;

  /* The number he signed up with, if he created an account in this session. */
  const [account, setAccount] = useState("");
  const [tried, setTried] = useState(false);
  /* A box's "not a valid number" note waits until he leaves the box (or presses save), not while he types */
  const [waLeft, setWaLeft] = useState(false);
  const [callLeft, setCallLeft] = useState(false);
  /* WhatsApp (required): the account's number by default, or another one */
  const [useAccount, setUseAccount] = useState(true);
  const [waField, setWaField] = useState("");
  /* Phone for calls (optional): the WhatsApp number by default, another one, or none (left empty) */
  const [callSame, setCallSame] = useState(true);
  const [callField, setCallField] = useState("");
  /* the choices as the step opened with them */
  const [opened, setOpened] = useState("");
  const saving = useContext(StepSave);
  useLeaveGuard(saving?.state !== "success" && opened !== "" && JSON.stringify([useAccount, waField, callSame, callField]) !== opened);

  useEffect(() => {
    let registered = "";
    try {
      registered = shownMobile(pageTab.getItem("seen-account-phone") ?? "");
    } catch {
      /* ignore */
    }
    setAccount(registered);
    if (store.whatsapp === null) {
      /* never answered: WhatsApp starts from the account's number (or the phone an older setup saved), calls on the same number */
      setUseAccount(registered !== "");
      setWaField(registered ? "" : shownMobile(store.phone));
      setCallSame(true);
      setCallField("");
      setOpened((o) => o || JSON.stringify([registered !== "", registered ? "" : shownMobile(store.phone), true, ""]));
      return;
    }
    /* reopening a saved step: show what he chose, here or in the designer (which takes a landline too) */
    const w = jordanNumber(store.whatsapp);
    const p = jordanNumber(store.phone);
    const same = registered !== "" && w === registered;
    setUseAccount(same);
    setWaField(same ? "" : w);
    setCallSame(p !== "" && p === w);
    setCallField(p !== "" && p !== w ? p : "");
    setOpened((o) => o || JSON.stringify([same, same ? "" : w, p !== "" && p === w, p !== "" && p !== w ? p : ""]));
  }, [store.phone, store.whatsapp]);

  const hasAccount = account !== "";
  const usingAccount = hasAccount && useAccount;
  /* At least one way to reach him: WhatsApp (filled in by default), a phone for calls, or both */
  const waNumber = usingAccount ? account : waField.trim();
  const waOk = isJordanNumber(waNumber);
  const waError = !usingAccount && waField.trim() !== "" && !isJordanNumber(waField);
  /* "Same number as WhatsApp" only makes sense while there is a WhatsApp number; otherwise the phone field shows */
  const callOwn = !callSame || !waOk;
  const callNumber = callOwn ? callField.trim() : waNumber;
  const callBad = callOwn && callField.trim() !== "" && !isJordanNumber(callField);
  const none = !waOk && !isJordanNumber(callNumber);
  /* "Add at least one" only while both boxes are empty (the registered number counts as filled) */
  const noneShown = none && !waError && !callBad;
  const noneError = tried && noneShown;
  const waErrorShown = waError && (waLeft || tried);
  const callBadShown = callBad && (callLeft || tried);

  const save = () => {
    if (waError || callBad || none) {
      setTried(true);
      focusFirst([...(waError || (none && !usingAccount) ? ["ob-service-wa"] : []), ...(callBad || none ? ["ob-service-phone"] : [])]);
      return;
    }
    const whatsapp = waOk ? savedPhone(waNumber) : "";
    /* A store that is already open shows the design's own WhatsApp, so it changes there too */
    void onSave({ whatsapp, phone: isJordanNumber(callNumber) ? savedPhone(callNumber) : "" }, storeIsLive() ? [{ op: "whatsapp", kind: "design", id: "main" }] : []);
  };

  const box = "mt-0.5 h-5 w-5 shrink-0 accent-[rgb(var(--primary))]";

  return (
    <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <div className="space-y-6 lg:order-2">
        {/* One of the two is needed; WhatsApp is the one filled in by default */}
        {noneShown && <p className={`!mt-4 rounded-xl px-3 py-2 text-sm ${noneError ? "bg-rose-500/10 font-semibold text-rose-600" : "bg-primary/10 text-primary"}`} role={noneError ? "alert" : undefined}>{sv.oneNeeded}</p>}

        {/* WhatsApp */}
        <div>
          <Label title={sv.waLabel} hint={sv.waHint} htmlFor={usingAccount ? undefined : "ob-service-wa"} />

          {hasAccount && (
            <label className="flex cursor-pointer items-start gap-3 text-sm">
              <input type="checkbox" checked={useAccount} onChange={(e) => setUseAccount(e.target.checked)} className={box} />
              <span>
                {sv.useSame} <span dir="ltr" className="font-bold">(+962 {account})</span>
                <span className="ms-2 inline-block rounded-full bg-primary/15 px-2.5 py-0.5 align-middle text-[11px] font-bold text-primary">{sv.registered}</span>
              </span>
            </label>
          )}

          {/* Another number: shown when "same number" is off, or when there is no account number */}
          {!usingAccount && (
            <div className={hasAccount ? "mt-5" : ""}>
              {hasAccount && <p className="mb-2 text-sm font-semibold">{sv.waOther}</p>}
              <PhoneField id="ob-service-wa" value={waField} onChange={(v) => { setWaField(v); setTried(false); setWaLeft(false); }} onBlur={() => setWaLeft(true)} placeholder={sv.phonePh} label={sv.waOther} invalid={waErrorShown || noneError} />
              {waErrorShown ? <FieldError id="ob-service-wa-err">{numberError[lang]}</FieldError> : waField.trim() === "" ? <p className="mt-2 text-xs text-muted">{sv.waEmpty}</p> : null}
            </div>
          )}
        </div>

        {/* Phone for calls */}
        <div>
          <Label title={sv.callLabel} hint={sv.callHint} htmlFor={callOwn ? "ob-service-phone" : "ob-service-call-same"} />
          {waOk && (
            <label className="flex cursor-pointer items-start gap-3 text-sm">
              <input id="ob-service-call-same" type="checkbox" checked={callSame} onChange={(e) => setCallSame(e.target.checked)} className={box} />
              <span>{sv.callSame}</span>
            </label>
          )}
          {callOwn && (
            <div className={waOk ? "mt-4" : ""}>
              <PhoneField id="ob-service-phone" value={callField} onChange={(v) => { setCallField(v); setTried(false); setCallLeft(false); }} onBlur={() => setCallLeft(true)} placeholder={sv.phonePh} label={sv.callOther} invalid={callBadShown || noneError} />
              {callBadShown ? <FieldError id="ob-service-phone-err">{numberError[lang]}</FieldError> : waOk && callField.trim() === "" ? <p className="mt-2 text-xs text-muted">{sv.callEmpty}</p> : null}
            </div>
          )}
        </div>

        <SaveButton onClick={save}>{c.save}</SaveButton>
      </div>

      <div className="lg:order-1">
        <PreviewPanel>
          {/* his store's real footer (the storefront's own), with the numbers as typed, his name and his color */}
          <div style={{ transformStyle: "preserve-3d" }}>
            <div className={`overflow-hidden ${card3d}`} style={{ transform: "translateZ(15px)" }}>
              <div className="flex items-center gap-1.5 px-4 py-3">
                <i className="h-2.5 w-2.5 rounded-full bg-rose-300" />
                <i className="h-2.5 w-2.5 rounded-full bg-amber-300" />
                <i className="h-2.5 w-2.5 rounded-full bg-emerald-300" />
              </div>
              <FooterPreview name={store.name} lang={footLang} description={footLang === "en" ? store.descriptionEn : store.description} color={store.color} whatsapp={waOk ? waNumber : ""} phone={isJordanNumber(callNumber) ? callNumber : ""} />
            </div>
          </div>
        </PreviewPanel>
      </div>
    </div>
  );
}
