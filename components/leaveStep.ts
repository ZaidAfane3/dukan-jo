"use client";

/* The extra step LeaveAsk.tsx keeps in the browser's history while a form has changes that are not saved: the browser's Back
   lands on the form's own page first, where it can be asked about (as the designer's own).
   A page opened from that step takes its place instead of coming after it: its push becomes a replace, so one Back returns
   from it, not two. Going back first and opening the page after would be a race: Back is only done a moment later, and the
   router drops the page it is opening when that Back arrives. */

import { leaveReleased } from "./leaveGuard";

const STEP = "dkLeaveStep";

/** On the extra step of this page (it names its page: Next copies a step's state onto a page that replaces it) */
export const onLeaveStep = () => window.history.state?.[STEP] === window.location.pathname;

let watched = false;
function watchPush() {
  if (watched) return;
  watched = true;
  const push = window.history.pushState;
  window.history.pushState = function (state, unused, url) {
    const to = new URL(url ?? "", window.location.href);
    /* the page's own steps (a filter, a tab in the address) stay as they are, unless he said yes to leaving for one */
    const leaves = to.pathname !== window.location.pathname || (leaveReleased() && to.search !== window.location.search);
    if (!onLeaveStep() || !leaves) return push.call(window.history, state, unused, url);
    const { [STEP]: _step, ...rest } = state ?? {};
    return window.history.replaceState(rest, unused, url);
  };
}

export function addLeaveStep() {
  if (onLeaveStep()) return;
  watchPush();
  window.history.pushState({ ...(window.history.state ?? {}), [STEP]: window.location.pathname }, "", window.location.href);
}
