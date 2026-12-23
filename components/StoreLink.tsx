"use client";

import { useEffect, useRef, useState } from "react";
import { brandName } from "./content";
import { DashboardBar } from "./DashboardBar";
import { demoOffText, useDemo } from "./demoSandbox";
import { usePrefs } from "./Prefs";
import { isPlatformPage, isSlug, slugDropped, slugDroppedText, slugProblem, type SlugProblem } from "./safe";
import { reservedSlugError } from "./safeAccount";
import { loadSetup, saveSetup, SETUP_KEY, type SavedSetup } from "./setup";
import { SETUP_STEPS } from "./safeOrder";
import { pushNotification } from "./notifications";
import { useLeaveGuard } from "./leaveGuard";
import { SAVE_REFUSED, saveNow, sendNow } from "./serverSync";
import { StatefulButton, useSaveState } from "./StatefulButton";
import { merchantCall, onServer } from "./merchantApi";
import { STORE_PREFIX } from "./siteAddress";
import { dropUndos, offerUndo } from "./undo";
import type { Lang } from "./content";
import { usePageTitle } from "./pageTitle";
import { Skeleton } from "./Skeleton";
import { storeIsLive } from "./storefront/storage";
import { usePublicSettings } from "./platformPublic";
import { StoreQrCard } from "./StoreQrCard";
import { CustomDomainCard } from "./CustomDomainCard";

/* the setup's link step (Onboarding LinkStep, the 3rd task): a link saved here counts as that step done */
const LINK_STEP = 2;

/* the undo note at the bottom (UndoToast.tsx) */
const undoLink: Record<Lang, (s: string) => string> = { en: (s) => `Store link changed to ${s}`, ar: (s) => `تغيّر رابط المتجر إلى ${s}` };

/* The store link: every store lives at Bastah's address followed by its own link name (components/siteAddress.ts, e.g.
   bastah.co/olive), as the mock-up draws it (work-in-progress-dashboard-diwan.html V.link, 6 Dec 2026):
   the link card, always open for typing, says at each key whether the link can be his, and Save shows inside the box
   once it changed; the QR code card beside it (StoreQrCard.tsx) is the store's printable code.
   Under the free address, «اربط نطاقك الخاص» / "Connect your own domain" (owner, 16 Dec 2026; CustomDomainCard.tsx):
   a domain the merchant already owns, pointed at Bastah with a CNAME record. Bastah does not sell domains (buying one
   through Name.com comes later). Diwan's custom_domains switch hides that card. */

const PREFIX = STORE_PREFIX;

