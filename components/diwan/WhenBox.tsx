"use client";

import { toJordanBox } from "@/components/jordanTime";
import { field, useT } from "./ui";

/** A date and a time a staff member types, always in Jordan time (its label says so), as Diwan's lists write them.
    `value` is the box's own text: jordanTime.ts toJordanBox fills it and fromJordanBox reads it. */
export function WhenBox({ id, label, value, onChange, small = false, future = false }: { id: string; label: string; value: string; onChange: (v: string) => void; small?: boolean; /* only later than now */ future?: boolean }) {
  const t = useT();
  return (
    <div>
      <label className={`mb-1 block font-semibold ${small ? "text-xs" : "text-sm"}`} htmlFor={id}>
        {label} <span className="font-normal text-muted">{t("· Jordan time", "· بتوقيت الأردن")}</span>
      </label>
      <input id={id} type="datetime-local" className={field} min={future ? toJordanBox(Date.now()) : undefined} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
