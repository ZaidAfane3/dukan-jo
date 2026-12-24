import { demoActive, signedInAs } from "./demoSandbox";
import { isGuest } from "./guest";
import { pageTab } from "./pageStorage";

/* The marks an account leaves in this browser and tab (accounts.ts sets them), apart from the code that signs in and
   out: every page looks at them to know whether the merchant's part is needed (Boot.tsx) */

/** The browser's mark of the signed-in account */
export const ACCOUNT_MARK = "bastah-account";
/** Set in sessionStorage when a tab was sent to sign in because its session ended: the sign-in page says so (SaveNotice.tsx) */
export const SIGNED_OUT_NOTE = "bastah-signed-out";
/** The note's value when the account was signed in on another device (one device at a time: server/auth.ts makeSession):
    the sign-in page is covered by the message that says so (OtherDeviceScreen.tsx) */
export const SIGNED_OUT_OTHER_DEVICE = "other-device";
/** And when another account was signed in in another tab: that one is signed in while the note is read */
export const SIGNED_OUT_OTHER_ACCOUNT = "other-account";
/** This tab was signed in to an account (accounts.ts tabHadAccount) */
export const HAD_ACCOUNT = "bastah-had-account";
/** A log out the server has not heard of yet (accounts.ts endServerSession) */
export const LOGOUT_PENDING = "bastah-logout-pending";

/** Whether this tab was signed in to an account */
export function tabHadAccount(): boolean {
  try {
    return pageTab.getItem("seen-account-profile") !== null || pageTab.getItem(HAD_ACCOUNT) === "1";
  } catch {
    return false;
  }
}

/** Whether a merchant, a guest or the tour is here, or was and something is left to say or send for him */
export function merchantHere(): boolean {
  if (demoActive() || signedInAs() || isGuest() || tabHadAccount()) return true;
  try {
    return pageTab.getItem(SIGNED_OUT_NOTE) !== null || localStorage.getItem(LOGOUT_PENDING) === "1";
  } catch {
    return false;
  }
}
