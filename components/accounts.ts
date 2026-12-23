import { timeoutSignal } from "./timeoutSignal";
import { sendChange } from "./sendChange";
import { accountData, demoActive, freezeAccount, replaceAccountData, signedInAs, signInAs, storedValue } from "./demoSandbox";
import { adoptVersions, dropSaves, flushSaves, forgetOutboxes, holdStore, leaveWithoutAsking, noteNoRoom, ONLINE_KEYS, pauseSaves, removedHere, renameAccount, resendOldPictures, resumeSaves, sayNoRoom, sendAllWaiting, setOnlineRev, stopSaves, takeLive, waitingKeys, watchChanges, whenSignedOut } from "./serverSync";
import { forgetAccount, forgetHeldSince, forgetOtherAccounts, heldForNobody } from "./forgetAccount";
import { loadDrafts } from "./ticketDrafts";
import { keepUnsavedWork, releaseTab, tabState } from "./oneTab";
import { asSuspension, forgetSuspension, rememberSuspension, SUSPENDED_PATH } from "./suspended";
import { isSitePage, pageAccess, signInAddress } from "./safe";
import { OTHER_DEVICE_EVENT, sessionOver } from "./signedOut";
import { endGuest, isGuest } from "./guest";
import { undosDone } from "./undo";

/* The merchants' accounts. They live on the server (app/api/auth, the passwords hashed with scrypt, in a session cookie
   the page can't read). Each account has its own store: everything the dashboard saves is kept in this browser under
   the account that is signed in (see installAccounts in demoSandbox.ts) and also sent to the server (serverSync.ts),
   so signing up starts an empty store, and logging in, on any device and days later, brings that store back.

   The pages only call createAccount, logIn and logOut, and syncOnOpen runs on every page. */

export type PublicAccount = { email: string; name: string; phone: string };
type Reply = { result?: string; account?: PublicAccount; data?: Record<string, string>; rev?: number; versions?: Record<string, string>; reason?: string; since?: string | null; email?: string; to?: string; method?: string; by?: string; instead?: boolean; sent?: boolean; why?: string; pending?: boolean; long?: boolean };

/* Kept for this tab, as the sign-up form does, so setup and settings can show the account's name, email and number */
function rememberProfile(a: PublicAccount) {
  try {
    sessionStorage.setItem("seen-account-phone", a.phone);
    sessionStorage.setItem("seen-account-profile", JSON.stringify(a));
  } catch {
    /* storage blocked */
  }
}

/* Whether this tab was signed in to an account: its profile is kept here from the sign-in until a log out (forgetProfile).
   A sign-out the merchant did not choose forgets the profile too (forgetAccount.ts: it is his name, email and number),
   and leaves only this mark, which names nobody */
const HAD_ACCOUNT = "bastah-had-account";
function tabHadAccount(): boolean {
  try {
    return sessionStorage.getItem("seen-account-profile") !== null || sessionStorage.getItem(HAD_ACCOUNT) === "1";
  } catch {
    return false;
  }
}
function markTabHadAccount() {
  try {
    if (tabHadAccount()) sessionStorage.setItem(HAD_ACCOUNT, "1");
  } catch {
    /* storage blocked */
  }
}

/* The email of the account this tab's profile names (the browser may no longer name one) */
function profileEmail(): string {
  try {
    const p = JSON.parse(sessionStorage.getItem("seen-account-profile") ?? "null") as { email?: unknown } | null;
    return typeof p?.email === "string" ? p.email : "";
  } catch {
    return "";
  }
}

/* A log out forgets the profile, so this tab no longer names the account (tabHadAccount) */
function forgetProfile() {
  try {
    sessionStorage.removeItem("seen-account-phone");
    sessionStorage.removeItem("seen-account-profile");
    sessionStorage.removeItem(HAD_ACCOUNT);
  } catch {
    /* storage blocked */
  }
}

/** A call to the server: its answer, or null when it could not be reached. A change goes as every page's does
    (sendChange.ts): pressed twice it is sent once. */
async function call(path: string, method: "GET" | "POST", body?: unknown): Promise<{ status: number; reply: Reply } | null> {
  if (method === "POST") {
    const r = await sendChange(path, method, body, { wait: 15_000 });
    return r.status ? { status: r.status, reply: (r.data ?? {}) as Reply } : null;
  }
  try {
    const r = await fetch(path, {
      credentials: "same-origin",
      signal: timeoutSignal(15_000),
    });
    return { status: r.status, reply: ((await r.json().catch(() => ({}))) ?? {}) as Reply };
  } catch {
    return null;
  }
}

/* A step of signing in or up whose answer got lost may have been done: its code is used then, or its account made, and the
   same step again would hear "wrong code" or "taken" about itself. (Those routes keep no answers for a repeat, as
   server/onceKey.ts does: an answer without its cookie would sign nobody in.) So a refusal after a lost answer first asks
   who is signed in here. `lost`: that answer was lost; `account`: signed in as `email` now (null: anyone, for a step
   whose own waiting sign-in already took the place of any other session). */
