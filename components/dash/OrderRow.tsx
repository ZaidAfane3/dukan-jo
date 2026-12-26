"use client";

import { Reorder, useDragControls } from "framer-motion";

const line = { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

/** One row of a list put in order by hand (inside framer-motion's Reorder.Group, whose value it is): pulled by its handle, so
    the rest of the row keeps its own presses, or moved one place by its arrows (keyboard). The info pages' «ترتيب التذييل» and
    Diwan's order of the theme store. `onDrop`: the row was let go. */
export function OrderRow<T>({ value, first, last, onUp, onDown, onDrop, words, children }: { value: T; first: boolean; last: boolean; onUp: () => void; onDown: () => void; onDrop?: () => void; words: { drag: string; up: string; down: string }; children: React.ReactNode }) {
  const drag = useDragControls();
  const arrow = "grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-dk-soft hover:text-fg disabled:pointer-events-none disabled:opacity-30";
  return (
    <Reorder.Item value={value} dragListener={false} dragControls={drag} onDragEnd={onDrop} className="relative flex items-center gap-1 rounded-xl bg-white ps-1" whileDrag={{ scale: 1.01, boxShadow: "0 10px 24px -12px rgb(var(--dark) / .35)", zIndex: 2 }}>
      <span
        role="img"
        aria-label={words.drag}
        title={words.drag}
        onPointerDown={(e) => {
          e.preventDefault();
          drag.start(e);
        }}
        className="grid h-9 w-7 shrink-0 cursor-grab touch-none place-items-center text-muted active:cursor-grabbing"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden><circle cx="9" cy="6" r="1.5" /><circle cx="15" cy="6" r="1.5" /><circle cx="9" cy="12" r="1.5" /><circle cx="15" cy="12" r="1.5" /><circle cx="9" cy="18" r="1.5" /><circle cx="15" cy="18" r="1.5" /></svg>
      </span>
      {children}
      <button type="button" onClick={onUp} disabled={first} aria-label={words.up} title={words.up} className={arrow}>
        <svg {...line}><path d="M12 19V5M6 11l6-6 6 6" /></svg>
      </button>
      <button type="button" onClick={onDown} disabled={last} aria-label={words.down} title={words.down} className={arrow}>
        <svg {...line}><path d="M12 5v14M6 13l6 6 6-6" /></svg>
      </button>
    </Reorder.Item>
  );
}
