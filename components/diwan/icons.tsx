/* A diwan is the hall where guests are received, and its doorway is an arch: the shape Diwan repeats, on purpose: the
   window of the welcome and the empty state. Diwan's logo is the owner's own files (public/diwan/svg), not drawn here. */

/** An empty arch (Diwan's doorway), for "nothing here yet": two-tone like every icon (owner's icon rule), a Dark line
    over the doorway filled Lavender tint, no tile. Diwan's empty state (ui.tsx Empty) draws it by default. */
export function ArchOutline({ className = "h-12 w-10" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 48" className={className} aria-hidden>
      <path d="M6 47V24C6 13 14 5 20 1.5 26 5 34 13 34 24v23Z" fill="var(--icon-tint)" stroke="none" />
      <path d="M6 47V24C6 13 14 5 20 1.5 26 5 34 13 34 24v23" fill="none" stroke="var(--icon-line)" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M1 47h38" stroke="var(--icon-line)" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
