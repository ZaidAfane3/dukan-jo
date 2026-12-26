"use client";

/* The extra step LeaveAsk.tsx and the store designer keep in the browser's history while something is not saved: the
   browser's Back lands on the form's own page first, where it can be asked about.
   A page opened from that step takes its place instead of coming after it: its push becomes a replace, so one Back returns
   from it, not two. Going back first and opening the page after would be a race: Back is only done a moment later, and the
   router drops the page it is opening when that Back arrives. */

import { leaveExits, leaveHeld, leaveReleased } from "./leaveGuard";

const STEP = "dkLeaveStep";
/* kept with the step: is there anything to go back to before its page? */
const BEFORE = "dkLeaveBefore";

/** On the extra step of this page (it names its page: Next copies a step's state onto a page that replaces it) */
export const onLeaveStep = () => window.history.state?.[STEP] === window.location.pathname;

/* the step's address, when a filter or a tab was changed on it: the entry under it is still the older one */
let stepHref = "";
/** Back from the step to the entry under it: it takes the step's address, before the router reads it */
function carryAddress() {
  if (stepHref && !onLeaveStep() && window.location.href !== stepHref) window.history.replaceState(window.history.state, "", stepHref);
}

let watched = false;
function watchPush() {
  if (watched) return;
  watched = true;
  const push = window.history.pushState;
  const replace = window.history.replaceState;
  /* a page writing its filter or tab into the address stays on the step (it gives a state of its own, without the mark) */
  window.history.replaceState = function (state, unused, url) {
    const to = new URL(url ?? window.location.href, window.location.href);
    if (!onLeaveStep() || to.pathname !== window.location.pathname) return replace.call(window.history, state, unused, url);
    stepHref = to.href;
    return replace.call(window.history, { [BEFORE]: window.history.state?.[BEFORE], ...(state ?? {}), [STEP]: to.pathname }, unused, url);
  };
  window.history.pushState = function (state, unused, url) {
    const to = new URL(url ?? "", window.location.href);
    /* the page's own steps (a filter, a tab in the address) stay as they are, unless he said yes to leaving for one */
    const leaves = to.pathname !== window.location.pathname || (leaveReleased() && to.search !== window.location.search);
    if (!onLeaveStep() || !leaves) return push.call(window.history, state, unused, url);
    const { [STEP]: _step, [BEFORE]: _before, ...rest } = state ?? {};
    return replace.call(window.history, rest, unused, url);
  };
}

export function addLeaveStep() {
  if (onLeaveStep()) return;
  watchPush();
  stepHref = "";
  const state = { ...(window.history.state ?? {}), [STEP]: window.location.pathname };
  window.history.pushState(state, "", window.location.href);
  /* a new step is always the last one, so the length now is this step, its page, and what came before them (a page of
     another site or the browser's new tab page counts too, which navigation.canGoBack leaves out) */
  window.history.replaceState({ ...window.history.state, [BEFORE]: window.history.length > 2 }, "", window.location.href);
}

const pageBefore = (): boolean => window.history.state?.[BEFORE] ?? window.history.length > 2;

/** Asks before the browser's Back leaves this page, until the function it gives is called. `ask(then)`: puts the question,
    and does `then` on yes, with the leaving let through (releaseLeave). `held`: there is still something not saved. */
export function askOnBack({ held, ask, home }: { held: () => boolean; ask: (then: () => void) => void; /* opens the page to go to when there is nothing before this one */ home: () => void }): () => void {
  const path = window.location.pathname;
  addLeaveStep();
  const before = pageBefore();
  const onPop = () => {
    if (leaveReleased() || onLeaveStep() || window.location.pathname !== path) return;
    carryAddress();
    /* forward to the step that is already there, not a new one: Chrome's Back button skips a page that adds steps nobody
       pressed for, so a second Back would leave without the question */
    window.history.forward();
    window.setTimeout(() => held() && !leaveReleased() && window.location.pathname === path && addLeaveStep(), 300);
    ask(() => {
      /* nothing before this page (it was opened in its own tab): the home page instead. Known beforehand, never guessed
         from a Back that takes long: opening a page then would stop that Back */
      if (before) window.history.go(onLeaveStep() ? -2 : -1);
      else home();
    });
  };
  window.addEventListener("popstate", onPop, true);
  return () => window.removeEventListener("popstate", onPop, true);
}

/* A Back that takes the step away is on its way: the page still says it is on the step until the browser has done it.
   Two watchers of one page (the designer's own and LeaveAsk.tsx) drop the same step in the same moment, and two Backs
   would take him out of the page he has just saved */
let droppingUntil = 0;

/** Goes back from the step without moving the page: the browser puts back where he was when the step was added, the top of
    a long form he has just saved at its end */
function backInPlace() {
  const [left, top] = [window.scrollX, window.scrollY];
  window.addEventListener("popstate", () => window.requestAnimationFrame(() => window.scrollTo({ left, top, behavior: "instant" })), { once: true });
  window.history.back();
}

/** Nothing to ask (saved, typed back, reloaded): the extra step goes, a moment later. Not once another page is being
    opened: that page takes its place (leaveStep.ts), and a Back now would stop it from opening. */
export function dropLeaveStep() {
  let drop = 0;
  let going = false;
  const arm = () => {
    window.clearTimeout(drop);
    if (going) carryAddress();
    going = false;
    if (!onLeaveStep()) return;
    const exits = leaveExits();
    const go = () => {
      if (exits !== leaveExits() || leaveHeld()) return;
      /* he said yes a moment ago: another page takes the step's place, or (another row of the same page) it goes after all */
      if (leaveReleased()) return void (drop = window.setTimeout(go, 1600));
      if (!onLeaveStep() || Date.now() < droppingUntil) return;
      droppingUntil = Date.now() + 1000;
      going = true;
      backInPlace();
    };
    drop = window.setTimeout(go, 400);
  };
  const onFollow = (e: MouseEvent) => {
    if ((e.target as Element | null)?.closest?.('a[href]:not([target="_blank"])')) window.clearTimeout(drop);
  };
  const onPop = () => {
    droppingUntil = 0;
    arm();
  };
  arm();
  window.addEventListener("popstate", onPop, true);
  document.addEventListener("click", onFollow, true);
  return () => {
    window.clearTimeout(drop);
    window.removeEventListener("popstate", onPop, true);
    document.removeEventListener("click", onFollow, true);
  };
}
