"use client";

import { pageTab } from "./pageStorage";
import { rowIcons, type TwoToneIcon } from "./setupIcons";
import { Skeleton } from "./Skeleton";
import { StoreReadyCard } from "./StoreReadyCard";
import { QTY_DIGITS, StockChoice } from "./StockChoice";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { brandName, content } from "./content";
import { inLang, orderPays, savedCities, SHIP_STEP, type Payment } from "./safeOrder";
import { useProofs } from "./proofStatus";
import { proofSent } from "./sellWhy";
import { FlagJO } from "./Flag";
import { DashboardBar } from "./DashboardBar";
import { usePrefs } from "./Prefs";
import { shipCityShown, shipServes, shipWords, storePays, usePublicSettings, useSettingsChecked } from "./platformPublic";
import { storeUrl } from "./siteAddress";
import { DashSkeleton } from "./DashSkeleton";
import { changed, onTop, withFields } from "./store/apply";
import type { Outcome } from "./store/backend";
import { ONE, type Fields } from "./store/kinds";
import { change, kindNow, sendOnLast, useKind } from "./store/memory";
import type { Op } from "./store/ops";
import { deliveryOnTop, linkOp, STEP, stepOp, type LinkOp, type SetupValue } from "./store/setup";
import { KindFailed, notKept } from "./store/words";
import { CityGone, OwnCities, PaysPicker, payWords } from "./Delivery";
import { pushNotification } from "./notifications";
import { SeenShipLogo, SeenShipMark } from "./SeenShip";
import { loadSetup, type SavedSetup } from "./setup";
import { setupProductNow, setupProductSaver } from "./setupProduct";
import { leaveFirst, useChanged, useLeaveGuard } from "./leaveGuard";
import { useSaveHold } from "./saveHold";
import { SAVED_CLOSE_MS, useSaveState } from "./saveState";
import { StatefulButton } from "./StatefulButton";
import { Tilt } from "./ui";
import { latin } from "./digits";
import { isJordanMobile, jordanMobile, savedMobile, shownMobile, typedPhone } from "./phone";
import { cleanFileName, cleanLine, cleanLines, cleanMoney, imageRules, mostBytes, initialOf, isNewSlug, isPickupAddress, isSlug, normalizeHex, slugDropped, slugDroppedText, SLUG_RULE, typedSlug, uploadProblemFor, visibleLength, type UploadProblem } from "./safe";
import { ACCOUNT_LIMITS, reservedSlugError } from "./safeAccount";
import { pickPicture, pictureWaitWords, toSavedLogo } from "./designer/image";
import { ImageCropper } from "./ImageCropper";
import { keepNewPicture } from "./media";
import { pictureLimitWords, type PictureLimit } from "./mediaRules";
import { FileDrop, PictureDrop } from "./FileDrop";
import { onServer } from "./merchantApi";
import { approvedForPhone, hasUsableProof, MAX_PROOFS, ProofRows, proofsInPlay, ProofsUnread, syncProofPartner, unreadWords, usePartnerProofs, type ProofFile } from "./partnerProofs";
import { loadConfig, storeIsLive } from "./storefront/storage";
import { MissingNote, missingCopy } from "./MissingWords";
import { myDesignLanguage, useStoreLanguage } from "./storefront/storeLanguageNow";
import type { DesignOp } from "./store/design";
import { formLangs, STORE_LANGUAGE_WORDS, STORE_LANGUAGES, type StoreLanguage } from "./storeEnglish";
import { EnglishNotice } from "./designer/EnglishNotice";
import { StorefrontTheme } from "./storefront/StorefrontTheme";
import { notSavedText, useSellReady } from "./ReadyToSell";
import { ProductPhoto } from "./storefront/NoPhoto";
import { dropUndos, offerUndo } from "./undo";
import { MAX_MONEY, PRODUCT_MAX, typedMoney } from "./records";
import { kindWords, productsCopy } from "./productsContent";
import { KIND_ICONS } from "./kindIcons";
import { SizesEditor, sortSizes, type SizeRow } from "./SizesEditor";
import { PRODUCT_KINDS, kindHasSizes, kindShips, renamedSizes, sizeName, sizeTwice, type ProductKind, type SizeStock } from "./safeOrder";
import { RudeNote } from "./RudeNote";
import { usePageTitle } from "./pageTitle";
import { amountTooBig, currencyWord } from "./moneyText";
import { Jod } from "./Jod";

/* ====================================================================
   Types and constants
   ==================================================================== */

const TOTAL_TASKS = 6;
const MAX_DESCRIPTION = ACCOUNT_LIMITS.description;
/* Merchant colour choices, owner 16 Dec 2026: a fresh set with none of the old Dukkan orange, espresso browns or
   mint/teal. Bastah's Lavender first, then Dark, Cobalt, Raspberry, Sunflower, Emerald, Sky and Forest. Each one reads
   with white or Dark words (onColor in components/storefront/parts.tsx): the dark ones carry white (4.5:1 or more), the
   light ones Dark. A store colour is saved as a hex code, so these stay hex. */
const SWATCHES = ["#ae72ff", "#1f0433", "#2f54c8", "#b0265e", "#f5c842", "#9eec98"];

type LogoFile = { url: string; name: string; size: string };

type Store = {
  name: string;
  /* the description in Arabic and in English (setup.ts SavedSetup): the box shows and writes the dashboard's language */
  description: string;
  descriptionEn: string;
  logo: LogoFile | null;
  logoData: string;
  color: string;
  phone: string;
  /* WhatsApp for customers (+9627XXXXXXXX), "" for none, null while the step was never answered */
  whatsapp: string | null;
  slug: string;
  product: { kind: ProductKind; name: string; price: string; quantity?: number; image: string | null; description?: string; /* the product it became in the product list */ id?: number; /* clothing and shoes */ sizes?: SizeStock[]; shipping?: boolean } | null;
  /* `fee`: his own courier's delivery fee per order (0: free), asked in this step and on the Delivery page; `cities`: the
     cities his courier delivers to (English names, see safeOrder ownCities) */
  shipping: { mode: "own" | "seen"; kind: number; name: string; phone: string; proofs: ProofFile[]; city: string; address: string; fee?: number; cities?: string[] } | null;
  pickup: boolean;
  /* the ways to pay he takes, asked in the shipping step (undefined: an older store that never chose, every way Bastah
     has on; a new store starts with none) */
  pays?: Payment[];
};

/* what only this page has: the name of the logo's file, and the courier proofs he picked */
type Here = { logo: LogoFile | null; proofs: ProofFile[] };
/** The setup as the steps show it */
const storeOf = (s: SetupValue, here: Here): Store => ({
  name: s.name,
  description: s.description,
  descriptionEn: s.descriptionEn ?? "",
  color: s.color,
  phone: s.phone,
  whatsapp: s.whatsapp ?? null,
  slug: s.slug,
  product: s.product ? { ...s.product, image: s.product.image ?? null } : null,
  logoData: s.logo ?? "",
  logo: !s.logo ? null : here.logo?.url === s.logo ? here.logo : { url: s.logo, name: "logo", size: "" },
  shipping: s.delivery.shipping && { ...s.delivery.shipping, proofs: here.proofs },
  pickup: s.delivery.pickup,
  pays: s.pays,
});
/** What a step's Save changes of the setup */
const fieldsOf = ({ logo: _logo, logoData, whatsapp, slug: _slug, product, shipping, pickup, ...rest }: Partial<Store>): Fields<"setup"> => ({
  ...rest,
  ...(logoData !== undefined ? { logo: logoData } : {}),
  ...(typeof whatsapp === "string" ? { whatsapp } : {}),
  ...(product ? { product: { ...product, image: product.image ?? undefined } } : {}),
  ...(shipping ? { delivery: { pickup: pickup === true, shipping: { ...shipping, ...keptShipChoices(shipping.mode) } } } : {}),
});

