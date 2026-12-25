"use client";

import { useState, useEffect, useRef } from "react";
import { useMakeOnce } from "@/components/useSending";
import { AudiencePicker, audienceBody, audienceForm, blankAudience, useAudienceText, type Audience, type AudienceForm, type ShopNames } from "@/components/diwan/AudiencePicker";
import { askConfirm, tell } from "@/components/diwan/dialogs";
import { ChangedMeanwhile } from "@/components/diwan/ChangedMeanwhile";
import { HomeSketch, MockDashboard, PreviewPanel, Screens, type Look } from "@/components/diwan/MerchantPreview";
import { AnnouncementCard } from "@/components/AnnouncementBanner";
import { content } from "@/components/content";
import { RunTabs, StartAgain, type RunView } from "@/components/diwan/pastRuns";
import { DkIcon } from "@/components/dash/Icon";
import { Accent, Empty, area, Badge, Btn, SaveBtn, card, field, Loaded, LoadMore, PageHead, reachOf, refusedWords, SavedNote, send, useApi, useFmt, useJustSaved, useMore, useStaff, useT, type Tone } from "@/components/diwan/ui";
import { useSaveHold } from "@/components/saveHold";
import { useAskUnsaved, useUnsaved } from "@/components/diwan/useUnsaved";
import { fromJordanBox, toJordanBox, agoOf } from "@/components/jordanTime";
import { WhenBox } from "@/components/diwan/WhenBox";
import { DeletedMeanwhile, movedMeanwhile, saveFail, saveFailWords } from "@/components/diwan/saveFail";
import { useSaveState } from "@/components/saveState";
import { AnnouncementsSkeleton } from "@/components/diwan/skeletons";
import { STAFF_TEXT } from "@/components/limits";

/* Announcements to merchants: written in English and Arabic, for everyone, or chosen shops, shown in the
   merchants' bell (and as a banner on their home page when asked) between a start and an optional end. "Read by" counts
   the shops that opened or dismissed it. Ended ones are kept, under "Past", with who ended them, and can be started again.
   Everything here is live from the database; every change is in the activity log.
   The page follows the redesign mock-up (V.announcements): the editor is always open at the top, the form on
   one side and «هكذا يراها التاجر:» on the other (one bell card that changes as you type), with «نشر» and «حفظ كمسودة».
   A draft is saved for later and never reaches a merchant (server/announce.ts FOR_ACCOUNT). The lists of what is live,
   scheduled, a draft or past follow under it (an app extra the mock-up does not draw). */

type Row = {
  id: string; titleEn: string; titleAr: string; bodyEn: string; bodyAr: string; audience: Audience; banner: boolean;
  startsAt: string; endsAt: string | null; createdAt: string; by: string | null; status: "draft" | "scheduled" | "live" | "ended"; reads: number;
  /* null only for a row just saved, until the server has counted it */
  reach: number | null;
  endedEarly: boolean; endedBy: string | null;
};
type Data = { announcements: Row[]; shops: ShopNames };
type PastData = { rows: Row[]; shops: ShopNames; page: number; pages: number };
/** What the form sends */
type Body = { titleEn: string; titleAr: string; bodyEn: string; bodyAr: string; audience: Audience; banner: boolean; startsAt: string | null; endsAt: string | null; draft?: boolean };
type Form = {
  /* draft: the one being edited is a saved draft (it can be saved as a draft again; a published one can't) */
  id: string | null; draft?: boolean; titleEn: string; titleAr: string; bodyEn: string; bodyAr: string;
  audience: AudienceForm; banner: boolean; startsAt: string; endsAt: string;
  /* the saved announcement the form was filled from, sent with a save */
  was?: Was;
  /* which opening of the editor this is: typing keeps it, a blank form or another announcement gets a new one */
  n: number;
};
type Was = Pick<Row, "titleEn" | "titleAr" | "bodyEn" | "bodyAr" | "audience" | "banner" | "startsAt" | "endsAt"> & { draft: boolean };
const wordsOf = (r: Row): Was => ({
  draft: r.status === "draft", titleEn: r.titleEn, titleAr: r.titleAr, bodyEn: r.bodyEn, bodyAr: r.bodyAr, audience: r.audience, banner: r.banner,
  startsAt: r.startsAt, endsAt: r.endsAt,
});
let opening = 0;

