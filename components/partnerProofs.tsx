"use client";

import { useEffect, useRef, useState } from "react";
import { content } from "./content";
import { FILE_TIMEOUT, merchantCall, onServer, type Said } from "./merchantApi";
import { whyRefused } from "./whyRefused";
import { checkImage, cleanFileName, imageRules, uploadProblemText } from "./safe";
import { arCount, dropUndos, hideUndo, offerUndo, undoShowing } from "./undo";
import { jordanMobile } from "./phone";
import { HOLD_MAX_MINUTES } from "./proofHold";
import { askDocuments, documentsChanged, refreshProofs } from "./proofStatus";

/* Proof for the merchant's own delivery partner (the setup's shipping step and the Delivery page). For a signed-in
   merchant every file is sent to Bastah's server as soon as it is picked (app/api/documents), lands in Diwan's Documents
   queue for staff to check, and the list shows what the server holds, with the team's answer. Removing a file removes it
   from the server too. In the platform tour, or signed out, nothing is sent: the files stay in this browser, as before. */

/* Files waiting for a check or approved, at most MAX_PROOFS. A rejected file never counts (server/documents.ts ACTIVE):
   the merchant can send again however many times he was rejected */
export const MAX_PROOFS = 5;
/** How many of the files count toward MAX_PROOFS: all but the rejected ones */
export const proofsInPlay = (list: ProofFile[]) => list.filter((f) => f.status !== "rejected").length;

/* the undo note at the bottom (UndoToast.tsx) */
const undoWords = {
  en: {
    added: (n: number, name: string) => (n === 1 ? `Proof added: ${name}` : `${n} proofs added`),
    removed: (name: string) => `Proof removed: ${name}`,
  },
  ar: {
    added: (n: number, name: string) => (n === 1 ? `أُضيف إثبات: ${name}` : `أُضيف ${arCount(n, { one: "إثبات", two: "إثباتان", few: "إثباتات", many: "إثباتًا" })}`),
    removed: (name: string) => `أُزيل الإثبات: ${name}`,
  },
};

/* the same file picked again while the list has it */
const alreadyHere = { en: "This file is already in your list.", ar: "هذا الملف موجود في قائمتك." };

type ProofStatus = "waiting" | "approved" | "rejected";
/* url: a picture to show (the server's file route, or a picture still only in this browser); null for a PDF.
   approvedPhone: an approved proof's courier, by phone (server/courierProof.ts); null for an approval from before that
   was kept, which counts for any courier */
export type ProofFile = { id: string; name: string; size: string; url: string | null; status?: ProofStatus; note?: string; approvedPhone?: string | null };

type Words = (typeof content)["en"]["onboarding"]["shipping"];
type ServerDoc = { id: string; kind: string; name: string; status: ProofStatus; note: string; mime: string | null; bytes: number; hasFile: boolean; approvedPhone?: string | null };

/* A file's size in the units its limit is said in: "5 MB" is 5,000,000 bytes (components/safe.ts MB), so a 4.9 MB
   file never shows as "4.7 MB" next to a limit it nearly reaches, nor a refused one as "4.8 MB" */
