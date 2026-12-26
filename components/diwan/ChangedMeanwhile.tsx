"use client";

import { useT } from "./ui";

/** Under a Save refused because another staff member saved the same thing meanwhile (409 "changed"): what was typed stays
    until he asks for the newer values */
export function ChangedMeanwhile({ onLoad }: { onLoad: () => void }) {
  const t = useT();
  return (
    <span role="alert" className="text-sm text-red-600">
      {t("Not saved: this was changed since you opened it. What you typed is still here.", "لم يُحفظ: تغيّر هذا منذ أن فتحته. ما كتبته ما زال هنا.")}{" "}
      <button type="button" onClick={onLoad} className="font-semibold underline">
        {t("Load the newer values", "تحميل القيم الأحدث")}
      </button>
    </span>
  );
}
