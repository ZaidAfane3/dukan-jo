"use client";

import { usePrefs } from "@/components/Prefs";
import { LOG_DAYS, logLabel, LogPage, useLog } from "@/components/diwan/LogPage";
import { MerchantLineText, merchantActionWords, type MerchantLine } from "@/components/diwan/merchantLogWords";
import { ShopLink } from "@/components/diwan/shopBits";
import { field, useT } from "@/components/diwan/ui";
import { oneOf, shaped } from "@/components/diwan/useListState";

/* The merchant log: what merchants did with their accounts and stores (signing up and in, their password, email,
   mobile and 2-step, their setup steps, going live, their store's name, link, theme and delivery), newest first. Never
   their products, orders or customers. It is only added to, so this page only reads it; "Load more" adds older lines. */

type Data = { rows: MerchantLine[]; next: string | null; actions: string[]; shopName: string | null };
const LIST = { kind: oneOf(["", "account", "store"]), action: shaped(/^[\w.:-]{1,80}$/), ...LOG_DAYS };

export default function MerchantLogPage() {
  const t = useT();
  const { lang } = usePrefs();
  const log = useLog<Data, "kind" | "action">("/api/diwan/merchant-log", LIST);
  const { s, draft, setDraft } = log;
  const actions = s.data?.actions ?? [];

  return (
    <LogPage
      title={t("Merchant log", "سجل التجار")}
      id="ml"
      log={log}
      choices={
        <div>
          <label htmlFor="ml-action" className={logLabel}>{t("What", "ماذا")}</label>
          <select
            id="ml-action"
            className={field}
            value={draft.kind ? `@${draft.kind}` : draft.action}
            onChange={(e) => {
              const v = e.target.value;
              setDraft({ ...draft, kind: v.startsWith("@") ? v.slice(1) : "", action: v.startsWith("@") ? "" : v });
            }}
          >
            <option value="">{t("Everything", "كل شيء")}</option>
            <option value="@account">{t("Account only", "الحساب فقط")}</option>
            <option value="@store">{t("Store only", "المتجر فقط")}</option>
            {actions.map((a) => (
              <option key={a} value={a}>
                {merchantActionWords(t, a)}
              </option>
            ))}
          </select>
        </div>
      }
      line={(r) => ({
        who: r.shop ? <ShopLink id={r.shop.id}><bdi>{r.shop.name || t("Unnamed store", "متجر بلا اسم")}</bdi></ShopLink> : undefined,
        what: <MerchantLineText row={r} t={t} lang={lang} />,
      })}
    />
  );
}
