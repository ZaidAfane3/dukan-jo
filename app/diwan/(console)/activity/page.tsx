"use client";

import { useEffect, useState } from "react";
import type { ActivityRow } from "@/server/activityDetail";
import { ActivityText } from "@/components/diwan/ActivityLine";
import { actionWords } from "@/components/diwan/activityWords";
import { LOG_DAYS, logLabel, LogPage, useLog } from "@/components/diwan/LogPage";
import { ShopLink } from "@/components/diwan/shopBits";
import { field, useT } from "@/components/diwan/ui";
import { oneOf, shaped } from "@/components/diwan/useListState";

/* The activity log: Diwan's own staff, when they signed in and what they changed, newest first. What they only opened is
   not kept, and a line says what happened in plain words, nothing deeper. It can only be added to (the database refuses
   changes and deletions), so this page only reads it; "Load more" adds the older lines below. */

type Data = { rows: ActivityRow[]; next: string | null; staff: { id: string; name: string; active: boolean }[]; actions: string[]; shopName: string | null };
const LIST = { staff: shaped(/^[0-9]{1,12}$/), kind: oneOf(["", "signin"]), action: shaped(/^[\w.:-]{1,80}$/), ...LOG_DAYS };

export default function ActivityPage() {
  const t = useT();
  const log = useLog<Data, "staff" | "kind" | "action">("/api/diwan/activity", LIST);
  const { s, draft, setDraft } = log;
  /* the choices stay while new lines load */
  const [choices, setChoices] = useState<Pick<Data, "staff" | "actions"> | null>(null);
  useEffect(() => {
    if (s.data) setChoices({ staff: s.data.staff, actions: s.data.actions });
  }, [s.data]);

  return (
    <LogPage
      title={t("Staff log", "سجل الفريق")}
      id="ac"
      log={log}
      buttons="sm:col-span-2"
      choices={
        <>
          <div>
            <label htmlFor="ac-staff" className={logLabel}>{t("Team member", "العضو")}</label>
            <select id="ac-staff" className={field} value={draft.staff} onChange={(e) => setDraft({ ...draft, staff: e.target.value })}>
              <option value="">{t("Everyone", "الجميع")}</option>
              {choices?.staff.map((p) => <option key={p.id} value={p.id}>{p.name}{p.active ? "" : ` (${t("no access", "بلا دخول")})`}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="ac-action" className={logLabel}>{t("What", "ماذا")}</label>
            <select
              id="ac-action"
              className={field}
              value={draft.kind === "signin" ? "@signin" : draft.action}
              onChange={(e) => setDraft({ ...draft, kind: e.target.value === "@signin" ? "signin" : "", action: e.target.value === "@signin" ? "" : e.target.value })}
            >
              <option value="">{t("Everything", "كل شيء")}</option>
              <option value="@signin">{t("Sign-ins only", "تسجيلات الدخول فقط")}</option>
              {choices?.actions.map((a) => <option key={a} value={a}>{actionWords(t, a)}</option>)}
            </select>
          </div>
        </>
      }
      line={(r) => ({
        who: r.staffName ? <bdi>{r.staffName}</bdi> : <span className="font-normal text-muted">{t("Not signed in", "غير مسجّل")}</span>,
        what: <ActivityText row={r} />,
        more:
          r.shop || r.reason ? (
            <>
              {/* the store the line is about (the store itself, or its ticket, report, document or payment) */}
              {r.shop && <ShopLink id={r.shop.id}>{r.shop.name}</ShopLink>}
              {r.shop && r.reason && " · "}
              {r.reason && <span>{t("Reason: ", "السبب: ")}<bdi>{r.reason}</bdi></span>}
            </>
          ) : undefined,
      })}
    />
  );
}