const copy = {
  en: {
    title: "Store link",
    headPre: "An address ",
    headAccent: "customers remember",
    headLine: "Lowercase letters, numbers and dashes. Try typing.",
    current: "Your store link",
    save: "Save",
    cancel: "Cancel",
    now: "This is your current link.",
    ok: "Available! Press “Save” to make it your link.",
    cant: "It can’t be saved.",
    why: {
      short: "Too short: at least 3 characters.",
      long: "Too long: 30 characters at most.",
      reserved: "This link is reserved by Bastah, you can’t take it. Try another name.",
      "dash-end": "The link can’t start or end with a dash.",
      "double-dash": "No two dashes in a row.",
    } satisfies Record<SlugProblem, string>,
    /* what only Bastah's server can say (the mock-up has no other stores to clash with) */
    checking: "Checking…",
    taken: "Another store uses this link.",
    held: "Another store used this link until recently, and it is kept for that store for 2 days.",
    failed: "Couldn't save your store link. Check your connection and try again.",
    qrNote: "Changing the link changes your QR code; print the new one.",
    empty: "Type the link you want for your store, then press “Save”.",
    lost: "Your store has no link right now, so visitors can't reach it. Choose a new one.",
    pageNow: "This link is now one of Bastah's own pages, so visitors can't reach your store at it. Choose another link.",
    warnTitle: "Change your store link?",
    warn: (from: string, to: string) =>
      `Links and QR codes you shared with ${from} will stop opening your store. For 2 days, anyone who opens the old link sees a page that sends them to ${to}, and no other store can take it. After that, another store can use it.`,
    warnYes: "Yes, change the link",
  },
  ar: {
    title: "رابط المتجر",
    headPre: "عنوان ",
    headAccent: "يتذكره عملاؤك",
    headLine: "أحرف إنجليزية صغيرة وأرقام وشرطة. جرّب الكتابة.",
    current: "رابط متجرك",
    save: "حفظ",
    cancel: "إلغاء",
    now: "هذا رابطك الحالي.",
    ok: "متاح! اضغط «حفظ» ليصبح رابطك.",
    cant: "لا يمكن حفظه.",
    why: {
      short: "الرابط قصير: 3 أحرف على الأقل.",
      long: "الرابط طويل: 30 حرفًا على الأكثر.",
      reserved: "هذا الرابط محجوز لبسطة، لا يمكنك أخذه. جرّب اسمًا آخر.",
      "dash-end": "لا يبدأ الرابط أو ينتهي بشرطة.",
      "double-dash": "لا تضع شرطتين متتاليتين.",
    } satisfies Record<SlugProblem, string>,
    checking: "جارٍ التحقق…",
    taken: "هذا الرابط مستخدم لمتجر آخر.",
    held: "استخدم متجر آخر هذا الرابط حتى وقت قريب، وهو محفوظ لذلك المتجر لمدة يومين.",
    failed: "تعذّر حفظ رابط متجرك. تحقق من اتصالك وحاول مرة أخرى.",
    qrNote: "تغيير الرابط يغيّر رمز QR، اطبع الرمز الجديد",
    empty: "اكتب الرابط الذي تريده لمتجرك، ثم اضغط «حفظ».",
    lost: "ليس لمتجرك رابط الآن، لذلك لا يستطيع الزوار الوصول إليه. اختر رابطًا جديدًا.",
    pageNow: "أصبح هذا الرابط صفحة من صفحات بسطة، لذلك لا يصل الزوار إلى متجرك من خلاله. اختر رابطًا آخر.",
    warnTitle: "هل تريد تغيير رابط متجرك؟",
    warn: (from: string, to: string) =>
      `الروابط ورموز QR التي شاركتها بالرابط ${from} لن تفتح متجرك بعد الآن. لمدة يومين، من يفتح الرابط القديم يرى صفحة تنقله إلى ${to}، ولا يستطيع متجر آخر أخذه. بعد ذلك يمكن لمتجر آخر استخدامه.`,
    warnYes: "نعم، غيّر الرابط",
  },
};

/* What the box holds as he types: lower case, spaces as dashes, only letters, digits and dashes. Not cut at 30, so the
   page can say "too long" (the mock-up's rule) instead of dropping his letters; 40 keeps a pasted sentence in check. */
const typed = (s: string) => s.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "").slice(0, 40);

/* What Bastah's server said about a link that passes the rules: free, another store's, kept for another store for 2
   days, or not asked yet / no answer (the tour has no server: it is free there) */
type Check = { slug: string; result: "available" | "taken" | "held" | "reserved" | "invalid" | "checking" | "error" };

/* the two-tone link icon of the page's eyebrow (owner's icon rule: Dark outline, one Lavender-tint shape) */
const linkIcon = (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="var(--icon-line)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1" fill="var(--icon-tint)" />
    <path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" />
  </svg>
);

