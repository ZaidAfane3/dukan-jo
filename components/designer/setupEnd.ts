/* The setup's last save brings «متجرك جاهز» (StoreReadyCard.tsx, /onboarding) up a moment after the server kept it. By then
   he may have gone on to something else, and the jump would take it from him. */

/** What the designer is doing when the ready card's turn comes */
export type SetupEndNow = {
  /** the designer is still the page he is on */
  here: boolean;
  /** he is already on his way out */
  leaving: boolean;
  /** changed something since the save */
  dirty: boolean;
  /** one of the designer's own dialogs is open (ownDialog.ts), a new page's too */
  dialog: boolean;
  /** a picture is being cut */
  cutting: boolean;
  /** he is naming a design of his own in the ⋯ menu */
  naming: boolean;
};

/** "go": the ready card comes up. "stay": he is busy here, so he stays and is told the store is still closed.
    "gone": he left or is leaving, nothing more happens. */
export function setupEndStep(now: SetupEndNow): "go" | "stay" | "gone" {
  if (!now.here || now.leaving) return "gone";
  return now.dirty || now.dialog || now.cutting || now.naming ? "stay" : "go";
}