function formatSize(bytes: number): string {
  return bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`;
}

/* the type a proof's bytes really are (the server reads them again) */
const PROOF_MIME: Record<string, string> = { png: "image/png", jpeg: "image/jpeg", webp: "image/webp", pdf: "application/pdf" };

/* a document from the server as a row of the list (its picture comes from the merchant's own file route) */
const fromServer = (d: ServerDoc): ProofFile => ({
  id: `doc-${d.id}`,
  name: d.name,
  size: formatSize(d.bytes),
  url: d.hasFile && d.mime?.startsWith("image/") ? `/api/documents/${d.id}/file` : null,
  status: d.status,
  note: d.note,
  approvedPhone: d.approvedPhone ?? null,
});

/** Whether a proof is approved for the courier with this phone: an approval is for the courier it was given for, so
    another courier (another phone) needs a new proof; the name alone may change. Without a phone (a page that doesn't
    know it, or one not typed yet) any approval counts. */
export function approvedForPhone(f: ProofFile, phone?: string): boolean {
  if (f.status !== "approved") return false;
  const key = (p: string) => jordanMobile(p) || p.replace(/\D/g, "");
  if (!f.approvedPhone || !key(phone ?? "")) return true;
  return key(f.approvedPhone) === key(phone ?? "");
}
/** Whether the list has a proof that lets him save his own courier (owner decision 2026-12-04): one waiting for Bastah's
    review, one approved for this courier, or, in the tour or signed out, one picked in this browser (no check there). A
    rejected one, or one approved only for another courier, doesn't count: he sends a new one. As the server reads it
    before the store goes live the first time (sellWhy.ts proofSent). */
export const hasUsableProof = (list: ProofFile[], phone?: string): boolean =>
  list.some((f) => !f.status || f.status === "waiting" || approvedForPhone(f, phone));
const serverId = (f: ProofFile) => (f.id.startsWith("doc-") ? f.id.slice(4) : null);

/** how often a page whose Undo toast still shows tells the server to keep its new proofs back: well inside the server's
    hold (proofHold.ts HOLD_MINUTES), even in a background tab, which the browser lets run a timer about once a
    minute */
const HOLD_EVERY_MS = 30_000;

/* While the toast for these just-uploaded proofs still counts (it stops while the mouse is on it or the tab is hidden,
   so it can last longer than the server's hold), the server is asked to keep them back a while longer
   (app/api/documents/send "hold"), so a proof that can still be undone never reaches Diwan first. Asked again as soon as
   the tab shows again. When the server says one already went (the page could not ask in time, or the longest hold is
   over), the toast closes: Undo is not offered for a proof staff may be checking. It closes by the page's own clock too
   once the longest hold is over (`since`: when the first of them started to go up), as the server can't always be asked.
   Stops once the toast is gone; the proofs are sent then (onSettle), or by the server once the last hold is over if the
   page closed. */
export function keepHeld(toastId: number, ids: string[], since: number) {
  const until = since + HOLD_MAX_MINUTES * 60_000;
  let timer = 0;
  let end = 0;
  /* asks again when the server said the first of them reaches its longest hold (its `left`) */
  let atCap = 0;
  const stop = () => {
    window.clearInterval(timer);
    window.clearTimeout(atCap);
    window.clearTimeout(end);
    document.removeEventListener("visibilitychange", onShow);
  };
  const close = () => {
    stop();
    hideUndo(toastId);
  };
  const ask = async () => {
    if (!undoShowing(toastId)) return stop();
    if (Date.now() >= until) return close();
    const r = await merchantCall("/api/documents/send", "POST", { ids, hold: true }, { fresh: true });
    if (!undoShowing(toastId)) return stop();
    if (r && r.status === 200 && Array.isArray(r.data.held) && r.data.held.length < ids.length) return close();
    const left = r && r.status === 200 ? Number(r.data.left) : NaN;
    if (Number.isFinite(left) && left >= 0 && left * 1000 < HOLD_EVERY_MS) {
      window.clearTimeout(atCap);
      atCap = window.setTimeout(() => void ask(), left * 1000 + 1_000);
    }
  };
  const onShow = () => {
    if (!document.hidden) void ask();
  };
  timer = window.setInterval(() => void ask(), HOLD_EVERY_MS);
  end = window.setTimeout(close, Math.max(0, until - Date.now()));
  document.addEventListener("visibilitychange", onShow);
}

/* the file as base64, without the "data:...;base64," in front */
const toBase64 = (file: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const s = String(r.result);
      resolve(s.slice(s.indexOf(",") + 1));
    };
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });

/* an Undo the server did not answer, or not now (its own trouble, too many calls): nothing changed, it can be tried again */
const notNow = (r: { status: number }) => r.status >= 500 || r.status === 429;

/** What a refused upload or removal tells the merchant */
function refusal(r: Said, s: Words, lang: "en" | "ar"): string {
  const status = r?.status ?? 0;
  const result = r?.data.result;
  if (result === "too-many") return s.proofMax;
  if (result === "too-big" && status === 409) return s.proofFull;
  if (status === 413) return s.proofTooBig;
  if (result === "invalid") return s.proofType;
  /* too many tries is not a connection problem: saying "check your connection" would send the merchant the wrong way */
  if (status === 429) return s.proofSlow;
  if (result === "storage-full") return s.proofBusy;
  return whyRefused(lang, r) || s.proofFailed;
}

/** Asks until it is answered once (`ask` gives null when it was not): again by itself, less often each time, only while
    the tab is in view, as soon as he comes back to it, and on `retry`. `failed` is told each time, `got` once. */
export function askUntilRead<T>(ask: () => Promise<T | null>, got: (v: T) => void, failed: () => void) {
  let over = false;
  let asking = false;
  let timer = 0;
  let wait = 5_000;
  const stop = () => {
    over = true;
    window.clearTimeout(timer);
    document.removeEventListener("visibilitychange", onShow);
  };
  const retry = async () => {
    if (over || asking) return;
    asking = true;
    window.clearTimeout(timer);
    const v = await ask().catch(() => null);
    asking = false;
    if (over) return;
    if (v !== null) {
      stop();
      return got(v);
    }
    failed();
    timer = window.setTimeout(onShow, wait);
    wait = Math.min(wait * 2, 60_000);
  };
  const onShow = () => {
    if (!document.hidden) void retry();
  };
  document.addEventListener("visibilitychange", onShow);
  void retry();
  return { retry: () => void retry(), stop };
}

/** The partner's proofs: the list, what went wrong last, whether a file is on its way, and whether files go to the
    server (`sends`) or stay in this browser. `initial` is what the page already holds (only used when nothing is sent). */
export function usePartnerProofs(initial: ProofFile[], s: Words, lang: "en" | "ar") {
  const [proofs, setProofs] = useState<ProofFile[]>(initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  /* signed in, files can be added only once the server's list is here: it replaces the whole list when it comes */
  const [ready, setReady] = useState(true);
  /* the server's list could not be read: said, and asked again, never taken for an empty one */
  const [unread, setUnread] = useState(false);
  const again = useRef<() => void>(() => {});
  /* the list as it is now, for counting while files are being added (the state seen by add() would be stale) */
  const current = useRef(proofs);
  current.current = proofs;
  /* worked out after the page is drawn: whether the merchant is signed in is only known in the browser */
  const [sends, setSends] = useState(false);
  /* pictures kept only in this browser: let go of them when the page closes, unless the page kept them (keep()) */
  const created = useRef<string[]>([]);
  /* the list as the server gave it: the rest of the page has it already */
  const asRead = useRef<ProofFile[] | null>(null);
  const kept = useRef<Set<string>>(new Set(initial.flatMap((f) => (f.url?.startsWith("blob:") ? [f.url] : []))));

  useEffect(() => {
    const urls = created.current;
    return () => {
      /* its undos need its list and its pictures: they go first */
      dropUndos("proofs");
      /* the next page asks for them again, whatever was changed here */
      documentsChanged();
      urls.forEach((u) => !kept.current.has(u) && URL.revokeObjectURL(u));
    };
  }, []);
  const putList = (list: ProofFile[]) => {
    current.current = list;
    setProofs(list);
  };

  /* signed in: the list is what the server holds */
  useEffect(() => {
    if (!onServer()) return;
    setSends(true);
    setReady(false);
    const list = askUntilRead(
      async () => (await askDocuments()) as ServerDoc[] | null,
      (docs) => {
        putList((asRead.current = docs.filter((d) => d.kind === "courier_proof").map(fromServer)));
        setUnread(false);
        setReady(true);
      },
      () => setUnread(true),
    );
    again.current = list.retry;
    return list.stop;
  }, []);

  /** Checks and adds the picked files: images or PDF only (read from their bytes), 5 MB each, 5 in play (rejected ones
      don't count) */
  const add = async (picked: File[], partner: { name: string; kind: number; phone?: string }) => {
    if (!ready) return;
    let message = "";
    setBusy(true);
    const added: ProofFile[] = [];
    /* when the first of them started to go up: the server's hold counts from its upload */
    let since = 0;
    for (const file of picked) {
      if (proofsInPlay(current.current) >= MAX_PROOFS) {
        message = s.proofMax;
        break;
      }
      /* what the file really is, from its bytes (a renamed file is refused); the server checks again */
      const check = await checkImage(file, imageRules.proof);
      if ("problem" in check) {
        message = check.problem === "type" ? s.proofType : check.problem === "size" ? s.proofTooBig : uploadProblemText[check.problem][lang];
        continue;
      }
      if (sends) {
        let data = "";
        try {
          data = await toBase64(file);
        } catch {
          message = uploadProblemText.broken[lang];
          continue;
        }
        since ||= Date.now();
        /* the type its bytes are, not the one its name gives (a PNG named .jpg is still a good PNG) */
        const r = await merchantCall("/api/documents", "POST", { kind: "courier_proof", data, type: PROOF_MIME[check.kind] ?? "", name: file.name, partner: partner.name, partnerKind: partner.kind, partnerPhone: partner.phone ?? "" }, { wait: FILE_TIMEOUT });
        if (!r || r.status !== 200 || !r.data.document) {
          message = refusal(r, s, lang);
          /* a full list, too many tries or a full Bastah won't change on the next file */
          if (r && (r.data.result === "too-many" || r.status === 429 || r.status === 503)) break;
          continue;
        }
        const one = fromServer(r.data.document as ServerDoc);
        /* the server already had this file and gave it back (an upload whose answer was lost, then sent again) */
        if (current.current.some((x) => x.id === one.id)) {
          message = alreadyHere[lang];
          continue;
        }
        /* one that already went to Bastah is listed with no Undo */
        if (!r.data.sent) added.push(one);
        /* added to the list as it is now, so a file removed meanwhile stays removed */
        current.current = [...current.current, one];
        setProofs((now) => [...now, one]);
      } else {
        let url: string | null = null;
        if (check.kind !== "pdf") {
          url = URL.createObjectURL(file);
          created.current.push(url);
        }
        const one = { id: `${file.name}-${file.size}-${Date.now()}-${current.current.length}`, name: cleanFileName(file.name), size: formatSize(file.size), url };
        added.push(one);
        current.current = [...current.current, one];
        setProofs((now) => [...now, one]);
      }
    }
    setBusy(false);
    setError(message);
    if (!added.length) return;
    /* an Undo takes the files just added out again (from the server too), unless one of them is already gone. Until its
       countdown ends they are held back; then they go to Bastah (app/api/documents/send) */
    const sendIds = added.map(serverId).filter((x): x is string => !!x);
    /* the ones still to take out: an Undo cut short goes on from there */
    let left = added;
    const toastId = offerUndo({
      scope: "proofs",
      onSettle: sendIds.length ? () => void merchantCall("/api/documents/send", "POST", { ids: sendIds }) : undefined,
      label: (l) => undoWords[l].added(added.length, added[0].name),
      undo: async () => {
        if (!left.every((f) => current.current.some((x) => x.id === f.id))) return false;
        for (const f of left) {
          const id = serverId(f);
          if (!id) continue;
          const r = await merchantCall(`/api/documents/${id}`, "DELETE");
          if (!r || notNow(r)) return "offline";
          if (r.status !== 200 && r.status !== 404) return false;
          left = left.filter((x) => x.id !== f.id);
          putList(current.current.filter((x) => x.id !== f.id));
        }
        const ids = new Set(left.map((f) => f.id));
        putList(current.current.filter((x) => !ids.has(x.id)));
        setError("");
        return true;
      },
    });
    if (sendIds.length) keepHeld(toastId, sendIds, since);
  };

  /** Removes one file (from the server too, when it is there) */
  const remove = async (f: ProofFile) => {
    const id = serverId(f);
    const at = current.current.findIndex((x) => x.id === f.id);
    if (id) {
      const r = await merchantCall(`/api/documents/${id}`, "DELETE");
      /* already gone from the server counts as removed */
      if (!r || (r.status !== 200 && r.status !== 404)) {
        setError(refusal(r, s, lang));
        return;
      }
    }
    /* pressed twice: the first press took it out and offered the Undo */
    if (!current.current.some((x) => x.id === f.id)) return;
    setError("");
    current.current = current.current.filter((x) => x.id !== f.id);
    setProofs((list) => list.filter((x) => x.id !== f.id));
    /* an Undo brings it back where it was: on the server, only for a few minutes after (app/api/documents/[id]/restore) */
    offerUndo({
      scope: "proofs",
      label: (l) => undoWords[l].removed(f.name),
      undo: async () => {
        if (current.current.some((x) => x.id === f.id) || (f.status !== "rejected" && proofsInPlay(current.current) >= MAX_PROOFS)) return false;
        let back = f;
        if (id) {
          const r = await merchantCall(`/api/documents/${id}/restore`, "POST", {});
          if (!r || notNow(r)) return "offline";
          if (r.status !== 200 || !r.data.document) return false;
          back = fromServer(r.data.document as ServerDoc);
        }
        const list = current.current.filter((x) => x.id !== back.id);
        const i = Math.max(0, Math.min(at, list.length));
        putList([...list.slice(0, i), back, ...list.slice(i)]);
        setError("");
        return true;
      },
    });
  };

  /* a file sent, removed or put back: the rest of the page (the top bar's proof mark, the live switch) reads them again */
  useEffect(() => {
    if (!sends || !ready || proofs === asRead.current) return;
    documentsChanged();
    void refreshProofs();
  }, [proofs, sends, ready]);

  /** The page saved the list it holds: its in-browser pictures must outlive this step */
  const keep = () => {
    kept.current = new Set(proofs.flatMap((f) => (f.url?.startsWith("blob:") ? [f.url] : [])));
  };

  return { proofs, error, busy, ready, unread, retry: () => again.current(), sends, add, remove, keep };
}

/** What the page says while his files could not be read, and when he saves meanwhile */
export const unreadWords = {
  en: { line: "We couldn't load the files you sent before.", again: "Try again", save: "Your files must load before you can save. Press «Try again» below." },
  ar: { line: "تعذّر تحميل الملفات التي أرسلتها من قبل.", again: "حاول مجددًا", save: "يجب أن تُحمَّل ملفاتك قبل الحفظ. اضغط «حاول مجددًا» بالأسفل." },
};
/** The line under the upload box while his files could not be read, with a way to ask again */
export function ProofsUnread({ lang, onRetry }: { lang: "en" | "ar"; onRetry: () => void }) {
  return (
    <p role="alert" className="mt-2 text-xs text-rose-600">
      {unreadWords[lang].line}{" "}
      <button type="button" onClick={onRetry} className="font-semibold underline underline-offset-2">{unreadWords[lang].again}</button>
    </p>
  );
}

/** Tells the server who the partner is now (after the merchant saved a new name or kind), so the proofs still waiting
    for a check show the right partner in Diwan. Nothing is sent in the tour or signed out. */
export function syncProofPartner(name: string, kind: number) {
  if (!onServer()) return;
  void merchantCall("/api/documents", "PUT", { partner: name, partnerKind: kind });
}

/** The team's answer on one file, under its name. `phone`: the courier on the page now; an approval for another one
    says so */
function ProofStatusLine({ f, s, phone }: { f: ProofFile; s: Words; phone?: string }) {
  if (!f.status) return null;
  const other = f.status === "approved" && !approvedForPhone(f, phone);
  const text = other ? s.proofApprovedOther : f.status === "approved" ? s.proofApproved : f.status === "rejected" ? s.proofRejected : s.proofWaiting;
  const tone = other ? "text-muted" : f.status === "approved" ? "text-success" : f.status === "rejected" ? "text-rose-600" : "text-amber-700";
  return (
    <p className={`text-xs font-semibold ${tone}`}>
      {text}
      {f.status !== "waiting" && f.note ? <span className="font-normal">: <bdi>{f.note}</bdi></span> : null}
    </p>
  );
}

/** The files, each with its picture (or a PDF mark), name, size, the team's answer and a Remove button */
export function ProofRows({ proofs, s, onRemove, phone }: { proofs: ProofFile[]; s: Words; onRemove: (f: ProofFile) => void; phone?: string }) {
  if (!proofs.length) return null;
  return (
    <ul className="mt-4 space-y-2">
      {proofs.map((f) => (
        <li key={f.id} className="flex items-center gap-3 rounded-xl border border-fg/15 p-2.5">
          {f.url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={f.url} alt="" className="h-11 w-11 rounded-lg object-cover" />
          ) : (
            <span className="grid h-11 w-11 place-items-center rounded-lg bg-rose-500/10 text-[11px] font-bold text-rose-600">PDF</span>
          )}
          <div className="min-w-0 flex-1 text-sm">
            <p className="truncate font-semibold">{f.name}</p>
            <p dir="ltr" className="text-start text-xs text-muted">{f.size}</p>
            <ProofStatusLine f={f} s={s} phone={phone} />
          </div>
          <button type="button" onClick={() => onRemove(f)} className="rounded-lg px-3 py-1.5 text-sm font-semibold text-rose-600 transition hover:bg-rose-500/10">
            {s.remove}
          </button>
        </li>
      ))}
    </ul>
  );
}
