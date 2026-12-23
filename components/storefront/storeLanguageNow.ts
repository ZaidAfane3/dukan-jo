"use client";

import { useSyncExternalStore } from "react";
import { demoActive } from "../demoSandbox";
import { usePublicSettings } from "../platformPublic";
import { designLanguage, headerWithLanguage, storeDesignLanguage, type StoreLanguage } from "../storeEnglish";
import { staffStorePage } from "../staffStore";
import { loadConfig, loadDesignDraft, saveConfig, saveDesignDraft, storeIsLive } from "./storage";

/* His own store's language in the dashboard (components/storeEnglish.ts): what the setup's Store identity step shows and
   saves, and what every form that asks his store's words reads to show the boxes of its languages only. Read from the
   design his store will have: the store's own design once it is live; before that the designer's draft (where a design
   goes until the store can open: themes.ts designGoesToDraft, as the server keeps no design of a store not ready to sell),
   else the store's design. Read straight from this browser's keys (only the header's two fields), so a form can ask it at
   every drawing. */

const KEY = "seen-storefront";
const DRAFT_KEY = "seen-design-draft";
/** Fired on window when this page changed the store's language (the setup step or the designer saving it) */
export const STORE_LANGUAGE_EVENT = "bastah-store-language";

const goesToDraft = () => !demoActive() && !storeIsLive();

function readJson(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as unknown;
  } catch {
    return null;
  }
}

/** The language the design of his store chose, whatever Diwan has on: the server's rule too (storeEnglish.ts
    storeDesignLanguage: the store's own design once it is live, else the designer's draft), read from this browser's copy */
export function myDesignLanguage(): StoreLanguage {
  if (typeof window === "undefined") return "ar";
  /* the starter template and Diwan's themes are written in both */
  if (staffStorePage()) return "both";
  /* the tour: its sample store's design only */
  if (demoActive()) return designLanguage(readJson(KEY));
  return storeDesignLanguage(storeIsLive() ? readJson(KEY) : undefined, readJson(DRAFT_KEY));
}

/** The languages his store is in now: its design's choice while Diwan's store_english switch is on, both with it off */
export function myStoreLanguage(featureOn: boolean): StoreLanguage {
  return featureOn ? myDesignLanguage() : "both";
}

/** The one language his store is in now ("ar" or "en"), or null for both (see myStoreLanguage) */
export function myOnlyLang(featureOn: boolean): "ar" | "en" | null {
  const l = myStoreLanguage(featureOn);
  return l === "both" ? null : l;
}

/** Saves his store's language into the design his store will have (see above). False when the browser could not keep it. */
export function saveMyStoreLanguage(l: StoreLanguage): boolean {
  const draft = goesToDraft();
  /* a store with no design made yet keeps only the language: the designer puts it on the design it makes, from Diwan's
     starter template once it has come (storage.ts pendingDraftLanguage). A whole design made here could be the code's
     original, before the template comes (a new device), and the designer would open that draft instead. */
  const made = draft ? loadDesignDraft() : null;
  if (draft && !made) return keepLanguageOnly(l);
  const cfg = made || loadConfig();
  const next = { ...cfg, header: headerWithLanguage(cfg.header, l) };
  const ok = draft ? saveDesignDraft(next) : saveConfig(next);
  /* a live store's designer draft (work he left unsaved) takes the new language too, or its Save would put the old one back */
  if (ok && !draft) draftWithLanguage(l);
  if (ok) window.dispatchEvent(new Event(STORE_LANGUAGE_EVENT));
  return ok;
}

/* The language alone in the designer's draft (a store not live yet, with no design in it yet: everything else the draft
   keeps stays). The designer's «غادر دون حفظ» puts it back after dropping his changes (Designer.tsx exitLeave). */
export function keepLanguageOnly(l: StoreLanguage): boolean {
  const d = readJson(DRAFT_KEY);
  const rest = d && typeof d === "object" && !Array.isArray(d) ? d : {};
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...rest, language: l }));
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(STORE_LANGUAGE_EVENT));
  return true;
}

/* The designer's draft, if there is one, with only its language changed (everything else it keeps stays as it is) */
function draftWithLanguage(l: StoreLanguage) {
  const d = readJson(DRAFT_KEY);
  if (!d || typeof d !== "object" || Array.isArray(d)) return;
  const cfg = (d as { config?: unknown }).config;
  if (!cfg || typeof cfg !== "object" || Array.isArray(cfg)) return;
  const header = (cfg as { header?: unknown }).header;
  const h = header && typeof header === "object" && !Array.isArray(header) ? header : {};
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...d, config: { ...cfg, header: headerWithLanguage(h, l) } }));
  } catch {
    /* storage full: the store's own design has the language; the draft's Save would show the old one in the designer */
  }
}

const subscribe = (on: () => void) => {
  window.addEventListener("storage", on);
  window.addEventListener(STORE_LANGUAGE_EVENT, on);
  return () => {
    window.removeEventListener("storage", on);
    window.removeEventListener(STORE_LANGUAGE_EVENT, on);
  };
};

/** His store's languages, kept up to date (another tab, the setup step): "both" while Diwan's switch is off. Drawn on the
    server as Arabic (a new store's), then as this browser has it. */
export function useStoreLanguage(): StoreLanguage {
  const featureOn = usePublicSettings().store_english.on;
  const chosen = useSyncExternalStore(subscribe, myDesignLanguage, () => "ar" as StoreLanguage);
  return featureOn ? chosen : "both";
}
