"use client";

/* «استيراد من إنستغرام» / "Import from Instagram" on the Products page (owner, 15 Dec 2026). The merchant pastes his
   Instagram access token once (business or creator account: Instagram API with Instagram Login), then sees his newest
   posts, all picked, and adds them in one go as hidden products: the caption's first line the name, the rest the
   description, a clear price in it the price, the post's pictures the pictures (components/instagramCaption.ts,
   server/instagram.ts). Posts made into products before are marked and left out. The import goes a few posts per call
   (IMPORT_BATCH) with its progress shown, and ends with what was added, skipped and failed.

   The token goes to the server only (app/api/instagram), never back: the page shows only «مربوط بـ @username» and a way
   to disconnect. Diwan can switch the whole import off (platform setting instagram_import): the button is then gone.
   Not in the platform tour and not signed out (merchantApi.ts onServer). */

import { useEffect, useMemo, useRef, useState } from "react";
import { DashModal } from "./DashModal";
import { StatefulButton, useSaveState } from "./StatefulButton";
import { onServer } from "./merchantApi";
import { accountHeader, pullOnlineKeys, takeServerCopy } from "./serverSync";
import { noteNoConnection } from "./connection";
import { timeoutSignal } from "./timeoutSignal";
import { merchantMoney } from "./moneyText";
import { productsCopy } from "./productsContent";
import type { Lang } from "./content";

/* the posts sent in one import call: small enough that a call ends well within a minute, pictures and all */
const IMPORT_BATCH = 5;
/* a call to Instagram through Dukkan (the list pages through up to a thousand posts, an import call fetches pictures:
   the server stops fetching after 60 s, server/instagram.ts IMPORT_FETCH_BUDGET, so it answers within this) */
const WAIT = 90_000;

type Post = { id: string; thumb: string; type: string; pictures: number; at: number; link: string; name: string; price: number | null; imported: boolean };
type Status = { on: boolean; maxPosts: number; connected: boolean; username?: string };
type Fail = "pictures" | "full" | "gone" | "too-big";
type Summary = { added: number; skipped: number; failed: number; why: Fail[]; stopped: string | null };

/* Arabic counts: «منشور واحد», «منشوران», «3 منشورات», «11 منشورًا» */
const arPosts = (n: number) => (n === 1 ? "منشور واحد" : n === 2 ? "منشوران" : n >= 3 && n <= 10 ? `${n} منشورات` : `${n} منشورًا`);
const arPostsAcc = (n: number) => (n === 1 ? "منشور واحد" : n === 2 ? "منشورين" : n >= 3 && n <= 10 ? `${n} منشورات` : `${n} منشورًا`);

