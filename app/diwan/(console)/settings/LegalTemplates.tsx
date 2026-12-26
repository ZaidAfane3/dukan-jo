"use client";

import { useEffect, useState } from "react";
import { sendChange } from "@/components/sendChange";
import { LEGAL_PAGES, LIMITS, type Bi } from "@/components/diwan/platformSettings";
import { Dialog } from "@/components/diwan/dialogs";
import { Btn, SaveBtn, card, field, send, useFmt, useT } from "@/components/diwan/ui";
import { useSaveState } from "@/components/saveState";
import { ChangedMeanwhile } from "@/components/diwan/ChangedMeanwhile";
import { NotSaved, saveFail, type SaveFail } from "@/components/diwan/saveFail";
import { PASSWORD } from "@/components/safe";
import { type Entry, useSaver } from "./parts";

/* English and Arabic of one line, side by side */
function BiInputs({ id, value, onChange, max, labels }: { id: string; value: Bi; onChange: (v: Bi) => void; max: number; labels: [string, string] }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <div>
        <label htmlFor={`${id}-en`} className="mb-1 block text-xs text-muted">{labels[0]}</label>
        <input id={`${id}-en`} dir="ltr" className={field} maxLength={max} value={value.en} onChange={(x) => onChange({ ...value, en: x.target.value })} />
      </div>
      <div>
        <label htmlFor={`${id}-ar`} className="mb-1 block text-xs text-muted">{labels[1]}</label>
        <input id={`${id}-ar`} dir="rtl" className={field} maxLength={max} value={value.ar} onChange={(x) => onChange({ ...value, ar: x.target.value })} />
      </div>
    </div>
  );
}

/* only for a page whose saved title is empty: the same names the starting pages have (platformSettings.ts LEGAL_DEFAULTS),
   so a page is never called two different things */
const LEGAL_NAMES = { returns: ["Return and exchange policy", "سياسة الاستبدال والاسترجاع"], terms: ["Terms and conditions", "الشروط والأحكام"], privacy: ["Privacy policy", "سياسة الخصوصية"] } as const;

const LockIcon = ({ open = false }: { open?: boolean }) => (
  <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="4.5" y="10.5" width="15" height="10" rx="2" />
    <path d={open ? "M8 10.5V7a4 4 0 0 1 7.6-1.7" : "M8 10.5V7a4 4 0 0 1 8 0v3.5"} />
  </svg>
);

/* What the server answered when unlocking or saving, in words */
type LockProblem = "wrong" | "no-password" | "slow-down" | "owner-only" | "no-session" | "locked" | "failed";

const SERVER_PROBLEMS = ["wrong", "no-password", "slow-down", "owner-only", "no-session"] as const;

/* The policy templates: the text of every store's return, terms and privacy policy while «استخدم السياسة التلقائية» is
   on (platformSettings.ts pagesForShow), and the filled copy a store live before 13 Dec 2026 started with
   (server/legalPages.ts). Locked by default: changing them changes what those policies say in every such store at once, so only an owner can unlock them, by typing his own password again (checked by the server, which remembers it
   on this sign-in for 10 minutes and refuses to save without it). Saving locks them again, and so does leaving the page. */
