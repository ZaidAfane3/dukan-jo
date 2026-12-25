"use client";

import { useContext, useEffect, useRef, useState } from "react";
import { content } from "./content";
import { usePrefs } from "./Prefs";
import { usePublicSettings } from "./platformPublic";
import { useChanged, useLeaveGuard } from "./leaveGuard";
import { cleanFileName, cleanLine, cleanLines, imageRules, normalizeHex, uploadProblemFor, visibleLength, type UploadProblem } from "./safe";
import { ACCOUNT_LIMITS } from "./safeAccount";
import { pickPicture, pictureWaitWords, toSavedLogo } from "./designer/image";
import { ImageCropper } from "./ImageCropper";
import { keepNewPicture } from "./media";
import { pictureLimitWords, type PictureLimit } from "./mediaRules";
import { PictureDrop } from "./FileDrop";
import { MissingNote, missingCopy } from "./MissingWords";
import { myDesignLanguage, useStoreLanguage } from "./storefront/storeLanguageNow";
import type { DesignOp } from "./store/design";
import { formLangs, STORE_LANGUAGE_WORDS, STORE_LANGUAGES, type StoreLanguage } from "./storeEnglish";
import { EnglishNotice } from "./designer/EnglishNotice";
import { dropUndos, offerUndo } from "./undo";
import { bad, card3d, FieldError, focusFirst, Label, type LogoFile, PreviewPanel, RequiredNote, SaveButton, type StepProps, StepSave } from "./OnboardingParts";
import { field } from "./dash/looks";

/* The setup's first step (Onboarding.tsx): the store's name, description, logo, colour and language */

const MAX_DESCRIPTION = ACCOUNT_LIMITS.description;
/* Merchant colour choices, owner 16 Dec 2026: a fresh set with none of the old Dukkan orange, espresso browns or
   mint/teal. Bastah's Lavender first, then Dark, Cobalt, Raspberry, Sunflower, Emerald, Sky and Forest. Each one reads
   with white or Dark words (onColor in components/storefront/parts.tsx): the dark ones carry white (4.5:1 or more), the
   light ones Dark. A store colour is saved as a hex code, so these stay hex. */
const SWATCHES = ["#ae72ff", "#1f0433", "#2f54c8", "#b0265e", "#f5c842", "#9eec98"];

function toRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** White or near-black text, whichever is easier to read on this color. */
function textOn(hex: string): string {
  const [r, g, b] = toRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? "rgb(var(--dark))" : "#ffffff";
}

