"use client";

import { useState, useEffect } from "react";
import { AudiencePicker, audienceBody, audienceForm, blankAudience, useAudienceText, type Audience, type AudienceForm, type ShopNames } from "@/components/diwan/AudiencePicker";
import { askConfirm } from "@/components/diwan/dialogs";
import { HomeSketch, MockDashboard, PreviewPanel, Screens, type Look } from "@/components/diwan/MerchantPreview";
import { AnnouncementCard } from "@/components/AnnouncementBanner";
import { content } from "@/components/content";
import { RunTabs, StartAgain, type RunView } from "@/components/diwan/pastRuns";
import { area, Badge, Btn, SaveBtn, card, field, Loaded, LoadMore, PageHead, reachOf, SavedNote, send, useApi, useCreateOnce, useFmt, useJustSaved, useMore, useStaff, useT, type Tone } from "@/components/diwan/ui";
import { useSaveState } from "@/components/StatefulButton";
import { AnnouncementsSkeleton } from "@/components/diwan/skeletons";

/* Announcements to merchants: written in English and Arabic, for everyone, or chosen shops, shown in the
   merchants' bell (and as a banner on their home page when asked) between a start and an optional end. "Read by" counts
   the shops that opened or dismissed it. Ended ones are kept, under "Past", with who ended them, and can be started again.
   Everything here is live from the database; every change is in the activity log. */

type Row = {
  id: string; titleEn: string; titleAr: string; bodyEn: string; bodyAr: string; audience: Audience; banner: boolean;
  startsAt: string; endsAt: string | null; createdAt: string; by: string | null; status: "scheduled" | "live" | "ended"; reads: number;
  /* null only for a row just saved, until the server has counted it */
  reach: number | null;
  endedEarly: boolean; endedBy: string | null;
};
type Data = { announcements: Row[]; shops: ShopNames };
type PastData = { rows: Row[]; shops: ShopNames; page: number; pages: number };
/** What the form sends */
type Body = { titleEn: string; titleAr: string; bodyEn: string; bodyAr: string; audience: Audience; banner: boolean; startsAt: string | null; endsAt: string | null };
type Form = {
  id: string | null; titleEn: string; titleAr: string; bodyEn: string; bodyAr: string;
  audience: AudienceForm; banner: boolean; startsAt: string; endsAt: string;
};

/** An ISO time as the value of a datetime-local field (in this computer's time) */
const toLocal = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const blank = (): Form => ({ id: null, titleEn: "", titleAr: "", bodyEn: "", bodyAr: "", audience: blankAudience(), banner: true, startsAt: toLocal(new Date().toISOString()), endsAt: "" });
const STATUS_TONE: Record<Row["status"], Tone> = { scheduled: "blue", live: "green", ended: "grey" };