/* `then`: what the step saves elsewhere (his design), done once the setup is kept; false when this browser could not.
   Gives what became of it (nothing: another Save is on its way). */
/* `also`: what goes with the step's save, in one. `by`: sends the setup's own change itself, with more in the same request */
type StepProps = { store: Store; onSave: (patch: Partial<Store>, also?: DesignOp[], by?: (setup: Op[]) => Promise<Outcome>) => Promise<Outcome | undefined> };

const inputClass =
  "w-full rounded-xl border border-control bg-card px-4 text-sm outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/25";

/* ====================================================================
   Helpers
   ==================================================================== */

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
   Small shared pieces
   ==================================================================== */

/* A field he must fill gets a red border when he tries to go on without it (same as the product form) */
const bad = "!border-rose-500 focus:!ring-rose-500/25";
const badWithin = "!border-rose-500 focus-within:!ring-rose-500/25";

function Label({ title, hint, optional, required, htmlFor }: { title: string; hint?: string; optional?: string; required?: boolean; htmlFor?: string }) {
  return (
    <div className="mb-3">
      <div className="flex items-center gap-2">
        <label htmlFor={htmlFor} className="font-bold">
          {title}
          {required && <span className="ms-1 text-rose-600" aria-hidden>*</span>}
        </label>
        {optional && <span className="rounded-full bg-fg/10 px-2.5 py-0.5 text-[11px] font-medium text-muted">{optional}</span>}
      </div>
      {hint && <p className="mt-1 text-sm text-muted">{hint}</p>}
    </div>
  );
}

/** "Fields with * must be filled", at the top of a step that has required fields: only after he pressed save with one left empty. */
function RequiredNote({ text, show }: { text: string; show: boolean }) {
  if (!show) return null;
  const [before, after] = text.split("*");
  return <p className="text-xs text-muted">{before}<span className="text-rose-600">*</span>{after}</p>;
}

/** Red message under a field he still has to fix. */
function FieldError({ id, children }: { id: string; children: React.ReactNode }) {
  return <p id={id} className="mt-2 text-xs text-rose-600">{children}</p>;
}

/** Brings the first field with a mistake into view with the cursor in it. */
function focusFirst(ids: string[]) {
  const el = ids.length ? document.getElementById(ids[0]) : null;
  el?.scrollIntoView({ behavior: "smooth", block: "center" });
  el?.focus({ preventScroll: true });
}

