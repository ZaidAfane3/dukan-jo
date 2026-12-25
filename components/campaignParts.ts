import type { CampaignAudience, CampaignChannel, CampaignContent, UnsubReason } from "./campaignRules";
import type { Lang } from "./content";
import { countNum } from "./arCount";
import { merchantCall } from "./merchantApi";
import { whyRefused } from "./whyRefused";
import { dateText } from "./jordanTime";
import type { Copy, Status } from "./campaignsWords";

/* What the campaigns' page (Campaigns.tsx) and its form (CampaignForm.tsx) share */

export type Row = {
  id: string;
  channel: CampaignChannel;
  status: Status;
  subject: string;
  preview: string;
  audience: CampaignAudience;
  recipients: number;
  sent: number;
  failed: number;
  skipped: number;
  /* readers who opened it and who pressed its button, each counted once (null: it carries no counting: started before
     the counting, by SMS / WhatsApp, or while Diwan's campaign_tracking was off) */
  opened: number | null;
  clicked: number | null;
  note: string | null;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
};
export type Full = Row & Omit<CampaignContent, "channel">;
/* unsubscribed: for good; paused: now, until their pause ends; reasons: how many of those unsubscribed now gave each
   (an Undo takes its reason away). Counts only. */
export type Stats = { total: number; drafts: number; sent: number; lastAt: string | null; unsubscribed: number; paused: number; reasons: Record<UnsubReason, number> };
/* month: his plan's campaign emails this calendar month and what went of them (server/campaigns.ts); null: none in it.
   tracking: Diwan's campaign_tracking; off, the page shows no Opened / Clicked. gapDays: a store sends one campaign in
   this many days (Diwan's campaign_limits); nextAt: when the next may go, null: now */
export type Info = { stats: Stats; gapDays: number; nextAt: string | null; emailOn: boolean; mobileOn: boolean; tracking: boolean; slug: string; month: { limit: number; used: number } | null };
export const btn = "inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";

export const dateOf = (iso: string, lang: Lang) =>
  dateText(iso, lang, "stamp");

/* one call to the campaigns' routes (merchantApi.ts), a campaign to many customers given a little longer to answer */
export const call = (path: string, method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", body?: unknown, signal?: AbortSignal) => merchantCall(path, method, body, { wait: 20_000, signal });
/* a campaign that would go over his plan's emails of the month: refused whole, with the numbers */
const planLimitText = (lang: Lang, asked: number, left: number, limit: number) =>
  lang === "ar"
    ? `عدد رسائل هذه الحملة ${countNum(asked)}، وبقي لك ${countNum(left)} من ${countNum(limit)} هذا الشهر. قلّل العملاء، أو انتظر الشهر القادم، أو اطلب الترقية. مسودتك محفوظة.`
    : `This campaign would send ${countNum(asked)} emails and you have ${countNum(left)} of ${countNum(limit)} left this month. Pick fewer customers, wait for next month or ask to upgrade. Your draft is saved.`;
export const whyOf = (c: Copy, lang: Lang, r: { status: number; data: Record<string, any> } | null) =>
  !r ? c.why.offline
  : r.data.result === "too-soon" ? c.tooSoon(Number(r.data.gapDays) || 1, dateOf(String(r.data.nextAt), lang))
  : r.data.result === "plan-limit" ? planLimitText(lang, Number(r.data.asked) || 0, Number(r.data.left) || 0, Number(r.data.limit) || 0)
  : c.why[String(r.data.result)] ?? (whyRefused(lang, r) || c.why.error);
