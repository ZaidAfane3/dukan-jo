"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { BastahLogo } from "./BastahLogo";
import { brandName } from "./content";
import type { HeardChoice } from "./diwan/platformSettings";
import { LIMITS } from "./diwan/platformSettings";
import { isStaffPage } from "./diwan/nav";
import { signedInAs } from "./demoSandbox";
import { merchantCall, onServer } from "./merchantApi";
import { popupSlot, popupSlotChanged, watchStarted } from "./MerchantPopup";
import { pageLocal, pageTab, type PageStorage } from "./pageStorage";
import { usePrefs } from "./Prefs";
import { StatefulButton } from "./StatefulButton";
import { useSending } from "./useSending";
import { guideOn } from "./welcomeGuideState";
import { whyRefused } from "./whyRefused";

/* «كيف سمعت عن بسطة؟» / "How did you hear about Bastah?" (owner, 15 Dec 2026): a small pop-up a new merchant gets once,
   the first time he is signed in, with a few big choices (one tap answers) and «تخطي» / "Skip". Answered or skipped, it
   is never asked again: the server keeps it on the account (app/api/account/heard-about, accounts.heard_about). Diwan
   switches it on or off and sets the choices (platform setting heard_about); accounts made before it are never asked.

   The order after signing in: this one first, then the 2-step sign-in ask (TwoStepPrompt.tsx waits while
   heardAboutPending() says so, and tries again on onHeardAboutChange), then the store setup steps. Bastah's pop-ups and
   the rejected-document one wait too: this one takes the tab's pop-up place (MerchantPopup.tsx popupSlot) as the page
   opens, while it asks the server.

   When it shows: as a page opens (the dashboard's bar draws it on every merchant page, /onboarding included), only if
   nothing was started there meanwhile and the page is calm (MerchantPopup.tsx watchStarted / pageIsCalm, the rule every
   pop-up follows) and the server answered within LATE; otherwise on the next page that opens (the answer is kept for
   this tab, so then it shows at once). Never in the designer, the platform tour, staff (Diwan) pages or a store's public
   pages. Signed in on Bastah's server only. Esc is "Skip". */

const words = {
  en: {
    title: (brand: string) => `How did you hear about ${brand}?`,
    sub: "Pick one. It helps us reach more store owners like you.",
    other: "Other",
    otherLabel: "Where did you hear about us? (optional)",
    otherHint: "e.g. a YouTube video",
    send: "Send",
    skip: "Skip",
    failed: "Your answer wasn't saved. Try again.",
  },
  ar: {
    title: (brand: string) => `كيف سمعت عن ${brand}؟`,
    sub: "اختر إجابة واحدة، فهذا يساعدنا على الوصول إلى أصحاب متاجر مثلك.",
    other: "أخرى",
    otherLabel: "أين سمعت عنّا؟ (اختياري)",
    otherHint: "مثال: فيديو على يوتيوب",
    send: "إرسال",
    skip: "تخطي",
    failed: "لم تُحفظ إجابتك. حاول مجددًا.",
  },
};

/* the server's answer later than this after the page opened: it shows on the next page instead of late */
const LATE = 6000;
/* pages it never shows on: the designer and the platform tour */
const NOT_ON = ["/design", "/demo"];
const notOn = (path: string) => NOT_ON.some((p) => path === p || path.startsWith(`${p}/`));

/* this browser knows the account answered, skipped or was never to be asked: the server is not asked again ("bastah-"
   keys are never synced) */
const DONE = "bastah-heard-done:";
/* this tab asks no more for this account: Diwan has it off, or the server could not be reached or keep a skip (asked
   again in a new tab or sign-in; a log out forgets it, components/forgetAccount.ts) */
const CHECKED = "bastah-heard-checked:";
/* the same, for when the browser's storage is blocked */
const settledHere = new Set<string>();

const read = (store: PageStorage, key: string) => {
  try {
    return store.getItem(key) === "1";
  } catch {
    return false;
  }
};
const write = (store: PageStorage, key: string) => {
  try {
    store.setItem(key, "1");
  } catch {
    /* storage blocked: settledHere keeps it for this page */
  }
};