const copy = {
  ar: {
    open: "استيراد من إنستغرام",
    title: "استيراد من إنستغرام",
    close: "إغلاق",
    intro: "اربط حساب إنستغرام، ثم اختر منشوراتك لتصبح منتجات: السطر الأول من الوصف اسم المنتج، والباقي وصفه، وصور المنشور صوره، والسعر إن كُتب بوضوح (مثل «15 دينار»).",
    tokenLabel: "رمز الوصول (Access token)",
    tokenPh: "الصق الرمز هنا",
    help: "يعمل مع حساب إنستغرام تجاري أو حساب صانع محتوى. للحصول على الرمز: افتح developers.facebook.com وأنشئ تطبيقًا، ثم أضف منتج «Instagram» واختر «API setup with Instagram login»، وأضف حسابك واضغط «Generate token». انسخ الرمز والصقه هنا. صلاحيته 60 يومًا، ويجدّدها دكان ما دمت تستخدمه.",
    connect: "ربط الحساب",
    connecting: "جارٍ الربط",
    connected: "تم الربط",
    connectedAs: (u: string) => `مربوط بـ @${u}`,
    disconnect: "إلغاء الربط",
    loading: "جارٍ جلب منشوراتك…",
    none: "لا توجد منشورات في هذا الحساب.",
    newest: (n: number) => `تظهر أحدث ${arPostsAcc(n)} فقط.`,
    hiddenNote: "تُضاف المنتجات مخفية عن متجرك، حتى تراجع كلًّا منها وتضيف السعر والكمية وتُظهره.",
    picked: (n: number, of: number) => `اخترت ${n} من ${of}`,
    all: "اختيار الكل",
    clear: "إلغاء الكل",
    imported: "مستورد سابقًا",
    noPrice: "بدون سعر",
    pictures: (n: number) => (n === 2 ? "صورتان" : n <= 10 ? `${n} صور` : `${n} صورة`),
    video: "فيديو",
    run: (n: number) => (n === 0 ? "استيراد" : `استيراد ${arPostsAcc(n)}`),
    running: "جارٍ الاستيراد",
    ran: "تم الاستيراد",
    progress: (d: number, n: number) => `جارٍ الاستيراد: ${d} من ${n}`,
    doneTitle: "انتهى الاستيراد",
    summary: (s: Summary) => `أُضيف ${s.added}، وتُخطّي ${s.skipped} (مستورد سابقًا)، وفشل ${s.failed}`,
    why: {
      pictures: "تعذّر تنزيل صور بعض المنشورات.",
      full: "امتلأت مساحة الصور في متجرك.",
      gone: "بعض المنشورات لم تعد موجودة على إنستغرام.",
      "too-big": "قائمة منتجاتك كبيرة جدًا لإضافة المزيد.",
    } as Record<Fail, string>,
    afterNote: "تجدها في قائمة المنتجات ضمن «المنتجات المخفية».",
    again: "استيراد منشورات أخرى",
    retry: "حاول مجددًا",
    errors: {
      invalid: "هذا لا يبدو رمز وصول. انسخ الرمز كاملًا والصقه مرة أخرى.",
      token: "لم يقبل إنستغرام هذا الرمز. ربما انتهت صلاحيته، أو أن الحساب ليس تجاريًا ولا حساب صانع محتوى. احصل على رمز جديد والصقه.",
      expired: "لم يعد إنستغرام يقبل الرمز المحفوظ، ربما انتهت صلاحيته. احصل على رمز جديد والصقه.",
      limit: "يطلب إنستغرام الانتظار قليلًا. حاول مجددًا بعد بضع دقائق.",
      down: "تعذّر الوصول إلى إنستغرام. حاول مجددًا بعد قليل.",
      "slow-down": "محاولات كثيرة. انتظر بضع دقائق ثم حاول مجددًا.",
      offline: "تعذّر الاتصال. تحقّق من الإنترنت وحاول مجددًا.",
      other: "حدث خطأ. حاول مجددًا.",
    } as Record<string, string>,
  },
  en: {
    open: "Import from Instagram",
    title: "Import from Instagram",
    close: "Close",
    intro: "Connect your Instagram account, then pick the posts to turn into products: the caption's first line becomes the name, the rest the description, the post's pictures its pictures, and the price when it's written clearly (like \"15 JD\").",
    tokenLabel: "Access token",
    tokenPh: "Paste the token here",
    help: "Works with an Instagram business or creator account. To get the token: open developers.facebook.com and create an app, add the \"Instagram\" product and choose \"API setup with Instagram login\", add your account and press \"Generate token\". Copy the token and paste it here. It lasts 60 days, and Dukkan renews it while you use it.",
    connect: "Connect",
    connecting: "Connecting",
    connected: "Connected",
    connectedAs: (u: string) => `Connected as @${u}`,
    disconnect: "Disconnect",
    loading: "Getting your posts…",
    none: "This account has no posts.",
    newest: (n: number) => `Only your newest ${n} posts are shown.`,
    hiddenNote: "Products are added hidden from your store, until you check each one, add its price and stock, and show it.",
    picked: (n: number, of: number) => `${n} of ${of} selected`,
    all: "Select all",
    clear: "Clear all",
    imported: "Already imported",
    noPrice: "No price",
    pictures: (n: number) => `${n} pictures`,
    video: "Video",
    run: (n: number) => (n === 0 ? "Import" : n === 1 ? "Import 1 post" : `Import ${n} posts`),
    running: "Importing",
    ran: "Imported",
    progress: (d: number, n: number) => `Importing: ${d} of ${n}`,
    doneTitle: "Import finished",
    summary: (s: Summary) => `${s.added} added, ${s.skipped} skipped (already imported), ${s.failed} failed`,
    why: {
      pictures: "Some posts' pictures couldn't be downloaded.",
      full: "Your store's space for pictures is full.",
      gone: "Some posts are no longer on Instagram.",
      "too-big": "Your product list is too big to add more.",
    } as Record<Fail, string>,
    afterNote: "You'll find them in the product list under \"Hidden products\".",
    again: "Import more posts",
    retry: "Try again",
    errors: {
      invalid: "That doesn't look like an access token. Copy the whole token and paste it again.",
      token: "Instagram didn't accept this token. It may have expired, or the account isn't a business or creator account. Get a new token and paste it.",
      expired: "Instagram no longer accepts the saved token; it may have expired. Get a new token and paste it.",
      limit: "Instagram asks to wait a little. Try again in a few minutes.",
      down: "Instagram couldn't be reached. Try again in a moment.",
      "slow-down": "Too many tries. Wait a few minutes and try again.",
      offline: "Couldn't connect. Check your internet and try again.",
      other: "Something went wrong. Try again.",
    } as Record<string, string>,
  },
};

