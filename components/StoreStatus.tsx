"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Lang } from "./content";
import { loadMaintenance, MAINTENANCE_KEY, maintenanceText, saveMaintenance, type Maintenance } from "./maintenance";
import { lastNotReady, saveFromPreview, saveNowWhy, saveTook, type SaveNowAnswer } from "./serverSync";
import { offerUndo } from "./undo";
import { liveMissing, sellLines, SellNeeds, sellWords, setupComesFirst, useSellReady } from "./ReadyToSell";
import { cleanWhy, type SellWhy } from "./sellWhy";
import { storeIsLive } from "./storefront/storage";
import { SETUP_STEPS, type SellNeed } from "./safeOrder";
import { storageEventIs } from "./demoSandbox";

const words = {
  /* his store is "live" or "not live": never "maintenance" (that is the visitors' page, MaintenancePage.tsx) */
  en: {
    open: "Store live",
    paused: "Store not live",
    openHint: "Visitors can see your store.",
    pausedHint: "Visitors can't see your store right now.",
    /* switched on but never published (its design not saved yet): visitors can't see it anyway */
    notLive: "Store not live yet",
    notLiveHint: "Visitors can't see your store until you save its design.",
    see: "See what visitors see",
    saving: "Saving…",
    failed: "Couldn't save. Try again.",
    /* the undo note at the bottom (UndoToast.tsx) */
    undoPaused: "Store taken offline",
    undoOpened: "Store is live",
    /* asked before pausing: one click must not close the store to customers */
    askTitle: "Take your store offline?",
    askBody: "Visitors won't see your store and can't order until you make it live again.",
    askYes: "Take offline",
    askNo: "Cancel",
    /* the button on the page visitors see, when he looks at it himself (MaintenancePage.tsx) */
    goLive: "Open your store now",
    /* the setup's steps are not all done and the store was never published: it can't go live yet (setupFirst below) */
    setupFirst: "Finish setting up your store first",
    stepsLeft: (n: number, total: number) => `${n} of ${total} setup steps left. Visitors can't see your store until they're done.`,
    toSetup: "Go to the setup steps",
  },
  ar: {
    open: "المتجر منشور",
    paused: "المتجر غير منشور",
    openHint: "يستطيع الزوار رؤية متجرك.",
    pausedHint: "لا يستطيع الزوار رؤية متجرك الآن.",
    notLive: "المتجر لم يُنشر بعد",
    notLiveHint: "لا يستطيع الزوار رؤية متجرك حتى تحفظ تصميمه.",
    see: "عرض ما يراه الزوار",
    saving: "جارٍ الحفظ…",
    failed: "تعذّر الحفظ. حاول مرة أخرى.",
    undoPaused: "أُوقف نشر المتجر",
    undoOpened: "نُشر المتجر",
    askTitle: "هل تريد إيقاف نشر متجرك؟",
    askBody: "لن يرى الزوار متجرك ولن يستطيعوا الطلب حتى تنشره من جديد.",
    askYes: "إيقاف النشر",
    askNo: "إلغاء",
    goLive: "افتح متجرك الآن",
    setupFirst: "أكمل إعداد متجرك أولًا",
    /* 1: خطوة واحدة، 2: خطوتان، 3 إلى 6: خطوات */
    stepsLeft: (n: number, total: number) => `${n === 1 ? "بقيت خطوة واحدة" : n === 2 ? "بقيت خطوتان" : `بقيت ${n} خطوات`} من ${total}. لا يستطيع الزوار رؤية متجرك قبل أن تكملها.`,
    toSetup: "اذهب إلى خطوات الإعداد",
  },
};

/* The switch's save still on its way: the menu can close and open again meanwhile, and must not take a second click */
let inFlight: Promise<boolean> | null = null;
/** Fired on window when the store was paused or opened here (the switches shown and the dashboard home read it again;
    the menu may be open while an undo runs) */
export const STORE_STATUS_EVENT = "bastah-store-status";
const SHOWN = STORE_STATUS_EVENT;

/** Pauses or opens the store: kept in this browser and sent to the server at once, on its own. Answers how it went; not
    kept (saveTook false), this browser holds the server's state again (saveNowWhy put it back). */
