"use client";

import { useCatalog } from "./catalog";
import { usePublicSettings } from "./platformPublic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { brandName } from "./content";
import { dateText } from "./jordanTime";
import { DashboardBar } from "./DashboardBar";
import { usePrefs } from "./Prefs";
import { PreviewEye, PreviewWindow } from "./ThemePopup";
import { ThemePreview } from "./ThemePreview";
import { Skeleton } from "./Skeleton";
import { themeWords } from "./themesContent";
import { Glyph, TwoTone } from "./themeIcons";
import { btnBad, btnGhost, btnInk, EASE, fadeUp, line, pillBrand, pillGood, pillSoft, roundBtn, ThemesHead } from "./themeLook";
import { applyTheme, copyName, designGoesToDraft, copyTheme, customizedCopy, customizeTheme, newThemeId, renameTheme, DEFAULT_THEME_ID, defaultTheme, deleteSavedTheme, findTheme, freeThemes, isFreeTheme, NAME_MAX, refreshThemeAccess, resetCopy, saveDesignAsTheme, savedThemeInfo, unboughtBase, type ThemeInfo } from "./themes";
import { useLeaveGuard } from "./leaveGuard";
import { tellNote } from "./session";
import { StatefulButton } from "./StatefulButton";
import { useSending } from "./useSending";
import { designMine, putBackOp } from "./store/design";
import { kindNow, send, undone, useKind, versionNow, type Outcome } from "./store/memory";
import { KindFailed, notKept } from "./store/words";
import { isBlank } from "./safe";
import { input } from "./designer/controls";
import { dropUndos, offerUndo } from "./undo";
import { toast } from "./dash/Toast";
import type { Lang } from "./content";
import { usePageTitle } from "./pageTitle";
import { DESIGNER_PATH } from "./designerPath";
import { openDesigner as openDesignerTab } from "./openDesigner";

/* what a change in My themes can change: his themes and the store design, or the designer's draft while the store is not live
   yet (themes.ts designGoesToDraft) */
const CHANGES = ["themes", "design", "draft"] as const;
/* the cards show his themes, and each preview his own store (its design and its pages) */
const SHOWS = ["themes", "design", "draft", "pages", "setup"] as const;
/* the undo note at the bottom (UndoToast.tsx) */
const undoWords: Record<Lang, Record<"used" | "deleted" | "reset" | "copied" | "saved" | "renamed", (n: string) => string>> = {
  en: {
    used: (n) => `Theme in use: ${n}`,
    deleted: (n) => `Theme deleted: ${n}`,
    reset: (n) => `Theme reset to its original design: ${n}`,
    copied: (n) => `Copy added: ${n}`,
    saved: (n) => `Design saved as a theme: ${n}`,
    renamed: (n) => `Theme renamed: ${n}`,
  },
  ar: {
    used: (n) => `صار الثيم المستخدم: ${n}`,
    deleted: (n) => `حُذف الثيم: ${n}`,
    reset: (n) => `عاد الثيم إلى تصميمه الأصلي: ${n}`,
    copied: (n) => `أُضيفت نسخة: ${n}`,
    saved: (n) => `حُفظ التصميم كثيم: ${n}`,
    renamed: (n) => `تغيّر اسم الثيم: ${n}`,
  },
};

type Note = "" | "applied" | "appliedDraft" | "failed" | "saved" | "full" | "limit" | "reset" | "copied" | "switched";
type Kind = "default" | "bought" | "copy" | "saved" | "dup";

/* What can be done with each kind of theme:
   - Bastah's two free designs (the default one and «مؤسسو بسطة»): always first, use them or customize them (never deleted);
   - a bought theme: use it, customize it (never deleted);
   - a customized copy of a bought theme: use it, customize it, reset it to the original (never deleted);
   - a design he saved from his own store: use it, customize it, delete it;
   - a copy he made of any of them ("Make a copy"): use it, customize it, delete it (the theme it came from stays).
   Every one of them can be renamed and copied. */
