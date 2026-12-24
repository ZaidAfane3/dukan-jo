"use client";

import { usePathname } from "next/navigation";
import { useLayoutEffect, useState } from "react";
import { ACCOUNT_MARK, SIGNED_OUT_NOTE, SIGNED_OUT_OTHER_DEVICE } from "./accountMarks";
import { CoverScreen } from "./OtherTabScreen";
import { pageTab } from "./pageStorage";
import { usePrefs } from "./Prefs";
import { unsentLeft } from "./store/unsent";

export const words = {
  en: {
    title: "Your account was opened on another device",
    body: "Bastah works on one device and one browser at a time, so you were signed out here.",
    kept: "Changes that weren't saved yet are kept in this browser.",
    safe: "If this wasn't you, sign in again and change your password in Settings.",
    again: "Sign in again",
    foot: "Signing in here signs the other device out.",
  },
  ar: {
    title: "فُتح حسابك على جهاز آخر",
    body: "تعمل بسطة على جهاز واحد ومتصفح واحد في كل مرة، لذلك سُجّل خروجك من هنا.",
    kept: "التعديلات التي لم تُحفظ بعد باقية في هذا المتصفح.",
    safe: "إن لم تكن أنت من فتحه، فسجّل الدخول مجددًا وغيّر كلمة المرور من الإعدادات.",
    again: "سجّل الدخول مجددًا",
    foot: "تسجيل الدخول هنا يُخرج الجهاز الآخر.",
  },
};

/** Covers the sign-in page when this tab was sent there because the account was signed in on another device (accounts.ts
    leaveForSignIn), until "Sign in again": the form under it goes back to the page he was on (?next=). A reload shows it
    again. Mounted once, by DemoBoot.tsx. */
export function OtherDeviceScreen() {
  const { lang } = usePrefs();
  const pathname = usePathname() ?? "";
  const [on, setOn] = useState(false);

  const done = () => {
    try {
      pageTab.removeItem(SIGNED_OUT_NOTE);
    } catch {
      /* storage blocked */
    }
    setOn(false);
  };

  /* before the first paint, and again after moving to another page */
  useLayoutEffect(() => {
    const look = () => {
      try {
        if (pageTab.getItem(SIGNED_OUT_NOTE) !== SIGNED_OUT_OTHER_DEVICE) return setOn(false);
        /* signed in again since, in another tab of this browser: nothing left to say */
        if (localStorage.getItem(ACCOUNT_MARK)) return done();
        setOn(pathname.startsWith("/signup"));
      } catch {
        /* storage blocked */
      }
    };
    look();
    window.addEventListener("storage", look);
    window.addEventListener("focus", look);
    return () => {
      window.removeEventListener("storage", look);
      window.removeEventListener("focus", look);
    };
  }, [pathname]);

  if (!on) return null;
  const w = words[lang];
  return (
    <CoverScreen
      id="other-device-title"
      icon={
        <>
          <rect x="2.5" y="5" width="13" height="10" rx="2" />
          <path d="M6 19h6M9 15v4" />
          <rect x="17" y="9" width="5" height="10" rx="1.5" />
        </>
      }
      title={w.title}
      button={w.again}
      onPress={done}
      foot={w.foot}
    >
      <p className="mt-1.5 text-sm leading-relaxed text-muted">
        {/* said only when it is true: a form open on its page is not kept, only what the designer was making */}
        {w.body}{unsentLeft() && ` ${w.kept}`}
      </p>
      <p className="mt-2 text-sm leading-relaxed text-muted">{w.safe}</p>
    </CoverScreen>
  );
}
