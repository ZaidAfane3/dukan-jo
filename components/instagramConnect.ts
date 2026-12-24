import type { Lang } from "./content";

/* "Connect with Instagram" for the import pop-up (components/InstagramImport.tsx; owner, 16 Dec 2026). The page opens
   CONNECT_PATH as a normal link (not fetch): the server sends him to Meta's sign-in and back to
   /products?instagram=<result> (app/api/instagram/connect and /callback, server/instagramLogin.ts). Offered only when
   GET /api/instagram answers login: true (the server has its Meta settings) and he has an account. It is the only way
   to connect: there is no pasted token (owner, 16-17 Dec 2026). */

export const CONNECT_PATH = "/api/instagram/connect";

/** How "Connect with Instagram" is drawn. "live": a link to CONNECT_PATH. "tour": switched off with the tour's line,
    because the platform tour links nothing (a link to the server would use the real session of a merchant signed in
    on this browser and link his real account, or tell a guest his session ended). "not-ready": switched off, signed
    in but the server has no Meta settings. Guest mode (the owner's preview) shows what a signed-in merchant sees.
    The only place a page of the merchant's dashboard opens a server route as a plain link: every other server call
    goes through fetch, which the tour already stops (merchantApi.ts onServer, notifications.ts serverMode). */
export function connectButton(w: { tour: boolean; guest: boolean; signedIn: boolean; login: boolean }): "live" | "tour" | "not-ready" {
  if (w.tour) return "tour";
  if (w.guest || (w.signedIn && w.login)) return "live";
  return "not-ready";
}

/** What the callback can send back in ?instagram= */
export type ConnectReturn =
  | "connected"
  | "cancelled"
  | "state"
  | "token"
  | "limit"
  | "slow-down"
  | "down"
  | "not-ready"
  | "off"
  | "signed-out"
  | "other-account"
  | "suspended"
  | "plan"
  | "error";
const RETURNS = new Set<string>(["connected", "cancelled", "state", "token", "limit", "slow-down", "down", "not-ready", "off", "signed-out", "other-account", "suspended", "plan", "error"]);

/* The server's own word for ?instagram=: app/api/instagram/connect and /callback set this short cookie to the same
   result when they send him back. A link someone typed or sent (/products?instagram=suspended) has no such cookie, so
   it shows nothing: only what the server really reported is shown. Readable by the page (it holds only the result
   word), kept 5 minutes, and only for /products. */
export const RETURN_COOKIE = "bastah-ig-back";
export const RETURN_PATH = "/products";
export const RETURN_MINUTES = 5;

/** The result Meta's sign-in came back with (?instagram= on this page's address), or null. Read once: the address is
    put back without it (and the server's cookie cleared), so a reload does not open the pop-up again. Null too when
    the server did not report it (the cookie is missing or says something else). */
export function connectReturn(): ConnectReturn | null {
  if (typeof window === "undefined") return null;
  const url = new URL(window.location.href);
  const v = url.searchParams.get("instagram");
  if (v === null) return null;
  url.searchParams.delete("instagram");
  window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  const said = document.cookie
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${RETURN_COOKIE}=`))
    ?.slice(RETURN_COOKIE.length + 1);
  document.cookie = `${RETURN_COOKIE}=; Max-Age=0; path=${RETURN_PATH}; SameSite=Lax`;
  if (!said || decodeURIComponent(said) !== v) return null;
  return RETURNS.has(v) ? (v as ConnectReturn) : "error";
}

export const connectCopy: Record<
  Lang,
  { button: string; note: string; errors: Record<Exclude<ConnectReturn, "connected">, string> }
> = {
  ar: {
    button: "اربط حسابك على إنستغرام",
    /* Meta's "Get started with business tools" page offers three buttons (Continue with Facebook / with Instagram /
       Create new account), often in English: say which one */
    note: "في صفحة ميتا اضغط «Continue with Instagram» (أي المتابعة عبر إنستغرام)، ثم اختر حسابك التجاري.",
    errors: {
      cancelled: "لم يكتمل الربط لأنك أغلقت صفحة ميتا أو رفضت الإذن. حاول مرة أخرى متى شئت.",
      state: "انتهت صلاحية طلب الربط. اضغط «اربط حسابك على إنستغرام» مرة أخرى.",
      token: "لم يُكمل إنستغرام الربط. تأكد أن حسابك تجاري أو حساب صانع محتوى، وأنك اخترته عند تسجيل الدخول، ثم حاول مرة أخرى.",
      limit: "يطلب إنستغرام الانتظار قليلًا. حاول بعد بضع دقائق.",
      "slow-down": "محاولات كثيرة. انتظر بضع دقائق ثم حاول مرة أخرى.",
      down: "تعذّر الوصول إلى إنستغرام. حاول بعد لحظات.",
      "not-ready": "ربط إنستغرام غير متاح الآن. حاول لاحقًا.",
      off: "الاستيراد من إنستغرام متوقف حاليًا.",
      "signed-out": "انتهت جلستك. سجّل الدخول ثم حاول مرة أخرى.",
      "other-account": "هذه الصفحة لحساب آخر. حدّث الصفحة ثم حاول مرة أخرى.",
      suspended: "حسابك موقوف، فلا يمكن ربط إنستغرام الآن.",
      plan: "الاستيراد من إنستغرام ليس ضمن باقتك الآن. باقتك في الإعدادات.",
      error: "حدث خطأ. حاول مرة أخرى.",
    },
  },
  en: {
    button: "Connect with Instagram",
    note: "On Meta's page, press \"Continue with Instagram\", then choose your business account.",
    errors: {
      cancelled: "The connection wasn't finished because Meta's page was closed or permission was declined. Try again whenever you like.",
      state: "The connection request expired. Press \"Connect with Instagram\" again.",
      token: "Instagram didn't finish the connection. Make sure your account is a business or creator account and that you picked it when signing in, then try again.",
      limit: "Instagram asks to wait a little. Try again in a few minutes.",
      "slow-down": "Too many tries. Wait a few minutes and try again.",
      down: "Instagram couldn't be reached. Try again in a moment.",
      "not-ready": "Connecting Instagram isn't available right now. Try again later.",
      off: "Importing from Instagram is switched off right now.",
      "signed-out": "Your session ended. Sign in and try again.",
      "other-account": "This page belongs to another account. Reload the page and try again.",
      suspended: "Your account is suspended, so Instagram can't be connected now.",
      plan: "Importing from Instagram isn't in your plan now. Your plan is in Settings.",
      error: "Something went wrong. Try again.",
    },
  },
};
