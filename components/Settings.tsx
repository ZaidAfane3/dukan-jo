"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { brandName, content } from "./content";
import { pageTab } from "./pageStorage";
import { inLang } from "./safeOrder";
import { DashboardBar } from "./DashboardBar";
import { PlanCard } from "./PlanCard";
import { FlagJO } from "./Flag";
import { usePrefs } from "./Prefs";
import { shipWords, usePublicSettings } from "./platformPublic";
import { isJordanMobile, phoneError, savedMobile, shownMobile, typedPhone } from "./phone";
import { cleanDate, cleanLine, emailOf, isBlank, passwordProblem, visibleLength } from "./safe";
import { ACCOUNT_LIMITS, cleanProfile, DOB_MIN, dobError, passwordError, profileChanges, profileFollows, type Profile } from "./safeAccount";
import { lineLength, nameTooLong } from "./LengthCounter";
import { accountData, replaceAccountData, signedInAs, signInAs } from "./demoSandbox";
import { merchantCall, onServer, type Said } from "./merchantApi";
import { whyRefused } from "./whyRefused";
import { useLeaveGuard } from "./leaveGuard";
import { addNoRoom, flushSaves, pauseSaves, renameAccount } from "./serverSync";
import { StatefulButton, useSaveState } from "./StatefulButton";
import { TwoStepSettings } from "./TwoStepSettings";
import { DatePicker } from "./dash/DatePicker";
import { PageHead } from "./dash/PageHead";
import { CloseAccount } from "./CloseAccount";
import { EmailCodeStep, type StepAnswer } from "./EmailCodeStep";
import type { CodeAnswer } from "./accounts";
import type { Lang } from "./content";
import { usePageTitle } from "./pageTitle";
import { StackToast } from "./dash/Toast";
import { storeToday } from "./jordanTime";
import { EMAIL_MAX } from "./limits";

const PROFILE_KEY = "seen-account-profile";

/* A signed-in account saves to Bastah's server (/api/account and /api/account/password); signed out or in the tour,
   the page keeps the profile in this tab only, as before. */
const live = {
  en: {
    savedPassword: "Settings saved. Your password was changed and your other devices were signed out.",
    takenEmail: "Another account already uses this email.",
    takenPhone: "Another account already uses this number.",
    wrongCurrent: "This isn't your current password.",
    /* the password box that opens under Phone and Email when either changes (mock-up themes-account.js:594-595) */
    contactPw: "Your password",
    contactPwHint: "A new email or mobile number needs your password.",
    contactPwWrong: "Type your current password to change your email or mobile number.",
    show: "Show password",
    hide: "Hide password",
    phonePh: "7X XXX XXXX",
    slow: "Too many tries. Wait a few minutes and try again.",
    failed: "Couldn't save. Check your connection and try again.",
    loadFail: "Some of your saved details couldn't be loaded, so they may look empty here. They are still saved.",
    retry: "Try again",
    emailWaiting: "Saved. Your new email takes effect once you type the code we sent to it.",
    emailNotSent: "Saved, but we couldn't send a code to your new email yet. Send a new code below.",
    oldWaiting: "Saved. To change your email, first type the code we sent to your current email.",
    oldNotSent: "Saved, but we couldn't send a code to your current email yet. Send a new code below.",
    emailSlow: "Saved, but we can't send the code to change your email right now: too many codes were asked for. Wait a few minutes, then change it again.",
    emailLocked: "Saved, but your email can't be changed for now: too many wrong codes were typed. Wait an hour, then change it again.",
    pwAlso: "Your password was changed too, and your other devices were signed out.",
    pwChangedOnly: "Your password was changed (your other devices were signed out), but your other details weren't saved.",
    confirmNew: "Confirm your new email",
    approveOld: "Approve the change from your current email",
    approveWhy: (e: string) => `2-step sign-in is on, so the change to ${e} is approved from your current email first. Then we send a code to the new one.`,
    approved: "Approved. Now type the code we sent to your new email.",
    keepOld: "Keep my current email",
    takenNow: "This email now belongs to another account. Choose another email.",
    gone: "This email change is no longer waiting. Type the new email again to start over.",
    emailChanged: (e: string) => `Your email is now ${e}.`,
    stillOld: (e: string) => `Until then you keep signing in with ${e}.`,
  },
  ar: {
    savedPassword: "تم حفظ الإعدادات. تغيّرت كلمة المرور وتم تسجيل خروجك من أجهزتك الأخرى.",
    takenEmail: "هذا البريد مستخدم في حساب آخر.",
    takenPhone: "هذا الرقم مستخدم في حساب آخر.",
    wrongCurrent: "هذه ليست كلمة المرور الحالية.",
    contactPw: "كلمة مرورك",
    contactPwHint: "تغيير البريد أو رقم الهاتف يحتاج كلمة مرورك.",
    contactPwWrong: "اكتب كلمة مرورك الحالية لتغيير البريد أو رقم الهاتف.",
    show: "إظهار كلمة المرور",
    hide: "إخفاء كلمة المرور",
    phonePh: "7X XXX XXXX",
    slow: "محاولات كثيرة. انتظر بضع دقائق ثم حاول مجددًا.",
    failed: "تعذّر الحفظ. تحقق من اتصالك وحاول مجددًا.",
    loadFail: "تعذّر تحميل بعض بياناتك المحفوظة، لذا قد تظهر فارغة هنا. ما زالت محفوظة.",
    retry: "حاول مجددًا",
    emailWaiting: "تم الحفظ. يُعتمد بريدك الجديد بعد كتابة الرمز الذي أرسلناه إليه.",
    emailNotSent: "تم الحفظ، لكن لم نتمكّن من إرسال رمز إلى بريدك الجديد بعد. أرسل رمزًا جديدًا أدناه.",
    oldWaiting: "تم الحفظ. لتغيير بريدك، اكتب أولًا الرمز الذي أرسلناه إلى بريدك الحالي.",
    oldNotSent: "تم الحفظ، لكن لم نتمكّن من إرسال رمز إلى بريدك الحالي بعد. أرسل رمزًا جديدًا أدناه.",
    emailSlow: "تم الحفظ، لكن لا يمكننا الآن إرسال رمز تغيير البريد: طُلبت رموز كثيرة. انتظر بضع دقائق ثم غيّره مجددًا.",
    emailLocked: "تم الحفظ، لكن لا يمكن تغيير بريدك حاليًا: كُتبت رموز خاطئة كثيرة. انتظر ساعة ثم غيّره مجددًا.",
    pwAlso: "وتغيّرت كلمة المرور أيضًا، وسُجّل خروجك من أجهزتك الأخرى.",
    pwChangedOnly: "تغيّرت كلمة المرور (وسُجّل خروجك من أجهزتك الأخرى)، لكن لم تُحفظ بياناتك الأخرى.",
    confirmNew: "أكّد بريدك الجديد",
    approveOld: "وافق على التغيير من بريدك الحالي",
    approveWhy: (e: string) => `التحقق بخطوتين مفعّل، لذا تجب الموافقة على التغيير إلى ${e} من بريدك الحالي أولًا، ثم نرسل رمزًا إلى البريد الجديد.`,
    approved: "تمت الموافقة. اكتب الآن الرمز الذي أرسلناه إلى بريدك الجديد.",
    keepOld: "الإبقاء على بريدي الحالي",
    takenNow: "أصبح هذا البريد مستخدمًا في حساب آخر. اختر بريدًا آخر.",
    gone: "لم يعد تغيير البريد هذا قائمًا. اكتب البريد الجديد مرة أخرى لتبدأ من جديد.",
    emailChanged: (e: string) => `أصبح بريدك الآن ${e}.`,
    stillOld: (e: string) => `حتى ذلك الحين تستمر في تسجيل الدخول بـ ${e}.`,
  },
};

