import type { CSSProperties } from "react";

/* The part of a picture a merchant chose to keep in sight (chosen with FocusPicker.tsx) */

export type Focus = { x: number; y: number; /* 1 = the whole picture; up to 3 = zoomed in on the point */ zoom?: number };

/** How a picture sits in its frame for a focus: the point stays visible, and with a zoom the picture grows around that point */
export const focusStyle = (f?: Focus): CSSProperties | undefined =>
  f ? { objectPosition: `${f.x}% ${f.y}%`, ...(f.zoom && f.zoom > 1 ? { transform: `scale(${f.zoom})`, transformOrigin: `${f.x}% ${f.y}%` } : {}) } : undefined;