async function putStatus(on: boolean): Promise<SaveNowAnswer> {
  const before = maintenanceText(loadMaintenance());
  /* no room to keep it here: nothing was sent (serverSync.ts storageFull says why) */
  if (!saveMaintenance({ on, message: { en: "", ar: "" } })) return "refused";
  const save = saveNowWhy(MAINTENANCE_KEY, before);
  const job = save.then(saveTook);
  inFlight = job;
  window.dispatchEvent(new Event(SHOWN));
  await job;
  if (inFlight === job) inFlight = null;
  window.dispatchEvent(new Event(SHOWN));
  return save;
}

/** The Undo of a pause (`paused` true) or an opening: switches it back, unless it was switched again since, here or on
    another device (false). No connection and a refusal say so themselves (undo.ts). */
export async function undoStatus(paused: boolean): Promise<boolean | "offline" | "refused"> {
  if (inFlight || loadMaintenance().on !== paused) return false;
  const why = await putStatus(!paused);
  if (why === "waiting") return "offline";
  /* as it was before: kept, or kept though its answer was lost (the server's own state is here then) */
  if (loadMaintenance().on !== paused) return true;
  return why === "offline" || why === "refused" ? why : false;
}

/** Opens the store from the home page's «افتح متجرك» (Dashboard.tsx), once the setup left it closed: the same change as
    the account menu's switch, sent to the server at once on its own. False when the server did not keep it (not ready
    to sell: this browser then holds the server's state again, and the home page lists what is missing; or no
    connection), or another change of it is still on its way. */
export async function openStore(): Promise<boolean> {
  if (inFlight) return false;
  return saveTook(await putStatus(false));
}

/* What a paused store still needs before it opens again: by the rule that keeps a live store selling once it was live
   (liveMissing: setup steps left don't stop it, only going live the first time needs them, testing S-1). His own
   courier counts only once Bastah approved its proof (useSellReady proof), as the server checks it. */
function useOpenNeeds() {
  const sell = useSellReady({ proof: true });
  /* the setup steps left (sellWhy stepsLeft), while the setup comes first (ReadyToSell setupComesFirst: not finished and
     the store never really published; a store published on Bastah's server keeps the rule above, so a store published
     before the setup asked for every step is never shown as closed by it) */
  const setupLeft = sell.read && setupComesFirst(sell.missing) ? Math.max(1, sell.why.steps?.length ?? SETUP_STEPS) : 0;
  /* and while they are left, what it needs is everything going live the first time needs (the steps included) */
  const needs = !setupLeft && storeIsLive() ? liveMissing(sell.missing) : sell.missing;
  return { read: sell.read, needs, why: sell.why, setupLeft };
}

/** The profile menu's switch to take the store offline and make it live again ("live" / "not live" to him). Visitors
    of a store that is not live see Bastah's own "under maintenance" page (MaintenancePage.tsx); the merchant can't write his own text on it.
    The switch goes to the server at once, on its own, and says "Saving…" until the server kept it: a pause that never
    reached the server would leave the store open while the menu says paused. Not kept: it shows the server's state again.
    `live`: the store was published (its design saved once). Until then visitors can't see it anyway, so the switch
    never says they can. */