/* The head both settings pages share (mock-up themes-account.js:658, 755): the chip «الإعدادات», a title whose last
   words are in the purple script, and the two tabs. */
const heads: Record<Lang, { account: [string, string]; notif: [string, string] }> = {
  en: { account: ["Your account, ", "your way"], notif: ["What reaches you, ", "and how"] },
  ar: { account: ["حسابك ", "بين يديك"], notif: ["ما يصلك، ", "وكيف"] },
};

/* ---------------- two-tone icons ----------------
   The owner's icon rule: a Dark outline over one Lavender-tint shape, with no tile behind. The paths are the
   mock-up's Keyline icons (themes-account.js:35-72, html:1115-1127); `t` is the shape that takes the tint, `dot` a small
   part filled in Dark. PARITY: use <Icon> (components/dash/Icon.tsx, build-shared-2026-12-13) once it is merged. */
type TwoToneIcon = { d: string; t?: string; circle?: [number, number, number]; dot?: string };
export const SET_ICONS = {
  bell: { d: "M12 3C14.7614 3 17 5.23858 17 8C17 13 19 14 19 15C19 15.5523 18.5523 16 18 16H6C5.44772 16 5 15.5523 5 15C5 14 7 13 7 8C7 5.23858 9.23858 3 12 3ZM10.2679 20C10.6252 20.6188 11.2855 21 12 21C12.7145 21 13.3748 20.6188 13.7321 20M21 8C21 6.22 20.4722 4.48 19.4833 3M3 8C3 6.22 3.5278 4.48 4.5167 3", t: "M12 3C14.7614 3 17 5.23858 17 8C17 13 19 14 19 15C19 15.5523 18.5523 16 18 16H6C5.44772 16 5 15.5523 5 15C5 14 7 13 7 8C7 5.23858 9.23858 3 12 3Z" },
  user: { d: "M11 13H13C16.3137 13 19 15.6863 19 19V20C19 20.5523 18.5523 21 18 21H6C5.44772 21 5 20.5523 5 20V19C5 15.6863 7.68629 13 11 13ZM12 3C13.6569 3 15 4.34315 15 6C15 7.65685 13.6569 9 12 9C10.3431 9 9 7.65685 9 6C9 4.34315 10.3431 3 12 3Z", t: "M11 13H13C16.3137 13 19 15.6863 19 19V20C19 20.5523 18.5523 21 18 21H6C5.44772 21 5 20.5523 5 20V19C5 15.6863 7.68629 13 11 13Z" },
  shield: { d: "M8 12L10.667 15L16 9M5.183 5.168C7.83 4.854 9.83 3.532 11.024 2.373C11.537 1.876 12.463 1.876 12.976 2.373C14.17 3.532 16.17 4.854 18.817 5.168C19.467 5.246 20 5.751 20 6.383V12.571C20 14.345 19.711 16.151 18.612 17.573C17.41 19.128 15.503 20.87 12.83 21.852C12.294 22.049 11.706 22.049 11.17 21.852C8.497 20.87 6.59 19.128 5.388 17.573C4.289 16.151 4 14.345 4 12.571V6.383C4 5.751 4.533 5.246 5.183 5.168Z", t: "M5.183 5.168C7.83 4.854 9.83 3.532 11.024 2.373C11.537 1.876 12.463 1.876 12.976 2.373C14.17 3.532 16.17 4.854 18.817 5.168C19.467 5.246 20 5.751 20 6.383V12.571C20 14.345 19.711 16.151 18.612 17.573C17.41 19.128 15.503 20.87 12.83 21.852C12.294 22.049 11.706 22.049 11.17 21.852C8.497 20.87 6.59 19.128 5.388 17.573C4.289 16.151 4 14.345 4 12.571V6.383C4 5.751 4.533 5.246 5.183 5.168Z" },
  info: { d: "M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2ZM12 12V16", circle: [12, 12, 10], dot: "M13 8C13 8.5523 12.5523 9 12 9C11.4477 9 11 8.5523 11 8C11 7.4477 11.4477 7 12 7C12.5523 7 13 7.4477 13 8Z" },
  tick: { d: "M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2ZM8 12L10.6667 15L16 9", circle: [12, 12, 10] },
  orders: { d: "M4.0572 7H19.9428M15 11C15 12.6569 13.6569 14 12 14C10.3431 14 9 12.6569 9 11M6.1 4.2C6.66656 3.44458 7.55573 3 8.5 3H15.5C16.4443 3 17.3334 3.44458 17.9 4.2L19.8 6.73333C19.9298 6.90643 20 7.11696 20 7.33333V18C20 19.6569 18.6569 21 17 21H7C5.34315 21 4 19.6569 4 18V7.33333C4 7.11696 4.07018 6.90643 4.2 6.73333L6.1 4.2Z", t: "M6.1 4.2C6.66656 3.44458 7.55573 3 8.5 3H15.5C16.4443 3 17.3334 3.44458 17.9 4.2L19.8 6.73333C19.9298 6.90643 20 7.11696 20 7.33333V18C20 19.6569 18.6569 21 17 21H7C5.34315 21 4 19.6569 4 18V7.33333C4 7.11696 4.07018 6.90643 4.2 6.73333L6.1 4.2Z" },
  store: { d: "M2 7.5L2 6.362C2 6.1281 2.082 5.9016 2.2318 5.7219L4.2002 3.3598C4.3901 3.1318 4.6716 3 4.9684 3L19.0316 3C19.3284 3 19.6099 3.1318 19.7998 3.3598L21.7682 5.7219C21.918 5.9016 22 6.1281 22 6.362L22 7.5C22 8.8807 20.8807 10 19.5 10C18.8281 10 18.1845 9.7296 17.7143 9.2496C17.5262 9.0577 17.2688 8.9495 17 8.9495C16.7312 8.9495 16.4738 9.0577 16.2857 9.2496C15.8155 9.7296 15.1719 10 14.5 10C13.8281 10 13.1845 9.7296 12.7143 9.2496C12.5262 9.0577 12.2688 8.9495 12 8.9495C11.7312 8.9495 11.4738 9.0577 11.2857 9.2496C10.8155 9.7296 10.1719 10 9.5 10C8.8281 10 8.1845 9.7296 7.7143 9.2496C7.5262 9.0577 7.2688 8.9495 7 8.9495C6.7312 8.9495 6.4738 9.0577 6.2857 9.2496C5.8155 9.7296 5.1719 10 4.5 10C3.1193 10 2 8.8807 2 7.5ZM4 10L4 19C4 20.1046 4.8954 21 6 21L18 21C19.1046 21 20 20.1046 20 19L20 10M9 21L9 15C9 14.4477 9.4477 14 10 14L14 14C14.5523 14 15 14.4477 15 15L15 21M7 8.9495L7 6.362M12 8.9495L12 6.362M17 8.9495L17 6.362", t: "M2 7.5L2 6.362C2 6.1281 2.082 5.9016 2.2318 5.7219L4.2002 3.3598C4.3901 3.1318 4.6716 3 4.9684 3L19.0316 3C19.3284 3 19.6099 3.1318 19.7998 3.3598L21.7682 5.7219C21.918 5.9016 22 6.1281 22 6.362L22 7.5C22 8.8807 20.8807 10 19.5 10C18.8281 10 18.1845 9.7296 17.7143 9.2496C17.5262 9.0577 17.2688 8.9495 17 8.9495C16.7312 8.9495 16.4738 9.0577 16.2857 9.2496C15.8155 9.7296 15.1719 10 14.5 10C13.8281 10 13.1845 9.7296 12.7143 9.2496C12.5262 9.0577 12.2688 8.9495 12 8.9495C11.7312 8.9495 11.4738 9.0577 11.2857 9.2496C10.8155 9.7296 10.1719 10 9.5 10C8.8281 10 8.1845 9.7296 7.7143 9.2496C7.5262 9.0577 7.2688 8.9495 7 8.9495C6.7312 8.9495 6.4738 9.0577 6.2857 9.2496C5.8155 9.7296 5.1719 10 4.5 10C3.1193 10 2 8.8807 2 7.5Z" },
  star: { d: "M11.5349 2.3165C11.6102 2.1255 11.7947 2 12 2C12.2053 2 12.3898 2.1255 12.4651 2.3165L14.8592 8.3875C14.9289 8.5643 15.0929 8.6863 15.2822 8.7023L21.5421 9.2315C21.801 9.2534 22 9.4699 22 9.7298C22 9.8712 21.9401 10.006 21.8352 10.1008L17.0274 14.4444C16.9225 14.5392 16.8626 14.674 16.8626 14.8154C16.8626 14.8525 16.8667 14.8895 16.8749 14.9257L18.3368 21.3897C18.345 21.4259 18.3491 21.4629 18.3491 21.5C18.3491 21.7761 18.1253 22 17.8491 22C17.7531 22 17.6591 21.9723 17.5784 21.9203L12.2708 18.5012C12.19 18.4492 12.096 18.4215 12 18.4215C11.904 18.4215 11.81 18.4492 11.7292 18.5012L6.4216 21.9203C6.3409 21.9723 6.2469 22 6.1509 22C5.8747 22 5.6509 21.7761 5.6509 21.5C5.6509 21.4629 5.655 21.4259 5.6632 21.3897L7.1251 14.9257C7.1333 14.8895 7.1374 14.8525 7.1374 14.8154C7.1374 14.674 7.0775 14.5392 6.9726 14.4444L2.1648 10.1008C2.0599 10.006 2 9.8712 2 9.7298C2 9.4699 2.199 9.2534 2.4579 9.2315L8.7178 8.7023C8.9071 8.6863 9.0711 8.5643 9.1408 8.3875L11.5349 2.3165Z" },
  truck: { d: "M14 18L14 7C14 5.34315 12.6569 4 11 4L2 4M2 8L8 8M2 12L5 12M2 16L2 17C2 17.5523 2.44772 18 3 18L4 18M10 18L14 18M20 18L21 18C21.5523 18 22 17.5523 22 17L22 13C22 12.4696 21.7893 11.9609 21.4142 11.5858L18.4142 8.58579C18.0391 8.21071 17.5304 8 17 8L14 8M9 18C9 19.1046 8.1046 20 7 20C5.8954 20 5 19.1046 5 18C5 16.8954 5.8954 16 7 16C8.1046 16 9 16.8954 9 18ZM19 18C19 19.1046 18.1046 20 17 20C15.8954 20 15 19.1046 15 18C15 16.8954 15.8954 16 17 16C18.1046 16 19 16.8954 19 18Z", t: "M14 8h3a2 2 0 0 1 1.4.6l3 3A2 2 0 0 1 22 13v4a1 1 0 0 1-1 1h-7Z" },
  help: { d: "M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2ZM9.6 9.4C9.6 8.0745 10.6745 7 12 7C13.3255 7 14.4 8.0745 14.4 9.4C14.4 10.3689 13.8174 11.2427 12.9231 11.6154C12.3641 11.8483 12 12.3944 12 13", circle: [12, 12, 10], dot: "M13 17C13 17.5523 12.5523 18 12 18C11.4477 18 11 17.5523 11 17C11 16.4477 11.4477 16 12 16C12.5523 16 13 16.4477 13 17Z" },
  alert: { d: "M20.3692 8.5334C21.4021 9.3883 22 10.6592 22 12C22 13.3408 21.4021 14.6117 20.3692 15.4666C20.3825 15.6071 20.3891 15.748 20.3891 15.8891C20.3891 18.3744 18.3744 20.3891 15.8891 20.3891C15.748 20.3891 15.6071 20.3825 15.4666 20.3692C14.6117 21.4021 13.3408 22 12 22C10.6592 22 9.3883 21.4021 8.5334 20.3692C8.3929 20.3825 8.252 20.3891 8.1109 20.3891C5.6256 20.3891 3.6109 18.3744 3.6109 15.8891C3.6109 15.748 3.6175 15.6071 3.6308 15.4666C2.5979 14.6117 2 13.3408 2 12C2 10.6592 2.5979 9.3883 3.6308 8.5334C3.6175 8.3929 3.6109 8.252 3.6109 8.1109C3.6109 5.6256 5.6256 3.6109 8.1109 3.6109C8.252 3.6109 8.3929 3.6175 8.5334 3.6308C9.3883 2.5979 10.6592 2 12 2C13.3408 2 14.6117 2.5979 15.4666 3.6308C15.6071 3.6175 15.748 3.6109 15.8891 3.6109C18.3744 3.6109 20.3891 5.6256 20.3891 8.1109C20.3891 8.252 20.3825 8.3929 20.3692 8.5334ZM12 17V11", dot: "M13 7C13 6.4477 12.5523 6 12 6C11.4477 6 11 6.4477 11 7C11 7.5523 11.4477 8 12 8C12.5523 8 13 7.5523 13 7Z" },
  empty: { d: "M12 13.2413L8.6286 15.8557C8.3247 16.0914 7.9126 16.1319 7.5686 15.9599L2.5529 13.4521C1.8942 13.1228 1.8054 12.2187 2.3873 11.7674L5 9.7413L12 6.2413L15.0408 2.3813C15.3343 2.0086 15.8493 1.8935 16.2735 2.1056L21.447 4.6924C22.0136 4.9757 22.1774 5.7079 21.7853 6.2056L19 9.7413L19 18C19 18.3788 18.786 18.725 18.4472 18.8944L12.4472 21.8944C12.1657 22.0352 11.8343 22.0352 11.5528 21.8944L5.5528 18.8944C5.214 18.725 5 18.3788 5 18L5 14.6756M5 9.7413L12 13.2413L19 9.7413M12 13.2413L12 22M12 6.2413L19 9.7413", t: "M5 9.7413L12 13.2413L19 9.7413V18L12 22L5 18Z" },
} satisfies Record<string, TwoToneIcon>;
/* the alert and star icons tint their own outline (the mock-up's TT takes the biggest closed shape) */
const SELF_TINT = new Set(["star", "alert"]);

