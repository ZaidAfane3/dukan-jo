"use client";

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { useMakeOnce } from "@/components/useSending";
import { sendChange } from "@/components/sendChange";
import { askConfirm, tell } from "@/components/diwan/dialogs";
import { AnnouncementsSkeleton, DailyLineSkeleton } from "@/components/diwan/skeletons";
import { arCount } from "@/components/arCount";
import { Accent, Empty, area, Badge, Btn, DataTable, SaveBtn, card, field, Loaded, LoadMore, PageHead, refusedWords, send, useApi, useFmt, useMore, useT, type ArForms, type Tone, chip } from "@/components/diwan/ui";
import { useSaveHold } from "@/components/saveHold";
import { useLeaveCheck } from "@/components/leaveGuard";
import { useAskUnsaved, useUnsaved } from "@/components/diwan/useUnsaved";
import { DeletedMeanwhile, saveFail, saveFailWords } from "@/components/diwan/saveFail";
import { useSaveState } from "@/components/StatefulButton";
import {
  AUDIENCE_JOINED, AUDIENCE_LANGS, AUDIENCE_ORDERS, AUDIENCE_STORES, EVERY_MERCHANT, MARKETING_PAUSE_DAYS, MERCHANT_CAMPAIGN_MAX,
  UNSUB_REASONS, UNSUB_REASON_WORDS, UNSUB_TEXT_MAX, type MerchantAudience, type UnsubReason, type UnsubText, type MerchantCampaignContent, type MerchantCampaignField, type MerchantCampaignProblem,
} from "@/components/merchantCampaignRules";
import { SITE_HOST } from "@/components/siteAddress";
import { BastahLogo } from "@/components/BastahLogo";
import { ChangedMeanwhile } from "@/components/diwan/ChangedMeanwhile";
import { wholePercent } from "@/components/storeNumbers";

/* Bastah's own email campaigns to merchants (server/merchantCampaigns.ts): written in English and in Arabic, and each
   merchant gets one email in one language only (his; Arabic when he never chose), for merchants picked by filters whose
   number is counted live, tried with a test to yourself (in the language the preview shows), then sent in the
   background with its progress here and a stop while it is sending. Ended ones stay under "Sent", where one can be
   copied into a new draft. A third tab shows the page the emails' "Stop" link opens: how many merchants paused or
   stopped these emails and why (counts only), and its message, which can be changed here. Numbers only: never a
   merchant's address. Every change is in the staff log.
   The lists are the redesign mock-up's table (V.mcampaigns, html:1334): «الحملة / المستلمون / فتح», the open rate from
   the emails' open picture (server/merchantCampaigns.ts "opens"; «—» while nothing is known, or for a campaign that
   doesn't count opens). The status, numbers and buttons of before sit in the campaign's cell and at the row's end. */

type Status = "draft" | "sending" | "sent" | "failed" | "stopped";
type Campaign = MerchantCampaignContent & {
  id: string; status: Status; audience: MerchantAudience; recipients: number; sent: number; failed: number; skipped: number;
  note: string | null; createdBy: string | null; startedBy: string | null; stoppedBy: string | null;
  createdAt: string; updatedAt: string; startedAt: string | null; finishedAt: string | null;
  /* opensCounted: its emails carry the open picture; opened: how many merchants opened it (counts only) */
  opensCounted: boolean; opened: number;
};
type Today = { used: number; max: number };
type NowData = { campaigns: Campaign[]; today: Today; emailOn: boolean };
type PastData = { rows: Campaign[]; page: number; pages: number; today: Today; emailOn: boolean };
type Reach = { count: number; off: number; paused: number };
type Was = MerchantCampaignContent & { audience: MerchantAudience };
/* was: the saved draft the form was filled from, sent with a save. n: which opening of the form this is (typing keeps it,
   another draft or a blank form gets a new one) */
type Form = Was & { id: string | null; was?: Was; n: number };
let opening = 0;
type View = "now" | "past" | "unsub";

const blank = (): Form => ({
  id: null, subjectEn: "", subjectAr: "", headingEn: "", headingAr: "", bodyEn: "", bodyAr: "",
  buttonLabelEn: "", buttonLabelAr: "", buttonUrl: "", audience: { ...EVERY_MERCHANT }, n: ++opening,
});
/* what a draft's form holds, as saved */
const wordsOf = (c: Campaign): Was => ({
  subjectEn: c.subjectEn, subjectAr: c.subjectAr, headingEn: c.headingEn, headingAr: c.headingAr, bodyEn: c.bodyEn,
  bodyAr: c.bodyAr, buttonLabelEn: c.buttonLabelEn, buttonLabelAr: c.buttonLabelAr, buttonUrl: c.buttonUrl, audience: { ...c.audience },
});
const formOf = (c: Campaign): Form => ({ id: c.id, ...wordsOf(c), was: wordsOf(c), n: ++opening });
const bodyOf = (f: Form) => {
  const { id: _id, was: _was, n: _n, ...rest } = f;
  return rest;
};

/* how many merchants an audience reaches now (a question, not a change: asked without send(), which tells the sidebar
   that something changed) */
async function countOf(audience: MerchantAudience): Promise<Reach | null> {
  const { ok, data: j } = await sendChange("/api/diwan/merchant-campaigns/count", "POST", { audience }, { fresh: true });
  return ok && j ? { count: Number(j.count) || 0, off: Number(j.off) || 0, paused: Number(j.paused) || 0 } : null;
}

