/* Holding the page behind a window still, for every window drawn over a page (pop-ups, dialogs, the phone menu).
   Counted: two windows can be open at once and close in any order, and the page scrolls again when the last one closes.
   Each window keeping the page's old setting for itself left the page held for good when the first one opened closed
   first (the second one then put back the "hidden" it had found). A new window uses this, never body.style.overflow. */
let holds = 0;
let before = "";

/** Holds the page still; call what it returns, once, when the window goes away (an effect's cleanup). */
export function holdScroll(): () => void {
  if (holds++ === 0) {
    before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    if (--holds === 0) document.body.style.overflow = before;
  };
}