export default function AnnouncementsPage() {
  const t = useT();
  const s = useApi<Data>("/api/diwan/announcements");
  const [view, setView] = useState<RunView>("now");
  /* the past grows over time, so it comes 20 at a time, and only once its tab is opened */
  const past = useMore<PastData>(view === "past" ? "/api/diwan/announcements?view=past" : null, (d, n) => (n < d.pages ? `page=${n + 1}` : null));
  /* each batch of the past brings the names of the shops chosen in its own announcements: kept together */
  const [pastShops, setPastShops] = useState<ShopNames>({});
  useEffect(() => {
    if (past.data) setPastShops((m) => ({ ...m, ...past.data!.shops }));
  }, [past.data]);
  const [form, setForm] = useState<Form | null>(null);
  const staff = useStaff();
  const js = useJustSaved<Data, Row>(s.data);
  const reloadBoth = () => {
    s.reload();
    past.reload();
  };

  /* the saved announcement as the list will show it (the server's copy replaces it when the list has loaded again) */
  const saved = (d: Data, id: string | null, b: Body, answered: Row | null) => {
    const wasEdit = !!form?.id;
    setForm(null);
    reloadBoth();
    if (!id) return;
    const prev = d.announcements.find((x) => x.id === id);
    const now = new Date();
    const startsAt = b.startsAt ?? now.toISOString();
    const status: Row["status"] = new Date(startsAt) > now ? "scheduled" : b.endsAt && new Date(b.endsAt) <= now ? "ended" : "live";
    const built: Row = {
      id, titleEn: b.titleEn.trim(), titleAr: b.titleAr.trim(), bodyEn: b.bodyEn.trim(), bodyAr: b.bodyAr.trim(), audience: b.audience, banner: b.banner,
      startsAt, endsAt: b.endsAt, createdAt: prev?.createdAt ?? now.toISOString(), by: prev ? prev.by : (staff?.name ?? null), status,
      reads: prev?.reads ?? 0, reach: reachOf(b.audience, startsAt, d.announcements, prev, prev?.startsAt), endedEarly: false, endedBy: null,
    };
    /* the server's copy when it answered with one, else the row built from what was sent */
    const row = answered?.id === id ? answered : built;
    /* one saved with its end already passed belongs under Past, which the reload above brings it into */
    if (row.status === "ended") return;
    /* the names of the shops chosen in it, which the list may not know until it has loaded again */
    const names = form?.audience.who === "accounts" ? Object.fromEntries(form.audience.shops.map((x) => [x.id, { name: x.name, slug: x.slug ?? null }])) : undefined;
    js.show(row, wasEdit ? t("Saved", "تم الحفظ") : row.status === "scheduled" ? t("Scheduled", "تمت الجدولة") : t("Published", "تم النشر"), names);
  };

  const edit = (r: Row, shops: ShopNames) => {
    setForm({
      id: r.id, titleEn: r.titleEn, titleAr: r.titleAr, bodyEn: r.bodyEn, bodyAr: r.bodyAr,
      audience: audienceForm(r.audience, shops),
      banner: r.banner, startsAt: toLocal(r.startsAt), endsAt: toLocal(r.endsAt),
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  /* a past one as a new announcement: the same words and audience in the form, starting now, no end. The form opens
     above the live and scheduled list, where the new one will be. */
  const copy = (r: Row, shops: ShopNames) => {
    edit(r, shops);
    setForm((f) => f && { ...f, id: null, startsAt: toLocal(new Date().toISOString()), endsAt: "" });
    setView("now");
  };
  /* the same announcement out again from now; the stores that read it already keep it read */
  const startAgain = async (r: Row, endsAt: string | null) => {
    const res = await send(`/api/diwan/announcements/${r.id}`, "PATCH", { restart: true, endsAt });
    if (!res.ok) return t("It did not start. Try again.", "لم يبدأ. حاول مرة أخرى.");
    reloadBoth();
    return "";
  };

  const end = async (r: Row) => {
    const yes = await askConfirm({
      title: t("End this announcement", "إنهاء هذا الإعلان"),
      body: t(`End “${r.titleEn}” now? Merchants stop seeing it. It stays under Past, where you can start it again.`, `إنهاء «${r.titleAr}» الآن؟ لن يراه التجار بعد ذلك. يبقى في «السابقة» ويمكنك تشغيله مجددًا من هناك.`),
      confirm: t("End now", "إنهاء الآن"),
    });
    if (!yes) return;
    await send(`/api/diwan/announcements/${r.id}`, "PATCH", { end: true });
    reloadBoth();
  };
  const remove = async (r: Row) => {
    const yes = await askConfirm({
      title: t("Delete this announcement", "حذف هذا الإعلان"),
      body: t(`Delete “${r.titleEn}”? It disappears from every merchant's bell and its read count is lost.`, `حذف «${r.titleAr}»؟ سيختفي من إشعارات كل التجار ويُفقد عدد القراءات.`),
      confirm: t("Delete", "حذف"),
      danger: true,
    });
    if (!yes) return;
    await send(`/api/diwan/announcements/${r.id}`, "DELETE");
    reloadBoth();
  };

  return (
    <div>
      <PageHead
        title={t("Announcements", "الإعلانات")}
        sub={t("Messages to merchants, in their bell and, if you choose, as a banner on their home page.", "رسائل للتجار تظهر في الإشعارات، وكشريط في صفحتهم الرئيسية إن اخترت ذلك.")}
        actions={!form && <Btn onClick={() => (setForm(blank()), setView("now"))}>{t("New announcement", "إعلان جديد")}</Btn>}
      />

      <RunTabs view={view} setView={setView} label={t("Which announcements", "أي الإعلانات")} />

      {view === "now" ? (
        <Loaded s={s} skeleton={<AnnouncementsSkeleton />}>
          {(raw) => {
            const d = { ...raw, shops: js.names(raw.shops) };
            return (
              <>
                {form && <Editor form={form} setForm={setForm} onSaved={(id, b, row) => saved(d, id, b, row)} />}

                <div className="relative">
                  <SavedNote note={form ? null : js.note} />
                  <div className="space-y-3">
                    {js.rows(d.announcements).length === 0 && <p className={`${card} text-center text-sm text-muted`}>{t("Nothing live or scheduled. Ended ones are under Past.", "لا يوجد إعلان ظاهر أو مجدول. المنتهية في «السابقة».")}</p>}
                    {js.rows(d.announcements).map((r) => (
                      <article key={r.id} id={`row-${r.id}`} className={`${card} ${js.ring(r.id)}`}>
                        <Summary r={r} shops={d.shops} />
                        <div className="mt-3 flex flex-wrap gap-2 border-t border-fg/10 pt-3">
                          <Btn kind="ghost" onClick={() => edit(r, d.shops)}>{t("Edit", "تعديل")}</Btn>
                          {r.status !== "ended" && <Btn kind="ghost" onClick={() => void end(r)}>{t("End now", "إنهاء الآن")}</Btn>}
                          {/* quiet like Delete on Pop-ups and Pages: it asks before deleting, so it needn't be the loudest button */}
                          <Btn kind="ghost" className="!text-red-600" onClick={() => void remove(r)}>{t("Delete", "حذف")}</Btn>
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              </>
            );
          }}
        </Loaded>
      ) : (
        <Loaded s={past} skeleton={<AnnouncementsSkeleton />}>
          {(d) => {
            const shops = { ...pastShops, ...d.shops };
            return (
              <>
                <div className="space-y-3">
                  {d.rows.length === 0 && <p className={`${card} text-center text-sm text-muted`}>{t("No past announcements yet.", "لا توجد إعلانات سابقة بعد.")}</p>}
                  {/* the past is kept as it ran: no editing here, only starting it again or copying it into a new one */}
                  {d.rows.map((r) => (
                    <article key={r.id} className={card}>
                      <Summary r={r} shops={shops} past />
                      <div className="mt-3 flex flex-wrap items-start gap-2 border-t border-fg/10 pt-3">
                        <StartAgain
                          note={t("It shows again from now, at the top of their bell. Stores that read or closed it already won't be told again.", "سيظهر مجددًا من الآن في أعلى الإشعارات. المتاجر التي قرأته أو أغلقته لن تُنبَّه مجددًا.")}
                          start={(endsAt) => startAgain(r, endsAt)}
                        />
                        <Btn kind="ghost" onClick={() => copy(r, shops)}>{t("Copy into a new one", "نسخه إلى إعلان جديد")}</Btn>
                        {/* the history stays unless someone deletes one on purpose, from here (it asks first) */}
                        <Btn kind="ghost" className="ms-auto !text-red-600" onClick={() => void remove(r)}>{t("Delete", "حذف")}</Btn>
                      </div>
                    </article>
                  ))}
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

/** One announcement's words, who it is for, when it runs (or ran) and how many stores read it */
function Summary({ r, shops, past }: { r: Row; shops: ShopNames; past?: boolean }) {
  const t = useT();
  const f = useFmt();
  const audienceOf = useAudienceText();
  return (
    <div className="flex flex-wrap items-start gap-3">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={STATUS_TONE[r.status]}>
            {r.status === "scheduled" ? t("Scheduled", "مجدول") : r.status === "live" ? t("Live", "ظاهر الآن") : r.endedEarly ? t("Ended early", "أُنهي مبكرًا") : t("Ran to its end", "انتهى في موعده")}
          </Badge>
          {r.banner && <Badge tone="primary">{t("Banner", "شريط")}</Badge>}
          <span className="text-xs text-muted">{audienceOf(r.audience, shops)}</span>
        </div>
        <h2 dir="auto" className="mt-2 break-words font-bold ltr:text-left rtl:text-right">{t(r.titleEn, r.titleAr)}</h2>
        <p dir="auto" className="mt-1 line-clamp-3 whitespace-pre-line break-words text-sm text-muted ltr:text-left rtl:text-right">{t(r.bodyEn, r.bodyAr)}</p>
        <p className="mt-2 text-xs text-muted">
          {past ? `${t("Ran", "ظهر")} ` : ""}
          {f.dateTime(r.startsAt)} → {r.endsAt ? f.dateTime(r.endsAt) : t("no end", "بلا نهاية")}
          {r.by ? ` · ${t("by", "بواسطة")} ${r.by}` : ""}
          {past && r.endedBy ? ` · ${t("ended by", "أنهاه")} ${r.endedBy}` : ""}
        </p>
      </div>
      <div className="shrink-0 text-end">
        <p className="whitespace-nowrap text-2xl font-bold tabular-nums">{f.num(r.reads)}<span className="text-sm font-medium text-muted"> / {r.reach == null ? "—" : f.num(r.reach)}</span></p>
        <p className="whitespace-nowrap text-xs text-muted">{t("stores read it", "متجر قرأه")}</p>
      </div>
    </div>
  );
}

function Editor({ form, setForm, onSaved }: { form: Form; setForm: (f: Form | null) => void; onSaved: (id: string | null, body: Body, row: Row | null) => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  /* Save shows the save reaching the server (StatefulButton.tsx); the editor closes once it says "Saved" */
  const saving = useSaveState();
  const once = useCreateOnce();
  const [err, setErr] = useState("");
  /* a message about the form goes as soon as the form is changed: it may be fixed now, and Publish checks again */
  useEffect(() => setErr(""), [form]);
  const [look, setLook] = useState<Look>({ lang: "ar", phone: false });
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm({ ...form, [k]: v });

  const fields: Record<string, string> = {
    titleEn: t("Write the title in English.", "اكتب العنوان بالإنجليزية."),
    titleAr: t("Write the title in Arabic.", "اكتب العنوان بالعربية."),
    bodyEn: t("Write the text in English.", "اكتب النص بالإنجليزية."),
    bodyAr: t("Write the text in Arabic.", "اكتب النص بالعربية."),
    audience: t("Choose who it is for (at least one store).", "اختر لمن هو (متجر واحد على الأقل)."),
    startsAt: t("Check the start date.", "تحقق من تاريخ البداية."),
    endsAt: t("The end must be after the start.", "يجب أن تكون النهاية بعد البداية."),
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    /* a second click while it is being saved does nothing; a new one is made once (useCreateOnce) */
    if (saving.state === "success" || !once.begin()) return;
    setErr("");
    const body: Body = {
      titleEn: form.titleEn, titleAr: form.titleAr, bodyEn: form.bodyEn, bodyAr: form.bodyAr, audience: audienceBody(form.audience), banner: form.banner,
      startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null,
      endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null,
    };
    setBusy(true);
    saving.start();
    const r = form.id ? await send(`/api/diwan/announcements/${form.id}`, "PUT", body) : await send("/api/diwan/announcements", "POST", { ...body, requestKey: once.key(body) });
    setBusy(false);
    once.end();
    if (r.ok && !form.id) once.made();
    saving.finish(r.ok);
    if (!r.ok) return setErr(fields[r.data?.field] ?? t("It was not saved. Try again.", "لم يُحفظ. حاول مرة أخرى."));
    /* an edit keeps its id; a new one has the id the server answered with */
    const id = form.id ?? (r.data?.id ? String(r.data.id) : null);
    saving.afterSaved(() => onSaved(id, body, (r.data?.row as Row | undefined) ?? null));
  };

  const label = "mb-1 block text-sm font-semibold";
  /* the preview: the banner on the home page (when asked for) and the bell, open, with the announcement at the top */
  const L = look.lang;
  const title = (L === "ar" ? form.titleAr : form.titleEn) || (L === "ar" ? "العنوان هنا" : "Your title");
  const text = L === "ar" ? form.bodyAr : form.bodyEn;
  const bellItems = [{ id: "preview", kind: "announcement" as const, read: false, text: title, body: text, when: new Intl.RelativeTimeFormat(L, { numeric: "auto" }).format(-1, "minute") }];
  const tab = content[L].home.summaryTab;
  const banner = form.banner ? <AnnouncementCard lang={L} title={title} body={text} /> : null;
  const toLang = (l: "en" | "ar") => () => setLook({ ...look, lang: l });
  return (
    <form onSubmit={save} className={`${card} mb-6`}>
      <h2 className="mb-4 text-lg font-bold">{form.id ? t("Edit announcement", "تعديل الإعلان") : t("New announcement", "إعلان جديد")}</h2>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div dir="ltr" lang="en">
              <label className={label} htmlFor="ten">Title (English) *</label>
              <input id="ten" className={field} maxLength={120} value={form.titleEn} onChange={(e) => set("titleEn", e.target.value)} onFocus={toLang("en")} />
              <label className={`${label} mt-3`} htmlFor="ben">Text (English) *</label>
              <textarea id="ben" className={area} rows={4} maxLength={2000} value={form.bodyEn} onChange={(e) => set("bodyEn", e.target.value)} onFocus={toLang("en")} />
            </div>
            <div dir="rtl" lang="ar">
              <label className={label} htmlFor="tar">العنوان (بالعربية) *</label>
              <input id="tar" className={field} maxLength={120} value={form.titleAr} onChange={(e) => set("titleAr", e.target.value)} onFocus={toLang("ar")} />
              <label className={`${label} mt-3`} htmlFor="bar">النص (بالعربية) *</label>
              <textarea id="bar" className={area} rows={4} maxLength={2000} value={form.bodyAr} onChange={(e) => set("bodyAr", e.target.value)} onFocus={toLang("ar")} />
            </div>
          </div>

          <AudiencePicker name="who" value={form.audience} onChange={(v) => set("audience", v)} />

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={label} htmlFor="sa">{t("Starts", "يبدأ")}</label>
              <input id="sa" type="datetime-local" className={field} value={form.startsAt} onChange={(e) => set("startsAt", e.target.value)} />
            </div>
            <div>
              <label className={label} htmlFor="ea">{t("Ends (optional)", "ينتهي (اختياري)")}</label>
              <input id="ea" type="datetime-local" className={field} value={form.endsAt} onChange={(e) => set("endsAt", e.target.value)} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={form.banner} onChange={(e) => set("banner", e.target.checked)} />
            {t("Also show as a banner on their home page", "أظهره أيضًا كشريط في صفحتهم الرئيسية")}
          </label>

          {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
          <div className="flex flex-wrap gap-2">
            <SaveBtn type="submit" state={saving.state}>{form.id ? t("Save changes", "حفظ التعديلات") : t("Publish", "نشر")}</SaveBtn>
            <Btn kind="ghost" type="button" onClick={() => setForm(null)}>{t("Cancel", "إلغاء")}</Btn>
          </div>
        </div>

        <div className="min-w-0 xl:sticky xl:top-20 xl:self-start">
          <PreviewPanel
            look={look}
            setLook={setLook}
            caption={form.banner
              ? t("In the bell on every merchant page, and as a banner at the top of their home page until they close it.", "في الإشعارات في كل صفحة، وكشريط أعلى صفحتهم الرئيسية حتى يغلقوه.")
              : t("In the bell on every merchant page (no banner).", "في الإشعارات في كل صفحة (بلا شريط).")}
          >
            <Screens phone={look.phone}>
              {/* a phone's open bell covers the page, so on a phone the banner gets a screen of its own */}
              {look.phone && banner ? (
                <MockDashboard key="home" {...look} active="home" tab={tab} bell={{ unread: 1, items: null }}>
                  {banner}
                  <HomeSketch {...look} />
                </MockDashboard>
              ) : null}
              <MockDashboard key="bell" {...look} active="home" tab={tab} bell={{ unread: 1, items: bellItems }}>
                {!look.phone && banner}
                <HomeSketch {...look} />
              </MockDashboard>
            </Screens>
          </PreviewPanel>
        </div>
      </div>
    </form>
  );
}
