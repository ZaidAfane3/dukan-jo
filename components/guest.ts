/* "Continue without an account" (the sign-in page's guest button, SignupForm.tsx): the team's way in for testing. A guest
   gets the dashboard with an empty store kept in this browser only, as the prototype had it; nothing of it is on the
   server, and the server never treats a guest as anyone (every dashboard API still answers 401 without a real session).

   middleware.ts sends a visitor with no session to sign in before a dashboard page is sent, and it can see only
   cookies. So the guest button leaves this cookie as its mark: with it, the page and the tour (/demo) are let through,
   and nothing else. It holds no name, no account and no secret: it only says "a guest, on purpose". It is a browser
   session cookie (gone when the browser closes), and a sign-in, a sign-up or a log out removes it (accounts.ts). This
   file is read by middleware.ts too, so it only touches the page's cookies inside its functions. */
export const GUEST_COOKIE = "bastah-guest";
/* its name before the Bastah rename (legacyNames.ts): still read, and cleared with it */
const OLD_GUEST_COOKIE = "dukkan-guest";

/** The guest button was pressed: the dashboard pages and the tour open in this browser with no account */
export function startGuest() {
  try {
    document.cookie = `${GUEST_COOKIE}=1; path=/; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
  } catch {
    /* cookies blocked: the dashboard sends him to sign in, as for any visitor */
  }
}

/** Signed in, signed up or logged out: no longer a guest */
export function endGuest() {
  try {
    document.cookie = `${GUEST_COOKIE}=; path=/; max-age=0; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
    document.cookie = `${OLD_GUEST_COOKIE}=; path=/; max-age=0; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
  } catch {
    /* cookies blocked */
  }
}

/** Whether this browser is in guest mode (the page's own check, accounts.ts syncOnOpen) */
export function isGuest(): boolean {
  try {
    const all = document.cookie.split("; ");
    return all.includes(`${GUEST_COOKIE}=1`) || all.includes(`${OLD_GUEST_COOKIE}=1`);
  } catch {
    return false;
  }
}
