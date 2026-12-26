"use client";

import { usePathname } from "next/navigation";
import { useLayoutEffect } from "react";
import { TWO_STEP_ASK, TWO_STEP_BACK } from "./accounts";
import { heardAboutPending, onHeardAboutChange } from "./HeardAbout";
import { onPopupSlot, popupSlot, popupSlotChanged, watchStarted } from "./MerchantPopup";
import { loadGuideCard } from "./WelcomeGuide";
import { changesDone } from "./store/memory";
import { askGuide, guideJustClosed, guideNow, guideWaiting, openGuide, sendGuideEnd, useGuide } from "./welcomeGuideState";
import { stepAt } from "./welcomeGuidePages";
/* the card's look, here and not with its own code: while a style file is on its way no other page opens */
import "./welcomeGuide.css";

/* the server's answer and the card's code later than this: it waits for the next visit to Home */
const LATE = 6000;
const marked = (key: string) => {
  try {
    return sessionStorage.getItem(key) !== null;
  } catch {
    return false;
  }
};

/** Home opened: the welcome guide opens by itself, once in an account's life, when «كيف سمعت عن بسطة؟» and the 2-step
    ask are over, no other pop-up has the tab's place (MerchantPopup.tsx popupSlot), and he started nothing on the page
    meanwhile. Else on a later visit. Returns the way to stop. */
export function waitToStart(): () => void {
  if (!guideWaiting()) return () => {};
  let over = false;
  let held = false;
  const watch = watchStarted();
  const look = (later: boolean) => {
    if (over || popupSlot.open || popupSlot.doc || heardAboutPending() || marked(TWO_STEP_ASK)) return;
    /* opened from the account menu meanwhile; or "Turn on 2-step sign-in" was pressed, and he is on his way to Settings */
    if (guideNow() || (later && marked(TWO_STEP_BACK))) return stop();
    /* the other pop-ups wait while the server is asked and the card's code comes: it opens only when it can be seen */
    popupSlot.open = held = true;
    const asked = Date.now();
    const card = loadGuideCard().then(() => true, () => false);
    void askGuide().then(async (at) => {
      const ready = at !== null && (await card);
      /* the pages are about to show another store: a change of his on its way gets its answer before */
      if (ready && at.first) await changesDone();
      if (over) return;
      const busy = watch.busy();
      stop();
      if (guideNow()) return;
      if (ready && !busy && Date.now() - asked <= LATE) return openGuide(at);
      popupSlot.open = held = false;
      popupSlotChanged();
    });
  };
  const stops = [onHeardAboutChange(() => look(true)), onPopupSlot(() => look(true))];
  const stop = () => {
    over = true;
    watch.stop();
    stops.forEach((f) => f());
  };
  look(false);
  return () => {
    stop();
    if (held) popupSlot.open = false;
  };
}

/** The dashboard bar's part of the welcome guide: starts it on Home, and keeps the tab's pop-up place on every page while
    it is open. At its end the place is free but nobody is told, so no other pop-up drops on him right after. */
export function WelcomeGuideStart() {
  const path = usePathname() ?? "";
  const on = !!useGuide();
  useLayoutEffect(() => {
    sendGuideEnd();
    if (stepAt(path, window.location.search) === 1) return waitToStart();
  }, [path]);
  useLayoutEffect(() => {
    if (!on && !guideJustClosed()) return;
    popupSlot.open = true;
    return () => void (popupSlot.open = false);
  }, [on]);
  return null;
}
