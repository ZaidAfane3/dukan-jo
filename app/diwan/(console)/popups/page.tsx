"use client";

import { useEffect, useState } from "react";
import { AudiencePicker, audienceBody, audienceForm, blankAudience, useAudienceText, type Audience, type AudienceForm, type ShopNames } from "@/components/diwan/AudiencePicker";
import { ChangedMeanwhile } from "@/components/diwan/ChangedMeanwhile";
import { HomeSketch, MockDashboard, PageSketch, PreviewPanel, type Look } from "@/components/diwan/MerchantPreview";
import { THEME_CATALOG } from "@/components/diwan/themeCatalog";
import { RunTabs, StartAgain, type RunView } from "@/components/diwan/pastRuns";
import { Accent, Empty, area, Badge, Btn, SaveBtn, card, field, Loaded, LoadMore, PageHead, reachOf, SavedNote, send, useApi, useCreateOnce, useFmt, useJustSaved, useMore, useStaff, useT, type Tone } from "@/components/diwan/ui";
import { useSaveHold } from "@/components/saveHold";
import { useSaveState } from "@/components/StatefulButton";
import { PopupsSkeleton } from "@/components/diwan/skeletons";
import { DeletedMeanwhile, saveFail, saveFailWords } from "@/components/diwan/saveFail";
import { useAskUnsaved, useUnsaved } from "@/components/diwan/useUnsaved";
import { content } from "@/components/content";
import { latin } from "@/components/digits";
import { menuEntries } from "@/components/DashboardBar";
import { POPUP_IMAGE_MAX, POPUP_NEXT, type PopupStatus } from "@/components/popupRules";
import {
  biOf, isBiKind, POPUP_TEMPLATE_RULES, TEMPLATE_IDS, templateRule,
  type BiList, type PopupPlacement, type SlotDef, type SlotValues, type TemplateId,
} from "@/components/popupTemplateRules";
import { PopupTemplate, popupPicture } from "@/components/popupTemplates";
import { checkImage, cutText, uploadProblemFor } from "@/components/safe";
import { PictureDrop } from "@/components/FileDrop";
import { pictureWaitWords } from "@/components/designer/image";
import type { ListingRow } from "@/components/themeListing";
import { useCatalog } from "@/components/catalog";
import { wholePercent } from "@/components/storeNumbers";

/* Pop-ups to merchants, in Diwan's marketing pages: one of the coded templates (components/popupTemplateRules.ts) with
   its slots filled in, shown in the middle of the merchant's dashboard: on the home page or on any merchant page. Made
   as a draft with a live preview of the dashboard, then released: each store it is for sees it once, between its start
   and end. "Seen" and "pressed" count the stores. Ended ones, and ones whose end passed, are kept under "Past" with their
   numbers, and can be started again. Every change is in the activity log. */

type Shown = "draft" | "scheduled" | "showing" | "expired" | "ended";
type Row = {
  id: string; template: TemplateId; slots: SlotValues; placement: PopupPlacement; titleEn: string; titleAr: string;
  status: PopupStatus; shown: Shown; audience: Audience; priority: number;
  startsAt: string; endsAt: string | null; createdAt: string; updatedAt: string; by: string | null;
  /* reach is null only for a row just saved, until the server has counted it */
  reach: number | null; seen: number; clicked: number;
  /* when it stopped showing, and who pressed "End now" (when known) */
  stoppedAt: string | null; endedBy: string | null;
};
type Data = { popups: Row[]; shops: ShopNames };
type PastData = { rows: Row[]; shops: ShopNames; page: number; pages: number };
/** What the form sends */
type Body = { template: TemplateId; slots: SlotValues; placement: PopupPlacement; audience: Audience; startsAt: string | null; endsAt: string | null; priority: number };
type Form = {
  id: string | null; template: TemplateId; slots: SlotValues; placement: PopupPlacement;
  audience: AudienceForm; startsAt: string; endsAt: string; priority: string;
  /* the pop-up as it was when the form was filled from it, sent with the save (null: a new one) */
  was: Body | null;
};
const wordsOf = (r: Row): Body => ({ template: r.template, slots: r.slots, placement: r.placement, audience: r.audience, startsAt: r.startsAt, endsAt: r.endsAt, priority: r.priority });

const toLocal = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const blank = (): Form => ({
  id: null, template: "card", slots: { ...POPUP_TEMPLATE_RULES.card.start }, placement: "home",
  audience: blankAudience(), startsAt: toLocal(new Date().toISOString()), endsAt: "", priority: "0", was: null,
});
const SHOWN_TONE: Record<Shown, Tone> = { draft: "grey", scheduled: "blue", showing: "green", expired: "amber", ended: "grey" };

/** The picture a pop-up shows in the list: its own, else its theme's */
const pictureOf = (r: { slots: SlotValues }) => popupPicture(r.slots);

