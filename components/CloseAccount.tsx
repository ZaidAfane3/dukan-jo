"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { content, type Lang } from "./content";
import { demoOff, demoOffText, useDemo } from "./demoSandbox";
import { onServer } from "./merchantApi";
import { pushNotification } from "./notifications";
import { usePrefs } from "./Prefs";
import { cleanLine, cleanLines } from "./safe";
import { ACCOUNT_LIMITS } from "./safeAccount";
import { defaultStoreName, loadSetup } from "./setup";
import { storeUrl } from "./siteAddress";
import { createTicket } from "./ticketsApi";

/* "Close my account", on the settings page. The privacy policy and the terms (legalContent.ts) say a merchant can ask
   Dukkan to close his account and delete his data. Closing it is not done by the app yet: for now Dukkan's support team
   does it by hand, so the button sends them the request as an ordinary support ticket (app/api/tickets, the same way the
   designer's "Bug or idea?" sends one), and the merchant follows it in Support like any other ticket. When the app can
   close an account by itself, this is the place to change.
   Signed in only: the tour shows it switched off, and signed out there is no account to close. */

const card = "rounded-2xl bg-card p-5 shadow-sm ring-1 ring-fg/10 sm:p-7";
/* the same buttons as the 2-step sign-in section above it (TwoStepSettings.tsx) */
const primary = "h-11 rounded-xl bg-ink px-6 text-sm font-semibold text-onink transition hover:bg-deep disabled:cursor-not-allowed disabled:opacity-50";
const ghost = "h-11 rounded-xl border border-fg/20 px-5 text-sm font-semibold transition hover:bg-soft";

/* "Other" in the support categories (content.ts support.categories): closing an account is none of the others */
const OTHER_CATEGORY = 5;

const words = {
  en: {
    title: "Close account",
    hint: "Your store, products and orders will be deleted, except what the law requires us to keep.",
    open: "Close my account",
    askTitle: "Close your account?",
    askBody: "For now, accounts are closed by Dukkan's support team. Send the request and they'll contact you in a support ticket before anything is deleted.",
    send: "Send the request",
    sending: "Sending…",
    cancel: "Cancel",
    sent: (n: number) => `Request sent as ticket #${n}.`,
    see: "Open the ticket",
    subject: "Close my account",
    message: (store: string, link: string) => `Please close my account and delete my data.\n\nStore: ${store}${link ? `\nStore link: ${link}` : ""}`,
  },
  ar: {
    title: "إغلاق الحساب",
    hint: "سيُحذف متجرك ومنتجاتك وطلباتك، باستثناء ما يُلزمنا القانون بالاحتفاظ به.",
    open: "إغلاق حسابي",
    askTitle: "إغلاق حسابك؟",
    askBody: "حاليًا يُغلق فريق دعم دكان الحسابات بنفسه. أرسل الطلب وسيتواصل معك الفريق في تذكرة دعم قبل حذف أي شيء.",
    send: "إرسال الطلب",
    sending: "جارٍ الإرسال…",
    cancel: "إلغاء",
    sent: (n: number) => `أُرسل طلبك في التذكرة رقم ${n}.`,
    see: "فتح التذكرة",
    subject: "إغلاق حسابي",
    message: (store: string, link: string) => `أرجو إغلاق حسابي وحذف بياناتي.\n\nالمتجر: ${store}${link ? `\nرابط المتجر: ${link}` : ""}`,
  },
} satisfies Record<Lang, unknown>;

export function CloseAccount() {
  const { lang } = usePrefs();
  const w = words[lang];
  const sv = content[lang].support.server;
  const tour = useDemo();
  /* known after the first render (the browser's sign-in is not known on the server) */
  const [signedIn, setSignedIn] = useState(false);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  /* the ticket the request went in, once sent */
  const [sent, setSent] = useState<number | null>(null);
  const sendRef = useRef<HTMLButtonElement>(null);

  useEffect(() => setSignedIn(onServer()), []);
  /* the panel opens with the cursor on its button, and Escape closes it (not while sending) */
  useEffect(() => {
    if (!asking) return;
    sendRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && setAsking(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [asking, busy]);

  if (!signedIn && !tour) return null;

  const send = async () => {
    if (busy || !signedIn) return;
    setBusy(true);
    setError("");
    /* the store as this browser has it, so the team knows which one without asking (the ticket is the account's anyway) */
    const setup = loadSetup();
    const store = setup?.name.trim() || defaultStoreName(lang);
    const link = setup?.slug ? storeUrl(setup.slug) : "";
    /* the same request sent twice (a double click, a retry) stays one ticket (ticketsApi.ts ticketKey) */
    const r = await createTicket({
      subject: cleanLine(w.subject, ACCOUNT_LIMITS.subject),
      category: OTHER_CATEGORY,
      message: cleanLines(w.message(store, link), ACCOUNT_LIMITS.message),
      pictures: [],
      kind: "support",
      where: "Settings",
    });
    setBusy(false);
    if (!r.ok) return setError(r.why === "too-many" ? sv.tooMany : sv.sendFailed);
    pushNotification("ticketCreated", { id: `#${r.data.number}` });
    setAsking(false);
    setSent(r.data.number);
  };

  return (
    <section id="close-account" className={`${card} scroll-mt-24`}>
      <h2 className="text-xl font-bold">{w.title}</h2>
      <p className="mt-2 text-sm text-muted">{w.hint}</p>

      {sent !== null ? (
        <p role="status" className="mt-5 text-sm font-semibold text-primary">
          {w.sent(sent)}{" "}
          <Link href={`/support?ticket=${sent}`} className="underline underline-offset-4">
            {w.see}
          </Link>
        </p>
      ) : !asking ? (
        <div className="mt-5">
          <button type="button" onClick={() => (setError(""), setAsking(true))} disabled={tour} title={tour ? demoOffText(lang) : undefined} className={`${ghost} ${demoOff}`}>
            {w.open}
          </button>
        </div>
      ) : (
        <div role="alertdialog" aria-labelledby="close-account-ask" aria-describedby="close-account-body" className="mt-5 max-w-md space-y-4 rounded-xl bg-soft p-4">
          <p id="close-account-ask" className="text-sm font-semibold">{w.askTitle}</p>
          <p id="close-account-body" className="text-sm text-muted">{w.askBody}</p>
          <div className="flex flex-wrap gap-3">
            <button ref={sendRef} type="button" onClick={() => void send()} disabled={busy} aria-busy={busy} className={primary}>
              {busy ? w.sending : w.send}
            </button>
            <button type="button" onClick={() => setAsking(false)} disabled={busy} className={ghost}>
              {w.cancel}
            </button>
          </div>
        </div>
      )}

      {error && <p role="alert" className="mt-3 text-sm text-rose-600">{error}</p>}
    </section>
  );
}
