/* What the pages keep in memory (the bell's list, the menu's numbers, his courier proofs...) outlives a log out: the
   app moves to the sign-in page without loading again, so the next account signed in on the same tab would be shown it.
   Whoever keeps something of the account outside its own page, not under the account's name, forgets it here: every
   sign-in, sign-out and change of account goes through demoSandbox.ts signInAs, which tells them all. No imports, so
   any file may use it while it is still loading. */

const forgets = new Set<() => void>();

/** Calls `f` each time this tab goes to another account, or to none (not when the same account gets a new email).
    Gives the function that stops it. */
export function onAccountChange(f: () => void): () => void {
  forgets.add(f);
  return () => void forgets.delete(f);
}

/** The account changed (demoSandbox.ts signInAs only) */
export function accountChanged() {
  for (const f of [...forgets]) {
    try {
      f();
    } catch {
      /* one page's problem must not keep another's from forgetting */
    }
  }
}
