/* What a staff member typed on a ticket and has not sent yet, kept per ticket, so opening another ticket and coming back
   finds it again (with its mode: a note is never put back as a reply). Kept in this tab only: the words in sessionStorage
   for 12 hours at most, the pictures (too big for it) in the open page. Gone once sent, and at sign-out (signInAgain.tsx
   forgetDrafts); another staff member signing in on the same tab never gets them. Nothing imported, no React. */

export type TicketDraft = { text: string; note: boolean; pics: string[] };

const KEY = "diwan-ticket-drafts";
const KEEP_MS = 12 * 3600_000;
/* the most tickets kept: the oldest go first */
const MOST = 50;

type Saved = { who: string; items: Record<string, { at: number; text: string; note: boolean }> };
let pictures: { who: string; of: Map<string, string[]> } = { who: "", of: new Map() };

function readAll(who: string): Saved {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Saved | null;
    if (v && v.who === who && v.items && typeof v.items === "object") {
      const items = Object.entries(v.items).filter(([, x]) => x && typeof x.text === "string" && typeof x.at === "number" && Date.now() - x.at < KEEP_MS);
      return { who, items: Object.fromEntries(items) };
    }
  } catch {
    /* storage off or broken: nothing kept */
  }
  return { who, items: {} };
}
const picturesOf = (who: string) => (pictures.who === who ? pictures : (pictures = { who, of: new Map() })).of;

/** The draft of a ticket (`who`: the signed-in staff member's email); an empty reply when there is none */
export function readDraft(who: string, ticket: number | string): TicketDraft {
  const x = readAll(who).items[String(ticket)];
  const pics = picturesOf(who).get(String(ticket)) ?? [];
  return { text: x?.text ?? "", note: x?.note === true, pics };
}

/** Keeps a ticket's draft; one with no words and no pictures is let go */
export function saveDraft(who: string, ticket: number | string, d: TicketDraft) {
  const id = String(ticket);
  if (d.pics.length) picturesOf(who).set(id, d.pics);
  else picturesOf(who).delete(id);
  try {
    const kept = Object.entries(readAll(who).items).filter(([k]) => k !== id);
    if (d.text.trim() || d.pics.length) kept.push([id, { at: Date.now(), text: d.text, note: d.note }]);
    kept.sort((a, b) => b[1].at - a[1].at).splice(MOST);
    if (kept.length) sessionStorage.setItem(KEY, JSON.stringify({ who, items: Object.fromEntries(kept) } satisfies Saved));
    else sessionStorage.removeItem(KEY);
  } catch {
    /* storage off or full: the text stays in the box, only not kept for later */
  }
}

/** What stays in the box once `sent` was sent: only what was added since */
export function leftAfter(now: TicketDraft, sent: TicketDraft): TicketDraft {
  const text = now.text === sent.text ? "" : now.text.startsWith(sent.text) ? now.text.slice(sent.text.length).trimStart() : now.text;
  const gone = [...sent.pics];
  const pics = now.pics.filter((p) => {
    const i = gone.indexOf(p);
    if (i >= 0) gone.splice(i, 1);
    return i < 0;
  });
  return { text, note: now.note, pics };
}

/* ---------------- a reply on its way ----------------
   Kept here and not in the box: the staff member may open another ticket and come back before the answer, and the new box
   must know that this text is already being sent. */
const sending = new Map<string, Promise<boolean>>();
const keys = new Map<string, { what: string; key: string }>();
const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `k${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`);

/** The send of this ticket now on its way, if any */
export const sendingNow = (ticket: number | string) => sending.get(String(ticket)) ?? null;

/** Runs one send at a time for a ticket: null (and nothing is sent) while another is on its way. `run` gets the request's
    key, the same for the same content until it was sent, so a retry after a lost answer is not saved twice
    (server/onceKey.ts), and says whether it was sent. */
export function sendOnce(ticket: number | string, what: unknown, run: (key: string) => Promise<boolean>): Promise<boolean> | null {
  const id = String(ticket);
  if (sending.has(id)) return null;
  const text = JSON.stringify(what);
  const had = keys.get(id);
  const mine = had && had.what === text ? had : { what: text, key: newKey() };
  keys.set(id, mine);
  const p = (async () => {
    try {
      const ok = await run(mine.key);
      if (ok && keys.get(id) === mine) keys.delete(id);
      return ok;
    } finally {
      sending.delete(id);
    }
  })();
  sending.set(id, p);
  return p;
}

/** Forgets every draft (signing out) */
export function forgetTicketDrafts() {
  pictures = { who: "", of: new Map() };
  keys.clear();
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* nothing kept */
  }
}