/* the server said to ask: its choices, kept for this tab so a later page shows it at once */
type Ask = { choices: HeardChoice[]; other: boolean };
let known: { who: string; ask: Ask } | null = null;

const waiting = new Set<() => void>();
/** Calls `f` when the question is settled for this tab (answered, skipped, or nothing to ask): the 2-step sign-in ask
    (TwoStepPrompt.tsx) waits for it. Returns the way to stop. */
export function onHeardAboutChange(f: () => void): () => void {
  waiting.add(f);
  return () => void waiting.delete(f);
}

/** Whether "How did you hear about Bastah?" may still be asked in this tab: the 2-step sign-in ask waits while it is.
    False for a signed-out page, the platform tour, staff pages, and once it is answered, skipped or not to be asked. */
export function heardAboutPending(): boolean {
  if (typeof window === "undefined" || !onServer()) return false;
  if (isStaffPage(window.location.pathname, window.location.search)) return false;
  const who = signedInAs() ?? "";
  return !settledHere.has(who) && !read(pageLocal, DONE + who) && !read(pageTab, CHECKED + who);
}

/** Settled for this account: `done` for good (this browser remembers it), else for this tab. The ones waiting are told
    at once and drawn before the tab's pop-up place is handed on, so the 2-step ask comes next, before any other pop-up */
function settle(done: boolean) {
  const who = signedInAs() ?? "";
  if (settledHere.has(who)) return;
  settledHere.add(who);
  if (known?.who === who) known = null;
  write(done ? pageLocal : pageTab, (done ? DONE : CHECKED) + who);
  flushSync(() => {
    for (const f of [...waiting]) f();
  });
}

/* the menu's two-tone megaphone (Dark line, its body in Lavender tint, no tile; same drawing as Campaigns.tsx), owner 15 Dec 2026:
   decoration only */
const MEGAPHONE_BODY = "M16 5.5C17.42 4.886 18.788 4.02 20 3.214C20.186 3.095 20.407 3.022 20.638 3.004C20.869 2.986 21.101 3.024 21.309 3.113C21.517 3.202 21.691 3.339 21.813 3.508C21.935 3.677 22 3.872 22 4.071V17.429C22 17.628 21.935 17.823 21.813 17.992C21.691 18.161 21.517 18.298 21.309 18.387C21.101 18.476 20.869 18.516 20.638 18.496C20.407 18.478 20.186 18.405 20 18.286C18.788 17.48 17.42 16.614 16 16C14.849 15.4 13.664 15 12.5 15H5C3.34315 15 2 13.6569 2 12V9.5C2 7.84315 3.34315 6.5 5 6.5H12.5C13.664 6.5 14.849 6.1 16 5.5Z";
function MegaphoneIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="var(--icon-line)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d={MEGAPHONE_BODY} fill="var(--icon-tint)" stroke="none" />
      <path d={`${MEGAPHONE_BODY}M10 15V19C10 20.1046 9.10457 21 8 21C6.2 21 5.5 18.5 5.5 15M16 5.5V16`} />
    </svg>
  );
}

/* the same megaphone, huge, behind the page: its body in Lavender tint, its line Lavender (decoration only) */
function BigMegaphone() {
  return (
    <svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="rgb(var(--lavender))" strokeWidth="0.6" strokeLinecap="round" strokeLinejoin="round">
      <path d={MEGAPHONE_BODY} fill="rgb(var(--lavender-tint))" stroke="none" />
      <path d={`${MEGAPHONE_BODY}M10 15V19C10 20.1046 9.10457 21 8 21C6.2 21 5.5 18.5 5.5 15M16 5.5V16`} />
    </svg>
  );
}