/** The most colorful tone in an image (ignores near-white and transparent pixels). */
function colorFromImage(url: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const size = 32;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) return resolve(null);
      ctx.drawImage(img, 0, 0, size, size);
      const data = ctx.getImageData(0, 0, size, size).data;
      let r = 0, g = 0, b = 0, weight = 0;
      for (let i = 0; i < data.length; i += 4) {
        const [R, G, B, A] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
        if (A < 200) continue;
        const max = Math.max(R, G, B);
        const min = Math.min(R, G, B);
        if (max > 235 && min > 235) continue;
        const w = 1 + (max - min) / 24; /* favor saturated pixels */
        r += R * w;
        g += G * w;
        b += B * w;
        weight += w;
      }
      if (!weight) return resolve(null);
      resolve("#" + [r, g, b].map((v) => Math.round(v / weight).toString(16).padStart(2, "0")).join(""));
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function formatSize(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/* ====================================================================
   Step 1: Store identity
   ==================================================================== */

export function IdentityStep({ store, onSave }: StepProps) {
  const { lang } = usePrefs();
  const c = content[lang].onboarding;
  const saving = useContext(StepSave);

  const [name, setName] = useState(store.name);
  /* «لغة المتجر» / "Store language" (components/storeEnglish.ts): as his store's design has it (a new store: Arabic), until he
     picks another here; saved into the design with the step. Asked only while Diwan's store_english switch is on (off
     there, every store is in both languages and every box below asks both). */
  const languageAsked = usePublicSettings().store_english.on;
  const savedLanguage = useStoreLanguage();
  const [pickedLanguage, setPickedLanguage] = useState<StoreLanguage | null>(null);
  const storeLang = pickedLanguage ?? savedLanguage;
  const [bothNotice, setBothNotice] = useState(false);
  const lw = STORE_LANGUAGE_WORDS[lang];
  /* each language its own text: writing the English one never replaces the Arabic one. The boxes ask the store's languages
     only (the Arabic box for an Arabic store, the English one for an English store, both for both) */
  const [descriptions, setDescriptions] = useState({ ar: store.description, en: store.descriptionEn });
  const descLangs = formLangs(storeLang, lang);
  /* the preview shows the description customers read first: the dashboard's language when the store has it */
  const description = descriptions[descLangs.includes(lang) ? lang : descLangs[0]];
  const [logo, setLogo] = useState<LogoFile | null>(store.logo);
  /* a chosen logo waiting to be cropped, and why the last file was refused */
  const [logoPending, setLogoPending] = useState<{ url: string; name: string } | null>(null);
  /* the logo as it is being cropped, shown in the preview avatar right away */
  const [logoLive, setLogoLive] = useState<string | null>(null);
  const [logoProblem, setLogoProblem] = useState<UploadProblem | null>(null);
  const [logoLimit, setLogoLimit] = useState<PictureLimit | null>(null);
  /* a logo still being read: Save waits for it (it would go without it) */
  const [logoReading, setLogoReading] = useState(false);
  const [logoWait, setLogoWait] = useState(false);
  const [logoColor, setLogoColor] = useState<string | null>(null);
  const [color, setColor] = useState(store.color);
  const [hex, setHex] = useState(store.color.toUpperCase());
  const [nameError, setNameError] = useState("");
  const changed = useChanged([name, descriptions, logo?.url ?? "", hex]);
  useLeaveGuard(saving?.state !== "success" && (changed || (pickedLanguage !== null && pickedLanguage !== savedLanguage)));
  const created = useRef<string[]>([]);
  const savedUrl = useRef<string | null>(store.logo?.url ?? null);
  /* the logo as it is now, for the Undo after "Remove" (it is put back only while no other logo was picked) */
  const logoNow = useRef(logo);
  useEffect(() => {
    logoNow.current = logo;
  }, [logo]);

  /* after his Save: the saved values, or newer ones with what he changed on top */
  useEffect(() => {
    setName(store.name);
    setDescriptions({ ar: store.description, en: store.descriptionEn });
    setLogo(store.logo);
    setColor(store.color);
    setHex(store.color.toUpperCase());
  }, [store]);
  /* Free preview URLs that were never saved when the step closes (its undo goes first: it needs them) */
  useEffect(() => {
    const urls = created.current;
    return () => {
      dropUndos("setup-logo");
      urls.forEach((u) => u !== savedUrl.current && URL.revokeObjectURL(u));
    };
  }, []);
  const removeLogo = () => {
    const was = logoNow.current;
    if (!was) return;
    logoNow.current = null;
    setLogo(null);
    setLogoProblem(null);
    setLogoLimit(null);
    offerUndo({
      scope: "setup-logo",
      label: (l) => (l === "ar" ? "أُزيل الشعار" : "Logo removed"),
      undo: () => {
        if (logoNow.current) return false;
        logoNow.current = was;
        setLogo(was);
      },
    });
  };

  /* Read the logo's main color so it can be offered as a swatch. Local only. */
  useEffect(() => {
    let cancelled = false;
    setLogoColor(null);
    if (logo) colorFromImage(logo.url).then((found) => !cancelled && setLogoColor(found));
    return () => {
      cancelled = true;
    };
  }, [logo]);

  const apply = (value: string) => {
    const ok = normalizeHex(value);
    if (ok) {
      setColor(ok);
      setHex(ok.toUpperCase());
    }
  };

  const onHexChange = (value: string) => {
    setHex(value);
    const ok = normalizeHex(value);
    if (ok) setColor(ok);
  };

  const hexInvalid = hex.trim() !== "" && !normalizeHex(hex);

  /* the cut logo is sent at once; with no room for pictures (or none today) the one before stays, and he is told */
  const useCut = async (url: string, name: string) => {
    const was = logoNow.current;
    const cut = { url, name, size: formatSize(Math.round((url.length * 3) / 4)) };
    setLogoLimit(null);
    setLogo(cut);
    setLogoPending(null);
    setLogoLive(null);
    const r = await keepNewPicture(url, "logo");
    if (!("problem" in r)) return;
    setLogoLimit(r.problem);
    setLogo((cur) => (cur === cut ? was : cur));
  };

  /* reads the chosen logo; what it gives back opens the cropper */
  const takeLogo = async (file: File) => {
    const picked = await pickPicture(file, imageRules.logo, 1024, "image/png");
    setLogoProblem("problem" in picked ? picked.problem : null);
    setLogoLimit(null);
    if (!("url" in picked)) return;
    return () => setLogoPending({ url: picked.url, name: cleanFileName(file.name) });
  };

  const ink = textOn(color);
  const swatches = logoColor ? [logoColor, ...SWATCHES] : SWATCHES;

  return (
    <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <div className="space-y-8 lg:order-2">
        <RequiredNote text={c.requiredNote} show={!!nameError} />
        {languageAsked && (
          <div className="!mt-4">
            <Label title={lw.label} hint={lw.hint} htmlFor="ob-store-lang" />
            <select
              id="ob-store-lang"
              value={storeLang}
              onChange={(e) => {
                const l = e.target.value as StoreLanguage;
                setPickedLanguage(l);
                if (l === "both") setBothNotice(true);
              }}
              className={`${field} h-12`}
            >
              {STORE_LANGUAGES.map((l) => (
                <option key={l} value={l}>{lw.options[l]}</option>
              ))}
            </select>
            {bothNotice && <EnglishNotice lang={lang} onClose={() => setBothNotice(false)} />}
          </div>
        )}
        <div className="!mt-4">
          <Label title={c.nameLabel} required htmlFor="ob-name" />
          <input
            id="ob-name"
            required
            aria-invalid={!!nameError}
            aria-describedby={nameError ? "ob-name-err" : undefined}
            value={name}
            onChange={(e) => { setName(e.target.value); if (nameError) setNameError(""); }}
            placeholder={c.namePh}
            maxLength={ACCOUNT_LIMITS.storeName}
            className={`${field} h-12 ${nameError ? bad : ""}`}
          />
          {nameError && <FieldError id="ob-name-err">{nameError}</FieldError>}
        </div>

        <div>
          <Label title={c.descLabel} hint={c.descHint} optional={c.optional} htmlFor={`ob-desc-${descLangs[0]}`} />
          <div className="space-y-4">
            {descLangs.map((l) => (
              <div key={l}>
                {/* two boxes: each says its language */}
                {descLangs.length > 1 && <label htmlFor={`ob-desc-${l}`} className="mb-1.5 block text-xs font-semibold text-muted">{lw.options[l]}</label>}
                <textarea
                  id={`ob-desc-${l}`}
                  dir={l === "ar" ? "rtl" : "ltr"}
                  lang={l}
                  value={descriptions[l]}
                  onChange={(e) => { const v = e.target.value.slice(0, MAX_DESCRIPTION); setDescriptions((d) => ({ ...d, [l]: v })); }}
                  placeholder={content[l].onboarding.descPh}
                  rows={4}
                  className={`${field} resize-none py-3`}
                />
                <p dir="ltr" className="mt-2 text-xs text-muted">{descriptions[l].length}/{MAX_DESCRIPTION}</p>
              </div>
            ))}
            {/* two boxes and one is empty: what visitors in that language see */}
            {descLangs.length > 1 && !descriptions.ar.trim() !== !descriptions.en.trim() && (
              <MissingNote>{missingCopy[lang].description(descriptions.ar.trim() ? "en" : "ar")}</MissingNote>
            )}
          </div>
        </div>

        <div>
          <Label title={c.logoLabel} hint={c.logoHint} optional={c.optional} />
          {logoPending ? (
            <ImageCropper lang={lang} src={logoPending.url} out={256} onLive={setLogoLive} onCancel={() => { setLogoPending(null); setLogoLive(null); }} onDone={(url) => void useCut(url, logoPending.name)} />
          ) : (
            <PictureDrop lang={lang} fit="contain" accept="image/png,image/jpeg,image/webp,image/svg+xml" value={logo?.url} name={logo?.name} label={c.logoUpload} onFile={takeLogo} onRemove={removeLogo} onBusy={(b) => { setLogoReading(b); setLogoWait(false); }} />
          )}
          {/* the real reason, with the logo box's own kinds and limits */}
          {logoProblem && <p role="alert" className="mt-2 text-xs text-rose-600">{uploadProblemFor(logoProblem, imageRules.logo, lang)}</p>}
          {logoLimit && <p role="alert" className="mt-2 text-xs text-rose-600">{pictureLimitWords[lang][logoLimit]}</p>}
          {logoWait && <p role="alert" className="mt-2 text-xs text-rose-600">{pictureWaitWords[lang]}</p>}
        </div>

        <div>
          <Label title={c.colorLabel} hint={c.colorHint} optional={c.optional} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            {swatches.map((s, i) => {
              const fromLogo = logoColor !== null && i === 0;
              return (
                <button
                  key={`${s}-${i}`}
                  type="button"
                  onClick={() => apply(s)}
                  aria-label={fromLogo ? c.fromLogo : s}
                  title={fromLogo ? c.fromLogo : s}
                  aria-pressed={color === s.toLowerCase()}
                  className={`grid h-10 w-10 place-items-center rounded-full transition hover:scale-110 ${color === s.toLowerCase() ? "ring-2 ring-fg ring-offset-2 ring-offset-card" : ""} ${fromLogo ? "outline outline-2 outline-offset-2 outline-dashed outline-primary/60" : ""}`}
                  style={{ backgroundColor: s }}
                >
                  {/* The chosen color carries a tick, so it reads as picked */}
                  {color === s.toLowerCase() && (
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke={textOn(s.toLowerCase())} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="m5 12 5 5 9-10" />
                    </svg>
                  )}
                </button>
              );
            })}
          </div>
          {logoColor && <p className="mt-2 text-xs text-muted">{c.fromLogo}</p>}

          {/* Exact color: one big hex field, with the color dot inside it (click the dot for the picker) */}
          <div dir="ltr" className="relative mt-4 max-w-xs">
            <input
              value={hex}
              onChange={(e) => onHexChange(e.target.value)}
              onBlur={() => !hexInvalid && apply(hex || color)}
              maxLength={7}
              spellCheck={false}
              aria-label={c.hexLabel}
              aria-invalid={hexInvalid}
              placeholder="#ae72ff"
              className={`${field} h-11 pe-14 text-sm font-semibold uppercase ${hexInvalid ? "!border-rose-500 !ring-rose-500/25" : ""}`}
            />
            <label className="absolute end-3 top-1/2 h-6 w-6 -translate-y-1/2 cursor-pointer overflow-hidden rounded-full border border-control shadow-sm transition hover:scale-110" title={c.pickColor}>
              <span className="absolute inset-0 transition-colors duration-300" style={{ backgroundColor: color }} />
              <input type="color" value={color} onChange={(e) => apply(e.target.value)} aria-label={c.pickColor} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
            </label>
          </div>
          <p className={`mt-2 text-xs ${hexInvalid ? "text-rose-600" : "text-muted"}`}>{hexInvalid ? c.hexInvalid : c.hexHint}</p>
        </div>

        <SaveButton
          onClick={async () => {
            /* The store name is the one thing he must fill here */
            if (visibleLength(name) < 2) {
              setNameError(c.errName);
              focusFirst(["ob-name"]);
              return;
            }
            if (logoReading) return setLogoWait(true);
            /* a logo still in the cropper counts as it looks there now: no need to press Done first */
            const kept = logoPending ? (() => { const url = logoLive ?? logoPending.url; return { url, name: logoPending.name, size: formatSize(Math.round((url.length * 3) / 4)) }; })() : logo;
            if (logoPending) { setLogo(kept); setLogoPending(null); setLogoLive(null); }
            savedUrl.current = kept?.url ?? null;
            /* a signed-in store keeps the logo on Bastah's server and saves its address (components/media.ts): the
               button turns while it goes */
            saving?.start();
            let logoData = "";
            try {
              /* the logo he already had stays as it is saved */
              const same = !!kept && kept.url === store.logo?.url && !!store.logoData;
              const r = !kept || same ? { url: same ? store.logoData : "" } : await keepNewPicture(await toSavedLogo(kept.url), "logo");
              if ("problem" in r) {
                /* no room for it: the one before is back, he is told, and Save again keeps the rest */
                setLogoLimit(r.problem);
                savedUrl.current = store.logo?.url ?? null;
                setLogo(store.logo);
                saving?.finish(false);
                return;
              }
              logoData = r.url;
            } catch {
              saving?.finish(false);
              return;
            }
            /* the store's language goes into its design (the draft while the store is not live yet: storeLanguageNow.ts),
               sent with the step's save; only when he changed it (a new store left on Arabic keeps a design without it) */
            const language: DesignOp[] = languageAsked && storeLang !== savedLanguage ? [{ op: "language", kind: "design", id: "main", was: myDesignLanguage(), set: storeLang }] : [];
            void onSave({ name: cleanLine(name, ACCOUNT_LIMITS.storeName), description: cleanLines(descriptions.ar, ACCOUNT_LIMITS.description), descriptionEn: cleanLines(descriptions.en, ACCOUNT_LIMITS.description), logo: kept && { ...kept, url: logoData }, logoData, color }, language);
          }}
        >
          {c.save}
        </SaveButton>
      </div>

      {/* Live 3D storefront */}
      <div className="lg:order-1">
        <PreviewPanel hint={c.previewHint}>
          <div style={{ transformStyle: "preserve-3d" }}>
            <div className={card3d} style={{ transform: "translateZ(10px)", transformStyle: "preserve-3d" }}>
              <div className="flex items-center gap-1.5 px-4 py-3">
                <i className="h-2.5 w-2.5 rounded-full bg-rose-300" />
                <i className="h-2.5 w-2.5 rounded-full bg-amber-300" />
                <i className="h-2.5 w-2.5 rounded-full bg-emerald-300" />
              </div>
              <div className="rounded-b-2xl px-5 pb-7 pt-4 transition-colors duration-500" style={{ backgroundColor: color, color: ink, transformStyle: "preserve-3d" }}>
                <div className="flex items-center justify-between opacity-90">
                  <span className="h-3 w-14 rounded-full" style={{ backgroundColor: ink, opacity: 0.85 }} />
                  <span className="flex gap-1">
                    {[0, 1, 2].map((i) => (
                      <i key={i} className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: ink, opacity: 0.6 }} />
                    ))}
                  </span>
                </div>
                <div className="mt-4 h-9 rounded-lg" style={{ backgroundColor: ink, opacity: 0.14 }} />
                <div className="mt-6 flex items-center gap-4" style={{ transformStyle: "preserve-3d" }}>
                  <span
                    key={logo?.url ?? "empty"}
                    className="relative grid h-24 w-24 shrink-0 animate-[pop_0.5s_cubic-bezier(0.2,0.8,0.3,1.2)] place-items-center overflow-hidden rounded-full bg-white shadow-2xl"
                    style={{ transform: "translateZ(55px)" }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {logoLive || logo ? <img src={logoLive ?? logo!.url} alt="" className="h-full w-full object-cover" /> : <span className="text-3xl text-black/55">◎</span>}
                  </span>
                  <span className="min-w-0 truncate text-xl font-bold" style={{ transform: "translateZ(30px)" }}>{name || c.defaultName}</span>
                </div>
              </div>
            </div>
            <div className={`mt-4 p-4 ${card3d}`} style={{ transform: "translateZ(35px)" }}>
              <p className="truncate font-bold" style={{ color }}>{name || c.defaultName}</p>
              <p dir="auto" className="mt-1 line-clamp-2 min-h-[2.5rem] whitespace-pre-line text-start text-sm text-muted">{description || " "}</p>
              <div className="mt-4 flex gap-2" aria-hidden>
                {[0, 1, 2, 3, 4].map((i) => (
                  <span key={i} className="h-8 w-8 rounded-full bg-fg/10" />
                ))}
              </div>
            </div>
          </div>
        </PreviewPanel>
      </div>
    </div>
  );
}