const blank = (): Form => ({ id: null, titleEn: "", titleAr: "", bodyEn: "", bodyAr: "", audience: blankAudience(), banner: true, startsAt: toJordanBox(Date.now()), endsAt: "", n: ++opening });
const STATUS_TONE: Record<Row["status"], Tone> = { draft: "grey", scheduled: "blue", live: "green", ended: "grey" };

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
  /* the editor is always open (the mock-up): a blank form when nothing is being edited */
  const [form, setFormState] = useState<Form>(blank);
  const setForm = (f: Form | null) => setFormState(f ?? blank());
  useUnsaved(form, form.n);
  const askUnsaved = useAskUnsaved();
  /* the top bar's «إعلان جديد» comes here with ?new=1: the editor is already open, so it takes the cursor to the title */
  const editorTop = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("new") !== "1") return;
    editorTop.current?.scrollIntoView({ block: "start" });
    editorTop.current?.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true });
  }, []);
  const staff = useStaff();
  const js = useJustSaved<Data, Row>(s.data);
  const reloadBoth = () => {
    s.reload();
    past.reload();
  };

  /* the saved announcement as the list will show it (the server's copy replaces it when the list has loaded again) */
  const saved = (d: Data | null, id: string | null, b: Body, answered: Row | null, sent: Form) => {
    const wasEdit = !!sent.id && !sent.draft;
    const names = sent.audience.who === "accounts" ? Object.fromEntries(sent.audience.shops.map((x) => [x.id, { name: x.name, slug: x.slug ?? null }])) : undefined;
    /* words typed after the press stay, now as an edit of what was saved; another announcement opened since is left alone */
    setFormState((cur) => (cur === sent ? blank() : cur.n !== sent.n || !id ? cur : { ...cur, id, draft: !!b.draft, was: answered ? wordsOf(answered) : undefined }));
    reloadBoth();
    /* the list never loaded: it is being read again, with the saved one in it */
    if (!id || !d) return;
    const prev = d.announcements.find((x) => x.id === id);
    const now = new Date();
    const startsAt = b.startsAt ?? now.toISOString();
    const status: Row["status"] = b.draft ? "draft" : new Date(startsAt) > now ? "scheduled" : b.endsAt && new Date(b.endsAt) <= now ? "ended" : "live";
    const built: Row = {
      id, titleEn: b.titleEn.trim(), titleAr: b.titleAr.trim(), bodyEn: b.bodyEn.trim(), bodyAr: b.bodyAr.trim(), audience: b.audience, banner: b.banner,
      startsAt, endsAt: b.endsAt, createdAt: prev?.createdAt ?? now.toISOString(), by: prev ? prev.by : (staff?.name ?? null), status,
      reads: prev?.reads ?? 0, reach: reachOf(b.audience, startsAt, d.announcements, prev, prev?.startsAt), endedEarly: false, endedBy: null,
    };
    /* the server's copy when it answered with one, else the row built from what was sent */
    const row = answered?.id === id ? answered : built;
    /* one saved with its end already passed belongs under Past, which the reload above brings it into */
    if (row.status === "ended") return;
    /* `names`: the shops chosen in it, which the list may not know until it has loaded again */
    js.show(row, row.status === "draft" ? t("Draft saved", "حُفظت المسودة") : wasEdit ? t("Saved", "تم الحفظ") : row.status === "scheduled" ? t("Scheduled", "تمت الجدولة") : t("Published", "تم النشر"), names);
  };

  const edit = (r: Row, shops: ShopNames) => {
    setForm({
      id: r.id, draft: r.status === "draft", titleEn: r.titleEn, titleAr: r.titleAr, bodyEn: r.bodyEn, bodyAr: r.bodyAr,
      audience: audienceForm(r.audience, shops),
      banner: r.banner, startsAt: toJordanBox(r.startsAt), endsAt: toJordanBox(r.endsAt), was: wordsOf(r), n: ++opening,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  /* a past one as a new announcement: the same words and audience in the form, starting now, no end. The form opens
     above the live and scheduled list, where the new one will be. */
  const copy = (r: Row, shops: ShopNames) => {
    edit(r, shops);
    setFormState((f) => ({ ...f, id: null, draft: false, was: undefined, startsAt: toJordanBox(Date.now()), endsAt: "" }));
    setView("now");
  };
  /* the same announcement out again from now; the stores that read it already keep it read */
  const startAgain = async (r: Row, endsAt: string | null) => {
    const res = await send(`/api/diwan/announcements/${r.id}`, "PATCH", { restart: true, endsAt, was: wordsOf(r) });
    /* changed, started again or deleted by someone else meanwhile: said over the list as it is now */
    const why = movedMeanwhile(t, res);
    if (why) {
      reloadBoth();
      void tell({ title: why });
      return "";
    }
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
    const res = await send(`/api/diwan/announcements/${r.id}`, "PATCH", { end: true });
    reloadBoth();
    /* 404: it ended or was deleted meanwhile, as the list now shows */
    if (!res.ok && res.status !== 404) await tell({ title: refusedWords(t, res) ?? t("It didn't end. Merchants still see it. Try again.", "لم يُنهَ الإعلان وما زال التجار يرونه. حاول مجددًا.") });
  };
  const remove = async (r: Row) => {
    const yes = await askConfirm({
      title: t("Delete this announcement", "حذف هذا الإعلان"),
      body: t(`Delete “${r.titleEn}”? It disappears from every merchant's bell and its read count is lost.`, `حذف «${r.titleAr}»؟ سيختفي من إشعارات كل التجار ويُفقد عدد القراءات.`),
      confirm: t("Delete", "حذف"),
      danger: true,
    });
    if (!yes) return;
    const go = async () => {
      const res = await send(`/api/diwan/announcements/${r.id}`, "DELETE");
      /* the editor empties when it was open on this one */
      if (res.ok || res.status === 404) setFormState((cur) => (cur.id === r.id ? blank() : cur));
      reloadBoth();
      if (!res.ok && res.status !== 404) await tell({ title: refusedWords(t, res) ?? t("It couldn't be deleted. Try again.", "تعذّر الحذف. حاول مجددًا.") });
    };
    if (form.id === r.id) askUnsaved(() => void go());
    else await go();
  };

  return (
    <div>
      <PageHead
        title={t("Announcements", "الإعلانات")}
        headline={
          <>
            {t("A message ", "رسالة ")}
            <Accent>{t("to every merchant", "لكل التجار")}</Accent>
          </>
        }
        sub={t("Type and see how it shows in the merchant's bell.", "اكتب وشاهد كيف تظهر في جرس التاجر.")}
      />

      <div ref={editorTop} className="scroll-mt-24">
        <Editor form={form} setForm={setForm} onSaved={(id, b, row, sent) => saved(s.data ?? null, id, b, row, sent)} onGone={reloadBoth} onLoad={(r) => edit(r, { ...s.data?.shops, ...pastShops, ...Object.fromEntries(form.audience.shops.map((x) => [x.id, x])) })} />
      </div>

      <RunTabs view={view} setView={setView} label={t("Which announcements", "أي الإعلانات")} />

      {view === "now" ? (
        <Loaded s={s} skeleton={<AnnouncementsSkeleton />}>
          {(raw) => {
            const d = { ...raw, shops: js.names(raw.shops) };
            return (
              <>
                <div className="relative">
                  <SavedNote note={js.note} />
                  <div className="space-y-3">
                    {js.rows(d.announcements).length === 0 && <Empty title={t("Nothing live, scheduled or in draft. Ended ones are under Past.", "لا يوجد إعلان ظاهر أو مجدول أو مسودة. المنتهية في «السابقة».")} />}
                    {js.rows(d.announcements).map((r) => (
                      <article key={r.id} id={`row-${r.id}`} className={`${card} ${js.ring(r.id)}`}>
                        <Summary r={r} shops={d.shops} />
                        <div className="mt-3 flex flex-wrap gap-2 border-t border-fg/10 pt-3">
                          <Btn kind="ghost" onClick={() => askUnsaved(() => edit(r, d.shops))}>{t("Edit", "تعديل")}</Btn>
                          {r.status !== "ended" && r.status !== "draft" && <Btn kind="ghost" onClick={() => void end(r)}>{t("End now", "إنهاء الآن")}</Btn>}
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
                  {d.rows.length === 0 && <Empty title={t("No past announcements yet.", "لا توجد إعلانات سابقة بعد.")} />}
                  {/* the past is kept as it ran: no editing here, only starting it again or copying it into a new one */}
                  {d.rows.map((r) => (
                    <article key={r.id} className={card}>
                      <Summary r={r} shops={shops} past />
                      <div className="mt-3 flex flex-wrap items-start gap-2 border-t border-fg/10 pt-3">
                        <StartAgain
                          note={t("It shows again from now, at the top of their bell. Stores that read or closed it already won't be told again.", "سيظهر مجددًا من الآن في أعلى الإشعارات. المتاجر التي قرأته أو أغلقته لن تُنبَّه مجددًا.")}
                          start={(endsAt) => startAgain(r, endsAt)}
                        />
                        <Btn kind="ghost" onClick={() => askUnsaved(() => copy(r, shops))}>{t("Copy into a new one", "نسخه إلى إعلان جديد")}</Btn>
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
            {r.status === "draft" ? t("Draft", "مسودة") : r.status === "scheduled" ? t("Scheduled", "مجدول") : r.status === "live" ? t("Live", "ظاهر الآن") : r.endedEarly ? t("Ended early", "أُنهي مبكرًا") : t("Ran to its end", "انتهى في موعده")}
          </Badge>
          {r.banner && <Badge tone="primary">{t("Banner", "شريط")}</Badge>}
          <span className="text-xs text-muted">{audienceOf(r.audience, shops)}</span>
        </div>
        {/* a draft may have one language only: it shows the other rather than nothing */}
        <h2 dir="auto" className="mt-2 break-words font-bold ltr:text-left rtl:text-right">{t(r.titleEn || r.titleAr, r.titleAr || r.titleEn)}</h2>
        <p dir="auto" className="mt-1 line-clamp-3 whitespace-pre-line break-words text-sm text-muted ltr:text-left rtl:text-right">{t(r.bodyEn || r.bodyAr, r.bodyAr || r.bodyEn)}</p>
        <p className="mt-2 text-xs text-muted">
          {past ? `${t("Ran", "ظهر")} ` : ""}
          {f.dateTime(r.startsAt)} <span role="img" aria-label={t("to", "إلى")} className="rtl:inline-block rtl:-scale-x-100">→</span> {r.endsAt ? f.dateTime(r.endsAt) : t("no end", "بلا نهاية")}
          {r.by ? ` · ${t("by", "بواسطة")} ${r.by}` : ""}
          {past && r.endedBy ? ` · ${t("ended by", "أنهاه")} ${r.endedBy}` : ""}
        </p>
      </div>
      <div className="shrink-0 text-end">
        <p className="whitespace-nowrap text-2xl font-bold tabular-nums">{f.num(r.reads)}<span className="text-sm font-medium text-muted"> / {r.reach == null ? "-" : f.num(r.reach)}</span></p>
        <p className="whitespace-nowrap text-xs text-muted">{t("stores read it", "متجر قرأه")}</p>
      </div>
    </div>
  );
}

function Editor({ form, setForm, onSaved, onGone, onLoad }: {
  form: Form; setForm: (f: Form | null) => void; onSaved: (id: string | null, body: Body, row: Row | null, sent: Form) => void; onGone: () => void;
  /* fills the form with the announcement as another staff member left it */
  onLoad: (r: Row) => void;
}) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const going = useRef(false);
  /* Save shows the save reaching the server (StatefulButton.tsx); the editor empties once it says "Saved". «نشر» and
     «حفظ كمسودة» each have their own, so only the one pressed turns */
  const saving = useSaveState();
  const drafting = useSaveState();
  /* nothing typed while it saves, or as it closes, is lost: the fields wait */
  const hold = useSaveHold<HTMLFormElement>(saving.state === "loading" || saving.state === "success" || drafting.state === "loading" || drafting.state === "success");
  const makeOnce = useMakeOnce(form.n);
  useUnsaved(null, 0, busy || saving.state === "success" || drafting.state === "success");
  const askUnsaved = useAskUnsaved();
  const [err, setErr] = useState("");
  /* a message about the form goes as soon as the form is changed: it may be fixed now, and Publish checks again */
  useEffect(() => setErr(""), [form]);
  /* what another staff member saved since this one was opened: said until it is loaded or saved again */
  const [newer, setNewer] = useState<Row | null>(null);
  /* the saved one was deleted while it was open here: the form goes on as a new one */
  const [gone, setGone] = useState(false);
  useEffect(() => (setNewer(null), setGone(false)), [form.n]);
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

  /* draft: «حفظ كمسودة» (a title in one language is enough; it never reaches a merchant). Otherwise «نشر». */
  const save = async (e: React.FormEvent | null, draft = false) => {
    e?.preventDefault();
    const st = draft ? drafting : saving;
    /* a second click while it is being saved does nothing (a new one is made once: useMakeOnce) */
    if (saving.state === "success" || drafting.state === "success" || going.current) return;
    going.current = true;
    setErr("");
    setNewer(null);
    setGone(false);
    const body: Body = {
      titleEn: form.titleEn, titleAr: form.titleAr, bodyEn: form.bodyEn, bodyAr: form.bodyAr, audience: audienceBody(form.audience), banner: form.banner,
      startsAt: fromJordanBox(form.startsAt),
      endsAt: fromJordanBox(form.endsAt),
      draft,
    };
    setBusy(true);
    st.start();
    const change = (id: string, was: Was | undefined) => send(`/api/diwan/announcements/${id}`, "PUT", { ...body, was });
    const r = form.id ? await change(form.id, form.was) : await makeOnce("/api/diwan/announcements", body, send, (made) => change(made.id, made.row ? wordsOf(made.row) : undefined));
    setBusy(false);
    going.current = false;
    st.finish(r.ok);
    if (!r.ok) {
      if (r.data?.result === "changed" && r.data.row) return setNewer(r.data.row);
      if (r.status === 404 && form.id) {
        setGone(true);
        setForm({ ...form, id: null, draft: false, was: undefined });
        return onGone();
      }
      /* publishing starts it now at the earliest, so an end that has passed while it waited is refused too */
      const passed = !draft && (form.draft || !form.id) && r.data?.field === "endsAt" && !!body.endsAt && new Date(body.endsAt) <= new Date();
      return setErr(
        draft && r.data?.field === "titleEn"
          ? t("Write a title first, in either language.", "اكتب عنوانًا أولًا، بأي لغة.")
          : passed
            ? t("The end has already passed. It goes out from now when published, so choose a later end.", "موعد النهاية مضى. يبدأ من الآن عند النشر، فاختر نهاية لاحقة.")
            : fields[r.data?.field] ?? saveFailWords(t, saveFail(r)),
      );
    }
    /* an edit keeps its id; a new one has the id the server answered with */
    const id = form.id ?? (r.data?.id ? String(r.data.id) : null);
    st.afterSaved(() => onSaved(id, body, (r.data?.row as Row | undefined) ?? null, form));
  };

  const label = "mb-1 block text-sm font-semibold";
  /* the preview: the banner on the home page (when asked for) and the bell, open, with the announcement at the top */
  const L = look.lang;
  const title = (L === "ar" ? form.titleAr : form.titleEn) || (L === "ar" ? "العنوان هنا" : "Your title");
  const text = L === "ar" ? form.bodyAr : form.bodyEn;
  const bellItems = [{ id: "preview", kind: "announcement" as const, read: false, text: title, body: text, when: agoOf(1, "minute", L) }];
  const tab = content[L].home.summaryTab;
  const banner = form.banner ? <AnnouncementCard lang={L} title={title} body={text} /> : null;
  const toLang = (l: "en" | "ar") => () => setLook({ ...look, lang: l });
  /* the bell card's words follow the language being typed (the field in focus), the placeholder when still empty */
  const bellTitle = (L === "ar" ? form.titleAr : form.titleEn) || (L === "ar" ? "العنوان هنا" : "Your title");
  const bellText = (L === "ar" ? form.bodyAr : form.bodyEn) || (L === "ar" ? "النص هنا" : "Your text");
  /* Cancel only when there is something to drop: an edit, or words typed */
  const dirty = !!(form.id || form.titleEn || form.titleAr || form.bodyEn || form.bodyAr);
  const published = !!form.id && !form.draft;
  return (
    <form ref={hold} onSubmit={(e) => void save(e)} className="mb-8 grid gap-[18px] xl:grid-cols-2">
      {/* the form */}
      <section className={`${card} min-w-0 space-y-4`}>
          {form.id && <h2 className="text-[16px] font-semibold">{form.draft ? t("Edit draft", "تعديل المسودة") : t("Edit announcement", "تعديل الإعلان")}</h2>}
          {/* both languages, the staff member's own first (the mock-up draws one language only) */}
          <div className="grid gap-4">
            <div dir="ltr" lang="en" className={t("", "order-2")}>
              <label className={label} htmlFor="ten">Title (English) *</label>
              <input id="ten" className={field} maxLength={STAFF_TEXT.announceTitle} value={form.titleEn} onChange={(e) => set("titleEn", e.target.value)} onFocus={toLang("en")} />
              <label className={`${label} mt-3`} htmlFor="ben">Text (English) *</label>
              <textarea id="ben" className={area} rows={4} maxLength={STAFF_TEXT.announceBody} value={form.bodyEn} onChange={(e) => set("bodyEn", e.target.value)} onFocus={toLang("en")} />
            </div>
            <div dir="rtl" lang="ar">
              <label className={label} htmlFor="tar">العنوان (بالعربية) *</label>
              <input id="tar" className={field} maxLength={STAFF_TEXT.announceTitle} value={form.titleAr} onChange={(e) => set("titleAr", e.target.value)} onFocus={toLang("ar")} />
              <label className={`${label} mt-3`} htmlFor="bar">النص (بالعربية) *</label>
              <textarea id="bar" className={area} rows={4} maxLength={STAFF_TEXT.announceBody} value={form.bodyAr} onChange={(e) => set("bodyAr", e.target.value)} onFocus={toLang("ar")} />
            </div>
          </div>

          <AudiencePicker name="who" value={form.audience} onChange={(v) => set("audience", v)} />

          <div className="grid gap-4 sm:grid-cols-2">
            <WhenBox id="sa" label={t("Starts", "يبدأ")} value={form.startsAt} onChange={(v) => set("startsAt", v)} />
            <WhenBox id="ea" label={t("Ends (optional)", "ينتهي (اختياري)")} value={form.endsAt} onChange={(v) => set("endsAt", v)} />
          </div>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={form.banner} onChange={(e) => set("banner", e.target.checked)} />
            {t("Also show as a banner on their home page", "أظهره أيضًا كشريط في صفحتهم الرئيسية")}
          </label>

          {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
          {gone && <DeletedMeanwhile />}
          {newer && <p><ChangedMeanwhile onLoad={() => onLoad(newer)} /></p>}
          {/* «نشر» black, «حفظ كمسودة» white with a line. One already published can't go back to a draft. */}
          <div className="flex flex-wrap gap-2">
            <SaveBtn type="submit" state={saving.state} disabled={busy && saving.state === "idle"}>{published ? t("Save changes", "حفظ التعديلات") : t("Publish", "نشر")}</SaveBtn>
            {!published && (
              <SaveBtn kind="ghost" type="button" state={drafting.state} disabled={busy && drafting.state === "idle"} onClick={() => void save(null, true)}>
                {t("Save draft", "حفظ كمسودة")}
              </SaveBtn>
            )}
            {dirty && <Btn kind="ghost" type="button" onClick={() => askUnsaved(() => setForm(null))}>{t("Cancel", "إلغاء")}</Btn>}
          </div>
      </section>

      <div className="min-w-0 space-y-[18px] xl:sticky xl:top-20 xl:self-start">
        {/* «هكذا يراها التاجر:»: the soft card with one white bell card, changing as you type */}
        <section className="rounded-[18px] bg-dk-soft p-5" aria-live="polite">
          <p className="mb-2.5 text-[12px] text-dk-muted">{t("How merchants see it:", "هكذا يراها التاجر:")}</p>
          <div dir={L === "ar" ? "rtl" : "ltr"} lang={L} className="max-w-[360px] rounded-[16px] bg-white p-4 shadow-[var(--dk-shadow)]">
            <div className="flex gap-2.5">
              <DkIcon name="bell" size={22} />
              <div className="min-w-0">
                <b className="block break-words font-display">{bellTitle}</b>
                <p className="mt-1 line-clamp-4 whitespace-pre-line break-words text-[13px] text-dk-muted">{bellText}</p>
              </div>
            </div>
          </div>
        </section>
        {/* the whole merchant dashboard, on a computer or a phone, with the banner (an app extra kept from before) */}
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
    </form>
  );
}
