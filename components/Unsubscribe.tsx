"use client";

import { useEffect, useRef, useState } from "react";
import { sendChange } from "./sendChange";
import { UNSUB_REASONS, type UnsubReason } from "./campaignRules";
import { BastahLogo } from "./BastahLogo";
import { brandName } from "./content";
import { usePageTitle } from "./pageTitle";

/* The page a store's campaign email links to for "Unsubscribe" (app/unsubscribe, server/campaigns.ts), and where a mail
   app's own "Unsubscribe" leads when it opens the address in a browser. One click (owner, 19 Dec 2026): the server's
   GET changes nothing (a mail scanner that opens every link unsubscribes nobody); this page's script POSTs the
   unsubscribe as it loads, then says "You're unsubscribed" with the store's name and logo, an "Undo" that subscribes
   that same address again, and an optional reason in one line (kept on the unsubscribe's own row, beside the
   address's fingerprint, never the address; the store sees only how many gave each, and an "Undo" takes it away).
   In the language the email was read in (the link's l=), with a switch to the other that changes the words in place (no new load, so it never unsubscribes again after an "Undo"). After an "Undo", a reload of this tab doesn't
   unsubscribe again either (kept in this tab only); a fresh open of the email's link does. A link that isn't a real
   one says so and does nothing. An empty store name (the server couldn't read it as the page opened): the words say
   "this store". */

const words = {
  ar: {
    working: "جارٍ إلغاء اشتراكك…",
    done: "تم إلغاء اشتراكك",
    doneLine: (s: string) => (s ? `لن تصلك رسائل متجر «${s}» التسويقية بعد الآن.` : "لن تصلك رسائل هذا المتجر التسويقية بعد الآن."),
    undo: "تراجع",
    back: "عدت مشتركًا",
    backLine: (s: string) => (s ? `ستصلك رسائل متجر «${s}» من جديد.` : "ستصلك رسائل هذا المتجر من جديد."),
    again: "إلغاء الاشتراك",
    busy: "جارٍ الحفظ…",
    reason: "لماذا؟ (اختياري)",
    reasonNone: "اختر سببًا",
    reasons: {
      "too-many": "تصلني رسائل كثيرة",
      "not-relevant": "الرسائل لا تهمّني",
      "never-signed-up": "لم أشترك أصلًا",
      other: "سبب آخر",
    } as Record<UnsubReason, string>,
    thanks: "شكرًا لك.",
    bad: "هذا الرابط غير صالح. افتح رابط إلغاء الاشتراك من آخر رسالة وصلتك.",
    slow: "محاولات كثيرة. انتظر قليلًا ثم حاول مجددًا.",
    fail: "تعذّر الحفظ. تحقّق من اتصالك وحاول مجددًا.",
    retry: "حاول مجددًا",
    other: "English",
    by: "أُرسلت الرسائل عبر بسطة.",
  },
  en: {
    working: "Unsubscribing you…",
    done: "You're unsubscribed",
    doneLine: (s: string) => `You won't get marketing emails from ${s || "this store"} any more.`,
    undo: "Undo",
    back: "You're subscribed again",
    backLine: (s: string) => `You'll get emails from ${s || "this store"} again.`,
    again: "Unsubscribe",
    busy: "Saving…",
    reason: "Why? (optional)",
    reasonNone: "Choose a reason",
    reasons: {
      "too-many": "I get too many emails",
      "not-relevant": "The emails aren't relevant to me",
      "never-signed-up": "I never signed up",
      other: "Another reason",
    } as Record<UnsubReason, string>,
    thanks: "Thank you.",
    bad: "This link isn't valid. Open the unsubscribe link from the latest email you got.",
    slow: "Too many tries. Wait a while and try again.",
    fail: "It couldn't be saved. Check your connection and try again.",
    retry: "Try again",
    other: "العربية",
    by: "The emails were sent with Bastah.",
  },
};

type State = "working" | "unsubscribed" | "back";
type Action = "unsubscribe" | "undo";
/* this tab's note that its reader pressed "Undo" for a link (sessionStorage: this tab only, gone when it closes) */
const undoneKey = (t: string) => `unsub-undone:${t}`;
const note = (t: string, on: boolean) => {
  try {
    if (on) sessionStorage.setItem(undoneKey(t), "1");
    else sessionStorage.removeItem(undoneKey(t));
  } catch {
    /* storage off: a reload unsubscribes again, as the link says */
  }
};
const undoneHere = (t: string) => {
  try {
    return sessionStorage.getItem(undoneKey(t)) === "1";
  } catch {
    return false;
  }
};

