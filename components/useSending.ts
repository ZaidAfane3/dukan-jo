"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSaveHold } from "./saveHold";
import { SAME_PRESS_MS, type Answer } from "./sendChange";
import { useSaveState } from "./StatefulButton";

/* A form's own side of sending (the sending itself: sendChange.ts). A new form:

     const form = useSending();                                   // or useSending(row.id): one box for several items
     const [err, setErr] = useSaid([title, body]);                // goes as soon as one of them changes
     const leave = useLeaveGuard(!form.saved && changed, form.busy);
     const save = async () => {
       const r = await form.send(() => send("/api/…", "POST", { title, body }));
       if (r === undefined) return;                               // already on its way, or the form shows another item now
       if (!r.ok) return setErr(saveFailWords(t, saveFail(r)));
       form.afterSaved(onDone);
     };
     <form ref={form.hold} …> … <SaveBtn state={form.state}>    // nothing can be typed while it saves or closes

   A form that stays open after its save leaves `ref={form.hold}` out and compares what is typed with what was sent, so
   words typed meanwhile stay and count as unsaved. One saved with the account's own saves (localStorage, serverSync.ts)
   uses useSendSave.ts instead. */

const kept = (r: unknown) => {
  const a = r as { ok?: unknown; status?: unknown } | null | undefined;
  return !!a && (typeof a.ok === "boolean" ? a.ok : a.status === 200);
};

/** `item`: what the form is about. When it changes, an answer still on its way is not this form's any more. */
export function useSending(item: unknown = "") {
  const { state, start, finish, reset: idle, afterSaved: closeAfter } = useSaveState();
  /* the send now on its way; another item, or the form gone, lets go of it */
  const going = useRef<object | null>(null);
  /* until when a press is still the one just answered (a double click); for ever once the form is closing */
  const over = useRef(0);
  const reset = useCallback(() => {
    going.current = null;
    over.current = 0;
    idle();
  }, [idle]);
  useEffect(() => reset, [item, reset]);
  const afterSaved = useCallback(
    (then: () => void) => {
      over.current = Infinity;
      closeAfter(() => {
        /* closed: a form that stays on the page (the sales goal's) is not saving any more, so nothing waits for it */
        reset();
        then();
      });
    },
    [closeAfter, reset],
  );
  const saved = state === "success";
  const busy = state === "loading" || saved;
  const hold = useSaveHold<any>(busy);
  /** Runs `job` with the button turning, one at a time. Gives back its answer, or undefined when there is nothing to do
      with it. `ok`: whether it was kept (default: send's `ok`, or merchantCall's status 200). */
  const send = useCallback(
    async <T,>(job: () => Promise<T>, ok: (r: T) => boolean = kept): Promise<T | undefined> => {
      if (going.current || Date.now() < over.current) return undefined;
      const mine = (going.current = {});
      start();
      let r: T;
      try {
        r = await job();
      } catch (e) {
        if (going.current === mine) {
          going.current = null;
          finish(false);
        }
        throw e;
      }
      if (going.current !== mine) return undefined;
      going.current = null;
      const fine = ok(r);
      if (fine) over.current = Date.now() + SAME_PRESS_MS;
      finish(fine);
      return r;
    },
    [start, finish],
  );
  return { state, busy, saved, hold, send, reset, afterSaved };
}

/** Words about what is typed ("write a title", why a save was refused): shown until `typed` changes. In the place of
    useState(""). */
export function useSaid(typed: unknown): [string, (words: string) => void] {
  const [errors, say] = useBoxErrors<{ words?: string }>({ words: typed });
  return [errors.words ?? "", useCallback((words: string) => say({ words }), [say])];
}

/** The same for a form that marks each box: a box's error goes when that box changes, the others stay. `values`: what
    is in each box, by the names the errors use. */
export function useBoxErrors<E extends object>(values: { [K in keyof E]?: unknown }): [E, (errors: E) => void] {
  const [errors, setErrors] = useState({} as E);
  /* what the errors are about: the values as the errors are first drawn, so with what the form itself changed along with
     them (a wrong code emptied) */
  const about = useRef<{ errors: E; values: Record<string, string> } | null>(null);
  const now = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, JSON.stringify(v) ?? ""]));
  if (about.current?.errors !== errors) about.current = { errors, values: now };
  const was = about.current.values;
  const say = useCallback((next: E) => setErrors({ ...next }), []);
  return [Object.fromEntries(Object.entries(errors).filter(([k, e]) => e && was[k] === now[k])) as E, say];
}

type Send = (path: string, method: "POST" | "PUT" | "PATCH", body: unknown) => Promise<Answer>;
type Body = Record<string, unknown>;

/** Makes something at `path` that can be changed after (a draft, a page, a developer). When the last try's answer was
    lost and the words were changed since, that try is asked about first (its own words, so its own key): if it was made,
    `change` sends the new words to it, so there is one with the latest words, never two. Remembered by this form for
    this `item` only: another form, another thing or the next person signed in never touches it. */
export function useMakeOnce(item: unknown = "") {
  const unsure = useRef<Body | null>(null);
  useEffect(() => () => void (unsure.current = null), [item]);
  return useCallback(
    async (path: string, body: Body, send: Send, change: (made: any, was: any) => Promise<Answer>): Promise<Answer> => {
      const lost = (r: Answer) => r.status === 0 || r.status >= 500;
      const was = unsure.current;
      if (was && JSON.stringify(was) !== JSON.stringify(body)) {
        const first = await send(path, "POST", was);
        if (lost(first)) return first;
        if (first.ok) {
          const r = await change(first.data, was);
          /* the answer the form waits for names the thing made (not changed yet: still remembered, asked about again) */
          if (r.ok) unsure.current = null;
          return r.ok ? { ...r, data: { ...first.data, ...r.data } } : r;
        }
      }
      const r = await send(path, "POST", body);
      unsure.current = lost(r) ? body : null;
      return r;
    },
    [],
  );
}