const unanswered = new Set<string>();
async function step(path: string, body: unknown, email: string | null): Promise<{ status: number; reply: Reply; lost: boolean } | null> {
  const r = await call(path, "POST", body);
  if (!r || r.status >= 500) {
    unanswered.add(path);
    return r && { ...r, lost: false };
  }
  const lost = unanswered.delete(path);
  if (!lost || r.status < 300) return { ...r, lost };
  const me = await call("/api/auth/me", "GET");
  const mine = me?.status === 200 && me.reply.result === "ok" && !!me.reply.account && (email === null || me.reply.account.email.toLowerCase() === email.trim().toLowerCase());
  return mine ? { ...me!, lost } : { ...r, lost };
}

/* This tab has the store as the server has it */
const SYNCED = "bastah-synced";
const markSynced = () => {
  try {
    sessionStorage.setItem(SYNCED, "1");
  } catch {
    /* storage blocked */
  }
};

/* Of the keys to keep as this browser has them (`keys`), the ones it can: a key that is not here and was not removed here
   either (it had no room, or another tab only touched it) is taken from the server, never taken for one he deleted */
const keptHere = (server: Record<string, string>, keys: Iterable<string>): Set<string> => {
  const local = accountData();
  return new Set([...keys].filter((k) => k in local || !(k in server) || removedHere(k)));
};

/* The server's copy of the store, except the keys this browser has a change of that the server has not confirmed yet
   (serverSync.ts outbox): the server's value of those is older, so this browser's stays */
function serverCopyKeeping(server: Record<string, string>, keep: Set<string>): Record<string, string> {
  const local = accountData();
  const out = { ...server };
  keep.forEach((k) => {
    if (k in local) out[k] = local[k];
    else delete out[k];
  });
  return out;
}

/** The account's store from the server, put into this browser (but for the keys in `keep` and those still waiting to
    go). False when it could not be loaded. */
async function loadStore(keep: Set<string> = new Set()): Promise<boolean> {
  const changedSince = watchChanges();
  const r = await call("/api/store", "GET");
  const newer = changedSince();
  if (r?.status !== 200 || !r.reply.data) return false;
  const kept = keptHere(r.reply.data, [...keep, ...waitingKeys(), ...newer]);
  /* with the versions of the lists taken, which their next save names (serverSync.ts, listMerge.ts) */
  const out = holdStore(serverCopyKeeping(r.reply.data, kept), r.reply.data, r.reply.versions, kept);
  /* the products and coupons just taken include the store's orders up to this one (serverSync.ts) */
  setOnlineRev(r.reply.rev, ONLINE_KEYS.filter((k) => !kept.has(k) && !out.has(k)));
  markSynced();
  sayNoRoom();
  return true;
}

/* the sign-up's code is a long one, of letters and digits: many were asked for that email (server/longCodes.ts) */
let signupLong = false;
/* whose sign-up waits for its code */
let signupEmail = "";
export const signupCodeLong = () => signupLong;

/** Signing up, step 1: sends the details. "code": a 6-digit code went to the email, and nothing is made until it is
    typed (signupCode); "ok": made and signed in at once (a server without email). "taken": that email already has an
    account; "taken-phone": that mobile does; "slow-down": too many sign-ups from here lately; "email-slow-down": too
    many codes went to this email lately; "send-failed": the email could not be sent (often a mistyped address);
    "locked": too many wrong codes from here this hour, so no code was sent (wait an hour);
    "error": the server could not be reached or refused it. */
export async function createAccount(a: { email: string; name: string; phone: string; password: string; lang?: "ar" | "en" }): Promise<"ok" | "code" | "taken" | "taken-phone" | "slow-down" | "email-slow-down" | "send-failed" | "locked" | "error"> {
  signupEmail = a.email;
  const r = await step("/api/auth/signup", a, a.email);
  const result = r?.reply.result;
  /* made by the try whose answer was lost (a server without email makes it at once): it is his, with this password */
  if (result === "taken" && r?.lost && (await logIn(a.email, a.password, a.lang)) === "ok") return "ok";
  signupLong = r?.reply.long === true;
  if (result === "code" || result === "taken" || result === "taken-phone" || result === "slow-down" || result === "email-slow-down" || result === "send-failed" || result === "locked") return result;
  if (result !== "ok" || !r?.reply.account) return "error";
  madeAccount(r.reply.account);
  return "ok";
}

/* the brand-new account is this tab's now */
function madeAccount(account: PublicAccount) {
  dropSaves({ keepOutbox: true });
  dropPendingLogOut();
  dropOtherDevice();
  /* a real account now: no longer a guest (guest.ts) */
  endGuest();
  const before = signedInAs() ?? (profileEmail() || null);
  signInAs(account.email);
  /* a new account starts with an empty store, even if this browser kept something under the same email before, and no
     account's unsent changes from before are sent under it */
  forgetOutboxes(null);
  forgetOtherAccounts(account.email, before);
  replaceAccountData({});
  setOnlineRev(0);
  markSynced();
  watchSession();
  askTwoStep();
}

