"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useState } from "react";
import { closeGuide, guideArrives, useGuide } from "./welcomeGuideState";

type Card = typeof import("./WelcomeGuideCard").WelcomeGuideCard;

/** The welcome guide's place (welcomeGuideState.ts), beside the pages so it stays while they change. Its card is loaded only
    when it opens; if that fails it closes for now, and the dashboard goes on. */
export function WelcomeGuide() {
  const path = usePathname() ?? "";
  const guide = useGuide();
  const [Card, setCard] = useState<Card | null>(null);
  useLayoutEffect(() => void guideArrives(path, window.location.search), [path]);
  const load = !!guide && !Card;
  useEffect(() => {
    if (load) import("./WelcomeGuideCard").then((m) => setCard(() => m.WelcomeGuideCard), closeGuide);
  }, [load]);
  return guide && Card ? <Card guide={guide} /> : null;
}