export function TwoTone({ name, size = 22 }: { name: keyof typeof SET_ICONS; size?: number }) {
  const i: TwoToneIcon = SET_ICONS[name];
  const tint = i.t ?? (SELF_TINT.has(name) ? i.d.split("ZM")[0] + (i.d.includes("ZM") ? "Z" : "") : undefined);
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="var(--icon-line)" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
      {i.circle && <circle cx={i.circle[0]} cy={i.circle[1]} r={i.circle[2]} fill="var(--icon-tint)" stroke="none" />}
      {tint && <path d={tint} fill="var(--icon-tint)" stroke="none" />}
      <path d={i.d} />
      {i.dot && <path d={i.dot} fill="var(--icon-line)" stroke="none" />}
    </svg>
  );
}

/* The head of both settings pages: the chip, the title with its script words, and the tab bar (mock-up
   themes-account.js:644, 658, 755). The tab of the open page is the dark pill. */
export function SettingsTop({ page }: { page: "account" | "notif" }) {
  const { lang } = usePrefs();
  const s = content[lang].settings;
  const [plain, accent] = heads[lang][page];
  /* the tour keeps its own copy of the notification switches (NotificationPrefs.tsx), so both tabs open there too */
  const tabs: [string, string, boolean][] = [
    [s.entries[0], "/settings", page === "account"],
    [s.entries[1], "/settings/notifications", page === "notif"],
  ];
  return (
    <>
      {/* The shared page head. The chip names the group «الإعدادات», so it carries the sidebar's «الإعدادات» cog (owner,
          15 Dec: the person and the bell read as the cards' own icons, not as settings), drawn by the shared two-tone icon
          at the eyebrow's 15px, centred on the words. */}
      <PageHead icon="cog" eyebrow={s.group} title={plain} accent={accent} />
      {/* PARITY: use <Tabs> from the shared pieces once merged (the mock-up's .ta-tabs: white pills, the open one Dark) */}
      <nav role="tablist" aria-label={s.group} className="mb-[18px] flex animate-[fadeIn_0.5s_cubic-bezier(.22,1,.36,1)_both] flex-wrap gap-2">
        {tabs.map(([label, href, on]) => (
          <Link
            key={href}
            href={href}
            role="tab"
            aria-selected={on}
            className={`inline-flex h-9 items-center rounded-full border px-4 text-[13px] font-semibold transition-colors duration-300 ${on ? "border-dk-ink bg-dk-ink text-white" : "border-fg/10 bg-card text-dk-ink-2 hover:bg-soft"}`}
          >
            {label}
          </Link>
        ))}
      </nav>
    </>
  );
}