/* "recovery-wait": too many wrong recovery codes at sign-in (wait 15 minutes; no new code helps) */
export type CodeAnswer = "ok" | "wrong" | "expired" | "too-many" | "locked" | "slow-down" | "send-failed" | "taken" | "taken-phone" | "gone" | "made" | "recovery-wait" | "error";
const codeAnswer = (result: unknown): CodeAnswer =>
  result === "wrong" || result === "expired" || result === "too-many" || result === "locked" || result === "slow-down" || result === "send-failed" ||
  result === "taken" || result === "taken-phone" || result === "gone" || result === "made" || result === "recovery-wait"
    ? result
    : "error";

/* the account the last sign-up code made, as the server has it: the sign-up form keeps it for setup and settings
   (after a refresh, the form no longer has what was typed) */
let lastMade: PublicAccount | null = null;
export const madeProfile = () => lastMade;

/** Signing up, step 2: the code from the email. "ok": the account is made and signed in. */
export async function signupCode(code: string): Promise<CodeAnswer> {
  const r = await step("/api/auth/signup/code", { code }, signupEmail);
  if (r?.reply.result !== "ok" || !r.reply.account) return codeAnswer(r?.reply.result);
  lastMade = r.reply.account;
  madeAccount(r.reply.account);
  return "ok";
}

/** The email of the sign-up this browser is waiting on (its code was sent and not typed yet), or null: the page was
    loaded again during the code step, which comes back with no new code sent */
export async function signupWaiting(): Promise<string | null> {
  const r = await call("/api/auth/signup/code", "GET");
  signupLong = r?.reply.long === true;
  if (r?.status !== 200 || r.reply.pending !== true || typeof r.reply.email !== "string" || !r.reply.email) return null;
  return (signupEmail = r.reply.email);
}

/** A new sign-up code (the one before stops working) */
export async function signupResend(lang: "ar" | "en"): Promise<CodeAnswer> {
  const r = await call("/api/auth/signup/code", "POST", { resend: true, lang });
  if (r?.reply.result === "ok") signupLong = r.reply.long === true;
  return r?.reply.result === "ok" ? "ok" : codeAnswer(r?.reply.result);
}

/** The sign-up is given up (back to the form to change something) */
export async function signupCancel(): Promise<void> {
  await call("/api/auth/signup/code", "POST", { cancel: true });
}

/** A new 2-step sign-in code, the same way as the first (the account's email, or its 2-step phone by WhatsApp; its email
    when WhatsApp fails: where it went is kept for the code page, loginCodeTo). Once he asked for the email ("Email me
    the code", logInByEmail), new codes keep going there. */
export async function logInResend(lang: "ar" | "en"): Promise<CodeAnswer> {
  return lastCodeTo.asked ? logInByEmail(lang) : resendLogin(lang, false);
}

/** "Didn't get it on WhatsApp? Email me the code": the sign-in's code to the account's own email instead */
export async function logInByEmail(lang: "ar" | "en"): Promise<CodeAnswer> {
  return resendLogin(lang, true);
}

async function resendLogin(lang: "ar" | "en", byEmail: boolean): Promise<CodeAnswer> {
  const r = await call("/api/auth/totp", "POST", { resend: true, lang, ...(byEmail ? { by: "email" } : {}) });
  if (r?.reply.result !== "ok") return codeAnswer(r?.reply.result);
  if (typeof r.reply.to === "string" && (r.reply.by === "phone" || r.reply.by === "email"))
    lastCodeTo = { ...lastCodeTo, to: r.reply.to, by: r.reply.by, sent: true, instead: r.reply.instead === true, asked: byEmail };
  return "ok";
}

/* where the last 2-step sign-in code went ("sa••••@gmail.com", or "+962 7• ••• •567" by WhatsApp: `by`), and whether
   it could be sent, for the code page. `locked`: none was sent because of too many wrong codes this hour (the page
   opens locked; a recovery code still works). `instead`: the WhatsApp message failed, so it went to the email.
   `asked`: he asked for the email himself ("Email me the code"). */
let lastCodeTo: { to: string; by: "email" | "phone"; sent: boolean; locked: boolean; instead: boolean; asked: boolean } = { to: "", by: "email", sent: true, locked: false, instead: false, asked: false };
export const loginCodeTo = () => lastCodeTo;

/** Signs in with an email (or mobile) and password, and brings back that account's store. "wrong": no such account,
    or the password does not match (the server gives one answer for both, so nobody can test which emails have an
    account); "slow-down": too many wrong tries, wait 15 minutes; "suspended": Bastah suspended the store (its reason
    and date are kept for the /suspended page); "code": the account has 2-step codes on, so logInCode must follow;
    "server": the server answered with a problem of its own (its data key, say: try later, the password was not checked);
    "error": the server could not be reached. */
export async function logIn(id: string, password: string, lang?: "ar" | "en"): Promise<"ok" | "wrong" | "slow-down" | "suspended" | "code" | "server" | "error"> {
  forgetSuspension();
  const r = await call("/api/auth/login", "POST", { id, password, lang });
  const result = r?.reply.result;
  if (result === "code") lastCodeTo = { to: typeof r?.reply.to === "string" ? r.reply.to : "", by: r?.reply.method === "phone" ? "phone" : "email", sent: r?.reply.sent !== false, locked: r?.reply.sent === false && r.reply.why === "locked", instead: r?.reply.instead === true, asked: false };
  const suspension = asSuspension(r?.reply);
  if (suspension) rememberSuspension(suspension);
  if (result === "wrong" || result === "slow-down" || result === "suspended" || result === "code") return result;
  if (result === "error" && r && r.status >= 500) return "server";
  if (result !== "ok" || !r?.reply.account) return "error";
  if (!(await signedIn(r.reply.account))) return "error";
  askTwoStep();
  return "ok";
}