export function HeardAbout() {
  const { lang } = usePrefs();
  const w = words[lang];
  const [ask, setAsk] = useState<Ask | null>(null);
  /* the choice being sent (its buttons wait), "other" while his own words are open, and a save that failed */
  const [picked, setPicked] = useState<string | null>(null);
  const [otherOpen, setOtherOpen] = useState(false);
  const [note, setNote] = useState("");
  const [failed, setFailed] = useState("");
  const box = useRef<HTMLDivElement>(null);
  /* whether this one holds the tab's pop-up place (read when the page goes away, after the state may have moved on) */
  const holds = useRef({ on: false });
  const pathname = usePathname();
  /* one answer at a time: Esc or «تخطي» while an answer is on its way sends nothing more */
  const form = useSending(pathname);
  const sending = form.busy ? picked : null;
  const here = useRef(pathname);
  useEffect(() => {
    here.current = pathname;
  }, [pathname]);

  /* a layout effect: the pop-up place is taken before the other pop-ups' turn, as the page opens */
  useLayoutEffect(() => {
    const path = pathname || window.location.pathname;
    /* (the welcome guide is open: asked on a page that opens after it) */
    if (!heardAboutPending() || notOn(path) || popupSlot.open || guideOn()) return;
    const who = signedInAs() ?? "";
    popupSlot.open = true;
    const h = holds.current;
    h.on = true;
    let gone = false;
    const opened = Date.now();
    /* anything the merchant starts on this page before it shows (the same rule for every pop-up) */
    const watch = watchStarted();
    const show = (a: Ask) => {
      if (gone) return;
      const busy = watch.busy();
      watch.stop();
      /* busy, late, or the app moved on: the next page that opens shows it (the place stays taken on this page, so no
         other pop-up drops on a merchant who is busy here either) */
      if (busy || Date.now() - opened > LATE || here.current !== path || window.location.pathname !== path) return;
      setAsk(a);
    };
    if (known?.who === who) show(known.ask);
    else {
      void merchantCall("/api/account/heard-about", "GET").then((r) => {
        if (gone) return;
        if (r?.status === 200 && r.data.ask === true && Array.isArray(r.data.choices)) {
          known = { who, ask: { choices: r.data.choices as HeardChoice[], other: r.data.other === true } };
          return show(known.ask);
        }
        watch.stop();
        /* nothing to ask: for good (answered, skipped, an older account), or for this tab (Diwan has it off, signed out,
           the server unreachable). As close() does: the place is freed first, then settled (the 2-step ask takes the
           place now, on this first page), then handed on to the others */
        const held = h.on;
        h.on = false;
        if (held) popupSlot.open = false;
        settle(r?.status === 200 && r.data.done === true);
        if (held) popupSlotChanged();
      });
    }
    return () => {
      gone = true;
      watch.stop();
      /* leaving the page frees the tab for the next one */
      if (h.on) popupSlot.open = false;
      h.on = false;
      setAsk(null);
    };
  }, [pathname]);

  /* closed: settled first (the 2-step ask takes the place now), then the place is handed on to the others */
  const close = (done: boolean) => {
    setAsk(null);
    holds.current.on = false;
    popupSlot.open = false;
    settle(done);
    popupSlotChanged();
  };

  const answer = async (choice: string) => {
    const from = here.current;
    const r = await form.send(async () => {
      setPicked(choice);
      setFailed("");
      const said = await merchantCall("/api/account/heard-about", "POST", { choice, ...(choice === "other" && note.trim() ? { note: note.trim() } : {}) });
      /* he opened another page meanwhile: kept all the same, so it is not asked there. The place is freed only when this
         one holds it there: another pop-up may have it by now */
      if (said?.status === 200 && here.current !== from) {
        if (holds.current.on) close(true);
        else settle(true);
      }
      return said;
    });
    if (r === undefined) return;
    if (r?.status === 200) return close(true);
    /* Diwan switched it off meanwhile, or signed out: nothing more to ask in this tab */
    if (r && (r.status === 403 || r.status === 401)) return close(false);
    /* a skip the server could not keep (offline, busy, too many requests): it goes all the same, for this tab only, and
       is asked again at the next sign-in, so it never stays over the page. An answer stays open, to try again */
    if (choice === "skip") return close(false);
    setFailed(whyRefused(lang, r) || w.failed);
  };

  /* while it is open: Esc is "Skip", Tab stays inside it, the page under it does not scroll, and the focus comes back */
  useEffect(() => {
    if (!ask) return;
    const before = document.activeElement as HTMLElement | null;
    const focusables = () => Array.from(box.current?.querySelectorAll<HTMLElement>("button:not([disabled]), input") ?? []);
    focusables()[0]?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        return void answer("skip");
      }
      if (e.key !== "Tab") return;
      const f = focusables();
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", key);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", key);
      document.body.style.overflow = overflow;
      before?.focus?.({ preventScroll: true });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask]);

  if (!ask) return null;
  const choice = (id: string, label: string, wide = false) => (
    <button
      key={id}
      type="button"
      disabled={!!sending}
      aria-pressed={sending === id || (id === "other" && otherOpen)}
      onClick={() => (id === "other" ? setOtherOpen(true) : void answer(id))}
      className={`min-h-14 rounded-2xl px-4 py-3 text-base font-semibold ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-default ${
        sending === id || (id === "other" && otherOpen) ? "bg-brand-mist ring-primary" : "bg-card ring-fg/10 hover:ring-primary/60 disabled:opacity-60"
      } ${wide ? "col-span-2" : ""}`}
    >
      {label}
    </button>
  );
  /* two to a row; with an odd number the last one takes the whole row */
  const all = [...ask.choices.map((c) => ({ id: c.id, label: lang === "ar" ? c.ar : c.en })), ...(ask.other ? [{ id: "other", label: w.other }] : [])];
  return (
    /* the whole page, not a pop-up (owner, 16 Dec 2026), with a huge megaphone behind it; same questions and rules */
    <div data-dukkan-popup data-heard-about className="fixed inset-0 z-[100] overflow-y-auto overflow-x-hidden bg-page">
      <div aria-hidden className="pointer-events-none fixed -bottom-[12vh] -end-[10vw] h-[95vh] w-[95vh] opacity-[0.16] rtl:-scale-x-100">
        <BigMegaphone />
      </div>
      <div className="relative flex min-h-full flex-col px-5 py-6 sm:px-10">
        <BastahLogo height={44} />
        <div
          ref={box}
          role="dialog"
          aria-modal="true"
          aria-labelledby="heard-about-title"
          aria-describedby="heard-about-sub"
          className="dash dk-pop m-auto w-full max-w-xl py-10 text-fg"
        >
        <MegaphoneIcon />
        <h2 id="heard-about-title" className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">
          {w.title(brandName(lang))}
        </h2>
        <p id="heard-about-sub" className="mt-2 text-base leading-relaxed text-muted">
          {w.sub}
        </p>
        <div className="mt-8 grid grid-cols-2 gap-3">
          {all.map((c, i) => choice(c.id, c.label, all.length % 2 === 1 && i === all.length - 1))}
        </div>
        {ask.other && otherOpen && (
          <form
            className="mt-4"
            onSubmit={(e) => {
              e.preventDefault();
              void answer("other");
            }}
          >
            <label htmlFor="heard-about-note" className="mb-1.5 block text-sm font-semibold">
              {w.otherLabel}
            </label>
            <div className="flex gap-2">
              <input
                id="heard-about-note"
                autoFocus
                value={note}
                readOnly={!!sending}
                maxLength={LIMITS.heardNote}
                placeholder={w.otherHint}
                onChange={(e) => (setNote(e.target.value), setFailed(""))}
                className="h-11 min-w-0 flex-1 rounded-xl bg-page px-3 text-sm ring-1 ring-control placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-primary"
              />
              <StatefulButton
                type="submit"
                state={picked === "other" ? form.state : "idle"}
                className="h-11 shrink-0 rounded-xl bg-ink px-5 text-sm font-semibold text-onink transition hover:bg-deep"
              >
                {w.send}
              </StatefulButton>
            </div>
          </form>
        )}
        {failed && (
          <p role="alert" className="mt-3 text-sm text-red-600">
            {failed}
          </p>
        )}
        <button
          type="button"
          disabled={!!sending}
          onClick={() => void answer("skip")}
          className="mt-4 h-11 w-full rounded-xl text-sm font-semibold text-muted transition hover:bg-soft hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {w.skip}
        </button>
        </div>
      </div>
      <style>{`@keyframes dkPop{from{opacity:0;transform:translateY(12px) scale(.97)}to{opacity:1;transform:none}}.dk-pop{animation:dkPop .25s ease-out}@media (prefers-reduced-motion: reduce){.dk-pop{animation:none}}`}</style>
    </div>
  );
}
