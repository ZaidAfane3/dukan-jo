"use client";

import { useCallback, useEffect, useRef } from "react";

/* The one leave guard of the dashboard: a form with changes that are not saved never loses them without a word.
   - A form calls useLeaveGuard(dirty, busy) and closes through the `leave` it gets back: Cancel, Escape, a press outside
     and its own Back ask first when something changed, and do it at once when nothing did.
   - LeaveAsk.tsx, drawn once by DashboardBar, draws the question; leaveWatch.ts watches the ways out of the page: a menu
     link, the browser's Back, a reload and closing the tab. Diwan has the same with its own box (diwan/useUnsaved.tsx).
   - What moves to another page from code (the search, the bell, the account menu, log out) goes through leaveFirst().
   `busy`: a message on its way. Nothing closes it meanwhile, so its answer is always seen. (A log out waits for it: LogOut.tsx.)
   The page editor and a new support ticket have a question of their own ("Save as draft"): useOwnLeave puts it in this
   one's place. */

export type LeaveForm = { dirty: () => boolean; busy: () => boolean; own?: (then: () => void) => void; /* which form, on a page with several open */ place?: string; /* its own question, where "changes that are not saved" does not fit */ words?: { en: string; ar: string } };

const forms = new Set<LeaveForm>();
const heard = new Set<() => void>();
let asking: { then: () => void; about: LeaveForm[] } | null = null;
/* he said yes to leaving the page: nothing asks again while it goes */
let releasedUntil = 0;
const RELEASE_MS = 1500;
/* how many times something moved off the page */
let exits = 0;

const tell = () => {
  /* what it asks about was saved or closed meanwhile: nothing to ask any more */
  if (asking && !asking.about.some((f) => forms.has(f) && (f.dirty() || f.busy()))) asking = null;
  heard.forEach((f) => f());
};

export const onLeaveChange = (f: () => void) => {
  heard.add(f);
  return () => void heard.delete(f);
};
export const leaveAsking = () => asking;
export const leaveReleased = () => Date.now() < releasedUntil;
export const releaseLeave = () => {
  releasedUntil = Date.now() + RELEASE_MS;
};
export const leaveExits = () => exits;
/** Something typed here would be lost (a form with its own question watches the page's exits by itself) */
export const leaveHeld = () => [...forms].some((f) => !f.own && (f.dirty() || f.busy()));

/** A form of this page has a message on its way */
export const leaveBusy = () => [...forms].some((f) => f.busy());
/** Waits for those messages, at most `ms` */
export const leaveFree = (ms: number) =>
  new Promise<void>((done) => {
    if (!leaveBusy()) return done();
    const end = () => {
      clearTimeout(late);
      stop();
      done();
    };
    const stop = onLeaveChange(() => !leaveBusy() && end());
    const late = setTimeout(end, ms);
  });

export function addLeaveForm(form: LeaveForm) {
  forms.add(form);
  tell();
  return () => {
    forms.delete(form);
    tell();
  };
}

/** Does `then`, asking first when a form has changes that are not saved. `only`: that form (or the ones it picks) is
    closing, not the page. */
export function leaveFirst(then: () => void, only?: LeaveForm | ((f: LeaveForm) => boolean)) {
  if (!only) exits++;
  const list = typeof only === "function" ? [...forms].filter(only) : only ? [only] : [...forms];
  if (list.some((f) => f.busy())) return;
  const held = list.filter((f) => f.dirty());
  if (!held.length || (!only && leaveReleased())) return then();
  const own = held.find((f) => f.own)?.own;
  if (own) return own(then);
  asking = {
    about: held,
    then: () => {
      if (!only) releaseLeave();
      then();
    },
  };
  tell();
}

export function answerLeave(yes: boolean) {
  const a = asking;
  asking = null;
  tell();
  if (yes) a?.then();
}

/** `dirty`: what is typed differs from what was there when the form opened. Gives back `leave(then)` for its own exits. */
export function useLeaveGuard(dirty: boolean, busy = false, words?: LeaveForm["words"]) {
  const now = useRef({ dirty, busy });
  now.current = { dirty, busy };
  const form = useRef<LeaveForm>({ dirty: () => now.current.dirty, busy: () => now.current.busy, words });
  useEffect(() => addLeaveForm(form.current), []);
  useEffect(tell, [dirty, busy]);
  return useCallback((then: () => void) => leaveFirst(then, form.current), []);
}

/** The same for a form whose parts keep what is typed by themselves: `dirty` is asked when it matters, never read ahead */
export function useLeaveCheck(dirty: () => boolean, busy = false, place?: string) {
  const now = useRef({ dirty, busy });
  now.current = { dirty, busy };
  useEffect(() => addLeaveForm({ dirty: () => now.current.dirty(), busy: () => now.current.busy, place }), [place]);
  /* after every effect of this draw, so the parts have what was typed */
  useEffect(() => queueMicrotask(tell));
}

/** True once `values` differ from what they were when the form opened */
export function useChanged(values: unknown) {
  const now = JSON.stringify(values);
  const first = useRef(now);
  return now !== first.current;
}

/** A form that asks with its own box: `ask(then)` opens it, for leaveFirst() */
export function useOwnLeave(dirty: () => boolean, ask: (then: () => void) => void) {
  const now = useRef({ dirty, ask });
  now.current = { dirty, ask };
  useEffect(() => addLeaveForm({ dirty: () => now.current.dirty(), busy: () => false, own: (then) => now.current.ask(then) }), []);
}