/** The 6-digit code emailed for 2-step sign-in (or a recovery code), after logIn answered "code". "gone": more than 15
    minutes went by (sign in again); "too-many" / "locked" / "slow-down": too many wrong codes. */
export async function logInCode(code: string): Promise<CodeAnswer> {
  const r = await step("/api/auth/totp", { code }, null);
  const result = r?.reply.result;
  if (result !== "ok" || !r?.reply.account) return codeAnswer(result);
  if (!(await signedIn(r.reply.account))) return "error";
  return "ok";
}

/* False when the store could not be brought here: the sign-in does not hold (see below) */
async function signedIn(a: PublicAccount): Promise<boolean> {
  forgetSuspension();
  dropPendingLogOut();
  dropOtherDevice();
  /* a real account now: no longer a guest (guest.ts) */
  endGuest();
  /* this page's waiting changes were whoever was signed in before: forgotten here (their outbox is decided below) */
  dropSaves({ keepOutbox: true });
  const before = signedInAs() ?? (profileEmail() || null);
  signInAs(a.email);
  /* changes this same account left unsent in this browser (the page closed, or its session ended) go first, now that
     the session is its own, so the copy loaded next has them; any other account's are dropped, never sent */
  forgetOutboxes(a.email);
  /* and nothing else another account left here either (signed out without a log out: forgetAccount.ts) */
  forgetOtherAccounts(a.email, before);
  rememberProfile(a);
  resumeSaves();
  const keep = waitingKeys();
  if (keep.size) await flushSaves();
  /* Changes that still could not go keep this browser's value. This browser keeps no copy of the store once signed out
     (forgetAccount.ts), so the sign-in holds only once the store is here: a page opening on an empty copy saves its
     empty list, which would go over the server's store. Tried twice; otherwise this browser is signed out again, what
     could not go stays in the outbox for the next try, and the sign-in form says the server could not be reached. */
  if (!(await loadStore(keep)) && !(await loadStore(keep))) {
    dropSaves({ keepOutbox: true });
    releaseTab(true);
    signInAs(null);
    forgetProfile();
    /* the session the server just made is ended on the next page load (told now, its answer could land after the
       next sign-in and end that one); a sign-in before then takes its place */
    try {
      localStorage.setItem(LOGOUT_PENDING, "1");
    } catch {
      /* storage blocked */
    }
    return false;
  }
  watchSession();
  return true;
}

/* Just signed in or up without 2-step codes: the first page asks to turn them on, before the setup steps, once per
   sign-in (TwoStepPrompt.tsx) */
export const TWO_STEP_ASK = "bastah-2fa-ask";
/* the page the ask was answered "Turn on" from, to go back to once it is on (TwoStepSettings.tsx) */
export const TWO_STEP_BACK = "bastah-2fa-back";
function askTwoStep() {
  try {
    sessionStorage.setItem(TWO_STEP_ASK, "1");
    /* (a tab's mark from before 15 Dec 2026, when a new account was not asked in its first minutes) */
    sessionStorage.removeItem("bastah-2fa-new");
  } catch {
    /* storage blocked */
  }
}

/** Before a log out (LogOut.tsx): sends everything of the account still waiting to go and waits for it, at most `waitMs`
    (a slow connection never holds the log out: what is still on its way goes on by itself, and he is asked). `saved`:
    none is left (false: some could not go, or not yet, and a log out now loses them); `drafts`: the account's support
    ticket drafts in this browser, which a log out removes (they are never sent to Bastah, see ticketDrafts.ts). */
export async function readyToLogOut(waitMs = 5_000): Promise<{ saved: boolean; drafts: number }> {
  if (!signedInAs()) return { saved: true, drafts: 0 };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<boolean>((r) => (timer = setTimeout(() => r(false), waitMs)));
  /* an Undo still running puts something back: it ends first, so what it saves goes too */
  const saved = await Promise.race([undosDone().then(sendAllWaiting), late]);
  clearTimeout(timer);
  return { saved, drafts: signedInAs() ? loadDrafts().length : 0 };
}

/** Logging out, chosen by the merchant (after readyToLogOut, and his answer when something could not be saved): the
    session ends and this browser forgets the account: its store, its unsent changes, its drafts and this tab's notes of
    it (forgetAccount.ts). The store comes back from the server at the next sign-in, here or anywhere. */
