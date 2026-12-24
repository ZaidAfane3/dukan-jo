"use client";

import { rowIcons } from "./setupIcons";
import { Skeleton } from "./Skeleton";
import { StoreReadyCard } from "./StoreReadyCard";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { brandName, content } from "./content";
import { SHIP_STEP } from "./safeOrder";
import { useProofs } from "./proofStatus";
import { proofSent } from "./sellWhy";
import { DashboardBar } from "./DashboardBar";
import { usePrefs } from "./Prefs";
import { storeUrl } from "./siteAddress";
import { DashSkeleton } from "./DashSkeleton";
import { changed, onTop, withFields } from "./store/apply";
import type { Outcome } from "./store/backend";
import { ONE, type Fields } from "./store/kinds";
import { change, kindNow, sendOnLast, useKind } from "./store/memory";
import type { Op } from "./store/ops";
import { deliveryOnTop, linkOp, STEP, stepOp, type LinkOp, type SetupValue } from "./store/setup";
import { KindFailed, notKept } from "./store/words";
import { pushNotification } from "./notifications";
import { loadSetup, type SavedSetup } from "./setup";
import { leaveFirst, useLeaveGuard } from "./leaveGuard";
import { useSaveHold } from "./saveHold";
import { SAVED_CLOSE_MS, useSaveState } from "./saveState";
import { onServer } from "./merchantApi";
import type { ProofFile } from "./partnerProofs";
import { storeIsLive } from "./storefront/storage";
import type { DesignOp } from "./store/design";
import { notSavedText, useSellReady } from "./ReadyToSell";
import { usePageTitle } from "./pageTitle";
import { IdentityStep } from "./OnboardingStore";
import { type LogoFile, StepSave, type Store, TwoTone } from "./OnboardingParts";
import { ProductStep } from "./OnboardingProduct";
import { ShippingStep } from "./OnboardingDelivery";
import { ServiceStep } from "./OnboardingContact";
import { LinkStep } from "./OnboardingLink";

const TOTAL_TASKS = 6;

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

/* Product-kind icons: the product form's own (kindIcons.ts), drawn two-tone with TwoTone below */

/* Two-tone task icons (CLAUDE.md, Icons): a dark outline at 1.5 and one pale closed shape under it, nothing behind. The
   two colours come from --icon-line and --icon-tint, set once on the page (Onboarding, TWO_TONE) for light and dark. */
const TWO_TONE = "[--icon-line:rgb(var(--dark))] [--icon-tint:rgb(var(--lavender-tint))]";

/** A task's check: an empty outlined circle, filled Lavender with a Dark tick once the task is done. */
function TaskCheck({ done }: { done: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`shrink-0 ${done ? "text-ink" : "text-fg/25"}`}>
      <circle cx="12" cy="12" r="10" stroke="currentColor" className={`transition duration-300 ${done ? "fill-ink" : "fill-transparent"}`} />
      <path d="M8 12.2L10.7 15L16 9.3" className={`transition duration-300 ${done ? "stroke-onink" : "stroke-current"}`} />
    </svg>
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
