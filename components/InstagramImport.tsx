"use client";

/* «استيراد من إنستغرام» / "Import from Instagram" on the Products page (owner, 15 Dec 2026). The merchant connects his
   Instagram business or creator account once with "Connect with Instagram" (Meta's sign-in, components/instagramConnect.ts,
   app/api/instagram/connect; owner, 16 Dec 2026: no pasted access token, anywhere), then sees his newest posts, all
   picked; then reviews what will be made (owner, 16
   Dec 2026: each picked post as the product it becomes, components/InstagramReview.tsx; pressing one opens it big to
   change its pictures, name, prices, stock, description and categories), and adds them in one go as hidden products:
   the caption's first line the name, the rest the description, a clear price in it the price, the post's pictures the
   pictures (components/instagramCaption.ts, server/instagram.ts), unless he changed them. The review is a draft kept as
   he goes (components/store/igDraft.ts): he can close the pop-up or leave the page and come back to «أكمل المسودة».
   Posts made into products before are marked and left out. The import goes a few posts per call (IMPORT_BATCH) with
   each post shown becoming a product, and ends with what was added, skipped and failed (the failed ones stay in the
   draft).

   The token stays on the server (app/api/instagram), never comes to the page: the page shows only «مربوط بـ @username»
   and a way to disconnect. Diwan can switch the whole import off (platform setting instagram_import): the button is
   then gone. In the platform tour the button and its pop-up show, but nothing is linked, imported or kept.

   Without an account ("Continue without an account", components/guest.ts, the owner's preview, deleted before launch):
   the button follows Diwan's switch (app/api/instagram/guest) and the pop-up shows what a signed-in merchant sees
   before connecting; Meta's sign-in needs an account, so nothing is linked or imported there. Removed together with
   guest mode before launch (docs/ON-LAUNCH.md).

   Motion (owner, 16 Dec 2026: "the design seems static and dry"): components/instagramImport.css, the app's own
   fadeIn, the stateful save button, the scan line of a picture on its way (products.css); all of it still for reduced
   motion. */

import "./instagramImport.css";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from "react";
import { arCount, arFew, countNum } from "./arCount";
import { DashModal } from "./DashModal";
import { useSaveState } from "./saveState";
import { StatefulButton } from "./StatefulButton";
import { merchantCall, onServer } from "./merchantApi";
import { whyRefused } from "./whyRefused";
import { demoActive, demoOffText } from "./demoSandbox";
import { isGuest } from "./guest";
import { changedOutside, kindNow, reload, send, useKind } from "./store/memory";
import type { Op } from "./store/ops";
import { notKept } from "./store/words";
import { toast } from "./dash/Toast";
import { leaveFirst, useLeaveCheck } from "./leaveGuard";
import { merchantMoney } from "./moneyText";
import { Skeleton } from "./Skeleton";
import { CountUp } from "./ShipSpeed";
import { onCategoryRenames, withRenamedCategories } from "./categoryChanges";
import { DRAFT, draftParts, editOf, itemOf, withFreshPost, type DraftItem, type Post } from "./store/igDraft";
import { PostPic, ReviewCard, ReviewEditor, Tick } from "./InstagramReview";
import { CONNECT_PATH, connectButton, connectCopy, connectReturn, type ConnectReturn } from "./instagramConnect";
import type { Lang } from "./content";
import { EmptyState } from "./dash/EmptyState";
import { InstagramHowTo } from "./InstagramHowTo";
import { XIcon } from "./productFields";
import { icons } from "./storefront/parts";
import { Jod } from "./Jod";

/* the posts sent in one import call: small enough that a call ends well within a minute, pictures and all */
const IMPORT_BATCH = 5;
/* a call to Instagram through Bastah (the list pages through up to a thousand posts, an import call fetches pictures:
   the server stops fetching after 60 s, server/instagram.ts IMPORT_FETCH_BUDGET, so it answers within this) */
const WAIT = 90_000;
/* how long a card that became a product shows its tick before it flies up and leaves the review */
const FLY_MS = 650;
/* the review, among the page's forms (leaveGuard.ts) */
const REVIEW = "ig-review";
/* how long after his last change in the review the draft is sent */
const KEEP_MS = 1_500;

/* login: "Connect with Instagram" (Meta's sign-in) can be offered: the server has its Meta settings
   (components/instagramConnect.ts) */
type Status = { on: boolean; maxPosts: number; connected: boolean; username?: string; login?: boolean };
type Fail = "pictures" | "full" | "day" | "gone" | "too-big" | "plan";
type Summary = { added: number; skipped: number; failed: number; why: Fail[]; stopped: string | null; left: number; landed: string[] };

/* Arabic counts: «منشور واحد», «منشوران», «3 منشورات», «11 منشورًا» */
const arPostsAcc = (n: number) => arCount(n, { one: "منشور واحد", two: "منشورين", few: "منشورات", many: "منشورًا" });
/* «منتج واحد», «منتجان» (after «مراجعة» / «استيراد»: «منتجين»), «3 منتجات», «11 منتجًا» */
const arProducts = (n: number) => arCount(n, { one: "منتج واحد", two: "منتجان", few: "منتجات", many: "منتجًا" });
const arProductsGen = (n: number) => (n === 2 ? "منتجين" : arProducts(n));
const enProducts = (n: number) => (n === 1 ? "1 product" : `${countNum(n)} products`);