/* a new email waiting for its code (the account keeps its email until it is typed: app/api/account/email) */
const asCode = (r: { status: number; data: Record<string, unknown> } | null): CodeAnswer => {
  const x = r?.data.result;
  if (r?.status === 200 && x === "ok") return "ok";
  return x === "wrong" || x === "expired" || x === "too-many" || x === "locked" || x === "slow-down" || x === "send-failed" || x === "taken" ? x : x === "none-pending" ? "gone" : "error";
};
/* what the box says: signed out, or another account in another tab, by its own name and not as "no answer" */
const toStep = (a: CodeAnswer, r: Said): StepAnswer => (a === "error" && r && whyRefused("en", r) ? { refused: r } : a);

function keepProfile(clean: Profile) {
  try {
    pageTab.setItem(PROFILE_KEY, JSON.stringify(clean));
    pageTab.setItem("seen-account-phone", clean.phone);
  } catch {
    /* storage unavailable: the page still behaves, nothing is kept */
  }
}

/* The browser keeps a signed-in account's store under its email (demoSandbox.ts): a new email moves it there, so the
   pages keep finding it, with the changes still waiting to go and the saved versions of its lists (serverSync.ts
   renameAccount). The server keeps the store under the account itself, so nothing changes there. */
function moveStoreTo(from: string, email: string) {
  const data = accountData();
  replaceAccountData({});
  signInAs(email, { renamed: true });
  /* what still waits and the versions first, while there is room; a part of the store that no longer fits is said, and
     never read as empty and saved over */
  renameAccount(from, email);
  addNoRoom(replaceAccountData(data));
}
/* The mock-up's card (themes-account.js:575): white, a thin line, 28px corners, 24px inside; it rises in as the page opens */
const card = "rounded-[28px] border border-fg/10 bg-card p-6 animate-[fadeIn_0.5s_cubic-bezier(.22,1,.36,1)_both]";
/* the mock-up's field (46px, 12px corners); focus draws a dark line and a faint dark ring, as its phone box does */
const field =
  "h-[46px] w-full rounded-xl border border-control bg-card px-3 text-sm outline-none transition placeholder:text-muted/70 focus:border-fg focus:ring-[3px] focus:ring-fg/10";
/* the mock-up's dropdowns: a soft pill with its own chevron (html select rules). PARITY: use <Dropdown> (the shared gooey
   dropdown, build-shared-2026-12-13) once merged. */
const selectBox = "h-[46px] w-full appearance-none rounded-full border border-transparent bg-soft pe-10 ps-[18px] text-sm outline-none transition focus:border-fg focus:ring-[3px] focus:ring-fg/10";
function SelectWrap({ children }: { children: ReactNode }) {
  return (
    <div className="relative">
      {children}
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="pointer-events-none absolute end-4 top-1/2 -translate-y-1/2 text-muted">
        <path d="m6 9 6 6 6-6" />
      </svg>
    </div>
  );
}
/* a field with a mistake in it */
const bad = "!border-rose-600 focus:!ring-rose-600/20";

/* a new email waiting for its code (see emailWait in Settings) */
type EmailWait = { step: "old" | "new"; email: string; to: string; sent: boolean };

const EMPTY: Profile = { name: "", email: "", phone: "", dob: "", gender: "", city: "" };

function loadProfile(): Profile {
  try {
    /* anything can be written into this browser storage: a wrong field comes back empty */
    return cleanProfile(JSON.parse(pageTab.getItem(PROFILE_KEY) ?? "null"));
  } catch {
    return EMPTY;
  }
}

/* A field's mistake: it shakes in each time it appears or changes (mock-up taShake, themes-account.js:171, 228) */
function FieldError({ id, children }: { id: string; children: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (!ref.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    ref.current.animate([{ transform: "none" }, { transform: "translateX(-3px)" }, { transform: "translateX(3px)" }, { transform: "none" }], { duration: 350 });
  }, [children]);
  return (
    <p ref={ref} id={id} role="alert" className="text-xs text-rose-600">
      {children}
    </p>
  );
}

function Field({ label, children, error, id, required = false }: { label: string; children: ReactNode; error?: string; id?: string; required?: boolean }) {
  return (
    <div className="grid min-w-0 grid-cols-1 gap-[7px]">
      <label htmlFor={id} className="text-[13px] font-semibold">
        {label}
        {required && <span className="ms-[3px] text-rose-600" aria-hidden>*</span>}
      </label>
      {children}
      {error && <FieldError id={`${id}-err`}>{error}</FieldError>}
    </div>
  );
}

/* A password box with the eye that shows or hides what was typed; the eye turns purple while it shows (mock-up
   themes-account.js:592-593, 653) */
