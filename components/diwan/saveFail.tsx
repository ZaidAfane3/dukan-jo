"use client";

import { refusedWords, useT } from "./ui";

/* Why a save in Diwan did not go through, the one set of words for every form: "check the values" only when the server
   said the values are wrong */

const FAILS = ["invalid", "offline", "too-many", "signed-out", "not-allowed", "outdated", "server", "failed"] as const;
export type SaveFail = (typeof FAILS)[number];

/** From send()'s answer (status 0: no answer came) */
export function saveFail(r: { status: number; data: any }): SaveFail {
  if (r.status === 0) return "offline";
  if (r.status === 401) return "signed-out";
  if (r.status === 403) return r.data?.result === "not-allowed" ? "not-allowed" : "outdated";
  if (r.status === 429) return "too-many";
  if (r.status >= 500) return "server";
  return r.status === 400 || r.status === 413 || r.status === 422 ? "invalid" : "failed";
}

export function saveFailWords(t: (en: string, ar: string) => string, why: SaveFail): string {
  const not = t("Not saved:", "لم يُحفظ:");
  if (why === "invalid") return `${not} ${t("check the values.", "تحقق من القيم.")}`;
  if (why === "offline") return `${not} ${t("the server did not answer. Check your connection and try again.", "لم يصل رد من الخادم. تحقق من اتصالك وحاول مجددًا.")}`;
  if (why === "too-many") return `${not} ${t("too many tries. Wait a little and try again.", "محاولات كثيرة. انتظر قليلًا ثم حاول مجددًا.")}`;
  if (why === "server") return `${not} ${t("something went wrong on the server. Try again.", "حدث خطأ في الخادم. حاول مجددًا.")}`;
  if (why === "failed") return t("Not saved. Try again.", "لم يُحفظ. حاول مجددًا.");
  return `${not} ${refusedWords(t, why === "signed-out" ? { status: 401, data: null } : { status: 403, data: { result: why } })}`;
}

/** A step (release, hide, start again) refused for what another staff member did meanwhile, in words; null for any other
    reason. The page reads its list again with it. */
export function movedMeanwhile(t: (en: string, ar: string) => string, r: { status: number; data: any }): string | null {
  if (r.status === 404) return t("Not done: this was deleted meanwhile.", "لم يتم ذلك: حُذف هذا في هذه الأثناء.");
  if (r.status !== 409) return null;
  if (r.data?.result === "changed") return t("Not done: another staff member changed this meanwhile. Read it as it is now before you try again.", "لم يتم ذلك: غيّر أحد أعضاء الفريق هذا في هذه الأثناء. اقرأه كما هو الآن قبل أن تحاول مجددًا.");
  if (r.data?.result === "step") return t("Not done: another staff member changed its status meanwhile. The list is up to date now.", "لم يتم ذلك: غيّر أحد أعضاء الفريق الحالة في هذه الأثناء. القائمة محدَّثة الآن.");
  return null;
}

/** Under a Save whose saved thing was deleted meanwhile (404): what was typed stays, and the form is now a new one */
export function DeletedMeanwhile() {
  const t = useT();
  return (
    <p role="alert" className="text-sm font-semibold text-red-600">
      {t("Not saved: this was deleted. What you typed is still here, and saving now makes a new one.", "لم يُحفظ: حُذف هذا. ما كتبته ما زال هنا، والحفظ الآن ينشئ نسخة جديدة.")}
    </p>
  );
}

/** The line beside a Save, when `state` is one of the reasons above */
export function NotSaved({ state }: { state: string }) {
  const t = useT();
  return (FAILS as readonly string[]).includes(state) ? <span role="alert" className="text-sm text-red-600">{saveFailWords(t, state as SaveFail)}</span> : null;
}
