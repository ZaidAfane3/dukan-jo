"use client";

import type { Lang } from "../content";
import { dismissToast, toast } from "../dash/Toast";

/* «حُذف … / تراجع» (designer notes: removing a banner or a section gave no message): a note in the shared toast stack
   (components/dash/Toast.tsx) with an Undo button for a few seconds. `undo` puts the very thing back where it was (not
   one step of the history, so what he changed since stays). */
const words = {
  en: { removed: (n: string) => `Removed “${n}”`, undo: "Undo", undone: "Brought back", close: "Close" },
  ar: { removed: (n: string) => `حُذف «${n}»`, undo: "تراجع", undone: "أُعيد", close: "إغلاق" },
};

let seq = 0;

export function sayRemoved(lang: Lang, name: string, undo: () => void) {
  const w = words[lang];
  const key = `designer-removed:${++seq}`;
  toast({
    key,
    tone: "none",
    title: w.removed(name),
    duration: 7000,
    bar: true,
    closable: true,
    closeLabel: w.close,
    action: (
      <button
        type="button"
        className="tst-act px-2"
        onClick={() => {
          undo();
          dismissToast(key);
          toast({ key: `${key}:back`, tone: "good", title: w.undone, duration: 2200 });
        }}
      >
        {w.undo}
      </button>
    ),
  });
}

/** `list` with `item` put back at place `i` (or at the end when the list is shorter now) */
export const putBack = <T,>(list: T[], i: number, item: T): T[] => {
  const n = [...list];
  n.splice(Math.min(i, n.length), 0, item);
  return n;
};
