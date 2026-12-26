"use client";

/* The website background: the page's color, or a picture or video behind it. */

import { useEffect, useRef, useState } from "react";
import type { Lang } from "../content";
import { editLocked } from "../demoSandbox";
import { pickPicture, whileReading } from "./image";
import { switchPageBg } from "./pageBg";
import { ImageCropper } from "../ImageCropper";
import { checkImage, cleanFileName, imageRules, PICTURE_ACCEPT, smallPictureNote, uploadProblemFor } from "../safe";
import { PicNoteLine } from "./PicNoteLine";
import { deleteMedia, getMedia, putMedia, setLiveMedia, useMediaGone, useMediaUrl } from "../storefront/mediaStore";
import { canSendPictures, uploadImage } from "../media";
import { PictureDrop } from "../FileDrop";
import { dc } from "./copy";
import { PictureMover } from "./PageLink";
import { usePlan } from "../planClient";
import { planLockWords } from "../PlanLock";
import { PAGE_VEIL_MIN } from "../storefront/lightPage";
import { popT } from "./panelWords";
import { type Draft, type Update, ic, sizeIcon, Seg, roundBtn } from "./panelParts";

/** The website background: none, a picture or GIF, or a looping video. */
function PageBackground({ lang, draft, update }: { lang: Lang; draft: Draft; update: Update }) {
  const t = dc[lang].pageBg;
  const bg = draft.config.pageBackground;
  const plan = usePlan();
  const url = useMediaUrl(bg.kind === "none" ? "" : bg.media);
  const gone = useMediaGone(bg.kind === "none" ? "" : bg.media);
  const [problem, setProblem] = useState("");
  /* a picture that was taken but is very small: a warning, not a refusal */
  const [small, setSmall] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<typeof bg>) => update((d) => ({ ...d, config: { ...d.config, pageBackground: { ...d.config.pageBackground, ...patch } } }));
  const draftNow = useRef(bg);
  draftNow.current = bg;
  /* a still picture is cropped right after it is chosen: the page shows the cut as he moves it, "Done" keeps it, Cancel puts
     back the background that was there before */
  const [pending, setPending] = useState<{ id: string; src: string } | null>(null);
  const before = useRef(bg);
  /* the background each chosen file took the place of, and the files the server refused: a refused one gives way to it */
  const replaced = useRef(new Map<string, typeof bg>());
  const badFiles = useRef(new Set<string>());
  const saving = useRef<ReturnType<typeof setTimeout>>(undefined);
  const store = (id: string, url: string) =>
    fetch(url)
      .then((r) => r.blob())
      .then(async (blob) => ((await putMedia(id, blob)) ? blob.size : 0));
  /* A signed-in store keeps its background on Bastah's server, so its visitors (and other devices) see it: the file kept
     in this browser (while it was cut) is sent, and the design names it by its address from then on. The copy here
     stays, as do the files of the backgrounds before it, so Undo can still show them (mediaStore.ts holdDesignerFiles
     clears them later). Signed out or in the tour, it stays in this browser only, as before. If it can't
     be sent now, the next save of the design sends it (publish.ts picturesReady). */
  const promote = async (id: string) => {
    if (!canSendPictures()) return;
    const blob = await getMedia(id);
    if (!blob) return;
    const r = await uploadImage(blob, "background", { redraw: false });
    if ("problem" in r) {
      if (r.problem === "size" || r.problem === "type" || r.problem === "broken") {
        /* the browser took it but Bastah's server did not (a video built in a way the server can't check): it would never
           reach the live store, so it is not kept here either. The background from before it is back, and he is told why. */
        const video = /^video\//.test(blob.type) || /\.(mp4|webm)$/i.test(draftNow.current.name);
        setProblem(uploadProblemFor(video && r.problem === "type" ? "broken" : r.problem, imageRules.background, lang));
        badFiles.current.add(id);
        let old = replaced.current.get(id);
        while (old && badFiles.current.has(old.media)) old = replaced.current.get(old.media);
        const back = old ?? { kind: "none" as const, media: "", name: "", size: 0, was: undefined };
        update((d) => (d.config.pageBackground.media === id ? { ...d, config: { ...d.config, pageBackground: { ...d.config.pageBackground, pos: undefined, was: undefined, ...back, veil: d.config.pageBackground.veil } } } : d));
      }
      return;
    }
    update((d) => (d.config.pageBackground.media === id ? { ...d, config: { ...d.config, pageBackground: { ...d.config.pageBackground, media: r.url } } } : d));
  };
  useEffect(
    () => () => {
      /* leaving the panel while cropping keeps the last cut, which is already being saved */
      clearTimeout(saving.current);
      if (pending) setLiveMedia(pending.id, null);
    },
    [pending],
  );
  /* leaving the panel lets go of a file still being read, so it never lands on another design tried meanwhile */
  useEffect(() => () => void pickSeq.current++, []);

  /* the newest pick: a file picked while an earlier one is still being read wins, and the earlier one, finishing later,
     is let go (its copy in this browser too) instead of taking its place */
  const pickSeq = useRef(0);
  const take = (file: File | undefined) =>
    whileReading(() => read(file)).catch(() => {
      setBusy(false);
      setProblem(t.failed);
    });
  const read = async (file: File | undefined) => {
    if (!file || editLocked()) return;
    const seq = ++pickSeq.current;
    const stale = () => seq !== pickSeq.current;
    /* what the file really is, from its bytes */
    const check = await checkImage(file, imageRules.background);
    if (stale()) return;
    if ("problem" in check) {
      /* an earlier pick still being read is let go, so nothing stays busy */
      setBusy(false);
      return setProblem(uploadProblemFor(check.problem, imageRules.background, lang));
    }
    const isVideo = check.kind === "mp4" || check.kind === "webm";
    /* a video behind the page is in a higher plan (components/plans.ts); the server refuses it too */
    if (isVideo && plan && !plan.features.backgroundVideo) {
      setBusy(false);
      return setProblem(`${planLockWords[lang].title("backgroundVideo", plan.from.backgroundVideo)}.`);
    }
    setSmall(smallPictureNote(check.w, check.h, imageRules.background, lang));
    setBusy(true);
    /* a still picture is redrawn: right way up, without its hidden data (EXIF, GPS) */
    let media: Blob = file;
    if (!isVideo && !check.animated) {
      const picked = await pickPicture(file, imageRules.background, 2400, "image/jpeg", 0.85);
      if (stale()) return;
      if ("problem" in picked) {
        setBusy(false);
        return setProblem(uploadProblemFor(picked.problem, imageRules.background, lang));
      }
      media = await (await fetch(picked.url)).blob();
      const id = `bg-${Date.now().toString(36)}${seq.toString(36)}`;
      const ok = await putMedia(id, media);
      if (stale()) {
        if (ok) void deleteMedia(id);
        return;
      }
      setBusy(false);
      if (!ok) return setProblem(t.failed);
      setProblem("");
      before.current = bg;
      replaced.current.set(id, draftNow.current);
      setLiveMedia(id, picked.url);
      set({ kind: "image", media: id, name: cleanFileName(file.name), size: media.size, pos: undefined, was: undefined });
      setPending({ id, src: picked.url });
      return;
    }
    const id = `bg-${Date.now().toString(36)}${seq.toString(36)}`;
    const ok = await putMedia(id, media);
    if (stale()) {
      if (ok) void deleteMedia(id);
      return;
    }
    setBusy(false);
    if (!ok) return setProblem(t.failed);
    setProblem("");
    replaced.current.set(id, draftNow.current);
    set({ kind: isVideo ? "video" : "image", media: id, name: cleanFileName(file.name), size: media.size, pos: undefined, was: undefined });
    void promote(id);
  };

  if (pending) {
    const { id } = pending;
    const old = before.current;
    return (
      <ImageCropper
        lang={lang}
        src={pending.src}
        shapes={["original", "wide"]}
        out={2400}
        type="image/jpeg"
        onLive={(url) => {
          setLiveMedia(id, url);
          clearTimeout(saving.current);
          saving.current = setTimeout(() => void store(id, url).then((size) => size && set({ size })), 600);
        }}
        onCancel={() => {
          clearTimeout(saving.current);
          setPending(null);
          setLiveMedia(id, null);
          /* the picture was not taken: its warning goes with it */
          setSmall("");
          set({ ...old });
        }}
        onDone={async (url) => {
          clearTimeout(saving.current);
          const size = await store(id, url);
          setPending(null);
          setLiveMedia(id, null);
          if (size) set({ size });
          if (size) void promote(id);
        }}
      />
    );
  }

  const remove = () => {
    if (editLocked()) return;
    /* a new file still being read does not bring a background back */
    pickSeq.current++;
    setBusy(false);
    setSmall("");
    set({ kind: "none", media: "", name: "", size: 0, was: undefined });
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted">{t.hint}</p>

      {bg.kind === "none" ? (
        <PictureDrop
          lang={lang}
          compact
          accept={`${PICTURE_ACCEPT},video/mp4,video/webm`}
          label={busy ? "…" : t.upload}
          disabled={busy}
          onFile={async (f) => {
            /* a file that is not a picture or video is refused at once; the rest is read and kept by take() */
            const check = await checkImage(f, imageRules.background);
            if ("problem" in check) {
              setProblem(uploadProblemFor(check.problem, imageRules.background, lang));
              return;
            }
            return () => void take(f);
          }}
        />
      ) : (
        <div className="space-y-3 rounded-xl border border-fg/10 p-3">
          <div className="flex items-center gap-3">
            <span className="h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-soft ring-1 ring-black/10">
              {url && bg.kind === "video" ? (
                <video src={url} muted loop playsInline autoPlay className="h-full w-full object-cover" />
              ) : url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={url} alt="" className="h-full w-full object-cover" />
              ) : null}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-bold text-primary">{bg.kind === "video" ? t.video : t.image}</span>
              <span className="block truncate text-xs text-muted" dir="ltr">{bg.name}</span>
              <span className="block text-xs text-muted" dir="ltr">{(bg.size / 1_000_000).toFixed(1)} {t.sizeMb}</span>
            </span>
            <button type="button" onClick={remove} aria-label={t.remove} title={t.remove} className={`${roundBtn} hover:!text-rose-600`}>{ic.trash}</button>
          </div>
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-primary/50 py-2 text-xs font-semibold text-primary transition hover:bg-primary/5 focus-within:ring-2 focus-within:ring-primary/40">
            <input type="file" accept={`${PICTURE_ACCEPT},video/mp4,video/webm`} className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void take(f); }} />
            {busy ? "…" : t.replace}
          </label>
          <div>
            <p className="mb-1.5 flex items-center justify-between text-sm font-semibold">
              <span>{t.veil}</span>
              <span dir="ltr" className="text-xs text-muted">{Math.max(PAGE_VEIL_MIN, bg.veil)}%</span>
            </p>
            <input type="range" min={PAGE_VEIL_MIN} max={90} value={Math.max(PAGE_VEIL_MIN, bg.veil)} onChange={(e) => set({ veil: Number(e.target.value) })} aria-label={t.veil} className="h-1.5 w-full cursor-pointer accent-[rgb(var(--primary))]" />
            <p className="mt-1 text-xs text-muted">{t.veilHint}</p>
          </div>
          {/* the part of the picture that stays in view on wide and narrow screens */}
          {url && <PictureMover lang={lang} image={url} video={bg.kind === "video"} value={bg.pos} onChange={(pos) => set({ pos })} fill ratio="16 / 9" radius="10px" />}
        </div>
      )}
      <PicNoteLine note={problem ? { tone: "error", text: problem } : gone ? { tone: "error", text: lang === "ar" ? "ملف هذه الخلفية لم يعد على هذا الجهاز، فلن يراها أحد. اختر الملف مرة أخرى أو أزل الخلفية." : "This background's file is no longer on this device, so nobody will see it. Choose the file again or remove the background." } : small ? { tone: "warn", text: small } : null} />
      <div className="flex items-start gap-1.5 text-xs text-muted">
        {sizeIcon}
        {/* one short plain line; the sizes and limits behind a small "More" (designer notes: too technical for a merchant) */}
        <div>
          {lang === "ar" ? "صورة كبيرة عريضة، أو فيديو قصير يتكرر بلا صوت." : "A big wide picture, or a short silent video that loops."}{" "}
          <details className="inline">
            <summary className="inline cursor-pointer font-semibold text-primary">{lang === "ar" ? "المزيد" : "More"}</summary>
            <span className="mt-1 block">{t.spec}</span>
          </details>
        </div>
      </div>
    </div>
  );
}

/** The page background: «لون خلفية الصفحة» or «إرفاق خلفية». Going back to the color keeps the attached file, so choosing it again brings it back. */
export function PageBgChoice({ lang, draft, update, color }: { lang: Lang; draft: Draft; update: Update; color: React.ReactNode }) {
  const w = popT[lang];
  const bg = draft.config.pageBackground;
  const [mode, setMode] = useState<"color" | "file">(bg.kind === "none" ? "color" : "file");
  const pick = (m: "color" | "file") => {
    setMode(m);
    if (switchPageBg(bg, m) !== bg) update((d) => ({ ...d, config: { ...d.config, pageBackground: switchPageBg(d.config.pageBackground, m) } }));
  };
  return (
    <div className="space-y-3">
      <Seg value={mode} onChange={pick} options={[{ key: "color", label: w.bgColorOpt }, { key: "file", label: w.bgFileOpt }]} />
      {mode === "color" ? color : <PageBackground lang={lang} draft={draft} update={update} />}
    </div>
  );
}
