import { accountData, demoActive, replaceAccountData, signedInAs, signInAs } from "./demoSandbox";
import { dropSaves, flushSaves, keepUnsent, resendOldPictures, savesPending, setOnlineRev } from "./serverSync";
import { asSuspension, forgetSuspension, rememberSuspension, SUSPENDED_PATH } from "./suspended";

/* The merchants' accounts. They live on the server (app/api/auth, the passwords hashed with scrypt, in a session cookie
   the page can't read). Each account has its own store: everything the dashboard saves is kept in this browser under
   the account that is signed in (see installAccounts in demoSandbox.ts) and also sent to the server (serverSync.ts),
   so signing up starts an empty store, and logging in, on any device and days later, brings that store back.

   The pages only call createAccount, logIn and logOut, and syncOnOpen runs on every page. */

export type PublicAccount = { email: string; name: string; phone: string };
type Reply = { result?: string; account?: PublicAccount; data?: Record<string, string>; rev?: number; times?: unknown; reason?: string; since?: string | null };

/* Signing out: the next person in this tab sees nothing of the account (settings and setup read these) */
function forgetProfile() {
  try {
    sessionStorage.removeItem("seen-account-profile");
    sessionStorage.removeItem("seen-account-phone");
  } catch {
    /* storage blocked */
  }
}

/* Kept for this tab, as the sign-up form does, so setup and settings can show the account's name, email and number */
function rememberProfile(a: PublicAccount) {
  try {
    sessionStorage.setItem("seen-account-phone", a.phone);
    sessionStorage.setItem("seen-account-profile", JSON.stringify(a));
  } catch {
    /* storage blocked */
  }
}

