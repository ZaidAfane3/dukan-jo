"use client";

import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { leaveFirst, leaveHeld, leaveReleased, onLeaveChange } from "./leaveGuard";
import { askOnBack, dropLeaveStep } from "./leaveStep";

/* The watch on a page's exits while a form of it has changes that are not saved (leaveGuard.ts): a link, the browser's Back,
   a reload and closing the tab. One for the dashboard and the store designer (LeaveAsk.tsx) and one for Diwan (diwan/useUnsaved.tsx), each with
   its own box for the question. */

const never = () => false;

/** `home`: the page Back opens when there is nothing before this one. `unasked`: the tab is being left on purpose.
    `on`: false while the page watches its exits itself. */
export function useLeaveWatch(home: string, unasked: () => boolean = never, on = true) {
  const router = useRouter();
  const held = useSyncExternalStore(onLeaveChange, leaveHeld, never);
  useEffect(() => {
    /* read again: `held` can still be the form of the page just left, going in this same moment */
    if (!on) return;
    if (!held || !leaveHeld()) return dropLeaveStep();
    /* closing or reloading the tab: only the browser can ask. Not when the tab signs out or reloads itself on purpose. */
    const onUnload = (e: BeforeUnloadEvent) => {
      if (leaveReleased() || unasked()) return;
      e.preventDefault();
      e.returnValue = "";
    };
    /* a link of the app: asked first, then followed as it was pressed */
    const onClick = (e: MouseEvent) => {
      if (leaveReleased() || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement) || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const to = new URL(a.href, window.location.href);
      if (to.origin !== window.location.origin || (to.pathname === window.location.pathname && to.search === window.location.search)) return;
      e.preventDefault();
      e.stopPropagation();
      leaveFirst(() => (a.isConnected ? a.click() : router.push(to.pathname + to.search + to.hash)));
    };
    const stopBack = askOnBack({ held: leaveHeld, ask: leaveFirst, home: () => router.push(home) });
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
      stopBack();
    };
  }, [held, router, home, unasked, on]);
}
