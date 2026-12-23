"use client";

import { useEffect, useRef, useState } from "react";
import { sendChange } from "./sendChange";
import { BastahLogo } from "./BastahLogo";
import { brandName } from "./content";
import { usePageTitle } from "./pageTitle";
import { UNSUB_REASONS, UNSUB_REASON_WORDS, type UnsubReason, type UnsubText } from "./merchantCampaignRules";
import { LangSwitch, usePrefs } from "./Prefs";

/* The page "Stop Bastah's marketing emails" in a campaign from Bastah's team leads to (app/unsubscribe/bastah,
   server/merchantCampaigns.ts), and where a mail app's own "Unsubscribe" leads when it opens the address in a browser.
   One click (owner, 19 Dec 2026; it reversed the 2026-11-24 rule that the merchant type his account's email): the
   server's GET changes nothing (a mail scanner that opens every link stops nobody's emails); this page's script stops
   them as it loads, then says "You're unsubscribed" with Bastah's team's message under it (changed in Diwan, Marketing >
   Campaigns to merchants), an "Undo" that turns them on again for that same account, and an optional reason in one line
   (Diwan sees counts per reason only). It opens in the language of the email the link came from (signed in the link),
   without keeping that as the visitor's choice; the site's language switch changes it in place like on any page. After
   an "Undo", a reload of this tab doesn't stop them again (kept in this tab only); a fresh open of the email's link
   does. His account's own emails (sign-in codes, new orders, tickets) are not marketing and still come. A link that
   isn't a real one says so and does nothing. */

const words = {
  ar: {
    title: "رسائل بسطة التسويقية",
    working: "جارٍ إلغاء اشتراكك…",
    done: "تم إلغاء اشتراكك",
    undo: "تراجع",
    back: "عدت مشتركًا",
    backLine: "ستصلك رسائل بسطة التسويقية من جديد.",
    again: "إلغاء الاشتراك",
    busy: "جارٍ الحفظ…",
    reason: "لماذا؟ (اختياري)",
    reasonNone: "اختر سببًا",
    thanks: "شكرًا لك.",
    bad: "هذا الرابط غير صالح. افتح الرابط من آخر رسالة وصلتك من بسطة.",
    slow: "محاولات كثيرة. انتظر قليلًا ثم حاول مجددًا.",
    fail: "تعذّر الحفظ. تحقّق من اتصالك وحاول مجددًا.",
    retry: "حاول مجددًا",
  },
  en: {
    title: "Bastah's marketing emails",
    working: "Unsubscribing you…",
    done: "You're unsubscribed",
    undo: "Undo",
    back: "You're subscribed again",
    backLine: "You'll get Bastah's marketing emails again.",
    again: "Unsubscribe",
    busy: "Saving…",
    reason: "Why? (optional)",
    reasonNone: "Choose a reason",
    thanks: "Thank you.",
    bad: "This link isn't valid. Open the link from the latest email Bastah sent you.",
    slow: "Too many tries. Wait a while and try again.",
    fail: "It couldn't be saved. Check your connection and try again.",
    retry: "Try again",
  },
};

type State = "working" | "off" | "on";
type Action = "off" | "on";
/* this tab's note that its reader pressed "Undo" for a link (sessionStorage: this tab only, gone when it closes) */
const undoneKey = (t: string) => `bastah-unsub-undone:${t}`;
const note = (t: string, on: boolean) => {
  try {
    if (on) sessionStorage.setItem(undoneKey(t), "1");
    else sessionStorage.removeItem(undoneKey(t));
  } catch {
    /* storage off: a reload stops them again, as the link says */
  }
};
const undoneHere = (t: string) => {
  try {
    return sessionStorage.getItem(undoneKey(t)) === "1";
  } catch {
    return false;
  }
};