/* one call to app/api/instagram: its status and answer, or null when the server could not be reached */
async function call(path: string, method: "GET" | "PUT" | "POST" | "DELETE", body?: unknown): Promise<{ status: number; data: Record<string, any> } | null> {
  try {
    const r = await fetch(path, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      signal: timeoutSignal(WAIT),
      headers: { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...accountHeader() },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: r.status, data: ((await r.json().catch(() => ({}))) ?? {}) as Record<string, any> };
  } catch {
    noteNoConnection();
    return null;
  }
}
const problemOf = (r: { data: Record<string, any> } | null) => (r === null ? "offline" : typeof r.data.result === "string" ? r.data.result : "other");
const wait = (ms: number) => new Promise((go) => setTimeout(go, ms));

/** The Products page's button and its pop-up. `onImported`: the page reads its products again (they are on this
    browser by then). */
export function InstagramImport({ lang, onImported }: { lang: Lang; onImported: () => void }) {
  const t = copy[lang];
  const [status, setStatus] = useState<Status | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!onServer()) return;
    let live = true;
    void call("/api/instagram", "GET").then((r) => {
      if (live && r?.status === 200 && r.data.result === "ok") setStatus({ on: r.data.on === true, maxPosts: Number(r.data.maxPosts) || 0, connected: r.data.connected === true, username: typeof r.data.username === "string" ? r.data.username : undefined });
    });
    return () => {
      live = false;
    };
  }, []);

  if (!status?.on) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="pp-btn pp-btn--ghost">
        <InstagramIcon />
        {t.open}
      </button>
      {open && <ImportBox lang={lang} status={status} setStatus={setStatus} onClose={() => setOpen(false)} onImported={onImported} />}
    </>
  );
}

