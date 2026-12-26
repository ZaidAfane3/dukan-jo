import { useSyncExternalStore } from "react";
import { demoActive, endGuideStore, guideStoreOn, signedInAs } from "./demoSandbox";
import { isGuest } from "./guest";
import { merchantCall } from "./merchantApi";
import { startGuideStore } from "./tourStart";
import { GUIDE_PAGES, stepAt, type GuideEnd } from "./welcomeGuidePages";

/* THE WELCOME GUIDE («جولة تعريفية», owner, 24 Dec 2026): nine cards that show a new merchant his dashboard's pages, each
   with its page open behind it. Called "guide" in the code: "tour" is the made-up store at /demo, where it never shows.
   Only the first time it opens by itself, that made-up store is what shows behind the cards, until the guide closes
   (tourStart.ts startGuideStore). Continued later, or taken again from the account menu: his own store. Someone not signed
   in has no first sign-in: he sees the made-up one each time.
   This file is its state and what is kept of it; it is on every page, so it is small and draws nothing:
   - WelcomeGuideStart.tsx (the dashboard's bar) opens it by itself, once;
   - WelcomeGuide.tsx (DemoBoot.tsx, which stays while pages change) loads the card, WelcomeGuideCard.tsx, with its words.

   Kept on the account (app/api/account/welcome-guide): the furthest step, and that it ended, so it never opens by itself
   again on any device. In this browser: that it ended, until the server has it too (an end it refused is sent again as
   the next page opens). In this tab: that it is running, so a reload goes on. */

/* ---------------- what is open now ---------------- */

/** `ask`: «نكمل الجولة؟» on Home, before going on from `step` */
export type Guide = { step: number; ask: boolean };
let guide: Guide | null = null;
const heard = new Set<() => void>();
const set = (g: Guide | null) => {
  guide = g;
  heard.forEach((f) => f());
};
const subscribe = (f: () => void) => {
  heard.add(f);
  return () => void heard.delete(f);
};
export const guideNow = () => guide;
export const useGuide = () => useSyncExternalStore(subscribe, guideNow, () => null);

/* ---------------- what is kept ---------------- */

const URL = "/api/account/welcome-guide";
/* "bastah-<name>:<email>": both go when he logs out (forgetAccount.ts) */
const RUNNING = "bastah-guide-step:";
/* "1": the server knows it ended; else what it was not told yet, as it is sent */
const ENDED = "bastah-guide-done:";
/* the same, for when the browser's storage is blocked */
const endedHere = new Set<string>();

const read = (area: () => Storage, key: string) => {
  try {
    return area().getItem(key);
  } catch {
    return null;
  }
};
const write = (area: () => Storage, key: string, v: string | null) => {
  try {
    if (v === null) area().removeItem(key);
    else area().setItem(key, v);
  } catch {
    /* storage blocked: this page's own memory has it */
  }
};

/* whose guide it is: his email, "" for a guest (testing: this browser only), null for nobody (signed out, the demo) */
const who = () => (demoActive() && !guideStoreOn() ? null : (signedInAs() ?? (isGuest() ? "" : null)));
const ended = (name: string) => endedHere.has(name) || read(() => localStorage, ENDED + name) !== null;
const running = () => (!!guide && !guide.ask) || read(() => sessionStorage, RUNNING + (who() ?? "")) === "1";

/** Whether it is open, or about to be on the page this tab just loaded: a page's first effects can run before useGuide()
    says so. The other pop-ups and the menu's red numbers ask it as a page opens. */
export const guideOn = () => !!guide || (running() && who() !== null && stepAt(window.location.pathname, window.location.search) > 0);

const post = (body: { step: number; end?: GuideEnd }) => merchantCall(URL, "POST", body, { fresh: true, leaving: true });
async function sendEnd(name: string, body: { step: number; end?: GuideEnd }) {
  const r = await post(body);
  if (r?.status === 200 && who() === name) write(() => localStorage, ENDED + name, "1");
}

/** An end the server did not take when it happened, sent again */
export function sendGuideEnd() {
  const name = who();
  const kept = name ? read(() => localStorage, ENDED + name) : null;
  if (!name || !kept || kept === "1") return;
  try {
    void sendEnd(name, JSON.parse(kept));
  } catch {
    /* broken: it ended, that is all this browser needs */
  }
}

/** Whether it may still open by itself, as far as this browser knows */
export function guideWaiting() {
  const name = who();
  return name !== null && !guide && !ended(name);
}

/** Where it opens by itself. `first`: it never did before, on any device */
export type GuideStart = { step: number; first: boolean };
/** The same, asked from the server (null: not to open: it ended, or the server can't be reached) */
export async function askGuide(): Promise<GuideStart | null> {
  const name = who();
  if (name === null || ended(name)) return null;
  if (!name) return { step: 1, first: true };
  const r = await merchantCall(URL, "GET");
  if (r?.status !== 200 || who() !== name) return null;
  if (r.data.ask === true) return { step: Math.min(Math.max(Number(r.data.step) || 1, 1), GUIDE_PAGES.length), first: r.data.step === null };
  write(() => localStorage, ENDED + name, "1");
  return null;
}

/* ---------------- moving through it ---------------- */

/* the step the server was last told, and whose: moving to a step shows it twice, by the button and as its page opens */
let told = "";
function show(step: number) {
  const name = who();
  if (name === "") startGuideStore();
  if (guide?.step !== step || guide.ask) set({ step, ask: false });
  write(() => sessionStorage, RUNNING + (name ?? ""), "1");
  /* never waited for: a step the server misses only makes "Continue" start earlier */
  if (!name || ended(name) || told === `${name} ${step}`) return;
  told = `${name} ${step}`;
  void post({ step });
}

/** Opens it by itself: from the first step, or asking to go on from where he was */
export function openGuide({ step, first }: GuideStart) {
  if (step > 1) return set({ step, ask: true });
  if (first) startGuideStore();
  show(1);
}

/** To a step, its page opened by `push`. The card doesn't wait for the page. */
export function guideTo(step: number, push: (href: string) => void) {
  show(step);
  push(GUIDE_PAGES[step - 1].href);
}

/** A page opened: its address decides the step, so the browser's Back goes a step back. Another page closes it for now
    (Home asks to continue). */
export function guideArrives(path: string, search: string) {
  quiet = false;
  if (!running()) return (guide || guideStoreOn()) && closeGuide();
  const step = who() === null ? 0 : stepAt(path, search);
  if (step) show(step);
  else closeGuide();
}

/* the made-up store went on this page, which was built again for it */
let quiet = false;
/** Whether the page only looks as if it just opened: no other pop-up drops on him right after the guide */
export const guideJustClosed = () => quiet;

/** Closed for now: not an end */
export function closeGuide() {
  if (endGuideStore()) quiet = true;
  set(null);
  write(() => sessionStorage, RUNNING + (who() ?? ""), null);
}

/** Finished or skipped: it never opens by itself again. The first end is the one kept. */
export function endGuide(end: GuideEnd) {
  const name = who();
  const body = { step: guide?.step ?? 1, end };
  closeGuide();
  if (name === null || ended(name)) return;
  endedHere.add(name);
  write(() => localStorage, ENDED + name, name ? JSON.stringify(body) : "1");
  if (name) void sendEnd(name, body);
}