function PasswordInput({ id, value, onChange, placeholder, autoComplete, invalid, lang }: { id: string; value: string; onChange: (v: string) => void; placeholder: string; autoComplete: string; invalid: boolean; lang: Lang }) {
  const [show, setShow] = useState(false);
  const w = live[lang];
  return (
    <div className="relative">
      <input id={id} aria-invalid={invalid} type={show ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} autoComplete={autoComplete} className={`${field} pe-[46px] ${invalid ? bad : ""}`} />
      <button
        type="button"
        onClick={() => setShow((x) => !x)}
        aria-label={show ? w.hide : w.show}
        title={show ? w.hide : w.show}
        className={`absolute end-1.5 top-1/2 grid h-[34px] w-[34px] -translate-y-1/2 place-items-center rounded-[10px] transition-colors hover:bg-soft ${show ? "text-brand-deep" : "text-muted hover:text-fg"}`}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M2 12C3.0523 7.3229 7.206 4 12 4C16.794 4 20.9477 7.3229 22 12C20.9477 16.6771 16.794 20 12 20C7.206 20 3.0523 16.6771 2 12ZM15 12C15 13.6569 13.6569 15 12 15C10.3431 15 9 13.6569 9 12C9 10.3431 10.3431 9 12 9C13.6569 9 15 10.3431 15 12Z" />
        </svg>
      </button>
    </div>
  );
}

