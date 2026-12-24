import { oldName } from "./legacyNames";
import { keysIn } from "./pageStorage";
import { UNSENT } from "./store/unsent";

/* each name with its old "dukkan-" one beside it (legacyNames.ts): a key a tab on the old version wrote goes too */
const withOld = (names: string[]) => [...names, ...names.flatMap((n) => oldName(n) ?? [])];

/* Forgetting an account in this browser. Its store is on the server only (accounts.ts), but his pages keep some notes and
   words of his here: on a shared computer the next person could read them in the browser's tools. So a log out leaves
   nothing of the account behind.

   What is the account's in this browser:
   - the "bastah-<name>:<email>" keys in localStorage: the work he made and could not send (store/unsent.ts), the support
     ticket drafts (ticketDrafts.ts), the "Use here" message between tabs (oneTab.ts), when this browser first saw the
     account (TwoStepPrompt.tsx), that "How did you hear about Bastah?" is settled for it (HeardAbout.tsx);
   - "acct:..." keys there: the copy of a store that pages kept before 24 Dec 2026;
   - in this tab (sessionStorage): the sends held for "Undo" ("<key>:<email>", heldSend.tsx), that this tab asks no more
     how it heard about Bastah ("bastah-heard-checked:<email>", HeardAbout.tsx), and the tab's own notes
     of the account below (its profile, the 2-step ask, the bell and ticket lists of this tab).
   The language, the theme and the other device preferences are nobody's, and stay. So do Bastah's own copies (the
   theme catalog, the platform settings, the starter design) and the tab lease's id (the lease cookies themselves go
   with the account, oneTab.ts releaseTab). */

/* the tab's notes that belong to whoever is signed in, though not named by the account */
const TAB_NOTES = withOld([
  "seen-account-profile",
  "seen-account-phone",
  "seen-signed-in",
  "bastah-2fa-ask",
  "bastah-2fa-new",
  "bastah-2fa-back",
  "bastah-theme-back",
  "seen-notifications",
  "seen-tickets",
]);

const DRAFTS = "bastah-ticket-drafts:";

/* the "bastah-<name>:<email>" keys (see the list at the top) */
const NAMED = withOld([DRAFTS, "bastah-tab-message:", "bastah-2fa-first-seen:", "bastah-heard-done:", UNSENT]);
/* the same in this tab (sessionStorage) */
const TAB_NAMED = withOld(["bastah-heard-checked:"]);
/* the sends held for Undo (heldSend.tsx keepDraft): a new ticket, a bug report or idea, a reply on a ticket */
const HELD = [/^seen-ticket-draft:/, /^seen-bug-draft:/, /^seen-reply-draft-\d+:/];

type Area = "local" | "session";
const areaOf = (a: Area) => (a === "local" ? window.localStorage : window.sessionStorage);
function storedKeys(a: Area): string[] {
  try {
    return keysIn(areaOf(a));
  } catch {
    /* storage blocked: nothing kept */
    return [];
  }
}
const unstore = (a: Area, k: string) => areaOf(a).removeItem(k);

/* the account's keys in localStorage, and its sends held for Undo in this tab */
const ownKey = (k: string, email: string) => k.startsWith("acct:") || ((k.startsWith("bastah-") || k.startsWith("dukkan-")) && k.endsWith(`:${email}`));
const heldDraft = (k: string, email: string) => HELD.some((p) => p.test(k)) && k.endsWith(`:${email}`);

/** Removes from this browser everything kept for `email`. `keepUnsent`: the account was signed out without choosing to
    (its session was replaced by another device, ran out, or the store was suspended): only the work and the ticket words it
    has not sent (drafts, sends held for Undo) stay, for its next sign-in here. */
export function forgetAccount(email: string, o: { keepUnsent: boolean }) {
  if (!email) return;
  /* (under their old names too) */
  const keep = o.keepUnsent ? withOld([UNSENT + email, DRAFTS + email]) : [];
  storedKeys("local").forEach((k) => ownKey(k, email) && !keep.includes(k) && unstore("local", k));
  storedKeys("session").forEach((k) => {
    if (TAB_NOTES.includes(k) || TAB_NAMED.some((p) => k === p + email) || (!o.keepUnsent && heldDraft(k, email))) unstore("session", k);
  });
}

/* this tab's sends held for Undo kept for nobody (":" at the end: written while no account was signed in) */
const guestHeld = (k: string) => HELD.some((p) => p.test(k)) && k.endsWith(":");

/** This tab's sends held for Undo kept for nobody, as they are now (for forgetHeldSince) */
export function heldForNobody(): Map<string, string | null> {
  return new Map(storedKeys("session").filter(guestHeld).map((k) => [k, areaOf("session").getItem(k)]));
}

/** After a log out: a send held for Undo when he logged out goes as its page closes, by then for nobody (heldSend.tsx
    keepDraft takes the account at that moment), and could not be sent without his session. Its words are his, not the
    signed-out tab's: removed, unless they were already there before (`before`, from heldForNobody). */
export function forgetHeldSince(before: Map<string, string | null>) {
  storedKeys("session").forEach((k) => guestHeld(k) && before.get(k) !== areaOf("session").getItem(k) && unstore("session", k));
}

/** Removes what any account but `email` left in this browser (an account signing in or up here: the one before it was
    signed out without a log out). `before`: the account this tab went by until now; when it is another one (signed in over it, from
    the sign-in page, without a log out), this tab's notes of it go too (call this before keeping the new profile). */
export function forgetOtherAccounts(email: string, before: string | null = null) {
  if (!email) return;
  if (before && before !== email) storedKeys("session").forEach((k) => TAB_NOTES.includes(k) && unstore("session", k));
  storedKeys("local").forEach((k) => {
    const named = NAMED.find((p) => k.startsWith(p));
    const other = k.startsWith("acct:") || (!!named && k !== named + email);
    if (other) unstore("local", k);
  });
  /* this tab's sends held for Undo by another account ("" is the signed-out tab's own), and its notes named by another
     account */
  storedKeys("session").forEach((k) => {
    const held = HELD.find((p) => p.test(k));
    if (held && !k.endsWith(`:${email}`) && !k.endsWith(":")) unstore("session", k);
    const named = TAB_NAMED.find((p) => k.startsWith(p));
    if (named && k !== named + email) unstore("session", k);
  });
}