const copy = {
  ar: {
    open: "استيراد من إنستغرام",
    title: "استيراد من إنستغرام",
    close: "إغلاق",
    heroTitle: "حوّل منشوراتك إلى منتجات",
    intro: "وصف المنشور كاملًا يصبح وصف المنتج، وسطره الأول اسم المنتج، وصور المنشور صوره، والسعر إن كُتب بوضوح (مثل «15 دينار»).",
    steps: [
      ["اربط حسابك", "سجّل الدخول عبر ميتا واختر حسابك."],
      ["اختر منشوراتك", "كل منشور تختاره يصبح منتجًا."],
      ["راجع وعدّل ثم استورد", "اضغط أي منتج لتعدّله، وتُحفظ تعديلاتك مسودةً."],
    ],
    /* the picture: a sample post and the product it becomes, with the names of the product's parts */
    art: { instagram: "إنستغرام", bastah: "بسطة", pictures: "صوره", name: "اسم المنتج", text: "وصفه", price: "السعر", post: ["شمعة معطّرة", "شمع طبيعي برائحة اللافندر"], priceWord: "السعر", amount: "15 د.أ" },
    /* signed in, but the server has no Meta settings: the button shows switched off */
    notReady: "ربط إنستغرام غير متاح الآن. حاول لاحقًا.",
    /* «لا تعرف كيف؟»: the how-to video (switching to a business account and linking), then a way to ask us (owner, 16 Dec
       2026); in the dashboard's plain Arabic, not dialect */
    howOpen: "لا تعرف كيف؟",
    howTitle: "كيف تحوّل حسابك إلى حساب تجاري",
    howContact: "لسا ما عرفت كيف؟",
    connectedAs: "مربوط بـ",
    disconnect: "إلغاء الربط",
    loading: "جارٍ جلب منشوراتك…",
    none: "لا توجد منشورات في هذا الحساب.",
    newest: (n: number) => `تظهر أحدث ${arPostsAcc(n)} فقط.`,
    hiddenNote: "تُضاف المنتجات مخفية عن متجرك، حتى تراجع كلًّا منها وتضبط السعر والكمية وتُظهره.",
    picked: (n: number, of: number) => `اخترت ${n} من ${of}`,
    all: "اختيار الكل",
    clear: "إلغاء الكل",
    imported: "مستورد سابقًا",
    noPrice: "بدون سعر",
    pictures: (n: number) => arCount(n, { one: "صورة واحدة", two: "صورتان", few: "صور", many: "صورة" }),
    video: "فيديو",
    toReview: (n: number) => (n === 0 ? "مراجعة" : `مراجعة ${arProductsGen(n)}`),
    reviewTitle: (n: number) => `${arProducts(n)} للاستيراد`,
    reviewNote: "ستُنشأ هذه المنتجات مخفية عن متجرك. اضغط أي منتج لتعدّل صوره واسمه وسعره وكميته ووصفه وتصنيفه.",
    backToPosts: "رجوع إلى المنشورات",
    draftTitle: (n: number) => `أكمل المسودة: ${arProducts(n)}`,
    draftSub: "تعديلاتك محفوظة، تابع من حيث توقفت.",
    draftContinue: "متابعة",
    draftDiscard: "حذف المسودة",
    /* asked first (owner, 16 Dec 2026) */
    draftDeleteAsk: "حذف المسودة؟ ستُحذف كل المنتجات وتعديلاتك فيها، ولا يمكن التراجع.",
    draftDeleteYes: "حذف",
    cancel: "إلغاء",
    draftSaved: "حُفظت المسودة",
    reconnect: "اربط حسابك مجددًا لتستورد مسودتك.",
    connectToImport: "اربط الحساب للاستيراد",
    run: (n: number) => (n === 0 ? "استيراد" : `استيراد ${arProductsGen(n)}`),
    running: "جارٍ الاستيراد",
    ran: "تم الاستيراد",
    progress: (d: number, n: number) => `جارٍ الاستيراد: ${d} من ${n}`,
    doneHead: (n: number) => (n === 0 ? "لم يُضف أي منتج" : n === 1 ? "أُضيف منتج واحد إلى منتجاتك" : n === 2 ? "أُضيف منتجان إلى منتجاتك" : `${arFew(n) ? "أُضيفت" : "أُضيف"} ${arProducts(n)} إلى منتجاتك`),
    summary: (s: Summary) => `أُضيف ${s.added}، وتُخطّي ${s.skipped} (مستورد سابقًا)، وفشل ${s.failed}`,
    left: (n: number) => (n === 1 ? "بقي منتج واحد في المسودة لتحاول استيراده مجددًا." : n === 2 ? "بقي منتجان في المسودة لتحاول استيرادهما مجددًا." : `${arFew(n) ? "بقيت" : "بقي"} ${arProducts(n)} في المسودة لتحاول استيرادها مجددًا.`),
    why: {
      pictures: "تعذّر تنزيل صور بعض المنشورات.",
      full: "امتلأت مساحة الصور في متجرك.",
      day: "رفعت الكثير من الصور اليوم. حاول مرة أخرى غدًا.",
      gone: "بعض المنشورات لم تعد موجودة على إنستغرام.",
      "too-big": "قائمة منتجاتك كبيرة جدًا لإضافة المزيد.",
      plan: "وصلت إلى عدد المنتجات في باقتك.",
    } as Record<Fail, string>,
    /* «تجدها من ضمن المنتجات المخفية», the last words a link to that list (owner, 16 Dec 2026) */
    afterNote: "تجدها من ضمن",
    /* after an import: straight to the products made from Instagram (Products' «من إنستغرام» filter; owner, 16 Dec 2026) */
    seeImported: "عرض المنتجات المستوردة",
    afterLink: "المنتجات المخفية",
    again: "استيراد منشورات أخرى",
    backToDraft: "رجوع إلى المسودة",
    retry: "حاول مجددًا",
    errors: {
      expired: "لم يعد إنستغرام يقبل الرمز المحفوظ، ربما انتهت صلاحيته. اربط حسابك مجددًا.",
      limit: "يطلب إنستغرام الانتظار قليلًا. حاول مجددًا بعد بضع دقائق.",
      down: "تعذّر الوصول إلى إنستغرام. حاول مجددًا بعد قليل.",
      "slow-down": "محاولات كثيرة. انتظر بضع دقائق ثم حاول مجددًا.",
      offline: "تعذّر الاتصال. تحقّق من الإنترنت وحاول مجددًا.",
      plan: "الاستيراد من إنستغرام ليس ضمن باقتك الآن.",
      other: "حدث خطأ. حاول مجددًا.",
    } as Record<string, string>,
  },
  en: {
    open: "Import from Instagram",
    title: "Import from Instagram",
    close: "Close",
    heroTitle: "Turn your posts into products",
    intro: "A post's whole caption becomes the product's description, its first line the product's name, the post's pictures its pictures, and the price when it's written clearly (like \"15 JD\").",
    steps: [
      ["Connect your account", "Sign in with Meta and choose your account."],
      ["Pick your posts", "Every post you pick becomes a product."],
      ["Review, edit, import", "Press any product to edit it; your changes are kept as a draft."],
    ],
    art: { instagram: "Instagram", bastah: "Bastah", pictures: "Pictures", name: "Name", text: "Description", price: "Price", post: ["Scented candle", "Natural lavender wax"], priceWord: "Price", amount: "15 JOD" },
    notReady: "Connecting Instagram isn't available right now. Try again later.",
    howOpen: "Not sure how?",
    howTitle: "How to switch to a business account",
    howContact: "Still not sure how?",
    connectedAs: "Connected as",
    disconnect: "Disconnect",
    loading: "Getting your posts…",
    none: "This account has no posts.",
    newest: (n: number) => `Only your newest ${n} posts are shown.`,
    hiddenNote: "Products are added hidden from your store, until you check each one, set its price and stock, and show it.",
    picked: (n: number, of: number) => `${n} of ${of} selected`,
    all: "Select all",
    clear: "Clear all",
    imported: "Already imported",
    noPrice: "No price",
    pictures: (n: number) => `${n} pictures`,
    video: "Video",
    toReview: (n: number) => (n === 0 ? "Review" : `Review ${enProducts(n)}`),
    reviewTitle: (n: number) => `${enProducts(n)} to import`,
    reviewNote: "These products will be created, hidden from your store. Press any product to edit its pictures, name, price, stock, description and category.",
    backToPosts: "Back to posts",
    draftTitle: (n: number) => `Continue your draft: ${enProducts(n)}`,
    draftSub: "Your changes are saved. Pick up where you left off.",
    draftContinue: "Continue",
    draftDiscard: "Delete draft",
    draftDeleteAsk: "Delete the draft? All its products and your edits in it go, and this can't be undone.",
    draftDeleteYes: "Delete",
    cancel: "Cancel",
    draftSaved: "Draft saved",
    reconnect: "Connect your account again to import your draft.",
    connectToImport: "Connect to import",
    run: (n: number) => (n === 0 ? "Import" : `Import ${enProducts(n)}`),
    running: "Importing",
    ran: "Imported",
    progress: (d: number, n: number) => `Importing: ${d} of ${n}`,
    doneHead: (n: number) => (n === 0 ? "No product was added" : `${enProducts(n)} added to your products`),
    summary: (s: Summary) => `${s.added} added, ${s.skipped} skipped (already imported), ${s.failed} failed`,
    left: (n: number) => `${n === 1 ? "1 product stays" : `${n} products stay`} in your draft to try again.`,
    why: {
      pictures: "Some posts' pictures couldn't be downloaded.",
      full: "Your store's space for pictures is full.",
      day: "You've uploaded a lot of pictures today. Try again tomorrow.",
      gone: "Some posts are no longer on Instagram.",
      "too-big": "Your product list is too big to add more.",
      plan: "You've reached your plan's number of products.",
    } as Record<Fail, string>,
    afterNote: "You'll find them in",
    seeImported: "See imported products",
    afterLink: "Hidden products",
    again: "Import more posts",
    backToDraft: "Back to the draft",
    retry: "Try again",
    errors: {
      expired: "Instagram no longer accepts the saved token; it may have expired. Connect your account again.",
      limit: "Instagram asks to wait a little. Try again in a few minutes.",
      down: "Instagram couldn't be reached. Try again in a moment.",
      "slow-down": "Too many tries. Wait a few minutes and try again.",
      offline: "Couldn't connect. Check your internet and try again.",
      plan: "Instagram import isn't in your plan now.",
      other: "Something went wrong. Try again.",
    } as Record<string, string>,
  },
};

