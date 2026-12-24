"use client";

import { useEffect, useState } from "react";
import { onAccountChange } from "./accountChange";
import { merchantCall, onServer } from "./merchantApi";
import { useKind } from "./store/memory";
import { proofStateOf, type ProofLike, type ProofState } from "./sellWhy";

/* His own courier's proofs as Bastah's server has them (GET /api/documents), shared by every part of the page that asks
   (the top bar's proof mark, the profile menu's live switch, the home page's checklist): one request at a time, read
   when the first of them shows, every minute while the tab is in view, when he comes back to the tab, and when the
   Delivery page sent or removed one (refreshProofs). Signed in only: the tour and a signed-out browser have none.
   The other parts that need his documents as the page opens (the Delivery page's list, DocumentRejected.tsx) share that
   same ask (askDocuments). */

export type ProofDoc = ProofLike & { id: string; status: "waiting" | "approved" | "rejected"; createdAt: string };
type Snap = { read: boolean; docs: ProofDoc[] };

let snap: Snap = { read: false, docs: [] };
const listeners = new Set<() => void>();
/* the last ask and when it was answered (`at`: Infinity while it is on its way): the parts of one opening page ask within
   a second of each other */
type Documents = Record<string, unknown>[] | null;
const SHARED_MS = 3_000;
type Ask = { at: number; answer: Promise<Documents> };
let last: Ask | null = null;
/* the newest answer waited for: an older one that comes later is not used */
let newest: Promise<Documents> | null = null;
/* another account: the proofs of the one before go, and an answer still on its way for it is not used */
onAccountChange(() => {
  snap = { read: false, docs: [] };
  last = newest = null;
  listeners.forEach((f) => f());
});

/** His documents from the server, asked once for all the parts of a page that opens; null: not answered */
export function askDocuments(): Promise<Documents> {
  if (last && Date.now() - last.at < SHARED_MS) return last.answer;
  const mine: Ask = {
    at: Infinity,
    answer: merchantCall("/api/documents", "GET").then((r) => {
      mine.at = Date.now();
      if (r?.status === 200 && Array.isArray(r.data.documents)) return r.data.documents as Documents;
      /* whoever tries again asks again */
      if (last === mine) last = null;
      return null;
    }),
  };
  last = mine;
  return mine.answer;
}
/** One of them changed here: the next part that needs them asks again */
export const documentsChanged = () => void (last = null);
/** The merchant read why this one was rejected. His press may open another page, which asks at once: an answer from before
    the server had noted it is not shared, or the pop-up would come up a second time. */
export function rejectionSeen(id: string) {
  documentsChanged();
  void merchantCall(`/api/documents/${id}`, "POST", { action: "seen" }).then(documentsChanged);
}

/** Reads his courier proofs from the server again (nothing in the tour or signed out) */
export async function refreshProofs(): Promise<void> {
  if (!onServer()) return;
  const mine = askDocuments();
  newest = mine;
  const list = await mine;
  /* (not answered: what was read before stays) */
  if (newest !== mine || !list) return;
  const docs = list
    .filter((d) => d.kind === "courier_proof" && (d.status === "waiting" || d.status === "approved" || d.status === "rejected"))
    .map((d) => ({
      id: String(d.id),
      status: d.status as ProofDoc["status"],
      approvedPhone: typeof d.approvedPhone === "string" ? d.approvedPhone : null,
      createdAt: typeof d.createdAt === "string" ? d.createdAt : "",
    }));
  snap = { read: true, docs };
  listeners.forEach((f) => f());
}

let tick = 0;
const onShow = () => document.visibilityState === "visible" && void refreshProofs();

/** His courier proofs and where they stand for the own courier his saved setup has (sellWhy.ts proofStateOf).
    `read`: the server answered once (until then nothing is said about them). `on` false: not asked (the hook is called
    anyway, as hooks must be). */
export function useProofs(on = true): { read: boolean; docs: ProofDoc[]; state: ProofState } {
  const [s, setS] = useState<Snap>(snap);
  useEffect(() => {
    if (!on || !onServer()) return;
    const f = () => setS(snap);
    listeners.add(f);
    f();
    if (listeners.size === 1) {
      void refreshProofs();
      tick = window.setInterval(() => document.visibilityState === "visible" && void refreshProofs(), 60_000);
      document.addEventListener("visibilitychange", onShow);
      window.addEventListener("focus", onShow);
    }
    return () => {
      listeners.delete(f);
      if (!listeners.size) {
        window.clearInterval(tick);
        document.removeEventListener("visibilitychange", onShow);
        window.removeEventListener("focus", onShow);
      }
    };
  }, [on]);
  const setup = useKind("setup", on);
  const ship = s.read && setup.state === "ready" ? setup.value.delivery.shipping : null;
  const own = ship?.mode === "own";
  const state = proofStateOf(s.docs, own ? ship.phone : null);
  /* not on his own courier now: an approval is an approval (it is checked against a courier only once he uses one) */
  return { read: s.read && setup.state !== "loading", docs: s.docs, state: !own && state === "other" ? "approved" : state };
}