export function StoreLink() {
  const { lang } = usePrefs();
  const c = copy[lang];
  const qrOn = usePublicSettings().store_qr.on;

  const [slug, setSlug] = useState("");
  const [name, setName] = useState("");
  const [logo, setLogo] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const tour = useDemo();
  const [draft, setDraft] = useState("");
  const [focused, setFocused] = useState(false);
  /* a save the server refused, said under the box until he types again */
  const [saveError, setSaveError] = useState("");
  /* he typed something a link can't hold (Arabic letters, symbols): said under the box instead of dropped silently */
  const [dropped, setDropped] = useState(false);
  /* the new link he asked for, waiting for him to confirm it (a live store's old links stop working: testing S-2) */
  const [confirming, setConfirming] = useState("");
  /* his setup's link step is done but the store has no link (another store took the same link at the same moment:
     server/shops.ts syncShop took it out of his setup): he chooses a new one here, not in the setup again */
  const [lost, setLost] = useState(false);
  const [check, setCheck] = useState<Check>({ slug: "", result: "checking" });

  usePageTitle(`${brandName(lang)} | ${c.title}`);

  useEffect(() => {
    const s = loadSetup();
    setSlug(s?.slug ?? "");
    setDraft(s?.slug ?? "");
    setName(s?.name ?? "");
    setLogo(s?.logo || null);
    setLost(!!s && !s.slug && s.done[2] === true);
    setReady(true);
  }, []);

  /* only this page shows the link: its undo goes when it closes */
  useEffect(() => () => dropUndos("store-link"), []);

  const changed = draft !== slug;
  const problem = changed ? slugProblem(draft) : null;
  /* a link the rules allow is asked about on Bastah's server a moment after he stops typing (signed in only; the tour
     has no other stores, so it is free there) */
  useEffect(() => {
    if (!changed || problem) return;
    if (!onServer()) {
      setCheck({ slug: draft, result: "available" });
      return;
    }
    setCheck({ slug: draft, result: "checking" });
    let gone = false;
    const t = setTimeout(async () => {
      const r = await merchantCall(`/api/shop/slug?slug=${encodeURIComponent(draft)}`, "GET");
      if (gone) return;
      const why = r?.data.result;
      setCheck({
        slug: draft,
        result: why === "available" || why === "taken" || why === "invalid" ? why : why === "reserved" ? (r?.data.held ? "held" : "reserved") : "error",
      });
    }, 350);
    return () => {
      gone = true;
      clearTimeout(t);
    };
  }, [draft, changed, problem]);

  const heard = check.slug === draft ? check.result : "checking";
  /* the ✓ / ✕ in the box and the line under it: unchanged, one reason it can't be saved, or free to save */
  const status: { ok: boolean | null; text: string } = !changed
    ? slug
      ? { ok: true, text: c.now }
      : { ok: null, text: c.empty }
    : problem
      ? { ok: false, text: `${c.why[problem]} ${c.cant}` }
      : heard === "available"
        ? { ok: true, text: c.ok }
        : heard === "checking"
          ? { ok: null, text: c.checking }
          : heard === "taken"
            ? { ok: false, text: `${c.taken} ${c.cant}` }
            : heard === "held"
              ? { ok: false, text: `${c.held} ${c.cant}` }
              : heard === "reserved"
                ? { ok: false, text: `${reservedSlugError[lang]} ${c.cant}` }
                : heard === "invalid"
                  ? { ok: false, text: `${c.why.short} ${c.cant}` }
                  : { ok: false, text: c.failed };
  const canSave = changed && status.ok === true && !tour;

  /* a save on its way: a second press (Enter, then Save) waits for it */
  const busy = useRef(false);
  /* Save (and "change it" after the warning) show the link reaching the server (StatefulButton.tsx) */
  const saving = useSaveState();
  useLeaveGuard(ready && !tour && changed);
  const saveSlug = async (confirmed = false) => {
    if (busy.current || saving.state === "success" || !canSave) return;
    busy.current = true;
    try {
      await trySaveSlug(confirmed);
    } finally {
      busy.current = false;
    }
  };
  const trySaveSlug = async (confirmed = false) => {
    const v = draft;
    const was = slug;
    const server = onServer();
    /* a live store's link people already have: he is told what changing it does, and confirms first */
    if (server && slug && storeIsLive() && !(confirmed && confirming === v)) {
      setConfirming(v);
      return;
    }
    saving.start();
    setConfirming("");
    /* no setup kept yet (he came here before opening the setup): an empty one, as the setup page starts it (its colour is
       a saved store colour, the default offered to a new store: Lavender, Onboarding EMPTY_STORE) */
    const s: SavedSetup = loadSetup() ?? { name: "", description: "", color: "#ae72ff", phone: "", slug: "", done: Array.from({ length: SETUP_STEPS }, () => false), product: null, shipping: null, pays: [] };
    /* a link saved here is the setup's link step done too (owner, 16 Dec 2026: he can choose it before the other steps) */
    const stepWas = s.done[LINK_STEP] === true;
    let before: string | null = null;
    try {
      before = localStorage.getItem(SETUP_KEY) ?? JSON.stringify(s);
    } catch {
      before = null;
    }
    /* no room to keep it here: nothing was sent, and the page says why (serverSync.ts storageFull) */
    if (!saveSetup({ ...s, slug: v, done: s.done.map((d, i) => (i === LINK_STEP ? true : d)) })) {
      saving.finish(false);
      return;
    }
    /* on Bastah's server: sent at once, and "updated" only once the server kept it. Not kept (another store took it
       meanwhile, a reserved name, no connection): this browser has the server's setup back (saveNow), the page keeps
       the link it had and says why, so no refused link is left in his saved setup to refuse his later saves (testing S-3) */
    if (server && before !== null) {
      let refusedWhy = "";
      const hear = (e: Event) => (refusedWhy = String((e as CustomEvent<unknown>).detail ?? ""));
      window.addEventListener(SAVE_REFUSED, hear);
      const kept = await saveNow(SETUP_KEY, before).finally(() => window.removeEventListener(SAVE_REFUSED, hear));
      if (!kept) {
        saving.finish(false);
        const back = loadSetup();
        setSlug(back?.slug ?? was);
        setLost(!!back && !back.slug && back.done[LINK_STEP] === true);
        setSaveError(refusedWhy === "slug-taken" ? `${c.taken} ${c.cant}` : refusedWhy === "slug-reserved" ? `${reservedSlugError[lang]} ${c.cant}` : c.failed);
        return;
      }
    } else if ((await sendNow()) !== "ok") {
      /* kept in this browser, not on the server yet (it goes on its own: SaveNotice.tsx says so) */
      saving.finish(false);
      return;
    }
    saving.finish(true);
    setSlug(v);
    setLost(false);
    setSaveError("");
    setDropped(false);
    /* the step newly done: the same "you completed" note the setup page leaves (Onboarding finish) */
    if (!stepWas) pushNotification("taskDone", { task: String(LINK_STEP) });
    /* PARITY: use <Toast> — the mock-up says «تم الحفظ» / "Saved" with the new address in a toast (html:1571); until the
       shared toasts land, the undo note below is the page's sign that it was saved */
    /* an Undo gives the store its link before back, unless the link changed again since or another store took the old one */
    if (!was || was === v) return;
    offerUndo({
      scope: "store-link",
      label: (l) => undoLink[l](v),
      undo: async () => {
        const now = loadSetup();
        if (!now || now.slug !== v) return false;
        if (onServer()) {
          const r = await merchantCall(`/api/shop/slug?slug=${encodeURIComponent(was)}`, "GET");
          if (!r || r.status >= 500 || r.status === 429) return "offline";
          if (r.status !== 200 || r.data.result !== "available") return false;
        }
        if (!saveSetup({ ...now, slug: was })) return "refused";
        setSlug(was);
        setDraft(was);
        setSaveError("");
        return true;
      },
    });
  };

  return (
    <div className="dash min-h-screen bg-page">
      <DashboardBar active="store" subtabs={[c.title]} activeSub={0} />

      <main data-lang-fade className="mx-auto max-w-[1280px] px-5 pb-[60px] pt-[26px] md:px-7">
        {/* PARITY: use <PageHead> — the eyebrow chip with the page's icon, the title with its last words in the purple
            script, and the line under it (mock-up html:1293) */}
        <span className="inline-flex items-center gap-2 rounded-full bg-dk-tint px-3.5 py-[7px] text-[12.5px] font-semibold leading-none text-dk-brand-ink">
          {linkIcon}
          {c.title}
        </span>
        <div className="mb-[22px] mt-2.5">
          <h1 className="text-[32px] font-bold leading-tight">
            {c.headPre}
            <span className="font-[family-name:var(--font-ruqaa)] text-[1.12em] text-primary ltr:font-[family-name:var(--font-lp-calli)] ltr:text-[1em] ltr:italic">{c.headAccent}</span>
          </h1>
          <p className="mt-1.5 max-w-[620px] text-muted">{c.headLine}</p>
        </div>

        <div className="grid grid-cols-1 gap-[18px] lg:grid-cols-12">
          {/* the link card and the own-domain card under it: 7 of 12 columns, the QR code card the other 5 (one under the
              other on narrow screens) */}
          <div className={`grid grid-cols-1 content-start gap-[18px] ${qrOn && slug ? "lg:col-span-7" : "lg:col-span-12"}`}>
            <section className="rounded-[18px] border border-dk-line bg-card p-5 animate-[sp-up_.7s_cubic-bezier(.22,1,.36,1)_both]">
              <h2 className="mb-3 text-base font-semibold">{c.current}</h2>
              {/* a link taken before it became a page of the platform (safe.ts PAGES_ADDED_LATER): kept, but it can't be reached */}
              {!tour && ready && slug && !changed && isPlatformPage(slug) && <p className="mb-3 rounded-xl bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-700">{c.pageNow}</p>}
              {!tour && lost && !changed && <p className="mb-3 rounded-xl bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-700">{c.lost}</p>}
              {!ready ? (
                /* the link is read from this browser in a moment: its box's shape meanwhile, not a blank card */
                <Skeleton className="h-12 w-full rounded-[14px]" />
              ) : (
                <>
                  {/* in the tour the form is greyed and quiet: the tour's usual note on top of forms (DemoBoot.tsx) would squeeze
                      into this one-row form, so the page says it under the box instead (owner, 14 Dec) */}
                  <form
                    data-demo-quiet={tour ? "" : undefined}
                    onSubmit={(e) => {
                      e.preventDefault();
                      void saveSlug(!!confirming);
                    }}
                    dir="ltr"
                    className={`flex items-center overflow-hidden rounded-[14px] border transition ${tour ? "bg-dk-soft" : "bg-card"} focus-within:shadow-[0_0_0_3px_rgb(var(--primary)/.15)] ${status.ok === false && changed ? "border-[#c0362c]/60" : "border-control focus-within:border-primary"}`}
                  >
                    <span className="flex-none bg-dk-soft px-3.5 py-3 text-sm text-muted">{PREFIX}</span>
                    <input
                      value={draft}
                      disabled={tour}
                      title={tour ? demoOffText(lang) : undefined}
                      onChange={(e) => {
                        setDraft(typed(e.target.value));
                        setDropped(slugDropped(e.target.value));
                        setSaveError("");
                        setConfirming("");
                      }}
                      onFocus={() => setFocused(true)}
                      onBlur={() => setFocused(false)}
                      spellCheck={false}
                      autoCapitalize="none"
                      autoComplete="off"
                      aria-label={c.current}
                      aria-invalid={status.ok === false}
                      aria-describedby="slug-msg"
                      className="h-[46px] min-w-0 flex-1 bg-transparent px-3 text-sm outline-none"
                    />
                    {/* ✓ when the link is his or free to take, ✕ when it can't be saved, … while Bastah is asked */}
                    {/* (none while the box is empty and he has no link yet: nothing to judge) */}
                    {(changed || slug) && (
                      <span
                        aria-hidden="true"
                        className={`me-2.5 ms-3 inline-block flex-none rounded-full px-[9px] py-0.5 text-[11px] font-semibold ${status.ok === null ? "bg-dk-soft text-muted" : status.ok ? "bg-dk-good-tint text-dk-good" : "bg-[#fbe6e4] text-[#c0362c]"}`}
                      >
                        {status.ok === null ? "…" : status.ok ? "✓" : "✕"}
                      </span>
                    )}
                    {/* «حفظ» shows only once the link is changed, and works only when the new link is acceptable (owner, 8 Dec) */}
                    {(changed || tour) && !confirming && (
                      /* PARITY: use <Button variant="ink" size="sm"> (the dark pill) */
                      <StatefulButton
                        type="submit"
                        state={saving.state}
                        disabled={!canSave}
                        title={tour ? demoOffText(lang) : undefined}
                        className="me-2 flex-none whitespace-nowrap rounded-full bg-btn-ink px-3 py-1.5 text-xs font-semibold text-white transition enabled:hover:bg-btn-ink-hover disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {c.save}
                      </StatefulButton>
                    )}
                  </form>
                  <p id="slug-msg" role="status" className={changed && !saveError ? (status.ok === true ? "mt-2 text-[13.5px] font-bold text-dk-good" : status.ok === false ? "mt-2 text-[13.5px] font-bold text-[#c0362c]" : "mt-2 text-[12.5px] text-muted") : saveError ? "mt-2 text-[13.5px] font-bold text-[#c0362c]" : "mt-2 text-[12.5px] text-muted"}>
                    {saveError || status.text}
                  </p>
                  {tour && <p className="mt-1 text-[12.5px] text-muted">{demoOffText(lang)}</p>}
                  {!saveError && dropped && <p role="status" className="mt-1 text-xs text-amber-700">{slugDroppedText[lang]}</p>}
                  {/* while he types, or with a change not saved: his printed QR code would stop matching */}
                  {(focused || changed) && <p className="mt-2 text-[12.5px] text-muted">{c.qrNote}</p>}
                  {confirming && (
                    <div role="alertdialog" aria-labelledby="link-warn-title" aria-describedby="link-warn-text" className="mt-4 rounded-[14px] bg-amber-500/10 px-4 py-4 ring-1 ring-amber-500/30">
                      <p id="link-warn-title" className="text-sm font-bold">{c.warnTitle}</p>
                      <p id="link-warn-text" className="mt-1 text-sm text-fg/80">
                        {c.warn(`${PREFIX}${slug}`, `${PREFIX}${confirming}`)}
                      </p>
                      <div className="mt-4 flex flex-wrap gap-3">
                        {/* PARITY: use <Button variant="ink"> */}
                        <StatefulButton type="button" autoFocus state={saving.state} onClick={() => saveSlug(true)} className="h-10 rounded-full bg-btn-ink px-5 text-[13px] font-semibold text-white transition enabled:hover:bg-btn-ink-hover">{c.warnYes}</StatefulButton>
                        {/* PARITY: use <Button variant="ghost"> */}
                        <button type="button" onClick={() => setConfirming("")} className="h-10 rounded-full border border-dk-line bg-white px-5 text-[13px] font-semibold transition hover:bg-dk-soft">{c.cancel}</button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>
            {/* a domain he owns, pointed at Bastah (Diwan's custom_domains switch hides it) */}
            <CustomDomainCard lang={lang} />
          </div>

          {/* the store's QR code: Diwan can switch the card off (platform setting store_qr). It is the saved link's code:
              a link typed but not saved yet is not his, so no code for it is offered to print */}
          {qrOn && ready && slug && isSlug(slug) && (
            <StoreQrCard slug={slug} name={name} logo={logo} lang={lang} className="lg:col-span-5" />
          )}
        </div>
      </main>
    </div>
  );
}