/* one call to app/api/instagram (merchantApi.ts), which can take longer than Bastah's own */
const call = (path: string, method: "GET" | "PUT" | "POST" | "DELETE", body?: unknown) => merchantCall(path, method, body, { wait: WAIT });
/* ---------------- without an account ---------------- */

/* "continue without an account" (the owner's preview), not the tour: the button follows Diwan's switch, nothing is linked */
const guestMode = () => !onServer() && !demoActive() && isGuest();

const problemOf = (r: { data: Record<string, any> } | null) => (r === null ? "offline" : typeof r.data.result === "string" ? r.data.result : "other");
/* the page's own words for it, else the ones every change has (whyRefused.ts) */
const errorWords = (lang: Lang, why: string) =>
  copy[lang].errors[why] ?? (whyRefused(lang, { status: why === "signed-out" || why === "other-device" ? 401 : why === "suspended" ? 423 : 200, data: { result: why } }) || copy[lang].errors.other);
const wait = (ms: number) => new Promise((go) => setTimeout(go, ms));
const reducedMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
/* a list of posts as the server gave it, each checked to have the fields the page reads */
const postsOf = (data: Record<string, any>): Post[] =>
  (data.posts as Post[]).map((p) => ({ ...p, urls: Array.isArray(p.urls) ? p.urls.filter((u) => typeof u === "string") : [], description: typeof p.description === "string" ? p.description : "" }));

/* the server could not say: no button, and no room kept for it */
const NOT_SAID: Status = { on: false, maxPosts: 0, connected: false };

/** The Products page's button and its pop-up */
export function InstagramImport({ lang, onShowHidden, onShowImported }: { lang: Lang; onShowHidden: () => void; onShowImported: () => void }) {
  const t = copy[lang];
  const [status, setStatus] = useState<Status | null>(null);
  const [open, setOpen] = useState(false);
  /* back from Meta's sign-in ("Connect with Instagram"): the pop-up opens again with how it went */
  const [back, setBack] = useState<ConnectReturn | null>(null);

  useEffect(() => {
    const came = connectReturn();
    if (came) {
      setBack(came);
      setOpen(true);
    }
    /* the platform tour shows the button and its pop-up (owner, 16 Dec 2026), but links and imports nothing */
    if (!onServer() && !guestMode()) return setStatus({ on: true, maxPosts: 200, connected: false });
    let live = true;
    /* without an account: Diwan's switch from the guest route (never connected: Meta's sign-in needs an account) */
    if (guestMode()) {
      void call("/api/instagram/guest", "GET").then((r) => {
        if (live) setStatus(r?.status === 200 && r.data.result === "ok" ? { on: r.data.on === true, maxPosts: Number(r.data.maxPosts) || 0, connected: false } : NOT_SAID);
      });
      return () => {
        live = false;
      };
    }
    void call("/api/instagram", "GET").then((r) => {
      if (live) setStatus(r?.status === 200 && r.data.result === "ok" ? { on: r.data.on === true, maxPosts: Number(r.data.maxPosts) || 0, connected: r.data.connected === true, username: typeof r.data.username === "string" ? r.data.username : undefined, login: r.data.login === true } : NOT_SAID);
    });
    return () => {
      live = false;
    };
  }, []);

  const face = (
    <>
      <InstagramIcon />
      {t.open}
    </>
  );
  /* its room until the answer comes: the list under it would move when the button takes a row more */
  if (!status) return <span aria-hidden className="pp-btn pp-btn--ghost invisible">{face}</span>;
  /* Diwan has the import off: only the account connected before, to disconnect it */
  if (!status.on) return status.connected ? <InstagramLinked lang={lang} /> : null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="pp-btn pp-btn--ghost">
        {face}
      </button>
      {open && <ImportBox lang={lang} status={status} setStatus={setStatus} back={back} onClose={() => { setOpen(false); setBack(null); }} onShowHidden={() => { setOpen(false); setBack(null); onShowHidden(); }} onShowImported={() => { setOpen(false); setBack(null); onShowImported(); }} />}
    </>
  );
}

/** The Products page while his plan has no import, or Diwan has it off: the account still connected from before, and a way to disconnect it
    (nothing when none is) */
export function InstagramLinked({ lang }: { lang: Lang }) {
  const t = copy[lang];
  const [username, setUsername] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    if (!onServer()) return;
    let live = true;
    void call("/api/instagram", "GET").then((r) => {
      if (live && r?.status === 200 && r.data.connected === true) setUsername(typeof r.data.username === "string" ? r.data.username : "");
    });
    return () => {
      live = false;
    };
  }, []);
  if (username === null) return null;
  const disconnect = async () => {
    setBusy(true);
    setProblem(null);
    const r = await call("/api/instagram", "DELETE");
    setBusy(false);
    if (r?.status === 200) setUsername(null);
    else setProblem(problemOf(r));
  };
  return (
    <span className="flex flex-wrap items-center gap-x-2 text-sm">
      <span className="text-muted">{t.connectedAs} <bdi dir="ltr">@{username}</bdi></span>
      <button type="button" onClick={() => void disconnect()} disabled={busy} className="font-semibold text-rose-700 hover:underline disabled:opacity-50">{t.disconnect}</button>
      {problem && <span role="alert" className="w-full text-xs text-rose-700">{errorWords(lang, problem)}</span>}
    </span>
  );
}

/** The posts just made into products, marked; a list that was never read stays unread (null), never an empty one */
export const markImported = <T extends { id: string; imported?: boolean }>(posts: T[] | null, done: ReadonlySet<string>): T[] | null => posts && posts.map((p) => (done.has(p.id) ? { ...p, imported: true } : p));

