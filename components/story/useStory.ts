"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import type { Lang } from "../content";
import type { Payment } from "../safeOrder";
import { cleanMoney } from "../safe";
import { clearDraft, DEFAULT_COLOR, DRAFT_EVENT, DRAFT_KEY, EMPTY_DRAFT, readDraft, startsOver, writeDraft, type StoryDraft } from "./storyDraft";
import { KINDS, sampleOf, samplesFor, STORY } from "./storyContent";

/* One draft for every part of the page (and the sign-up page): what is typed in one place shows in all of them at once. */

let now: StoryDraft | null = null;
/* asked once for each page load, by the first part that needs the draft; the address is the one the page was loaded at */
let asked = false;
function current(): StoryDraft {
  if (!asked) {
    asked = true;
    const load = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (load && startsOver({ path: new URL(load.name).pathname, type: load.type, referrer: document.referrer, origin: location.origin })) clearDraft();
  }
  return (now ??= readDraft());
}

function subscribe(tell: () => void) {
  const other = (e: StorageEvent) => {
    /* changed in another tab (or carried into an account there) */
    if (e.key !== null && e.key !== DRAFT_KEY) return;
    now = null;
    tell();
  };
  window.addEventListener(DRAFT_EVENT, tell);
  window.addEventListener("storage", other);
  return () => {
    window.removeEventListener(DRAFT_EVENT, tell);
    window.removeEventListener("storage", other);
  };
}

/** A change, or how to make it from the draft as it is by then (after waiting for a photo) */
export type Change = (patch: Partial<StoryDraft> | ((d: StoryDraft) => Partial<StoryDraft>)) => boolean;

/** The draft, and a way to change it. `change` answers false when the browser had no room for it (then nothing changes) */
export function useStory(): { draft: StoryDraft; change: Change } {
  const draft = useSyncExternalStore(subscribe, current, () => EMPTY_DRAFT);
  const change = useCallback<Change>((given) => {
    const patch = typeof given === "function" ? given(current()) : given;
    const next = { ...current(), ...patch };
    /* a browser that blocks storage altogether still plays the story; only a photo too big for it is refused */
    if (!writeDraft(next) && patch.products) return false;
    now = next;
    window.dispatchEvent(new Event(DRAFT_EVENT));
    return true;
  }, []);
  return { draft, change };
}

/** The draft was carried into an account: this page forgets its copy too */
export function forgetStory() {
  now = null;
  window.dispatchEvent(new Event(DRAFT_EVENT));
}

export type ShownProduct = { id: string; image: string; name: string; price: number; focus?: string; qty: string; kind: string };
export type ShownStore = { named: boolean; name: string; slug: string; color: string; about: string; products: ShownProduct[]; pays: Payment[] };

/** A product's category as it will be in his store: a sample's own kind; his own photo's only when he sells one thing */
export function kindOf(id: string, d: StoryDraft, lang: Lang): string {
  const of = (k: string | undefined) => KINDS.find((x) => x.id === k)?.name[lang] ?? "";
  const sample = sampleOf(id);
  if (sample) return of(sample.kind);
  const all = [...d.kinds.map(of), d.sells.trim()].filter(Boolean);
  return all.length === 1 ? all[0] : "";
}

/** The store as the story draws it: what he entered, and samples for what he has not reached yet */
export function useShownStore(draft: StoryDraft, lang: Lang): ShownStore {
  return useMemo(() => {
    const products: ShownProduct[] = draft.products.length
      ? draft.products.map((p) => ({ id: p.id, image: p.image, name: p.name || STORY.products.name[lang], price: Number(cleanMoney(p.price)) || 0, focus: sampleOf(p.id)?.focus, qty: p.qty ?? "", kind: kindOf(p.id, draft, lang) }))
      : samplesFor(draft.kinds).slice(0, 3).map((s) => ({ id: s.id, image: s.image, name: s.name[lang], price: s.price, focus: s.focus, qty: "", kind: kindOf(s.id, draft, lang) }));
    return {
      named: draft.name.trim() !== "",
      name: draft.name.trim() || STORY.yours[lang],
      /* the example address the whole site shows (components/safe.ts "your-store") */
      slug: draft.slug || "your-store",
      color: draft.color || DEFAULT_COLOR,
      about: draft.about.trim() || STORY.look.ph[lang],
      products,
      pays: draft.pays ?? ["cliq", "card", "cash"],
    };
  }, [draft, lang]);
}

export const money = (n: number, lang: Lang) => `${Number.isInteger(n) ? n : n.toFixed(2)} ${STORY.jod[lang]}`;

/** Words on the store's colour: white or Dark, whichever reads better (the storefront's own rule, storefront/parts.tsx onColor) */
export function wordsOn(hex: string): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return "white";
  const n = parseInt(m[1], 16);
  const ch = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const lum = 0.2126 * ch(n >> 16) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255);
  return 1.05 / (lum + 0.05) >= (lum + 0.05) / 0.0562 ? "white" : "rgb(var(--dark))";
}