export function Unsubscribe({ token, store, logo, lang: first }: { token: string; store: string; logo: string; lang: "ar" | "en" }) {
  const [lang, setLang] = useState(first);
  const w = words[lang];
  usePageTitle(`${brandName(lang)} | ${w.again}`);
  const [state, setState] = useState<State>("working");
  const [busy, setBusy] = useState<Action | null>(null);
  const [problem, setProblem] = useState<{ what: "fail" | "slow" | "bad"; retry: Action } | null>(null);
  const [reason, setReason] = useState<UnsubReason | "">("");
  const [thanked, setThanked] = useState(false);
  /* a reason on its way, and how many times the subscription changed: an answer from before an "Undo" thanks for nothing */
  const [telling, setTelling] = useState(false);
  const turn = useRef(0);

  const post = (body: Record<string, unknown>) =>
    sendChange("/api/public/unsubscribe", "POST", { t: token, ...body });

  const send = async (action: Action) => {
    turn.current++;
    setBusy(action);
    setProblem(null);
    const r = await post({ action });
    setBusy(null);
    if (!r.ok) return setProblem({ what: r.status === 429 ? "slow" : r.status === 404 ? "bad" : "fail", retry: action });
    note(token, action === "undo");
    setState(action === "undo" ? "back" : "unsubscribed");
    if (action === "undo") {
      setReason("");
      setThanked(false);
    }
  };

  /* the one click: as the page opens, once (React's second run in development included) */
  const started = useRef(false);
  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    if (undoneHere(token)) setState("back");
    else void send("unsubscribe");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const pick = async (v: UnsubReason | "") => {
    setReason(v);
    if (!v || thanked) return;
    /* kept once by the server; a failure here is not worth troubling the reader with */
    const mine = turn.current;
    setTelling(true);
    const r = await post({ action: "reason", reason: v });
    setTelling(false);
    if (r.ok && mine === turn.current) setThanked(true);
  };

  /* the other language in place, and in the address too (a reload or a shared tab keeps it) */
  const other = lang === "ar" ? "en" : "ar";
  const switchLang = () => {
    setLang(other);
    try {
      const u = new URL(window.location.href);
      u.searchParams.set("l", other);
      window.history.replaceState(null, "", u.toString());
    } catch {
      /* the words changed; the address may stay */
    }
  };

  const btn = "inline-flex min-h-11 items-center justify-center rounded-xl px-5 py-2 text-center text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60";
  const plain = `${btn} w-full border border-fg/20 hover:bg-soft`;
  return (
    <main dir={lang === "ar" ? "rtl" : "ltr"} lang={lang} className="grid min-h-screen grid-cols-[minmax(0,1fr)] place-items-center bg-page px-4 py-10 text-fg">
      <div className="w-full max-w-md rounded-3xl bg-card p-7 shadow-sm ring-1 ring-fg/10">
        <div className="flex items-center justify-between gap-3">
          {/* Bastah's full logo on the white card (components/BastahLogo.tsx), 56px as on the sign-in page; the name is never typed as the logo */}
          <BastahLogo height={56} />
          {token && (
            <button type="button" onClick={switchLang} className="text-sm font-semibold text-muted hover:text-fg" lang={other}>
              {w.other}
            </button>
          )}
        </div>
        {token && (store || logo) && (
          <div className="mt-5 flex items-center gap-3">
            {logo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover ring-1 ring-fg/10" />
            )}
            <p className="min-w-0 truncate font-bold" dir="auto">{store}</p>
          </div>
        )}
        {!token ? (
          <p className="mt-5 text-sm leading-relaxed text-muted">{w.bad}</p>
        ) : state === "working" ? (
          <p role="status" className="mt-5 text-sm font-semibold text-muted">{problem ? "" : w.working}</p>
        ) : (
          <>
            <h1 className="mt-5 text-xl font-bold">{state === "back" ? w.back : w.done}</h1>
            <p role="status" className="mt-2 text-sm leading-relaxed text-muted">{state === "back" ? w.backLine(store) : w.doneLine(store)}</p>
            <div className="mt-5">
              <button type="button" onClick={() => void send(state === "back" ? "unsubscribe" : "undo")} disabled={!!busy} className={plain}>
                {busy ? w.busy : state === "back" ? w.again : w.undo}
              </button>
            </div>
            {state === "unsubscribed" && (
              <div className="mt-4 flex items-center gap-2 text-sm">
                <label htmlFor="unsub-reason" className="shrink-0 text-muted">{w.reason}</label>
                <select
                  id="unsub-reason"
                  value={reason}
                  onChange={(e) => void pick(e.target.value as UnsubReason | "")}
                  disabled={thanked || telling}
                  className="h-9 min-w-0 flex-1 rounded-lg border border-control bg-page px-2 text-sm text-fg outline-none focus:border-primary disabled:opacity-70"
                >
                  <option value="">{w.reasonNone}</option>
                  {UNSUB_REASONS.map((x) => <option key={x} value={x}>{w.reasons[x]}</option>)}
                </select>
                {thanked && <span role="status" className="shrink-0 text-success">{w.thanks}</span>}
              </div>
            )}
          </>
        )}
        {problem && (
          <div className="mt-3">
            <p role="alert" className="text-sm text-rose-600">{w[problem.what]}</p>
            {state === "working" && problem.what !== "bad" && (
              <button type="button" onClick={() => void send(problem.retry)} disabled={!!busy} className={`${plain} mt-3`}>
                {busy ? w.busy : w.retry}
              </button>
            )}
          </div>
        )}
        <p className="mt-6 text-xs text-muted">{w.by}</p>
      </div>
    </main>
  );
}
