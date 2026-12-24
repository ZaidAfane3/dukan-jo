import { signedInAs } from "./demoSandbox";
import { keysIn } from "./pageStorage";
import { UNSENT } from "./store/unsent";
import { bounceIfSuspended } from "./suspended";

/* Whether this tab may send anything for the account signed in here, and what it does once it may not. The session is the
   browser's: another tab, or another device, can end it while this one is open. */

/** The header naming the account a request is for (server/auth.ts otherAccount): the server refuses it with 409
    "other-account" when the browser's session is now another account's (signed in from another tab) */
export const ACCOUNT_HEADER = "X-Dukkan-Account";
export const accountHeader = (owner: string | null = signedInAs()): Record<string, string> => (owner ? { [ACCOUNT_HEADER]: encodeURIComponent(owner) } : {});

/* This tab's session is gone (signed out here or in another tab, another account signed in, the store suspended): nothing
   more is sent from it, since the browser's cookie may now be another account's. Signing out and in again load no page, so
   a sign-in has to undo it (sendAgain). */
let over = false;
/** Nothing more is sent from this tab; leaving it is not held up either */
export function stopSending(): void {
  over = true;
}
/** This tab may send again: someone signed in here, or its session turned out to be the same account's still */
export function sendAgain(): void {
  over = false;
}
/* While the account's email changes: whatever named it by the old one would be refused as another account's. Apart from
   `over`, so its end never lets a tab send whose session was lost meanwhile. */
let pauses = 0;
/** Nothing is asked or sent from this tab until the function it gives is called */
export function pauseSending(): () => void {
  pauses++;
  let done = false;
  return () => {
    if (!done) pauses--;
    done = true;
  };
}
export const stopped = (): boolean => over || pauses > 0;

/* what accounts.ts does when a read or a change is answered "signed out" (it sends the tab to sign in, or to the suspended page) */
let onLost: (() => void) | null = null;
export const whenSignedOut = (fn: () => void) => {
  onLost = fn;
};
/** A read or a change of this tab was answered "signed out" or "other account". Nobody is signed in here any more: it was
    asked before he logged out, and a guest in the same tab goes on. */
export function lostSession(): void {
  if (!signedInAs()) return;
  stopSending();
  if (onLost) onLost();
  else void bounceIfSuspended();
}

/* Whether this tab may change the account's data: only its one active Bastah tab may (oneTab.ts) */
let gate: () => boolean = () => true;
export const gateChanges = (fn: () => boolean) => {
  gate = fn;
};
export const maySend = (): boolean => !stopped() && gate();

/** True when this tab has to leave (its session is over): a page with work not sent keeps it but does not ask the browser to
    hold the leave (components/Support.tsx drafts) */
export const leaveUnasked = (): boolean => over;

/* What is said beside the form (SaveNotice.tsx): learnt after its answer, or with its own way out (a theme to buy, a plan to
   ask for). "design-saved" says nothing: it takes away what was said of the design before this Save. */
export const NOTE = "bastah-note";
export type Note =
  | "picture-gone"
  | "theme-not-bought"
  | "not-ready"
  | "design-too-big"
  | "media-day"
  | "media-full"
  | "background-gone"
  | "background-day"
  | "background-full"
  | "background-later"
  | "plan-next"
  | "plan-video"
  | "design-saved";
/** `theme`: the one he has not bought. `missing`, `why`: what the store that can't open needs (the server's answer). `since`:
    when the Save that was kept began. */
export type Told = { what: Note; theme?: string; missing?: unknown; why?: unknown; since?: number };
export const tellNote = (what: Note, about: Omit<Told, "what"> = {}) => window.dispatchEvent(new CustomEvent<Told>(NOTE, { detail: { what, ...about } }));

/* ---------------- the account's email changed ----------------
   What this browser keeps for an account is named after its email. Left under the old one nothing would read it again, and
   the next sign-in would remove it as another account's (forgetAccount.ts). */

/* "<name>:<email>" in localStorage: his ticket drafts (ticketDrafts.ts), when this browser first saw the account
   (TwoStepPrompt.tsx: the 2-step reminder's clock), the "Use here" message between tabs (oneTab.ts), that "How did you hear
   about Bastah?" is settled (HeardAbout.tsx), how much room its pages start with (keptRoom.tsx), that his store's opening was celebrated (StoreOpenedPopup.tsx,
   StoreReadyCard.tsx), that its welcome guide ended (welcomeGuideState.ts), and his unsent work */
const NAMED = ["bastah-ticket-drafts:", "bastah-2fa-first-seen:", "bastah-tab-message:", "bastah-heard-done:", "bastah-room:", "bastah-open-greeted:", "bastah-ribbon-cut:", "bastah-guide-done:", UNSENT];
/* this tab's sends held for Undo, "<key>:<email>", each naming its account inside too (heldSend.tsx keepDraft) */
const HELD_SENDS = [/^seen-ticket-draft:/, /^seen-bug-draft:/, /^seen-reply-draft-\d+:/];

/* The old key goes first, since a nearly full browser has no room for both; with no room for the new one either (a longer
   email), it is put back as it was: false. */
function moveKey(from: string, to: string): boolean {
  try {
    const ls = window.localStorage;
    const v = ls.getItem(from);
    if (v === null) return true;
    ls.removeItem(from);
    try {
      ls.setItem(to, v);
    } catch {
      ls.setItem(from, v);
      return false;
    }
  } catch {
    /* storage blocked: nothing kept to move */
  }
  return true;
}

/** The browser's own keys named after the account follow its new email, each on its own: one that can't be moved never
    stops the others. False: one of them had no room. */
export function renameKept(from: string, to: string): boolean {
  if (!from || !to || from === to) return true;
  const moved = NAMED.map((name) => moveKey(name + from, name + to));
  try {
    const ss = window.sessionStorage;
    const keys = keysIn(ss).filter((k) => k.endsWith(`:${from}`) && HELD_SENDS.some((p) => p.test(k)));
    for (const k of keys) {
      const raw = ss.getItem(k);
      if (raw === null) continue;
      let v = raw;
      try {
        const d = JSON.parse(raw) as Record<string, unknown>;
        /* it is only ever given back to the account it names */
        if (d && typeof d === "object" && d.owner === from) v = JSON.stringify({ ...d, owner: to });
      } catch {
        /* not ours to read: moved as it is */
      }
      ss.setItem(`${k.slice(0, -from.length)}${to}`, v);
      ss.removeItem(k);
    }
  } catch {
    /* storage blocked: nothing kept to move */
  }
  return moved.every(Boolean);
}
