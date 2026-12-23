"use client";

import { useState, useEffect } from "react";
import { jordanDaysAgo } from "@/components/jordanTime";
import { AudiencePicker, audienceBody, audienceForm, blankAudience, useAudienceText, type Audience, type AudienceForm, type ShopNames } from "@/components/diwan/AudiencePicker";
import { ChangedMeanwhile } from "@/components/diwan/ChangedMeanwhile";
import { MockDashboard, PreviewPanel, PreviewTabs, Screens, type Look } from "@/components/diwan/MerchantPreview";
import { fromBastahWords, PageArticle, PageListCard } from "@/components/FromBastah";
import { Accent, Empty, area, Badge, Btn, DataTable, SaveBtn, card, field, Loaded, PageHead, reachOf, SavedNote, send, useApi, useCreateOnce, useFmt, useJustSaved, useStaff, useT, type Tone } from "@/components/diwan/ui";
import { useSaveHold } from "@/components/saveHold";
import { useSaveState } from "@/components/StatefulButton";
import { PagesSkeleton } from "@/components/diwan/skeletons";
import { DeletedMeanwhile, saveFail, saveFailWords } from "@/components/diwan/saveFail";
import { useAskUnsaved, useUnsaved } from "@/components/diwan/useUnsaved";
import { PAGE_LIMITS, PAGE_NEXT, PAGE_SLUG, type PageStatus } from "@/components/bastahPages";
import { latin } from "@/components/digits";
import { dateLocale } from "@/components/content";
import { usePrefs } from "@/components/Prefs";

/* Bastah's pages for merchants (guides, news, rules), read in the merchant dashboard at /from-bastah. Written here in
   English and Arabic, for every store, new stores or chosen stores; Draft → Live → Hidden. "In the menu" pins a page at the top
   of their list. Every change is in the activity log.
   The list is the redesign mock-up's table (V.dpages, html:1333): «الصفحة / الحالة / آخر تعديل», with a green «منشورة» or
   a grey «مسودة» pill; the app's own columns (how many stores opened it) and buttons follow. */

type Row = {
  id: string; slug: string; titleEn: string; titleAr: string; summaryEn: string; summaryAr: string; bodyEn: string; bodyAr: string;
  status: PageStatus; inMenu: boolean; sort: number; audience: Audience; publishedAt: string | null; updatedAt: string; by: string | null;
  /* reach is null only for a row just saved, until the server has counted it */
  views: number; reach: number | null;
};
type Data = { pages: Row[]; shops: ShopNames };
/** What the form sends */
type Body = { slug: string; titleEn: string; titleAr: string; summaryEn: string; summaryAr: string; bodyEn: string; bodyAr: string; inMenu: boolean; sort: number; audience: Audience };
type Form = {
  id: string | null; slug: string; slugTouched: boolean; titleEn: string; titleAr: string; summaryEn: string; summaryAr: string; bodyEn: string; bodyAr: string;
  inMenu: boolean; sort: string; audience: AudienceForm;
  /* the page as it was when the form was filled from it, sent with the save (null: a new one) */
  was: Body | null;
};

const blank = (): Form => ({ id: null, slug: "", slugTouched: false, titleEn: "", titleAr: "", summaryEn: "", summaryAr: "", bodyEn: "", bodyAr: "", inMenu: false, sort: "100", audience: blankAudience(), was: null });
const wordsOf = (r: Row): Body => ({
  slug: r.slug, titleEn: r.titleEn, titleAr: r.titleAr, summaryEn: r.summaryEn, summaryAr: r.summaryAr, bodyEn: r.bodyEn, bodyAr: r.bodyAr, inMenu: r.inMenu, sort: r.sort, audience: r.audience,
});
const STATUS_TONE: Record<PageStatus, Tone> = { draft: "grey", live: "green", hidden: "red" };
/* the list's order, as the server sorts it: live, then drafts, then hidden; by place in the list; the last changed first */
const RANK: Record<PageStatus, number> = { live: 0, draft: 1, hidden: 2 };
const byListOrder = (a: Row, b: Row) => RANK[a.status] - RANK[b.status] || a.sort - b.sort || new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
/* cut before the dashes at the ends are taken off, so a long title never leaves the address ending in "-" */
const slugOf = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").slice(0, 61).replace(/^-+|-+$/g, "");