export function Settings() {
  const { lang } = usePrefs();
  const s = content[lang].settings;
  /* the cities Bastah Ship works in, as Bastah's staff set them in Diwan */
  const cities = shipWords(usePublicSettings(), lang).cities;

  const [p, setP] = useState<Profile>(EMPTY);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  /* the password typed in the box that opens under Phone and Email when either changes */
  const [contactPw, setContactPw] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [toast, setToast] = useState("");
  /* the note says something went through (a green tick) or that something did not (a red mark) */
  const [toastOk, setToastOk] = useState(true);
  /* signed in (not the tour): the profile is Bastah's, saved on the server */
  const [server, setServer] = useState(false);
  /* Save shows the settings reaching the server (StatefulButton.tsx) */
  const saving = useSaveState();
  /* a new email waiting for its code (the account keeps its email until it is typed: app/api/account/email). step "old":
     2-step sign-in is on, and the current email (`to`) approves the change first; "new": the code went to the new email. */
  const [emailWait, setEmailWait] = useState<EmailWait | null>(null);
  /* the note at the bottom: a new note ends the one before it, timer and all (an older timer never cuts a newer note short) */
  const toastTimer = useRef(0);
  const flash = (text: string, ms = 3000, ok = false) => {
    window.clearTimeout(toastTimer.current);
    setToast(text);
    setToastOk(ok);
    toastTimer.current = window.setTimeout(() => setToast(""), ms);
  };
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);
  const l = live[lang];
  /* The profile as last loaded or saved, to know if there are unsaved changes */
  const [kept, setKept] = useState(JSON.stringify(EMPTY));
  /* the server's profile could not be loaded: the page says so, with "Try again" */
  const [loadFailed, setLoadFailed] = useState(false);
  /* a save went through: a load still on its way is older than it */
  const savedOnce = useRef(false);
  /* a password change whose answer never came (the passwords as sent): it may be done, so the next try asks about it
     first, rather than have the old password refused as "not your current password" */
  const unsurePw = useRef("");
  /* The profile as the fields show it: the 9 digits after the fixed +962 */
  const forFields = (x: Profile): Profile => ({ ...x, phone: shownMobile(x.phone) });
  /* the city is kept as it was saved, and only shown in the language of the page */
  const cityShown = inLang(p.city, { en: content.en.onboarding.shipping.allCities, ar: content.ar.onboarding.shipping.allCities }, lang);
  const today = storeToday();
  const dirty = JSON.stringify(p) !== kept || current !== "" || next !== "" || confirm !== "" || contactPw !== "";
  /* a new email or mobile (what the account signs in with): the server keeps it only with his password, so the box for it
     slides open under the two fields (mock-up themes-account.js:721). Signed out or in the tour nothing is checked. */
  const wasP = JSON.parse(kept) as Profile;
  const contactChanged = server && (emailOf(p.email) !== emailOf(wasP.email) || savedMobile(p.phone) !== savedMobile(wasP.phone));

  usePageTitle(`${brandName(lang)} | ${s.tab}`);

  /* What he typed at signup, plus anything saved here before. */
  useEffect(() => {
    const loaded = loadProfile();
    const shown = forFields(loaded);
    setP(shown);
    setKept(JSON.stringify(shown));
    if (!onServer()) return;
    setServer(true);
    /* the profile as the server has it (another device may have changed it) */
    let alive = true;
    void loadServer(shown, () => alive);
    void loadWaiting(() => alive);
    return () => {
      alive = false;
    };
  }, []);
  /* a new email asked for before (here or on another device), still waiting for its code. When it can't be read, the page
     says so as it does for the profile, so the box is never just missing */
  const loadWaiting = async (alive: () => boolean = () => true) => {
    const r = await merchantCall("/api/account/email", "GET");
    if (!alive() || savedOnce.current) return;
    if (r?.status !== 200) return setLoadFailed(true);
    if (typeof r.data.pending !== "string") return;
    const step = r.data.step === "old" ? "old" : "new";
    /* live false: its code could not be sent, or ran out: the box says so and "Send a new code" works at once */
    setEmailWait({ step, email: r.data.pending, to: typeof r.data.to === "string" ? r.data.to : r.data.pending, sent: r.data.live !== false });
  };
  /* `shown`: the profile the fields started from. Each field he has not typed in follows the server's */
  const loadServer = async (shown: Profile, alive: () => boolean = () => true) => {
    setLoadFailed(false);
    const r = await merchantCall("/api/account", "GET");
    if (!alive() || savedOnce.current) return;
    if (r?.status !== 200 || !r.data.profile) return setLoadFailed(true);
    const fresh = cleanProfile(r.data.profile);
    keepProfile(fresh);
    const view = forFields(fresh);
    setP((cur) => profileFollows(cur, shown, view));
    setKept(JSON.stringify(view));
  };

  /* Leaving the page with unsaved changes asks first */
  useLeaveGuard(dirty);

  /* typing in a field clears its own mistake at once (mock-up themes-account.js:720); Phone and Email also clear the
     password box's */
  const clearError = (...keys: string[]) => setErrors((x) => (keys.some((k) => x[k]) ? { ...x, ...Object.fromEntries(keys.map((k) => [k, ""])) } : x));
  const set = <K extends keyof Profile>(key: K, value: Profile[K]) => {
    setP((old) => ({ ...old, [key]: value }));
    clearError(key, ...(key === "phone" || key === "email" ? ["contactPw"] : []));
  };

  const save = async () => {
    if (saving.state === "loading") return;
    const e: Record<string, string> = {};
    if (visibleLength(p.name) < 2) e.name = s.errors.name;
    /* a name over the limit is refused, never cut */
    else if (lineLength(p.name) > ACCOUNT_LIMITS.name) e.name = nameTooLong(ACCOUNT_LIMITS.name)[lang];
    if (!emailOf(p.email)) e.email = s.errors.email;
    if (!isJordanMobile(p.phone)) e.phone = phoneError[lang];
    if (p.dob && p.dob > today) e.dob = s.errors.dob;
    else if (p.dob && !cleanDate(p.dob, DOB_MIN, today)) e.dob = dobError[lang];

    /* Signed out or in the tour, passwords are only checked, never stored. Signed in, the server changes it. */
    /* a new email or mobile (what the account signs in with) is kept by the server only with the current password */
    const identity = contactChanged;
    /* anything typed in the Password card is a change of password (mock-up themes-account.js:697) */
    const changing = current !== "" || next !== "" || confirm !== "";
    /* a new email or mobile needs his password: the box under them, or the current password of a password change made
       in the same save */
    if (identity && !changing && isBlank(contactPw)) e.contactPw = l.contactPwWrong;
    /* the password that proves it is him, and the field a wrong one is said under */
    const idPw = !changing || !isBlank(contactPw) ? contactPw : current;
    const idField = !changing || !isBlank(contactPw) ? "contactPw" : "current";
    if (changing) {
      if (isBlank(current)) e.current = s.errors.current;
      const pw = passwordProblem(next);
      if (pw) e.next = pw === "short" ? s.errors.short : passwordError[pw][lang];
      else if (next !== confirm) e.confirm = s.errors.mismatch;
    }
    /* the first field with a mistake comes into view with the cursor in it */
    const showErrors = (found: Record<string, string>) => {
      setErrors(found);
      const first = (["name", "phone", "email", "contactPw", "dob", "current", "next", "confirm"] as const).find((k) => found[k]);
      if (!first) return false;
      const el = document.getElementById(`set-${first}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      el?.focus({ preventScroll: true });
      return true;
    };
    if (showErrors(e)) return;
    let waiting: EmailWait | null = null;
    /* a new email whose code could not be asked for now (too many codes, or too many wrong ones): nothing waits */
    let refused: "slow-down" | "locked" | null = null;
    /* the password was changed in this save: said even when something after it is refused */
    let pwChanged = false;
    /* what is kept: the name cleaned, the email in lower case and the mobile as +9627XXXXXXXX */
    let clean: Profile = { ...cleanProfile(p), name: cleanLine(p.name, ACCOUNT_LIMITS.name), email: emailOf(p.email), phone: savedMobile(p.phone) };
    /* what goes to the server: only what he changed */
    const changes = profileChanges(p, wasP, clean);
    /* the password boxes empty after a save, but not one typed in again while it ran */
    const emptyPasswords = () => {
      setCurrent((v) => (v === current ? "" : v));
      setNext((v) => (v === next ? "" : v));
      setConfirm((v) => (v === confirm ? "" : v));
    };

    /* signed in: the server checks it all again and keeps it. The password first, so a wrong current password
       changes nothing; then the profile. */
    if (server) {
      saving.start();
      /* every answer that stops the save before the end below is a save the server did not keep: the button says "Try
         again", and the field or the note says why */
      let reached = false;
      /* a refusal after the password was changed says the password did change (the fields are empty by then) */
      const stop = (found: Record<string, string>) => {
        showErrors(found);
        if (pwChanged) flash(l.pwChangedOnly, 8000);
      };
      const stopNote = (text: string) => flash(pwChanged ? `${l.pwChangedOnly} ${text}` : text, pwChanged ? 9000 : 5000);
      try {
        /* a new password with a new email or mobile: those are checked first (the password, and that no other account has
           them), so a refused email never leaves the password changed behind it */
        if (changing && identity && unsurePw.current !== JSON.stringify([current, next])) {
          const c = await merchantCall("/api/account", "PUT", { ...changes, password: idPw, check: true, lang });
          if (c?.data.result === "password-needed") return void showErrors({ [idField]: l.contactPwWrong });
          if (c?.data.result === "wrong-password") return void showErrors({ [idField]: l.wrongCurrent });
          if (c?.data.result === "taken") return void showErrors({ email: l.takenEmail });
          if (c?.data.result === "taken-phone") return void showErrors({ phone: l.takenPhone });
          if (c?.data.result === "invalid") return void showErrors({ name: s.errors.name });
          if (c?.status === 429) return flash(l.slow, 5000);
          if (c?.status !== 200) return flash(whyRefused(lang, c) || l.failed, 5000);
        }
        if (changing) {
          const r = await merchantCall("/api/account/password", "POST", { current, next });
          unsurePw.current = !r || r.status >= 500 ? JSON.stringify([current, next]) : "";
          if (r?.data.result === "wrong") return void showErrors({ current: l.wrongCurrent });
          if (r?.data.result === "invalid") return void showErrors({ next: s.errors.short });
          if (r?.status === 429) return flash(l.slow, 5000);
          if (r?.status !== 200) return flash(whyRefused(lang, r) || l.failed, 5000);
          /* changed: the fields are emptied now, so a problem with the profile below never sends it again */
          pwChanged = true;
          emptyPasswords();
        }
        const before = signedInAs();
        /* a new email: the changes waiting go first, under the email the server still has, and nothing more is sent
           until this browser follows the change (a save naming the old email would be refused as another account's) */
        const renaming = !!before && clean.email !== before;
        if (renaming) await flushSaves();
        const resume = renaming ? pauseSaves() : () => {};
        try {
          /* the password as it is now: the new one when it was just changed above */
          const r = await merchantCall("/api/account", "PUT", { ...changes, ...(identity ? { password: changing ? next : idPw } : {}), lang });
          if (r?.data.result === "password-needed") return void stop({ [idField]: l.contactPwWrong });
          if (r?.data.result === "wrong-password") return void stop({ [idField]: l.wrongCurrent });
          if (r?.data.result === "taken") return void stop({ email: l.takenEmail });
          if (r?.data.result === "taken-phone") return void stop({ phone: l.takenPhone });
          if (r?.data.result === "invalid") return void stop({ name: s.errors.name });
          if (r?.status === 429) return stopNote(l.slow);
          if (r?.status !== 200 || !r.data.profile) return stopNote(whyRefused(lang, r) || l.failed);
          clean = cleanProfile(r.data.profile);
          if (before && clean.email !== before) moveStoreTo(before, clean.email);
          /* a new email waits for its code: the account (and these fields) keep the old one until then. The box asking
             for the code opens only when a code really waits (or can be sent again from it); a refused send says why. */
          const change = r.data.emailChange as { step?: unknown; email?: unknown; to?: unknown; sent?: unknown; waiting?: unknown } | undefined;
          if (change && typeof change.email === "string") {
            if (change.waiting === true) {
              const step = change.step === "old" ? "old" : "new";
              waiting = { step, email: change.email, to: step === "old" && typeof change.to === "string" ? change.to : change.email, sent: change.sent === "sent" };
            } else refused = change.sent === "locked" ? "locked" : "slow-down";
          }
        } finally {
          resume();
        }
        reached = true;
      } finally {
        if (!reached) saving.finish(false);
      }
    }
    saving.finish(true);

    savedOnce.current = true;
    setLoadFailed(false);
    keepProfile(clean);
    /* what he typed while it was saving stays, still unsaved */
    setP((cur) => profileFollows(cur, p, forFields(clean)));
    setKept(JSON.stringify(forFields(clean)));
    if (!pwChanged) emptyPasswords();
    setContactPw((v) => (v === contactPw ? "" : v));
    /* a new password in the same save is said too */
    const withPw = (text: string) => (changing ? `${text} ${l.pwAlso}` : text);
    if (waiting) {
      const w = waiting;
      setEmailWait(w);
      flash(withPw(w.step === "old" ? (w.sent ? l.oldWaiting : l.oldNotSent) : w.sent ? l.emailWaiting : l.emailNotSent), changing ? 9000 : 6000, w.sent);
      setTimeout(() => document.getElementById("email-change")?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
      return;
    }
    if (refused) return flash(withPw(refused === "locked" ? l.emailLocked : l.emailSlow), 9000);
    /* every save ends with the note «تم حفظ الإعدادات.», or the longer one when the password changed too (mock-up
       themes-account.js:711). PARITY: use <Toast> (the shared toasts, build-shared-2026-12-13) once merged: the note at
       the bottom of the page stands in for it. */
    flash(changing && server ? l.savedPassword : s.saved, changing && server ? 5000 : 3000, true);
  };

  /* the box closes by itself when what it waits for is gone: the email was taken by another account meanwhile (the field
     says so, the box's "Send a new code" could never work), or nothing waits any more */
  const endWait = (a: CodeAnswer): boolean => {
    if (a !== "taken" && a !== "gone") return false;
    setEmailWait(null);
    if (a === "gone") flash(l.gone, 6000);
    else {
      setErrors((x) => ({ ...x, email: l.takenNow }));
      const el = document.getElementById("set-email");
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      el?.focus({ preventScroll: true });
    }
    return true;
  };

  /* 2-step on: the code sent to the current email (or a recovery code) approves the change; the code to the new email
     comes next, in the same place */
  const approveOldEmail = async (code: string): Promise<StepAnswer> => {
    /* with the new address it approves, so the code can't approve another one asked for meanwhile */
    const r = await merchantCall("/api/account/email", "POST", { oldCode: code, email: emailWait?.email, lang });
    const a = asCode(r);
    /* closed: nothing more for the box to say */
    if (endWait(a)) return "ok";
    if (a !== "ok" || typeof r?.data.email !== "string") return toStep(a, r);
    const email = r.data.email;
    if (r.data.waiting === true) {
      setEmailWait({ step: "new", email, to: email, sent: r.data.sent === "sent" });
      flash(r.data.sent === "sent" ? l.approved : l.emailNotSent, 6000, r.data.sent === "sent");
    } else {
      setEmailWait(null);
      flash(r.data.sent === "locked" ? l.emailLocked : l.emailSlow, 9000);
    }
    return "ok";
  };

  /* the code for the new email: the account moves to it, and so does this browser's copy of the store */
  const confirmNewEmail = async (code: string): Promise<StepAnswer> => {
    const before = signedInAs();
    if (before) await flushSaves();
    const resume = before ? pauseSaves() : () => {};
    try {
      const r = await merchantCall("/api/account/email", "POST", { code, lang });
      const a = asCode(r);
      if (endWait(a)) return "ok";
      if (a !== "ok" || typeof r?.data.email !== "string") return toStep(a, r);
      const email = r.data.email;
      if (before && before !== email) moveStoreTo(before, email);
      const fresh = { ...loadProfile(), email };
      keepProfile(fresh);
      setP((cur) => ({ ...cur, email }));
      setKept((k) => JSON.stringify({ ...(JSON.parse(k) as Profile), email }));
      setEmailWait(null);
      flash(l.emailChanged(email), 5000, true);
      return "ok";
    } finally {
      resume();
    }
  };

  /* "Keep my current email": the box closes at once, and comes back with the reason if the server did not hear it (the
     change would still be waiting there) */
  const keepOldEmail = async () => {
    const was = emailWait;
    setEmailWait(null);
    const r = await merchantCall("/api/account/email", "POST", { cancel: true });
    if (r?.status === 200) return;
    setEmailWait((now) => now ?? was);
    flash(whyRefused(lang, r) || l.failed, 5000);
  };

  /* the email-change box and the cards after the form */
  const keptEmail = wasP.email;
  const err = (k: string) => errors[k] || undefined;
  return (
    <div className="dash min-h-screen bg-page">
      <DashboardBar active="settings" subtabs={[s.tab]} activeSub={0} />

      {/* one column of cards, as wide as From Bastah's (FromBastah.tsx), so the fields keep a comfortable length */}
      <main data-lang-fade className="mx-auto max-w-[860px] px-5 py-8 md:px-10">
        <SettingsTop page="account" />

        {/* his plan, what is paid and what he used of it (owner, 22 Dec 2026) */}
        <PlanCard lang={lang} className={`${card} mb-[18px]`} />

        {/* a form, so Enter in any field saves (mock-up themes-account.js:724-727) */}
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          {/* Account details, then Password under it: one column at every width (owner, 15 Dec: "vertical, not side by
              side"), as the cards after the form */}
          <div className="grid grid-cols-1 gap-[18px]">
            <section id="account" className={`${card} scroll-mt-24`}>
              <h2 className="mb-5 flex items-center gap-3 text-[17px] !font-bold">
                <TwoTone name="user" />
                {s.account.title}
              </h2>
              {loadFailed && (
                <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-dk-warn-tint px-3.5 py-3 text-[13px] leading-relaxed text-fg">
                  <span className="min-w-0 flex-1 basis-[220px]">{l.loadFail}</span>
                  <button type="button" onClick={() => (void loadServer(wasP), void loadWaiting())} className="h-9 rounded-full border border-control bg-card px-4 text-[13px] font-semibold hover:border-fg">{l.retry}</button>
                </div>
              )}
              <div className="grid grid-cols-1 gap-4">
                <Field label={s.account.name} error={err("name")} id="set-name" required>
                  {/* room past the limit, so a longer name is shown as too long instead of being stopped or cut */}
                  <input id="set-name" aria-invalid={!!errors.name} maxLength={ACCOUNT_LIMITS.name * 2} value={p.name} onChange={(e) => set("name", e.target.value)} autoComplete="name" className={`${field} ${errors.name ? bad : ""}`} />
                </Field>
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <Field label={s.account.phone} error={err("phone")} id="set-phone" required>
                    <span dir="ltr" className={`flex h-[46px] items-center overflow-hidden rounded-xl border bg-card text-sm transition focus-within:border-fg focus-within:ring-[3px] focus-within:ring-fg/10 ${errors.phone ? "!border-rose-600 focus-within:!ring-rose-600/20" : "border-control"}`}>
                      <span className="flex h-full items-center gap-2 border-e border-fg/10 bg-soft px-3 text-sm font-semibold">
                        <FlagJO />+962
                      </span>
                      <input
                        id="set-phone"
                        aria-invalid={!!errors.phone}
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel-national"
                        placeholder={l.phonePh}
                        value={p.phone}
                        onChange={(e) => set("phone", typedPhone(e.target.value))}
                        className="h-full min-w-0 flex-1 bg-transparent px-3.5 tracking-[.02em] outline-none placeholder:text-muted/70"
                      />
                    </span>
                  </Field>
                  <Field label={s.account.email} error={err("email")} id="set-email" required>
                    <input id="set-email" aria-invalid={!!errors.email} type="email" dir="ltr" maxLength={EMAIL_MAX} value={p.email} onChange={(e) => set("email", e.target.value)} autoComplete="email" className={`${field} text-start ${errors.email ? bad : ""}`} />
                  </Field>
                </div>
                {/* his password for a new email or mobile: slides open on a purple tint only while either has changed */}
                <div className={`grid transition-[grid-template-rows,opacity] duration-[450ms] ease-[cubic-bezier(.22,1,.36,1)] ${contactChanged ? "grid-rows-[1fr] opacity-100" : "-mt-4 grid-rows-[0fr] opacity-0"}`} aria-hidden={!contactChanged} inert={!contactChanged}>
                  <div className="overflow-hidden">
                    <div className="mt-0.5 grid gap-[7px] rounded-[18px] bg-dk-tint p-3.5">
                      <Field label={l.contactPw} error={err("contactPw")} id="set-contactPw">
                        <PasswordInput id="set-contactPw" value={contactPw} onChange={(v) => { setContactPw(v); clearError("contactPw"); }} placeholder={s.password.ph} autoComplete="current-password" invalid={!!errors.contactPw} lang={lang} />
                      </Field>
                      <p className="text-xs leading-normal text-muted">{l.contactPwHint}</p>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <Field label={s.account.dob} error={err("dob")} id="set-dob">
                    {/* the shared easyui-style date picker (components/dash/DatePicker.tsx); "birth" opens on the years */}
                    <DatePicker id="set-dob" mode="birth" aria-invalid={!!errors.dob} aria-describedby={errors.dob ? "set-dob-err" : undefined} value={p.dob} min={DOB_MIN} max={today} onChange={(v) => set("dob", v)} className={`${field} ${errors.dob ? bad : ""}`} />
                  </Field>
                  <div className="grid min-w-0 grid-cols-1 gap-[7px]">
                    <span id="set-gender" className="text-[13px] font-semibold">{s.account.gender}</span>
                    {/* two buttons on a soft track, the chosen one a raised white chip (mock-up themes-account.js:588-590).
                        PARITY: use <GlidingPill> (build-shared-2026-12-13) once merged. */}
                    <div role="radiogroup" aria-labelledby="set-gender" className="grid grid-cols-2 gap-1 rounded-[14px] bg-soft p-1">
                      {(["male", "female"] as const).map((g) => (
                        <button
                          key={g}
                          type="button"
                          role="radio"
                          aria-checked={p.gender === g}
                          onClick={() => set("gender", g)}
                          className={`h-[38px] rounded-[10px] text-[13px] font-semibold transition-[background-color,color,box-shadow] duration-300 ${p.gender === g ? "bg-card text-fg shadow-[0_1px_3px_rgb(var(--dark)/.12)]" : "text-muted"}`}
                        >
                          {s.account[g]}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  {/* Jordan is the only country Bastah works in, so no dropdown (owner, 15 Dec: "why do we have a drop
                      box"): a locked field with the flag and the name and a small lock. Nothing is saved or sent for it. */}
                  <Field label={s.account.country} id="set-country">
                    <span className="flex h-[46px] items-center gap-2.5 rounded-xl border border-control bg-soft px-3.5 text-sm transition focus-within:border-fg/40 focus-within:ring-[3px] focus-within:ring-fg/10">
                      <span aria-hidden className="flex">
                        <FlagJO />
                      </span>
                      <input id="set-country" readOnly value={s.account.countries[0]} className="h-full min-w-0 flex-1 cursor-default bg-transparent font-semibold outline-none" />
                      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0 text-muted">
                        <rect x="5" y="11" width="14" height="10" rx="2" />
                        <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                      </svg>
                    </span>
                  </Field>
                  <Field label={s.account.city} id="set-city">
                    {/* the cities Bastah Ship works in, from Diwan (the mock-up lists the 12 governorates: the owner decides) */}
                    <SelectWrap>
                      <select id="set-city" value={cityShown} onChange={(e) => set("city", e.target.value)} className={`${selectBox} ${p.city ? "" : "text-muted"}`}>
                        <option value="">{s.account.cityPh}</option>
                        {cities.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                        {/* a city saved before the list was cut stays shown, so the profile is not changed by itself */}
                        {cityShown && !cities.includes(cityShown) && <option value={cityShown}>{cityShown}</option>}
                      </select>
                    </SelectWrap>
                  </Field>
                </div>
              </div>
            </section>

            {/* Password: three fields one under the other, each with its eye, then the note in a soft box */}
            <section className={`${card} [animation-delay:60ms]`}>
              <h2 className="mb-5 flex items-center gap-3 text-[17px] !font-bold">
                <TwoTone name="shield" />
                {s.password.title}
              </h2>
              <div className="grid grid-cols-1 gap-4">
                <Field label={s.password.current} error={err("current")} id="set-current">
                  <PasswordInput id="set-current" value={current} onChange={(v) => { setCurrent(v); clearError("current"); }} placeholder={s.password.ph} autoComplete="current-password" invalid={!!errors.current} lang={lang} />
                </Field>
                <Field label={s.password.next} error={err("next")} id="set-next">
                  <PasswordInput id="set-next" value={next} onChange={(v) => { setNext(v); clearError("next", "confirm"); }} placeholder={s.password.ph} autoComplete="new-password" invalid={!!errors.next} lang={lang} />
                </Field>
                <Field label={s.password.confirm} error={err("confirm")} id="set-confirm">
                  <PasswordInput id="set-confirm" value={confirm} onChange={(v) => { setConfirm(v); clearError("confirm"); }} placeholder={s.password.ph} autoComplete="new-password" invalid={!!errors.confirm} lang={lang} />
                </Field>
                <p className="flex items-start gap-2.5 rounded-[14px] bg-soft px-3.5 py-3 text-[12.5px] leading-relaxed text-muted">
                  <span className="mt-0.5">
                    <TwoTone name="info" size={20} />
                  </span>
                  {s.password.note}
                </p>
              </div>
            </section>
          </div>

          {/* Save under both cards, at the end (mock-up themes-account.js:672).
              PARITY: use <Button variant="ink"> (the dark pill) once merged; it stays a StatefulButton. */}
          <div className="mt-[18px] flex animate-[fadeIn_0.5s_cubic-bezier(.22,1,.36,1)_both] justify-end">
            <StatefulButton type="submit" state={saving.state} className="min-w-[132px] justify-center rounded-full bg-btn-ink px-[26px] py-3 text-sm font-semibold text-white transition hover:-translate-y-px enabled:hover:bg-btn-ink-hover disabled:opacity-60">
              {s.save}
            </StatefulButton>
          </div>
        </form>

        <div className="mt-6 space-y-6">
          {/* a new email waiting for its code: first the current email's approval when 2-step sign-in is on */}
          {emailWait && (
            <section id="email-change" className={`${card} scroll-mt-24`}>
              <EmailCodeStep
                /* each step is a box of its own: its code, notes and wait start afresh */
                key={`${emailWait.step}:${emailWait.email}`}
                compact
                title={emailWait.step === "old" ? l.approveOld : l.confirmNew}
                to={emailWait.to}
                sent={emailWait.sent}
                recovery={emailWait.step === "old"}
                backLabel={l.keepOld}
                onSubmit={emailWait.step === "old" ? approveOldEmail : confirmNewEmail}
                onResend={async () => {
                  const r = await merchantCall("/api/account/email", "POST", { resend: true, lang }, { fresh: true });
                  const a = asCode(r);
                  return endWait(a) ? "ok" : toStep(a, r);
                }}
                onBack={() => void keepOldEmail()}
              />
              {emailWait.step === "old" && <p className="mt-4 text-xs text-muted">{l.approveWhy(emailWait.email)}</p>}
              {keptEmail && <p className={`${emailWait.step === "old" ? "mt-1" : "mt-4"} text-xs text-muted`}>{l.stillOld(keptEmail)}</p>}
            </section>
          )}
          {/* real account protection the mock-up does not draw: kept below the mock-up's two cards */}
          <TwoStepSettings email={keptEmail || undefined} />
          {/* last on the page: asking Bastah to close the account (the privacy policy and terms say he can) */}
          <CloseAccount email={keptEmail || undefined} />
        </div>
      </main>

      {/* the note, in the shared toast stack (components/dash/Toast.tsx): a green tick, or a red mark when something did not go through */}
      {toast && <StackToast tone={toastOk ? "good" : "bad"} title={toast} />}
    </div>
  );
}