export function LegalTemplates({ e, legal }: { e: Entry<"store_legal_templates">; legal: { owner: boolean; hasPassword: boolean } }) {
  const t = useT();
  const f = useFmt();
  const s = useSaver("store_legal_templates", e);
  const [unlocked, setUnlocked] = useState(false);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<LockProblem | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "saved" | SaveFail>("idle");
  /* "Save and lock" shows the save reaching the server (StatefulButton.tsx); the pages lock once it says so */
  const button = useSaveState();
  const info = s.info;
  /* the saved pages, to go back to when locking without saving */
  const kept = s.fill.value;

  /* leaving the page (or locking) forgets the unlock on the server too */
  useEffect(() => {
    if (!unlocked) return;
    const lock = () => void sendChange("/api/diwan/settings/unlock", "DELETE", undefined, { fresh: true, leaving: true });
    window.addEventListener("pagehide", lock);
    /* the server's unlock lasts 10 minutes: the page locks itself at the same time */
    const timer = setTimeout(() => {
      setUnlocked(false);
      setProblem("locked");
    }, 10 * 60_000);
    return () => {
      window.removeEventListener("pagehide", lock);
      clearTimeout(timer);
      lock();
    };
  }, [unlocked]);
  /* locked again without a save: the unsaved changes go */
  useEffect(() => {
    if (!unlocked) {
      s.setValue(kept);
      s.load();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unlocked]);

  const save = async () => {
    if (button.state === "success") return;
    setState("busy");
    button.start();
    s.starts();
    setProblem(null);
    const r = await send("/api/diwan/settings", "PUT", { key: "store_legal_templates", value: s.value, was: s.was.current });
    if (r.ok) {
      s.kept(r.data.value);
      setState("saved");
      button.finish(true);
      button.afterSaved(() => setUnlocked(false));
      setTimeout(() => setState((x) => (x === "saved" ? "idle" : x)), 3000);
      return;
    }
    button.finish(false);
    if (r.status === 409 && r.data?.result === "changed") {
      s.refused(r.data);
      return setState("idle");
    }
    setState(r.status === 403 ? "idle" : saveFail(r));
    if (r.status === 403) {
      /* the unlock ran out, or this staff member may not change them: locked again, the changes are not kept */
      setUnlocked(false);
      setProblem(r.data?.result === "owner-only" ? "owner-only" : "locked");
    }
  };

  const problemText = (p: LockProblem) =>
    ({
      wrong: t("That password is not right.", "كلمة المرور غير صحيحة."),
      "no-password": t("This account has no password, so it can't unlock these pages. Sign in with an owner account that has a password.", "هذا الحساب بلا كلمة مرور، لذلك لا يستطيع فتح قفل هذه الصفحات. سجّل الدخول بحساب مالك له كلمة مرور."),
      "slow-down": t("Too many tries. Wait 15 minutes, then try again.", "محاولات كثيرة. انتظر 15 دقيقة ثم حاول مجددًا."),
      "owner-only": t("Only an owner can change these.", "يستطيع المالك فقط تغيير هذه الصفحات."),
      "no-session": t("Your sign-in can't hold the unlock. Sign out, sign in again and try once more.", "جلستك لا تحتفظ بفتح القفل. سجّل الخروج ثم الدخول وحاول مرة أخرى."),
      locked: t("Locked again: an unlock lasts 10 minutes. Your changes were not saved; unlock to change them again.", "أُعيد القفل: فتح القفل يدوم 10 دقائق. لم تُحفظ تغييراتك؛ افتح القفل لتغييرها مجددًا."),
      failed: t("Couldn't unlock. Try again.", "تعذّر فتح القفل. حاول مجددًا."),
    })[p];

  return (
    <section className={card}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <span className={unlocked ? "text-amber-700" : "text-muted"}><LockIcon open={unlocked} /></span>
            {t("Store legal pages", "الصفحات القانونية للمتاجر")}
          </h2>
          <p className="mt-0.5 text-sm text-muted">{t("The text of the return, terms and privacy policies in a store that turns on «Use automated policy»: a change here reaches those stores' policies at once. A policy the merchant writes himself keeps his text, and a store that went live before 13 Dec 2026 keeps the copy it started with.", "نص سياسات الاسترجاع والأحكام والخصوصية في المتجر الذي يشغّل «استخدم السياسة التلقائية»: يصل التغيير هنا إلى سياسات هذه المتاجر فورًا. السياسة التي يكتبها التاجر بنفسه تحتفظ بنصه، والمتجر المنشور قبل 13 ديسمبر 2026 يحتفظ بالنسخة التي بدأ بها.")}</p>
        </div>
        {!unlocked && legal.owner && (
          <Btn kind="ghost" onClick={() => { setProblem(null); setAsking(true); }}>
            <LockIcon open />
            {t("Unlock to edit", "فتح القفل للتعديل")}
          </Btn>
        )}
      </div>

      {unlocked ? (
        <p role="status" className="mt-4 rounded-xl bg-amber-500/10 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-500/30">
          {t("Unlocked for 10 minutes. Saving changes the policies of every store that uses «Use automated policy» at once, live stores too (a policy the merchant writes himself, and a store that went live before 13 Dec 2026, keep theirs), and locks them again.", "مفتوحة لمدة 10 دقائق. الحفظ يغيّر فورًا سياسات كل متجر يشغّل «استخدم السياسة التلقائية»، والمتاجر المنشورة أيضًا (السياسة التي يكتبها التاجر بنفسه، والمتجر المنشور قبل 13 ديسمبر 2026، يحتفظان بنصّيهما)، ويعيد قفلها.")}
        </p>
      ) : (
        <p className="mt-4 flex items-start gap-2 rounded-xl bg-soft px-3 py-2 text-sm ring-1 ring-fg/10">
          <span className="mt-0.5 shrink-0 text-muted"><LockIcon /></span>
          <span>
            {t("Locked: changing these changes the policies of every store that uses «Use automated policy» at once, live stores too.", "مقفلة: تغييرها يغيّر فورًا سياسات كل متجر يشغّل «استخدم السياسة التلقائية»، والمتاجر المنشورة أيضًا.")}
            {!legal.owner && <strong className="ms-1 font-semibold">{t("Only an owner can change these.", "يستطيع المالك فقط تغيير هذه الصفحات.")}</strong>}
          </span>
        </p>
      )}
      {problem && !asking && <p role="alert" className="mt-3 text-sm text-red-600">{problemText(problem)}</p>}

      <div className="mt-4 space-y-3">
        {LEGAL_PAGES.map((k) => {
          const page = s.value[k];
          /* the page's name, from one source: its saved title in the staff's language (the saved one, so it stays put
             while the title is being edited), or the starting name when that title is empty */
          const savedTitle = kept[k]?.title ?? page.title;
          const name = t(savedTitle.en.trim() || LEGAL_NAMES[k][0], savedTitle.ar.trim() || LEGAL_NAMES[k][1]);
          const set = (v: Partial<typeof page>) => s.setValue({ ...s.value, [k]: { ...page, ...v } });
          if (!unlocked)
            return (
              <div key={k} className="rounded-xl border border-fg/10 p-3">
                {/* the page's name once, as its heading. The other language's title shows above its text only when it is
                    neither the heading nor already the text's first line (the starting texts begin with their title). */}
                <h3 className="text-sm font-semibold">{name}</h3>
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  {(["en", "ar"] as const).map((l) => (
                    <div key={l} dir={l === "ar" ? "rtl" : "ltr"} lang={l} className="min-w-0">
                      {(() => {
                        const own = page.title[l].trim();
                        const shown = own && own !== name && !page.body[l].trimStart().startsWith(own);
                        return shown ? <p className="text-xs font-medium text-muted">{own}</p> : null;
                      })()}
                      <p
                        tabIndex={0}
                        aria-label={`${name} (${l === "ar" ? t("Arabic", "عربي") : t("English", "إنجليزي")})`}
                        className="mt-1 max-h-40 overflow-y-auto whitespace-pre-line rounded-lg bg-soft/60 p-2.5 text-[13px] leading-relaxed text-fg/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        {page.body[l]}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            );
          return (
            /* the save locks these pages again, so nothing is typed into them while it runs */
            <fieldset key={k} disabled={state === "busy" || button.state === "success"} className="space-y-3 rounded-xl border border-fg/10 p-3">
              <legend className="px-1 text-sm font-semibold">{name}</legend>
              <BiInputs id={`legal-${k}`} value={page.title} onChange={(title) => set({ title })} max={LIMITS.legalTitle} labels={[t("Title (English)", "العنوان (إنجليزي)"), t("Title (Arabic)", "العنوان (عربي)")]} />
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <label htmlFor={`legal-${k}-ben`} className="mb-1 block text-xs text-muted">{t("Text (English)", "النص (إنجليزي)")}</label>
                  <textarea id={`legal-${k}-ben`} dir="ltr" rows={8} className={`${field} h-auto py-2`} maxLength={LIMITS.legalBody} value={page.body.en} onChange={(x) => set({ body: { ...page.body, en: x.target.value } })} />
                </div>
                <div>
                  <label htmlFor={`legal-${k}-bar`} className="mb-1 block text-xs text-muted">{t("Text (Arabic)", "النص (عربي)")}</label>
                  <textarea id={`legal-${k}-bar`} dir="rtl" rows={8} className={`${field} h-auto py-2`} maxLength={LIMITS.legalBody} value={page.body.ar} onChange={(x) => set({ body: { ...page.body, ar: x.target.value } })} />
                </div>
              </div>
            </fieldset>
          );
        })}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        {unlocked && (
          <>
            <SaveBtn onClick={save} state={button.state} successText={t("Saved and locked", "حُفظت وقُفلت")}>{t("Save and lock", "حفظ وقفل")}</SaveBtn>
            <Btn kind="ghost" onClick={() => setUnlocked(false)} disabled={state === "busy" || button.state === "success"}>{t("Lock without saving", "قفل دون حفظ")}</Btn>
          </>
        )}
        <NotSaved state={state} />
        {s.state === "changed" && <ChangedMeanwhile onLoad={s.load} />}
        <span className="ms-auto text-xs text-muted">
          {info.updatedAt ? t(`Changed ${f.dateTime(info.updatedAt)}${info.by ? ` by ${info.by}` : ""}`, `عُدّل ${f.dateTime(info.updatedAt)}${info.by ? ` بواسطة ${info.by}` : ""}`) : t("Never changed: the starting value", "لم يُعدّل: القيمة الأولى")}
        </span>
      </div>

      {asking && (
        <UnlockDialog
          hasPassword={legal.hasPassword}
          problemText={problemText}
          onClose={() => setAsking(false)}
          onUnlocked={() => {
            setAsking(false);
            setProblem(null);
            setState("idle");
            setUnlocked(true);
          }}
        />
      )}
    </section>
  );
}

/* Asks the signed-in owner for his own password; the server checks it (POST /api/diwan/settings/unlock) */
function UnlockDialog({ hasPassword, problemText, onClose, onUnlocked }: {
  hasPassword: boolean; problemText: (p: LockProblem) => string; onClose: () => void; onUnlocked: () => void;
}) {
  const t = useT();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<LockProblem | null>(null);
  const submit = async () => {
    if (!hasPassword || !password || busy) return;
    setBusy(true);
    setProblem(null);
    const r = await send("/api/diwan/settings/unlock", "POST", { password }, { fresh: true });
    setBusy(false);
    setPassword("");
    if (r.ok) return onUnlocked();
    const why = r.data?.result;
    setProblem((SERVER_PROBLEMS as readonly string[]).includes(why) ? (why as LockProblem) : "failed");
  };
  return (
    <Dialog
      title={t("Unlock the store legal pages", "فتح قفل الصفحات القانونية للمتاجر")}
      body={
        hasPassword
          ? t("Type your own Diwan password. The pages stay unlocked for 10 minutes or until you save.", "اكتب كلمة مرورك في الديوان. تبقى الصفحات مفتوحة 10 دقائق أو حتى تحفظ.")
          : t("Unlocking needs your own Diwan password.", "فتح القفل يحتاج إلى كلمة مرورك في الديوان.")
      }
      onClose={onClose}
      onSubmit={submit}
      busy={busy}
      footer={
        hasPassword ? (
          <>
            <Btn type="button" kind="ghost" onClick={onClose} disabled={busy}>{t("Cancel", "إلغاء")}</Btn>
            <Btn type="submit" disabled={!password || busy}>{busy ? t("Checking…", "جارٍ التحقق…") : t("Unlock", "فتح القفل")}</Btn>
          </>
        ) : (
          <Btn type="button" onClick={onClose}>{t("Close", "إغلاق")}</Btn>
        )
      }
    >
      {hasPassword ? (
        <>
          <label htmlFor="legal-unlock-pw" className="mb-1 block text-sm font-medium">{t("Your password", "كلمة مرورك")}</label>
          <input
            id="legal-unlock-pw"
            data-autofocus
            type="password"
            autoComplete="current-password"
            maxLength={PASSWORD.max}
            dir="ltr"
            className={field}
            value={password}
            onChange={(x) => setPassword(x.target.value)}
            aria-invalid={problem === "wrong"}
            aria-describedby={problem ? "legal-unlock-problem" : undefined}
          />
          {problem && <p id="legal-unlock-problem" role="alert" className="mt-2 text-sm text-red-600">{problemText(problem)}</p>}
        </>
      ) : (
        <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-700 ring-1 ring-red-500/25">
          {problemText("no-password")}
        </p>
      )}
    </Dialog>
  );
}