const STATUS: Record<Status, { en: string; ar: string; tone: Tone }> = {
  draft: { en: "Draft", ar: "مسودة", tone: "grey" },
  sending: { en: "Sending", ar: "جارٍ الإرسال", tone: "blue" },
  sent: { en: "Sent", ar: "أُرسلت", tone: "green" },
  failed: { en: "Failed", ar: "فشلت", tone: "red" },
  stopped: { en: "Stopped", ar: "أُوقفت", tone: "amber" },
};
/* the Arabic is always after «إلى» or «نحو» */
const MERCHANTS: [readonly [string, string], ArForms] = [["merchant", "merchants"], { one: "تاجر واحد", two: "تاجرين", few: "تجار", many: "تاجرًا" }];

/** The words of each filter's choices, shared by the form and the lists */
function useAudienceWords() {
  const t = useT();
  return {
    stores: { all: t("All merchants", "كل التجار"), live: t("Live stores", "المتاجر المنشورة"), notLive: t("Not live yet", "غير منشورة بعد"), paused: t("Paused", "متوقفة مؤقتًا") },
    joined: { 0: t("Any time", "في أي وقت"), 7: t("Last 7 days", "آخر 7 أيام"), 30: t("Last 30 days", "آخر 30 يومًا"), 90: t("Last 90 days", "آخر 90 يومًا") } as Record<number, string>,
    orders: { any: t("Any", "الكل"), some: t("Has orders", "لديه طلبات"), none: t("No orders yet", "بلا طلبات بعد") },
    lang: { any: t("Any language", "أي لغة"), ar: t("Arabic", "العربية"), en: t("English", "الإنجليزية") },
  };
}

