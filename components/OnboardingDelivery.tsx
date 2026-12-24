"use client";

import { rowIcons, type TwoToneIcon } from "./setupIcons";
import { useContext, useEffect, useState } from "react";
import { content } from "./content";
import { inLang, orderPays, savedCities, type Payment } from "./safeOrder";
import { usePrefs } from "./Prefs";
import { shipCityShown, shipServes, shipWords, storePays, usePublicSettings, useSettingsChecked } from "./platformPublic";
import { CityGone, OwnCities, PaysPicker, payWords } from "./Delivery";
import { SeenShipLogo, SeenShipMark } from "./SeenShip";
import { useChanged, useLeaveGuard } from "./leaveGuard";
import { isJordanMobile, savedMobile, shownMobile } from "./phone";
import { cleanLine, cleanMoney, initialOf, isPickupAddress, visibleLength } from "./safe";
import { ACCOUNT_LIMITS } from "./safeAccount";
import { FileDrop } from "./FileDrop";
import { approvedForPhone, hasUsableProof, MAX_PROOFS, ProofRows, proofsInPlay, ProofsUnread, syncProofPartner, unreadWords, usePartnerProofs } from "./partnerProofs";
import { typedMoney } from "./records";
import { currencyWord } from "./moneyText";
import { bad, card3d, FieldError, focusFirst, icon, Label, PhoneField, PreviewPanel, RequiredNote, SaveButton, type StepProps, StepSave, TwoTone } from "./OnboardingParts";
import { field } from "./dash/looks";

/* The setup's fifth step (Onboarding.tsx): delivery and the ways to pay */

const vanIcon = <svg {...icon}><path d="M2 6h11v10H2zM13 9h5l3 3v4h-8" /><circle cx="7" cy="18" r="2" /><circle cx="17" cy="18" r="2" /></svg>;

/* the shipping step's own-courier card: two people */
const peopleIcon: TwoToneIcon = {
  tint: "M8 13h2a6 6 0 0 1 6 6v1a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-1a6 6 0 0 1 6-6Z",
  line: "M8 13H10C13.3137 13 16 15.6863 16 19V20C16 20.5523 15.5523 21 15 21H3C2.44772 21 2 20.5523 2 20V19C2 15.6863 4.68629 13 8 13ZM9 3C10.6569 3 12 4.34315 12 6C12 7.65685 10.6569 9 9 9C7.34315 9 6 7.65685 6 6C6 4.34315 7.34315 3 9 3ZM16 3C17.6569 3 19 4.34315 19 6C19 7.65685 17.6569 9 16 9M18.3333 13.4713C20.554 14.409 22 16.589 22 19V20C22 20.5523 21.5523 21 21 21",
};

/* ====================================================================
   Step 5: Shipping method (company or person, their number, proof)
   ==================================================================== */

/* His own courier's fee per order: the Delivery page's field and rule (components/Delivery.tsx) */
const feeWords = {
  en: { label: "Delivery fee per order", hint: "What customers pay for delivery. Write 0 if delivery is free.", empty: "Enter the delivery fee. Write 0 if delivery is free.", bad: "Enter an amount from 0 to {max} JOD, with up to 3 decimals." },
  ar: { label: "رسوم التوصيل لكل طلب", hint: "ما يدفعه العميل للتوصيل. اكتب 0 إن كان التوصيل مجانيًا.", empty: "اكتب رسوم التوصيل. اكتب 0 إن كان التوصيل مجانيًا.", bad: "اكتب مبلغًا من 0 إلى {max} د.أ، بثلاث خانات عشرية على الأكثر." },
};