export function StoreStatus({ lang, disabled = false, disabledTitle, onLink, live: published = true }: { lang: Lang; disabled?: boolean; disabledTitle?: string; onLink?: () => void; live?: boolean }) {
  const w = words[lang];
  const [m, setM] = useState<Maintenance | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  /* pausing asks first (below the switch) */
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    setM(loadMaintenance());
    let live = true;
    const job = inFlight;
    if (job) {
      setSaving(true);
      void job.then((ok) => {
        if (!live) return;
        setM(loadMaintenance());
        setSaving(false);
        setFailed(!ok);
      });
    }
    /* an undo switched it back: show what is kept now */
    const again = () => {
      if (!live) return;
      setM(loadMaintenance());
      setSaving(!!inFlight);
    };
    /* opened from the store's own page in another tab (OpenStoreButton): this browser's copy changed there */
    const fromTab = (e: StorageEvent) => (!e.key || storageEventIs(e, MAINTENANCE_KEY)) && again();
    window.addEventListener(SHOWN, again);
    window.addEventListener("storage", fromTab);
    return () => {
      live = false;
      window.removeEventListener(SHOWN, again);
      window.removeEventListener("storage", fromTab);
    };
  }, []);
  /* a paused store opens again only when it is ready to sell (safeOrder readyToSell; the server holds the switch to the
     same rule: app/api/store PUT "not-ready"). Pausing is always allowed. */
  const sell = useOpenNeeds();
  /* nothing until his setup is read too, so a store that can't go live never flashes as live first */
  if (!m || !sell.read) return null;
  /* the setup is not finished and the store was never published (owner, 16 Dec 2026: "I didn't finish the steps, why am
     I able to see it"): it is not live and the switch can't make it live; the row says how many steps are left, with a
     link to them. The server holds the same rule: a store's first design save, which publishes it, is refused until
     every step is done (app/api/store PUT "not-ready", safeOrder readyToSell "setup"). */
  const setupFirst = sell.setupLeft > 0;
  const open = !m.on && !setupFirst;
  /* switched on but never published: visitors still can't see it */
  const waiting = open && !published;
  const needs = sell.needs;
  const cantOpen = !open && !setupFirst && needs.length > 0;
  const flip = async (sure = false) => {
    if (disabled || saving || inFlight || cantOpen || setupFirst) return;
    /* open now: it pauses only once he says so */
    if (open && !sure) return setAsking(true);
    setAsking(false);
    const next = { on: open, message: { en: "", ar: "" } };
    setM(next);
    setFailed(false);
    setSaving(true);
    const ok = saveTook(await putStatus(next.on));
    /* not kept: this browser now holds the server's state again (saveNowWhy put it back) */
    if (!ok) setM(loadMaintenance());
    setFailed(!ok);
    setSaving(false);
    /* kept: an Undo switches it back the same way, unless it was switched again since */
    if (ok)
      offerUndo({
        scope: "store-status",
        label: (l) => (next.on ? words[l].undoPaused : words[l].undoOpened),
        undo: () => undoStatus(next.on),
      });
  };
  const off = disabled || saving || cantOpen || setupFirst;
  return (
    <div className="px-5 py-3.5">
      <button
        type="button"
        role="menuitemcheckbox"
        aria-checked={open}
        aria-disabled={off || undefined}
        aria-busy={saving || undefined}
        aria-expanded={open ? asking : undefined}
        title={disabled ? disabledTitle : undefined}
        onClick={() => (asking ? setAsking(false) : void flip())}
        className={`flex w-full items-center justify-between gap-3 text-start text-sm ${disabled ? "cursor-not-allowed opacity-40" : cantOpen || setupFirst ? "cursor-not-allowed" : saving ? "cursor-wait" : ""}`}
      >
        <span className="flex min-w-0 items-start gap-3">
          <span aria-hidden className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${open && !waiting ? "bg-success" : "bg-amber-500"}`} />
          <span className="min-w-0">
            <span className="block font-semibold">{setupFirst ? w.setupFirst : waiting ? w.notLive : open ? w.open : w.paused}</span>
            <span aria-live="polite" className="block text-xs text-muted">{saving ? w.saving : setupFirst ? w.stepsLeft(sell.setupLeft, SETUP_STEPS) : waiting ? w.notLiveHint : open ? w.openHint : w.pausedHint}</span>
          </span>
        </span>
        {/* drawn as the dashboard's switch (mock-up glass-switch.js: a 46×22 track, Lavender when on, the line colour
            when off, a white pill knob); the dot beside the words keeps saying live or paused in green or amber */}
        <span aria-hidden dir="ltr" className={`relative h-[22px] w-[46px] shrink-0 rounded-full transition-colors duration-300 ${open ? "bg-ink" : "bg-divider"} ${saving ? "opacity-60" : ""}`}>
          <span className={`absolute top-[2px] h-[18px] w-[26px] rounded-full bg-white shadow-[0_1px_3px_rgb(var(--dark)/.25)] transition-all duration-300 ${open ? "left-[18px]" : "left-[2px]"}`} />
        </span>
      </button>
      {asking && open && !saving && (
        <div role="group" aria-label={w.askTitle} className="ms-5 mt-2 rounded-lg bg-amber-500/15 px-3 py-2.5 text-xs text-amber-900">
          <p className="font-semibold">{w.askTitle}</p>
          <p className="mt-0.5">{w.askBody}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" autoFocus onClick={() => void flip(true)} className="rounded-lg bg-amber-600 px-3 py-1.5 font-bold text-white transition hover:bg-amber-700">
              {w.askYes}
            </button>
            <button type="button" onClick={() => setAsking(false)} className="rounded-lg px-3 py-1.5 font-semibold transition hover:bg-amber-500/20">
              {w.askNo}
            </button>
          </div>
        </div>
      )}
      {failed && !saving && (
        <p role="alert" className="ms-5 mt-1.5 text-xs font-semibold text-rose-600">
          {w.failed}
        </p>
      )}
      {cantOpen && !disabled && (
        <div role="status" className="ms-5 mt-2 rounded-lg bg-amber-500/15 px-3 py-2 text-xs text-amber-900">
          <p className="font-semibold">{sellWords[lang].notReady}</p>
          <ul className="mt-1 list-disc space-y-0.5 ps-4">
            {sellLines(lang, needs, sell.why).map((x) => (
              <li key={x.need}><a href={x.href} onClick={onLink} className="font-bold underline underline-offset-2">{x.text}</a></li>
            ))}
          </ul>
        </div>
      )}
      {setupFirst && !disabled && (
        <Link href="/onboarding" onClick={onLink} className="ms-5 mt-1.5 inline-block text-xs font-semibold text-primary hover:underline">
          {w.toSetup}
        </Link>
      )}
      {!open && !setupFirst && !disabled && !saving && (
        <Link href="/store" target="_blank" onClick={onLink} className="ms-5 mt-1.5 inline-block text-xs font-semibold text-primary hover:underline">
          {w.see}
        </Link>
      )}
    </div>
  );
}

/* What the server said is missing when it did not open the store ("not-ready": serverSync.ts lastNotReady), as the
   page lists it; null when its answer names nothing this page knows */
function serverNeeds(): { missing: SellNeed[]; why?: SellWhy } | null {
  const r = lastNotReady();
  if (!Array.isArray(r.missing) || !r.missing.length || r.missing.some((m) => m !== "pay" && m !== "delivery" && m !== "setup")) return null;
  return { missing: r.missing as SellNeed[], why: cleanWhy(r.why) };
}

/** "Open your store now" on the page visitors see while his store is not live, when he looks at it himself
    (MaintenancePage.tsx `ownerAction`, app/store): makes it live by the same rules as the profile menu's switch (no
    question first: only taking it offline asks). Not ready to sell: it says exactly what is missing instead. `onOpened`:
    the server kept it (the page then shows his store).
    That page never sends the account's saves (it only shows: oneTab.ts), so this one change goes to the server on its
    own (serverSync.ts saveFromPreview), and this browser takes it only once the server kept it: a store the server
    did not open never looks live here, nor in the dashboard tab beside it. */
export function OpenStoreButton({ lang, onOpened }: { lang: Lang; onOpened: () => void }) {
  const w = words[lang];
  const sell = useOpenNeeds();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [tried, setTried] = useState(false);
  /* the server found something missing that this browser did not know of (changed on another device, or in Diwan) */
  const [refused, setRefused] = useState<{ missing: SellNeed[]; why?: SellWhy } | null>(null);
  const cantOpen = sell.read && sell.needs.length > 0;
  const go = async () => {
    setTried(true);
    if (busy || inFlight || !sell.read || cantOpen) return;
    setBusy(true);
    setFailed(false);
    setRefused(null);
    const before = lastNotReady();
    const job = saveFromPreview(MAINTENANCE_KEY, maintenanceText({ on: false, message: { en: "", ar: "" } }));
    inFlight = job;
    const ok = await job;
    if (inFlight === job) inFlight = null;
    window.dispatchEvent(new Event(SHOWN));
    setBusy(false);
    if (ok && !loadMaintenance().on) return onOpened();
    /* refused as not ready to sell: what is missing, as the server said it (a new answer, not one from before) */
    const needs = lastNotReady() !== before ? serverNeeds() : null;
    if (needs) setRefused(needs);
    else setFailed(true);
  };
  return (
    <div className="mt-8 flex flex-col items-center gap-3">
      <button type="button" onClick={() => void go()} aria-busy={busy || undefined} disabled={busy} className="inline-flex min-h-[44px] items-center rounded-full bg-ink px-6 text-sm font-bold text-onink shadow-sm transition hover:bg-deep disabled:cursor-wait disabled:opacity-60">
        {busy ? w.saving : w.goLive}
      </button>
      {failed && !busy && (
        <p role="alert" className="text-xs font-semibold text-rose-600">{w.failed}</p>
      )}
      {tried && cantOpen && <SellNeeds lang={lang} missing={sell.needs} why={sell.why} className="w-full text-start" />}
      {!busy && !cantOpen && refused && <SellNeeds lang={lang} missing={refused.missing} why={refused.why} className="w-full text-start" />}
    </div>
  );
}
