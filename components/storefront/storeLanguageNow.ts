"use client";

import { useSyncExternalStore } from "react";
import { usePublicSettings } from "../platformPublic";
import { designMine, type DesignOp } from "../store/design";
import { send, useKind, type Outcome } from "../store/memory";
import { kindNow } from "../store/now";
import { storeDesignLanguage, type StoreLanguage } from "../storeEnglish";
import { staffStorePage } from "../staffStore";

/* His own store's language in the dashboard (components/storeEnglish.ts): what the setup's Store identity step shows and
   saves, and what every form that asks his store's words reads to show the boxes of its languages only. Read from the
   design his store will have: the store's own design once it is live; before that the draft kept for it. */

/** The language the design of his store chose, whatever Diwan has on: the server's rule too (storeEnglish.ts
    storeDesignLanguage: the store's own design once it is live, else the draft). Before they are known: Arabic. */
export function myDesignLanguage(): StoreLanguage {
  if (typeof window === "undefined") return "ar";
  /* the starter template and Diwan's themes are written in both */
  if (staffStorePage()) return "both";
  return storeDesignLanguage(kindNow("design")?.config ?? undefined, kindNow("draft"));
}

/** The languages his store is in now: its design's choice while Diwan's store_english switch is on, both with it off */
function myStoreLanguage(featureOn: boolean): StoreLanguage {
  return featureOn ? myDesignLanguage() : "both";
}

/** The one language his store is in now ("ar" or "en"), or null for both (see myStoreLanguage) */
export function myOnlyLang(featureOn: boolean): "ar" | "en" | null {
  const l = myStoreLanguage(featureOn);
  return l === "both" ? null : l;
}

/** Saves his store's language into the design his store will have, and into the work he left unsaved in the designer (its
    Save would put the old one back). A store with no design made yet keeps only the language: the designer puts it on the
    design it makes (storage.ts pendingDraftLanguage). */
export function saveMyStoreLanguage(l: StoreLanguage): Promise<Outcome> {
  const op: DesignOp = { op: "language", kind: "design", id: "main", was: myDesignLanguage(), set: l };
  return send([op], { mine: designMine(op) });
}

const nothing = () => () => {};

/** His store's languages, kept up to date: "both" while Diwan's switch is off, and on the staff's own designs. Before the
    design is known: Arabic (a new store's); `useStoreLanguageKnown` says whether it is. */
export function useStoreLanguage(): StoreLanguage {
  const featureOn = usePublicSettings().store_english.on;
  const staff = useSyncExternalStore(nothing, staffStorePage, () => false);
  const design = useKind("design", !staff).value.config;
  const draft = useKind("draft", !staff).value;
  return staff || !featureOn ? "both" : storeDesignLanguage(design ?? undefined, draft);
}
/** Whether they are still on their way: what is drawn in them waits, and goes on without them when they can't be read */
export function useStoreLanguageWaits(): boolean {
  const staff = useSyncExternalStore(nothing, staffStorePage, () => false);
  const design = useKind("design", !staff).state;
  const draft = useKind("draft", !staff).state;
  return !staff && (design === "loading" || draft === "loading");
}
/** Whether his store's languages are known: a form that asks for his words waits for them */
export function useStoreLanguageKnown(): boolean {
  const staff = useSyncExternalStore(nothing, staffStorePage, () => false);
  const design = useKind("design", !staff).state;
  const draft = useKind("draft", !staff).state;
  return staff || (design === "ready" && draft === "ready");
}