export default function PopupsPage() {
  /* the theme store's list, so a theme gift made with a theme designed in Diwan shows its picture here as merchants see it */
  useCatalog();
  const t = useT();
  const s = useApi<Data>("/api/diwan/popups");
  const [view, setView] = useState<RunView>("now");
  /* the past grows over time, so it comes 20 at a time, and only once its tab is opened */
  const past = useMore<PastData>(view === "past" ? "/api/diwan/popups?view=past" : null, (d, n) => (n < d.pages ? `page=${n + 1}` : null));
  /* each batch of the past brings the names of the shops chosen in its own pop-ups: kept together */
  const [pastShops, setPastShops] = useState<ShopNames>({});
  useEffect(() => {
    if (past.data) setPastShops((m) => ({ ...m, ...past.data!.shops }));
  }, [past.data]);
  const [form, setForm] = useState<Form | null>(null);
  /* one more each time a pop-up is opened to edit: a new editor, so a picture still being read never lands in the next one */
  const [opened, setOpened] = useState(0);
  useUnsaved(form, opened);
  const askUnsaved = useAskUnsaved();
  const staff = useStaff();
  const js = useJustSaved<Data, Row>(s.data);
  const reloadBoth = () => {
    s.reload();
    past.reload();
  };

  /* the saved pop-up as the list will show it (the server's copy replaces it when the list has loaded again) */
  const saved = (d: Data, id: string | null, b: Body, answered: Row | null) => {
    const wasEdit = !!form?.id;
    setForm(null);
    reloadBoth();
    if (!id) return;
    const prev = d.popups.find((x) => x.id === id);
    const now = new Date();
    const startsAt = b.startsAt ?? now.toISOString();
    const status: PopupStatus = prev?.status ?? "draft";
    /* as the list's own query works it out */
    const shown: Shown = status !== "live" ? status : new Date(startsAt) > now ? "scheduled" : b.endsAt && new Date(b.endsAt) <= now ? "expired" : "showing";
    const title = biOf(b.slots, templateRule(b.template).title);
    const built: Row = {
      id, template: b.template, slots: b.slots, placement: b.placement, titleEn: title.en.trim(), titleAr: title.ar.trim(),
      status, shown, audience: b.audience, priority: b.priority, startsAt, endsAt: b.endsAt,
      createdAt: prev?.createdAt ?? now.toISOString(), updatedAt: now.toISOString(), by: prev ? prev.by : (staff?.name ?? null),
      reach: reachOf(b.audience, startsAt, d.popups, prev, prev?.startsAt), seen: prev?.seen ?? 0, clicked: prev?.clicked ?? 0,
      stoppedAt: null, endedBy: null,
    };
    /* the server's copy when it answered with one, else the row built from what was sent */
    const row = answered?.id === id ? answered : built;
    /* one released with its end already passed belongs under Past, which the reload above brings it into */
    if (row.shown === "expired" || row.shown === "ended") return;
    /* the names of the shops chosen in it, which the list may not know until it has loaded again */
    const names = form?.audience.who === "accounts" ? Object.fromEntries(form.audience.shops.map((x) => [x.id, { name: x.name, slug: x.slug ?? null }])) : undefined;
    js.show(row, wasEdit ? t("Saved", "تم الحفظ") : t("Saved as draft", "حُفظت كمسودة"), names);
  };

  const edit = (r: Row, shops: ShopNames) => {
    setOpened((n) => n + 1);
    setForm({
      id: r.id, template: r.template in POPUP_TEMPLATE_RULES ? r.template : "card", slots: r.slots ?? {}, placement: r.placement,
      audience: audienceForm(r.audience, shops), startsAt: toLocal(r.startsAt), endsAt: toLocal(r.endsAt), priority: String(r.priority), was: wordsOf(r),
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  /* a past one as a new draft: the same template, words and audience, starting now, no end. The form opens above the
     current list, where the new draft will be. */
  const copy = (r: Row, shops: ShopNames) => {
    edit(r, shops);
    setForm((f) => f && { ...f, id: null, startsAt: toLocal(new Date().toISOString()), endsAt: "", was: null });
    setView("now");
  };

  return (
    <div>
      <PageHead
        title={t("Pop-ups", "النوافذ المنبثقة")}
        /* the redesign mock-up's heading (V.popups, html:1332): one accent phrase, no line under it */
        headline={
          <>
            {t("A pop-up ", "نافذة ")}
            <Accent>{t("at the right time", "في الوقت المناسب")}</Accent>
          </>
        }
        actions={!form && <Btn onClick={() => (setForm(blank()), setView("now"))}>{t("New pop-up", "نافذة جديدة")}</Btn>}
      />

      <RunTabs view={view} setView={setView} label={t("Which pop-ups", "أي النوافذ")} />

      {view === "now" ? (
        <Loaded s={s} skeleton={<PopupsSkeleton />}>
          {(raw) => {
            const d = { ...raw, shops: js.names(raw.shops) };
            return (
              <>
                {form && <Editor key={opened} form={form} setForm={setForm} onLoad={(r) => edit(r, d.shops)} onSaved={(id, b, row) => saved(d, id, b, row)} onGone={reloadBoth} />}
                <div className="relative">
                  <SavedNote note={form ? null : js.note} />
                  <div className="space-y-3">
                    {js.rows(d.popups).length === 0 && !form && (
                      <Empty
                        title={t("No drafts, nothing showing or scheduled.", "لا مسودات، ولا نوافذ ظاهرة أو مجدولة.")}
                        sub={t("Make one to tell merchants about an offer or something new. Ended ones are under Past.", "أنشئ واحدة لتخبر التجار بعرض أو بشيء جديد. المنتهية في «السابقة».")}
                      />
                    )}
                    {js.rows(d.popups).map((r) => <PopupRow key={r.id} r={r} shops={d.shops} ring={js.ring(r.id)} onEdit={() => askUnsaved(() => edit(r, d.shops))} beforeDelete={(then) => (form?.id === r.id ? askUnsaved(then) : then())} onDeleted={() => setForm((cur) => (cur?.id === r.id ? null : cur))} reload={reloadBoth} />)}
                  </div>
                </div>
              </>
            );
          }}
        </Loaded>
      ) : (
        <Loaded s={past} skeleton={<PopupsSkeleton />}>
          {(d) => {
            const shops = { ...pastShops, ...d.shops };
            return (
              <>
                <div className="space-y-3">
                  {d.rows.length === 0 && <Empty title={t("No past pop-ups yet.", "لا توجد نوافذ سابقة بعد.")} />}
                  {d.rows.map((r) => <PopupRow key={r.id} r={r} shops={shops} past onCopy={() => askUnsaved(() => copy(r, shops))} reload={reloadBoth} />)}
                </div>
                <LoadMore s={past} />
              </>
            );
          }}
        </Loaded>
      )}
    </div>
  );
}

/** One pop-up in a list. In the past list (`past`) it is kept as it ran: no editing, only starting it again or copying
    it into a new draft. */
function PopupRow({ r, shops, past, ring = "", onEdit, onCopy, beforeDelete, onDeleted, reload }: { r: Row; shops: ShopNames; past?: boolean; ring?: string; onEdit?: () => void; onCopy?: () => void; /* asks first when the editor holds words typed into this one */ beforeDelete?: (then: () => void) => void; onDeleted?: () => void; reload: () => void }) {
  const t = useT();
  const f = useFmt();
  const audienceText = useAudienceText();
  const [asking, setAsking] = useState<PopupStatus | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const shownWord: Record<Shown, string> = {
    draft: t("Draft", "مسودة"), scheduled: t("Released · starts later", "منشورة · تبدأ لاحقًا"), showing: t("Showing now", "تظهر الآن"),
    expired: t("Released · its end passed", "منشورة · انتهى وقتها"), ended: t("Ended", "منتهية"),
  };
  const moveWord = (to: PopupStatus) => (to === "live" ? (r.status === "ended" ? t("Show again", "إظهارها مجددًا") : t("Release", "نشر")) : to === "ended" ? t("End now", "إنهاء الآن") : t("Back to draft", "إلى مسودة"));
  const later = !!r.startsAt && new Date(r.startsAt) > new Date();
  const where = r.placement === "any" ? t("on the first merchant page they open", "في أول صفحة يفتحونها في لوحة التحكم") : t("on their home page", "في صفحتهم الرئيسية");
  const askWord = (a: PopupStatus | "delete") =>
    a === "live" ? t(`Stores it is for will see it ${where}${later ? " from its start" : " right away"}. Stores that saw it already won't see it again.`, `ستراها المتاجر المعنية ${where}${later ? " من وقت بدايتها" : " فورًا"}. المتاجر التي رأتها لن تراها مجددًا.`)
    : a === "ended" ? t("No store sees it from now. It moves to Past with its numbers, where you can start it again.", "لن يراها أي متجر من الآن. تنتقل إلى «السابقة» بأرقامها، ويمكنك تشغيلها مجددًا من هناك.")
    : t("Delete this draft for good?", "حذف هذه المسودة نهائيًا؟");

  const act = async (a: PopupStatus | "delete") => {
    setBusy(true);
    setErr("");
    const res = a === "delete" ? await send(`/api/diwan/popups/${r.id}`, "DELETE") : await send(`/api/diwan/popups/${r.id}`, "PATCH", { status: a });
    setBusy(false);
    setAsking(null);
    /* 404: someone deleted it already */
    if (a === "delete" && (res.ok || res.status === 404)) onDeleted?.();
    if (res.ok || (a === "delete" && res.status === 404)) return reload();
    setErr(res.data?.result === "over" ? t("Its end has passed: edit it and set a new end first.", "انتهى وقتها: عدّلها وحدد نهاية جديدة أولًا.") : t("That did not work. Try again.", "لم ينجح ذلك. حاول مجددًا."));
  };

  const rate = r.seen ? wholePercent(r.clicked, r.seen) : 0;
  const pic = pictureOf(r);
  const rule = POPUP_TEMPLATE_RULES[r.template] as (typeof POPUP_TEMPLATE_RULES)[TemplateId] | undefined;
  const text = biOf(r.slots ?? {}, "body").en ? biOf(r.slots, "body") : biOf(r.slots ?? {}, "intro");
  return (
    <article id={`row-${r.id}`} className={`${card} !p-0 overflow-hidden ${ring}`}>
      <div className="flex flex-col gap-4 p-4 sm:flex-row">
        <div className="h-28 w-full shrink-0 overflow-hidden rounded-xl bg-soft sm:w-40">
          {pic ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={pic} alt="" className="h-full w-full object-cover object-top" />
          ) : (
            <div className="grid h-full place-items-center bg-gradient-to-br from-primary/25 via-primary/10 to-lavender-tint/40 text-primary">
              <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M7 10h10M7 14h6" /></svg>
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={SHOWN_TONE[r.shown]}>{shownWord[r.shown]}</Badge>
            {rule && <Badge tone="primary">{t(rule.name.en, rule.name.ar)}</Badge>}
            {r.priority > 0 && <Badge tone="amber">{t(`Priority ${r.priority}`, `الأولوية ${r.priority}`)}</Badge>}
            <span className="text-xs text-muted">
              {audienceText(r.audience, shops)} · {r.placement === "any" ? t("any merchant page", "أي صفحة للتاجر") : t("dashboard home", "الصفحة الرئيسية")}
            </span>
          </div>
          <h2 dir="auto" className="mt-2 break-words font-bold ltr:text-left rtl:text-right">{t(r.titleEn, r.titleAr)}</h2>
          {t(text.en, text.ar) && <p dir="auto" className="mt-1 line-clamp-2 whitespace-pre-line break-words text-sm text-muted ltr:text-left rtl:text-right">{t(text.en, text.ar)}</p>}
          <p className="mt-2 text-xs text-muted">
            {past ? `${t("Ran", "ظهرت")} ` : ""}
            {f.dateTime(r.startsAt)} → {past && r.stoppedAt ? f.dateTime(r.stoppedAt) : r.endsAt ? f.dateTime(r.endsAt) : t("no end", "بلا نهاية")}
            {r.by ? ` · ${t("by", "بواسطة")} ${r.by}` : ""}
            {past && r.endedBy ? ` · ${t("ended by", "أنهاها")} ${r.endedBy}` : ""}
          </p>
        </div>
        {/* four boxes of one width (the widest label's), as tall as their words, the number over its label like the
            Themes page's figures */}
        <div className="grid shrink-0 grid-cols-4 gap-2 self-stretch text-center sm:self-start">
          {[
            [r.reach == null ? "-" : f.num(r.reach), t("for", "موجهة لـ")],
            [f.num(r.seen), t("saw it", "شاهدها")],
            [f.num(r.clicked), t("pressed", "ضغط الزر")],
            [r.seen ? `${f.num(rate)}%` : "-", t("press rate", "نسبة الضغط")],
          ].map(([v, l], i) => (
            <div key={i} className="min-w-[4.5rem] rounded-xl bg-soft px-2 py-3">
              <p className="text-lg font-bold leading-tight tabular-nums">{v}</p>
              <p className="mt-0.5 whitespace-nowrap text-[11px] text-muted">{l}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-fg/10 bg-soft/40 px-4 py-3">
        {past ? (
          <>
            <StartAgain
              note={t(`It shows again from now ${where}. Stores that saw it already won't see it again.`, `ستظهر مجددًا من الآن ${where}. المتاجر التي رأتها لن تراها مجددًا.`)}
              start={async (endsAt) => {
                const res = await send(`/api/diwan/popups/${r.id}`, "PATCH", { restart: true, endsAt });
                if (!res.ok) return t("It did not start. Try again.", "لم تبدأ. حاول مرة أخرى.");
                reload();
                return "";
              }}
            />
            <Btn kind="ghost" onClick={onCopy}>{t("Copy into a new draft", "نسخها إلى مسودة جديدة")}</Btn>
          </>
        ) : asking ? (
          <>
            <p className="me-2 text-sm font-semibold">{askWord(asking)}</p>
            <Btn kind={asking === "delete" || asking === "ended" ? "danger" : "primary"} disabled={busy} onClick={() => (asking === "delete" && beforeDelete ? beforeDelete(() => void act(asking)) : void act(asking))}>{t("Yes", "نعم")}</Btn>
            <Btn kind="ghost" disabled={busy} onClick={() => setAsking(null)}>{t("Cancel", "إلغاء")}</Btn>
          </>
        ) : (
          <>
            <Btn kind="ghost" onClick={onEdit}>{t("Edit", "تعديل")}</Btn>
            {POPUP_NEXT[r.status].map((to) => (
              <Btn key={to} kind={to === "live" ? "primary" : "ghost"} disabled={busy} onClick={() => setAsking(to)}>{moveWord(to)}</Btn>
            ))}
            {r.status === "draft" && <Btn kind="ghost" className="!text-red-600" onClick={() => setAsking("delete")}>{t("Delete", "حذف")}</Btn>}
          </>
        )}
        {err && <p role="alert" className="text-sm font-semibold text-red-600">{err}</p>}
      </div>
    </article>
  );
}

/** The themes a theme gift can give: the code's, and the theme store's live ones (with the store's prices); and the store's
    whole answer, for the name of a chosen one that is no longer live */
function useThemeChoices() {
  const [rows, setRows] = useState<ListingRow[]>([]);
  useEffect(() => {
    let live = true;
    fetch("/api/themes/catalog", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => live && Array.isArray(j?.themes) && setRows(j.themes))
      .catch(() => null);
    return () => {
      live = false;
    };
  }, []);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const code = THEME_CATALOG.map((th) => ({ id: th.id, name: byId.get(th.id)?.name ?? th.name, price: byId.get(th.id)?.price ?? th.price }));
  const made = rows.filter((r) => r.source === "design" && r.status === "live").map((r) => ({ id: r.id, name: r.name ?? { en: r.id, ar: r.id }, price: r.price }));
  return { themes: [...code, ...made], byId };
}

function ThemeSelect({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const t = useT();
  const f = useFmt();
  const { themes, byId } = useThemeChoices();
  /* the gift's theme taken out of the store since: still the one chosen, so it is shown, never the first of the list */
  const gone = value && !themes.some((th) => th.id === value) ? { name: byId.get(value)?.name ?? { en: value, ar: value }, hidden: byId.get(value)?.status === "hidden" } : null;
  return (
    <select id={id} className={field} value={value} onChange={(e) => onChange(e.target.value)}>
      {!value && <option value="">{t("Choose a theme…", "اختر تصميمًا…")}</option>}
      {gone && <option value={value}>{t(gone.name.en, gone.name.ar)}{gone.hidden ? ` · ${t("hidden from the theme store", "مخفي من متجر الثيمات")}` : ""}</option>}
      {themes.map((th) => (
        <option key={th.id} value={th.id}>{t(th.name.en, th.name.ar)} · {th.price > 0 ? f.jod(th.price) : t("free", "مجاني")}</option>
      ))}
    </select>
  );
}

/** One slot of a template in the form: words in English and Arabic side by side, or one value */
function SlotField({ def, value, onChange, onLang, onBusy }: { /* a picture being read: Save waits for it */ onBusy: (busy: boolean) => void; def: SlotDef; value: SlotValues[string] | undefined; onChange: (v: SlotValues[string]) => void; onLang: (l: "en" | "ar") => void }) {
  const t = useT();
  const [picErr, setPicErr] = useState("");
  const label = "mb-1 block text-sm font-semibold";
  const star = def.required ? " *" : "";
  const id = `slot-${def.key}`;
  const hint = def.hint && <p className="mt-1 text-xs text-muted">{t(def.hint.en, def.hint.ar)}</p>;

  if (isBiKind(def.kind)) {
    const list = def.kind === "list";
    const v = (value && typeof value === "object" ? value : { en: list ? [] : "", ar: list ? [] : "" }) as { en: string | string[]; ar: string | string[] };
    const shown = (l: "en" | "ar") => (Array.isArray(v[l]) ? (v[l] as string[]).join("\n") : String(v[l] ?? ""));
    const put = (l: "en" | "ar", s: string) => {
      /* each line held to what the server keeps of it (server/popups.ts), as the other boxes are by their maxLength */
      const items = list ? s.split("\n").slice(0, def.maxItems ?? 10).map((x) => cutText(x, def.max ?? 120)) : s;
      onChange({ ...v, [l]: items } as SlotValues[string]);
    };
    const box = (l: "en" | "ar") => {
      const props = { id: `${id}-${l}`, value: shown(l), onFocus: () => onLang(l), placeholder: def.placeholder?.[l] };
      return def.kind === "text" ? (
        <input {...props} className={field} maxLength={def.max} onChange={(e) => put(l, e.target.value)} />
      ) : (
        <textarea {...props} className={area} rows={list ? Math.min(def.maxItems ?? 4, 6) : 3} maxLength={list ? undefined : def.max} onChange={(e) => put(l, e.target.value)} />
      );
    };
    return (
      <div>
        <div className="grid gap-3 md:grid-cols-2">
          <div dir="ltr" lang="en">
            <label className={label} htmlFor={`${id}-en`}>{def.label.en} (English){star}</label>
            {box("en")}
          </div>
          <div dir="rtl" lang="ar">
            <label className={label} htmlFor={`${id}-ar`}>{def.label.ar} (بالعربية){star}</label>
            {box("ar")}
          </div>
        </div>
        {hint}
      </div>
    );
  }

  const one = typeof value === "string" ? value : "";
  if (def.kind === "theme") {
    return (
      <div>
        <label className={label} htmlFor={id}>{t(def.label.en, def.label.ar)}{star}</label>
        <ThemeSelect id={id} value={one} onChange={onChange} />
        {hint}
      </div>
    );
  }
  if (def.kind === "link") {
    return (
      <div>
        <label className={label} htmlFor={id}>{t(def.label.en, def.label.ar)}{star}</label>
        <input id={id} dir="ltr" className={field} maxLength={300} placeholder="/themes  ·  https://…" value={one} onChange={(e) => onChange(e.target.value)} />
        <p className="mt-1 text-xs text-muted">{t("A Bastah page (like /themes) or an https address (opens in a new tab).", "صفحة في بسطة (مثل /themes) أو عنوان https (يفتح في تبويب جديد).")}</p>
      </div>
    );
  }
  /* a picture: a file (sent as picture data) or an address */
  /* reads the chosen file; what it gives back puts it in the popup */
  const pick = async (file: File) => {
    setPicErr("");
    const rule = { kinds: ["png", "jpeg", "webp"] as ("png" | "jpeg" | "webp")[], max: POPUP_IMAGE_MAX };
    const c = await checkImage(file, rule);
    if ("problem" in c) {
      setPicErr(uploadProblemFor(c.problem, rule, t("en", "ar") as "en" | "ar"));
      return;
    }
    const data = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
      reader.onerror = () => resolve("");
      reader.readAsDataURL(file);
    });
    if (!data) {
      setPicErr(t("This file couldn't be read. Try another copy.", "تعذّرت قراءة هذا الملف. جرّب نسخة أخرى."));
      return;
    }
    /* the picture data is named by what its bytes are (c.kind), not by the file's name: a PNG named .jpg (common from
       WhatsApp) would otherwise say image/jpeg, and the server, which reads the bytes, refuses a type that does not match */
    return () => onChange(data.replace(/^data:[^;,]*;/, `data:image/${c.kind};`));
  };
  /* only a picture from this computer or from Bastah itself can be shown (another site's can't be read) */
  const drawn = one.startsWith("data:image/") || /^\/(media\/[A-Za-z0-9_-]+|[^/].*\.(png|jpe?g|webp))$/i.test(one) ? one : "";
  return (
    <div>
      <span className={label}>{t(def.label.en, def.label.ar)}{star || t(" (optional)", " (اختيارية)")}</span>
      <PictureDrop
        lang={t("en", "ar") as "en" | "ar"}
        compact
        accept="image/png,image/jpeg,image/webp"
        value={drawn}
        name={t("Popup picture", "صورة النافذة")}
        label={t("Choose a picture", "اختر صورة")}
        onFile={pick}
        onBusy={onBusy}
        onRemove={() => onChange("")}
      />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input dir="ltr" aria-label={t("Picture address", "عنوان الصورة")} className={`${field} min-w-0 flex-1`} placeholder={t("or an address: /… or https://…", "أو عنوان: /… أو https://…")} value={one.startsWith("data:") ? "" : one} onChange={(e) => onChange(e.target.value.trim())} />
        {one && !drawn && <Btn type="button" kind="ghost" onClick={() => onChange("")}>{t("Remove", "إزالة")}</Btn>}
      </div>
      <p className="mt-1 text-xs text-muted">
        {one.startsWith("data:") ? t("A picture from this computer. ", "صورة من هذا الجهاز. ") : ""}
        {t("PNG, JPG or WebP, up to 400 KB.", "PNG أو JPG أو WebP حتى 400 ك.ب.")} {def.hint ? t(def.hint.en, def.hint.ar) : ""}
      </p>
      {picErr && <p role="alert" className="mt-1 text-xs font-semibold text-red-600">{picErr}</p>}
    </div>
  );
}

function Editor({ form, setForm, onLoad, onSaved, onGone }: { form: Form; setForm: React.Dispatch<React.SetStateAction<Form | null>>; /* fills the form from the pop-up as it is saved now */ onLoad: (r: Row) => void; onSaved: (id: string | null, body: Body, row: Row | null) => void; onGone: () => void }) {
  const t = useT();
  const [, setBusy] = useState(false);
  /* Save shows the save reaching the server (StatefulButton.tsx); the editor closes once it says "Saved" */
  const saving = useSaveState();
  /* nothing typed while it saves, or as it closes, is lost: the fields wait */
  const hold = useSaveHold<HTMLFormElement>(saving.state === "loading" || saving.state === "success");
  const once = useCreateOnce();
  useUnsaved(null, 0, saving.state === "loading" || saving.state === "success");
  const askUnsaved = useAskUnsaved();
  /* another staff member saved this pop-up since the form was filled */
  const [newer, setNewer] = useState<Row | null>(null);
  /* the saved one was deleted while it was open here: the form goes on as a new one */
  const [gone, setGone] = useState(false);
  const [err, setErr] = useState("");
  /* a message about the form goes as soon as the form is changed: it may be fixed now, and Publish checks again */
  useEffect(() => setErr(""), [form]);
  const [look, setLook] = useState<Look>({ lang: "ar", phone: false });
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => f && { ...f, [k]: v });
  const [reading, setReading] = useState(false);
  const rule = templateRule(form.template);

  /* another template keeps what was written in the slots both have, and starts the others from its own start values */
  const pickTemplate = (id: TemplateId) => {
    if (id === form.template) return;
    const next = templateRule(id);
    const slots: SlotValues = { ...next.start };
    for (const s of next.slots) if (form.slots[s.key] !== undefined && rule.slots.some((o) => o.key === s.key && o.kind === s.kind)) slots[s.key] = form.slots[s.key];
    setForm({ ...form, template: id, slots });
  };

  const messageFor = (key: string): string => {
    const fixed: Record<string, string> = {
      template: t("Choose a template.", "اختر قالبًا."),
      placement: t("Choose where it shows.", "اختر أين تظهر."),
      audience: t("Choose who it is for (at least one store).", "اختر لمن هي (متجر واحد على الأقل)."),
      startsAt: t("Check the start date.", "تحقق من تاريخ البداية."),
      endsAt: t("The end must be after the start.", "يجب أن تكون النهاية بعد البداية."),
      priority: t("Priority is a whole number from 0 to 100.", "الأولوية رقم صحيح من 0 إلى 100."),
    };
    if (fixed[key]) return fixed[key];
    const def = rule.slots.find((s) => s.key === key);
    if (!def) return t("It was not saved. Try again.", "لم يُحفظ. حاول مرة أخرى.");
    const name = t(`“${def.label.en}”`, `«${def.label.ar}»`);
    const group = rule.together?.find((g) => g[0] === key);
    if (group) {
      const names = group.map((k) => rule.slots.find((s) => s.key === k)!).map((s) => t(s.label.en, s.label.ar)).join(t(" and ", " و"));
      return t(`${names} go together: fill in all of them (words in English and Arabic) or leave them all empty.`, `${names} معًا: املأها كلها (الكلمات بالعربية والإنجليزية) أو اتركها كلها فارغة.`);
    }
    if (def.kind === "image") return t("The picture must be a PNG, JPG or WebP up to 400 KB, a picture on Bastah (/...), or an https address.", "يجب أن تكون الصورة PNG أو JPG أو WebP حتى 400 ك.ب، أو صورة على بسطة (/...)، أو عنوان https.");
    if (def.kind === "link") return t(`${name} must be a Bastah page (starting with /) or an https address.`, `${name} يجب أن يكون صفحة في بسطة (يبدأ بـ /) أو عنوان https.`);
    if (def.kind === "theme") return t("Choose a theme from the list.", "اختر تصميمًا من القائمة.");
    if (def.kind === "list") return t(`Write ${name} in English and Arabic, at most ${def.maxItems} lines each.`, `اكتب ${name} بالعربية والإنجليزية، ${def.maxItems} أسطر على الأكثر لكل لغة.`);
    return def.required
      ? t(`Write ${name} in English and Arabic.`, `اكتب ${name} بالعربية والإنجليزية.`)
      : t(`Write ${name} in both English and Arabic, or leave both empty.`, `اكتب ${name} بالعربية والإنجليزية معًا، أو اتركهما فارغين.`);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reading) return setErr(t(pictureWaitWords.en, pictureWaitWords.ar));
    setErr("");
    setNewer(null);
    /* only this template's slots go, with the empty lines of lists left out */
    const slots: SlotValues = {};
    for (const s of rule.slots) {
      const v = form.slots[s.key];
      if (v === undefined) continue;
      slots[s.key] = s.kind === "list" && typeof v === "object" ? { en: ((v as BiList).en ?? []).filter((x) => x.trim()), ar: ((v as BiList).ar ?? []).filter((x) => x.trim()) } : v;
    }
    const body: Body = {
      template: form.template, slots, placement: form.placement, audience: audienceBody(form.audience),
      startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null,
      endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null,
      priority: Number(form.priority || 0),
    };
    /* a second click while it is being saved does nothing; a new one is made once (useCreateOnce) */
    if (saving.state === "success" || !once.begin()) return;
    setGone(false);
    setBusy(true);
    saving.start();
    const r = form.id ? await send(`/api/diwan/popups/${form.id}`, "PATCH", { ...body, was: form.was }) : await send("/api/diwan/popups", "POST", { ...body, requestKey: once.key(body) });
    setBusy(false);
    once.end();
    if (r.ok && !form.id) once.made();
    saving.finish(r.ok);
    if (r.data?.result === "changed" && r.data.row) return setNewer(r.data.row as Row);
    if (r.status === 404 && form.id) {
      setGone(true);
      setForm((f) => f && { ...f, id: null, was: null });
      return onGone();
    }
    if (!r.ok) return setErr(r.data?.field ? messageFor(r.data.field) : saveFailWords(t, saveFail(r)));
    /* an edit keeps its id; a new one has the id the server answered with */
    const id = form.id ?? (r.data?.id ? String(r.data.id) : null);
    saving.afterSaved(() => onSaved(id, body, (r.data?.row as Row | undefined) ?? null));
  };

  /* the preview shows a title even before one is written */
  const shownSlots: SlotValues = { ...form.slots };
  const titleKey = rule.title;
  const tv = biOf(form.slots, titleKey);
  shownSlots[titleKey] = { en: tv.en || "Your title", ar: tv.ar || "العنوان هنا" };
  const home = form.placement === "home";
  const label = "mb-1 block text-sm font-semibold";

  return (
    <form ref={hold} onSubmit={save} className={`${card} mb-6`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">{form.id ? t("Edit pop-up", "تعديل النافذة") : t("New pop-up", "نافذة جديدة")}</h2>
        {!form.id && <p className="text-xs text-muted">{t("It is saved as a draft: nobody sees it until you release it.", "تُحفظ كمسودة: لا يراها أحد حتى تنشرها.")}</p>}
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-5">
          <fieldset>
            <legend className={label}>{t("Template", "القالب")}</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {TEMPLATE_IDS.map((id) => {
                const r = templateRule(id);
                return (
                  <label key={id} className={`flex cursor-pointer items-start gap-2 rounded-xl p-3 text-sm ring-1 ${form.template === id ? "bg-primary/10 ring-primary" : "ring-fg/15 hover:bg-soft/60"}`}>
                    <input type="radio" name="ptemplate" className="mt-1" checked={form.template === id} onChange={() => pickTemplate(id)} />
                    <span className="min-w-0">
                      <span className="block font-semibold">{t(r.name.en, r.name.ar)}</span>
                      <span className="mt-0.5 block text-xs text-muted">{t(r.about.en, r.about.ar)}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="space-y-4">
            {rule.slots.map((def) => (
              <SlotField key={`${form.template}-${def.key}`} def={def} value={form.slots[def.key]} onBusy={setReading} onChange={(v) => /* onto the form as it is now: a picture arrives after what he typed meanwhile */ setForm((f) => f && { ...f, slots: { ...f.slots, [def.key]: v } })} onLang={(l) => setLook({ ...look, lang: l })} />
            ))}
          </div>

          <fieldset>
            <legend className={label}>{t("Where it shows", "أين تظهر")}</legend>
            <div className="flex flex-wrap gap-2">
              {([
                ["home", t("Dashboard home", "الصفحة الرئيسية للوحة التحكم"), t("When they open their home page", "عندما يفتحون صفحتهم الرئيسية")],
                ["any", t("Any merchant page", "أي صفحة للتاجر"), t("On the first page they open after signing in", "في أول صفحة يفتحونها بعد تسجيل الدخول")],
              ] as const).map(([v, l, sub]) => (
                <label key={v} className={`flex cursor-pointer items-start gap-2 rounded-xl px-3 py-2 text-sm ring-1 ${form.placement === v ? "bg-primary/10 ring-primary" : "ring-fg/15"}`}>
                  <input type="radio" name="pplace" className="mt-1" checked={form.placement === v} onChange={() => set("placement", v)} />
                  <span>
                    <span className="block">{l}</span>
                    <span className="block text-xs text-muted">{sub}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <AudiencePicker name="pwho" value={form.audience} onChange={(v) => set("audience", v)} />

          {/* two across: three were too narrow for a date and time, which got cut */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={label} htmlFor="psa">{t("Starts", "تبدأ")}</label>
              <input id="psa" type="datetime-local" className={field} value={form.startsAt} onChange={(e) => set("startsAt", e.target.value)} />
            </div>
            <div>
              <label className={label} htmlFor="pea">{t("Ends (optional)", "تنتهي (اختياري)")}</label>
              <input id="pea" type="datetime-local" className={field} value={form.endsAt} onChange={(e) => set("endsAt", e.target.value)} />
            </div>
            <div>
              <label className={label} htmlFor="ppr">{t("Priority (0 to 100)", "الأولوية (0 إلى 100)")}</label>
              <input id="ppr" inputMode="numeric" dir="ltr" className={field} value={form.priority} onChange={(e) => set("priority", latin(e.target.value).replace(/\D/g, "").slice(0, 3))} />
            </div>
          </div>
          <p className="-mt-2 text-xs text-muted">{t("A store sees one pop-up at a time: the highest priority first, then the newest. The next one waits for its next page.", "يرى المتجر نافذة واحدة في كل مرة: الأعلى أولوية أولًا، ثم الأحدث. التالية تنتظر الصفحة التالية.")}</p>

          {err && <p role="alert" className="text-sm font-semibold text-red-600">{err}</p>}
          {gone && <DeletedMeanwhile />}
          {newer && <p><ChangedMeanwhile onLoad={() => onLoad(newer)} /></p>}
          <div className="flex flex-wrap gap-2">
            <SaveBtn type="submit" state={saving.state}>{form.id ? t("Save changes", "حفظ التعديلات") : t("Save as draft", "حفظ كمسودة")}</SaveBtn>
            <Btn kind="ghost" type="button" onClick={() => askUnsaved(() => setForm(null))}>{t("Cancel", "إلغاء")}</Btn>
          </div>
        </div>

        {/* where and how merchants will see it, in their dashboard */}
        <div className="min-w-0 xl:sticky xl:top-20 xl:self-start">
          <PreviewPanel
            look={look}
            setLook={setLook}
            caption={home
              ? t("Over their home page, a moment after it opens. Each store sees it once.", "فوق صفحتهم الرئيسية، بعد لحظة من فتحها. يراها كل متجر مرة واحدة.")
              : t("Over the first merchant page they open (here: Orders), a moment after it opens. Each store sees it once.", "فوق أول صفحة يفتحونها في لوحة التحكم (هنا: الطلبات)، بعد لحظة من فتحها. يراها كل متجر مرة واحدة.")}
          >
            <div className={look.phone ? "mx-auto max-w-[17rem]" : ""}>
              <MockDashboard
                {...look}
                active={home ? "home" : "orders"}
                tab={home ? content[look.lang].home.summaryTab : menuEntries(look.lang)[1].label}
                bell={{ unread: 0, items: null }}
                overlay={<div className="flex w-full justify-center"><PopupTemplate template={form.template} slots={shownSlots} lang={look.lang} act={() => {}} /></div>}
              >
                {home ? <HomeSketch {...look} /> : <PageSketch {...look} title={menuEntries(look.lang)[1].label} />}
              </MockDashboard>
            </div>
          </PreviewPanel>
        </div>
      </div>
    </form>
  );
}