export default function MerchantCampaignsPage() {
  const t = useT();
  const f = useFmt();
  const [view, setView] = useState<View>("now");
  const s = useApi<NowData>("/api/diwan/merchant-campaigns?view=now");
  const past = useMore<PastData>(view === "past" ? "/api/diwan/merchant-campaigns?view=past" : null, (d, n) => (n < d.pages ? `page=${n + 1}` : null));
  const [form, setForm] = useState<Form | null>(null);
  const kept = useUnsaved(form, form?.n);
  const askUnsaved = useAskUnsaved();
  /* the campaign stays behind the other tabs; the unsubscribe page's message goes with its tab */
  const askUnsub = useAskUnsaved("unsub");
  const reloadBoth = () => {
    s.reload();
    past.reload();
  };

  /* a campaign sending moves on: its numbers are read again every few seconds while one is in the list */
  const sending = !!s.data?.campaigns.some((c) => c.status === "sending");
  useEffect(() => {
    if (!sending) return;
    const id = setInterval(() => s.reload(), 5_000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sending]);

  const edit = (c: Campaign) => {
    setForm(formOf(c));
    setView("now");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const copy = (c: Campaign) => {
    setForm({ ...formOf(c), id: null, was: undefined });
    setView("now");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const remove = async (c: Campaign) => {
    const yes = await askConfirm({
      title: t("Delete this draft?", "حذف هذه المسودة؟"),
      body: t("It was never sent. This can't be undone.", "لم تُرسل أبدًا. لا يمكن التراجع عن ذلك."),
      confirm: t("Delete", "حذف"),
      danger: true,
    });
    if (!yes) return;
    const go = async () => {
      const r = await send(`/api/diwan/merchant-campaigns/${c.id}`, "DELETE");
      if (r.ok || r.status === 404) setForm((cur) => (cur?.id === c.id ? null : cur));
      else await tell({ title: refusedWords(t, r) ?? t("It couldn't be deleted. Try again.", "تعذّر الحذف. حاول مجددًا.") });
      reloadBoth();
    };
    /* the editor closes with it: asked first when it holds words typed into this one */
    if (form?.id === c.id) askUnsaved(() => void go());
    else await go();
  };
  const stop = async (c: Campaign) => {
    const left = Math.max(0, c.recipients - c.sent - c.failed - c.skipped);
    const yes = await askConfirm({
      title: t("Stop this campaign?", "إيقاف هذه الحملة؟"),
      body: t(
        `About ${f.count(left, ...MERCHANTS)} who haven't got it yet never will. A batch already handed to the email service still arrives. This can't be undone.`,
        `لن تصل إلى نحو ${f.count(left, ...MERCHANTS)} لم تصلهم بعد. الدفعة التي سُلّمت لخدمة البريد ستصل. لا يمكن التراجع عن ذلك.`,
      ),
      confirm: t("Stop sending", "إيقاف الإرسال"),
      danger: true,
    });
    if (!yes) return;
    const r = await send(`/api/diwan/merchant-campaigns/${c.id}/stop`, "POST", {});
    if (!r.ok)
      await tell({ title: refusedWords(t, r) ?? (r.data?.result === "not-sending" ? t("It isn't sending any more: it already finished or was stopped.", "لم تعد قيد الإرسال: انتهت أو أُوقفت بالفعل.") : t("It couldn't be stopped. Try again.", "تعذّر الإيقاف. حاول مجددًا.")) });
    reloadBoth();
  };

  const tabs: [View, string][] = [
    ["now", t("Drafts and sending", "المسودات وقيد الإرسال")],
    ["past", t("Sent", "المُرسلة")],
    ["unsub", t("Unsubscribe page", "صفحة إيقاف الرسائل")],
  ];
  const today = s.data?.today;
  return (
    <div>
      <PageHead
        title={t("Campaigns to merchants", "حملات للتجار")}
        headline={
          <>
            {t("Emails ", "إيميلات ")}
            <Accent>{t("to our merchants", "لتجارنا")}</Accent>
          </>
        }
        sub={t("Counts only.", "أعداد فقط.")}
        actions={!form && <Btn onClick={() => (setForm(blank()), setView("now"))}>{t("New campaign", "حملة جديدة")}</Btn>}
      />
      {/* while the first load is on its way, the line's place in grey (DailyLineSkeleton), so the tabs don't move down */}
      {!today && s.loading && !s.error && <DailyLineSkeleton />}
      {today && (
        <p className="-mt-3 mb-5 text-sm text-muted">
          {t(`Started today: ${f.num(today.used)} of ${f.num(today.max)} a day.`, `بدأت اليوم: ${f.num(today.used)} من ${f.num(today.max)} في اليوم.`)}
          {s.data && !s.data.emailOn && <span className="ms-2 font-semibold text-red-600">{t("Email isn't set up on this server: campaigns can be saved, not sent.", "البريد غير مُعدّ على هذا الخادم: يمكن حفظ الحملات دون إرسالها.")}</span>}
        </p>
      )}

      <div role="tablist" aria-label={t("Which campaigns", "أي الحملات")} className="mb-4 flex flex-wrap gap-2">
        {tabs.map(([k, word]) => (
          <button key={k} type="button" role="tab" aria-selected={view === k} onClick={() => askUnsub(() => setView(k))}
            className={chip(view === k)}>
            {word}
          </button>
        ))}
      </div>

      {view === "unsub" ? (
        <UnsubPage />
      ) : view === "now" ? (
        <Loaded s={s} skeleton={<AnnouncementsSkeleton />}>
          {(d) => (
            <>
              {form && <Editor form={form} setForm={setForm} onDone={() => (setForm(null), reloadBoth())} onSaved={(f) => (kept(f), s.reload())} onGone={reloadBoth} />}
              {d.campaigns.length === 0 && !form ? (
                <Empty title={t("No drafts. Sent campaigns are under Sent.", "لا توجد مسودات. الحملات المُرسلة في «المُرسلة».")} />
              ) : (
                d.campaigns.length > 0 && (
                  <CampaignTable
                    rows={d.campaigns}
                    actions={(c) =>
                      c.status === "draft" ? (
                        <>
                          <Btn kind="ghost" className="dk-btn--sm" onClick={() => askUnsaved(() => edit(c))}>{t("Edit", "تعديل")}</Btn>
                          <Btn kind="danger" className="dk-btn--sm" onClick={() => void remove(c)}>{t("Delete", "حذف")}</Btn>
                        </>
                      ) : (
                        <Btn kind="danger" className="dk-btn--sm" onClick={() => void stop(c)}>{t("Stop sending", "إيقاف الإرسال")}</Btn>
                      )
                    }
                  />
                )
              )}
            </>
          )}
        </Loaded>
      ) : (
        <Loaded s={past} skeleton={<AnnouncementsSkeleton />}>
          {(d) => (
            <>
              {/* what went out is kept as it was: no editing, only copying it into a new draft */}
              {d.rows.length === 0 ? (
                <Empty title={t("No campaign was sent yet.", "لم تُرسل أي حملة بعد.")} />
              ) : (
                <CampaignTable rows={d.rows} actions={(c) => <Btn kind="ghost" className="dk-btn--sm" onClick={() => askUnsaved(() => copy(c))}>{t("Copy into a new draft", "نسخها إلى مسودة جديدة")}</Btn>} />
              )}
              <LoadMore s={past} />
            </>
          )}
        </Loaded>
      )}
    </div>
  );
}

/** The campaigns as the mock-up's table: «الحملة / المستلمون / فتح», then the row's buttons */
function CampaignTable({ rows, actions }: { rows: Campaign[]; actions: (c: Campaign) => React.ReactNode }) {
  const t = useT();
  const f = useFmt();
  return (
    <DataTable head={[t("Campaign", "الحملة"), t("Recipients", "المستلمون"), t("Opened", "فتح"), ""]}>
      {rows.map((c) => (
        <tr key={c.id}>
          <td className="px-5 py-3.5 align-top">
            <Summary c={c} />
          </td>
          <td className="whitespace-nowrap px-5 py-3.5 align-top tabular-nums">{c.status === "draft" ? "-" : f.num(c.recipients)}</td>
          <td className="whitespace-nowrap px-5 py-3.5 align-top tabular-nums">
            <OpenRate c={c} />
          </td>
          <td className="px-5 py-3.5 text-end align-top">
            <div className="flex flex-wrap justify-end gap-2">{actions(c)}</div>
          </td>
        </tr>
      ))}
    </DataTable>
  );
}

/** «فتح»: the share of the emails that went out that were opened («61%»), the count in the tooltip. «—» for a draft, for
    a campaign that doesn't count opens (started before, or with the setting off), and while none went out yet. */
function OpenRate({ c }: { c: Campaign }) {
  const t = useT();
  const f = useFmt();
  if (!c.opensCounted || c.sent === 0) return <span className="text-dk-muted">-</span>;
  const pct = Math.min(100, wholePercent(c.opened, c.sent));
  return <span title={t(`${f.num(c.opened)} of ${f.num(c.sent)} opened`, `فتحها ${f.num(c.opened)} من ${f.num(c.sent)}`)}>{f.num(pct)}%</span>;
}

/** One campaign in its row: its status, subject, who it was for and its numbers (with a progress bar while it is sending) */
function Summary({ c }: { c: Campaign }) {
  const t = useT();
  const f = useFmt();
  const w = useAudienceWords();
  const done = c.sent + c.failed + c.skipped;
  const pct = c.recipients ? Math.min(100, wholePercent(done, c.recipients)) : 0;
  const label =
    c.status === "stopped" && c.stoppedBy ? t(`Stopped by ${c.stoppedBy}`, `أوقفها ${c.stoppedBy}`) : c.status === "failed" && c.note === "no-sender" ? t("Failed: email not set up", "فشلت: البريد غير مُعدّ") : t(STATUS[c.status].en, STATUS[c.status].ar);
  const a = c.audience;
  const who = [w.stores[a.stores], a.joined ? t(`joined in the ${w.joined[a.joined].toLowerCase()}`, `انضموا خلال ${w.joined[a.joined]}`) : "", a.orders !== "any" ? w.orders[a.orders] : "", a.lang !== "any" ? w.lang[a.lang] : ""]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="min-w-0 max-w-[34rem]">
      <b dir="auto" className="block break-words font-semibold ltr:text-left rtl:text-right">{t(c.subjectEn || c.subjectAr, c.subjectAr || c.subjectEn) || t("(no subject yet)", "(بلا عنوان بعد)")}</b>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <Badge tone={STATUS[c.status].tone}>{label}</Badge>
        <span className="text-xs text-dk-muted">{who}</span>
      </div>
      <p className="mt-1.5 text-xs text-dk-muted">
        {c.startedAt
          ? `${t("Started", "بدأت")} ${f.dateTime(c.startedAt)}${c.startedBy ? ` · ${t("by", "بواسطة")} ${c.startedBy}` : ""}${c.finishedAt ? ` · ${t("finished", "انتهت")} ${f.dateTime(c.finishedAt)}` : ""}`
          : `${t("Saved", "حُفظت")} ${f.dateTime(c.updatedAt)}${c.createdBy ? ` · ${t("by", "بواسطة")} ${c.createdBy}` : ""}`}
      </p>
      {/* what became of the emails (an app extra): sent, failed, not sent */}
      {c.status !== "draft" && (
        <p className="mt-0.5 text-xs tabular-nums text-dk-muted">
          {t(`Sent ${f.num(c.sent)} · failed ${f.num(c.failed)} · not sent ${f.num(c.skipped)}`, `أُرسلت ${f.num(c.sent)} · فشلت ${f.num(c.failed)} · لم تُرسل ${f.num(c.skipped)}`)}
        </p>
      )}
      {c.status === "sending" && (
        <div className="mt-2.5 max-w-xs" aria-label={t("Progress", "التقدّم")}>
          <div className="h-2 overflow-hidden rounded-full bg-dk-soft">
            <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-1 text-xs text-dk-muted tabular-nums">{t(`${f.num(done)} of ${f.num(c.recipients)} done`, `${f.num(done)} من ${f.num(c.recipients)}`)}</p>
        </div>
      )}
    </div>
  );
}

/** The form: the texts in both languages, the button, who it is for (counted live), a preview, and its buttons */
function Editor({ form, setForm, onDone, onSaved, onGone }: { form: Form; setForm: Dispatch<SetStateAction<Form | null>>; onDone: () => void; onSaved: (kept: Form) => void; onGone: () => void }) {
  const t = useT();
  const f = useFmt();
  const w = useAudienceWords();
  const makeOnce = useMakeOnce(form.n);
  const going = useRef(false);
  const [busy, setBusy] = useState<"" | "save" | "test" | "send">("");
  useUnsaved(null, 0, busy !== "");
  const askUnsaved = useAskUnsaved();
  /* "Save draft" shows the draft reaching the server (StatefulButton.tsx): its "Saved" is the confirmation */
  const draftSave = useSaveState();
  /* nothing typed while it saves or goes is lost: the fields wait */
  const hold = useSaveHold<HTMLElement>(busy !== "");
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [look, setLook] = useState<"ar" | "en">("ar");
  const [reach, setReach] = useState<Reach | null>(null);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm({ ...form, [k]: v });
  const setAud = <K extends keyof MerchantAudience>(k: K, v: MerchantAudience[K]) => setForm({ ...form, audience: { ...form.audience, [k]: v } });
  /* a message about the form goes as soon as its words or filters change: it may be fixed now */
  const formKey = JSON.stringify(bodyOf(form));
  useEffect(() => (setErr(""), setNote("")), [formKey]);
  /* what another staff member saved since this draft was opened: said until it is loaded or saved again */
  const [newer, setNewer] = useState<Campaign | null>(null);
  /* the saved one was deleted while it was open here: the form goes on as a new one */
  const [gone, setGone] = useState(false);
  useEffect(() => (setNewer(null), setGone(false)), [form.n]);
  /* the opening (form.n) that a refused send filled with the newer draft: said until the next press or another draft */
  const [loaded, setLoaded] = useState(0);

  /* the live count, a moment after the filters change; an older answer never replaces a newer one */
  const asked = useRef(0);
  const audKey = JSON.stringify(form.audience);
  useEffect(() => {
    const n = ++asked.current;
    setReach(null);
    const id = window.setTimeout(async () => {
      const r = await countOf(form.audience);
      if (n === asked.current && r) setReach(r);
    }, 300);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audKey]);

  const NAMES: Record<MerchantCampaignField, string> = {
    subjectEn: t("The English subject", "العنوان بالإنجليزية"), subjectAr: t("The Arabic subject", "العنوان بالعربية"),
    headingEn: t("The English heading", "العنوان الداخلي بالإنجليزية"), headingAr: t("The Arabic heading", "العنوان الداخلي بالعربية"),
    bodyEn: t("The English message", "الرسالة بالإنجليزية"), bodyAr: t("The Arabic message", "الرسالة بالعربية"),
    buttonLabelEn: t("The English button words", "نص الزر بالإنجليزية"), buttonLabelAr: t("The Arabic button words", "نص الزر بالعربية"),
    buttonUrl: t("The button link", "رابط الزر"),
  };
  const problemWords = (list: MerchantCampaignProblem[]) =>
    list
      .map((p) =>
        p.why === "missing" ? t(`${NAMES[p.field]} is missing.`, `${NAMES[p.field]} ناقص.`)
        : p.why === "long" ? t(`${NAMES[p.field]} is too long.`, `${NAMES[p.field]} أطول من المسموح.`)
        : t(`The button link must be a page on ${SITE_HOST}, starting with https://`, `يجب أن يكون رابط الزر صفحة على ${SITE_HOST} ويبدأ بـ https://`),
      )
      .join(" ");
  const why = (r: { ok: boolean; status: number; data: any }, fallback: string) =>
    refusedWords(t, r) ??
    (r.data?.result === "invalid" && Array.isArray(r.data?.problems) ? problemWords(r.data.problems) : null) ??
    (r.data?.result === "not-draft" ? t("This campaign was already sent, so it can't change.", "أُرسلت هذه الحملة بالفعل، فلا يمكن تعديلها.") : null) ??
    (r.data?.result === "too-many-drafts" ? t("There are too many drafts. Delete some first.", "المسودات كثيرة. احذف بعضها أولًا.") : null) ??
    (r.data?.result === "daily-limit" ? t(`${r.data.max} campaigns were started today already. Try again tomorrow.`, `بدأت ${arCount(Number(r.data.max), { one: "حملة واحدة", two: "حملتان", few: "حملات", many: "حملة" })} اليوم بالفعل. حاول غدًا.`) : null) ??
    (r.data?.result === "no-recipients" ? t("No merchant matches these filters.", "لا يوجد تاجر يطابق هذه الفلاتر.") : null) ??
    (r.data?.result === "no-sender" ? t("Email isn't set up on this server.", "البريد غير مُعدّ على هذا الخادم.") : null) ??
    (r.data?.result === "slow-down" ? t("Too many tests for now. Try again later.", "تجارب كثيرة الآن. حاول لاحقًا.") : null) ??
    fallback;

  /* saves the draft (a new one is made once, useMakeOnce); the draft as saved, or null when it wasn't */
  const save = async (): Promise<Campaign | null> => {
    const body = bodyOf(form);
    const change = (id: string, was: Was | undefined) => send(`/api/diwan/merchant-campaigns/${id}`, "PUT", { ...body, was });
    const r = form.id ? await change(form.id, form.was) : await makeOnce("/api/diwan/merchant-campaigns", body, send, (made) => change(made.campaign.id, wordsOf(made.campaign)));
    if (!r.ok) {
      if (r.data?.result === "changed" && r.data.campaign) setNewer(r.data.campaign);
      else if (r.status === 404 && form.id) {
        setGone(true);
        setForm((cur) => (cur && cur.n === form.n ? { ...cur, id: null, was: undefined } : cur));
        onGone();
      } else setErr(why(r, saveFailWords(t, saveFail(r))));
      return null;
    }
    const c: Campaign = r.data.campaign;
    /* onto the form as it is now: words typed since the press stay; another draft opened since is left alone */
    setForm((cur) => (cur && cur.n === form.n ? { ...cur, id: c.id, was: wordsOf(c) } : cur));
    onSaved({ ...form, id: c.id, was: wordsOf(c) });
    return c;
  };

  const run = async (what: "save" | "test" | "send", fn: () => Promise<void>) => {
    if (going.current) return;
    going.current = true;
    setBusy(what);
    setErr("");
    setNote("");
    setNewer(null);
    setGone(false);
    setLoaded(0);
    try {
      await fn();
    } finally {
      going.current = false;
      setBusy("");
    }
  };

  const saveOnly = () => run("save", async () => {
    draftSave.start();
    draftSave.finish(!!(await save()));
  });
  const test = () => run("test", async () => {
    /* one email in one language: the one the preview shows */
    const r = await send("/api/diwan/merchant-campaigns/test", "POST", { ...bodyOf(form), lang: look });
    if (r.ok) setNote(look === "ar" ? t(`A test in Arabic went to ${r.data?.to}.`, `أُرسلت تجربة بالعربية إلى ${r.data?.to}.`) : t(`A test in English went to ${r.data?.to}.`, `أُرسلت تجربة بالإنجليزية إلى ${r.data?.to}.`));
    else setErr(why(r, t("The test couldn't be sent. Try again.", "تعذّر إرسال التجربة. حاول مجددًا.")));
  });
  const sendNow = () => run("send", async () => {
    const draft = await save();
    if (!draft) return;
    const c = await countOf(draft.audience);
    if (!c) return setErr(t("The merchants couldn't be counted. Try again.", "تعذّر عدّ التجار. حاول مجددًا."));
    const n = c.count;
    if (!n) return setErr(t("No merchant matches these filters.", "لا يوجد تاجر يطابق هذه الفلاتر."));
    const yes = await askConfirm({
      title: t(`Send to ${f.count(n, ...MERCHANTS)}?`, `إرسالها إلى ${f.count(n, ...MERCHANTS)}؟`),
      body: t(
        "Each gets it in their own language. It goes out in the background, a batch at a time, and can't be changed once it starts. You can stop it while it is sending.",
        "يستلمها كلٌّ بلغته. تُرسل في الخلفية على دفعات، ولا يمكن تعديلها بعد أن تبدأ. يمكنك إيقافها أثناء الإرسال.",
      ),
      confirm: t("Send now", "أرسل الآن"),
    });
    if (!yes) return;
    const r = await send(`/api/diwan/merchant-campaigns/${draft.id}/send`, "POST", { was: wordsOf(draft) });
    if (r.ok) return onDone();
    /* saved by another staff member since the question was asked: nothing went out, and the form takes the draft as it is
       now, so what is sent next is what is seen */
    if (r.data?.result === "changed" && r.data.campaign) {
      const now = formOf(r.data.campaign);
      setForm(now);
      setLoaded(now.n);
      return onSaved(now);
    }
    setErr(why(r, t("It couldn't be sent. Try again.", "تعذّر الإرسال. حاول مجددًا.")));
  });

  const label = "mb-1 block text-sm font-semibold";
  const M = MERCHANT_CAMPAIGN_MAX;
  const chips = <T extends string | number>(name: string, list: readonly T[], value: T, words: Record<string, string>, on: (v: T) => void) => (
    <fieldset>
      <legend className={label}>{name}</legend>
      <div className="flex flex-wrap gap-2">
        {list.map((x) => (
          <button key={String(x)} type="button" aria-pressed={value === x} onClick={() => on(x)}
            className={chip(value === x)}>
            {words[String(x)]}
          </button>
        ))}
      </div>
    </fieldset>
  );
  const side = (l: "en" | "ar") => {
    const ar = l === "ar";
    const k = (base: "subject" | "heading" | "body" | "buttonLabel") => `${base}${ar ? "Ar" : "En"}` as keyof MerchantCampaignContent;
    return (
      <div dir={ar ? "rtl" : "ltr"} lang={l} onFocus={() => setLook(l)}>
        <label className={label} htmlFor={`s${l}`}>{ar ? "عنوان الرسالة (بالعربية) *" : "Subject (English) *"}</label>
        <input id={`s${l}`} className={field} maxLength={M.subject} value={form[k("subject")]} onChange={(e) => set(k("subject"), e.target.value)} />
        <label className={`${label} mt-3`} htmlFor={`h${l}`}>{ar ? "عنوان داخل الرسالة (اختياري)" : "Heading inside the email (optional)"}</label>
        <input id={`h${l}`} className={field} maxLength={M.heading} value={form[k("heading")]} onChange={(e) => set(k("heading"), e.target.value)} />
        <label className={`${label} mt-3`} htmlFor={`b${l}`}>{ar ? "الرسالة (بالعربية) *" : "Message (English) *"}</label>
        <textarea id={`b${l}`} className={area} rows={7} maxLength={M.body} value={form[k("body")]} onChange={(e) => set(k("body"), e.target.value)} />
        <label className={`${label} mt-3`} htmlFor={`l${l}`}>{ar ? "نص الزر (اختياري)" : "Button words (optional)"}</label>
        <input id={`l${l}`} className={field} maxLength={M.buttonLabel} value={form[k("buttonLabel")]} onChange={(e) => set(k("buttonLabel"), e.target.value)} />
      </div>
    );
  };

  /* the preview: the email's card in one language, as Bastah's emails look */
  const P = look === "ar";
  const pv = { subject: P ? form.subjectAr : form.subjectEn, heading: P ? form.headingAr : form.headingEn, body: P ? form.bodyAr : form.bodyEn, button: P ? form.buttonLabelAr : form.buttonLabelEn };
  return (
    <section ref={hold} className={`${card} mb-6`}>
      <h2 className="mb-4 text-lg font-bold">{form.id ? t("Edit draft", "تعديل المسودة") : t("New campaign", "حملة جديدة")}</h2>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="min-w-0 space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            {side("en")}
            {side("ar")}
          </div>
          <div dir="ltr">
            <label className={label} htmlFor="burl">{t("Button link (optional)", "رابط الزر (اختياري)")}</label>
            <input id="burl" className={field} maxLength={M.buttonUrl} placeholder={`https://${SITE_HOST}/…`} value={form.buttonUrl} onChange={(e) => set("buttonUrl", e.target.value)} />
            <p className="mt-1 text-xs text-muted">{t(`A page on Bastah's own address (${SITE_HOST}). The button shows only with its words in both languages.`, `صفحة على عنوان بسطة نفسه (${SITE_HOST}). يظهر الزر فقط مع نصه باللغتين.`)}</p>
          </div>

          <div className="space-y-3 rounded-xl border border-fg/10 p-4">
            <p className="font-semibold">{t("Who gets it", "من تصله")}</p>
            {chips(t("Stores", "المتاجر"), AUDIENCE_STORES, form.audience.stores, w.stores, (v) => setAud("stores", v))}
            {chips(t("Signed up", "التسجيل"), AUDIENCE_JOINED, form.audience.joined, w.joined, (v) => setAud("joined", v))}
            {chips(t("Orders", "الطلبات"), AUDIENCE_ORDERS, form.audience.orders, w.orders, (v) => setAud("orders", v))}
            {chips(t("Language", "اللغة"), AUDIENCE_LANGS, form.audience.lang, w.lang, (v) => setAud("lang", v))}
            <p className="text-sm" aria-live="polite">
              {reach == null ? (
                <span className="text-muted">{t("Counting…", "جارٍ العدّ…")}</span>
              ) : (
                <>
                  <span className="font-bold">{t(`Reaches ${f.count(reach.count, ...MERCHANTS)} now.`, `تصل الآن إلى ${f.count(reach.count, ...MERCHANTS)}.`)}</span>{" "}
                  <span className="text-muted">
                    {t(
                      `Never included: suspended stores, the ${f.count(reach.off, ...MERCHANTS)} who stopped these emails and the ${f.count(reach.paused, ...MERCHANTS)} who paused them. Merchants who never chose a language get the Arabic version and are only in "Any language".`,
                      `لا تصل أبدًا إلى المتاجر الموقوفة، ولا إلى من أوقف هذه الرسائل (${f.count(reach.off, ...MERCHANTS)})، ولا إلى من أوقفها مؤقتًا (${f.count(reach.paused, ...MERCHANTS)}). من لم يختر لغة تصله النسخة العربية ويُحسب فقط في «أي لغة».`,
                    )}
                  </span>
                </>
              )}
            </p>
          </div>

          {err && <p role="alert" className="text-sm font-semibold text-red-600">{err}</p>}
          {gone && <DeletedMeanwhile />}
          {newer && <p><ChangedMeanwhile onLoad={() => setForm(formOf(newer))} /></p>}
          {loaded === form.n && (
            <p role="alert" className="text-sm font-semibold text-red-600">
              {t("Another staff member changed this draft, so nothing was sent. It's shown here as it is now: check it, then send it.", "غيّر أحد أعضاء الفريق هذه المسودة، فلم يُرسل شيء. تظهر هنا كما هي الآن: راجعها ثم أرسلها.")}
            </p>
          )}
          {note && <p role="status" className="text-sm font-semibold text-success">{note}</p>}
          <div className="flex flex-wrap gap-2">
            <Btn type="button" disabled={!!busy} onClick={() => void sendNow()}>{busy === "send" ? t("Sending…", "جارٍ الإرسال…") : t("Send…", "إرسال…")}</Btn>
            <SaveBtn kind="ghost" type="button" state={draftSave.state} disabled={!!busy && busy !== "save"} onClick={() => void saveOnly()}>{t("Save draft", "حفظ المسودة")}</SaveBtn>
            <Btn kind="ghost" type="button" disabled={!!busy} onClick={() => void test()}>{busy === "test" ? t("Sending the test…", "جارٍ إرسال التجربة…") : look === "ar" ? t("Send me a test in Arabic", "أرسل إليّ تجربة بالعربية") : t("Send me a test in English", "أرسل إليّ تجربة بالإنجليزية")}</Btn>
            <Btn kind="ghost" type="button" disabled={!!busy} onClick={() => askUnsaved(() => setForm(null))}>{t("Close", "إغلاق")}</Btn>
          </div>
        </div>

        <div className="min-w-0 xl:sticky xl:top-20 xl:self-start">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-sm font-semibold">{t("Preview", "معاينة")}</p>
            <div className="flex gap-1">
              {(["ar", "en"] as const).map((l) => (
                <button key={l} type="button" aria-pressed={look === l} onClick={() => setLook(l)} className={`rounded-full px-3 py-1 text-xs font-semibold ${look === l ? "bg-ink text-onink" : "ring-1 ring-fg/15"}`}>
                  {l === "ar" ? "العربية" : "English"}
                </button>
              ))}
            </div>
          </div>
          <div dir={P ? "rtl" : "ltr"} lang={look} className="rounded-2xl bg-page p-4 text-fg">
            <p className="mb-1 truncate text-xs text-muted">{pv.subject || (P ? "عنوان الرسالة" : "Subject")}</p>
            {/* the email's header: Bastah's full logo, as server/emailLayout.ts draws it (101×56) */}
            <div className="mb-3">
              <BastahLogo height={56} />
            </div>
            <div className="rounded-xl border border-silver bg-white p-4">
              {pv.heading && <p className="mb-3 text-base font-bold">{pv.heading}</p>}
              <p className="whitespace-pre-line break-words text-sm leading-relaxed">{pv.body || (P ? "نص الرسالة هنا" : "Your message here")}</p>
              {pv.button && form.buttonUrl && <span className="mt-3 inline-block rounded-lg bg-ink px-4 py-2 text-sm font-bold text-onink">{pv.button}</span>}
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-muted">
              {P ? "وصلتك هذه الرسالة لأن لديك متجرًا على بسطة. لا يُستقبل الرد عليها." : "You got this email because you have a store on Bastah. Replies to it aren't read."}{" "}
              <u>{P ? "إيقاف رسائل بسطة التسويقية" : "Stop Bastah's marketing emails"}</u>
            </p>
          </div>
          <p className="mt-2 text-xs text-muted">{t("Each merchant gets one email in one language: his own, or Arabic if he never chose. Both versions are needed to send. The test goes in the language shown here.", "يستلم كل تاجر رسالة واحدة بلغة واحدة: لغته، أو العربية إن لم يختر. النسختان مطلوبتان للإرسال. تُرسل التجربة باللغة المعروضة هنا.")}</p>
        </div>
      </div>
    </section>
  );
}

type UnsubData = { text: UnsubText; defaults: UnsubText; stats: { off: number; paused: number; reasons: Record<UnsubReason | "none", number> } };

/** The page the emails' "Stop Bastah's marketing emails" link opens (app/unsubscribe/bastah): how many merchants have
    these emails stopped or paused now and why (counts only, never who), and its message in both languages, which
    can be changed here (an empty one goes back to the default; the change is in the staff log) */
function UnsubPage() {
  const t = useT();
  const f = useFmt();
  const s = useApi<UnsubData>("/api/diwan/merchant-campaigns/unsub-page");
  const [text, setText] = useState<UnsubText | null>(null);
  /* the saved message the boxes were filled from, and a newer one another staff member saved meanwhile */
  const [was, setWas] = useState<UnsubText | null>(null);
  const [newer, setNewer] = useState<UnsubText | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; words: string } | null>(null);
  /* Save shows the message reaching the server (StatefulButton.tsx): its "Saved" is the confirmation; the line above it
     says why when it was not kept */
  const saving = useSaveState();
  /* the boxes then show what the server kept: nothing is typed meanwhile */
  const hold = useSaveHold<HTMLElement>(saving.state === "loading");
  useLeaveCheck(() => !!text && !!was && JSON.stringify(text) !== JSON.stringify(was), busy, "unsub");
  useEffect(() => {
    if (s.data && !text) {
      setText(s.data.text);
      setWas(s.data.text);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.data]);

  const save = async () => {
    if (!text || busy) return;
    setBusy(true);
    saving.start();
    setMsg(null);
    setNewer(null);
    try {
      const r = await send("/api/diwan/merchant-campaigns/unsub-page", "PUT", { ...text, was });
      saving.finish(r.ok);
      if (r.ok) {
        setText(r.data.text);
        setWas(r.data.text);
        s.reload();
      } else if (r.status === 409 && r.data?.result === "changed") setNewer(r.data.text);
      else
        setMsg({
          ok: false,
          words: refusedWords(t, r) ?? (r.data?.result === "too-long" ? t(`Each language can be up to ${f.num(UNSUB_TEXT_MAX)} characters.`, `الحد ${f.num(UNSUB_TEXT_MAX)} حرف لكل لغة.`) : saveFailWords(t, saveFail(r))),
        });
    } finally {
      setBusy(false);
    }
  };

  const label = "mb-1 block text-sm font-semibold";
  return (
    <Loaded s={s} skeleton={<AnnouncementsSkeleton />}>
      {(d) => (
        <div className="space-y-4">
          <section className={card}>
            <h2 className="font-bold">{t("Who stopped these emails", "من أوقف هذه الرسائل")}</h2>
            <p className="mt-1 text-sm text-muted">
              {t(
                `Merchants stop Bastah's marketing emails in one click (the link in the email or their mail app's own "Unsubscribe"). Pauses for ${MARKETING_PAUSE_DAYS} days made before still count until they end. Counts only, never who.`,
                `يوقف التاجر رسائل بسطة التسويقية بنقرة واحدة (الرابط في الرسالة أو زر «إلغاء الاشتراك» في تطبيق البريد). الإيقاف المؤقت لمدة ${MARKETING_PAUSE_DAYS} يومًا الذي سبق يبقى محسوبًا حتى ينتهي. أعداد فقط، دون معرفة من هم.`,
              )}
            </p>
            <dl className="mt-4 grid grid-cols-2 gap-3 sm:max-w-sm">
              {[
                [t("Stopped", "أوقفوها نهائيًا"), d.stats.off],
                [t("Paused now", "أوقفوها مؤقتًا"), d.stats.paused],
              ].map(([k, v]) => (
                <div key={String(k)} className="rounded-xl border border-fg/10 p-3">
                  <dt className="text-xs text-muted">{k}</dt>
                  <dd className="text-xl font-bold tabular-nums">{f.num(v as number)}</dd>
                </div>
              ))}
            </dl>
            <h3 className="mt-5 text-sm font-semibold">{t("Why (as they picked it)", "السبب (كما اختاروه)")}</h3>
            <ul className="mt-2 max-w-sm divide-y divide-fg/10 text-sm">
              {[...UNSUB_REASONS, "none" as const].map((r) => (
                <li key={r} className="flex justify-between gap-3 py-1.5">
                  <span>{r === "none" ? t("No reason given", "بلا سبب") : t(UNSUB_REASON_WORDS[r].en, UNSUB_REASON_WORDS[r].ar)}</span>
                  <span className="font-semibold tabular-nums">{f.num(d.stats.reasons[r] ?? 0)}</span>
                </li>
              ))}
            </ul>
          </section>

          <section ref={hold} className={card}>
            <h2 className="font-bold">{t("The page's message", "رسالة الصفحة")}</h2>
            <p className="mt-1 text-sm text-muted">
              {t(
                "Shown under «You're unsubscribed», above the Undo button. Leave one empty to use the default.",
                "تظهر تحت «تم إلغاء اشتراكك»، فوق زر «تراجع». اتركها فارغة لاستخدام النص الافتراضي.",
              )}
            </p>
            {text && (
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {(["en", "ar"] as const).map((l) => (
                  <div key={l} dir={l === "ar" ? "rtl" : "ltr"} lang={l}>
                    <label className={label} htmlFor={`unsub-${l}`}>{l === "ar" ? "الرسالة (بالعربية)" : "Message (English)"}</label>
                    <textarea id={`unsub-${l}`} className={area} rows={6} maxLength={UNSUB_TEXT_MAX} value={text[l]} onChange={(e) => (setText({ ...text, [l]: e.target.value }), setMsg(null))} />
                    <button type="button" className="mt-1 text-xs font-semibold text-muted underline hover:text-fg" onClick={() => (setText({ ...text, [l]: d.defaults[l] }), setMsg(null))}>
                      {l === "ar" ? "استخدام النص الافتراضي" : "Use the default"}
                    </button>
                  </div>
                ))}
              </div>
            )}
            {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-3 text-sm font-semibold ${msg.ok ? "text-success" : "text-red-600"}`}>{msg.words}</p>}
            {newer && (
              <p className="mt-3">
                <ChangedMeanwhile
                  onLoad={() => {
                    setText(newer);
                    setWas(newer);
                    setNewer(null);
                    s.reload();
                  }}
                />
              </p>
            )}
            <div className="mt-4">
              <SaveBtn type="button" state={saving.state} disabled={!text} onClick={() => void save()}>{t("Save the message", "حفظ الرسالة")}</SaveBtn>
            </div>
          </section>
        </div>
      )}
    </Loaded>
  );
}
