"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Lang } from "./content";
import type { Outcome } from "./store/backend";
import { change, kindNow, onItsWay, undone, useKind } from "./store/memory";
import { KindFailed } from "./store/words";
import { offerUndo } from "./undo";
import { liveMissing, sellLines, SellNeeds, sellWords, setupComesFirst, useSellReady } from "./ReadyToSell";
import type { SellWhy } from "./sellWhy";
import { storeIsLive } from "./storefront/storage";
import { SETUP_STEPS, type SellNeed } from "./safeOrder";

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

/** The Undo of a pause (`paused` true) or an opening: switches it back, unless it was switched again since, here or on
    another device (false). No connection and a refusal say so themselves (undo.ts). */
export async function undoStatus(paused: boolean): Promise<ReturnType<typeof undone>> {
  const now = kindNow("pause");
  if (!now || now.on !== paused) return false;
  return undone(await change("pause", now, { ...now, on: !paused }));
}

/** Opens the store: the home page's «افتح متجرك» (Dashboard.tsx), once the setup left it closed, and the button on his
    store's own page: the same change as the account menu's switch. "refused" says what is missing when it can't sell yet;
    one already opened elsewhere is open, so it is "ok". */
export async function openStore(): Promise<Outcome> {
  const now = kindNow("pause");
  if (!now) return { result: "offline" };
  const r = await change("pause", now, { ...now, on: false });
  return r.result === "changed" && kindNow("pause")?.on === false ? { result: "ok", data: {} } : r;
}

/* what the server said is missing, when this page did not know (changed on another device, or in Diwan) */
type Needs = { missing: SellNeed[]; why?: SellWhy };
const needsIn = (r: Outcome): Needs | null => (r.result === "refused" && r.missing ? { missing: r.missing, why: r.why } : null);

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
    The switch goes to the server at once and says "Saving…" until the server kept it: a pause that never reached the
    server would leave the store open while the menu says paused. Not kept: it shows the server's state again.
    `live`: the store was published (its design saved once). Until then visitors can't see it anyway, so the switch
    never says they can. */
export function StoreStatus({ lang, disabled = false, disabledTitle, onLink, live: published = true }: { lang: Lang; disabled?: boolean; disabledTitle?: string; onLink?: () => void; live?: boolean }) {
  const w = words[lang];
  const pause = useKind("pause");
  const m = { ...pause.value, ...pause.going };
  /* also one sent before the menu was closed and opened again */
  const saving = pause.going !== null;
  const [failed, setFailed] = useState(false);
  const [refused, setRefused] = useState<Needs | null>(null);
  /* pausing asks first (below the switch) */
  const [asking, setAsking] = useState(false);
  /* a paused store opens again only when it is ready to sell (safeOrder readyToSell; the server holds the switch to the
     same rule: server/store/rules/live.ts "not-ready"). Pausing is always allowed. */
  const sell = useOpenNeeds();
  /* what became of a switch he pressed; already as he wants it, changed elsewhere, nothing went wrong */
  const say = (r: Outcome, on: boolean) => {
    if (r.result === "ok") return;
    setRefused(needsIn(r));
    setFailed(!needsIn(r) && kindNow("pause")?.on !== on);
  };
  /* one pressed before the menu was closed is still on its way: its answer is said here */
  useEffect(() => {
    const job = onItsWay("pause");
    const on = pause.going?.on;
    let here = true;
    if (job && on !== undefined) void job.then((r) => here && say(r, on));
    return () => void (here = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (pause.state === "failed") return <KindFailed lang={lang} className="px-5 py-3.5" />;
  /* nothing until his setup is read too, so a store that can't go live never flashes as live first */
  if (pause.state !== "ready" || !sell.read) return null;
  /* the setup is not finished and the store was never published (owner, 16 Dec 2026: "I didn't finish the steps, why am
     I able to see it"): it is not live and the switch can't make it live; the row says how many steps are left, with a
     link to them. The server holds the same rule: a store's first design save, which publishes it, is refused until
     every step is done (server/store/rules/live.ts "not-ready", safeOrder readyToSell "setup"). */
  const setupFirst = sell.setupLeft > 0;
  const open = !m.on && !setupFirst;
  /* switched on but never published: visitors still can't see it */
  const waiting = open && !published;
  const cantOpen = !open && !setupFirst && sell.needs.length > 0;
  const needs: Needs | null = cantOpen ? { missing: sell.needs, why: sell.why } : !open && !setupFirst && !saving ? refused : null;
  const flip = async (sure = false) => {
    if (disabled || saving || cantOpen || setupFirst) return;
    /* open now: it pauses only once he says so */
    if (open && !sure) return setAsking(true);
    setAsking(false);
    const on = open;
    setFailed(false);
    setRefused(null);
    const r = await change("pause", m, { ...m, on });
    if (r.result !== "ok") return say(r, on);
    /* an Undo switches it back the same way, unless it was switched again since */
    offerUndo({
      scope: "store-status",
      label: (l) => (on ? words[l].undoPaused : words[l].undoOpened),
      undo: () => undoStatus(on),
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
      {needs && !disabled && (
        <div role="status" className="ms-5 mt-2 rounded-lg bg-amber-500/15 px-3 py-2 text-xs text-amber-900">
          <p className="font-semibold">{sellWords[lang].notReady}</p>
          <ul className="mt-1 list-disc space-y-0.5 ps-4">
            {sellLines(lang, needs.missing, needs.why).map((x) => (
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

/** "Open your store now" on the page visitors see while his store is not live, when he looks at it himself
    (MaintenancePage.tsx `ownerAction`, app/(merchant)/store): makes it live by the same rules as the profile menu's switch (no
    question first: only taking it offline asks). Not ready to sell: it says exactly what is missing instead. `onOpened`:
    the server kept it (the page then shows his store). */
export function OpenStoreButton({ lang, onOpened }: { lang: Lang; onOpened: () => void }) {
  const w = words[lang];
  const sell = useOpenNeeds();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [tried, setTried] = useState(false);
  const [refused, setRefused] = useState<Needs | null>(null);
  const known = useKind("pause").state === "ready";
  const cantOpen = sell.read && sell.needs.length > 0;
  const go = async () => {
    setTried(true);
    if (busy || !known || !sell.read || cantOpen) return;
    setBusy(true);
    setFailed(false);
    setRefused(null);
    const r = await openStore();
    setBusy(false);
    if (r.result === "ok") return onOpened();
    setRefused(needsIn(r));
    setFailed(!needsIn(r));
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