export async function logOut(): Promise<void> {
  forgetSuspension();
  /* a guest's log out ends guest mode: the dashboard sends him to sign in again (guest.ts). Before anything is awaited,
     so the guest button, which logs out first, sets its mark only after this. */
  endGuest();
  const email = signedInAs();
  /* sends held for Undo as he logs out go as their pages close, for nobody by then (see forgetHeldSince) */
  const held = heldForNobody();
  /* nothing more is sent: what was waiting went (readyToLogOut), or he chose to leave it */
  dropSaves();
  /* another tab of this account may take over at once; the tab lease cookies go with the account (oneTab.ts) */
  releaseTab(true);
  signInAs(null);
  forgetProfile();
  try {
    sessionStorage.removeItem(SYNCED);
  } catch {
    /* storage blocked */
  }
  if (!email) return;
  forgetAccount(email, { keepUnsent: false });
  /* the dashboard's pages close after this, and a request still on its way may answer meanwhile (a send held for Undo
     goes as its page closes and keeps its words until it is answered): whatever they wrote under the account's name is
     forgotten too, unless the same account signed in again by then, in this tab or another (the browser's own mark) */
  setTimeout(() => {
    forgetHeldSince(held);
    if (signedInAs() !== email && storedValue("local", ACCOUNT_MARK) !== email) forgetAccount(email, { keepUnsent: false });
  }, 4_000);
  /* at most 5 s: the browser has already forgotten the account, and a log out the server has not heard of yet is told
     later (endServerSession) */
  await Promise.race([endServerSession(), new Promise((r) => setTimeout(r, 5_000))]);
}

/* A log out the server could not be told of (no connection): the browser forgot the account, but its session cookie,
   which the page can't read or remove, would still open the store on the server for whoever uses this browser next.
   A mark that names nobody is kept until it is told: when the connection comes back, and on the next page load
   (syncOnOpen). A sign-in here drops it: its new session takes the cookie's place. */
const LOGOUT_PENDING = "bastah-logout-pending";
async function endServerSession() {
  /* kept before asking: the page may close before the answer comes */
  try {
    localStorage.setItem(LOGOUT_PENDING, "1");
  } catch {
    /* storage blocked */
  }
  const r = await call("/api/auth/logout", "POST");
  /* told (or there was no session): done. No answer, or any other (signedOut.ts): later (the mark stays,
     unless a sign-in here dropped it meanwhile: its own session counts then) */
  if (sessionOver(r)) dropPendingLogOut();
  else window.addEventListener("online", () => void tellPendingLogOut(), { once: true });
}
async function tellPendingLogOut() {
  try {
    if (signedInAs() || localStorage.getItem(LOGOUT_PENDING) !== "1") return;
  } catch {
    return;
  }
  await endServerSession();
}
const dropPendingLogOut = () => {
  try {
    localStorage.removeItem(LOGOUT_PENDING);
  } catch {
    /* storage blocked */
  }
};

/* ---------------- this tab and the browser's session ----------------
   The session cookie and the signed-in account (demoSandbox.ts keeps it under "bastah-account") are the browser's,
   shared by all its tabs. When another tab signs out or in as someone else, or the server answers "signed out", this
   tab stops saving at once (the cookie may now be another account's) and leaves for the sign-in page: it never shows
   an empty store, nor saves the old account's data under the new session. What it still had waiting stays in that
   account's outbox (serverSync.ts) and goes when the same account signs in again here (signedIn). */

/** Set in sessionStorage when a tab was sent to sign in because its session ended: the sign-in page says so (SaveNotice.tsx) */
export const SIGNED_OUT_NOTE = "bastah-signed-out";
/** The note's value when the account was signed in on another device (one device at a time: server/auth.ts makeSession):
    the sign-in page is covered by the message that says so (OtherDeviceScreen.tsx) */
export const SIGNED_OUT_OTHER_DEVICE = "other-device";
/** The browser's mark of the signed-in account */
export const ACCOUNT_MARK = "bastah-account";
/* When this browser was signed out by another device: the first tab to hear of it signs the whole browser out, and the
   others (and a tab opened later) say the same reason. Names nobody; a sign-in here drops it, and it counts for a day,
   as the server's answer does. */
const OTHER_DEVICE = "bastah-other-device";
const noteOtherDevice = () => {
  try {
    localStorage.setItem(OTHER_DEVICE, String(Date.now()));
  } catch {
    /* storage blocked */
  }
};
const dropOtherDevice = () => {
  try {
    localStorage.removeItem(OTHER_DEVICE);
  } catch {
    /* storage blocked */
  }
};
const otherDeviceLately = () => {
  try {
    return Date.now() - Number(localStorage.getItem(OTHER_DEVICE) ?? 0) < 24 * 60 * 60_000;
  } catch {
    return false;
  }
};
/* the note for the sign-in page this tab is about to open */
function noteWhySignedOut() {
  try {
    sessionStorage.setItem(SIGNED_OUT_NOTE, otherDeviceLately() ? SIGNED_OUT_OTHER_DEVICE : "1");
  } catch {
    /* storage blocked */
  }
}
const byOtherDevice = (r: { status: number; reply: Reply } | null) => r?.status === 401 && r.reply.result === "other-device";

/* A page of the dashboard: the ones a signed-out tab must not stay on (the public website is not: safe.ts isSitePage) */
const onDashboard = (path: string) => !isSitePage(path) && path !== SUSPENDED_PATH && !path.startsWith("/signup") && !path.startsWith("/demo") && !path.startsWith("/diwan");

