import type { Lang } from "./content";
import type { Said } from "./merchantApi";

/* Why a merchant's change was not kept, when it is the same everywhere: no answer, signed out, too many tries, the store
   suspended, another account signed in. "" for anything else: the page says its own reason. */
const words: Record<Lang, Record<"offline" | "signed-out" | "slow-down" | "suspended" | "other-account", string>> = {
  en: {
    offline: "Couldn't reach Bastah. Check your connection and try again.",
    "signed-out": "You were signed out. Sign in again to keep working.",
    "slow-down": "Too many tries. Wait a few minutes and try again.",
    suspended: "Your store is suspended, so nothing can be changed.",
    "other-account": "You signed in to another account in another tab. Reload the page.",
  },
  ar: {
    offline: "تعذّر الوصول إلى بسطة. تحقّق من اتصالك وحاول مجددًا.",
    "signed-out": "تم تسجيل خروجك. سجّل الدخول مجددًا لمتابعة العمل.",
    "slow-down": "محاولات كثيرة. انتظر بضع دقائق ثم حاول مجددًا.",
    suspended: "متجرك موقوف، فلا يمكن تغيير شيء.",
    "other-account": "سجّلت الدخول إلى حساب آخر في تبويب آخر. أعد تحميل الصفحة.",
  },
};

export function whyRefused(lang: Lang, r: Said): string {
  const w = words[lang];
  if (!r) return w.offline;
  if (r.status === 401) return w["signed-out"];
  if (r.status === 429) return w["slow-down"];
  if (r.status === 423) return w.suspended;
  return r.data.result === "other-account" ? w["other-account"] : "";
}
