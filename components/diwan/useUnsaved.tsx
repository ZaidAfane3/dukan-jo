"use client";

import { useCallback, useRef, useSyncExternalStore } from "react";
import { answerLeave, leaveAsking, leaveFirst, onLeaveChange, useLeaveCheck } from "../leaveGuard";
import { useLeaveWatch } from "../leaveWatch";
import { Dialog } from "./dialogs";
import { Btn, useT } from "./ui";

/* A Diwan form never loses what was typed without a word. The guard is the dashboard's own (leaveGuard.ts); here is what
   Diwan's forms need of it:
   - the form (or the page that holds it) calls useUnsaved(form, opened), or useLeaveGuard(dirty) / useLeaveCheck(...);
   - whatever closes it or puts another in its place (Cancel, Edit on another row, a tab) goes through useAskUnsaved();
   - UnsavedWatch, mounted once by the console's layout, draws the question and watches the ways out of the page: a link,
     the browser's Back, a reload and closing the tab. */

/** What a form started from, to tell whether it changed: taken when it opens and again when another one is opened in its
    place (`opened`, another value each time) */
export type FormStart = { opened: unknown; text: string } | null;
export const formStart = (was: FormStart, form: unknown, opened: unknown): FormStart =>
  form == null ? null : was && was.opened === opened ? was : { opened, text: JSON.stringify(form) };
export const formChanged = (start: FormStart, form: unknown) => form != null && !!start && JSON.stringify(form) !== start.text;

/** `form`: what is typed (null: no form open). `opened`: another value each time another one is opened in the same place.
    `busy`: its save is on its way. `place`: its name on a page with several forms. Gives back `saved(form)`, for a form
    that stays open after its save. */
export function useUnsaved(form: unknown, opened: unknown = 0, busy = false, place?: string) {
  const start = useRef<FormStart>(null);
  start.current = formStart(start.current, form, opened);
  const now = useRef({ form, opened });
  now.current = { form, opened };
  useLeaveCheck(() => formChanged(start.current, now.current.form), busy, place);
  return useCallback((kept: unknown) => {
    start.current = { opened: now.current.opened, text: JSON.stringify(kept) };
  }, []);
}

/** Gives `ask(then)`: does `then` at once when nothing would be lost, else asks first. Nothing happens during a save.
    `place`: only about that form, when only it closes. */
export function useAskUnsaved(place?: string) {
  return useCallback((then: () => void) => leaveFirst(then, (f) => place === undefined || f.place === place), [place]);
}

export function UnsavedWatch() {
  const t = useT();
  const asking = useSyncExternalStore(onLeaveChange, leaveAsking, () => null);
  useLeaveWatch("/diwan");
  if (!asking) return null;
  return (
    <Dialog
      title={t("Discard your changes?", "تجاهل تعديلاتك؟")}
      body={t("What you typed is not saved and will be lost.", "ما كتبته لم يُحفظ وسيضيع.")}
      tone="danger"
      onClose={() => answerLeave(false)}
      onSubmit={() => answerLeave(true)}
      footer={
        <>
          <Btn type="button" kind="ghost" onClick={() => answerLeave(false)} data-autofocus>{t("Keep editing", "متابعة التعديل")}</Btn>
          <Btn type="submit" kind="danger">{t("Discard", "تجاهل")}</Btn>
        </>
      }
    />
  );
}