let leaving = false;
/* otherDevice: the server said the account was signed in on another device */
function leaveForSignIn(otherDevice = false) {
  if (leaving) return;
  leaving = true;
  /* before the browser is signed out below, which its other tabs hear of at once */
  if (otherDevice) noteOtherDevice();
  stopSaves();
  let mark: string | null = null;
  try {
    mark = localStorage.getItem(ACCOUNT_MARK);
  } catch {
    /* storage blocked */
  }
  /* the browser still names this account, or none (another tab of it signed out): it is signed out for every tab, and
     this browser keeps only what the account had not sent yet, for its next sign-in here (forgetAccount.ts). Another
     account's sign-in is left alone: that sign-in forgets this one (forgetOtherAccounts). */
  const mine = signedInAs() ?? profileEmail();
  if (mine && (mark === null || mark === mine)) {
    /* the pages keep their unsaved work first, as before a hand-over (oneTab.ts): the designer's goes in as its draft,
       which waits in the outbox with the rest (kept below) and opens again, still unsaved, after signing in here */
    keepUnsavedWork();
    /* none: this tab still goes by the account until it has left, so a ticket being written as its page closes is kept
       as the account's draft, never left for nobody; but its pages keep none of the store's data any more (a list saved
       again as it closes, read from the copy just emptied, would be sent over the server's: demoSandbox.ts freezeAccount) */
    if (mark !== null) {
      signInAs(null);
      releaseTab(true);
    }
    markTabHadAccount();
    forgetAccount(mine, { keepUnsent: true });
  }
  /* still going by the account (signed out, or another account signed in, in another tab): its pages write none of its
     store back here while this tab leaves */
  if (signedInAs()) freezeAccount();
  try {
    sessionStorage.removeItem("seen-signed-in");
    sessionStorage.removeItem(SYNCED);
  } catch {
    /* storage blocked */
  }
  const path = window.location.pathname;
  if (onDashboard(path)) {
    noteWhySignedOut();
    window.location.replace(signInPage());
  } else if (path === "/") window.location.reload();
}

/* Where a tab leaving for sign-in goes: the sign-in form, which comes back to this page once signed in when it is a page
   of the dashboard (safe.ts pageAccess, the same list middleware.ts sends signed-out visitors to sign in from) */
function signInPage(): string {
  const { pathname, search } = window.location;
  return pageAccess(pathname, search) === "merchant" ? signInAddress(`${pathname}${search}`) : "/signup";
}

/* Asks the server whose session this browser has, and leaves when it is not this tab's account any more. `lost`: a save
   or load was just answered "signed out", so only a session that is this account's again lets the tab carry on. */
let asking = false;
let lastCheck = 0;
async function checkSession(lost = false) {
  const email = signedInAs();
  /* a refused save always gets its answer; a look on focus is skipped while one is on its way */
  if (!email || leaving || (asking && !lost)) return;
  asking = true;
  lastCheck = Date.now();
  const me = await call("/api/auth/me", "GET");
  asking = false;
  if (leaving) return;
  if (signedInAs() !== email) {
    /* this tab took the account's new email meanwhile (Settings.tsx) and the session is that account's: what stopped
       waits in the outbox and goes now */
    const now = signedInAs();
    if (lost && now && me?.status === 200 && me.reply.account?.email === now) {
      dropSaves({ keepOutbox: true });
      resumeSaves();
    }
    return;
  }
  const suspension = me ? asSuspension(me.reply) : null;
  if (suspension) {
    /* the store's own page says why (it signs the tab out, see syncOnOpen) */
    stopSaves();
    rememberSuspension(suspension);
    if (window.location.pathname !== SUSPENDED_PATH) window.location.href = SUSPENDED_PATH;
    return;
  }
  if (me && me.status === 200 && me.reply.account?.email === email) {
    /* still (or again) this account's: what stopped waits in the outbox and goes now */
    if (lost) {
      dropSaves({ keepOutbox: true });
      resumeSaves();
    }
    return;
  }
  /* can't tell (offline, the server restarting): carry on, unless a save was just refused for it */
  if (!lost && (!me || (me.status !== 401 && me.status !== 200))) return;
  leaveForSignIn(byOtherDevice(me));
}

/* Another tab named a new email for the browser: someone else signed in there, or this same account took a new email
   in that tab's Settings (confirmNewEmail, which already moved this browser's copy of the store and its waiting changes
   to the new email). The server tells which: the session gives the new email and this tab's own mobile number (a
   mobile belongs to one account only), so it is the same account: this tab follows it, still signed in, instead of
   saying it was signed out. A tab that is not the account's active one (oneTab.ts) never asked who it is, but it holds
   nothing and sends nothing, and "Use here" loads it again from the session: it follows whenever the session names the
   new email. Anything else (another account, no answer, a mobile also changed meanwhile): this tab leaves for sign-in,
   as before. Nothing is sent while the server is asked (a save taken under the old email would be refused as another
   account's). */