/** A call to the server: its answer, or null when it could not be reached */
async function call(path: string, method: "GET" | "POST", body?: unknown): Promise<{ status: number; reply: Reply } | null> {
  try {
    const r = await fetch(path, {
      method,
      credentials: "same-origin",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: r.status, reply: ((await r.json().catch(() => ({}))) ?? {}) as Reply };
  } catch {
    return null;
  }
}

/* This tab has the store as the server has it */
const SYNCED = "dukkan-synced";
const markSynced = () => {
  try {
    sessionStorage.setItem(SYNCED, "1");
  } catch {
    /* storage blocked */
  }
};

/** The account's store from the server, put into this browser. False when it could not be loaded. */
async function loadStore(): Promise<boolean> {
  const r = await call("/api/store", "GET");
  if (r?.status !== 200 || !r.reply.data) return false;
  /* a change this browser made that never reached the server (no connection) is kept, and sent again */
  replaceAccountData(keepUnsent(r.reply.data, r.reply.times));
  /* the products and coupons just taken include the store's orders up to this one (serverSync.ts) */
  setOnlineRev(r.reply.rev);
  markSynced();
  return true;
}

/** Makes a new account and signs in to it. "taken": that email already has an account; "taken-phone": that mobile
    does; "error": the server could not be reached or refused it. */
export async function createAccount(a: { email: string; name: string; phone: string; password: string }): Promise<"ok" | "taken" | "taken-phone" | "error"> {
  const r = await call("/api/auth/signup", "POST", a);
  const result = r?.reply.result;
  if (result === "taken" || result === "taken-phone") return result;
  if (result !== "ok" || !r?.reply.account) return "error";
  dropSaves();
  signInAs(r.reply.account.email);
  /* a new account starts with an empty store, even if this browser kept something under the same email before */
  replaceAccountData({});
  setOnlineRev(0);
  markSynced();
  askTwoStep();
  return "ok";
}

/** Signs in with an email (or mobile) and password, and brings back that account's store. "none": no account;
    "wrong": the password does not match; "suspended": Dukkan suspended the store (its reason and date are kept for
    the /suspended page); "code": the account has 2-step codes on, so logInCode must follow; "error": the server could
    not be reached. */
export async function logIn(id: string, password: string): Promise<"ok" | "wrong" | "suspended" | "code" | "slow-down" | "error"> {
  forgetSuspension();
  const r = await call("/api/auth/login", "POST", { id, password });
  const result = r?.reply.result;
  const suspension = asSuspension(r?.reply);
  if (suspension) rememberSuspension(suspension);
  if (result === "wrong" || result === "suspended" || result === "code" || result === "slow-down") return result;
  if (result === "none") return "wrong";
  if (result !== "ok" || !r?.reply.account) return "error";
  await signedIn(r.reply.account);
  askTwoStep();
  return "ok";
}

/** The 6-digit code from the authenticator app, after logIn answered "code". "expired": more than 10 minutes went by
    (sign in again); "slow-down": too many wrong codes. */
export async function logInCode(code: string): Promise<"ok" | "wrong" | "expired" | "slow-down" | "error"> {
  const r = await call("/api/auth/totp", "POST", { code });
  const result = r?.reply.result;
  if (result === "wrong" || result === "expired" || result === "slow-down") return result;
  if (result !== "ok" || !r?.reply.account) return "error";
  await signedIn(r.reply.account);
  return "ok";
}

async function signedIn(a: PublicAccount) {
  forgetSuspension();
  dropSaves();
  signInAs(a.email);
  rememberProfile(a);
  /* if the store can't be loaded right now, what this browser has is used, and the next page load tries again */
  await loadStore();
}

/* Just signed in or up without 2-step codes: the first dashboard page asks to turn them on, once per sign-in
   (TwoStepPrompt.tsx) */
export const TWO_STEP_ASK = "dukkan-2fa-ask";
function askTwoStep() {
  try {
    sessionStorage.setItem(TWO_STEP_ASK, "1");
  } catch {
    /* storage blocked */
  }
}

/** Logging out: what is left is sent first, then the session ends, and the next visitor sees no one's store */
export async function logOut(): Promise<void> {
  forgetSuspension();
  const wasSignedIn = !!signedInAs();
  /* flushSaves takes the waiting changes at once, so this browser can leave the account straight away (the next page
     must not open its store) while they are still on their way */
  const sending = wasSignedIn ? flushSaves() : Promise.resolve();
  dropSaves();
  signInAs(null);
  forgetProfile();
  await sending;
  try {
    sessionStorage.removeItem(SYNCED);
  } catch {
    /* storage blocked */
  }
  if (wasSignedIn) await call("/api/auth/logout", "POST");
}

/* Once per tab, when a page opens with an account signed in: checks the session is still good and brings in what the
   store has on the server, in case it was changed on another device. If anything differs, the page loads again with it. */
let checked = false;
export async function syncOnOpen() {
  /* Diwan's pages are staff pages: never a merchant's */
  if (checked || demoActive() || window.location.pathname.startsWith("/diwan")) return;
  checked = true;
  const email = signedInAs();
  if (!email) return;
  const me = await call("/api/auth/me", "GET");
  /* the server can't be reached: carry on with this browser's copy */
  if (!me || me.status >= 500) return;
  /* Dukkan suspended the store while this tab was signed in: the tab is signed out like below, but goes to the page
     that says why rather than to the sign-in form, which would only refuse them */
  const suspension = asSuspension(me.reply);
  if (me.status === 401 || suspension || me.reply.account?.email !== email) {
    /* the session ran out or belongs to someone else: sign out here too */
    dropSaves();
    signInAs(null);
    forgetProfile();
    try {
      sessionStorage.removeItem("seen-signed-in");
      sessionStorage.removeItem(SYNCED);
    } catch {
      /* storage blocked */
    }
    const path = window.location.pathname;
    if (suspension) {
      rememberSuspension(suspension);
      if (path !== SUSPENDED_PATH) window.location.href = SUSPENDED_PATH;
      return;
    }
    /* on a dashboard page, send them to sign in again rather than show an empty store (never from Diwan, the staff console) */
    if (path !== "/" && path !== SUSPENDED_PATH && !path.startsWith("/signup") && !path.startsWith("/demo") && !path.startsWith("/diwan")) window.location.href = "/signup";
    return;
  }
  /* a new tab: the settings page and setup need the profile (an open tab keeps the one it has) */
  try {
    if (!sessionStorage.getItem("seen-account-profile")) rememberProfile(me.reply.account);
  } catch {
    /* storage blocked */
  }
  let mark: string | null = null;
  try {
    mark = sessionStorage.getItem(SYNCED);
  } catch {
    /* storage blocked */
  }
  /* The merchant reloaded the page: the store may have changed on another device since this tab took it, so it is taken
     again. Not after the reload made below (it already has the server's copy, and a store this browser can't hold
     whole would reload forever). */
  let reloaded = false;
  try {
    reloaded = (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type === "reload";
  } catch {
    /* an older browser: as before, a new tab takes it again */
  }
  if (mark === "fresh") markSynced();
  const done = mark === "fresh" || (mark === "1" && !reloaded);
  /* This tab has the store as the server has it: pictures still kept inside it (saved before they went to the server as
     files, or a page background kept only in this browser) are sent now, once. */
  const pictures = () => void resendOldPictures(accountData());
  if (done) return pictures();
  const r = await call("/api/store", "GET");
  if (r?.status !== 200 || !r.reply.data) return;
  markSynced();
  /* a change made in the meantime is newer than the server's copy: keep it */
  if (savesPending()) return pictures();
  const local = accountData();
  /* a change this browser made that never reached the server (no connection, or the tab closed first) is kept, and sent again */
  const server = keepUnsent(r.reply.data, r.reply.times);
  const same = Object.keys(local).length === Object.keys(server).length && Object.entries(server).every(([k, v]) => local[k] === v);
  /* either way this browser now holds the server's copy, and so the store orders it includes (serverSync.ts) */
  setOnlineRev(r.reply.rev);
  if (same) return pictures();
  replaceAccountData(server);
  try {
    sessionStorage.setItem(SYNCED, "fresh");
  } catch {
    /* storage blocked */
  }
  window.location.reload();
}