function ImportBox({ lang, status, setStatus, back, onClose, onShowHidden, onShowImported }: { lang: Lang; status: Status; setStatus: (s: Status) => void; back: ConnectReturn | null; onClose: () => void; onShowHidden: () => void; onShowImported: () => void }) {
  const t = copy[lang];
  const cc = connectCopy[lang];
  /* Meta's sign-in came back without connecting: why (connected: the posts just load) */
  const [connectProblem] = useState<Exclude<ConnectReturn, "connected"> | null>(back && back !== "connected" ? back : null);
  /* "Connect with Instagram": a live link, or switched off in the tour (it links nothing) or without Meta's settings */
  const connect = connectButton({ tour: demoActive(), guest: guestMode(), signedIn: onServer(), login: !!status.login });
  const [problem, setProblem] = useState<string | null>(null);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [more, setMore] = useState(false);
  const [asking, setAsking] = useState(false);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const importing = useSaveState();
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  /* while posts are being imported the pop-up stays open: closing it would not stop the calls on their way */
  const busy = useRef(false);
  /* the posts sent in a call with no answer: one "already imported" later is that call's own */
  const unsure = useRef(new Set<string>());

  /* ---- the review and its draft ---- */
  /* the tour keeps no draft (nothing of it is the merchant's) */
  const keepsDraft = onServer() || guestMode();
  const draft = useKind("igDraft", keepsDraft);
  /* the posts wait for it: his changes to a post are never taken for a new one */
  const known = !keepsDraft || draft.state !== "loading";
  const loading = asking || !known;
  const [items, setItems] = useState<DraftItem[]>([]);
  const itemsNow = useRef(items);
  /* the draft as the server has it, which what is sent is told from (null: not known yet) */
  const kept = useRef<DraftItem[] | null>(null);
  useEffect(() => {
    if (!keepsDraft || draft.state !== "ready" || kept.current) return;
    kept.current = draft.value;
    const mine = itemsNow.current;
    itemsNow.current = [...mine, ...draft.value.filter((x) => !mine.some((y) => y.id === x.id))];
    setItems(itemsNow.current);
  }, [keepsDraft, draft]);
  const [view, setView] = useState<"pick" | "review">("pick");
  /* in the review without a connection (not connected yet, or a token that stopped working): connecting first */
  const [needConnect, setNeedConnect] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [origin, setOrigin] = useState<{ x: number; y: number } | null>(null);
  /* each card while importing: waiting, on its way, done, failed */
  const [cards, setCards] = useState<Record<string, "wait" | "work" | "done" | "fail">>({});
  /* "Draft saved" shows again after each change (its key replays the motion) */
  const [savedTick, setSavedTick] = useState(0);
  /* why the last change of it was not kept */
  const [notSaved, setNotSaved] = useState<keyof (typeof notKept)["en"] | null>(null);
  const later = useRef<{ timer: ReturnType<typeof setTimeout>; quiet: boolean } | null>(null);
  /* a change of his the server has not said it kept: it waits to be sent or answered, or it was not kept */
  const unkept = useRef<"waits" | "failed" | null>(null);
  /* the last sending of the draft */
  const sending = useRef<Promise<unknown> | null>(null);
  /* he is leaving, and what waits is sent first */
  const trying = useRef(false);
  useLeaveCheck(() => unkept.current === "failed" || (!!unkept.current && trying.current), false, REVIEW);

  /** Sends what changed in the review since the draft the server has. Gives why it was not kept: it then goes with the
      next change, or once more as he leaves. */
  const keepDraft = (quiet = false, leaving = false): Promise<typeof notSaved> => {
    if (later.current) clearTimeout(later.current.timer);
    later.current = null;
    const job = keepsDraft ? sendDraft(quiet, leaving) : Promise.resolve(null);
    sending.current = job;
    return job;
  };
  const sendDraft = async (quiet: boolean, leaving: boolean): Promise<typeof notSaved> => {
    /* one at a time, so what the one before kept is known; a page that closes can't wait */
    if (!leaving) await sending.current;
    const [was, now] = [kept.current, itemsNow.current];
    const lost = (why: NonNullable<typeof notSaved>) => {
      if (unkept.current) unkept.current = "failed";
      setNotSaved(why);
      return why;
    };
    if (!was) return lost("offline");
    const ops = (now.length ? draftParts(was, now) : was.length ? [{ clear: true as const }] : []).map((part): Op => ({ op: "draft", kind: "igDraft", id: DRAFT, ...part }));
    const done = () => {
      /* (not what he changed while it was on its way) */
      if (itemsNow.current === now) unkept.current = null;
      setNotSaved(null);
      return null;
    };
    if (!ops.length) return done();
    kept.current = now;
    /* as many requests as it takes; all in one when the page closes */
    for (const [first, ...rest] of leaving ? [ops] : ops.map((op) => [op])) {
      const r = await send([first, ...rest], { leaving });
      if (r.result === "ok") continue;
      /* it may be there all the same: each of them is sent again, or taken out */
      const had = kept.current ?? [];
      kept.current = [...was, ...[...now, ...had].filter((x, i, all) => !was.some((y) => y.id === x.id) && all.findIndex((y) => y.id === x.id) === i).map((x) => ({ ...x, type: "" }))];
      return lost(r.result);
    }
    if (!quiet && now.length) setSavedTick((n) => n + 1);
    return done();
  };
  const keepNow = useRef(keepDraft);
  keepNow.current = keepDraft;
  /* what waits, or was not kept, goes once more as the pop-up closes, or the page */
  useEffect(() => {
    const leaves = () => void ((later.current || unkept.current) && keepNow.current(true, true));
    window.addEventListener("pagehide", leaves);
    return () => {
      window.removeEventListener("pagehide", leaves);
      if (later.current || unkept.current) void keepNow.current(true);
    };
  }, []);

  /** The review changed: shown, and kept as the draft a moment after the last change */
  const updateItems = (fn: (cur: DraftItem[]) => DraftItem[], quiet = false) => {
    const next = fn(itemsNow.current);
    if (next === itemsNow.current) return;
    itemsNow.current = next;
    setItems(next);
    if (!keepsDraft) return;
    if (!quiet) unkept.current ??= "waits";
    const still = quiet && (later.current?.quiet ?? true);
    if (later.current) clearTimeout(later.current.timer);
    later.current = { quiet: still, timer: setTimeout(() => void keepNow.current(still), KEEP_MS) };
  };
  /* his categories window renamed or deleted categories (maybe in another tab): the review takes the same names, and so
     does the draft it goes by, which the server renamed itself, so the next change never puts the old ones back
     (categoryChanges.ts) */
  useEffect(() => onCategoryRenames((r) => {
    if (kept.current) kept.current = kept.current.map((x) => withRenamedCategories(x, "categories", r));
    const cur = itemsNow.current;
    const next = cur.map((x) => withRenamedCategories(x, "categories", r));
    if (next.every((x, i) => x === cur[i])) return;
    itemsNow.current = next;
    setItems(next);
  }), []);

  /* a list of posts as the server gave it: shown; the draft takes their fresh picture addresses and drops the posts
     made into products meanwhile; picked are the draft's posts, or (no draft) every post not imported before */
  const showPosts = (shown: Post[], moreToo: boolean) => {
    const byId = new Map(shown.map((p) => [p.id, p]));
    updateItems((cur) => {
      const next = cur.filter((x) => !byId.get(x.id)?.imported).map((x) => (byId.has(x.id) ? withFreshPost(x, byId.get(x.id)!) : x));
      return JSON.stringify(next) === JSON.stringify(cur) ? cur : next;
    }, true);
    setPosts(shown);
    setMore(moreToo);
    const inDraft = itemsNow.current.filter((x) => byId.has(x.id)).map((x) => x.id);
    setChosen(new Set(inDraft.length ? inDraft : shown.filter((p) => !p.imported).map((p) => p.id)));
  };

  const load = async () => {
    setAsking(true);
    setProblem(null);
    const r = await call(`/api/instagram/posts?lang=${lang}`, "GET");
    setAsking(false);
    if (r?.status === 200 && Array.isArray(r.data.posts)) return showPosts(postsOf(r.data), r.data.more === true);
    const why = problemOf(r);
    /* the saved token stopped working (expired or taken back): he connects again */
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
  }, [status.connected, known]);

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

  /* picking → the review: the picked posts in the list's order, each as it is in the draft (his changes kept) or as its
     caption gives it; a draft post the list no longer shows (older than the newest posts read) stays */
  const toReview = () => {
    const byId = new Map(itemsNow.current.map((x) => [x.id, x]));
    const listed = new Set((posts ?? []).map((p) => p.id));
    updateItems((cur) => [...open.filter((p) => chosen.has(p.id)).map((p) => byId.get(p.id) ?? itemOf(p)), ...cur.filter((x) => !listed.has(x.id))]);
    setSummary(null);
    setView("review");
  };
  const backToPosts = () => {
    const ids = new Set(itemsNow.current.map((x) => x.id));
    if (posts) setChosen(new Set(open.filter((p) => ids.has(p.id)).map((p) => p.id)));
    setNeedConnect(false);
    toPicking();
  };
  /* the posts are read again when they never were (a draft imported before they arrived, or after they failed to load) */
  const toPicking = () => {
    setView("pick");
    if (status.connected && posts === null && !loading && !problem) void load();
  };
  /* the first screen's entrance played: once per opening of the window, not again on coming back to it from the draft */
  const introPlayed = useRef(false);
  /* «لا تعرف كيف؟»: the how-to video over the import window */
  const [howShown, setHowShown] = useState(false);
  const [howOn, setHowOn] = useState(false);
  /* the how-to's phone as a big page (InstagramHowTo.tsx) */
  const [howBig, setHowBig] = useState(false);
  useEffect(() => {
    if (!howShown) {
      setHowBig(false);
      return setHowOn(false);
    }
    const f = requestAnimationFrame(() => setHowOn(true));
    return () => cancelAnimationFrame(f);
  }, [howShown]);
  /* «حذف المسودة» asks first, in the Products page's own box (products.css .pp-ov), then deletes */
  const [askDelete, setAskDelete] = useState(false);
  const [askOn, setAskOn] = useState(false);
  useEffect(() => {
    if (!askDelete) return setAskOn(false);
    const f = requestAnimationFrame(() => setAskOn(true));
    return () => cancelAnimationFrame(f);
  }, [askDelete]);
  const discardDraft = () => {
    setAskDelete(false);
    updateItems(() => []);
    void keepDraft(true);
    setChosen(new Set(open.map((p) => p.id)));
    toPicking();
  };
  const removeItem = (id: string) => {
    updateItems((cur) => cur.filter((x) => x.id !== id));
    setChosen((cur) => {
      const next = new Set(cur);
      next.delete(id);
      return next;
    });
    if (itemsNow.current.length === 0) toPicking();
  };

  /* the import: the reviewed products in his order, IMPORT_BATCH per call, each call's posts on their own, with his
     changes; a call refused for a moment (another import call still running, too many at once) is tried again a few
     times. Each card shows its post on its way, then ticks and flies up as it becomes a product (and leaves the draft);
     a failed one stays, marked. */
  const run = async () => {
    const list = itemsNow.current;
    const ids = list.map((x) => x.id);
    if (!ids.length || busy.current) return;
    if (!status.connected) return setNeedConnect(true);
    busy.current = true;
    setProblem(null);
    importing.start();
    const byId = new Map(list.map((x) => [x.id, x]));
    const rank = new Map(ids.map((id, i) => [id, i]));
    const start = Date.now();
    const s: Summary = { added: 0, skipped: 0, failed: 0, why: [], stopped: null, left: 0, landed: [] };
    const done = new Set<string>();
    const inList = () => new Set((kindNow("products") ?? []).flatMap((p) => p.instagram ?? []));
    const before = inList();
    /* made into products: out of the review, and in the end's picture */
    const land = (added: string[]) => {
      s.added += added.length;
      for (const id of added) {
        const x = byId.get(id);
        if (x && s.landed.length < 5) s.landed.push(x.urls[x.order[0]] ?? "");
      }
    };
    const fly = reducedMotion() ? 0 : FLY_MS;
    setCards(Object.fromEntries(ids.map((id) => [id, "wait" as const])));
    setProgress({ done: 0, total: ids.length });
    for (let i = 0; i < ids.length; i += IMPORT_BATCH) {
      const batch = ids.slice(i, i + IMPORT_BATCH);
      const edits = new Map(batch.map((id) => [id, editOf(byId.get(id)!)]));
      setCards((cur) => ({ ...cur, ...Object.fromEntries(batch.map((id) => [id, "work" as const])) }));
      let r: Awaited<ReturnType<typeof call>> = null;
      for (let tries = 0; tries < 4; tries++) {
        r = await call("/api/instagram/import", "POST", { ids: batch, lang, start, ranks: Object.fromEntries(batch.map((id) => [id, rank.get(id) ?? 0])), edits: Object.fromEntries(edits) });
        if (r && r.status === 429 && (r.data.result === "busy" || r.data.result === "slow-down" || r.data.result === "limit")) {
          await wait(5_000 * (tries + 1));
          continue;
        }
        break;
      }
      if (r?.status === 200 && r.data.result === "ok") {
        const had = (r.data.skipped ?? []) as string[];
        const added = [...((r.data.added ?? []) as string[]), ...had.filter((id) => unsure.current.has(id))];
        const skipped = had.filter((id) => !unsure.current.has(id));
        batch.forEach((id) => unsure.current.delete(id));
        const failed = (r.data.failed ?? []) as { id: string; why: Fail }[];
        land(added);
        s.skipped += skipped.length;
        s.failed += failed.length;
        for (const f of failed) if (!s.why.includes(f.why)) s.why.push(f.why);
        const gone = [...added, ...skipped];
        gone.forEach((id) => done.add(id));
        setCards((cur) => ({ ...cur, ...Object.fromEntries(gone.map((id) => [id, "done" as const])), ...Object.fromEntries(failed.map((f) => [f.id, "fail" as const])) }));
        /* the products made left the draft on the server; here once their card has flown */
        kept.current = kept.current?.filter((x) => !gone.includes(x.id)) ?? null;
        setTimeout(() => updateItems((cur) => cur.filter((x) => !gone.includes(x.id)), true), fly);
        /* his plan has no room for more products: the rest can't go either, and stays in the draft */
        if (failed.some((f) => f.why === "plan")) {
          const rest = ids.slice(i + IMPORT_BATCH);
          s.failed += rest.length;
          setCards((cur) => ({ ...cur, ...Object.fromEntries(rest.map((id) => [id, "fail" as const])) }));
          setProgress({ done: ids.length, total: ids.length });
          break;
        }
      } else {
        const why = problemOf(r);
        if (!r || r.status >= 500) batch.forEach((id) => unsure.current.add(id));
        /* Instagram no longer takes the token, or Diwan switched the import off: the rest can't go either */
        s.failed += ids.length - i;
        s.stopped = why === "token" ? "expired" : why;
        setCards((cur) => ({ ...cur, ...Object.fromEntries(ids.slice(i).map((id) => [id, "fail" as const])) }));
        setProgress({ done: ids.length, total: ids.length });
        break;
      }
      setProgress({ done: Math.min(ids.length, i + batch.length), total: ids.length });
    }
    importing.finish(s.failed === 0);
    /* a call with no answer (cut off, no connection) may still have added its products on the server: fetched too */
    if (s.added || s.stopped === "offline") {
      /* the new products, and the setup, whose product step they may have finished */
      const kinds = ["products", "setup", "igDraft"] as const;
      changedOutside(kinds);
      await reload(kinds);
      /* its products are there: they were added, though nothing said so */
      const now = inList();
      const made = ids.filter((id) => unsure.current.has(id) && now.has(id) && !before.has(id));
      land(made);
      s.failed -= made.length;
      if (!s.failed) s.stopped = null;
      for (const id of made) {
        done.add(id);
        unsure.current.delete(id);
      }
      kept.current = kept.current?.filter((x) => !made.includes(x.id)) ?? null;
      if (made.length) updateItems((cur) => cur.filter((x) => !made.includes(x.id)), true);
    }
    /* the posts made into products are marked and no longer picked */
    setPosts((cur) => markImported(cur, done));
    setChosen((cur) => new Set([...cur].filter((id) => !done.has(id))));
    await wait(fly);
    /* the connection stopped working on the way (expired or taken back), or the account was unlinked meanwhile (PR #41
       round 6): he connects again, his draft waiting */
    if (s.stopped === "expired" || s.stopped === "not-connected") setStatus({ ...status, connected: false, username: undefined });
    s.left = itemsNow.current.filter((x) => !done.has(x.id)).length;
    setSummary(s);
    setCards({});
    setProgress(null);
    busy.current = false;
  };

  /* The pop-up closes: what the server has not kept yet goes first, and is asked about when it can't be kept. Another
     press meanwhile asks at once. */
  const presses = useRef(0);
  useEffect(() => () => void presses.current++, []);
  const leave = async (then: () => void) => {
    const press = ++presses.current;
    if (unkept.current && !trying.current) {
      trying.current = true;
      await keepDraft(true);
      trying.current = false;
      if (press !== presses.current) return;
    }
    leaveFirst(then, (f) => f.place === REVIEW);
  };
  const close = () => {
    if (howShown && howBig) return setHowBig(false);
    if (howShown) return setHowShown(false);
    if (askDelete) return setAskDelete(false);
    if (editing) return setEditing(null);
    if (!busy.current) void leave(onClose);
  };
  const fmt = merchantMoney;
  const picked = open.filter((p) => chosen.has(p.id)).length;
  const errorLine = problem && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{errorWords(lang, problem)}</p>;
  const ghost = "inline-flex h-11 items-center rounded-full border border-fg/20 px-5 text-sm font-semibold transition hover:bg-soft disabled:opacity-50";
  const ink = "ig-cta";
  /* (while importing it stays, even once every card has flown into the products) */
  const inReview = view === "review" && (items.length > 0 || !!progress);
  const showConnect = !status.connected && (!inReview || needConnect) && !summary;

  /* the draft waiting, offered at the top of the connect and pick steps */
  const draftOffer = items.length > 0 && !inReview && !summary && (
    <div className="ig-draft" role="region" aria-label={t.draftTitle(items.length)}>
      <span className="ig-stack" aria-hidden>
        {items.slice(0, 3).map((x) => <span key={x.id} className="relative"><PostPic src={x.urls[x.order[0]]} /></span>)}
      </span>
      <div>
        <b>{t.draftTitle(items.length)}</b>
        <small>{t.draftSub}</small>
      </div>
      <button type="button" onClick={() => { setSummary(null); setView("review"); }} className="ig-cta">{t.draftContinue}</button>
      <button type="button" onClick={() => setAskDelete(true)} className="pp-link pp-danger">{t.draftDiscard}</button>
    </div>
  );

  const footer = showConnect ? (
    <>
      {inReview ? (
        <button type="button" onClick={() => setNeedConnect(false)} className={ghost}>{t.backToDraft}</button>
      ) : (
        <button type="button" onClick={close} className={ghost}>{t.close}</button>
      )}
    </>
  ) : summary ? (
    <>
      {summary.left > 0 && items.length > 0 ? (
        <button type="button" onClick={() => { setSummary(null); setView("review"); }} className={ghost}>{t.backToDraft}</button>
      ) : (
        <button type="button" onClick={() => { setSummary(null); toPicking(); }} className={ghost}>{t.again}</button>
      )}
      {summary.added > 0 ? (
        <button type="button" onClick={() => void leave(onShowImported)} className={ink}>{t.seeImported}</button>
      ) : (
        <button type="button" onClick={close} className={ink}>{t.close}</button>
      )}
    </>
  ) : inReview ? (
    <>
      <StatefulButton type="button" onClick={() => void run()} state={importing.state} disabled={!items.length} loadingText={t.running} successText={t.ran} className={ink}>
        {status.connected ? t.run(items.length) : t.connectToImport}
      </StatefulButton>
      <button type="button" onClick={backToPosts} disabled={!!progress} className={ghost}>{t.backToPosts}</button>
      {!progress && (
        <span className="ms-auto flex items-center gap-3 max-sm:ms-0">
          {notSaved ? <span className="text-xs font-semibold text-rose-700">{notKept[lang][notSaved]}</span> : savedTick > 0 && <span key={savedTick} className="ig-saved"><Tick size={13} /> {t.draftSaved}</span>}
          <button type="button" onClick={() => setAskDelete(true)} className="pp-link pp-danger">{t.draftDiscard}</button>
        </span>
      )}
    </>
  ) : (
    <>
      <button type="button" onClick={toReview} disabled={!picked || loading} className={ink}>
        {t.toReview(picked)}
        <span aria-hidden className="inline-block rtl:-scale-x-100">→</span>
      </button>
      <button type="button" onClick={close} className={ghost}>{t.close}</button>
      {posts && open.length > 0 && (
        <span className="ms-auto text-sm text-muted max-sm:ms-0">{t.picked(picked, open.length)}</span>
      )}
    </>
  );

  return (
    <DashModal title={t.title} onClose={close} footer={footer} labelId="ig-import-title" closeLabel={t.close} wide className={showConnect ? "im-win" : ""}>
      <div className="space-y-4">
        {showConnect ? (
          <>
            {inReview && <p className="rounded-xl bg-dk-tint px-4 py-3 text-sm font-semibold text-dk-brand-ink">{t.reconnect}</p>}
            {!inReview && draftOffer}
            <ConnectIntro
              lang={lang}
              connect={connect}
              played={introPlayed}
              onHow={() => setHowShown(true)}
              problem={connectProblem && <p role="alert" className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{cc.errors[connectProblem]}</p>}
            />
            {errorLine}
          </>
        ) : (
          <>
            {status.connected && (
              <div className="flex flex-wrap items-center gap-3">
                <span className="ig-acct">
                  <span><InstagramIcon /></span>
                  {t.connectedAs} <bdi dir="ltr">@{status.username ?? ""}</bdi>
                </span>
                <button type="button" onClick={() => void disconnect()} disabled={!!progress} className="text-sm font-semibold text-rose-700 hover:underline disabled:opacity-50">{t.disconnect}</button>
              </div>
            )}
            {errorLine}
            {connectProblem && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{cc.errors[connectProblem]}</p>}
            {summary ? (
              <Done lang={lang} s={summary} onShowHidden={() => void leave(onShowHidden)} />
            ) : inReview ? (
              <>
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold">{t.reviewTitle(items.length)}</h3>
                    <p className="mt-0.5 text-sm text-muted">{t.reviewNote}</p>
                  </div>
                </div>
                {!status.connected && <p className="rounded-xl bg-dk-tint px-4 py-3 text-sm font-semibold text-dk-brand-ink">{t.reconnect}</p>}
                {progress && (
                  <div role="status" className="ig-prog">
                    <p>
                      <span>{t.progress(progress.done, progress.total)}</span>
                      <span dir="ltr" className="tabular-nums text-muted">{Math.round((progress.done / Math.max(1, progress.total)) * 100)}%</span>
                    </p>
                    <div className="ig-bar"><span style={{ width: `${Math.max(4, (progress.done / Math.max(1, progress.total)) * 100)}%` }} /></div>
                  </div>
                )}
                <ul className="ig-grid">
                  {items.map((x, i) => (
                    <ReviewCard
                      key={x.id}
                      lang={lang}
                      item={x}
                      index={i}
                      state={cards[x.id]}
                      busy={!!progress}
                      onOpen={(at) => { setOrigin(at); setEditing(x.id); }}
                      onRemove={() => removeItem(x.id)}
                    />
                  ))}
                </ul>
              </>
            ) : (
              <>
                {draftOffer}
                {loading || posts === null ? (
                  loading && (
                    <div aria-busy="true" className="space-y-3">
                      <p className="text-sm text-muted">{t.loading}</p>
                      <ul className="ig-grid" aria-hidden>
                        {Array.from({ length: 8 }, (_, i) => (
                          <li key={i} className="ig-sk">
                            <Skeleton className="aspect-square w-full !rounded-2xl" />
                            <Skeleton className="h-3.5 w-3/4" />
                            <Skeleton className="h-3 w-1/3" />
                          </li>
                        ))}
                      </ul>
                    </div>
                  )
                ) : posts.length === 0 ? (
                  <EmptyState compact icon="image" hint={t.none} />
                ) : (
                  <>
                    <p className="text-sm text-muted">{t.hiddenNote} <HiddenLink lang={lang} go={() => void leave(onShowHidden)} />{more ? ` ${t.newest(posts.length)}` : ""}</p>
                    {open.length > 0 && (
                      <button type="button" onClick={() => setChosen(allOn ? new Set() : new Set(open.map((p) => p.id)))} className="text-sm font-semibold text-primary hover:underline">
                        {allOn ? t.clear : t.all}
                      </button>
                    )}
                    <ul className="ig-grid">
                      {posts.map((p, i) => {
                        const on = !p.imported && chosen.has(p.id);
                        return (
                          <li key={p.id} className="animate-[fadeIn_0.45s_cubic-bezier(.22,1,.36,1)_both] motion-reduce:animate-none" style={{ animationDelay: `${Math.min(i, 16) * 30}ms` }}>
                            <label className={`ig-post ${on ? "on" : ""} ${p.imported ? "off" : ""}`}>
                              <span className="ig-pic">
                                <PostPic src={p.thumb} />
                                <input type="checkbox" className="sr-only" checked={on} disabled={p.imported} onChange={() => flip(p.id)} aria-label={p.name} />
                                {!p.imported && <span className="ig-tick" aria-hidden><Tick size={14} /></span>}
                                {(p.imported || p.pictures > 1 || p.type === "VIDEO") && (
                                  <span className="ig-chip">{p.imported ? t.imported : p.type === "VIDEO" ? t.video : t.pictures(p.pictures)}</span>
                                )}
                              </span>
                              <span className="ig-meta">
                                <b dir="auto">{p.name}</b>
                                <small>{p.price === null ? t.noPrice : <Jod num={fmt(p.price)} lang={lang} curAs="span" />}</small>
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
          </>
        )}
      </div>
      <ReviewEditor
        lang={lang}
        item={editing ? items.find((x) => x.id === editing) ?? null : null}
        origin={origin}
        onSave={async (it) => {
          updateItems((cur) => cur.map((x) => (x.id === it.id ? it : x)));
          const why = await keepDraft();
          if (why) toast({ key: "ig-draft", tone: "bad", title: notKept[lang][why] });
          return !why;
        }}
        onClose={() => {
          const id = editing;
          setEditing(null);
          /* the keyboard goes back to the card it came from */
          if (id) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-card="${id}"]`)?.focus({ preventScroll: true }));
        }}
      />
      {howShown && (
        <div className={`pp-ov ${howOn ? "on" : ""}`} onMouseDown={(e) => e.target === e.currentTarget && setHowShown(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="ig-how-t" className={`pp-askb relative ${howBig ? "ig-how-big" : "ig-how-win"}`}>
            <p id="ig-how-t">{t.howTitle}</p>
            {/* the owner's recorded how-to in this language, step by step with pause, play, previous and next */}
            <InstagramHowTo lang={lang} big={howBig} setBig={setHowBig} />
            {/* Bastah's support, in words only (owner, 22 Dec 2026) */}
            <a href="/support" className="ig-how-help mx-auto mt-3 flex w-fit items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold text-primary underline-offset-4 hover:underline">
              {t.howContact}
            </a>
            <button type="button" onClick={() => setHowShown(false)} aria-label={t.close} title={t.close} className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full border border-control bg-card text-fg transition hover:bg-page">
              <XIcon />
            </button>
          </div>
        </div>
      )}
      {askDelete && (
        <div className={`pp-ov ${askOn ? "on" : ""}`} onMouseDown={(e) => e.target === e.currentTarget && setAskDelete(false)}>
          <div role="alertdialog" aria-modal="true" aria-labelledby="ig-del-ask" className="pp-askb">
            <p id="ig-del-ask">{t.draftDeleteAsk}</p>
            <div className="pp-acts">
              <button type="button" onClick={() => setAskDelete(false)} className="pp-btn pp-btn--ghost">{t.cancel}</button>
              <button type="button" autoFocus onClick={discardDraft} className="pp-btn pp-dbtn">{t.draftDeleteYes}</button>
            </div>
          </div>
        </div>
      )}
    </DashModal>
  );
}

/** The end of an import: the products landing in a pile, the count rising to what was added, then what was skipped or
    failed and why, and what stays in the draft */
/* «تجدها من ضمن المنتجات المخفية»: the link closes the import and shows the Products page's hidden list */
function HiddenLink({ lang, go }: { lang: Lang; go: () => void }) {
  const t = copy[lang];
  return (
    <>
      {t.afterNote}{" "}
      <button type="button" onClick={go} className="font-semibold text-primary underline underline-offset-2 hover:no-underline">
        {t.afterLink}
      </button>
      .
    </>
  );
}

function Done({ lang, s, onShowHidden }: { lang: Lang; s: Summary; onShowHidden: () => void }) {
  const t = copy[lang];
  const fan = [-9, 7, -3, 11, -6];
  const n = s.landed.length;
  return (
    <div className="ig-end" role="status">
      {s.added > 0 && (
        <div className="ig-pile" aria-hidden>
          {s.landed.map((u, i) => (
            <span key={i} style={{ ["--r" as string]: `${fan[i]}deg`, ["--fx" as string]: `${(i - (n - 1) / 2) * 30}px`, marginLeft: `${-40 + (i - (n - 1) / 2) * 24}px`, zIndex: i, animationDelay: `${i * 110}ms` }}>
              <PostPic src={u} />
            </span>
          ))}
          <span className="ig-ok"><Tick size={16} /></span>
        </div>
      )}
      <span className="ig-big"><CountUp value={s.added} from={0} format={(v) => String(Math.round(v))} /></span>
      <h3>{t.doneHead(s.added)}</h3>
      <p>{t.summary(s)}</p>
      {s.why.map((w) => <p key={w}>{t.why[w]}</p>)}
      {s.stopped && <p className="font-semibold text-rose-700">{errorWords(lang, s.stopped)}</p>}
      {s.left > 0 && <p className="font-semibold text-dk-brand-ink">{t.left(s.left)}</p>}
      {s.added > 0 && <p>{t.hiddenNote} <HiddenLink lang={lang} go={onShowHidden} /></p>}
    </div>
  );
}

/* the first screen's entrance (instagramImport.css .is-playing), once: the post and the empty product slide in, then a
   line is drawn for each part (picture, name, description, price) and the part lands on the product */
function imPlay(root: HTMLElement) {
  if (reducedMotion()) return;
  root.classList.remove("is-playing");
  root.classList.add("is-waiting");
  void root.getBoundingClientRect();
  root.classList.remove("is-waiting");
  root.classList.add("is-playing");
}

/* the numbers the styles read: which part (0 picture, 1 name, 2 description, 3 price) and how far down its word stands */
const part = (k: number, y?: number) => ({ "--k": k, ...(y === undefined ? {} : { "--y": y }) }) as CSSProperties;
const SAMPLE = "/help/instagram-sample-candle.webp";

/** The first screen, before connecting (owner's design, 22 Dec 2026): a post becoming a product, the way to connect,
    the three steps. The picture keeps its places in both languages (post right, product left); its sizes and paths are
    the design's own numbers. `played`: held by the window, so the entrance plays once per opening. */
function ConnectIntro({ lang, connect, played, onHow, problem }: { lang: Lang; connect: ReturnType<typeof connectButton>; played: RefObject<boolean>; onHow: () => void; problem: React.ReactNode }) {
  const t = copy[lang];
  const cc = connectCopy[lang];
  const a = t.art;
  const ar = lang === "ar";
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (played.current || !root.current) return;
    played.current = true;
    imPlay(root.current);
  }, [played]);
  /* where the name's and the price's lines leave the caption: just left of their highlight. English words start at
     the caption's left edge, so both leave from there */
  const nameX = ar ? 509 : 403;
  const priceX = ar ? 506 : 403;
  const button = (
    <>
      <span className="im-logo"><InstagramIcon /></span>
      <span className="im-btn-text">{cc.button}</span>
      <span className="im-arrow">{icons.arrow}</span>
    </>
  );
  return (
    <div ref={root} className="im" dir={ar ? "rtl" : "ltr"} lang={lang}>
      {/* takes the focus when the window opens: on a phone the button is below the picture, and focusing it would open
          the window scrolled past the picture */}
      <h2 className="im-title" tabIndex={-1} data-autofocus>{t.heroTitle}</h2>
      <p className="im-lead">{t.intro}</p>
      <div className="im-row">
        <div className="im-panel">
          <div className="im-dia" aria-hidden="true">
            <div className="im-dia-in">
              <div className="im-side im-from">
                <div className="im-brand"><span className="im-logo"><InstagramIcon /></span>{a.instagram}</div>
                <div className="im-post">
                  <div className="im-post-top"><span className="im-avatar">{icons.user}</span><i /></div>
                  {/* eslint-disable-next-line @next/next/no-img-element -- a fixed small sample picture from public/help */}
                  <img className="im-photo" src={SAMPLE} alt="" />
                  <div className="im-post-icons">{icons.heart}{icons.chat}{icons.telegram}</div>
                  <div className="im-caption">
                    <b className="im-mark" style={part(1)}>{a.post[0]}</b><br />
                    {a.post[1]}<br />
                    {/* English: the whole line is marked, so the price's line leaves its left end without crossing a word */}
                    {ar ? <>{a.priceWord} <b className="im-mark im-mark-price" style={part(3)}>{a.amount}</b></> : <b className="im-mark im-mark-price" style={part(3)}>{a.priceWord} {a.amount}</b>}
                  </div>
                </div>
              </div>
              <div className="im-side im-to">
                {/* eslint-disable-next-line @next/next/no-img-element -- Bastah's own app icon, with its own square and corners */}
                <div className="im-brand"><span className="im-logo"><img src="/brand/bastah-app-icon-lavender.svg" alt="" /></span>{a.bastah}</div>
                <div className="im-product">
                  {/* eslint-disable-next-line @next/next/no-img-element -- the same sample picture */}
                  <div className="im-slot im-slot-photo" style={part(0)}><img className="im-photo" src={SAMPLE} alt="" /></div>
                  <div className="im-slot im-slot-name" style={part(1)}><span>{a.post[0]}</span></div>
                  <div className="im-slot im-slot-text" style={part(2)}><span>{a.post[0]}<br />{a.post[1]}<br />{a.priceWord} {a.amount}</span></div>
                  <div className="im-slot im-slot-price" style={part(3)}><span>{a.amount}</span></div>
                </div>
                <span className="im-word" style={part(0, 127)}>{a.pictures}</span>
                <span className="im-word" style={part(1, 224)}>{a.name}</span>
                <span className="im-word" style={part(2, 286)}>{a.text}</span>
                <span className="im-word" style={part(3, 351)}>{a.price}</span>
              </div>
              <svg className="im-links" viewBox="0 0 620 388">
                <g className="im-link" style={part(0)}><path className="im-line" pathLength="1" d="M384 176 L382 176 C338 176 357 127 307 127" /><circle className="im-dot" cx="384" cy="176" r="4.5" /><path className="im-head" d="M314 121 l-8 6 l8 6" /></g>
                <g className="im-link" style={part(1)}><path className="im-line" pathLength="1" d={`M${nameX} 306.5 L382 306.5 C338 306.5 357 224 307 224`} /><circle className="im-dot" cx={nameX} cy="306.5" r="4.5" /><path className="im-head" d="M314 218 l-8 6 l8 6" /></g>
                <g className="im-link" style={part(2)}><path className="im-line" pathLength="1" d="M394 331.5 L382 331.5 C338 331.5 357 286 307 286" /><circle className="im-dot" cx="394" cy="331.5" r="4.5" /><path className="im-head" d="M314 280 l-8 6 l8 6" /></g>
                <g className="im-link" style={part(3)}><path className="im-line" pathLength="1" d={`M${priceX} 356.5 L382 356.5 C338 356.5 357 351 307 351`} /><circle className="im-dot" cx={priceX} cy="356.5" r="4.5" /><path className="im-head" d="M314 345 l-8 6 l8 6" /></g>
              </svg>
              <svg className="im-down" viewBox="0 0 24 24"><path d="M12 4 V20 M6 14 L12 20 L18 14" /></svg>
            </div>
          </div>
        </div>
        <div className="im-act">
          {/* Meta's own sign-in is the only way to link (owner, 16 Dec 2026: no pasted access token, anywhere): a normal
              link (the server sends him there and back; dk-press: pressed like a button). Guest mode is only the owner's
              preview (deleted before launch), so it shows exactly what a signed-in merchant sees. In the platform tour, or
              signed in while the server has no Meta settings: the button stays, off, with why (instagramConnect.ts
              connectButton) */}
          {connect === "live" ? (
            <a href={CONNECT_PATH} className="im-btn dk-press">{button}</a>
          ) : (
            <button type="button" disabled className="im-btn">{button}</button>
          )}
          <p className="im-demo">{connect === "live" ? cc.note : connect === "tour" ? demoOffText(lang) : t.notReady}</p>
          <button type="button" onClick={onHow} className="im-help">{t.howOpen}</button>
        </div>
      </div>
      {problem}
      <ol className="im-steps">
        {t.steps.map(([b, small], i) => (
          <li key={b} className="im-step"><span className="im-num">{i + 1}</span><div><strong>{b}</strong><p>{small}</p></div></li>
        ))}
      </ol>
    </div>
  );
}

/* Instagram's real logo, unchanged (owner, 16 Dec 2026: Meta lets apps show it to point to Instagram): the white glyph on Instagram's own gradient square. Its colours are Instagram's (a third party's
   logo, like the payment logos), so hex here on purpose; Meta's rules: never recolour or reshape it */
function IgGlyph() {
  const id = useId().replace(/:/g, "");
  return (
    <>
      <defs>
        <radialGradient id={`igg${id}`} cx="0.3" cy="1.07" r="1.5">
          <stop offset="0" stopColor="#fdf497" />
          <stop offset="0.05" stopColor="#fdf497" />
          <stop offset="0.45" stopColor="#fd5949" />
          <stop offset="0.6" stopColor="#d6249f" />
          <stop offset="0.9" stopColor="#285aeb" />
        </radialGradient>
      </defs>
      <rect width="24" height="24" rx="6.5" fill={`url(#igg${id})`} stroke="none" />
      <rect x="5" y="5" width="14" height="14" rx="4.2" fill="none" stroke="#fff" strokeWidth="1.7" />
      <circle cx="12" cy="12" r="3.4" fill="none" stroke="#fff" strokeWidth="1.7" />
      <circle cx="16.1" cy="7.9" r="1" fill="#fff" stroke="none" />
    </>
  );
}
function InstagramIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden className="flex-none" style={{ stroke: "none" }}>
      <IgGlyph />
    </svg>
  );
}