const digitsOf = (v: unknown) => (typeof v === "string" ? v.replace(/\D/g, "") : "");
async function followOrLeave(mine: string, now: string) {
  const resume = pauseSaves();
  try {
    let profile: Partial<PublicAccount> | null = null;
    try {
      profile = JSON.parse(sessionStorage.getItem("seen-account-profile") ?? "null") as Partial<PublicAccount> | null;
    } catch {
      /* storage blocked */
    }
    const myPhone = digitsOf(profile?.phone);
    const idle = tabState() === "inactive";
    const me = myPhone || idle ? await call("/api/auth/me", "GET") : null;
    if (leaving || signedInAs() !== mine) return;
    let still: string | null = null;
    try {
      still = localStorage.getItem(ACCOUNT_MARK);
    } catch {
      /* storage blocked */
    }
    const account = me?.status === 200 ? me.reply.account : undefined;
    if (still === now && account?.email === now && (myPhone ? digitsOf(account.phone) === myPhone : idle)) {
      signInAs(now);
      renameAccount(mine, now);
      /* this tab's profile names the new email too (the settings page and setup show it) */
      try {
        sessionStorage.setItem("seen-account-profile", JSON.stringify(profile ? { ...profile, email: now } : account));
      } catch {
        /* storage blocked */
      }
      return;
    }
    leaveForSignIn();
  } finally {
    resume();
  }
}

/* Looked at again when the tab comes back to the front, at most every 30 seconds (another device may have signed out) */
const recheck = () => {
  if (Date.now() - lastCheck >= 30_000) void checkSession();
};

let watching = false;
function watchSession() {
  if (watching || typeof window === "undefined" || demoActive()) return;
  watching = true;
  /* another tab signed out, or in as someone else (its storage event; null: it cleared the storage) */
  window.addEventListener("storage", (e) => {
    if (e.storageArea !== window.localStorage || (e.key !== ACCOUNT_MARK && e.key !== null)) return;
    const mine = signedInAs();
    let now: string | null = null;
    try {
      now = localStorage.getItem(ACCOUNT_MARK);
    } catch {
      return;
    }
    if (!mine || now === mine || leaving) return;
    /* signed out: nobody is named any more */
    if (!now) return leaveForSignIn();
    /* another email is named: someone else signed in, or the same account took a new email in another tab's Settings */
    void followOrLeave(mine, now);
  });
  window.addEventListener("focus", recheck);
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && recheck());
  /* and while the tab is in front, every minute: an account works on one device at a time (server/auth.ts), so a
     tab left open here learns soon that the account was signed in elsewhere, also when it is only being looked at
     (a save would be refused at once anyway) */
  setInterval(() => document.visibilityState === "visible" && recheck(), 60_000);
  /* a save or load answered "signed out" (serverSync.ts) */
  whenSignedOut(() => void checkSession(true));
  /* any other change answered "other-device" (sendChange.ts): the page says so now, not at the next look */
  window.addEventListener(OTHER_DEVICE_EVENT, () => void checkSession(true));
}

/* Once per tab, when a page opens with an account signed in: checks the session is still good and brings in what the
   store has on the server, in case it was changed on another device. If anything differs, the page loads again with it,
   unless only keys an open page takes live differ (serverSync.ts takeLive): those are taken without a reload. */