/* A small eye beside a theme's name: it opens the theme in a new tab, as a whole store, to look at */
export function MyThemes() {
  const { lang } = usePrefs();
  const router = useRouter();
  const w = themeWords[lang].mine;
  const reduced = useReducedMotion() ?? false;
  /* the themes he bought keep their names and looks from the theme store's list (a theme made in Diwan comes from it) */
  useCatalog();
  /* the free designs are the default themes Bastah's staff pick in Diwan */
  usePublicSettings();
  const themes = useKind("themes");
  const reads = [themes.state, useKind("design").state, useKind("draft").state, useKind("pages").state, useKind("setup").state];
  const state = reads.every((x) => x === "ready") ? themes.value : null;
  const [asking, setAsking] = useState<{ id: string; kind: "use" | "customize" | "reset" | "delete" } | null>(null);
  /* the small filter above the cards: the free designs, the themes he bought (and his copies of them), the designs he saved himself */
  const [show, setShow] = useState<"all" | "default" | "bought" | "mine">("all");
  const [note, setNote] = useState<Note>("");
  const [naming, setNaming] = useState<string | null>(null);
  /* "Save" of the current design as a theme shows it reaching the server (StatefulButton.tsx); the box closes once it
     says "Saved" */
  const namingSave = useSending();
  /* the theme this box makes: the same one for each press of its Save */
  const namingId = useRef("");
  const leaveNaming = useLeaveGuard(naming !== null && naming !== w.defaultName && !namingSave.saved, namingSave.busy);
  /* the theme shown in the preview window (the eye, or a click on its picture) */
  const [previewing, setPreviewing] = useState<ThemeInfo | null>(null);
  /* the theme whose name he is changing, and the name typed so far */
  const [renaming, setRenaming] = useState<string | null>(null);
  /* the copy just made: marked for a moment so he sees where it went */
  const [fresh, setFresh] = useState("");

  usePageTitle(`${brandName(lang)} | ${w.title}`);
  /* which paid themes the store really bought (the server's purchases): a copy of one he has not bought can't go on the store */
  useEffect(() => void refreshThemeAccess(), []);

  /* a free design he "bought" in the theme store is already among the free ones */
  const bought = (state?.owned ?? []).filter((o) => !isFreeTheme(o.id)).map((o) => ({ at: o.at, paid: o.paid, theme: findTheme(o.id) })).filter((x): x is { at: number; paid: number; theme: ThemeInfo } => !!x.theme);
  const saved = (state?.custom ?? []).map((c) => ({ at: c.at, theme: savedThemeInfo(c) }));
  /* the name he gave a theme, if he renamed it */
  const named = (t: ThemeInfo): ThemeInfo => (state?.names[t.id] ? { ...t, name: { en: state.names[t.id], ar: state.names[t.id] } } : t);
  const all: { at: number; paid?: number; theme: ThemeInfo; kind: Kind }[] = !state ? [] : [...freeThemes().map((t) => ({ at: 0, theme: named(t), kind: "default" as const })), ...bought.map((x) => ({ ...x, theme: named(x.theme), kind: "bought" as const })), ...saved.map((x) => ({ ...x, kind: typeof x.theme.copyOf === "string" ? ("dup" as const) : x.theme.from ? ("copy" as const) : ("saved" as const) }))];
  /* Bastah's default design is the one in use until he picks another theme (or when the one he picked is gone): the one
     rule for the card's mark and for what its buttons do */
  const inUse = state && all.some((x) => x.theme.id === state.active) ? state.active : DEFAULT_THEME_ID;
  /* only this page can show its themes again after an undo: its undos go when it closes */
  useEffect(() => () => dropUndos("themes"), []);
  /* a change on its way: the buttons wait for it */
  const [going, setGoing] = useState(false);
  /** Runs a change of My themes with an Undo that puts his themes and the store design back as they were, unless one of
      them changed since (the designer, another tab). `name`: the theme's name in each language, for the note. */
  const undoable = async (run: () => Promise<Outcome>, kind: keyof (typeof undoWords)["en"], name: (l: Lang) => string): Promise<Outcome> => {
    const [saw, before] = [{ design: kindNow("design"), draft: kindNow("draft"), themes: kindNow("themes") }, CHANGES.map(versionNow)];
    setGoing(true);
    const r = await run();
    setGoing(false);
    const { design, draft, themes: his } = saw;
    const left = Object.fromEntries(CHANGES.flatMap((k, i) => (versionNow(k) === before[i] ? [] : [[k, versionNow(k)]]))) as { themes?: string; design?: string; draft?: string };
    if (r.result === "ok" && design && draft && his && left.themes) {
      const op = putBackOp({ design, draft, themes: his }, { ...left, themes: left.themes });
      offerUndo({
        scope: "themes",
        label: (l) => undoWords[l][kind](name(l)),
        undo: async () => {
          setAsking(null);
          setRenaming(null);
          setNote("");
          return undone(await send([op], { mine: designMine(op) }));
        },
      });
    }
    return r;
  };
  /* a paid theme he has not bought (or his copy of one) can't go on the store: nothing changes, and the page says so
     with a way to buy it (SaveNotice.tsx) */
  const sayNotBought = (id: string) => {
    setAsking(null);
    setNote("");
    tellNote("theme-not-bought", { theme: id });
  };
  const held = (t: ThemeInfo): boolean => {
    const id = unboughtBase(t.id);
    if (id) sayNotBought(id);
    return !!id;
  };
  /* a change that was not kept, said in the page's own note where it has one for it */
  const notDone = (r: Exclude<Outcome, { result: "ok" }>) => {
    if (r.result === "refused" && r.code === "theme-not-bought") return sayNotBought(String(r.said?.theme ?? ""));
    if (r.result === "refused") return done(r.code === "limit" ? "limit" : r.code === "too-big" ? "full" : "failed");
    done("");
    toast({ key: "my-themes", title: notKept[lang][r.result], tone: "bad" });
  };

  /* the rename box open now closes for something else (another card's pencil, a copy, "Use", a filter that hides it):
     what he typed in it is asked about first */
  const renameLeave = useRef<((then: () => void) => void) | null>(null);
  const leaveRename = (then: () => void) => {
    const go = () => {
      setRenaming(null);
      then();
    };
    if (renameLeave.current) renameLeave.current(go);
    else go();
  };
  /* the rename box closes itself once its Save says "Saved" (RenameForm) */
  const saveName = (id: string, name: string) => undoable(() => renameTheme(id, name), "renamed", () => name.trim() || name);
  const done = (n: Note) => {
    setAsking(null);
    setNote(n);
  };

  const use = async (t: ThemeInfo) => {
    if (held(t)) return;
    /* a store not live yet: the theme went to the designer's draft, and the note says so (testing BUILD-008) */
    const toDraft = designGoesToDraft();
    const r = await undoable(() => applyTheme(t, lang), "used", (l) => t.name[l]);
    if (r.result === "ok") done(toDraft ? "appliedDraft" : "applied");
    else notDone(r);
  };

  /* The store designer opens in a new tab, so My themes stays where he was (the mock-up's TA.openDesigner); this tab
     steps aside first so the new one is not met by "Bastah is open in another tab" (openDesigner.ts). A browser that
     blocks the new tab gets the designer in this one instead. */
  const openDesigner = (once?: Promise<boolean>) => {
    if (!openDesignerTab(once)) void (once ?? Promise.resolve(true)).then((ok) => ok && router.push(DESIGNER_PATH));
  };
  /* marks a theme card for a moment (a Lavender glow) and brings it into view */
  const glow = (id: string) => {
    setFresh(id);
    window.setTimeout(() => document.getElementById(`theme-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 80);
    window.setTimeout(() => setFresh((f) => (f === id ? "" : f)), 4000);
  };

  /* "Customize": the theme in use opens in the designer as it is; another one is put on his store first, so it asks as
     "Use this theme" does. A bought theme is customized as its own copy in My themes (made once). */
  const customize = (t: ThemeInfo, kind: Kind) => {
    if (held(t)) return;
    setNote("");
    const copy = kind === "bought" ? customizedCopy(t.id) : undefined;
    if (inUse !== (copy?.id ?? t.id)) return leaveRename(() => setAsking({ id: t.id, kind: "customize" }));
    setAsking(null);
    if (kind === "bought" && !copy) return void putOnAndOpen(t, kind);
    openDesigner();
  };
  /* a copy made just now glows so he sees where it went */
  const putOnAndOpen = async (t: ThemeInfo, kind: Kind) => {
    const had = new Set((state?.custom ?? []).map((c) => c.id));
    const going = undoable(() => (kind === "bought" ? customizeTheme(t, lang) : applyTheme(t, lang)), "used", (l) => t.name[l]);
    /* the tab opens with his press (a browser blocks one opened later) and goes to the designer once the change is kept */
    openDesigner(going.then((r) => r.result === "ok"));
    const r = await going;
    if (r.result !== "ok") return notDone(r);
    setAsking(null);
    const copy = kind === "bought" ? customizedCopy(t.id) : undefined;
    if (copy && !had.has(copy.id)) {
      if (show !== "all" && show !== "bought") setShow("bought");
      glow(copy.id);
    }
  };

  const saveCurrent = async () => {
    /* runs of spaces inside the name become one, as in the rename box */
    const title = isBlank(naming) ? w.defaultName : (naming ?? "").replace(/\s+/g, " ").trim();
    const id = namingId.current;
    const r = await namingSave.send(() => undoable(() => saveDesignAsTheme(id, title), "saved", () => title), (x) => x.result === "ok");
    if (!r) return;
    if (r.result !== "ok") {
      if (r.result === "refused") setNaming(null);
      return notDone(r);
    }
    /* the new design glows in its place, among his own designs (the mock-up's P.fresh) */
    if (show !== "all" && show !== "mine") leaveRename(() => setShow("mine"));
    glow(id);
    /* the toast with Undo already says it was saved (undoable above): no second message in the green bar */
    namingSave.afterSaved(() => setNaming(null));
  };

  /* "Make a copy": a new theme of his own with the same design, not in use, next to the others; the original stays as it is */
  const makeCopy = (t: ThemeInfo) => leaveRename(async () => {
    setAsking(null);
    const shown = t.name[lang];
    const copied = copyName(shown, w.copySuffix, all.map((x) => x.theme.name[lang]));
    const id = newThemeId();
    const r = await undoable(() => copyTheme(id, t, copied, shown, lang), "copied", () => copied);
    if (r.result !== "ok") return notDone(r);
    done("copied");
    /* copies are with his own designs: a filter that hides them shows his designs instead */
    if (show !== "all" && show !== "mine") setShow("mine");
    glow(id);
  });
  const reset = async (t: ThemeInfo) => {
    const r = await undoable(() => resetCopy(t.id, lang), "reset", (l) => t.name[l]);
    if (r.result === "ok") done("reset");
    else notDone(r);
  };
  /* the one in use: the store switches to Bastah's default design for real (themes.ts deleteSavedTheme) */
  const remove = async (t: ThemeInfo, active: boolean) => {
    const r = await undoable(() => deleteSavedTheme(t.id, lang), "deleted", (l) => t.name[l]);
    if (r.result === "ok") done(active ? "switched" : "");
    else notDone(r);
  };

  /* the default design's name as My themes shows it (he may have renamed it): the one the store switches to when the theme in use is deleted */
  const defaultName = named(defaultTheme).name[lang];
  const noteText: Record<Exclude<Note, "">, string> = { applied: w.applied, appliedDraft: w.appliedDraft, failed: w.failed, saved: w.saved, full: w.full, limit: w.limit, reset: w.resetDone, copied: w.copied, switched: w.deletedSwitched(defaultName) };
  /* which filter a kind of theme is under, and the cards the filter shows */
  const group = (k: Kind) => (k === "default" ? "default" : k === "saved" || k === "dup" ? "mine" : "bought");
  /* changing the filter closes any open use, reset or delete question; one that hides the card being renamed asks first */
  const showOnly = (g: typeof show) => {
    const go = () => {
      setShow(g);
      setAsking(null);
    };
    const it = all.find((x) => x.theme.id === renaming);
    if (it && g !== "all" && group(it.kind) !== g) leaveRename(go);
    else go();
  };
  const shown = all.filter((x) => show === "all" || group(x.kind) === show);
  const good = note === "applied" || note === "appliedDraft" || note === "saved" || note === "reset" || note === "copied" || note === "switched";

  return (
    <div className="dash min-h-screen bg-page">
      <DashboardBar active="store" subtabs={[w.title]} activeSub={0} />

      <main data-lang-fade className="mx-auto max-w-[1100px] px-5 py-8 md:px-10">
        <ThemesHead icon="palette" chip={w.title} title={w.head} sub={w.sub} lang={lang}>
          {/* the head's own button; it steps aside while its box is open */}
          {naming === null && (
            <button type="button" onClick={() => { setNote(""); setAsking(null); namingId.current = newThemeId(); namingSave.reset(); setNaming(w.defaultName); }} className={`${btnGhost} px-4 py-[9px] text-[13px]`}>{w.saveCurrent}</button>
          )}
        </ThemesHead>

        {naming !== null && (
          <motion.section {...(reduced ? {} : fadeUp())} className={`mb-[18px] rounded-[28px] border ${line} bg-card px-6 py-[22px]`}>
            <p className="mb-3.5 text-[13px] text-muted">{w.saveHint}</p>
            <label className="block max-w-[380px]">
              <span className="mb-[7px] block text-[13px] font-semibold">{w.nameLabel}</span>
              <input
                autoFocus
                onFocus={(e) => e.currentTarget.select()}
                value={naming}
                readOnly={namingSave.state === "loading" || namingSave.state === "success"}
                onChange={(e) => setNaming(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) void saveCurrent();
                  /* Esc closes the box, as its Cancel does */
                  if (e.key === "Escape") {
                    e.preventDefault();
                    e.stopPropagation();
                    leaveNaming(() => setNaming(null));
                  }
                }}
                maxLength={NAME_MAX}
                className={`${input} h-[46px] !px-3.5 !text-[14px]`}
              />
            </label>
            <div className="mt-3.5 flex gap-2">
              <StatefulButton type="button" onClick={() => void saveCurrent()} state={namingSave.state} className={`${btnInk} px-4 py-[9px] text-[13px]`}>{w.save}</StatefulButton>
              <button type="button" onClick={() => leaveNaming(() => setNaming(null))} className={`${btnGhost} px-4 py-[9px] text-[13px]`}>{w.cancel}</button>
            </div>
          </motion.section>
        )}

        {note && (
          <motion.div key={note} {...(reduced ? {} : fadeUp())} role="status" className={`mb-[18px] flex flex-wrap items-center justify-between gap-2.5 rounded-[14px] px-4 py-3 text-[13px] font-semibold leading-normal ${good ? "bg-dk-good-tint text-dk-good" : "bg-dk-bad-tint text-dk-bad"}`}>
            <span>{noteText[note]}</span>
            {/* the designer opens in a new tab, so My themes stays on screen */}
            {(note === "applied" || note === "appliedDraft") && (
              <a
                href={DESIGNER_PATH}
                onClick={(e) => {
                  e.preventDefault();
                  openDesigner();
                }}
                className="underline underline-offset-[3px]"
              >
                {w.openDesigner}
              </a>
            )}
          </motion.div>
        )}

        {/* the small filter above the cards: the free designs, the themes he bought (and his copies of them), his own designs */}
        {(() => {
          const count = (g: "default" | "bought" | "mine") => all.filter((x) => group(x.kind) === g).length;
          return (
            <div role="tablist" aria-label={w.title} className="mb-[18px] flex flex-wrap gap-2">
              {(["all", "default", "bought", "mine"] as const).map((g) => {
                const n = g === "all" ? all.length : count(g);
                return (
                  <button key={g} type="button" role="tab" aria-selected={show === g} onClick={() => showOnly(g)} className={`inline-flex h-9 items-center rounded-full border px-4 text-[13px] font-semibold transition duration-300 ${show === g ? "border-ink bg-ink text-onink" : `${line} bg-card text-dk-ink-2 hover:bg-soft`}`}>
                    {w.filters[g]}<span className="ms-[7px] text-[11px] opacity-65">{n}</span>
                  </button>
                );
              })}
            </div>
          );
        })()}

        {/* as many columns as fit, each at least 300px wide */}
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))] items-stretch gap-[18px]">
          {/* until the themes are read: cards shaped like the ones to come, not an empty grid */}
          {!state && reads.includes("failed") && <KindFailed lang={lang} kinds={SHOWS} className="col-span-full" />}
          {!state && !reads.includes("failed") && [0, 1, 2].map((i) => <Skeleton key={i} className="h-[22rem] w-full rounded-[28px]" />)}
          {state && !shown.length && <p className="col-span-full rounded-[28px] border border-dashed border-dk-line px-5 py-[38px] text-center text-muted">{w.filters[show]} · 0</p>}
          {shown.map(({ at, theme: t, kind }, i) => {
            const active = inUse === t.id;
            const ask = asking?.id === t.id ? asking.kind : null;
            /* "Use" and "Customize" put the theme on his store: one question */
            const puts = ask === "use" || ask === "customize";
            const base = t.from ? findTheme(t.from) : null;
            const editing = renaming === t.id;
            const isFresh = fresh === t.id;
            /* a design he saved himself has no line under its name (its name is his) */
            const sub = kind === "dup" ? `${w.dupOf} ${t.copyOf}` : kind === "copy" && base ? `${w.copyOf} ${base.name[lang]}` : kind === "saved" ? "" : t.tagline[lang];
            return (
              <motion.section
                key={t.id}
                id={`theme-${t.id}`}
                /* the cards fade up one after another when the page opens, 0.05s apart; a new copy or saved design pulses
                   with a Lavender (brand) glow */
                initial={reduced ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: isFresh ? 0 : Math.min(i, 6) * 0.05, ease: EASE }}
                className={`relative flex scroll-mt-[90px] flex-col rounded-[28px] border bg-card p-3 transition-[border-color,box-shadow] duration-[400ms] hover:shadow-[0_1px_2px_rgb(var(--dark)/.06),0_12px_40px_-12px_rgb(var(--dark)/.18)] ${isFresh ? "border-brand" : active ? "border-[color-mix(in_srgb,rgb(var(--brand))_60%,rgb(var(--dk-line)))] shadow-[0_0_0_1px_rgb(var(--brand)/.35)]" : line}`}
              >
                {isFresh && !reduced && (
                  <motion.span
                    aria-hidden
                    className="pointer-events-none absolute inset-0 rounded-[inherit]"
                    /* Lavender (globals.css --lavender) written out: framer-motion can only fade a shadow whose colour it
                       can read, not a var() */
                    initial={{ boxShadow: "0 0 0 0 rgba(174,114,255,.45)" }}
                    animate={{ boxShadow: "0 0 0 16px rgba(174,114,255,0)" }}
                    transition={{ duration: 2.4, delay: 0.4, ease: "easeOut" }}
                  />
                )}
                <ThemePreview theme={t} height={230} still onOpen={() => setPreviewing(t)} label={themeWords[lang].store.preview} />
                {/* the default design's picture is his own store in it: said, so it isn't taken for Bastah's sample (decision #67) */}
                {t.id === DEFAULT_THEME_ID && <p className="px-2 pt-2 text-xs font-semibold text-muted">{w.defaultShows}</p>}
                <div className="flex flex-1 flex-col px-2 pb-1 pt-3.5">
                  {editing ? (
                    <RenameForm
                      name={t.name[lang]}
                      taken={all.filter((x) => x.theme.id !== t.id).map((x) => x.theme.name[lang])}
                      onSave={(v) => saveName(t.id, v)}
                      onCancel={() => setRenaming(null)}
                      leaveRef={renameLeave}
                    />
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="me-0.5 min-w-0 break-words text-lg font-bold leading-[1.3]">{t.name[lang]}</h2>
                        <button type="button" onClick={() => leaveRename(() => { setNote(""); setAsking(null); setRenaming(t.id); })} aria-label={`${w.rename}: ${t.name[lang]}`} title={w.rename} className={roundBtn}>
                          <Glyph name="type" size={15} />
                        </button>
                        <PreviewEye onOpen={() => setPreviewing(t)} name={t.name[lang]} />
                        {active && <span className={pillGood}>{w.inUse}</span>}
                        {kind === "copy" && <span className={pillBrand}>{w.copyTag}</span>}
                        {kind === "dup" && <span className={pillBrand}>{w.dupTag}</span>}
                        {kind === "saved" && <span className={pillBrand}>{w.savedTag}</span>}
                        {kind === "default" && <span className={pillSoft}>{t.id === DEFAULT_THEME_ID ? w.defaultTag : w.freeTag}</span>}
                      </div>
                      {sub && <p className="mt-1.5 text-[13px] leading-[1.55] text-muted">{sub}</p>}
                      <p className="mt-1 text-xs text-muted">
                        {kind === "default" ? w.defaultNote : `${kind === "bought" ? w.boughtOn : w.savedOn}: ${dateText(at, lang, "day")}`}
                      </p>

                      {ask ? (
                        <motion.div {...(reduced ? {} : fadeUp(0, 0.4))} role="alertdialog" className={`mt-4 rounded-[18px] p-4 text-[13px] leading-[1.65] ${puts ? "bg-dk-tint" : "bg-dk-bad-tint"}`}>
                          <p>{puts ? w.applyAsk : ask === "reset" ? w.resetAsk : active ? w.deleteActiveAsk(defaultName) : kind === "dup" ? w.deleteCopyAsk : w.deleteAsk}</p>
                          {puts && (
                            <>
                              <b className="mt-2.5 block font-semibold">{w.applyKeepsTitle}</b>
                              <ul className="mt-1.5 grid gap-[5px]">
                                {w.applyKeeps.map((k) => (
                                  <li key={k} className="flex items-start gap-2">
                                    <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                                    {k}
                                  </li>
                                ))}
                              </ul>
                            </>
                          )}
                          <div className="mt-3.5 flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                if (ask === "use") void use(t);
                                else if (ask === "customize") void putOnAndOpen(t, kind);
                                else if (ask === "reset") void reset(t);
                                else void remove(t, active);
                              }}
                              disabled={going}
                              className={`${puts ? btnInk : btnBad} px-4 py-[9px] text-[13px]`}
                            >
                              {puts ? w.applyYes : ask === "reset" ? w.resetYes : w.deleteYes}
                            </button>
                            <button type="button" onClick={() => setAsking(null)} className={`${btnGhost} px-4 py-[9px] text-[13px]`}>{w.cancel}</button>
                          </div>
                        </motion.div>
                      ) : (
                        <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
                          {!active && (
                            <button type="button" onClick={() => leaveRename(() => { setNote(""); setAsking({ id: t.id, kind: "use" }); })} className={`${btnInk} px-[18px] py-2.5 text-[13px]`}>{w.use}</button>
                          )}
                          <button type="button" disabled={going} onClick={() => customize(t, kind)} className={`${btnGhost} px-[18px] py-2.5 text-[13px]`}>{w.customize}</button>
                          {/* Every theme can be copied. The customized copy of a bought theme is never deleted, it can be reset. A design he
                              saved himself, and a copy he made, can be deleted. A bought or free theme has neither. */}
                          <div className="-ms-2.5 mt-0.5 flex w-full flex-wrap gap-0.5">
                            <button type="button" disabled={going} onClick={() => makeCopy(t)} className={smallAct}>
                              <TwoTone name="copy" size={20} />
                              {w.makeCopy}
                            </button>
                            {kind === "copy" && (
                              <button type="button" onClick={() => { setNote(""); setAsking({ id: t.id, kind: "reset" }); }} className={smallAct}>
                                <TwoTone name="reset" size={20} />
                                {w.reset}
                              </button>
                            )}
                            {(kind === "saved" || kind === "dup") && (
                              <button type="button" onClick={() => { setNote(""); setAsking({ id: t.id, kind: "delete" }); }} className={`${smallAct} !text-dk-bad hover:!bg-dk-bad-tint`}>
                                <TwoTone name="trash" size={20} />
                                {w.delete}
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </motion.section>
            );
          })}
        </div>

        {/* Only the free designs so far: they are his, so the page does not say "no themes", it points to more */}
        {state && all.length === freeThemes().length && (
          <section className={`mt-[18px] flex flex-wrap items-center justify-between gap-4 rounded-[28px] border border-dashed ${line} bg-card px-6 py-5`}>
            <div className="flex items-center gap-3.5">
              <TwoTone name="palette" size={48} />
              <div>
                <h2 className="text-base font-bold">{w.emptyTitle}</h2>
                <p className="mt-0.5 text-[13px] text-muted">{w.emptyBody}</p>
              </div>
            </div>
            <Link href="/themes" className={`${btnInk} px-4 py-[9px] text-[13px]`}>{w.visit}</Link>
          </section>
        )}
      </main>
      {previewing && <PreviewWindow theme={previewing} onClose={() => setPreviewing(null)} />}
    </div>
  );
}

/* the small text buttons under a card's main ones («إنشاء نسخة», «إعادة ضبط», «حذف») */
const smallAct = "inline-flex h-[34px] items-center gap-1.5 rounded-[10px] px-2.5 text-[12.5px] font-semibold text-muted transition duration-200 hover:bg-soft hover:text-fg";

/* Renaming a theme, in place of the card's name and buttons. Enter saves, Esc cancels; the name is chosen whole so typing
   replaces it, and runs of spaces inside it become one. An empty name, or one another theme in My themes already has, is
   not saved: a short note shakes in above the counter and says why. */
function RenameForm({ name, taken, onSave, onCancel, leaveRef }: { name: string; taken: string[]; onSave: (v: string) => Promise<Outcome>; onCancel: () => void; leaveRef: { current: ((then: () => void) => void) | null } }) {
  const { lang } = usePrefs();
  const w = themeWords[lang].mine;
  const reduced = useReducedMotion() ?? false;
  const [value, setValue] = useState(name);
  const [err, setErr] = useState<"" | "empty" | "taken">("");
  /* a new refusal shakes again, even with the same words */
  const [tries, setTries] = useState(0);
  const ref = useRef<HTMLInputElement>(null);
  /* Save shows the new name reaching the server (StatefulButton.tsx); the box closes once it says "Saved" */
  const saving = useSending();
  const leave = useLeaveGuard(value !== name && !saving.saved);
  useEffect(() => {
    leaveRef.current = leave;
    return () => void (leaveRef.current = null);
  }, [leave, leaveRef]);
  const cancel = () => leave(onCancel);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  const refuse = (why: "empty" | "taken") => {
    setErr(why);
    setTries((n) => n + 1);
    ref.current?.focus();
  };
  const submit = () => {
    if (saving.busy) return;
    const v = value.replace(/\s+/g, " ").trim();
    if (isBlank(v)) return refuse("empty");
    /* the same name: nothing to save */
    if (v === name.trim()) return onCancel();
    if (taken.some((x) => x.trim().toLowerCase() === v.toLowerCase())) return refuse("taken");
    void saving.send(() => onSave(v), (r) => r.result === "ok").then((r) => {
      if (r?.result === "ok") saving.afterSaved(onCancel);
      else if (r) toast({ key: "my-themes", title: notKept[lang][r.result], tone: "bad" });
    });
  };
  const id = useRef(`rename-${Math.random().toString(36).slice(2, 8)}`).current;
  return (
    <motion.form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      {...(reduced ? {} : fadeUp(0, 0.35))}
      className="grid gap-2"
    >
      <label htmlFor={id} className="text-[13px] font-semibold">{w.renameTitle}</label>
      <input
        ref={ref}
        id={id}
        dir="auto"
        value={value}
        readOnly={saving.state === "loading" || saving.state === "success"}
        maxLength={NAME_MAX}
        onChange={(e) => {
          setValue(e.target.value);
          if (err) setErr("");
        }}
        onKeyDown={(e) => {
          /* Enter saves (not while an Arabic or other keyboard is still composing a word) */
          if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            e.preventDefault();
            submit();
          }
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            cancel();
          }
        }}
        aria-invalid={!!err}
        aria-describedby={`${id}-help`}
        autoComplete="off"
        className={`${input} h-[46px] !px-3.5 !text-[14px] ${err ? "!border-dk-bad !shadow-[0_0_0_3px_rgba(192,54,44,.18)]" : ""}`}
      />
      {err && (
        <motion.p key={tries} role="alert" className="text-xs text-dk-bad" animate={reduced ? undefined : { x: [0, -3, 3, 0] }} transition={{ duration: 0.35 }}>
          {err === "empty" ? w.nameEmpty : w.nameTaken}
        </motion.p>
      )}
      <div id={`${id}-help`} className="flex justify-between gap-2.5 text-[11.5px] text-muted">
        <span aria-live="polite" className={value.length >= NAME_MAX ? "font-bold text-amber-700" : ""}>
          {/* no forced left-to-right: in Arabic the count reads «0 / 40» from the right, as in the mock-up */}
          <span className="tabular-nums">{value.length} / {NAME_MAX}</span> {w.chars}
        </span>
        <span className="hidden sm:inline">{w.renameKeys}</span>
      </div>
      <div className="mt-1 flex gap-2">
        <StatefulButton type="submit" state={saving.state} className={`${btnInk} px-4 py-[9px] text-[13px]`}>{w.save}</StatefulButton>
        <button type="button" onClick={cancel} className={`${btnGhost} px-4 py-[9px] text-[13px]`}>{w.cancel}</button>
      </div>
    </motion.form>
  );
}