export function BastahUnsubscribe(props: { token: string; linkLang: "ar" | "en"; text: UnsubText }) {
  const { token, linkLang, text } = props;
  const { lang, setLang } = usePrefs();
  const w = words[lang];
  usePageTitle(`${brandName(lang)} | ${w.title}`);
  /* the email's language first (quietly: not kept as the visitor's choice); hidden until then, so it never flashes in
     another */
  const [shown, setShown] = useState(false);
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    setLang(linkLang, { quiet: true });
    setShown(true);
  }, [linkLang, setLang]);

  const [state, setState] = useState<State>("working");
  const [busy, setBusy] = useState<Action | null>(null);
  const [problem, setProblem] = useState<{ what: "fail" | "slow" | "bad"; retry: Action } | null>(null);
  const [reason, setReason] = useState<UnsubReason | "">("");
  const [thanked, setThanked] = useState(false);
  /* a reason on its way, and how many times the subscription changed: an answer from before an "Undo" thanks for nothing */
  const [telling, setTelling] = useState(false);
  const turn = useRef(0);

  const post = (body: Record<string, unknown>) =>
    sendChange("/api/public/dukkan-unsubscribe", "POST", { t: token, ...body });

  const send = async (action: Action) => {
    turn.current++;
    setBusy(action);
    setProblem(null);
    const r = await post({ action });
    setBusy(null);
    if (!r.ok) return setProblem({ what: r.status === 429 ? "slow" : r.status === 404 ? "bad" : "fail", retry: action });
    note(token, action === "on");
    setState(action);
    if (action === "on") {
      setReason("");
      setThanked(false);
    }
  };

  /* the one click: as the page opens, once (React's second run in development included) */
  const started = useRef(false);
  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    if (undoneHere(token)) setState("on");
    else void send("off");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const pick = async (v: UnsubReason | "") => {
    setReason(v);
    if (!v || thanked) return;
    /* the latest one is kept by the server; a failure here is not worth troubling the merchant with */
    const mine = turn.current;
    setTelling(true);
    const r = await post({ action: "reason", reason: v });
    setTelling(false);
    if (r.ok && mine === turn.current) setThanked(true);
  };

  const plain = "inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-fg/20 px-5 py-2 text-sm font-semibold transition hover:bg-soft disabled:cursor-not-allowed disabled:opacity-60";
  return (
    <main className={`grid min-h-screen grid-cols-[minmax(0,1fr)] place-items-center bg-page px-4 py-10 text-fg transition-opacity ${shown ? "opacity-100" : "opacity-0"}`}>
      <div className="w-full max-w-md rounded-3xl bg-card p-7 shadow-sm ring-1 ring-fg/10">
        <header className="flex items-center justify-between gap-3">
          {/* Bastah's full logo on the white card (components/BastahLogo.tsx), 56px as on the sign-in page; the name is never typed as the logo */}
          <BastahLogo height={56} />
          <div className="flex items-center gap-2">
            <LangSwitch />
          </div>
        </header>
        <p className="mt-5 text-sm font-semibold text-muted">{w.title}</p>
        {!token ? (
          <p className="mt-3 text-sm leading-relaxed text-muted">{w.bad}</p>
        ) : state === "working" ? (
          <p role="status" className="mt-3 text-sm font-semibold text-muted">{problem ? "" : w.working}</p>
        ) : (
          <>
            <h1 className="mt-2 text-xl font-bold">{state === "on" ? w.back : w.done}</h1>
            <p role="status" className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted">{state === "on" ? w.backLine : text[lang]}</p>
            <div className="mt-5">
              <button type="button" onClick={() => void send(state === "on" ? "off" : "on")} disabled={!!busy} className={plain}>
                {busy ? w.busy : state === "on" ? w.again : w.undo}
              </button>
            </div>
            {state === "off" && (
              <div className="mt-4 flex items-center gap-2 text-sm">
                <label htmlFor="unsub-reason" className="shrink-0 text-muted">{w.reason}</label>
                <select
                  id="unsub-reason"
                  value={reason}
                  onChange={(e) => void pick(e.target.value as UnsubReason | "")}
                  disabled={thanked || telling}
                  className="h-9 min-w-0 flex-1 rounded-lg border border-control bg-card px-2 text-sm text-fg outline-none focus:border-primary disabled:opacity-70"
                >
                  <option value="">{w.reasonNone}</option>
                  {UNSUB_REASONS.map((x) => <option key={x} value={x}>{UNSUB_REASON_WORDS[x][lang]}</option>)}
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
      </div>
    </main>
  );
}