let checked = false;
export async function syncOnOpen() {
  /* Diwan's pages are staff pages: never a merchant's */
  if (checked || demoActive() || window.location.pathname.startsWith("/diwan")) return;
  checked = true;
  const email = signedInAs();
  if (!email) {
    /* a log out the server has not heard of yet: told now */
    void tellPendingLogOut();
    /* the browser names no account, but this tab still does (its profile, kept until a log out): its session ended
       without a log out here (a suspension signed it out, then Bastah reactivated the store; another tab signed out).
       A dashboard page then never shows the empty store of no account under that name: it goes to sign in, like any
       ended session */
    if (tabHadAccount() && onDashboard(window.location.pathname)) leaveForSignIn();
    /* Nobody was ever signed in here: a dashboard page is for a signed-in merchant only (there is no store of no account
       to show). middleware.ts sends a visitor without a session cookie to sign in before the page is sent; this covers a
       browser that still has the cookie but names no account (its site data cleared). The tour never comes here (it
       returns above), and it starts only after signing in or as a guest (app/demo). A guest ("Continue without an
       account", guest.ts) stays: his dashboard is a store kept in this browser only. */
    else if (onDashboard(window.location.pathname) && pageAccess(window.location.pathname, window.location.search) === "merchant" && !isGuest()) {
      leaving = true;
      if (otherDeviceLately()) noteWhySignedOut();
      window.location.replace(signInPage());
    }
    return;
  }
  watchSession();
  /* not the account's active Bastah tab (oneTab.ts): it loads and sends nothing until "Use here", which loads it again */
  if (tabState() === "inactive") return;
  lastCheck = Date.now();
  /* this tab already has the store as the server has it (then only the session is asked) */
  let mark: string | null = null;
  try {
    mark = sessionStorage.getItem(SYNCED);
  } catch {
    /* storage blocked */
  }
  /* The merchant reloaded the page: the store may have changed on another device since this tab took it, so it is taken
     again. Not after the reload made below ("fresh": it already has the server's copy, and a store this browser can't
     hold whole would reload forever). */
  let reloaded = false;
  try {
    reloaded = (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type === "reload";
  } catch {
    /* an older browser: as before, a new tab takes it again */
  }
  if (mark === "fresh") markSynced();
  const done = mark === "fresh" || (mark === "1" && !reloaded);
  /* taken before asking: a change that lands while the answers come is not in them (the outbox's keys are in it too,
     which resumeSaves below sends) */
  const keep = waitingKeys();
  const changedSince = watchChanges();
  /* both asked at once, neither needs the other's answer: the store's is used only once the session is known to be
     this account's (and dropped otherwise) */
  const [me, r] = await Promise.all([call("/api/auth/me", "GET"), done ? Promise.resolve(null) : call("/api/store", "GET")]);
  /* changed or saved while the answers came: this browser's are newer than the store in them (serverSync.ts) */
  const newer = changedSince();
  /* the server can't be reached: carry on with this browser's copy */
  if (!me || me.status >= 500 || leaving) return;
  /* Bastah suspended the store while this tab was signed in: the tab is signed out like below, but goes to the page
     that says why rather than to the sign-in form, which would only refuse them */
  const suspension = asSuspension(me.reply);
  if (suspension) {
    dropSaves();
    signInAs(null);
    /* this browser forgets the store; the outbox was dropped above (a suspended store's saves are refused anyway), so
       only his ticket drafts stay */
    markTabHadAccount();
    forgetAccount(email, { keepUnsent: true });
    try {
      sessionStorage.removeItem("seen-signed-in");
      sessionStorage.removeItem(SYNCED);
    } catch {
      /* storage blocked */
    }
    rememberSuspension(suspension);
    if (window.location.pathname !== SUSPENDED_PATH) window.location.href = SUSPENDED_PATH;
    return;
  }
  if (me.status === 401 || me.reply.account?.email !== email) {
    /* the session ran out or belongs to someone else: sign out here too, and on a dashboard page go sign in again
       rather than show an empty store. This page's unsent changes stay in the outbox for this account's next sign-in. */
    dropSaves({ keepOutbox: true });
    leaveForSignIn(byOtherDevice(me));
    return;
  }
  /* a new tab: the settings page and setup need the profile (an open tab keeps the one it has) */
  try {
    if (!sessionStorage.getItem("seen-account-profile")) rememberProfile(me.reply.account);
  } catch {
    /* storage blocked */
  }
  /* the session is this account's: changes a page left unsent here go first (serverSync.ts outbox) */
  resumeSaves();
  /* This tab has the store as the server has it: pictures still kept inside it (saved before they went to the server as
     files, or a page background kept only in this browser) are sent now, once. */
  const pictures = () => void resendOldPictures(accountData());
  /* not asked for the store on this load: its copy may be older than another device's saves since (only keys the
     server still has as this browser does are sent) */
  if (done) {
    sayNoRoom();
    return void resendOldPictures(accountData(), { check: true });
  }
  if (r?.status === 401) return void checkSession(true);
  if (r?.status !== 200 || !r.reply.data || leaving) return;
  markSynced();
  /* the server's copy, but a change this browser has not had confirmed yet is newer: it stays */
  const kept = keptHere(r.reply.data, [...keep, ...waitingKeys(), ...newer]);
  const local = accountData();
  const server = serverCopyKeeping(r.reply.data, kept);
  const same = Object.keys(local).length === Object.keys(server).length && Object.entries(server).every(([k, v]) => local[k] === v);
  /* this browser holds the server's copy of what it took, all of it here: its versions, which the next save of each names
     (serverSync.ts, listMerge.ts), and for the products and coupons the store orders it includes */
  const { data, versions, rev } = r.reply;
  const holdsAll = () => {
    adoptVersions(data, versions, kept);
    noteNoRoom(new Set());
    setOnlineRev(rev, ONLINE_KEYS.filter((k) => !kept.has(k)));
    pictures();
  };
  if (same) return holdsAll();
  /* Only the products, coupons or the product and order numbers differ (as after an Instagram import, made on the
     server: server/instagram.ts): taken while the page stays open, as pullOnlineKeys does. Loading the page again for
     them threw away what the merchant had already done on it meanwhile: a product he pressed opened, and was gone a
     moment later with the reload. */
  const changed = Object.fromEntries(
    Array.from(new Set([...Object.keys(local), ...Object.keys(server)]))
      .filter((k) => local[k] !== server[k])
      .map((k) => [k, server[k] ?? null]),
  );
  if (takeLive(changed, local)) return holdsAll();
  const out = holdStore(server, data, versions, kept);
  setOnlineRev(rev, ONLINE_KEYS.filter((k) => !kept.has(k) && !out.has(k)));
  /* all that differs is what this browser has no room for: loading again would change nothing */
  const now = accountData();
  if (Object.keys(now).length === Object.keys(local).length && Object.entries(now).every(([k, v]) => local[k] === v)) {
    sayNoRoom();
    return pictures();
  }
  /* the page loads again with the server's copy: what he did meanwhile and has not saved (the designer opened while this
     was asked: QA "designer jumped back to the default store mid-edit") is kept first, over that copy, as when another
     tab takes over (the designer opens on it again, still unsaved) */
  keepUnsavedWork();
  /* the reload below has the server's copy: it does not take it again (see `reloaded` above) */
  try {
    sessionStorage.setItem(SYNCED, "fresh");
  } catch {
    /* storage blocked */
  }
  /* what is still on its way is in the outbox and goes on the next load: no "leave site?" for this reload */
  leaveWithoutAsking();
  window.location.reload();
}
