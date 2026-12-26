"use client";

import { useLayoutEffect, useRef } from "react";

/* What is typed while a save runs, or in the "Saved" moment before a form closes, would be lost without a word: the form
   closes (or shows the server's answer) over it. A form that closes once saved holds everything in it but its Save
   button (StatefulButton.tsx) meanwhile: `ref={useSaveHold(sending || saved)}` on the form's box. A form that stays open
   keeps what was typed instead (as in Settings: profileFollows). */

/* the save buttons, which must keep saying "Saving" and "Saved" */
const SAVE = "[data-save-state]";
/* the boxes `readOnly` works on: the one being typed in keeps the focus that way */
const TYPED = "textarea, input:not([type=checkbox]):not([type=radio]):not([type=color]):not([type=file]):not([type=range])";

/** Holds everything in `box` but its save buttons; the function given back lets go, and puts the focus back where it was */
export function holdFields(box: HTMLElement): () => void {
  const had = document.activeElement as HTMLElement | null;
  const inside = !!had && had !== box && box.contains(had);
  const typing = inside && had.matches(TYPED) && !(had as HTMLInputElement).readOnly ? (had as HTMLInputElement) : null;
  const held: Element[] = [];
  const shut = (el: Element) => {
    for (const c of Array.from(el.children)) {
      if (c === typing || c.matches(SAVE)) continue;
      if (c.querySelector(SAVE) || (typing && c.contains(typing))) shut(c);
      else if (!c.hasAttribute("inert")) {
        c.setAttribute("inert", "");
        held.push(c);
      }
    }
  };
  shut(box);
  if (typing) typing.readOnly = true;
  return () => {
    held.forEach((c) => c.removeAttribute("inert"));
    if (typing) typing.readOnly = false;
    /* a button or a list that had the focus lost it while held */
    if (inside && had.isConnected && (!document.activeElement || document.activeElement === document.body)) had.focus({ preventScroll: true });
  };
}

/** For the box around a form's fields: they can't change while `on` */
export function useSaveHold<T extends HTMLElement = HTMLDivElement>(on: boolean) {
  const box = useRef<T>(null);
  useLayoutEffect(() => (on && box.current ? holdFields(box.current) : undefined), [on]);
  return box;
}