function useWords() {
  const t = useT();
  return {
    status: (s: PageStatus) => ({ draft: t("Draft", "مسودة"), live: t("Live", "منشورة"), hidden: t("Hidden", "مخفية") })[s],
    move: (from: PageStatus, to: PageStatus) =>
      to === "live" ? (from === "hidden" ? t("Show again", "إظهارها مجددًا") : t("Publish", "نشر")) : to === "hidden" ? t("Hide", "إخفاء") : t("Back to draft", "إعادتها مسودة"),
    ask: (to: PageStatus) =>
      to === "live" ? t("Merchants it is for will see it in their dashboard right away.", "سيراها التجار المعنيون في لوحة التحكم فورًا.")
      : to === "hidden" ? t("Merchants stop seeing it. You can show it again later.", "لن يراها التجار بعد الآن. يمكنك إظهارها لاحقًا.")
      : t("It goes back to being a draft only staff see.", "تعود مسودة يراها الفريق فقط."),
  };
}

export default function PagesPage() {
  const t = useT();
  const s = useApi<Data>("/api/diwan/pages");
  const [form, setForm] = useState<Form | null>(null);
  /* one more each time a page is opened to edit: a new editor each time */
  const [opened, setOpened] = useState(0);
  useUnsaved(form, opened);
  const askUnsaved = useAskUnsaved();
  const staff = useStaff();
  const js = useJustSaved<Data, Row>(s.data);

  /* the saved page as the list will show it (the server's copy replaces it when the list has loaded again) */
  const saved = (d: Data, id: string | null, b: Body, answered: Row | null) => {
    const wasEdit = !!form?.id;
    setForm(null);
    s.reload();
    if (!id) return;
    const prev = d.pages.find((x) => x.id === id);
    const built: Row = {
      id, slug: b.slug.trim().toLowerCase(), titleEn: b.titleEn.trim(), titleAr: b.titleAr.trim(), summaryEn: b.summaryEn.trim(), summaryAr: b.summaryAr.trim(),
      bodyEn: b.bodyEn, bodyAr: b.bodyAr, status: prev?.status ?? "draft", inMenu: b.inMenu, sort: b.sort, audience: b.audience,
      publishedAt: prev?.publishedAt ?? null, updatedAt: new Date().toISOString(), by: staff?.name ?? null,
      views: prev?.views ?? 0, reach: reachOf(b.audience, prev?.publishedAt ?? null, d.pages, prev, prev?.publishedAt),
    };
    /* the server's copy when it answered with one, else the row built from what was sent */
    const row = answered?.id === id ? answered : built;
    /* the names of the shops chosen in it, which the list may not know until it has loaded again */
    const names = form?.audience.who === "accounts" ? Object.fromEntries(form.audience.shops.map((x) => [x.id, { name: x.name, slug: x.slug ?? null }])) : undefined;
    js.show(row, wasEdit ? t("Saved", "تم الحفظ") : t("Saved as draft", "حُفظت كمسودة"), names);
  };

  const edit = (r: Row, d: Data) => {
    setOpened((n) => n + 1);
    setForm({
      id: r.id, slug: r.slug, slugTouched: true, titleEn: r.titleEn, titleAr: r.titleAr, summaryEn: r.summaryEn, summaryAr: r.summaryAr, bodyEn: r.bodyEn, bodyAr: r.bodyAr,
      inMenu: r.inMenu, sort: String(r.sort),
      audience: audienceForm(r.audience, d.shops), was: wordsOf(r),
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div>
      <PageHead
        title={t("Pages", "الصفحات")}
        headline={
          <>
            {t("Pages ", "صفحات ")}
            <Accent>{t("from Bastah", "بسطة")}</Accent>
          </>
        }
        actions={!form && <Btn onClick={() => setForm(blank())}>{t("New page", "صفحة جديدة")}</Btn>}
      />
      <Loaded s={s} skeleton={<PagesSkeleton />}>
        {(raw) => {
          const d = { ...raw, shops: js.names(raw.shops) };
          return (
            <>
              {form && <Editor key={opened} form={form} setForm={setForm} onLoad={(r) => edit(r, d)} onSaved={(id, b, row) => saved(d, id, b, row)} onGone={s.reload} />}
              <div className="relative">
                <SavedNote note={form ? null : js.note} />
                {js.rows(d.pages).length === 0 && !form ? (
                  <Empty
                    title={t("No pages yet.", "لا توجد صفحات بعد.")}
                    sub={t("Write a guide or a piece of news for merchants. It starts as a draft.", "اكتب دليلًا أو خبرًا للتجار. تبدأ الصفحة كمسودة.")}
                  />
                ) : (
                  <DataTable head={[t("Page", "الصفحة"), t("Status", "الحالة"), t("Last edited", "آخر تعديل"), t("Opened by", "فتحها"), ""]}>
                    {js.rows(d.pages, byListOrder).map((r) => <PageRow key={r.id} r={r} d={d} ring={js.note?.id === r.id ? "dk-flash" : ""} onEdit={() => askUnsaved(() => edit(r, d))} beforeDelete={(then) => (form?.id === r.id ? askUnsaved(then) : then())} onDeleted={() => setForm((cur) => (cur?.id === r.id ? null : cur))} reload={s.reload} />)}
                  </DataTable>
                )}
              </div>
            </>
          );
        }}
      </Loaded>
    </div>
  );
}

function PageRow({ r, d, ring, onEdit, beforeDelete, onDeleted, reload }: {
  r: Row; d: Data; ring: string; onEdit: () => void;
  /* asks first when the editor holds words typed into this page */
  beforeDelete: (then: () => void) => void; onDeleted: () => void; reload: () => void;
}) {
  const t = useT();
  const f = useFmt();
  const w = useWords();
  const audienceOf = useAudienceText();
  const edited = useEdited();
  const [asking, setAsking] = useState<PageStatus | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const act = async () => {
    if (!asking) return;
    setBusy(true);
    setErr("");
    const res = asking === "delete" ? await send(`/api/diwan/pages/${r.id}`, "DELETE") : await send(`/api/diwan/pages/${r.id}`, "PATCH", { status: asking });
    setBusy(false);
    setAsking(null);
    /* 404: someone deleted it already */
    const deleted = asking === "delete" && (res.ok || res.status === 404);
    if (deleted) onDeleted();
    if (res.ok || deleted) return reload();
    setErr(
      res.data?.result === "not-ready"
        ? t("Write its text in English and Arabic first (Edit).", "اكتب نصها بالإنجليزية والعربية أولًا (تعديل).")
        : res.data?.result === "not-allowed"
          ? t("Only a draft that was never published can be deleted. Hide it instead.", "يمكن حذف المسودة التي لم تُنشر فقط. أخفِها بدلًا من ذلك.")
          : t("That did not work. Try again.", "لم ينجح ذلك. حاول مجددًا."),
    );
  };

  const cell = "px-5 py-3.5 align-top";
  return (
    <>
      <tr id={`row-${r.id}`} className={ring}>
        {/* the page: its title, then its address, who it is for and whether it is pinned (app extras) */}
        <td className={`${cell} max-w-[22rem]`}>
          <b dir="auto" className="block break-words font-semibold ltr:text-left rtl:text-right">{t(r.titleEn, r.titleAr)}</b>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-dk-muted">
            <code dir="ltr">/from-bastah/{r.slug}</code>
            <span>{audienceOf(r.audience, d.shops)}</span>
            {r.inMenu && <Badge tone="primary">{t("Pinned", "مثبّتة")}</Badge>}
          </div>
        </td>
        <td className={cell}>
          <Badge tone={STATUS_TONE[r.status]}>{w.status(r.status)}</Badge>
        </td>
        {/* «آخر تعديل»: «اليوم», «أمس», «قبل أسبوع» (html:1333); the exact time and who in the tooltip */}
        <td className={`${cell} whitespace-nowrap text-dk-muted`} title={`${f.dateTime(r.updatedAt)}${r.by ? ` · ${r.by}` : ""}`}>
          {edited(r.updatedAt)}
        </td>
        <td className={`${cell} whitespace-nowrap tabular-nums`}>
          {f.num(r.views)}
          <span className="text-dk-muted"> / {r.reach == null ? "-" : f.num(r.reach)}</span>
        </td>
        <td className={`${cell} text-end`}>
          {!asking && (
            <div className="flex flex-wrap justify-end gap-2">
              <Btn kind="ghost" className="dk-btn--sm" onClick={onEdit}>{t("Edit", "تعديل")}</Btn>
              {PAGE_NEXT[r.status].map((to) => (
                <Btn key={to} kind={to === "live" ? "primary" : "ghost"} className="dk-btn--sm" onClick={() => setAsking(to)}>{w.move(r.status, to)}</Btn>
              ))}
              {r.status === "draft" && !r.publishedAt && <Btn kind="danger" className="dk-btn--sm" onClick={() => setAsking("delete")}>{t("Delete", "حذف")}</Btn>}
            </div>
          )}
        </td>
      </tr>
      {/* the question before a move or a delete, and what went wrong, on a row of their own under the page */}
      {(asking || err) && (
        <tr>
          <td colSpan={5} className="px-5 pb-4 pt-0">
            {asking && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl bg-dk-warn-tint p-3 text-sm">
                <p className="min-w-0 flex-1">
                  <span className="font-semibold">{asking === "delete" ? t("Delete this draft for good?", "حذف هذه المسودة نهائيًا؟") : `${w.move(r.status, asking)}?`}</span>{" "}
                  <span className="text-dk-muted">{asking === "delete" ? "" : w.ask(asking)}</span>
                </p>
                <Btn kind={asking === "delete" || asking === "hidden" ? "danger" : "primary"} disabled={busy} onClick={() => (asking === "delete" ? beforeDelete(() => void act()) : void act())}>{t("Yes", "نعم")}</Btn>
                <Btn kind="ghost" disabled={busy} onClick={() => setAsking(null)}>{t("Cancel", "إلغاء")}</Btn>
              </div>
            )}
            {err && <p role="alert" className="mt-2 text-sm font-semibold text-red-600">{err}</p>}
          </td>
        </tr>
      )}
    </>
  );
}

/** When a page was last changed, the way the mock-up writes it: «اليوم», «أمس», then «قبل 3 أيام», «قبل أسبوع», «قبل شهر» */
function useEdited() {
  const f = useFmt();
  const { lang } = usePrefs();
  return (v: string) => {
    const days = jordanDaysAgo(new Date(v).getTime());
    if (days < 2) return f.day(v);
    const rtf = new Intl.RelativeTimeFormat(dateLocale(lang), { numeric: "auto" });
    if (days < 7) return rtf.format(-days, "day");
    if (days < 30) return rtf.format(-Math.floor(days / 7), "week");
    if (days < 365) return rtf.format(-Math.floor(days / 30), "month");
    return rtf.format(-Math.floor(days / 365), "year");
  };
}

function Editor({ form, setForm, onLoad, onSaved, onGone }: { form: Form; setForm: (f: Form | null) => void; /* fills the form from the page as it is saved now */ onLoad: (r: Row) => void; onSaved: (id: string | null, body: Body, row: Row | null) => void; onGone: () => void }) {
  const t = useT();
  const [, setBusy] = useState(false);
  /* Save shows the save reaching the server (StatefulButton.tsx); the editor closes once it says "Saved" */
  const saving = useSaveState();
  /* nothing typed while it saves, or as it closes, is lost: the fields wait */
  const hold = useSaveHold<HTMLFormElement>(saving.state === "loading" || saving.state === "success");
  const once = useCreateOnce();
  useUnsaved(null, 0, saving.state === "loading" || saving.state === "success");
  const askUnsaved = useAskUnsaved();
  /* another staff member saved this page since the form was filled */
  const [newer, setNewer] = useState<Row | null>(null);
  /* the saved one was deleted while it was open here: the form goes on as a new one */
  const [gone, setGone] = useState(false);
  const [err, setErr] = useState("");
  /* a message about the form goes as soon as the form is changed: it may be fixed now, and Publish checks again */
  useEffect(() => setErr(""), [form]);
  const [look, setLook] = useState<Look>({ lang: "ar", phone: false });
  const [view, setView] = useState<"list" | "page">("list");
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm({ ...form, [k]: v });
  const slug = form.slugTouched ? form.slug : slugOf(form.titleEn);

  const fields: Record<string, string> = {
    slug: t("The address: small English letters, digits and dashes (at least 2).", "العنوان: أحرف إنجليزية صغيرة وأرقام وشَرطات (حرفان على الأقل)."),
    titleEn: t("Write the title in English.", "اكتب العنوان بالإنجليزية."),
    titleAr: t("Write the title in Arabic.", "اكتب العنوان بالعربية."),
    sort: t("The place must be a whole number.", "يجب أن يكون الترتيب رقمًا صحيحًا."),
    audience: t("Choose who it is for (at least one store).", "اختر لمن هي (متجر واحد على الأقل)."),
    bodyEn: t("This page is published, so its text in English can't be empty.", "هذه الصفحة منشورة، فلا يمكن أن يكون نصها بالإنجليزية فارغًا."),
    bodyAr: t("This page is published, so its text in Arabic can't be empty.", "هذه الصفحة منشورة، فلا يمكن أن يكون نصها بالعربية فارغًا."),
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    if (!PAGE_SLUG.test(slug)) return setErr(fields.slug);
    /* a second click while it is being saved does nothing; a new one is made once (useCreateOnce) */
    if (saving.state === "success" || !once.begin()) return;
    const body: Body = {
      slug, titleEn: form.titleEn, titleAr: form.titleAr, summaryEn: form.summaryEn, summaryAr: form.summaryAr, bodyEn: form.bodyEn, bodyAr: form.bodyAr,
      inMenu: form.inMenu, sort: Number(form.sort || 100), audience: audienceBody(form.audience),
    };
    setNewer(null);
    setGone(false);
    setBusy(true);
    saving.start();
    const r = form.id ? await send(`/api/diwan/pages/${form.id}`, "PATCH", { ...body, was: form.was }) : await send("/api/diwan/pages", "POST", { ...body, requestKey: once.key(body) });
    setBusy(false);
    once.end();
    if (r.ok && !form.id) once.made();
    /* an edit keeps its id; a new one has the id the server answered with */
    saving.finish(r.ok);
    if (r.ok) {
      const id = form.id ?? (r.data?.id ? String(r.data.id) : null);
      return saving.afterSaved(() => onSaved(id, body, (r.data?.row as Row | undefined) ?? null));
    }
    if (r.data?.result === "changed" && r.data.row) return setNewer(r.data.row as Row);
    if (r.status === 404 && form.id) {
      setGone(true);
      setForm({ ...form, id: null, was: null });
      return onGone();
    }
    if (r.data?.result === "taken") return setErr(t("Another page has this address.", "توجد صفحة أخرى بهذا العنوان."));
    setErr(fields[r.data?.field] ?? saveFailWords(t, saveFail(r)));
  };

  const label = "mb-1 block text-sm font-semibold";
  const hint = t(
    "Blank line: new paragraph · “## ” heading · “- ” list · [words](https://… or /path) link",
    "سطر فارغ: فقرة جديدة · «## » عنوان · «- » قائمة · [كلمات](https://… أو /path) رابط",
  );
  const toLang = (l: "en" | "ar") => () => setLook({ ...look, lang: l });

  /* the preview: the "From Bastah" link at the bottom of the bell's panel (it is also in the profile menu, no longer in
     the side menu), the page in its list (pinned ones first), and the page opened */
  const L = look.lang;
  const w = fromBastahWords[L];
  const page = {
    slug, titleEn: form.titleEn || "Title", titleAr: form.titleAr || "العنوان", summaryEn: form.summaryEn, summaryAr: form.summaryAr,
    bodyEn: form.bodyEn || "No text yet.", bodyAr: form.bodyAr || "لا يوجد نص بعد.", inMenu: form.inMenu, publishedAt: new Date().toISOString(), seen: false,
  };
  const other = <div className="space-y-3 rounded-2xl bg-card p-5 shadow-sm ring-1 ring-fg/10"><span className="block h-2.5 w-1/4 rounded-full bg-fg/10" /><span className="block h-4 w-2/3 rounded-full bg-fg/[0.08]" /><span className="block h-2.5 w-1/2 rounded-full bg-fg/10" /></div>;
  const list = (
    <>
      <div>
        <h1 className="text-xl font-extrabold">{w.title}</h1>
        <p className="mt-1 text-sm text-muted">{w.sub}</p>
      </div>
      <div className="space-y-3">
        {!form.inMenu && other}
        <div className="rounded-2xl ring-2 ring-primary ring-offset-2 ring-offset-page"><PageListCard page={page} lang={L} href={null} /></div>
        {other}
      </div>
    </>
  );
  const opened = (
    <>
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted"><span aria-hidden className="rtl:-scale-x-100">←</span>{w.back}</span>
      <PageArticle page={page} lang={L} />
    </>
  );
  const dash = (key: string, bellOpen: boolean, children: React.ReactNode) => (
    <MockDashboard key={key} {...look} active="dukkan" tab={w.title} bell={{ unread: 0, items: bellOpen ? [] : null, more: bellOpen }}>{children}</MockDashboard>
  );

  return (
    <form ref={hold} onSubmit={save} className={`${card} mb-6`}>
      <h2 className="mb-4 text-lg font-bold">{form.id ? t("Edit page", "تعديل الصفحة") : t("New page", "صفحة جديدة")}</h2>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            <div dir="ltr" lang="en">
              <label className={label} htmlFor="pten">Title (English) *</label>
              <input id="pten" className={field} maxLength={PAGE_LIMITS.title} value={form.titleEn} onChange={(e) => set("titleEn", e.target.value)} onFocus={toLang("en")} />
              <label className={`${label} mt-3`} htmlFor="psen">Short line (English)</label>
              <input id="psen" className={field} maxLength={PAGE_LIMITS.summary} value={form.summaryEn} onChange={(e) => set("summaryEn", e.target.value)} onFocus={toLang("en")} />
              <label className={`${label} mt-3`} htmlFor="pben">Text (English)</label>
              <textarea id="pben" className={area} rows={10} maxLength={PAGE_LIMITS.body} value={form.bodyEn} onChange={(e) => set("bodyEn", e.target.value)} onFocus={() => { setLook({ ...look, lang: "en" }); setView("page"); }} />
            </div>
            <div dir="rtl" lang="ar">
              <label className={label} htmlFor="ptar">العنوان (بالعربية) *</label>
              <input id="ptar" className={field} maxLength={PAGE_LIMITS.title} value={form.titleAr} onChange={(e) => set("titleAr", e.target.value)} onFocus={toLang("ar")} />
              <label className={`${label} mt-3`} htmlFor="psar">سطر قصير (بالعربية)</label>
              <input id="psar" className={field} maxLength={PAGE_LIMITS.summary} value={form.summaryAr} onChange={(e) => set("summaryAr", e.target.value)} onFocus={toLang("ar")} />
              <label className={`${label} mt-3`} htmlFor="pbar">النص (بالعربية)</label>
              <textarea id="pbar" className={area} rows={10} maxLength={PAGE_LIMITS.body} value={form.bodyAr} onChange={(e) => set("bodyAr", e.target.value)} onFocus={() => { setLook({ ...look, lang: "ar" }); setView("page"); }} />
            </div>
          </div>
          <p className="-mt-2 text-xs text-muted">{hint}</p>

          {/* the address gets the wide column (a long one stays readable); the place in the list needs only a few digits */}
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_10rem]">
            <div className="min-w-0">
              <label className={label} htmlFor="pslug">{t("Address", "العنوان في الرابط")}</label>
              <div className="flex items-center gap-1" dir="ltr">
                <span className="shrink-0 whitespace-nowrap text-xs text-muted">/from-bastah/</span>
                <input id="pslug" className={field} maxLength={61} value={slug} onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase(), slugTouched: true })} />
              </div>
            </div>
            <div>
              <label className={`${label} whitespace-nowrap`} htmlFor="psort">{t("Place in the list", "الترتيب في القائمة")}</label>
              <input id="psort" inputMode="numeric" dir="ltr" className={field} value={form.sort} onChange={(e) => set("sort", latin(e.target.value).replace(/\D/g, ""))} />
            </div>
            <label className="flex items-center gap-2 text-sm font-semibold sm:col-span-2">
              <input type="checkbox" checked={form.inMenu} onChange={(e) => { set("inMenu", e.target.checked); setView("list"); }} />
              {t("Pin it at the top of their list", "تثبيتها أعلى قائمتهم")}
            </label>
          </div>

          <AudiencePicker name="pwho" value={form.audience} onChange={(v) => set("audience", v)} />

          {err && <p role="alert" className="text-sm font-semibold text-red-600">{err}</p>}
          {gone && <DeletedMeanwhile />}
          {newer && <p><ChangedMeanwhile onLoad={() => onLoad(newer)} /></p>}
          <div className="flex flex-wrap gap-2">
            <SaveBtn type="submit" state={saving.state}>{form.id ? t("Save changes", "حفظ التعديلات") : t("Save as draft", "حفظ كمسودة")}</SaveBtn>
            <Btn kind="ghost" type="button" onClick={() => askUnsaved(() => setForm(null))}>{t("Cancel", "إلغاء")}</Btn>
          </div>
        </div>

        <div className="min-w-0 xl:sticky xl:top-20 xl:self-start">
          <PreviewPanel
            look={look}
            setLook={setLook}
            tools={<PreviewTabs value={view} onChange={setView} label={t("View", "العرض")} items={[["list", t("In the list", "في القائمة")], ["page", t("Opened", "مفتوحة")]]} />}
            caption={view === "list"
              ? t("In the list of Bastah's pages, opened from “From Bastah” at the bottom of their notifications or in their profile menu.", "في قائمة صفحات بسطة، تُفتح من «من بسطة» أسفل الإشعارات أو من قائمة الحساب.")
              : t("The page, when they open it from the list.", "الصفحة عندما يفتحونها من القائمة.")}
          >
            <Screens phone={look.phone}>
              {view === "list" && look.phone ? dash("bell", true, list) : null}
              {view === "list" ? dash("list", false, list) : dash("page", false, opened)}
            </Screens>
          </PreviewPanel>
        </div>
      </div>
    </form>
  );
}