/** The tick on a chosen card, an empty ring on the others. */
function ChoiceMark({ on }: { on: boolean }) {
  return (
    <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 transition ${on ? "border-ink bg-ink text-onink" : "border-control text-transparent"}`} aria-hidden>
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="m5 12 5 5 9-10" />
      </svg>
    </span>
  );
}

/* The open task's Save: it shows the save reaching the server (StatefulButton.tsx). The page holds its state (a task's
   form closes once it says "Saved"); a task that does slow work before it saves (the logo upload, the link check) starts
   it itself, and puts it back when it stops before saving. `why`: why the last one was not kept, said above the button. */
const StepSave = createContext<(ReturnType<typeof useSaveState> & { why: string }) | null>(null);

function SaveButton({ disabled = false, onClick, children }: { disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  const saving = useContext(StepSave);
  const state = saving?.state ?? "idle";
  return (
    <>
    {saving?.why && <p role="alert" className="text-xs text-rose-600">{saving.why}</p>}
    <StatefulButton
      type="button"
      state={state}
      disabled={disabled}
      /* already on its way, or saved and about to close */
      onClick={() => state !== "loading" && state !== "success" && onClick()}
      /* the pale look only when it can't be pressed yet; while saving it keeps its colour */
      className={`h-12 w-full rounded-xl text-sm font-semibold transition ${disabled ? "cursor-not-allowed bg-primary/20 text-muted" : "bg-ink text-onink enabled:hover:-translate-y-0.5 enabled:hover:bg-deep disabled:cursor-wait"}`}
    >
      {children}
    </StatefulButton>
    </>
  );
}

function PhoneField({ id, value, onChange, onBlur, placeholder, label, invalid = false }: { id?: string; value: string; onChange: (v: string) => void; onBlur?: () => void; placeholder: string; label: string; invalid?: boolean }) {
  return (
    <span dir="ltr" className={`flex h-12 items-center overflow-hidden rounded-xl border border-control bg-card text-sm transition focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/25 ${invalid ? badWithin : ""}`}>
      <span className="flex h-full items-center gap-2 border-e border-fg/15 bg-soft/60 px-3 font-semibold">
        <FlagJO />+962
      </span>
      <input
        id={id}
        aria-invalid={invalid}
        type="tel"
        inputMode="tel"
        value={value}
        onChange={(e) => onChange(typedPhone(e.target.value))}
        onBlur={onBlur}
        placeholder={placeholder}
        aria-label={label}
        className="h-full min-w-0 flex-1 bg-transparent px-3 outline-none placeholder:text-muted/70"
      />
    </span>
  );
}


const icon = {
  viewBox: "0 0 24 24",
  className: "h-5 w-5",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

/* Bastah's own simple line icons, one per task */
const taskIcons = [
  <svg key="0" {...icon}><circle cx="12" cy="12" r="9" /><path d="m12 7 1.6 3.4 3.7.5-2.7 2.5.7 3.7L12 15.3 8.7 17.1l.7-3.7L6.7 10.9l3.7-.5L12 7Z" /></svg>,
  <svg key="1" {...icon}><path d="M5 5h4l1.5 4-2 1.2a11 11 0 0 0 5.3 5.3l1.2-2 4 1.5v4a2 2 0 0 1-2 2A15 15 0 0 1 3 7a2 2 0 0 1 2-2Z" /></svg>,
  <svg key="2" {...icon}><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1" /></svg>,
  <svg key="3" {...icon}><path d="M9 3h6l1 4-4 2-4-2 1-4Z" /><path d="M8 8c-1 4-2 8-3 13h14c-1-5-2-9-3-13" /></svg>,
  <svg key="4" {...icon}><path d="M2 6h11v10H2zM13 9h5l3 3v4h-8" /><circle cx="7" cy="18" r="2" /><circle cx="17" cy="18" r="2" /></svg>,
  <svg key="5" {...icon}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M9 9v11" /></svg>,
];

/* Product-kind icons: the product form's own (kindIcons.ts), drawn two-tone with TwoTone below */

/* Two-tone task icons (CLAUDE.md, Icons): a dark outline at 1.5 and one pale closed shape under it, nothing behind. The
   two colours come from --icon-line and --icon-tint, set once on the page (Onboarding, TWO_TONE) for light and dark. */
const TWO_TONE = "[--icon-line:rgb(var(--dark))] [--icon-tint:rgb(var(--lavender-tint))]";

function TwoTone({ icon: { line, tint, dots } }: { icon: TwoToneIcon }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-[color:var(--icon-line)]">
      <path d={tint} stroke="none" className="fill-[var(--icon-tint)]" />
      <path d={line} />
      {dots && <path d={dots} fill="currentColor" stroke="none" />}
    </svg>
  );
}

/* the shipping step's own-courier card: two people */
const peopleIcon: TwoToneIcon = {
  tint: "M8 13h2a6 6 0 0 1 6 6v1a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-1a6 6 0 0 1 6-6Z",
  line: "M8 13H10C13.3137 13 16 15.6863 16 19V20C16 20.5523 15.5523 21 15 21H3C2.44772 21 2 20.5523 2 20V19C2 15.6863 4.68629 13 8 13ZM9 3C10.6569 3 12 4.34315 12 6C12 7.65685 10.6569 9 9 9C7.34315 9 6 7.65685 6 6C6 4.34315 7.34315 3 9 3ZM16 3C17.6569 3 19 4.34315 19 6C19 7.65685 17.6569 9 16 9M18.3333 13.4713C20.554 14.409 22 16.589 22 19V20C22 20.5523 21.5523 21 21 21",
};

/** A task's check: an empty outlined circle, filled Lavender with a Dark tick once the task is done. */
function TaskCheck({ done }: { done: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`shrink-0 ${done ? "text-ink" : "text-fg/25"}`}>
      <circle cx="12" cy="12" r="10" stroke="currentColor" className={`transition duration-300 ${done ? "fill-ink" : "fill-transparent"}`} />
      <path d="M8 12.2L10.7 15L16 9.3" className={`transition duration-300 ${done ? "stroke-onink" : "stroke-current"}`} />
    </svg>
  );
}

/** Tinted panel that holds a live preview. */
function PreviewPanel({ hint, children }: { hint?: string; children: React.ReactNode }) {
  return (
    <div className="rounded-3xl bg-soft p-4 pb-6">
      {hint && <p className="px-2 pb-4 pt-2 text-center text-sm font-semibold">{hint}</p>}
      <Tilt max={20} className="store-preview">{children}</Tilt>
    </div>
  );
}

/* a Dark shadow at the old shadow's strength (a coloured one showed as a haze under the brand card) */
const card3d = "rounded-2xl bg-card shadow-[0_28px_55px_-25px_rgb(var(--dark)/0.5)]";

/* ====================================================================
   Step 1: Store identity
   ==================================================================== */

function IdentityStep({ store, onSave }: StepProps) {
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
              className={`${inputClass} h-12`}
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
            className={`${inputClass} h-12 ${nameError ? bad : ""}`}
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
                  className={`${inputClass} resize-none py-3`}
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
              className={`${inputClass} h-11 pe-14 text-sm font-semibold uppercase ${hexInvalid ? "!border-rose-500 !ring-rose-500/25" : ""}`}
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

function ServiceStep({ store, onSave }: StepProps) {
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
    /* reopening a saved step: show what he chose */
    const w = jordanMobile(store.whatsapp);
    const p = jordanMobile(store.phone);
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
  const waOk = isJordanMobile(waNumber);
  const waError = !usingAccount && waField.trim() !== "" && !isJordanMobile(waField);
  /* "Same number as WhatsApp" only makes sense while there is a WhatsApp number; otherwise the phone field shows */
  const callOwn = !callSame || !waOk;
  const callNumber = callOwn ? callField.trim() : waNumber;
  const callBad = callOwn && callField.trim() !== "" && !isJordanMobile(callField);
  const none = !waOk && !isJordanMobile(callNumber);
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
    const whatsapp = waOk ? savedMobile(waNumber) : "";
    /* A store that is already open shows the design's own WhatsApp, so it changes there too */
    void onSave({ whatsapp, phone: isJordanMobile(callNumber) ? savedMobile(callNumber) : "" }, storeIsLive() ? [{ op: "whatsapp", kind: "design", id: "main" }] : []);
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
              {waErrorShown ? <FieldError id="ob-service-wa-err">{sv.waInvalid}</FieldError> : waField.trim() === "" ? <p className="mt-2 text-xs text-muted">{sv.waEmpty}</p> : null}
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
              {callBadShown ? <FieldError id="ob-service-phone-err">{sv.invalid}</FieldError> : waOk && callField.trim() === "" ? <p className="mt-2 text-xs text-muted">{sv.callEmpty}</p> : null}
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
              <FooterPreview name={store.name} lang={footLang} description={footLang === "en" ? store.descriptionEn : store.description} color={store.color} whatsapp={waOk ? waNumber : ""} phone={isJordanMobile(callNumber) ? callNumber : ""} />
            </div>
          </div>
        </PreviewPanel>
      </div>
    </div>
  );
}

/* ====================================================================
   Step 3: Store link
   ==================================================================== */

function LinkStep({ store, onSave }: StepProps) {
  const { lang } = usePrefs();
  const c = content[lang].onboarding;
  const saving = useContext(StepSave);
  const [slug, setSlug] = useState(store.slug);
  useLeaveGuard(saving?.state !== "success" && slug !== store.slug);
  const [touched, setTouched] = useState(false);
  const [tried, setTried] = useState(false);
  /* the link Bastah said belongs to another store */
  const [taken, setTaken] = useState("");
  /* the link Bastah said can't be newly chosen (a reserved name): shown with the reserved-name message below */
  const [reserved, setReserved] = useState("");
  /* that link was another store's until recently, kept for it 2 days (server/slugHolds.ts): said so */
  const [held, setHeld] = useState(false);
  /* the link the store already has is always fine to keep; the rules for new choices apply to a different one */
  const valid = (slug !== "" && slug === store.slug && isSlug(slug)) || isNewSlug(slug);
  /* Wrong after he leaves the field, or still empty after he pressed Save */
  const showError = (!valid && ((touched && slug !== "") || tried)) || (taken !== "" && taken === slug) || (reserved !== "" && reserved === slug);
  /* no link is suggested to him (no «استخدم …» from the store name, no example links): he types his own (owner, 16 Dec 2026) */

  const clean = typedSlug;
  /* he typed something a link can't hold (Arabic letters, symbols): say so instead of dropping it silently */
  const [dropped, setDropped] = useState(false);

  return (
    <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <div className="space-y-6 lg:order-2">
        <RequiredNote text={c.requiredNote} show={tried && showError} />
        <div className="!mt-4">
          <Label title={c.link.label} hint={c.link.hint} required htmlFor="ob-link" />
          <div dir="ltr" className={`flex h-12 items-center overflow-hidden rounded-xl border bg-card text-sm transition focus-within:ring-2 ${showError ? "border-rose-500 focus-within:ring-rose-500/25" : "border-control focus-within:border-primary focus-within:ring-primary/25"}`}>
            <span className="flex h-full items-center border-e border-fg/15 bg-soft/60 px-3 font-semibold">{c.link.prefix}</span>
            <input
              id="ob-link"
              required
              value={slug}
              onChange={(e) => { setDropped(slugDropped(e.target.value)); setSlug(clean(e.target.value)); setTried(false); }}
              onBlur={() => setTouched(true)}
              placeholder={c.link.ph}
              spellCheck={false}
              autoCapitalize="none"
              aria-label={c.link.label}
              aria-invalid={showError}
              className="h-full min-w-0 flex-1 bg-transparent px-3 outline-none placeholder:text-muted/70"
            />
          </div>
          {showError ? (
            <FieldError id="ob-link-err">
              {taken !== "" && taken === slug
                ? lang === "ar"
                  ? "هذا الرابط مستخدم لمتجر آخر. اختر رابطًا غيره."
                  : "This link is taken by another store. Choose another one."
                : !slug
                  ? c.link.errEmpty
                  : SLUG_RULE.test(slug)
                    ? held
                      ? lang === "ar"
                        ? "استخدم متجر آخر هذا الرابط حتى وقت قريب، وهو محفوظ لذلك المتجر لمدة يومين. اختر رابطًا آخر."
                        : "Another store used this link until recently, and it is kept for that store for 2 days. Choose another one."
                      : reservedSlugError[lang]
                    : c.link.invalid}
            </FieldError>
          ) : dropped ? (
            <p role="status" className="mt-2 text-xs text-amber-700">{slugDroppedText[lang]}</p>
          ) : null}
        </div>
        <SaveButton
          onClick={async () => {
            if (!valid) {
              setTried(true);
              focusFirst(["ob-link"]);
              return;
            }
            /* a store link belongs to one store: not his to take, the field says why */
            const r = await onSave({ slug });
            if (r?.result !== "refused" || (r.code !== "slug-taken" && r.code !== "slug-reserved")) return;
            if (r.code === "slug-taken") setTaken(slug);
            else {
              setReserved(slug);
              setHeld(r.said?.held === true);
            }
            /* a moment later: the step lets go of its fields first (saveHold.ts) */
            setTimeout(() => focusFirst(["ob-link"]), 60);
          }}
        >
          {c.save}
        </SaveButton>
      </div>

      <div className="lg:order-1">
        <PreviewPanel hint={c.link.previewHint}>
          <div style={{ transformStyle: "preserve-3d" }}>
            <div className={card3d} style={{ transform: "translateZ(10px)", transformStyle: "preserve-3d" }}>
              <div className="px-4 pt-4" style={{ transform: "translateZ(30px)" }}>
                <div dir="ltr" className="flex items-center gap-2 rounded-full bg-soft px-4 py-2.5 text-sm font-semibold shadow-sm">
                  <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
                    <circle cx="12" cy="12" r="9" />
                    <path d="M3 12h18M12 3c2.8 3 2.8 15 0 18M12 3c-2.8 3-2.8 15 0 18" />
                  </svg>
                  <span className="truncate">https://{c.link.prefix}{slug || c.link.fallback}</span>
                </div>
              </div>
              <div className="mt-4 rounded-b-2xl bg-white/60 p-4">
                <div className="h-9 rounded-lg bg-fg/10" />
                <div className="mt-4 flex items-center gap-3">
                  <span className="h-12 w-12 rounded-full" style={{ backgroundColor: store.color }} />
                  <span className="h-3 w-24 rounded-full bg-fg/15" />
                </div>
                <div className="mt-4 grid grid-cols-4 gap-2">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="aspect-square rounded-lg bg-fg/10" />
                  ))}
                </div>
                <div className="mt-4 space-y-2">
                  <div className="h-2.5 w-2/3 rounded-full bg-fg/10" />
                  <div className="h-2.5 w-1/2 rounded-full bg-fg/10" />
                </div>
              </div>
            </div>
          </div>
        </PreviewPanel>
      </div>
    </div>
  );
}

/* ====================================================================
   Step 4: First product
   ==================================================================== */

/* the product made here before is one of his list: the step waits for it */
function ProductStep(props: StepProps) {
  const { lang } = usePrefs();
  const { state } = useKind("products");
  if (props.store.product?.id && state === "failed") return <KindFailed lang={lang} kinds={["products"]} className="mt-6" />;
  if (props.store.product?.id && state === "loading") return <Skeleton className="mt-6 h-64 w-full" />;
  return <ProductForm {...props} />;
}

function ProductForm({ store, onSave }: StepProps) {
  const { lang } = usePrefs();
  const c = content[lang].onboarding;
  const p = c.product;

  /* The step opens with the product as it is now in the product list (it may have sold some, or been changed on the
     Products page), not the setup's older copy of it; saving writes back only what he changed here (setupProductSaver).
     The product was deleted since: the step makes a new one, starting from the setup's copy. */
  const [saved] = useState(() => {
    const copy = store.product;
    if (!copy?.id) return copy;
    const now = setupProductNow(copy.id);
    if (now) return now;
    const rest = { ...copy };
    delete rest.id;
    return rest;
  });
  const [keepProduct] = useState(() => setupProductSaver(saved));
  /* the same kinds, words and rules as the product form (Products.tsx): one list in productsContent.ts */
  const kw = kindWords[lang];
  const [kind, setKind] = useState<ProductKind>(saved?.kind ?? "standard");
  /* clothing and shoes: each size and how many of it (typed, so a string), in the product form's own editor */
  const [sizes, setSizes] = useState<SizeRow[]>(() => sortSizes((saved?.sizes ?? []).map((z): SizeRow => ({ name: z.name, quantity: String(z.quantity), from: z.name, ...(z.was ? { was: z.was } : {}) }))));
  const [name, setName] = useState(saved?.name ?? "");
  const [price, setPrice] = useState(saved?.price ?? "");
  /* optional, with the same limit and cleaning as the product editor's description */
  const [description, setDescription] = useState(saved?.description ?? "");
  const [image, setImage] = useState<string | null>(saved?.image ?? null);
  /* a chosen picture waiting to be cropped */
  const [imagePending, setImagePending] = useState("");
  /* the picture as it is being cropped, shown in the product preview right away */
  const [imageLive, setImageLive] = useState<string | null>(null);
  const [imageError, setImageError] = useState("");
  /* a photo still being read: Save waits for it (it would go without it) */
  const [imageReading, setImageReading] = useState(false);
  const [needsShipping, setNeedsShipping] = useState(saved?.shipping !== false);
  const [unlimited, setUnlimited] = useState(saved?.quantity === undefined);
  const [quantity, setQuantity] = useState(saved?.quantity !== undefined ? String(saved.quantity) : "");
  const [device, setDevice] = useState<"mobile" | "desktop">("desktop");
  const [errors, setErrors] = useState<{ name?: string; price?: string; quantity?: string; sizes?: string }>({});
  const saving = useContext(StepSave);
  useLeaveGuard(useChanged([kind, sizes, name, price, description, image, needsShipping, unlimited, quantity]) && saving?.state !== "success");
  const created = useRef<string[]>([]);
  const savedUrl = useRef<string | null>(saved?.image ?? null);
  /* the picture as it is now, for the Undo after "Remove image" (it is put back only while no other one was picked) */
  const imageNow = useRef(image);
  useEffect(() => {
    imageNow.current = image;
  }, [image]);
  const removeImage = () => {
    const was = imageNow.current;
    if (!was) return;
    imageNow.current = null;
    setImage(null);
    setImageError("");
    offerUndo({
      scope: "setup-product",
      label: (l) => (l === "ar" ? "أُزيلت صورة المنتج" : "Product picture removed"),
      undo: () => {
        if (imageNow.current) return false;
        imageNow.current = was;
        setImage(was);
      },
    });
  };

  useEffect(() => {
    const urls = created.current;
    return () => {
      /* its undo needs the step and its pictures: it goes first */
      dropUndos("setup-product");
      urls.forEach((u) => u !== savedUrl.current && URL.revokeObjectURL(u));
    };
  }, []);

  /* As in the product form: a digital product or a service is never shipped, the others are unless he says no;
     clothing and shoes are sold in sizes, each with its own stock */
  const physical = kindShips(kind);
  const sized = kindHasSizes(kind);
  /* the product has colours (added on the Products page): its stock is kept colour by colour, so its kind, sizes and stock
     are shown and not changed here (setupProductOver never changes them either); the same notes as Products.tsx's */
  const held = !!saved && "colours" in saved && saved.colours === true;
  const toProducts = <a href="/products" className="font-semibold text-primary hover:underline">{lang === "ar" ? "صفحة المنتجات" : "the Products page"}</a>;
  const heldKindNote = lang === "ar" ? "لهذا المنتج ألوان، لذلك لا يتغير نوعه من هنا. يمكنك تغييره من " : "This product has colours, so its kind can't be changed here. You can change it on ";
  const heldSizesNote = lang === "ar" ? "مقاسات هذا المنتج وكمياتها محفوظة لكل لون، لذلك لا تتغير المقاسات ولا الكمية من هنا." : "This product's sizes and their stock are kept colour by colour, so its sizes and stock can't be changed here.";
  const heldNote = lang === "ar" ? "كمية هذا المنتج محفوظة لكل لون، لذلك لا تتغير الكمية من هنا. يمكنك تغييرها من " : "This product's stock is kept colour by colour, so its stock can't be changed here. You can change it on ";
  const chooseKind = (k: ProductKind) => {
    if (held) return;
    setNeedsShipping((v) => (!kindShips(k) ? false : !kindShips(kind) ? true : v));
    /* clothing sizes are not shoe sizes: switching between the two starts the sizes again (as in the product form) */
    if (sized && kindHasSizes(k) && k !== kind) setSizes([]);
    setKind(k);
    if (errors.sizes || errors.quantity) setErrors((x) => ({ ...x, sizes: undefined, quantity: undefined }));
  };

  /* the cut photo is sent at once; with no room for pictures (or none today) the one before stays, and he is told */
  const useCutPhoto = async (url: string) => {
    const was = imageNow.current;
    setImageError("");
    setImage(url);
    setImagePending("");
    setImageLive(null);
    const r = await keepNewPicture(url, "product");
    if ("problem" in r) setImageError(pictureLimitWords[lang][r.problem]);
    const kept = "problem" in r ? was : r.url;
    if (kept !== url) setImage((cur) => (cur === url ? kept : cur));
  };

  /* reads the chosen photo; what it gives back opens the cropper */
  const takePhoto = async (file: File) => {
    /* the same limit as the product editor (one rule, components/safe.ts) */
    if (file.size > mostBytes(imageRules.productPhoto)) {
      setImageError(p.imageTooBig);
      return;
    }
    const picked = await pickPicture(file, imageRules.productPhoto, 1600, "image/jpeg", 0.85);
    setImageError("problem" in picked ? uploadProblemFor(picked.problem, imageRules.productPhoto, lang) : "");
    if (!("url" in picked)) return;
    return () => setImagePending(picked.url);
  };

  /* "1.2.3", more than 3 decimals or an amount over a million is not a price */
  const priceNumber = Number(cleanMoney(price) || NaN);
  const shownName = name.trim() || p.productDefault;
  const hasData = name.trim() !== "" || price !== "" || image !== null || description.trim() !== "";

  /* The name and the price must be filled */
  const save = async () => {
    if (saving?.state === "loading") return;
    if (imageReading) return setImageError(pictureWaitWords[lang]);
    const next: typeof errors = {};
    if (visibleLength(name) < 2) next.name = p.errName;
    if (!(priceNumber > 0)) next.price = Number(price) > MAX_MONEY ? amountTooBig[lang] : p.errPrice;
    /* clothing and shoes: at least one size with a name (their stock is the sizes'), the product form's rule */
    const savedSizes = sortSizes(renamedSizes(sizes.map((z) => ({ ...z, name: sizeName(z.name), quantity: Math.max(0, Math.floor(Number(z.quantity) || 0)) })).filter((z) => z.name)));
    if (sized) {
      if (!savedSizes.length) next.sizes = kw.errSizes;
      /* two sizes with the same name would leave one of them without its stock */
      else if (sizeTwice(savedSizes)) next.sizes = kw.errSizesTwice(sizeTwice(savedSizes));
    } else if (!unlimited && quantity === "") next.quantity = p.errQuantity;
    /* a photo still in the cropper counts as it looks there now: no need to press Done first */
    const photo = imagePending ? imageLive ?? imagePending : image;
    if (imagePending) { setImage(photo); setImagePending(""); setImageLive(null); }
    /* every product needs a photo (as on the Products page, see productProblems) */
    const noPhoto = !photo;
    if (noPhoto) setImageError(p.errImage);
    setErrors(next);
    const wrong = (["name", "price", "sizes", "quantity"] as const).filter((k) => next[k]);
    if (wrong.length || noPhoto) {
      focusFirst([...(noPhoto ? ["ob-product-photo"] : []), ...wrong.map((k) => `ob-product-${k}`)]);
      return;
    }
    /* a photo not on the server yet goes first; no room for it: the one saved before is back, and he is told */
    let sentPhoto = photo;
    if (photo.startsWith("data:") && photo !== savedUrl.current) {
      saving?.start();
      const r = await keepNewPicture(photo, "product");
      if ("problem" in r) {
        saving?.finish(false);
        setImage(savedUrl.current);
        setImageError(pictureLimitWords[lang][r.problem]);
        focusFirst(["ob-product-photo"]);
        return;
      }
      sentPhoto = r.url;
      setImage(r.url);
    }
    savedUrl.current = sentPhoto;
    const product = {
      kind,
      name: cleanLine(name, ACCOUNT_LIMITS.productName),
      price: cleanMoney(price),
      /* clothing and shoes: their sizes are the stock (never unlimited); the others: the quantity, or none for unlimited */
      ...(sized ? { sizes: savedSizes } : unlimited ? {} : { quantity: Number(quantity) }),
      ...(physical && !needsShipping ? { shipping: false } : {}),
      image: sentPhoto,
      description: cleanLines(description, PRODUCT_MAX.description),
    };
    /* it becomes a real product, with its cropped picture, so the store shows it: both in one request, and the server gives
       a new one's id to the setup's copy */
    const from = sizes.flatMap((z) => (z.from ? [[sizeName(z.name), z.from] as const] : []));
    const withFrom = { ...product, ...(sized ? { sizes: savedSizes.map((z) => ({ ...z, from: new Map(from).get(z.name) })) } : {}) };
    const id = saved?.id !== undefined && setupProductNow(saved.id) ? saved.id : undefined;
    void onSave({ product: { ...product, ...(id !== undefined ? { id } : {}) } }, undefined, (setup) => keepProduct(withFrom, setup));
  };

  return (
    <div className="mt-6">
      <p className="font-bold">{p.typeQuestion}</p>
      <p className="mt-1 text-sm text-muted">{kw.kindHint}</p>
      {/* the product form's kinds, names and descriptions (productsContent.ts kindWords) */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {PRODUCT_KINDS.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => chooseKind(k)}
            aria-pressed={kind === k}
            /* a product in colours: its kind stays as it is (heldKindNote) */
            disabled={held && kind !== k}
            className={`flex items-center gap-4 rounded-2xl border-2 bg-card p-4 text-start transition ${kind === k ? "border-primary shadow-md" : held ? "cursor-not-allowed border-fg/10 opacity-50" : "border-fg/10 hover:-translate-y-0.5 hover:border-primary/50"}`}
          >
            {/* The chosen kind: thick border and a tick; its icon is two-tone with nothing behind it (the icon rule), its
                pale shape turning Lavender */}
            <span className={`grid shrink-0 place-items-center transition ${kind === k ? "[--icon-tint:rgb(var(--lavender))]" : ""}`}><TwoTone icon={KIND_ICONS[k]} /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold">{kw.names[k]}</span>
              <span className="mt-0.5 block text-sm text-muted">{kw.about[k]}</span>
            </span>
            <ChoiceMark on={kind === k} />
          </button>
        ))}
      </div>
      {held && <p className="mt-3 text-sm text-muted">{heldKindNote}{toProducts}.</p>}

      <h3 className="mb-1 mt-10 font-bold">{p.dataTitle}</h3>
      {Object.values(errors).some(Boolean) && <div className="mb-4"><RequiredNote text={c.requiredNote} show /></div>}
      <div className="grid grid-cols-1 gap-8 rounded-2xl border border-fg/10 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="space-y-6 lg:order-2">
          <div>
            {imagePending ? (
              <ImageCropper lang={lang} src={imagePending} shapes={["square", "tall", "wide"]} out={1200} type="image/jpeg" onLive={setImageLive} onCancel={() => { setImagePending(""); setImageLive(null); }} onDone={(url) => void useCutPhoto(url)} />
            ) : (
              <PictureDrop
                lang={lang}
                accept="image/png,image/jpeg,image/webp,image/gif"
                value={image ?? undefined}
                label={<>{p.imageAdd}<span className="ms-1 text-rose-600" aria-hidden>*</span></>}
                hint={p.imageHint}
                buttonId="ob-product-photo"
                describedBy={imageError ? "ob-product-photo-err" : undefined}
                onFile={takePhoto}
                onRemove={removeImage}
                onBusy={setImageReading}
              />
            )}
            {imageError && <p id="ob-product-photo-err" role="alert" className="mt-2 text-xs text-rose-600">{imageError}</p>}
          </div>

          <div>
            <Label title={p.nameLabel} required htmlFor="ob-product-name" />
            <input
              id="ob-product-name"
              required
              aria-invalid={!!errors.name}
              aria-describedby={errors.name ? "ob-product-name-err" : undefined}
              value={name}
              onChange={(e) => { setName(e.target.value); if (errors.name) setErrors((x) => ({ ...x, name: undefined })); }}
              placeholder={p.namePh}
              maxLength={ACCOUNT_LIMITS.productName}
              className={`${inputClass} h-12 ${errors.name ? bad : ""}`}
            />
            {errors.name && <FieldError id="ob-product-name-err">{errors.name}</FieldError>}
          </div>

          <div>
            <Label title={p.priceLabel} required htmlFor="ob-product-price" />
            <div className="relative">
              <span className="pointer-events-none absolute end-4 top-1/2 -translate-y-1/2 text-xs font-bold text-muted">{currencyWord(lang)}</span>
              <input
                id="ob-product-price"
                required
                aria-invalid={!!errors.price}
                aria-describedby={errors.price ? "ob-product-price-err" : undefined}
                value={price}
                onChange={(e) => { setPrice(typedMoney(e.target.value)); if (errors.price) setErrors((x) => ({ ...x, price: undefined })); }}
                inputMode="decimal"
                placeholder={p.pricePh}
                className={`${inputClass} h-12 pe-14 ${errors.price ? bad : ""}`}
              />
            </div>
            {errors.price && <FieldError id="ob-product-price-err">{errors.price}</FieldError>}
          </div>

          <div>
            <Label title={lang === "ar" ? "وصف المنتج" : "Product description"} optional={c.optional} htmlFor="ob-product-desc" />
            <textarea
              id="ob-product-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={lang === "ar" ? "اكتب التفاصيل التي يحتاجها عملاؤك" : "Write the details your customers need"}
              rows={3}
              maxLength={PRODUCT_MAX.description}
              className={`${inputClass} resize-y py-3`}
            />
            <RudeNote lang={lang} text={description} />
          </div>

          <div>
            <Label title={p.shippingLabel} />
            {physical ? (
              <div className="flex flex-wrap gap-5 text-sm">
                {[true, false].map((v) => (
                  <label key={String(v)} className="flex cursor-pointer items-center gap-2.5">
                    <input type="radio" name="shipping" checked={needsShipping === v} onChange={() => setNeedsShipping(v)} className="h-5 w-5 accent-[rgb(var(--primary))]" />
                    {v ? p.needsShipping : p.noShipping}
                  </label>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted">{p.noShipping}</p>
            )}
          </div>

          {sized ? (
          /* clothing and shoes: the product form's size editor, a stock for each size (the size chart waits for the Products page) */
          <div>
            <SizesEditor
              id="ob-product-sizes"
              lang={lang}
              kind={kind}
              sizes={sizes}
              error={errors.sizes}
              inputClass={inputClass}
              /* a product in colours: each size's stock is its colours' together, shown and not typed here */
              lockedQty={held ? sizes.map((z) => Math.max(0, Math.floor(Number(z.quantity) || 0))) : undefined}
              lockedNote={held ? heldSizesNote : undefined}
              lockedSizes={held}
              onChange={(v) => { if (held) return; setSizes(v); if (errors.sizes) setErrors((x) => ({ ...x, sizes: undefined })); }}
            />
            <p className="mt-3 text-xs text-muted">
              {held && (lang === "ar" ? "يمكنك تغيير المقاسات والكميات من صفحة المنتجات. " : "You can change the sizes and stock on the Products page. ")}
              {lang === "ar" ? "يمكنك إضافة جدول المقاسات بعد الإعداد من " : "You can add a size chart after setup in "}
              <a href="/products" className="font-semibold text-primary hover:underline">{lang === "ar" ? "صفحة المنتجات" : "Products"}</a>.
            </p>
          </div>
          ) : (
          <div>
            <Label title={p.quantityLabel} />
            {held ? (
              /* a product in colours: the stock its colours hold (or no limit), shown and not changed here */
              <div className="rounded-xl border border-fg/10 bg-soft px-4 py-3 text-sm">
                <b className="block font-semibold">{unlimited ? productsCopy[lang].unlimitedShort : <>{kw.stockTotal} {productsCopy[lang].pieces(Number(quantity) || 0)}</>}</b>
                <span className="mt-0.5 block text-muted">{heldNote}{toProducts}.</span>
              </div>
            ) : (
            <StockChoice
              lang={lang}
              unlimited={unlimited}
              quantity={quantity}
              onUnlimited={(v) => { setUnlimited(v); if (errors.quantity) setErrors((x) => ({ ...x, quantity: undefined })); }}
              onQuantity={(v) => { setQuantity(latin(v).replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, QTY_DIGITS)); if (errors.quantity) setErrors((x) => ({ ...x, quantity: undefined })); }}
              inputId="ob-product-quantity"
              inputClass={`${inputClass} ${errors.quantity ? bad : ""}`}
              error={errors.quantity}
              required
              neutral={!physical}
            />
            )}
          </div>
          )}

          <SaveButton onClick={save}>{p.add}</SaveButton>
        </div>

        {/* Live product preview */}
        <div className="lg:order-1">
          <div className="rounded-3xl bg-soft p-4 pb-6">
            <div className="flex justify-center gap-2" role="group">
              {(["mobile", "desktop"] as const).map((d) => (
                <button key={d} type="button" onClick={() => setDevice(d)} aria-pressed={device === d} title={d === "mobile" ? p.previewMobile : p.previewDesktop} className={`grid h-9 w-9 place-items-center rounded-lg transition ${device === d ? "bg-ink text-onink" : "text-muted hover:text-fg"}`}>
                  {d === "mobile" ? (
                    <svg {...icon} className="h-4 w-4"><rect x="7" y="3" width="10" height="18" rx="2" /><path d="M11 18h2" /></svg>
                  ) : (
                    <svg {...icon} className="h-4 w-4"><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></svg>
                  )}
                </button>
              ))}
            </div>

            <div className="mt-4">
              <Tilt max={20} className="store-preview">
                <div style={{ transformStyle: "preserve-3d" }}>
                  <div className={`mx-auto p-4 transition-all duration-500 ${card3d} ${device === "mobile" ? "max-w-[15rem]" : ""}`} style={{ transform: "translateZ(15px)", transformStyle: "preserve-3d" }}>
                    <div className={`flex gap-4 ${device === "mobile" ? "flex-col-reverse" : "items-center"}`}>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-lg font-bold">{shownName}</p>
                        <p className="mt-2 text-sm font-semibold">
                          {priceNumber > 0 ? <Jod n={priceNumber} lang={lang} fixed curAs="span" /> : <span className="text-muted">-</span>}
                        </p>
                        {/* what he wrote about it, under "About this product" as the product page shows it (storefront/sections.tsx) */}
                        {description.trim() && (
                          <div className="mt-3">
                            <p className="text-[11px] font-bold">{lang === "ar" ? "عن المنتج" : "About this product"}</p>
                            <p dir="auto" className="mt-0.5 line-clamp-3 whitespace-pre-line text-xs leading-relaxed text-muted [overflow-wrap:anywhere]">{description.trim()}</p>
                          </div>
                        )}
                        <div className="mt-4 flex gap-2">
                          <span className="flex-1 rounded-md border border-fg/30 px-2 py-2 text-center text-[11px] font-semibold">{p.addToCart}</span>
                          <span className="flex-1 rounded-md bg-ink px-2 py-2 text-center text-[11px] font-semibold text-onink">{p.buyNow}</span>
                        </div>
                      </div>
                      {/* no photo yet: the store's own placeholder, as his store will show it */}
                      <div className={`shrink-0 overflow-hidden rounded-xl ${device === "mobile" ? "aspect-square w-full" : "h-32 w-32"}`} style={{ transform: "translateZ(40px)" }}>
                        <ProductPhoto src={imageLive ?? image} className="h-full w-full" />
                      </div>
                    </div>
                  </div>
                </div>
              </Tilt>
            </div>
            {!hasData && <p className="mt-6 text-center text-sm font-semibold text-primary">{p.previewEmpty}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ====================================================================
   Step 5: Shipping method (company or person, their number, proof)
   ==================================================================== */

/* His own courier's fee per order: the Delivery page's field and rule (components/Delivery.tsx) */
const feeWords = {
  en: { label: "Delivery fee per order", hint: "What customers pay for delivery. Write 0 if delivery is free.", empty: "Enter the delivery fee. Write 0 if delivery is free.", bad: "Enter an amount from 0 to {max} JOD, with up to 3 decimals." },
  ar: { label: "رسوم التوصيل لكل طلب", hint: "ما يدفعه العميل للتوصيل. اكتب 0 إن كان التوصيل مجانيًا.", empty: "اكتب رسوم التوصيل. اكتب 0 إن كان التوصيل مجانيًا.", bad: "اكتب مبلغًا من 0 إلى {max} د.أ، بثلاث خانات عشرية على الأكثر." },
};

function ShippingStep({ store, onSave }: StepProps) {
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
            <span className="grid h-14 w-14 place-items-center rounded-2xl bg-soft text-primary">{taskIcons[4]}</span>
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
              className={`${inputClass} h-12 ${errors.city ? bad : ""}`}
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
              className={`${inputClass} h-12 ${errors.address ? bad : ""}`}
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
            className={`${inputClass} h-12 ${errors.name ? bad : ""}`}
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
              className={`${inputClass} h-12 ps-14 text-start ${errors.fee ? bad : ""}`}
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
                  {initialOf(name) || taskIcons[4]}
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

/* ====================================================================
   The end of setup: the store is ready (closed until he opens it)
   ==================================================================== */

const liveWords = {
  en: {
    title: "Your store is ready", sub: "Customers can visit it now at this address:", open: "Open store", copy: "Copy link", copied: "Copied", dashboard: "Go to dashboard",
    /* the setup's end leaves the store closed until he opens it on his home page (owner, 15 Dec 2026) */
    readySub: "It isn't open to customers yet. Open it from your dashboard's home page whenever you're ready. Its address:", readyGo: "Go to dashboard to open it",
  },
  ar: {
    title: "متجرك جاهز", sub: "يستطيع العملاء زيارته الآن على هذا العنوان:", open: "افتح المتجر", copy: "نسخ الرابط", copied: "تم النسخ", dashboard: "اذهب إلى لوحة التحكم",
    readySub: "لم يُفتح للعملاء بعد. افتحه من الصفحة الرئيسية في لوحة التحكم متى كنت مستعدًا. عنوانه:", readyGo: "اذهب إلى لوحة التحكم لفتحه",
  },
};

/** Every task is done and the store's design is saved. It says «متجرك جاهز», never that it is open: the store stays closed
    until he opens it (owner, 22 Dec 2026). No share button and no ways to pay (same day). */
function LiveMoment({ slug }: { slug: string }) {
  const { lang } = usePrefs();
  const t = liveWords[lang];
  /* signed in, the store is at its own address; otherwise it opens as customers would see it (as the profile menu does) */
  const [href, setHref] = useState("/store");
  useEffect(() => setHref(onServer() && storeIsLive() ? storeUrl(slug) : "/store"), [slug]);
  /* saved but closed: the setup's end leaves it closed until he opens it on his home page (Diwan's setup_auto_open off),
     so this takes him there; once he opened it, it opens the store itself */
  const pause = useKind("pause");
  if (pause.state === "loading") return <Skeleton className="h-[390px] w-full !rounded-[22px]" />;
  if (pause.state === "failed") return <KindFailed lang={lang} className="py-10 text-center" />;
  return <StoreReadyCard slug={slug} href={href} closed={pause.value.on} words={t} />;
}

/* ====================================================================
   Page: task list that opens each step
   ==================================================================== */

/* What the Delivery page saved that the setup's shipping step doesn't ask about (his
   own courier's options, the speeds his free delivery covers): kept as saved while the way he delivers stays the same, so
   finishing the step never drops them. His note for Bastah Ship's courier stays whichever way he
   picks, as his pickup city and address do: going back to Bastah Ship finds it. */
export function keptShipChoices(mode: "own" | "seen"): Partial<NonNullable<SavedSetup["shipping"]>> {
  const was = loadSetup()?.shipping;
  if (!was) return {};
  const note = was.courierNote ? { courierNote: was.courierNote } : {};
  if (was.mode !== mode) return note;
  return {
    ...note,
    ...(was.options?.length ? { options: was.options } : {}),
    ...(mode === "own" && was.free ? { free: was.free } : {}),
  };
}

/* the task that is open when he comes: the one the address asks for (a step of the home page's setup card opens its own
   here: /onboarding?task=N, N its place in the list; the design, the last one, is its own page); the first one, Store
   identity, for a new store; none for someone who has already started, who sees his task list */
function firstOpen(done: boolean[]): number | null {
  const asked = Number(new URLSearchParams(window.location.search).get("task") ?? NaN);
  if (Number.isInteger(asked) && asked >= 0 && asked < TOTAL_TASKS - 1 && !done.every(Boolean)) return asked;
  return done.some(Boolean) ? null : 0;
}

export function Onboarding() {
  const { lang } = usePrefs();
  const c = content[lang].onboarding;
  const setup = useKind("setup");
  if (setup.state === "loading") return <DashSkeleton variant="onboarding" />;
  if (setup.state === "failed")
    return (
      <div className="dash min-h-screen bg-page">
        <DashboardBar active="home" subtabs={[c.summary]} activeSub={0} />
        <KindFailed lang={lang} className="px-5 py-10 md:px-10" />
      </div>
    );
  return <SetupTasks now={setup.value} />;
}

/** `now`: the setup as it is saved now */
function SetupTasks({ now }: { now: SetupValue }) {
  const router = useRouter();
  const { lang } = usePrefs();
  const c = content[lang].onboarding;
  const { done, slug } = now;

  const [here, setHere] = useState<Here>({ logo: null, proofs: [] });
  const [view, setView] = useState<number | null>(() => firstOpen(done));
  /* the setup as the open task's form shows it (what he types stays when it is changed elsewhere meanwhile, and newer
     values come in after his Save met them), and as its next Save goes from it */
  const [opened, setOpened] = useState(now);
  const saw = useRef(now);
  /* the open task's Save button (StepSave above), and why its last Save was not kept */
  const stepSave = useSaveState();
  const [why, setWhy] = useState("");
  /* nothing typed in a step while it saves, or as it closes, is lost: its fields wait */
  /* and no other task opens under it: its answer (a logo still going up) would save the closed task and say "Saved" on
     the open one */
  useLeaveGuard(false, stepSave.state === "loading");
  const stepBox = useSaveHold(stepSave.state === "loading" || stepSave.state === "success");

  usePageTitle(`${brandName(lang)} | ${view === null ? (done.every(Boolean) ? c.summary : c.title) : c.tasks[view].title}`);

  const viewNow = useRef(view);
  useEffect(() => {
    viewNow.current = view;
  }, [view]);

  /* His own courier saved with no proof sent for it (a store from before the proof was asked, or one whose proof was
     undone or not accepted since): the shipping step shows as not finished, saying what it needs. His saved Done stays
     as it is, so a live store is never taken offline for it; a store not live yet goes live only once a proof is sent
     (safeOrder readyToSell `courierProof`, the same on the server). Signed in only: the tour has no proofs to read. */
  const { shipping } = now.delivery;
  const ownShip = shipping?.mode === "own";
  const shipProofs = useProofs(ownShip);
  const needsProof = ownShip && shipProofs.read && done[SHIP_STEP - 1] === true && !proofSent(shipProofs.docs, shipping?.phone);
  const shown = needsProof ? done.map((d, i) => (i === SHIP_STEP - 1 ? false : d)) : done;

  /* the row whose form was just opened, closed or saved: brought into view once it is drawn (never a jump to the top) */
  const reveal = useRef<number | null>(null);
  useEffect(() => {
    const i = reveal.current;
    if (i === null) return;
    reveal.current = null;
    const row = document.getElementById(`ob-row-${i}`);
    /* "nearest" moves the page only as much as needed; a row left above the screen (the open form above it closed
       first) is brought back to the top, under the page's sticky bar (the li's scroll margin) */
    const li = row?.closest("li");
    if (!row || !li) return;
    const under = parseFloat(getComputedStyle(li).scrollMarginTop) || 0;
    li.scrollIntoView({ block: row.getBoundingClientRect().top < under ? "start" : "nearest", behavior: "smooth" });
  }, [view, done]);

  /* One form open at a time, right under its row: opening another closes the first, the open one's row closes it. */
  const open = (i: number) => {
    /* The store design task is its own full-screen page, the designer. */
    if (i === 5) return leaveFirst(() => router.push("/design"));
    /* the open one closes: what he typed in it is asked about first (leaveGuard.ts) */
    leaveFirst(() => {
      reveal.current = i;
      /* a task opened or closed: its Save starts fresh */
      stepSave.reset();
      setWhy("");
      saw.current = kindNow("setup") ?? now;
      setOpened(saw.current);
      setView((v) => (v === i ? null : i));
    });
  };

  const finish = async (index: number, patch: Partial<Store>, also: DesignOp[] = [], by?: (setup: Op[]) => Promise<Outcome>): Promise<Outcome | undefined> => {
    const was = saw.current;
    const mine = withFields("setup", was, fieldsOf(patch));
    let r: Outcome | undefined;
    setWhy("");
    const ok = await stepSave.run(async () => {
      const step = ({ [STEP.store]: 1, [STEP.contact]: 2, [STEP.delivery]: 5 } as const)[index];
      const diff = changed("setup", was, mine);
      r = await (by ? by(diff ? [{ op: "set", kind: "setup", id: ONE, ...diff }] : []) : index === STEP.link ? sendOnLast("setup", "link", (did: readonly LinkOp[]) => linkOp(did.at(-1)?.slug ?? was.slug, patch.slug ?? "")) : change("setup", was, mine, { also: [...(step ? [stepOp(step)] : []), ...also] }));
      /* kept, or changed elsewhere: his next Save goes from what is there now, and the step shows it with what he changed */
      if (r.result === "ok" || r.result === "changed") {
        const there = kindNow("setup") ?? was;
        saw.current = there;
        setOpened({ ...onTop("setup", was, mine, there), delivery: deliveryOnTop(was.delivery, mine.delivery, there.delivery) });
        setHere((x) => ({ logo: patch.logo ?? x.logo, proofs: patch.shipping?.proofs ?? x.proofs }));
      }
      return r.result === "ok";
    });
    if (r && r.result !== "ok") {
      const taken = r.result === "refused" && (r.code === "slug-taken" || r.code === "slug-reserved");
      /* the link's own field says it */
      if (taken) stepSave.reset();
      else setWhy((r.result === "refused" && r.missing && notSavedText(lang, r.missing, r.why)) || notKept[lang][r.result]);
    }
    if (!ok) return r;
    pushNotification("taskDone", { task: String(index) });
    /* its form closes once its button says "Saved" */
    setTimeout(() => {
      if (viewNow.current !== index) return;
      reveal.current = index;
      setView(null);
    }, SAVED_CLOSE_MS);
    return r;
  };

  const doneCount = shown.filter(Boolean).length;
  /* Every step done and the store can sell (safeOrder readyToSell): the setup is over, so its heading and steps go and
     only the store's card stays (owner, 22 Dec 2026). What the steps asked is changed on its own pages from then on (the
     store designer, Store link, Products, Delivery options, Wallet). Something still missing to sell: the steps stay, as
     that is where he fixes it. A step still open (its save on its way, or refused) keeps the page until it closes. */
  const sell = useSellReady({ proof: true });
  const over = doneCount >= TOTAL_TASKS && !!slug && !(sell.read && !sell.ok) && view === null;

  /* the steps copy it into their own state as they open, and again after a Save */
  const store = useMemo(() => storeOf(opened, here), [opened, here]);
  const stepBody = (i: number) =>
    i === 0 ? <IdentityStep store={store} onSave={(p, also) => finish(0, p, also)} />
    : i === 1 ? <ServiceStep store={store} onSave={(p, also) => finish(1, p, also)} />
    : i === 2 ? <LinkStep store={store} onSave={(p) => finish(2, p)} />
    : i === 3 ? <ProductStep store={store} onSave={(p, also, by) => finish(3, p, also, by)} />
    : <ShippingStep store={store} onSave={(p) => finish(4, p)} />;

  return (
    <div className="dash min-h-screen bg-page">
      <DashboardBar active="home" subtabs={[c.summary]} activeSub={0} />

      <main data-lang-fade className={`mx-auto max-w-[1720px] px-5 py-10 md:px-10 ${TWO_TONE}`}>
        {over ? (
          <LiveMoment slug={slug} />
        ) : (
          <>
        <div className="flex items-end justify-between gap-4">
          <h1 className="text-xl font-extrabold sm:text-2xl">{c.title}</h1>
          <span dir="ltr" className="text-lg font-bold text-muted">{doneCount}/{TOTAL_TASKS}</span>
        </div>

        <ul className="mt-8 space-y-3">
          {c.tasks.map((task, i) => {
            const isOpen = view === i;
            const state = shown[i] ? c.taskDone : c.taskNotDone;
            return (
              <li key={task.title} className="scroll-mt-36 lg:scroll-mt-24">
                <button
                  id={`ob-row-${i}`}
                  type="button"
                  onClick={() => open(i)}
                  aria-expanded={i < 5 ? isOpen : undefined}
                  aria-controls={isOpen ? `ob-task-${i}` : undefined}
                  className={`flex w-full items-center gap-3.5 border bg-card px-4 py-4 text-start transition duration-300 sm:px-5 ${
                    isOpen ? "rounded-t-2xl border-brand" : "rounded-2xl border-fg/15 hover:-translate-y-0.5 hover:border-brand hover:shadow-md"
                  }`}
                >
                  <TwoTone icon={rowIcons[i]} />
                  <span className="min-w-0 flex-1 font-bold">
                    {task.title}
                    {needsProof && i === SHIP_STEP - 1 && <span className="mt-0.5 block text-xs font-medium text-amber-700">{c.shipping.proofMissing}</span>}
                  </span>
                  <span title={state} className="grid place-items-center">
                    <TaskCheck done={shown[i]} />
                    <span className="sr-only">{state}</span>
                  </span>
                  {/* closed: points to the line's end (‹ in Arabic, › in English); open: points down */}
                  <span
                    aria-hidden="true"
                    className={`grid h-8 w-8 shrink-0 place-items-center rounded-full transition duration-300 ${isOpen ? "rotate-0 text-primary" : "-rotate-90 text-muted rtl:rotate-90"}`}
                  >
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M6 9L12 15L18 9" />
                    </svg>
                  </span>
                </button>
                {isOpen && (
                  <div
                    ref={stepBox}
                    id={`ob-task-${i}`}
                    role="region"
                    aria-labelledby={`ob-row-${i}`}
                    className="animate-[fadeIn_0.35s_ease] rounded-b-2xl border border-t-0 border-brand bg-card px-4 pb-6 pt-5 sm:px-7 [&>*:first-child]:mt-0"
                  >
                    <StepSave.Provider value={{ ...stepSave, why }}>{stepBody(i)}</StepSave.Provider>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
          </>
        )}
      </main>
    </div>
  );
}