function ImportBox({ lang, status, setStatus, onClose, onImported }: { lang: Lang; status: Status; setStatus: (s: Status) => void; onClose: () => void; onImported: () => void }) {
  const t = copy[lang];
  const [token, setToken] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const connecting = useSaveState();
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const importing = useSaveState();
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  /* while posts are being imported the pop-up stays open: closing it would not stop the calls on their way */
  const busy = useRef(false);

  const load = async () => {
    setLoading(true);
    setProblem(null);
    const r = await call(`/api/instagram/posts?lang=${lang}`, "GET");
    setLoading(false);
    if (r?.status === 200 && Array.isArray(r.data.posts)) {
      const list = r.data.posts as Post[];
      setPosts(list);
      setMore(r.data.more === true);
      /* every post not imported before starts picked: the import is one go */
      setChosen(new Set(list.filter((p) => !p.imported).map((p) => p.id)));
      return;
    }
    const why = problemOf(r);
    /* the saved token stopped working (expired or taken back): he pastes a new one */
    if (why === "token" || why === "not-connected") {
      setStatus({ ...status, connected: false, username: undefined });
      setProblem(why === "token" ? "expired" : null);
      return;
    }
    setProblem(why);
  };

  useEffect(() => {
    if (status.connected && posts === null && !loading) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status.connected]);

  const connect = async () => {
    setProblem(null);
    connecting.start();
    const r = await call("/api/instagram", "PUT", { token: token.trim() });
    const ok = r?.status === 200 && r.data.result === "ok";
    connecting.finish(ok);
    if (!ok) return setProblem(problemOf(r));
    setToken("");
    setPosts(null);
    setSummary(null);
    setStatus({ ...status, connected: true, username: String(r!.data.username ?? "") });
  };

  const disconnect = async () => {
    setProblem(null);
    const r = await call("/api/instagram", "DELETE");
    if (r?.status !== 200) return setProblem(problemOf(r));
    setPosts(null);
    setSummary(null);
    setStatus({ ...status, connected: false, username: undefined });
  };

  const open = useMemo(() => (posts ?? []).filter((p) => !p.imported), [posts]);
  const allOn = open.length > 0 && open.every((p) => chosen.has(p.id));
  const flip = (id: string) =>
    setChosen((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  /* the import: the picked posts in the list's order (newest first), IMPORT_BATCH per call, each call's posts on their
     own; a call refused for a moment (another import call still running, too many at once) is tried again a few times */
  const run = async () => {
    const ids = open.filter((p) => chosen.has(p.id)).map((p) => p.id);
    if (!ids.length || busy.current) return;
    busy.current = true;
    setProblem(null);
    importing.start();
    const rank = new Map((posts ?? []).map((p, i) => [p.id, i]));
    const start = Date.now();
    const s: Summary = { added: 0, skipped: 0, failed: 0, why: [], stopped: null };
    const done = new Set<string>();
    /* the saved token stopped working on the way (expired or taken back), or the account was unlinked meanwhile */
    let lost: string | null = null;
    setProgress({ done: 0, total: ids.length });
    for (let i = 0; i < ids.length; i += IMPORT_BATCH) {
      const batch = ids.slice(i, i + IMPORT_BATCH);
      let r: Awaited<ReturnType<typeof call>> = null;
      for (let tries = 0; tries < 4; tries++) {
        r = await call("/api/instagram/import", "POST", { ids: batch, lang, start, ranks: Object.fromEntries(batch.map((id) => [id, rank.get(id) ?? 0])) });
        if (r && r.status === 429 && (r.data.result === "busy" || r.data.result === "slow-down" || r.data.result === "limit")) {
          await wait(5_000 * (tries + 1));
          continue;
        }
        break;
      }
      if (r?.status === 200 && r.data.result === "ok") {
        const added = (r.data.added ?? []) as string[];
        const skipped = (r.data.skipped ?? []) as string[];
        const failed = (r.data.failed ?? []) as { id: string; why: Fail }[];
        s.added += added.length;
        s.skipped += skipped.length;
        s.failed += failed.length;
        for (const f of failed) if (!s.why.includes(f.why)) s.why.push(f.why);
        [...added, ...skipped].forEach((id) => done.add(id));
      } else {
        const why = problemOf(r);
        /* Instagram no longer takes the token, or Diwan switched the import off: the rest can't go either */
        s.failed += ids.length - i;
        if (why === "token" || why === "not-connected") lost = why;
        /* that one is said by the line above the token field (as load() does), not again in the summary */
        s.stopped = lost ? null : why;
        setProgress({ done: ids.length, total: ids.length });
        break;
      }
      setProgress({ done: Math.min(ids.length, i + batch.length), total: ids.length });
    }
    importing.finish(s.failed === 0);
    /* the posts made into products are marked and no longer picked */
    setPosts((cur) => (cur ?? []).map((p) => (done.has(p.id) ? { ...p, imported: true } : p)));
    setChosen((cur) => new Set([...cur].filter((id) => !done.has(id))));
    /* a call with no answer (cut off, no connection) may still have added its products on the server: fetched too */
    if (s.added || s.stopped === "offline") {
      /* the new products onto this browser: fetched as the server has them (a browser with no products yet takes the
         server's copy), then the page reads them */
      await pullOnlineKeys();
      if (localStorage.getItem("seen-products") === null) await takeServerCopy("seen-products");
      onImported();
    }
    setSummary(s);
    setProgress(null);
    /* as in load(): back to the token field, so he can paste a new one, with what got in before it stopped above it */
    if (lost) {
      setStatus({ ...status, connected: false, username: undefined });
      setProblem(lost === "token" ? "expired" : null);
    }
    busy.current = false;
  };

  const close = () => {
    if (!busy.current) onClose();
  };
  const fmt = merchantMoney;
  const cur = productsCopy[lang].currency;
  const picked = open.filter((p) => chosen.has(p.id)).length;
  /* what an import did; shown above the token field too when the token stopped working on the way */
  const summaryBox = (summary: Summary) => (
    <div className="space-y-2 rounded-2xl bg-soft px-5 py-4" role="status">
      <p className="font-bold">{t.doneTitle}</p>
      <p className="text-sm">{t.summary(summary)}</p>
      {summary.why.map((w) => <p key={w} className="text-sm text-muted">{t.why[w]}</p>)}
      {summary.stopped && <p className="text-sm text-rose-700">{t.errors[summary.stopped] ?? t.errors.other}</p>}
      {summary.added > 0 && <p className="text-sm text-muted">{t.hiddenNote} {t.afterNote}</p>}
    </div>
  );
  const errorLine = problem && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{t.errors[problem] ?? t.errors.other}</p>;

  const footer = !status.connected ? (
    <>
      <StatefulButton type="button" onClick={() => void connect()} state={connecting.state} disabled={!token.trim()} loadingText={t.connecting} successText={t.connected} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white transition hover:bg-deep disabled:opacity-50">
        {t.connect}
      </StatefulButton>
      <button type="button" onClick={close} className="inline-flex h-11 items-center rounded-xl border border-fg/20 px-4 text-sm font-semibold transition hover:bg-soft">{t.close}</button>
    </>
  ) : summary ? (
    <>
      <button type="button" onClick={() => setSummary(null)} className="inline-flex h-11 items-center rounded-xl border border-fg/20 px-4 text-sm font-semibold transition hover:bg-soft">{t.again}</button>
      <button type="button" onClick={close} className="inline-flex h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-white transition hover:bg-deep">{t.close}</button>
    </>
  ) : (
    <>
      <StatefulButton type="button" onClick={() => void run()} state={importing.state} disabled={!picked || loading} loadingText={t.running} successText={t.ran} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white transition hover:bg-deep disabled:opacity-50">
        {t.run(picked)}
      </StatefulButton>
      <button type="button" onClick={close} disabled={!!progress} className="inline-flex h-11 items-center rounded-xl border border-fg/20 px-4 text-sm font-semibold transition hover:bg-soft disabled:opacity-50">{t.close}</button>
      {posts && open.length > 0 && !progress && (
        <span className="ms-auto text-sm text-muted max-sm:ms-0">{t.picked(picked, open.length)}</span>
      )}
    </>
  );

  return (
    <DashModal title={t.title} onClose={close} footer={footer} labelId="ig-import-title" closeLabel={t.close} wide>
      <div className="space-y-4">
        {!status.connected ? (
          <>
            {summary && summaryBox(summary)}
            <p className="text-sm text-muted">{t.intro}</p>
            <div>
              <label htmlFor="ig-token" className="mb-1 block text-sm font-semibold">{t.tokenLabel}</label>
              <input
                id="ig-token"
                data-autofocus
                type="password"
                dir="ltr"
                autoComplete="off"
                spellCheck={false}
                maxLength={1100}
                value={token}
                placeholder={t.tokenPh}
                onChange={(e) => setToken(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && token.trim() && void connect()}
                aria-invalid={problem === "invalid" || problem === "token"}
                className="h-11 w-full rounded-xl border border-fg/15 bg-card px-4 text-sm outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/25"
              />
              <p className="mt-2 text-xs leading-relaxed text-muted">{t.help}</p>
            </div>
            {errorLine}
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1.5 text-sm font-semibold text-deep">
                <InstagramIcon />
                <bdi dir="ltr">{t.connectedAs(status.username ?? "")}</bdi>
              </span>
              <button type="button" onClick={() => void disconnect()} disabled={!!progress} className="text-sm font-semibold text-rose-700 hover:underline disabled:opacity-50">{t.disconnect}</button>
            </div>
            {errorLine}
            {summary ? (
              summaryBox(summary)
            ) : loading || posts === null ? (
              loading && <p className="py-10 text-center text-sm text-muted" aria-busy="true">{t.loading}</p>
            ) : posts.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted">{t.none}</p>
            ) : (
              <>
                <p className="text-sm text-muted">{t.hiddenNote}{more ? ` ${t.newest(posts.length)}` : ""}</p>
                {progress ? (
                  <div role="status" className="space-y-2">
                    <p className="text-sm font-semibold">{t.progress(progress.done, progress.total)}</p>
                    <div className="h-2 overflow-hidden rounded-full bg-fg/10">
                      <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }} />
                    </div>
                  </div>
                ) : (
                  open.length > 0 && (
                    <button type="button" onClick={() => setChosen(allOn ? new Set() : new Set(open.map((p) => p.id)))} className="text-sm font-semibold text-primary hover:underline">
                      {allOn ? t.clear : t.all}
                    </button>
                  )
                )}
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {posts.map((p) => {
                    const on = !p.imported && chosen.has(p.id);
                    return (
                      <li key={p.id}>
                        <label className={`flex h-full cursor-pointer flex-col overflow-hidden rounded-2xl border transition ${on ? "border-primary ring-2 ring-primary/25" : "border-fg/10"} ${p.imported ? "cursor-default opacity-60" : ""}`}>
                          <span className="relative block aspect-square bg-soft">
                            {/* eslint-disable-next-line @next/next/no-img-element -- his own post's picture on Instagram's servers, shown while he picks */}
                            {p.thumb && <img src={p.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" />}
                            <input
                              type="checkbox"
                              className="absolute start-2 top-2 h-5 w-5 accent-[#e67726]"
                              checked={on}
                              disabled={p.imported || !!progress}
                              onChange={() => flip(p.id)}
                              aria-label={p.name}
                            />
                            {(p.imported || p.pictures > 1 || p.type === "VIDEO") && (
                              <span className="absolute bottom-2 start-2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white">
                                {p.imported ? t.imported : p.type === "VIDEO" ? t.video : t.pictures(p.pictures)}
                              </span>
                            )}
                          </span>
                          <span className="block space-y-1 px-3 py-2">
                            <span className="line-clamp-2 block text-sm font-semibold">{p.name}</span>
                            <span className="block text-xs text-muted">
                              {p.price === null ? t.noPrice : <span dir="ltr">{fmt(p.price)} {cur}</span>}
                            </span>
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
            {!loading && posts === null && problem && problem !== "expired" && (
              <button type="button" onClick={() => void load()} className="text-sm font-semibold text-primary hover:underline">{t.retry}</button>
            )}
          </>
        )}
      </div>
    </DashModal>
  );
}

/* Instagram's mark, drawn in the icon rule's two tones (espresso line, one cream-orange shape) */
function InstagramIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="pp-i2" style={{ stroke: "#1b120c" }}>
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
      <circle cx="12" cy="12" r="4" fill="#fbd9bf" stroke="none" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17" cy="7" r="0.8" fill="#1b120c" stroke="none" />
    </svg>
  );
}