export function ShippingStep({ store, onSave }: StepProps) {
  const { lang } = usePrefs();
  const c = content[lang].onboarding;
  /* Bastah Ship's price, the line under it, pickup cities and points are the ones Bastah's staff set in Diwan */
  const platform = usePublicSettings();
  const s = { ...c.shipping, ...shipWords(platform, lang) };
  /* the server's settings are in: only then is a city missing from the list really gone */
  const checked = useSettingsChecked();

  const saved = store.shipping;
  const [mode, setMode] = useState<"own" | "seen" | null>(saved?.mode ?? null);
  /* customers picking up from his store is a choice on Delivery options only (owner, 15 Dec): kept as saved here */
  const pickup = store.pickup;
  /* the ways to pay he takes: at least one Bastah has on, so customers can place orders (safeOrder orderPays) */
  const [pays, setPays] = useState<Payment[]>(store.pays ?? storePays(platform));
  const paysMissing = () => {
    const bastahOn = storePays(platform);
    return bastahOn.length > 0 && orderPays(bastahOn, pays).length === 0;
  };

  /* Bastah Ship: only needs a pickup place */
  const [city, setCity] = useState(inLang(saved?.city ?? "", { en: content.en.onboarding.shipping.allCities, ar: content.ar.onboarding.shipping.allCities }, lang));
  const [address, setAddress] = useState(saved?.address ?? "");
  /* the page language can arrive after the step is drawn: the city follows it */
  useEffect(() => setCity((old) => inLang(old, { en: content.en.onboarding.shipping.allCities, ar: content.ar.onboarding.shipping.allCities }, lang)), [lang]);

  /* His own shipping way: who delivers, their number, and proof */
  const own = saved?.mode === "own" ? saved : null;
  const [kind, setKind] = useState(own?.kind ?? 0);
  const [name, setName] = useState(own?.name ?? "");
  const [phone, setPhone] = useState(shownMobile(own?.phone ?? ""));
  /* what customers pay for delivery: the same field, limit and saved value as the Delivery page (0 is free) */
  const [fee, setFee] = useState(own?.fee !== undefined ? String(own.fee) : "");
  const [cities, setCities] = useState<string[]>(savedCities(own?.cities)); /* none picked until he picks (owner, 18 Dec 2026) */
  /* after his Save: the saved values, or newer ones with what he changed on top */
  useEffect(() => {
    const s = store.shipping;
    const own = s?.mode === "own" ? s : null;
    setMode(s?.mode ?? null);
    if (store.pays) setPays(store.pays);
    setCity(inLang(s?.city ?? "", { en: content.en.onboarding.shipping.allCities, ar: content.ar.onboarding.shipping.allCities }, lang));
    setAddress(s?.address ?? "");
    if (!own) return;
    setKind(own.kind);
    setName(own.name);
    setPhone(shownMobile(own.phone));
    setFee(own.fee !== undefined ? String(own.fee) : "");
    setCities(savedCities(own.cities));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the language alone is followed below
  }, [store]);
  /* the proofs go to Bastah's server as soon as they are picked (components/partnerProofs.tsx) */
  const { proofs, error, busy, ready: proofsReady, unread: proofsUnread, retry: retryProofs, sends: proofsSent, add: addProofs, remove: removeProof, keep: keepProofs } = usePartnerProofs(own?.proofs ?? [], s, lang);
  const [errors, setErrors] = useState<{ city?: string; address?: string; name?: string; phone?: string; fee?: string; cities?: string; pays?: string; proof?: string }>({});
  const saving = useContext(StepSave);
  const cityEn = inLang(city, { en: content.en.onboarding.shipping.allCities, ar: content.ar.onboarding.shipping.allCities }, "en");
  useLeaveGuard(useChanged([mode, pays, cityEn, address, kind, name, phone, fee, cities]) && saving?.state !== "success");
  /* the proof he was asked for arrived (its upload finished): the red line under the field goes */
  useEffect(() => {
    if (!busy && hasUsableProof(proofs, phone)) setErrors((x) => (x.proof ? { ...x, proof: undefined } : x));
  }, [busy, proofs, phone]);
  /* his files loaded after all: the line that asked him to wait for them goes */
  useEffect(() => {
    if (proofsReady) setErrors((x) => (x.proof === unreadWords[lang].save ? { ...x, proof: undefined } : x));
  }, [proofsReady, lang]);

  /* Images and PDFs only, up to 5 files of 5 MB in play (rejected ones don't count), checked from their bytes. Each one is sent with the partner as typed
     now; saving the step tells the server the final name (syncProofPartner). */
  const paysBox = <PaysPicker lang={lang} id="ob-ship-pays" value={pays} onChange={(v) => { setPays(v); setErrors((x) => ({ ...x, pays: undefined })); }} error={errors.pays} />;

  /* ---------- Step 1: choose how orders are delivered ---------- */
  if (mode === null) {
    return (
      <div className="mt-6">
        <p className="font-bold">{s.modeTitle}</p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <button type="button" onClick={() => setMode("own")} className="flex flex-col items-start gap-4 rounded-2xl border border-fg/15 p-6 text-start transition hover:-translate-y-1 hover:border-primary hover:shadow-lg">
            <span className="grid h-14 w-14 place-items-center rounded-2xl bg-soft text-primary">{vanIcon}</span>
            <span>
              <span className="block text-lg font-bold">{s.modes[0].title}</span>
              <span className="mt-1 block text-sm text-muted">{s.modes[0].desc}</span>
            </span>
          </button>

          <button type="button" onClick={() => setMode("seen")} className="flex flex-col items-start gap-4 rounded-2xl border border-primary/40 bg-primary/5 p-6 text-start transition hover:-translate-y-1 hover:border-primary hover:shadow-lg">
            <SeenShipMark className="h-14 w-14" />
            <span>
              <span className="block text-lg font-bold">{s.modes[1].title}</span>
              <span className="mt-1 block text-sm text-muted">{s.modes[1].desc}</span>
            </span>
            <span className="rounded-full bg-primary/15 px-3 py-1 text-sm font-bold text-primary">
              <span dir="auto">{s.price}{!s.free && ` ${s.perOrder}`}</span>
            </span>
          </button>
        </div>
      </div>
    );
  }

  /* Both delivery choices stay at the top once one is picked, the chosen one marked, so he can switch at any time
     (owner, 12 Dec 2026); side by side, one under the other on a narrow screen */
  const modeCards = (
    <div role="radiogroup" aria-label={s.modeTitle} className="grid gap-3 min-[700px]:grid-cols-2">
      {(["own", "seen"] as const).map((m, i) => {
        const on = mode === m;
        return (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => { setMode(m); setErrors({}); }}
            className={`flex items-center gap-3.5 rounded-2xl border p-4 text-start transition ${on ? "border-primary bg-primary/5" : "border-fg/15 hover:-translate-y-0.5 hover:border-primary hover:shadow-md"}`}
          >
            <TwoTone icon={m === "own" ? peopleIcon : rowIcons[4]} />
            <span className="min-w-0 flex-1">
              <span className="block font-bold">{s.modes[i].title}</span>
              <span className="mt-0.5 block text-xs text-muted">
                {s.modes[i].desc}
                {m === "seen" && <> <b dir="auto" className="font-bold text-primary">{s.price}{!s.free && ` ${s.perOrder}`}</b></>}
              </span>
            </span>
            <span aria-hidden="true" className={`h-5 w-5 shrink-0 rounded-full transition-all ${on ? "border-[6px] border-brand bg-white" : "border-[1.5px] border-fg/25"}`} />
          </button>
        );
      })}
    </div>
  );

  /* ---------- Bastah Ship ---------- */
  if (mode === "seen") {
    const saveSeen = () => {
      /* A courier collects from the address, so Bastah Ship needs both */
      const next: typeof errors = {};
      /* a city Bastah Ship no longer serves is never saved again: he chooses one it serves */
      if (city === "" || !shipServes(platform, city)) next.city = s.errCity;
      if (!isPickupAddress(address)) next.address = s.errAddress;
      if (paysMissing()) next.pays = payWords[lang].none;
      if (next.city || next.address || next.pays) {
        setErrors(next);
        focusFirst([next.pays && "ob-ship-pays", next.city && "ob-ship-city", next.address && "ob-ship-address"].filter(Boolean) as string[]);
        return;
      }
      void onSave({ pickup, pays, shipping: { mode: "seen", kind: 0, name: s.seenName, phone: "", proofs: [], city, address: cleanLine(address, ACCOUNT_LIMITS.address) } });
    };
    return (
      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="space-y-8 lg:order-2">
          {modeCards}
          <RequiredNote text={c.requiredNote} show={!!error || Object.values(errors).some(Boolean)} />
          {paysBox}

          <div className="rounded-2xl border border-primary/30 bg-primary/5 p-5">
            <SeenShipLogo />
            <p className="mt-4 text-3xl font-bold text-primary">
              <span dir="auto">{s.price}</span>{!s.free && <> <span className="text-base font-medium text-muted">{s.perOrder}</span></>}
            </p>
            <p className="mt-1 text-sm text-muted">{s.priceNote}</p>
          </div>

          <div>
            {/* his saved pickup city was taken off Bastah Ship's list in Diwan: kept as saved until he chooses another */}
            {checked && !shipServes(platform, city) && <div className="mb-3"><CityGone text={s.cityGone} city={city} id="ob-ship-city-gone" /></div>}
            <Label title={s.cityLabel} required htmlFor="ob-ship-city" />
            <select
              id="ob-ship-city"
              required
              aria-invalid={!!errors.city}
              aria-describedby={checked && !shipServes(platform, city) ? "ob-ship-city-gone" : undefined}
              value={shipCityShown(platform, city, lang)}
              onChange={(e) => { setCity(e.target.value); if (errors.city) setErrors((x) => ({ ...x, city: undefined })); }}
              className={`${field} h-12 ${errors.city ? bad : ""}`}
            >
              <option value="">{s.cityPh}</option>
              {/* only the cities Bastah Ship serves now */}
              {s.cities.map((name, i) => (
                <option key={i} value={name}>{name}</option>
              ))}
            </select>
            {errors.city && <FieldError id="ob-ship-city-err">{errors.city}</FieldError>}
          </div>

          <div>
            <Label title={s.addressLabel} required htmlFor="ob-ship-address" />
            <input
              id="ob-ship-address"
              required
              aria-invalid={!!errors.address}
              value={address}
              onChange={(e) => { setAddress(e.target.value); if (errors.address) setErrors((x) => ({ ...x, address: undefined })); }}
              placeholder={s.addressPh}
              maxLength={ACCOUNT_LIMITS.address}
              className={`${field} h-12 ${errors.address ? bad : ""}`}
            />
            {errors.address && <FieldError id="ob-ship-address-err">{errors.address}</FieldError>}
          </div>

          <SaveButton onClick={saveSeen}>{c.save}</SaveButton>
        </div>

        <div className="lg:order-1">
          <PreviewPanel hint={s.previewSeen}>
            <div style={{ transformStyle: "preserve-3d" }}>
              <div className={`p-5 ${card3d}`} style={{ transform: "translateZ(15px)", transformStyle: "preserve-3d" }}>
                <div style={{ transform: "translateZ(40px)" }}>
                  <SeenShipLogo />
                </div>
                <p className="mt-5 text-4xl font-bold text-primary" style={{ transform: "translateZ(25px)" }}>
                  <span dir="auto">{s.price}</span>{!s.free && <> <span className="text-base font-medium text-muted">{s.perOrder}</span></>}
                </p>
                <ul className="mt-5 space-y-3">
                  {s.features.map((f) => (
                    <li key={f} className="flex items-center gap-3 text-sm font-medium">
                      <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-ink text-[10px] text-onink">✓</span>
                      {f}
                    </li>
                  ))}
                </ul>
                <div className="mt-5 rounded-xl bg-soft px-4 py-3 text-sm" style={{ transform: "translateZ(30px)" }}>
                  <p className="text-xs text-muted">{s.cityLabel}</p>
                  <p className="mt-0.5 font-semibold">{city ? `${city}${address.trim() ? ` · ${address.trim()}` : ""}` : s.cityPh}</p>
                </div>
              </div>
            </div>
          </PreviewPanel>
        </div>
      </div>
    );
  }

  /* ---------- His own shipping way ---------- */
  const phoneOk = isJordanMobile(phone);
  const shownName = name.trim() || s.previewName;
  /* Wrong number while typing, or a mistake found when he pressed Save */
  const phoneError = errors.phone ?? (phone.trim() !== "" && !phoneOk ? s.phoneInvalid : "");

  /* Who delivers: their name and a working number must be filled */
  const saveOwn = async () => {
    const next: typeof errors = {};
    if (visibleLength(name) < 2) next.name = s.errName;
    if (!phoneOk) next.phone = s.phoneInvalid;
    const amount = cleanMoney(fee, ACCOUNT_LIMITS.shipFee);
    if (fee.trim() === "") next.fee = feeWords[lang].empty;
    else if (amount === "") next.fee = feeWords[lang].bad.replace("{max}", String(ACCOUNT_LIMITS.shipFee));
    if (!savedCities(cities).length) next.cities = lang === "ar" ? "اختر مدينة واحدة على الأقل توصّل إليها." : "Choose at least one city you deliver to.";
    if (paysMissing()) next.pays = payWords[lang].none;
    /* his own courier needs at least one proof sent for it (owner decision 2026-12-04; Bastah Ship needs none): a file
       still on its way, or the server's list not read yet, is waited for rather than counted or refused */
    if (proofsUnread) next.proof = unreadWords[lang].save;
    else if (busy || !proofsReady) next.proof = s.errProofWait;
    else if (!hasUsableProof(proofs, phone)) next.proof = s.errProof;
    setErrors(next);
    const wrong = (["pays", "name", "phone", "fee", "cities", "proof"] as const).filter((k) => next[k]);
    if (wrong.length) {
      focusFirst(wrong.map((k) => `ob-ship-${k}`));
      return;
    }
    /* the Bastah Ship pickup city and address saved before stay with it (only used while Bastah Ship is chosen), so
       switching back to Bastah Ship finds them filled */
    const r = await onSave({ pickup, pays, shipping: { mode: "own", kind, name: cleanLine(name, ACCOUNT_LIMITS.shipName), phone: savedMobile(phone), proofs, city: saved?.city ?? "", address: saved?.address ?? "", fee: Number(amount) || 0, cities: savedCities(cities) } });
    /* the proofs still waiting for a check follow the partner's new name, also when a live store waits for one of them */
    if (r?.result !== "ok" && !(r?.result === "refused" && r.missing)) return;
    keepProofs();
    syncProofPartner(cleanLine(name, ACCOUNT_LIMITS.shipName), kind);
  };

  return (
    <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <div className="space-y-8 lg:order-2">
        {modeCards}
        <RequiredNote text={c.requiredNote} show={Object.values(errors).some(Boolean)} />
        {paysBox}

        <div>
          <Label title={s.label} hint={s.hint} />
          <p className="mb-3 text-sm font-semibold">{s.whoLabel}</p>
          <div role="radiogroup" className="grid grid-cols-2 gap-3">
            {s.kinds.map((k, i) => (
              <button key={k} type="button" role="radio" aria-checked={kind === i} onClick={() => setKind(i)} className={`h-12 rounded-xl border text-sm font-semibold transition ${kind === i ? "border-ink bg-ink text-onink" : "border-fg/15 hover:border-primary/50"}`}>
                {k}
              </button>
            ))}
          </div>
        </div>

        <div>
          <Label title={s.nameLabels[kind]} required htmlFor="ob-ship-name" />
          <input
            id="ob-ship-name"
            required
            aria-invalid={!!errors.name}
            aria-describedby={errors.name ? "ob-ship-name-err" : undefined}
            value={name}
            onChange={(e) => { setName(e.target.value); if (errors.name) setErrors((x) => ({ ...x, name: undefined })); }}
            placeholder={s.namePhs[kind]}
            maxLength={ACCOUNT_LIMITS.shipName}
            className={`${field} h-12 ${errors.name ? bad : ""}`}
          />
          {errors.name && <FieldError id="ob-ship-name-err">{errors.name}</FieldError>}
        </div>

        <div>
          <Label title={s.phoneLabels[kind]} hint={s.phoneHint} required htmlFor="ob-ship-phone" />
          <PhoneField
            id="ob-ship-phone"
            value={phone}
            onChange={(v) => { setPhone(v); if (errors.phone) setErrors((x) => ({ ...x, phone: undefined })); }}
            placeholder={c.service.phonePh}
            label={s.phoneLabels[kind]}
            invalid={!!phoneError}
          />
          {phoneError && <FieldError id="ob-ship-phone-err">{phoneError}</FieldError>}
        </div>

        <div>
          <Label title={feeWords[lang].label} hint={feeWords[lang].hint} required htmlFor="ob-ship-fee" />
          <div className="relative max-w-[14rem]">
            <span className="pointer-events-none absolute end-4 top-1/2 -translate-y-1/2 text-xs font-bold text-muted">{currencyWord(lang)}</span>
            <input
              id="ob-ship-fee"
              dir="ltr"
              required
              inputMode="decimal"
              aria-invalid={!!errors.fee}
              aria-describedby={errors.fee ? "ob-ship-fee-err" : undefined}
              value={fee}
              onChange={(e) => { setFee(typedMoney(e.target.value, 3)); if (errors.fee) setErrors((x) => ({ ...x, fee: undefined })); }}
              placeholder="0"
              className={`${field} h-12 ps-14 text-start ${errors.fee ? bad : ""}`}
            />
          </div>
          {errors.fee && <FieldError id="ob-ship-fee-err">{errors.fee}</FieldError>}
        </div>

        <OwnCities lang={lang} id="ob-ship-cities" value={cities} onChange={(v) => { setCities(v); if (errors.cities) setErrors((x) => ({ ...x, cities: undefined })); }} error={errors.cities} />

        <div>
          <Label title={s.proofLabel} hint={s.proofHint} required htmlFor="ob-ship-proof" />
          {/* what counts as proof, by example: the papers Bastah's team approve (owner decision 2026-12-04) */}
          <p className="-mt-2 mb-3 text-sm text-muted">{s.proofExample}</p>
          {/* the step can't be finished without a proof sent (owner decision 2026-12-04), but his own shipping is offered to
              customers only once Bastah's team approved one for this courier (server/courierProof.ts, by its phone as typed
              here): said here as on the Delivery page, so he doesn't go live thinking customers can order delivery (BUILD-024) */}
          {proofsSent && proofsReady && !proofs.some((f) => approvedForPhone(f, phone)) && (
            <p role="status" className="mb-3 rounded-xl bg-amber-500/15 px-4 py-2.5 text-sm font-medium text-amber-900">{s.deliveryWaits}</p>
          )}
          <FileDrop
            lang={lang}
            multiple
            accept="image/png,image/jpeg,image/webp,application/pdf"
            buttonId="ob-ship-proof"
            invalid={!!errors.proof}
            describedBy={errors.proof ? "ob-ship-proof-err" : undefined}
            busy={busy}
            busyLabel={s.proofSending}
            disabled={!proofsReady || proofsInPlay(proofs) >= MAX_PROOFS}
            label={s.proofAdd}
            note={proofsReady && <span dir="ltr">{proofsInPlay(proofs)}/{MAX_PROOFS}</span>}
            onFiles={(picked) => void addProofs(picked, { name: cleanLine(name, ACCOUNT_LIMITS.shipName), kind, phone })}
          />
          {errors.proof && <FieldError id="ob-ship-proof-err">{errors.proof}</FieldError>}
          <p className="mt-2 text-xs text-muted">{s.proofLimit}</p>
          {proofsUnread && <ProofsUnread lang={lang} onRetry={retryProofs} />}
          {error && <p role="alert" className="mt-1 text-xs text-rose-600">{error}</p>}

          <ProofRows proofs={proofs} s={s} phone={phone} onRemove={(f) => void removeProof(f)} />
          {proofsSent && <p className="mt-3 text-xs text-muted">{s.serverNote}</p>}
        </div>

        <SaveButton onClick={saveOwn}>{c.save}</SaveButton>
      </div>

      {/* Partner card */}
      <div className="lg:order-1">
        <PreviewPanel hint={s.previewHint}>
          <div style={{ transformStyle: "preserve-3d" }}>
            <div className={`p-5 ${card3d}`} style={{ transform: "translateZ(15px)", transformStyle: "preserve-3d" }}>
              <div className="flex items-center gap-4" style={{ transformStyle: "preserve-3d" }}>
                <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-ink text-2xl font-bold text-onink shadow-xl" style={{ transform: "translateZ(45px)" }}>
                  {initialOf(name) || vanIcon}
                </span>
                <div className="min-w-0">
                  <span className="inline-block rounded-full bg-soft px-3 py-0.5 text-[11px] font-bold text-primary">{s.kinds[kind]}</span>
                  <p className="mt-1 truncate text-lg font-bold">{shownName}</p>
                  <p dir="ltr" className="truncate text-start text-sm text-muted">{phone.trim() ? `+962 ${phone.trim()}` : "+962 7X XXX XXXX"}</p>
                </div>
              </div>

              <div className="mt-5 rounded-xl bg-soft p-3" style={{ transform: "translateZ(30px)" }}>
                <p className={`flex items-center gap-2 text-sm font-semibold ${proofs.length ? "" : "text-muted"}`}>
                  <span className={`grid h-5 w-5 place-items-center rounded-full text-[10px] ${proofs.length ? "bg-ink text-onink" : "border border-control"}`}>{proofs.length ? "✓" : ""}</span>
                  {proofs.length ? s.proofAttached : s.noProof}
                  {proofs.length > 0 && <span dir="ltr" className="ms-auto text-xs text-muted">{proofs.length}</span>}
                </p>
                {proofs.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {proofs.map((f) =>
                      f.url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img key={f.id} src={f.url} alt="" className="h-12 w-12 rounded-lg object-cover shadow-md" />
                      ) : (
                        <span key={f.id} className="grid h-12 w-12 place-items-center rounded-lg bg-card text-[10px] font-bold text-rose-600 shadow-md">PDF</span>
                      ),
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </PreviewPanel>
      </div>
    </div>
  );
}
