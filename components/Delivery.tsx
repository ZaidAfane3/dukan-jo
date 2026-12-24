"use client";

import { useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { brandName, content } from "./content";
import { DashboardBar } from "./DashboardBar";
import { pageLocal } from "./pageStorage";
import { isJordanMobile, savedMobile, typedAnyPhone } from "./phone";
import { cleanLine, cleanLines, isPickupAddress, visibleLength } from "./safe";
import { hasErrors, RequiredMark, RequiredNote, requiredNote } from "./Required";
import { PaymentMark } from "./PaymentMethodIcon";
import { ammanFirst, inLang, KNOWN_CITIES, ownCities, PAYMENTS, OWN_SPEED_LIMITS, sameDayPast, savedCities, savedFreeOwn, savedOwnSpeeds, shipSpeeds, speedKey, type OwnSpeed, type Payment } from "./safeOrder";
import { LEVEL_NAMES, SHIP_LEVELS, type Bi, type DeliveryRules, type PublicSettings } from "./diwan/platformSettings";
import { ClockMark, CountUp, hourWords, SpeedChoice } from "./ShipSpeed";
import { usePrefs } from "./Prefs";
import { shipCityShown, shipServes, shipWords, STORE_PAYS, storePays, usePublicSettings, useSettingsChecked } from "./platformPublic";
import type { SavedSetup } from "./setup";
import { withFields } from "./store/apply";
import { change, kindNow, undone, useKind } from "./store/memory";
import { deliveryOnTop, flatSetup, type SetupValue } from "./store/setup";
import { KindFailed, notKept } from "./store/words";
import type { Outcome } from "./store/backend";
import { same } from "./store/item";
import { DashSkeleton } from "./DashSkeleton";
import { typedMoney } from "./records";
import { cleanMoney } from "./safe";
import { ACCOUNT_LIMITS } from "./safeAccount";
import { approvedForPhone, hasUsableProof, MAX_PROOFS, ProofRows, proofsInPlay, ProofsUnread, syncProofPartner, unreadWords, usePartnerProofs } from "./partnerProofs";
import { dropUndos, offerUndo } from "./undo";
import type { Lang } from "./content";
import { usePageTitle } from "./pageTitle";
import { demoActive } from "./demoSandbox";
import { TOUR_COURIER_KEY, type TourCourier } from "./demoData";
import { FileDrop } from "./FileDrop";
import { notSavedText, sellCheck, sellWords, storeLiveNow } from "./ReadyToSell";
import { useLeaveGuard } from "./leaveGuard";
import { StatefulButton } from "./StatefulButton";
import { useSaid, useSending } from "./useSending";
import { moneyText, jodText, currencyWord } from "./moneyText";
import { ScooterArt, StallArt, TickMark, VanArt, WarnMark } from "./deliveryOptionsArt";
import "./deliveryOptions.css";
import { MultiSelect } from "./dash/Select";
import { useStoreLanguage } from "./storefront/storeLanguageNow";
import { Jod } from "./Jod";
import { PAY_WORDS } from "./orderWords";
import { ANY_PHONE_MAX } from "./phone";

/* The delivery options a merchant chose in setup. Until now there was no place to change them. With his own delivery
   partner he can also add or remove the partner's proof here, the same files as in the setup's shipping step: they go
   to Bastah's team to check (components/partnerProofs.tsx). */

const card = "rounded-2xl bg-card shadow-sm ring-1 ring-fg/10";
const field =
  "w-full rounded-xl border border-control bg-card px-4 text-sm outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/25";
/* a field with a mistake in it */
const bad = "!border-rose-500 focus:!ring-rose-500/25";

const words = {
  en: { title: "Delivery options", sub: "Change how your orders reach customers. Your choice here is what customers and your team see.", save: "Save changes", saved: "Saved", notSet: "Customers can't order delivery until you choose how you deliver.", fee: "Delivery fee per order (JOD)", feeHint: "What customers pay for delivery at checkout. Write 0 if delivery is free.", feeEmpty: "Enter the delivery fee. Write 0 if delivery is free.", feeBad: "Enter an amount from 0 to {max} JOD, with up to 3 decimals.", waiting: "Customers can't choose delivery with your own shipping yet: the Bastah team must first approve a proof for this partner (below). Until then your checkout offers pickup only, if you turn it on below.", newPartner: "An approval is for the partner it was sent for. If you change to another partner or their phone number, send a new proof: your own shipping waits until the Bastah team approves it.", courierNote: "Notes for the courier", courierNotePh: "e.g. use the side door, call before arriving", courierNoteHint: "Bastah Ship's courier sees this each time he picks up your orders. Optional." },
  ar: { title: "خيارات التوصيل", sub: "غيّر طريقة وصول طلباتك إلى عملائك. ما تختاره هنا هو ما يراه عملاؤك وفريقك.", save: "حفظ التغييرات", saved: "تم الحفظ", notSet: "لا يستطيع العملاء طلب التوصيل حتى تختار طريقة التوصيل.", fee: "رسوم التوصيل لكل طلب (د.أ)", feeHint: "ما يدفعه العميل للتوصيل عند إتمام الطلب. اكتب 0 إن كان التوصيل مجانيًا.", feeEmpty: "اكتب رسوم التوصيل. اكتب 0 إن كان التوصيل مجانيًا.", feeBad: "اكتب مبلغًا من 0 إلى {max} د.أ، بثلاث خانات عشرية على الأكثر.", waiting: "لا يستطيع العملاء اختيار التوصيل بطريقة شحنك الخاصة بعد: يجب أن يوافق فريق بسطة أولًا على إثبات لهذه الجهة (في الأسفل). حتى ذلك الحين يعرض متجرك عند الطلب الاستلام من المتجر فقط، إن فعّلته في الأسفل.", newPartner: "الموافقة تخص الجهة التي أُرسل الإثبات لها. إن غيّرت جهة التوصيل أو رقم هاتفها فأرسل إثباتًا جديدًا: يبقى شحنك الخاص متوقفًا حتى يوافق عليه فريق بسطة.", courierNote: "ملاحظات لمندوب التوصيل", courierNotePh: "مثلًا: الباب الجانبي، اتصل قبل الوصول", courierNoteHint: "يراها مندوب شحن بسطة في كل مرة يستلم فيها طلباتك. اختياري." },
};


type Mode = "own" | "seen";
type Saved = SetupValue["delivery"];

/* the undo note at the bottom (UndoToast.tsx): the one thing a save changed, or "saved" when it changed several */
const undoWords: Record<Lang, { saved: string; mode: (m: string) => string; pickupOn: string; pickupOff: string; fee: (n: number) => string; city: (c: string) => string; partner: (n: string) => string; cities: string; speeds: string; free: string; courierNote: string }> = {
  en: {
    saved: "Delivery options saved",
    mode: (m) => `Delivery changed to: ${m}`,
    pickupOn: "Pickup from your store turned on",
    pickupOff: "Pickup from your store turned off",
    fee: (n) => `Delivery fee changed to ${n} JOD`,
    city: (c) => `Pickup city changed: ${c}`,
    partner: (n) => `Delivery partner changed: ${n}`,
    cities: "Delivery cities changed",
    speeds: "Delivery speeds changed",
    free: "Free delivery speeds changed",
    courierNote: "Notes for the courier changed",
  },
  ar: {
    saved: "حُفظت خيارات التوصيل",
    mode: (m) => `تغيّر التوصيل إلى: ${m}`,
    pickupOn: "فُعّل الاستلام من المتجر",
    pickupOff: "أُوقف الاستلام من المتجر",
    fee: (n) => `تغيّرت رسوم التوصيل إلى ${n} د.أ`,
    city: (c) => `تغيّرت مدينة الاستلام: ${c}`,
    partner: (n) => `تغيّر شريك التوصيل: ${n}`,
    cities: "تغيّرت مدن التوصيل",
    speeds: "تغيّرت سرعات التوصيل",
    free: "تغيّرت السرعات التي يشملها التوصيل المجاني",
    courierNote: "تغيّرت ملاحظات مندوب التوصيل",
  },
};
/* sends the options changed from `was` to `now` */
const put = (was: Saved, now: Saved): Promise<Outcome> => {
  const setup = kindNow("setup");
  return setup ? change("setup", { ...setup, delivery: was }, { ...setup, delivery: now }) : Promise.resolve({ result: "offline" });
};
const allCities = { en: content.en.onboarding.shipping.allCities, ar: content.ar.onboarding.shipping.allCities };
/** What a save of the delivery options changed, in his language */
function savedLabel(a: Saved, b: Saved): (l: Lang) => string {
  const x = a.shipping;
  const y = b.shipping;
  const changes: ((l: Lang) => string)[] = [];
  if (!!a.pickup !== !!b.pickup) changes.push((l) => (b.pickup ? undoWords[l].pickupOn : undoWords[l].pickupOff));
  if (y && x?.mode !== y.mode) changes.push((l) => undoWords[l].mode(content[l].onboarding.shipping.modes[y.mode === "own" ? 0 : 1].title));
  else if (x && y) {
    if (x.city !== y.city || x.address !== y.address) changes.push((l) => undoWords[l].city(inLang(y.city, allCities, l)));
    if (x.name !== y.name || x.phone !== y.phone || x.kind !== y.kind) changes.push((l) => undoWords[l].partner(y.name));
    if ((x.fee ?? 0) !== (y.fee ?? 0)) changes.push((l) => undoWords[l].fee(y.fee ?? 0));
    if (ownCities(x.cities).en.join() !== ownCities(y.cities).en.join()) changes.push((l) => undoWords[l].cities);
    if (JSON.stringify(savedOwnSpeeds(x.options)) !== JSON.stringify(savedOwnSpeeds(y.options))) changes.push((l) => undoWords[l].speeds);
    if (JSON.stringify(x.free) !== JSON.stringify(y.free)) changes.push((l) => undoWords[l].free);
    if ((x.courierNote ?? "") !== (y.courierNote ?? "")) changes.push((l) => undoWords[l].courierNote);
  }
  return changes.length === 1 ? changes[0] : (l) => undoWords[l].saved;
}

export function Delivery() {
  const { lang } = usePrefs();
  const setup = useKind("setup");
  /* the page's title is there while it waits */
  usePageTitle(`${brandName(lang)} | ${words[lang].title}`);
  if (setup.state === "loading") return <DashSkeleton variant="delivery" />;
  if (setup.state === "failed")
    return (
      <div className="dash min-h-screen bg-page">
        <DashboardBar active="store" subtabs={[words[lang].title]} activeSub={0} />
        <KindFailed lang={lang} className="px-5 py-8 md:px-10" />
      </div>
    );
  return <DeliveryForm now={setup.value.delivery} />;
}

/** `now`: the delivery options as they are saved now */
function DeliveryForm({ now }: { now: Saved }) {
  const { lang } = usePrefs();
  const w = words[lang];
  /* Bastah Ship's price, pickup cities and points are the ones Bastah's staff set in Diwan */
  const platform = usePublicSettings();
  const s = { ...content[lang].onboarding.shipping, ...shipWords(platform, lang) };
  /* the server's settings are in: only then is a city missing from the list really gone */
  const checked = useSettingsChecked();
  const seenNote = s.priceNote.trim();
  const seenPoints = s.features.map((p) => p.trim()).filter(Boolean);

  const [ready, setReady] = useState(false);
  /* the options his form started from */
  const [saw, setSaw] = useState<Saved>(now);
  const [mode, setMode] = useState<Mode | null>(null);
  const [pickup, setPickup] = useState(false);
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  /* with Bastah Ship: his standing note for its courier at pickup (optional) */
  const [courierNote, setCourierNote] = useState("");
  const [kind, setKind] = useState(0);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  /* His own courier's fee as he types it: it must be filled (0 is free). A store that never set one starts empty, so a
     save never turns it into "free" without him writing 0 */
  const [fee, setFee] = useState("");
  /* the cities his own courier delivers to (English names); every city until he chooses */
  /* none picked until he picks (owner, 18 Dec 2026: "by default cities he delivers to isn't selected") */
  const [cities, setCities] = useState<string[]>([]);
  /* with his own courier: his own delivery options as he edits them (prices as typed), and the ones his free delivery
     covers (undefined until he chooses: Diwan's default) */
  const [opts, setOpts] = useState<OptDraft[]>([]);
  const [ownFree, setOwnFree] = useState<string[] | undefined>(undefined);
  /* Each mistake shows under its own field */
  const [errors, setErrors] = useState<{ city?: string; address?: string; name?: string; phone?: string; fee?: string; cities?: string; options?: string; proof?: string }>({});
  /* the Save button shows the save reaching the server (StatefulButton.tsx) */
  const saving = useSending();
  /* the save was stopped: it would leave his live store without a way for customers to get their orders */
  const [liveBlock, setLiveBlock] = useState(false);
  const proof = usePartnerProofs([], s, lang);
  /* the proof he was asked for arrived (its upload finished): the red line under the field goes */
  useEffect(() => {
    if (!proof.busy && hasUsableProof(proof.proofs, phone)) setErrors((x) => (x.proof ? { ...x, proof: undefined } : x));
  }, [proof.busy, proof.proofs, phone]);
  /* his files loaded after all: the line that asked him to wait for them goes */
  useEffect(() => {
    if (proof.ready) setErrors((x) => (x.proof === unreadWords[lang].save ? { ...x, proof: undefined } : x));
  }, [proof.ready, lang]);

  /* the form as last filled or saved, to know what he changed since (the city by its English name: it follows the page's
     language by itself) */
  const [filled, setFilled] = useState(0);
  const [kept, setKept] = useState("");
  const typed = JSON.stringify([mode, pickup, inLang(city, { en: content.en.onboarding.shipping.allCities, ar: content.ar.onboarding.shipping.allCities }, "en"), address, courierNote, kind, name, phone, fee, cities, opts, ownFree]);
  useEffect(() => {
    if (filled) setKept(typed);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the form was filled or saved
  }, [filled]);
  const changedNow = useRef(false);
  changedNow.current = kept !== "" && typed !== kept;
  useLeaveGuard(kept !== "" && typed !== kept);
  /* why the last save was not kept, until he changes something */
  const [why, sayWhy] = useSaid(typed);

  /* the form shows the saved delivery options (when the page opens, and after an undo), or his words on top of newer ones
     (`there`), which stay not saved */
  const fill = (v: Saved, there: Saved = v) => {
    if (same(v, there)) setFilled((n) => n + 1);
    setSaw(there);
    setPickup(v.pickup);
    setErrors({});
    if (v.shipping) {
      setMode(v.shipping.mode);
      setCity(inLang(v.shipping.city, { en: content.en.onboarding.shipping.allCities, ar: content.ar.onboarding.shipping.allCities }, lang));
      setAddress(v.shipping.address);
      setCourierNote(v.shipping.courierNote ?? "");
      if (v.shipping.mode === "own") {
        setKind(v.shipping.kind);
        setName(v.shipping.name);
        setPhone(v.shipping.phone);
        setFee(v.shipping.fee !== undefined ? String(v.shipping.fee) : "");
        setCities(savedCities(v.shipping.cities));
        const saved = savedOwnSpeeds(v.shipping.options);
        setOpts(saved.map((o) => ({ ...o, price: String(o.price) })));
        setOwnFree(savedFreeOwn(v.shipping.free, saved));
      } else if (demoActive()) {
        /* the tour store ships with Bastah Ship; its own courier is filled in too, for a visitor who switches to it */
        try {
          const c = JSON.parse(localStorage.getItem(TOUR_COURIER_KEY) ?? "null") as TourCourier | null;
          if (c) {
            setKind(c.kind);
            setName(c.name);
            setPhone(c.phone);
            setFee(String(c.fee));
            setCities(savedCities(c.cities));
          }
        } catch {
          /* the courier's fields stay empty */
        }
      }
    } else setMode(null);
  };
  /* (and as they were changed elsewhere since, unless he is changing them here) */
  useEffect(() => {
    if (!changedNow.current && saving.state !== "loading") fill(now);
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now]);
  /* a link to his own courier's
     proofs (#courier-proof, from that list or the top bar's proof mark): they show once the setup is read, so the page
     scrolls to them then */
  /* the link opens the proofs' part even when he folded it shut (a shut part's insides can't be reached); once only:
     the part then stays open (Fold's must) and he can fold it again */
  const [proofLinked, setProofLinked] = useState(false);
  useEffect(() => {
    const hash = ready ? window.location.hash : "";
    if (hash !== "#courier-proof") return;
    setProofLinked(true);
    requestAnimationFrame(() => {
      document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" });
      setProofLinked(false);
    });
  }, [ready]);
  /* only this page can put the options back in its form: its undo goes when it closes */
  useEffect(() => () => dropUndos("delivery"), []);

  /* the page language can arrive after the setup is loaded: the city follows it */
  useEffect(() => setCity((old) => inLang(old, { en: content.en.onboarding.shipping.allCities, ar: content.ar.onboarding.shipping.allCities }, lang)), [lang]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving.state === "loading") return;
    let shipping: SavedSetup["shipping"] = null;
    const next: typeof errors = {};
    if (mode === "seen") {
      /* a city Bastah Ship no longer serves is never saved again: he chooses one it serves */
      if (!city || !shipServes(platform, city)) next.city = s.errCity;
      if (!isPickupAddress(address)) next.address = s.errAddress;
      /* a city Diwan renamed since he chose it is saved under its name now (what the picker shows) */
      shipping = { mode: "seen", kind: 0, name: s.seenName, phone: "", city: shipCityShown(platform, city, lang) || city, address: cleanLine(address, 120), ...(cleanLines(courierNote, ACCOUNT_LIMITS.courierNote).trim() ? { courierNote: cleanLines(courierNote, ACCOUNT_LIMITS.courierNote).trim() } : {}) };
    } else if (mode === "own") {
      if (visibleLength(name) < 2) next.name = s.errName;
      if (!isJordanMobile(phone)) next.phone = s.phoneInvalid;
      /* the same money rule as every amount he saves; it must be written (0 for free) */
      const amount = cleanMoney(fee, ACCOUNT_LIMITS.shipFee);
      if (fee.trim() === "") next.fee = w.feeEmpty;
      else if (amount === "") next.fee = w.feeBad.replace("{max}", String(ACCOUNT_LIMITS.shipFee));
      if (!savedCities(cities).length) next.cities = cityWords[lang].none;
      /* each option of his own: a name in both languages, a price, and its time in both languages or in neither (the
         same rule the server reads them with: safeOrder savedOwnSpeeds) */
      if (opts.some((o) => !okOpt(o))) next.options = optWords[lang].bad.replace("{max}", String(OWN_SPEED_LIMITS.price));
      /* his own courier needs at least one proof sent for it (owner decision 2026-12-04), as in the setup's shipping step;
         a file still on its way, or the server's list not read yet, is waited for. Signed in only: in the tour the files
         stay in the browser and this page starts without the ones picked in setup */
      if (proof.sends) {
        if (proof.unread) next.proof = unreadWords[lang].save;
        else if (proof.busy || !proof.ready) next.proof = s.errProofWait;
        else if (!hasUsableProof(proof.proofs, phone)) next.proof = s.errProof;
      }
      /* the Bastah Ship pickup city, address and courier note saved before stay with it (only used while Bastah Ship is chosen), so
         switching back to Bastah Ship finds them filled */
      const was = saw.shipping;
      shipping = { mode: "own", kind, name: cleanLine(name, 60), phone: savedMobile(phone), city: was?.city ?? "", address: was?.address ?? "", ...(was?.courierNote ? { courierNote: was.courierNote } : {}), fee: Number(amount) || 0, cities: savedCities(cities), ...(opts.length ? { options: opts.map(optSaved) } : {}), ...(ownFree ? { free: ownFree.filter((id) => opts.some((o) => o.id === id)) } : {}) };
    }
    /* drawn now, so a part folded shut opens before the cursor goes into it (a shut part can't take the cursor) */
    flushSync(() => setErrors(next));
    const first = (["city", "address", "name", "phone", "fee", "cities", "options", "proof"] as const).find((k) => next[k]);
    if (first) {
      /* the first field with a mistake comes into view (centred, clear of the bar on top) with the cursor in it; a list
         of cities has no box of its own to type in, so its first input or button takes the cursor */
      const el = document.getElementById(`d-${first}`);
      const target = el && !el.matches("input, select, textarea, button") ? el.querySelector<HTMLElement>("input, select, textarea, button") ?? el : el;
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      target?.focus({ preventScroll: true });
      return;
    }
    const setup = kindNow("setup");
    if (!setup) return sayWhy(notKept[lang].offline);
    const goal: Saved = { pickup, shipping };
    /* a live store keeps a way for customers to get their orders: a change that takes away the last one is not sent
       (the server holds a save to the same rule). A store already without one (Diwan took Bastah Ship's cities away) can
       still save. */
    if (storeLiveNow() && sellCheck(platform, flatSetup({ ...setup, delivery: goal })).missing.includes("delivery") && !sellCheck(platform, flatSetup(setup)).missing.includes("delivery")) {
      setLiveBlock(true);
      return;
    }
    setLiveBlock(false);
    const before = saw;
    /* the form as it goes: words typed meanwhile stay, still not saved */
    const sent = typed;
    sayWhy("");
    const r = await saving.send(() => put(before, goal), (x) => x.result === "ok");
    if (r === undefined) return;
    /* the proofs still waiting for a check follow the partner's new name, also when a live store waits for one of them */
    if (shipping?.mode === "own" && (r.result === "ok" || (r.result === "refused" && r.missing))) syncProofPartner(shipping.name, shipping.kind);
    const after = kindNow("setup")?.delivery ?? goal;
    if (r.result !== "ok") {
      /* changed elsewhere: what he changed stays, on what is there now, and his next save goes over it */
      if (r.result === "changed") fill(deliveryOnTop(before, withFields("setup", setup, { delivery: goal }).delivery, after), after);
      return sayWhy((r.result === "refused" && r.missing && notSavedText(lang, r.missing, r.why)) || notKept[lang][r.result]);
    }
    setSaw(after);
    setKept(sent);
    if (same(before, after)) return;
    /* an Undo puts the options back as they were before this save, unless they were saved again since (another tab, the setup) */
    offerUndo({
      scope: "delivery",
      label: savedLabel(before, after),
      undo: async () => {
        const back = await put(after, before);
        if (back.result !== "ok") return undone(back);
        if (before.shipping?.mode === "own" && (before.shipping.name !== after.shipping?.name || before.shipping.kind !== after.shipping?.kind)) syncProofPartner(before.shipping.name, before.shipping.kind);
        /* words typed since that save stay, still not saved */
        const there = kindNow("setup")?.delivery ?? before;
        if (changedNow.current) setSaw(there);
        else fill(there);
        saving.reset();
        return true;
      },
    });
  };

  /* the owner's delivery options design (deliveryOptions.css, deliveryOptionsArt.tsx, 16 Dec 2026), its script ported:
     `is-on` on the chosen card and on the pickup row when ticked; the entrance (cards rise, the van and the scooter drive
     in, the pickup row follows) once when the page opens; `is-picked` nudges the vehicle of a card just chosen and bumps
     the stall when pickup is ticked. With reduce motion nothing moves (and the CSS stops every animation). */
  const [play, setPlay] = useState(" is-waiting");
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setPlay("");
    setPlay(" is-playing");
    const t = window.setTimeout(() => setPlay(""), 1700);
    return () => window.clearTimeout(t);
  }, []);
  const ownCard = useRef<HTMLLabelElement>(null);
  const seenCard = useRef<HTMLLabelElement>(null);
  const pickupRow = useRef<HTMLLabelElement>(null);
  const [picked, setPicked] = useState<{ el: "own" | "seen" | "pickup"; n: number } | null>(null);
  /* after React drew the new `is-on` (its class change takes an old is-picked away, as the script does), the class is
     taken off and put back so the move plays again each time */
  useEffect(() => {
    const el = picked && { own: ownCard, seen: seenCard, pickup: pickupRow }[picked.el].current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.classList.remove("is-picked");
    void el.getBoundingClientRect();
    el.classList.add("is-picked");
  }, [picked]);
  const pick = (v: Mode) => {
    /* the red words were about the other way's boxes */
    if (v !== mode) setErrors({});
    setLiveBlock(false);
    setMode(v);
    setPicked((x) => ({ el: v, n: (x?.n ?? 0) + 1 }));
  };

  return (
    <div className="dash min-h-screen bg-page">
      <DashboardBar active="store" subtabs={[w.title]} activeSub={0} />
      <main data-lang-fade className="mx-auto max-w-[1720px] space-y-5 px-5 py-8 md:px-10">
        {/* beside the form, with Bastah Ship chosen: how his customers pick a delivery speed at checkout */}
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,42rem)_minmax(0,26rem)]">
        <form onSubmit={save} noValidate className={`${card} flex max-w-2xl flex-col gap-5 p-5 sm:p-7`}>
          {/* the owner's form (.do): the heading, the warning and the two picture cards. The fields each choice asks
              for sit outside the .do blocks (its CSS hides every input inside one: the real radios and checkbox) */}
          {/* has-method: a choice is saved, so the warning is not shown (the page's own rule: it goes once he saved one) */}
          <div className={`do${ready && saw.shipping ? " has-method" : ""}${play}`}>
            <h1 className="do-title">{w.title}</h1>
            <p className="do-sub">{w.sub}</p>
            {/* no choice saved: nothing is chosen for him and nothing delivers by default (owner, 16 Dec 2026): he picks
                Bastah Ship or his own courier below, neither one pre-selected */}
            {ready && !saw.shipping && <p className="do-warn" role="status"><WarnMark />{w.notSet}</p>}
            {mode && hasErrors(errors) && <RequiredNote text={requiredNote[lang]} show />}
            <fieldset className="do-methods">
              <legend>{s.modeTitle}</legend>
              <div className="do-cards">
                <label ref={ownCard} className={`do-card${mode === "own" ? " is-on" : ""}`} style={{ "--do-k": 0 } as React.CSSProperties}>
                  <span className="do-pic">
                    <VanArt />
                  </span>
                  <span className="do-body">
                    <span className="do-row">
                      <input type="radio" name="mode" value="own" checked={mode === "own"} onChange={() => pick("own")} />
                      <span className="do-radio"></span>
                      <span className="do-text"><strong>{s.modes[0].title}</strong><span>{s.modes[0].desc}</span></span>
                    </span>
                  </span>
                </label>
                <label ref={seenCard} className={`do-card${mode === "seen" ? " is-on" : ""}`} style={{ "--do-k": 1 } as React.CSSProperties}>
                  <span className="do-pic">
                    <ScooterArt />
                  </span>
                  <span className="do-body">
                    <span className="do-row">
                      <input type="radio" name="mode" value="seen" checked={mode === "seen"} onChange={() => pick("seen")} />
                      <span className="do-radio"></span>
                      <span className="do-text"><strong>{s.modes[1].title}</strong><span>{s.modes[1].desc}</span></span>
                    </span>
                    {/* the price Bastah's staff set in Diwan, and the short line and the points they write there (Ship:
                        "What merchants read"), in the page's language; the line and the points left out when empty */}
                    <span className="do-more">
                      <span className="do-price">
                        {s.free ? <b>{s.price}</b> : <><Jod n={platform.dukkan_ship.price} lang={lang} numAs="b" curAs="span" /> {s.perOrder}</>}
                      </span>
                      {seenNote && <span className="do-note">{seenNote}</span>}
                    </span>
                    {seenPoints.length > 0 && (
                      <ul className="do-feats">
                        {seenPoints.map((p) => (
                          <li key={p}><TickMark />{p}</li>
                        ))}
                      </ul>
                    )}
                  </span>
                </label>
              </div>
            </fieldset>
          </div>

          {mode === "seen" && (
            <div className="space-y-4">
              {/* his saved pickup city was taken off Bastah Ship's list in Diwan: kept as saved (nothing changes behind his back)
                  until he chooses another one here */}
              {checked && !shipServes(platform, city) && <CityGone text={s.cityGone} city={city} />}
              <div>
                <label htmlFor="d-city" className="mb-2 block text-sm font-semibold">{s.cityLabel}<RequiredMark /></label>
                <select id="d-city" aria-required aria-invalid={!!errors.city} aria-describedby={checked && !shipServes(platform, city) ? "d-city-gone" : undefined} value={shipCityShown(platform, city, lang)} onChange={(e) => { setCity(e.target.value); setErrors((x) => ({ ...x, city: undefined })); }} className={`${field} h-11 ${errors.city ? bad : ""}`}>
                  <option value="">{s.cityPh}</option>
                  {/* only the cities Bastah Ship serves now */}
                  {s.cities.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                {errors.city && <p className="mt-1.5 text-xs text-rose-600">{errors.city}</p>}
              </div>
              <div>
                <label htmlFor="d-address" className="mb-2 block text-sm font-semibold">{s.addressLabel}<RequiredMark /></label>
                <input id="d-address" aria-required aria-invalid={!!errors.address} value={address} onChange={(e) => { setAddress(e.target.value); setErrors((x) => ({ ...x, address: undefined })); }} placeholder={s.addressPh} maxLength={ACCOUNT_LIMITS.address} className={`${field} h-11 ${errors.address ? bad : ""}`} />
                {errors.address && <p className="mt-1.5 text-xs text-rose-600">{errors.address}</p>}
              </div>
              {/* his standing note for Bastah Ship's courier at pickup (owner, 16 Dec 2026): shown to Bastah Ship on each
                  of his pickups (Diwan > Bastah Ship's orders); optional */}
              <div>
                <label htmlFor="d-courier-note" className="mb-2 block text-sm font-semibold">{w.courierNote}</label>
                <textarea id="d-courier-note" value={courierNote} onChange={(e) => setCourierNote(e.target.value)} rows={2} maxLength={ACCOUNT_LIMITS.courierNote} placeholder={w.courierNotePh} className={`${field} h-auto resize-none py-2.5`} />
                <p className="mt-1.5 text-xs text-muted">{w.courierNoteHint}</p>
              </div>
              <Fold k="speeds" title={speedWords[lang].title}><SpeedList lang={lang} platform={platform} /></Fold>
            </div>
          )}

          {mode === "own" && (
            <div className="space-y-4">
              {/* his own shipping is offered to customers only once Bastah's team approved a proof for it (server/courierProof.ts):
                  for this courier, by its phone as typed here (an approval for an earlier courier doesn't count) */}
              {proof.sends && proof.ready && !proof.proofs.some((f) => approvedForPhone(f, phone)) && (
                <p role="status" className="rounded-xl bg-amber-500/15 px-4 py-2.5 text-sm font-medium text-amber-900">{w.waiting}</p>
              )}
              <div>
                <p className="mb-2 text-sm font-semibold">{s.whoLabel}</p>
                <div className="flex gap-2">
                  {s.kinds.map((k, i) => (
                    <button key={k} type="button" aria-pressed={kind === i} onClick={() => setKind(i)} className={`h-11 flex-1 rounded-xl border text-sm font-semibold transition ${kind === i ? "border-primary bg-primary/10 text-primary" : "border-fg/15 hover:bg-soft"}`}>
                      {k}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label htmlFor="d-name" className="mb-2 block text-sm font-semibold">{s.nameLabels[kind]}<RequiredMark /></label>
                <input id="d-name" aria-required aria-invalid={!!errors.name} value={name} onChange={(e) => { setName(e.target.value); setErrors((x) => ({ ...x, name: undefined })); }} placeholder={s.namePhs[kind]} maxLength={ACCOUNT_LIMITS.shipName} className={`${field} h-11 ${errors.name ? bad : ""}`} />
                {errors.name && <p className="mt-1.5 text-xs text-rose-600">{errors.name}</p>}
              </div>
              <div>
                <label htmlFor="d-phone" className="mb-2 block text-sm font-semibold">{s.phoneLabels[kind]}<RequiredMark /></label>
                <input id="d-phone" dir="ltr" inputMode="tel" aria-required aria-invalid={!!errors.phone} value={phone} onChange={(e) => { setPhone(typedAnyPhone(e.target.value)); setErrors((x) => ({ ...x, phone: undefined })); }} maxLength={ANY_PHONE_MAX} placeholder="7X XXX XXXX" className={`${field} h-11 text-start ${errors.phone ? bad : ""}`} />
                {errors.phone ? <p className="mt-1.5 text-xs text-rose-600">{errors.phone}</p> : <p className="mt-1.5 text-xs text-muted">{s.phoneHint}</p>}
              </div>
              <div>
                <label htmlFor="d-fee" className="mb-2 block text-sm font-semibold">{w.fee}<RequiredMark /></label>
                <input id="d-fee" dir="ltr" inputMode="decimal" aria-required aria-invalid={!!errors.fee} aria-describedby="d-fee-note" value={fee} onChange={(e) => { setFee(typedMoney(e.target.value, 3)); setErrors((x) => ({ ...x, fee: undefined })); }} placeholder="0" className={`${field} h-11 max-w-[12rem] text-start ${errors.fee ? bad : ""}`} />
                <p id="d-fee-note" className={`mt-1.5 text-xs ${errors.fee ? "text-rose-600" : "text-muted"}`}>{errors.fee ?? w.feeHint}</p>
              </div>
              <Fold k="cities" title={cityWords[lang].label} open={!!errors.cities}><OwnCities lang={lang} id="d-cities" value={cities} onChange={(v) => { setCities(v); setErrors((x) => ({ ...x, cities: undefined })); }} error={errors.cities} /></Fold>
              <Fold k="options" title={optWords[lang].title} open={!!errors.options}><OwnOptions lang={lang} rules={platform.dukkan_ship.rules} value={opts} onChange={(v) => { setOpts(v); setErrors((x) => ({ ...x, options: undefined })); }} free={ownFree} onFree={setOwnFree} error={errors.options} /></Fold>
              <Fold k="proof" title={s.proofLabel} required={proof.sends} open={!!errors.proof || !!proof.error || proofLinked}>
              <div id="courier-proof" className="scroll-mt-24">
                <p className="mb-1 text-sm font-semibold [.fold-bare_&]:sr-only">{s.proofLabel}{proof.sends && <RequiredMark />}</p>
                <p className="mb-1 text-xs text-muted">{s.proofHint}</p>
                {/* what counts as proof, by example: the papers Bastah's team approve (owner decision 2026-12-04) */}
                <p className="mb-1 text-xs text-muted">{s.proofExample}</p>
                <p className="mb-3 text-xs text-muted">{w.newPartner}</p>
                <FileDrop
                  lang={lang}
                  multiple
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  buttonId="d-proof"
                  invalid={!!errors.proof}
                  describedBy={errors.proof ? "d-proof-err" : undefined}
                  busy={proof.busy}
                  busyLabel={s.proofSending}
                  disabled={!proof.ready || proofsInPlay(proof.proofs) >= MAX_PROOFS}
                  label={s.proofAdd}
                  note={proof.ready && <span dir="ltr">{proofsInPlay(proof.proofs)}/{MAX_PROOFS}</span>}
                  onFiles={(picked) => void proof.add(picked, { name: cleanLine(name, ACCOUNT_LIMITS.shipName), kind, phone })}
                />
                {errors.proof && <p id="d-proof-err" className="mt-1.5 text-xs text-rose-600">{errors.proof}</p>}
                <p className="mt-2 text-xs text-muted">{s.proofLimit}</p>
                {proof.unread && <ProofsUnread lang={lang} onRetry={proof.retry} />}
                {proof.error && <p role="alert" className="mt-1 text-xs text-rose-600">{proof.error}</p>}
                <ProofRows proofs={proof.proofs} s={s} phone={phone} onRemove={(f) => void proof.remove(f)} />
                {proof.sends && <p className="mt-3 text-xs text-muted">{s.serverNote}</p>}
              </div>
              </Fold>
            </div>
          )}

          {/* the owner's pickup row with its small stall, the warning and Save: a .do block of its own, after the fields */}
          <div className={`do${play}`}>
            <label ref={pickupRow} className={`do-pickup${pickup ? " is-on" : ""}`}>
              <input
                type="checkbox"
                role="switch"
                checked={pickup}
                onChange={(e) => {
                  setPickup(e.target.checked);
                  setLiveBlock(false);
                  if (e.target.checked) setPicked((x) => ({ el: "pickup", n: (x?.n ?? 0) + 1 }));
                }}
              />
              {/* a show/hide switch, like the ways to pay above (owner, 18 Dec 2026: a switch reads better than a tick box) */}
              <span aria-hidden dir="ltr" className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${pickup ? "bg-ink" : "bg-fg/20"}`}>
                <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${pickup ? "left-[22px]" : "left-0.5"}`} />
              </span>
              <span className="do-text"><strong>{s.pickupLabel}</strong><span>{s.pickupHint}</span></span>
              <StallArt />
            </label>
            {(liveBlock || why) && <p role="alert" className="rounded-xl bg-rose-500/10 px-4 py-2.5 text-sm font-semibold text-rose-700">{liveBlock ? sellWords[lang].liveDelivery : why}</p>}
            <StatefulButton type="submit" state={saving.state} successText={w.saved} className="do-save">{w.save}</StatefulButton>
          </div>
        </form>
        {mode === "seen" && <div className="xl:sticky xl:top-24"><CheckoutPreview lang={lang} platform={platform} /></div>}
        </div>
        {/* the ways to pay are set in the Wallet («طرق الدفع»), not here as well (owner, 16 Dec 2026) */}
      </main>
    </div>
  );
}

/* The ways to pay a store takes: one switch per way, the ones Bastah has off greyed (Diwan decides those) */
export const payWords = {
  en: {
    title: "Ways to pay",
    sub: "Choose how customers can pay you at checkout.",
    /* a way to pay Bastah has off for now: «قريبًا» (owner, 18 Dec 2026) */
    unavailable: "Coming soon",
    none: "Customers can't place orders until you turn on at least one way to pay.",
    save: "Save",
    saved: "Saved",
    undo: "Ways to pay saved",
  },
  ar: {
    title: "طرق الدفع",
    sub: "اختر كيف يدفع لك العملاء عند إتمام الطلب.",
    /* the name once, in the page's language, beside its mark (owner, 15 Dec: never «كليك CliQ» next to the CliQ logo) */
    unavailable: "قريبًا",
    none: "لا يستطيع العملاء إتمام الطلب حتى تفعّل طريقة دفع واحدة على الأقل.",
    save: "حفظ",
    saved: "تم الحفظ",
    undo: "حُفظت طرق الدفع",
  },
};

/** The ways to pay he takes, one switch each (safeOrder orderPays: the checkout and the server offer only the ones Bastah
    has on that he turned on). A way Bastah has off is greyed and can't be turned on. The setup's shipping step shows the
    same switches. `id` goes on the first switch, where a mistake brings the cursor. */
export function PaysPicker({ lang, id, value, onChange, error }: { lang: Lang; id: string; value: Payment[]; onChange: (v: Payment[]) => void; error?: string }) {
  const t = payWords[lang];
  const on = storePays(usePublicSettings());
  return (
    <fieldset aria-describedby={`${id}-note`}>
      <legend className="mb-1 text-sm font-semibold">{t.title}<RequiredMark /></legend>
      <p id={`${id}-note`} className={`mb-3 text-xs ${error ? "text-rose-600" : "text-muted"}`}>{error ?? t.sub}</p>
      <div className={`divide-y divide-fg/10 rounded-xl border ${error ? "border-rose-500" : "border-fg/15"}`}>
        {STORE_PAYS.map((p, i) => {
          const avail = on.includes(p);
          const checked = avail && value.includes(p);
          return (
            <label key={p} className={`flex items-center justify-between gap-4 px-4 py-3 ${avail ? "cursor-pointer" : "cursor-not-allowed opacity-50"}`}>
              <span className="flex min-w-0 items-center gap-3">
                <span className="min-w-0">
                  <PaymentMark method={p} name={PAY_WORDS[p][lang]} size={22} className="text-sm font-semibold" />
                  {!avail && <span className="mt-0.5 block text-xs text-muted">{t.unavailable}</span>}
                </span>
              </span>
              <input id={i === 0 ? id : undefined} type="checkbox" role="switch" checked={checked} disabled={!avail} onChange={(e) => onChange(PAYMENTS.filter((x) => x === p ? e.target.checked : value.includes(x)))} className="peer sr-only" />
              <span aria-hidden dir="ltr" className="relative h-6 w-11 shrink-0 rounded-full bg-fg/20 transition-colors peer-checked:bg-ink peer-focus-visible:ring-2 peer-focus-visible:ring-primary/40 peer-checked:[&>span]:left-[22px]">
                <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all" />
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

const speedWords = {
  en: {
    title: "Delivery speeds",
    hint: "Your customer picks one of these at checkout. Bastah's team sets each speed's price, time and cities.",
    always: "Always on",
    off: "Not offered by Bastah right now",
    co: "How your customer picks at checkout",
    coCity: "Customer's city",
    coAria: "Delivery speed",
    fee: "Delivery fee",
    sameLate: "«Same day» shows for orders before {hour} Jordan time, and is back tomorrow.",
  },
  ar: {
    title: "سرعات التوصيل",
    hint: "يختار عميلك واحدة منها عند الدفع. يحدّد فريق بسطة سعر كل سرعة ومدتها ومدنها.",
    always: "مفعّل دائمًا",
    off: "غير متاحة الآن من بسطة",
    co: "هكذا يختار عميلك عند الدفع",
    coCity: "مدينة العميل",
    coAria: "سرعة التوصيل",
    fee: "رسوم التوصيل",
    sameLate: "«في نفس اليوم» يظهر للطلبات قبل {hour} بتوقيت الأردن، ويعود غدًا.",
  },
};
/* a speed's price, always with its three decimals, "4.000 JOD" */
const priceLine = (n: number, lang: Lang) => jodText(n, lang, { fils: true });

/** With Bastah Ship: «سرعات التوصيل», one card per speed with its name (words only, no picture: owner, 22 Dec 2026), time, cities and price. Only to read: every
    speed Bastah's team has on is offered to his customers, he can't switch one off (owner, 22 Dec 2026; the checkout and
    the server go by the same rule: safeOrder shipSpeeds). Nothing at all while Diwan has the speed choice off: Bastah
    Ship is then its one price. */
export function SpeedList({ lang, platform }: { lang: Lang; platform: Pick<PublicSettings, "dukkan_ship"> }) {
  const t = speedWords[lang];
  const ship = platform.dukkan_ship;
  if (!ship.levels.on) return null;
  return (
    <div className="grid gap-3">
      <div>
        <p className="mb-0.5 text-sm font-semibold [.fold-bare_&]:sr-only">{t.title}</p>
        <p className="text-xs text-muted">{t.hint}</p>
      </div>
      <ul aria-label={t.title} className="grid gap-2.5">
        {SHIP_LEVELS.map((k) => {
          const lv = k === "standard" ? null : ship.levels[k];
          if (lv && !lv.on) return null;
          const time = (lv ? lv.time : ship.levels.standard.time)[lang];
          const cityNames = ammanFirst(!lv || lv.cities === null ? ship.cities : ship.cities.filter((c) => lv.cities!.includes(c.en)), (c) => c.en).map((c) => c[lang]);
          return (
            <li key={k} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3.5 rounded-[18px] border border-fg/15 px-4 py-3.5">
              <span className="grid min-w-0 gap-1.5">
                <b className="text-[15px] font-bold leading-tight">{LEVEL_NAMES[k][lang]}</b>
                <span className="flex items-center gap-1.5 text-[12.5px] text-fg/75"><ClockMark />{time}</span>
                <span className="flex flex-wrap gap-1.5">
                  {cityNames.map((c) => <span key={c} className="rounded-full bg-soft px-2 text-[11px] font-semibold leading-[18px] text-muted">{c}</span>)}
                </span>
              </span>
              <span className="grid justify-items-end text-[21px] font-bold leading-none tabular-nums text-primary">
                <bdi>{moneyText(lv ? lv.price : ship.price, { fils: true })}</bdi>
                <small className="mt-1 text-[11px] font-semibold text-muted">{currencyWord(lang)}</small>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** «هكذا يختار عميلك عند الدفع»: the merchant sees his checkout's speed choice as his customers will, city by city (the
    same rule as the checkout and the server: safeOrder shipSpeeds). */
export function CheckoutPreview({ lang, platform }: { lang: Lang; platform: Pick<PublicSettings, "dukkan_ship"> }) {
  const t = speedWords[lang];
  const ship = platform.dukkan_ship;
  const [city, setCity] = useState(() => ship.cities.find((c) => c.en === "Amman")?.en ?? ship.cities[0]?.en ?? "");
  const [picked, setPicked] = useState<string>("standard");
  if (!ship.levels.on || !ship.cities.length) return null;
  const list = shipSpeeds(ship, city);
  const speed = list.find((x) => speedKey(x) === picked) ?? list[0];
  const late = sameDayPast(ship, city);
  return (
    <aside aria-live="polite" className={`${card} self-start p-5`}>
      <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-fg/10 px-3 py-1 text-xs font-bold"><span aria-hidden className="h-1.5 w-1.5 rounded-full bg-brand" />{t.co}</p>
      <div role="group" aria-label={t.coCity} className="mb-3 flex flex-wrap gap-1.5">
        {ammanFirst(ship.cities, (c) => c.en).map((c) => (
          <button key={c.en} type="button" aria-pressed={city === c.en} onClick={() => setCity(c.en)} className={`h-[30px] rounded-full border px-3 text-xs font-semibold transition-colors duration-300 ${city === c.en ? "border-dk-ink bg-dk-ink text-white" : "border-fg/10 text-muted hover:bg-soft"}`}>
            {c[lang]}
          </button>
        ))}
      </div>
      <SpeedChoice options={list} value={speedKey(speed)} onChange={setPicked} lang={lang} price={(o) => priceLine(o.fee, lang)} label={t.coAria} />
      <p className="mt-3.5 flex items-baseline justify-between border-t border-dashed border-fg/10 pt-3 text-[12.5px] text-muted">
        <span>{t.fee}</span>
        <b className="text-base font-bold tabular-nums text-fg"><bdi><CountUp value={speed.fee} format={(n) => priceLine(n, lang)} /></bdi></b>
      </p>
      {late && <p className="mt-2.5 text-[11.5px] leading-normal text-muted">{t.sameLate.replace("{hour}", hourWords(ship.levels.sameDay.cutoff, lang))}</p>}
    </aside>
  );
}

/* ---------------- his own courier's options ---------------- */

/** One of his own options as the page edits it: the price as typed */
type OptDraft = Omit<OwnSpeed, "price"> & { price: string };
const optLine = (v: string) => v.replace(/\s+/g, " ").trim();
const okOpt = (o: OptDraft) => {
  const n = (v: string) => visibleLength(optLine(v)) > 0 && optLine(v).length <= OWN_SPEED_LIMITS.name;
  const t = (v: string) => optLine(v).length <= OWN_SPEED_LIMITS.time;
  return n(o.name.ar) && n(o.name.en) && cleanMoney(o.price, OWN_SPEED_LIMITS.price) !== "" && t(o.time.ar) && t(o.time.en) && !visibleLength(optLine(o.time.ar)) === !visibleLength(optLine(o.time.en));
};
const optSaved = (o: OptDraft): OwnSpeed => ({ id: o.id, name: { en: cleanLine(o.name.en, OWN_SPEED_LIMITS.name), ar: cleanLine(o.name.ar, OWN_SPEED_LIMITS.name) }, price: Number(cleanMoney(o.price, OWN_SPEED_LIMITS.price)) || 0, time: { en: cleanLine(o.time.en, OWN_SPEED_LIMITS.time), ar: cleanLine(o.time.ar, OWN_SPEED_LIMITS.time) }, on: o.on });
/* a new option's id: "o" and a few letters and digits (safeOrder OWN_SPEED_ID) */
const newOptId = () => `o${Date.now().toString(36).slice(-6)}${Math.random().toString(36).slice(2, 5)}`;

const optWords = {
  en: {
    title: "More delivery options (optional)",
    hint: "Add options your courier offers, like a faster one. You write each one's name, price and time. Your fee above is always the standard option.",
    nameAr: "Name (Arabic)",
    nameEn: "Name (English)",
    price: "Price (JOD)",
    timeAr: "Delivery time (Arabic)",
    timeEn: "Delivery time (English)",
    timePh: "e.g. next day",
    on: "Offered",
    freeIt: "Free delivery covers it",
    remove: "Remove",
    add: "+ Add an option",
    most: "Up to {n} options.",
    off: "Bastah has more delivery options turned off right now: your checkout offers your fee only. Your options stay saved.",
    bad: "Fill in each option's name in Arabic and English, a price from 0 to {max} JOD, and its time in both languages or in neither.",
    option: "Option {n}",
  },
  ar: {
    title: "خيارات توصيل إضافية (اختياري)",
    hint: "أضف خيارات تقدّمها جهة التوصيل لديك، مثل خيار أسرع. تكتب لكل خيار اسمه وسعره ومدته. رسومك أعلاه هي الخيار العادي دائمًا.",
    nameAr: "الاسم (عربي)",
    nameEn: "الاسم (إنجليزي)",
    price: "السعر (د.أ)",
    timeAr: "مدة التوصيل (عربي)",
    timeEn: "مدة التوصيل (إنجليزي)",
    timePh: "مثلًا: في اليوم التالي",
    on: "معروض",
    freeIt: "يشمله التوصيل المجاني",
    remove: "حذف",
    add: "+ إضافة خيار",
    most: "حتى {n} خيارات.",
    off: "أوقف فريق بسطة الخيارات الإضافية حاليًا: يعرض متجرك عند الطلب رسومك فقط. تبقى خياراتك محفوظة.",
    bad: "اكتب لكل خيار اسمه بالعربية والإنجليزية، وسعرًا من 0 إلى {max} د.أ، ومدته باللغتين أو اتركها فارغة في الاثنتين.",
    option: "الخيار {n}",
  },
};

/** A name or time typed into the box of language `l`. A store in both languages: only that one. A store in one language
    also writes it into the hidden language while that one is empty or said the same; words he wrote there before,
    different, are kept, except when he empties the box he sees: the hidden one is emptied too, so a time he removes is
    gone in both (an option needs its time in both languages or in neither, okOpt, and he can't reach the hidden box) */
export function typedBi(b: Bi, l: "ar" | "en", v: string, both: boolean): Bi {
  const h = l === "ar" ? "en" : "ar";
  if (both) return { ...b, [l]: v };
  if (!visibleLength(optLine(v))) return { ...b, [l]: v, [h]: "" };
  return b[h].trim() && b[h] !== b[l] ? { ...b, [l]: v } : { ...b, [l]: v, [h]: v };
}

/** The options his free delivery covers, as the form shows them: freeKeys's rule on every option in the form, so one not
    finished yet (no name, its time in one language) shows its tick and keeps it while another one is ticked */
export function freeTicked(free: string[] | undefined, options: readonly Pick<OwnSpeed, "id">[], rules: Pick<DeliveryRules, "freeChoice" | "freeDefault">): string[] {
  return (rules.freeChoice ? savedFreeOwn(free, options) : undefined) ?? (rules.freeDefault.own ? options.map((o) => o.id) : []);
}

/** With his own courier: «خيارات توصيل إضافية», his own options beside his fee (owner, 14 Dec 2026: "optional, they
    have one and they fill it as they want"). Each has a name and a time he writes in both languages, a price, an
    "offered" box, and (while Diwan lets merchants choose) whether his free delivery covers it. At most Diwan's cap
    (rules.ownMax). Saved in his setup's shipping.options (and shipping.free); the checkout and the server offer only
    the ones that are on (safeOrder ownSpeeds). While Diwan has the feature off only a note shows (nothing is lost). */
export function OwnOptions({ lang, rules, value, onChange, free, onFree, error }: { lang: Lang; rules: DeliveryRules; value: OptDraft[]; onChange: (v: OptDraft[]) => void; free: string[] | undefined; onFree: (v: string[]) => void; error?: string }) {
  const t = optWords[lang];
  /* the boxes of his store's languages only (its «لغة المتجر» / "Store language": storeEnglish.ts). A store in one language
     also writes what he types into the other language while that one is empty or said the same (an option is kept only
     with a name in each, safeOrder savedOwnSpeeds); words he wrote there before, different, are kept as they are, until
     he empties the box (typedBi) */
  const storeLang = useStoreLanguage();
  const langs: ("ar" | "en")[] = storeLang === "both" ? ["ar", "en"] : [storeLang];
  const typed = (b: Bi, l: "ar" | "en", v: string): Bi => typedBi(b, l, v, langs.length > 1);
  if (!rules.ownSpeeds) return value.length ? <p role="status" className="rounded-xl bg-amber-500/15 px-4 py-2.5 text-sm font-medium text-amber-900">{t.off}</p> : null;
  /* the ones his free delivery covers now: his own choice, or Diwan's default until he chooses */
  const freeOn = freeTicked(free, value, rules);
  const set = (id: string, part: Partial<OptDraft>) => onChange(value.map((o) => (o.id === id ? { ...o, ...part } : o)));
  const full = value.length >= rules.ownMax;
  const box = "h-4 w-4 shrink-0 accent-[rgb(var(--primary))]";
  const small = `${field} h-10`;
  return (
    <fieldset id="d-options" aria-describedby="d-options-note">
      <legend className="mb-1 text-sm font-semibold [.fold-bare_&]:sr-only">{t.title}</legend>
      <p id="d-options-note" className={`mb-3 text-xs ${error ? "text-rose-600" : "text-muted"}`}>{error ?? t.hint}</p>
      <div className="grid gap-3">
        {value.map((o, i) => {
          const wrong = !!error && !okOpt(o);
          return (
            <div key={o.id} role="group" aria-label={t.option.replace("{n}", String(i + 1))} className={`grid gap-2.5 rounded-2xl border p-3.5 sm:grid-cols-2 ${wrong ? "border-rose-500" : "border-fg/15"} ${o.on ? "" : "bg-soft"}`}>
              <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
                <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
                  <input type="checkbox" checked={o.on} onChange={(e) => set(o.id, { on: e.target.checked })} className={box} />
                  {t.on}
                </label>
                <button type="button" onClick={() => { onChange(value.filter((x) => x.id !== o.id)); if (free) onFree(free.filter((x) => x !== o.id)); }} className="text-xs font-semibold text-rose-600 underline-offset-2 hover:underline">{t.remove}</button>
              </div>
              {langs.map((l) => (
                <label key={`n${l}`} className="grid gap-1 text-xs font-semibold text-muted">
                  {l === "ar" ? t.nameAr : t.nameEn}
                  <input dir={l === "ar" ? "rtl" : "ltr"} maxLength={OWN_SPEED_LIMITS.name} value={o.name[l]} aria-invalid={wrong && !visibleLength(optLine(o.name[l]))} onChange={(e) => set(o.id, { name: typed(o.name, l, e.target.value) })} className={`${small} text-fg ${wrong && !visibleLength(optLine(o.name[l])) ? bad : ""}`} />
                </label>
              ))}
              <label className="grid gap-1 text-xs font-semibold text-muted">
                {t.price}
                <input dir="ltr" inputMode="decimal" value={o.price} placeholder="0" aria-invalid={wrong && cleanMoney(o.price, OWN_SPEED_LIMITS.price) === ""} onChange={(e) => set(o.id, { price: typedMoney(e.target.value, 3) })} className={`${small} max-w-[12rem] text-start text-fg ${wrong && cleanMoney(o.price, OWN_SPEED_LIMITS.price) === "" ? bad : ""}`} />
              </label>
              {langs.length > 1 && <span className="hidden sm:block" />}
              {langs.map((l) => (
                <label key={`t${l}`} className="grid gap-1 text-xs font-semibold text-muted">
                  {l === "ar" ? t.timeAr : t.timeEn}
                  <input dir={l === "ar" ? "rtl" : "ltr"} maxLength={OWN_SPEED_LIMITS.time} value={o.time[l]} placeholder={l === lang || langs.length === 1 ? t.timePh : undefined} onChange={(e) => set(o.id, { time: typed(o.time, l, e.target.value) })} className={`${small} text-fg`} />
                </label>
              ))}
              {rules.freeChoice && (
                <label className="flex cursor-pointer items-center gap-2 text-sm sm:col-span-2">
                  <input type="checkbox" checked={freeOn.includes(o.id)} onChange={(e) => onFree(value.map((x) => x.id).filter((id) => (id === o.id ? e.target.checked : freeOn.includes(id))))} className={box} />
                  {t.freeIt}
                </label>
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" disabled={full} onClick={() => onChange([...value, { id: newOptId(), name: { en: "", ar: "" }, price: "", time: { en: "", ar: "" }, on: true }])} className="h-10 rounded-xl border border-dashed border-primary/50 px-4 text-sm font-semibold text-primary transition hover:bg-primary/5 disabled:cursor-not-allowed disabled:opacity-50">
          {t.add}
        </button>
        <span className="text-xs text-muted">{t.most.replace("{n}", String(rules.ownMax))}</span>
      </div>
    </fieldset>
  );
}

const cityWords = {
  en: { label: "Cities you deliver to", hint: "Customers can order delivery only to these cities.", all: "All cities", pick: "Choose cities", more: "+{n}", none: "Choose at least one city you deliver to." },
  ar: { label: "المدن التي توصّل إليها", hint: "يستطيع العملاء طلب التوصيل إلى هذه المدن فقط.", all: "كل المدن", pick: "اختر المدن", more: "+{n}", none: "اختر مدينة واحدة على الأقل توصّل إليها." },
};

/** With his own courier: the cities he delivers to (safeOrder KNOWN_CITIES, saved by their English names), with an "All
    cities" switch. The checkout, the server and the add-order form offer only these (safeOrder deliveryCities). The
    setup's shipping step shows the same picker. `id` goes on the "All cities" box, where a mistake brings the cursor. */
export function OwnCities({ lang, id, value, onChange, error }: { lang: Lang; id: string; value: string[]; onChange: (v: string[]) => void; error?: string }) {
  const t = cityWords[lang];
  const name = (en: string) => KNOWN_CITIES[lang][KNOWN_CITIES.en.indexOf(en as (typeof KNOWN_CITIES.en)[number])] ?? en;
  /* the pill names the first two cities picked and counts the rest («عمّان، الزرقاء +3») */
  const summary = (v: string[]) => {
    const shown = v.slice(0, 2).map(name).join(lang === "ar" ? "، " : ", ");
    return v.length > 2 ? `${shown} ${t.more.replace("{n}", String(v.length - 2))}` : shown;
  };
  return (
    <div>
      <p id={`${id}-label`} className="mb-1 text-sm font-semibold [.fold-bare_&]:sr-only">{t.label}<RequiredMark /></p>
      <p id={`${id}-note`} className={`mb-3 text-xs ${error ? "text-rose-600" : "text-muted"}`}>{error ?? t.hint}</p>
      {/* a drop-down of the cities, several picked at once (owner, 18 Dec 2026: was a grid of tick boxes) */}
      <MultiSelect
        id={id}
        values={value}
        onChange={(v) => onChange(savedCities(v))}
        options={KNOWN_CITIES.en.map((c, i) => ({ value: c, label: KNOWN_CITIES[lang][i] }))}
        allLabel={t.all}
        summary={summary}
        placeholder={t.pick}
        aria-labelledby={`${id}-label`}
        aria-describedby={`${id}-note`}
        aria-invalid={!!error}
        className="w-full"
      />
    </div>
  );
}

/** The warning shown when the saved pickup city is one Bastah Ship no longer serves, the city's name in <bdi> */
export function CityGone({ text, city, id = "d-city-gone" }: { text: string; city: string; id?: string }) {
  const [before, after = ""] = text.split("{city}");
  return (
    <p id={id} role="alert" className="rounded-xl bg-amber-500/15 px-4 py-2.5 text-sm font-medium text-amber-900">
      {before}
      <bdi>{city}</bdi>
      {after}
    </p>
  );
}

/* A part of the page that folds shut to save room (owner, 18 Dec 2026: "each part of the delivery options can be put
   away, it takes a lot of the page"): its name and an arrow; shut on his first visit (owner, 22 Dec 2026), then as he
   left it (kept in this browser), and always open while it has a mistake to fix. The part's own heading hides inside (the fold names it). */
const FOLDS_KEY = "bastah-delivery-folds-2";
function Fold({ k, title, open: must, required = false, children }: { k: string; title: string; open?: boolean; required?: boolean; children: React.ReactNode }) {
  const [shut, setShut] = useState(true);
  const body = useId();
  useEffect(() => {
    try { setShut((JSON.parse(pageLocal.getItem(FOLDS_KEY) ?? "{}") as Record<string, boolean>)[k] ?? true); } catch { /* storage unavailable: shut */ }
  }, [k]);
  /* a part opened for a mistake (or a link) stays open once the mistake is fixed: it doesn't fold shut under his hand */
  useEffect(() => {
    if (must) setShut(false);
  }, [must]);
  const open = !shut || !!must;
  const flip = () => {
    const next = open;
    setShut(next);
    try {
      const all = JSON.parse(pageLocal.getItem(FOLDS_KEY) ?? "{}") as Record<string, boolean>;
      pageLocal.setItem(FOLDS_KEY, JSON.stringify({ ...all, [k]: next }));
    } catch { /* not kept: fine */ }
  };
  return (
    <div className="rounded-2xl border border-fg/15">
      <button type="button" aria-expanded={open} aria-controls={body} onClick={flip} className="flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-start text-sm font-semibold transition hover:bg-fg/[0.03] focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
        <span className="min-w-0 flex-1">{title}{required && <RequiredMark />}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true" className={`h-4 w-4 shrink-0 transition-transform duration-300 motion-reduce:transition-none ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      <div id={body} inert={!open} className={`grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
        <div className="min-h-0 overflow-hidden">
          <div className="fold-bare px-4 pb-4">{children}</div>
        </div>
      </div>
    </div>
  );
}
