"use client";

/* «استيراد من إنستغرام» / "Import from Instagram" on the Products page (owner, 15 Dec 2026). The merchant pastes his
   Instagram access token once (business or creator account: an Instagram Login "IGAA…" token or a Unified Login
   "EAA…" one, server/instagram.ts), then sees his newest posts, all picked; then reviews what will be made (owner, 16
   Dec 2026: each picked post as the product it becomes, components/InstagramReview.tsx; pressing one opens it big to
   change its pictures, name, prices, stock, description and categories), and adds them in one go as hidden products:
   the caption's first line the name, the rest the description, a clear price in it the price, the post's pictures the
   pictures (components/instagramCaption.ts, server/instagram.ts), unless he changed them. The review is a draft kept as
   he goes (components/instagramDraft.ts): he can close the pop-up or leave the page and come back to «أكمل المسودة».
   Posts made into products before are marked and left out. The import goes a few posts per call (IMPORT_BATCH) with
   each post shown becoming a product, and ends with what was added, skipped and failed (the failed ones stay in the
   draft).

   The token goes to the server only (app/api/instagram), never back: the page shows only «مربوط بـ @username» and a way
   to disconnect. Diwan can switch the whole import off (platform setting instagram_import): the button is then gone.
   In the platform tour the button and its pop-up show, but nothing is linked, imported or kept («tour» message).

   Without an account ("Continue without an account", components/guest.ts; owner, 16 Dec 2026): the token is kept only
   in this page's memory (guestLink, gone on reload) and sent with each call to app/api/instagram/guest, which keeps
   nothing; the import gives the products back with their pictures, and they are shrunk and kept in this browser like
   every guest product (keepGuestProducts), hidden, with his changes from the review; the posts imported are remembered
   here (GUEST_IMPORTED) so none is imported twice. His draft stays in this browser, so after a reload he pastes the
   token again and goes on. Removed together with guest mode before launch (docs/ON-LAUNCH.md).

   Motion (owner, 16 Dec 2026: "the design seems static and dry"): components/instagramImport.css, the app's own
   fadeIn, the stateful save button, the scan line of a picture on its way (products.css); all of it still for reduced
   motion. */

import "./instagramImport.css";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { DashModal } from "./DashModal";
import { StatefulButton, useSaveState } from "./StatefulButton";
import { onServer } from "./merchantApi";
import { demoActive } from "./demoSandbox";
import { isGuest } from "./guest";
import { readPhoto } from "./designer/image";
import { dataUrlBlob } from "./media";
import { nextProductId } from "./productIds";
import { cleanProduct, parseList } from "./records";
import { accountHeader, pullOnlineKeys, takeServerCopy } from "./serverSync";
import { noteNoConnection } from "./connection";
import { timeoutSignal } from "./timeoutSignal";
import { merchantMoney } from "./moneyText";
import { productsCopy } from "./productsContent";
import { Skeleton } from "./Skeleton";
import { CountUp } from "./ShipSpeed";
import { editedFields, IMPORTED_QUANTITY, type ImportEdit } from "./instagramEdits";
import { DRAFT_KEY, editOf, itemOf, readDraft, withFreshPost, writeDraft, type DraftItem, type Post } from "./instagramDraft";
import { PostPic, ReviewCard, ReviewEditor, Tick } from "./InstagramReview";
import { CONNECT_PATH, connectCopy, connectReturn, type ConnectReturn } from "./instagramConnect";
import type { Lang } from "./content";
import { checkProductStep } from "./setup";
import { EmptyState } from "./dash/EmptyState";

/* the posts sent in one import call: small enough that a call ends well within a minute, pictures and all */
const IMPORT_BATCH = 5;
/* a call to Instagram through Bastah (the list pages through up to a thousand posts, an import call fetches pictures:
   the server stops fetching after 60 s, server/instagram.ts IMPORT_FETCH_BUDGET, so it answers within this) */
const WAIT = 90_000;
/* how long a card that became a product shows its tick before it flies up and leaves the review */
const FLY_MS = 650;

/* login: "Connect with Instagram" (Meta's sign-in) can be offered: the server has its Meta settings
   (components/instagramConnect.ts) */
type Status = { on: boolean; maxPosts: number; connected: boolean; username?: string; login?: boolean };
type Fail = "pictures" | "full" | "gone" | "too-big";
type Summary = { added: number; skipped: number; failed: number; why: Fail[]; stopped: string | null; left: number; landed: string[] };

/* Arabic counts: «منشور واحد», «منشوران», «3 منشورات», «11 منشورًا» */
const arPostsAcc = (n: number) => (n === 1 ? "منشور واحد" : n === 2 ? "منشورين" : n >= 3 && n <= 10 ? `${n} منشورات` : `${n} منشورًا`);
/* «منتج واحد», «منتجان» (after «مراجعة» / «استيراد»: «منتجين»), «3 منتجات», «11 منتجًا» */
const arProducts = (n: number) => (n === 1 ? "منتج واحد" : n === 2 ? "منتجان" : n >= 3 && n <= 10 ? `${n} منتجات` : `${n} منتجًا`);
const arProductsGen = (n: number) => (n === 2 ? "منتجين" : arProducts(n));
const enProducts = (n: number) => (n === 1 ? "1 product" : `${n} products`);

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
    loginStep: "سجّل الدخول عبر ميتا واختر حسابك.",
    /* without an account only (guest mode): the pasted token */
    notReady: "ربط إنستغرام غير متاح الآن. حاول لاحقًا.",
    tokenLabel: "رمز الوصول (Access token)",
    tokenPh: "الصق الرمز هنا",
    /* «ماعرفت كيف؟»: the how-to video (switching to a business account and linking), then a way to ask us (owner, 16 Dec 2026) */
    howOpen: "ماعرفت كيف؟",
    howTitle: "كيف تحوّل حسابك إلى حساب تجاري",
    howContact: "تواصل معنا لو لسا ماعرفت",
    helpTitle: "كيف أحصل على الرمز؟",
    help: "يعمل مع حساب إنستغرام تجاري أو حساب صانع محتوى. للحصول على الرمز: افتح developers.facebook.com وأنشئ تطبيقًا بحالة الاستخدام «Manage messaging & content on Instagram»، ثم في إعداد الـAPI أضف حساب إنستغرام واضغط «Generate token». انسخ الرمز والصقه هنا.",
    connect: "ربط الحساب",
    connecting: "جارٍ الربط",
    connected: "تم الربط",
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
    pictures: (n: number) => (n === 2 ? "صورتان" : n <= 10 ? `${n} صور` : `${n} صورة`),
    video: "فيديو",
    toReview: (n: number) => (n === 0 ? "مراجعة" : `مراجعة ${arProductsGen(n)}`),
    reviewTitle: (n: number) => `${arProducts(n)} للاستيراد`,
    reviewNote: "ستُنشأ هذه المنتجات مخفية عن متجرك. اضغط أي منتج لتعدّل صوره واسمه وسعره وكميته ووصفه وتصنيفه.",
    backToPosts: "رجوع إلى المنشورات",
    draftTitle: (n: number) => `أكمل المسودة — ${arProducts(n)}`,
    draftSub: "تعديلاتك محفوظة، تابع من حيث توقفت.",
    draftContinue: "متابعة",
    draftDiscard: "حذف المسودة",
    /* asked first (owner, 16 Dec 2026) */
    draftDeleteAsk: "حذف المسودة؟ ستُحذف كل المنتجات وتعديلاتك فيها، ولا يمكن التراجع.",
    draftDeleteYes: "حذف",
    cancel: "إلغاء",
    draftSaved: "حُفظت المسودة",
    draftFull: "تعذّر حفظ المسودة: مساحة التخزين في المتصفح ممتلئة.",
    reconnect: "اربط حسابك مجددًا لتستورد مسودتك.",
    connectToImport: "اربط الحساب للاستيراد",
    run: (n: number) => (n === 0 ? "استيراد" : `استيراد ${arProductsGen(n)}`),
    running: "جارٍ الاستيراد",
    ran: "تم الاستيراد",
    progress: (d: number, n: number) => `جارٍ الاستيراد: ${d} من ${n}`,
    doneHead: (n: number) => (n === 0 ? "لم يُضف أي منتج" : n === 1 ? "أُضيف منتج واحد إلى منتجاتك" : n === 2 ? "أُضيف منتجان إلى منتجاتك" : n <= 10 ? `أُضيفت ${n} منتجات إلى منتجاتك` : `أُضيف ${n} منتجًا إلى منتجاتك`),
    summary: (s: Summary) => `أُضيف ${s.added}، وتُخطّي ${s.skipped} (مستورد سابقًا)، وفشل ${s.failed}`,
    left: (n: number) => (n === 1 ? "بقي منتج واحد في المسودة لتحاول استيراده مجددًا." : n === 2 ? "بقي منتجان في المسودة لتحاول استيرادهما مجددًا." : n <= 10 ? `بقيت ${n} منتجات في المسودة لتحاول استيرادها مجددًا.` : `بقي ${n} منتجًا في المسودة لتحاول استيرادها مجددًا.`),
    why: {
      pictures: "تعذّر تنزيل صور بعض المنشورات.",
      full: "امتلأت مساحة الصور في متجرك.",
      gone: "بعض المنشورات لم تعد موجودة على إنستغرام.",
      "too-big": "قائمة منتجاتك كبيرة جدًا لإضافة المزيد.",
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
      invalid: "هذا لا يبدو رمز وصول. انسخ الرمز كاملًا والصقه مرة أخرى.",
      token: "لم يقبل إنستغرام هذا الرمز. ربما انتهت صلاحيته، أو أن الحساب ليس تجاريًا ولا حساب صانع محتوى. احصل على رمز جديد والصقه.",
      expired: "لم يعد إنستغرام يقبل الرمز المحفوظ، ربما انتهت صلاحيته. احصل على رمز جديد والصقه.",
      limit: "يطلب إنستغرام الانتظار قليلًا. حاول مجددًا بعد بضع دقائق.",
      down: "تعذّر الوصول إلى إنستغرام. حاول مجددًا بعد قليل.",
      "slow-down": "محاولات كثيرة. انتظر بضع دقائق ثم حاول مجددًا.",
      offline: "تعذّر الاتصال. تحقّق من الإنترنت وحاول مجددًا.",
      tour: "هذه تجربة المنصة، فلا يُربط حساب ولا يُستورد شيء. أنشئ حسابك لتستورد منشوراتك.",
      guest: "لا يُحفظ شيء في هذا العرض. سجّل الدخول لتستورد منشوراتك.",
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
    loginStep: "Sign in with Meta and choose your account.",
    notReady: "Connecting Instagram isn't available right now. Try again later.",
    tokenLabel: "Access token",
    tokenPh: "Paste the token here",
    howOpen: "Not sure how?",
    howTitle: "How to switch to a business account",
    howContact: "Contact us if you're still stuck",
    helpTitle: "How do I get the token?",
    help: "Works with an Instagram business or creator account. To get the token: open developers.facebook.com and create an app with the use case \"Manage messaging & content on Instagram\", then in its API setup add your Instagram account and press \"Generate token\". Copy the token and paste it here.",
    connect: "Connect",
    connecting: "Connecting",
    connected: "Connected",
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
    draftTitle: (n: number) => `Continue your draft — ${enProducts(n)}`,
    draftSub: "Your changes are saved. Pick up where you left off.",
    draftContinue: "Continue",
    draftDiscard: "Delete draft",
    draftDeleteAsk: "Delete the draft? All its products and your edits in it go, and this can't be undone.",
    draftDeleteYes: "Delete",
    cancel: "Cancel",
    draftSaved: "Draft saved",
    draftFull: "The draft couldn't be saved: this browser's storage is full.",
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
      gone: "Some posts are no longer on Instagram.",
      "too-big": "Your product list is too big to add more.",
    } as Record<Fail, string>,
    afterNote: "You'll find them in",
    seeImported: "See imported products",
    afterLink: "Hidden products",
    again: "Import more posts",
    backToDraft: "Back to the draft",
    retry: "Try again",
    errors: {
      invalid: "That doesn't look like an access token. Copy the whole token and paste it again.",
      token: "Instagram didn't accept this token. It may have expired, or the account isn't a business or creator account. Get a new token and paste it.",
      expired: "Instagram no longer accepts the saved token; it may have expired. Get a new token and paste it.",
      limit: "Instagram asks to wait a little. Try again in a few minutes.",
      down: "Instagram couldn't be reached. Try again in a moment.",
      "slow-down": "Too many tries. Wait a few minutes and try again.",
      offline: "Couldn't connect. Check your internet and try again.",
      tour: "This is the platform tour, so no account is linked and nothing is imported. Create your account to import your posts.",
      guest: "Nothing is saved in this view. Sign in to import your posts.",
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
/* ---------------- without an account ---------------- */

/* "continue without an account", not the tour: the import works with a token kept on this page only */
const guestMode = () => !onServer() && !demoActive() && isGuest();
/* the guest's token and the account it reads, in this page's memory only (never saved: a reload forgets it) */
let guestLink: { token: string; username: string } | null = null;
const guestCall = (body: Record<string, unknown>) => call("/api/instagram/guest", "POST", body);
/* the posts a guest imported, in this browser (not a "seen-" key: never sent anywhere) */
const GUEST_IMPORTED = "bastah-ig-guest-imported";
const PRODUCTS = "seen-products";
type GuestProduct = { post: string; name: string; description: string; price: number | null; pictures: string[] };

/** The posts imported in this browser: the ones remembered, and any product that came from a post */
function guestImported(): Set<string> {
  const out = new Set<string>();
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(GUEST_IMPORTED) ?? "[]");
    if (Array.isArray(saved)) saved.forEach((x) => typeof x === "string" && out.add(x));
    for (const p of parseList(localStorage.getItem(PRODUCTS), cleanProduct)) if (p.instagram) out.add(p.instagram);
  } catch {
    /* storage blocked: none */
  }
  return out;
}

/** A guest's imported products, kept in this browser as every guest product is: each picture shrunk as a photo he picks
    (Products.tsx onePhoto: readPhoto), the product hidden, newest post first, in front of his products, with his changes
    from the review (`edits`: the same fields the server gives a signed-in merchant's, components/instagramEdits.ts; the
    pictures came back already as he ordered them). */
async function keepGuestProducts(list: GuestProduct[], created: (id: string) => number, edits: Map<string, ImportEdit>): Promise<{ added: string[]; skipped: string[]; failed: { id: string; why: Fail }[] }> {
  const r = { added: [] as string[], skipped: [] as string[], failed: [] as { id: string; why: Fail }[] };
  const ready: { g: GuestProduct; images: string[] }[] = [];
  for (const g of list) {
    const images: string[] = [];
    for (const url of g.pictures.slice(0, 6)) {
      const blob = dataUrlBlob(url);
      const small = blob && (await readPhoto(new File([blob], "instagram", { type: blob.type }), 900).catch(() => null));
      if (small) images.push(small);
    }
    if (images.length) ready.push({ g, images });
    else r.failed.push({ id: g.post, why: "pictures" });
  }
  if (!ready.length) return r;
  const done = guestImported();
  const items = parseList(localStorage.getItem(PRODUCTS), cleanProduct);
  const fresh = ready.filter((x) => {
    if (!done.has(x.g.post)) return true;
    r.skipped.push(x.g.post);
    return false;
  });
  const made = fresh.flatMap(({ g, images }) => {
    const e = edits.get(g.post);
    const p = cleanProduct({
      id: nextProductId(items),
      images,
      name: g.name,
      price: g.price,
      sale: null,
      cost: null,
      categories: [],
      brand: "",
      description: g.description,
      notes: "",
      badge: "",
      quantity: IMPORTED_QUANTITY,
      unlimited: false,
      hidden: true,
      featured: false,
      shipping: true,
      lowAt: 3,
      restockMin: 15,
      restockPct: 100,
      lowBy: "whatsapp",
      restockBy: "email",
      created: created(g.post),
      instagram: g.post,
      ...(e ? editedFields(e, g.name) : {}),
    });
    if (p) items.unshift(p);
    return p ? [{ post: g.post, p }] : [];
  });
  try {
    localStorage.setItem(PRODUCTS, JSON.stringify(items));
    localStorage.setItem(GUEST_IMPORTED, JSON.stringify([...done, ...made.map((m) => m.post)]));
    /* an imported product is his own: it finishes the setup's product step (setup.ts) */
    checkProductStep();
    r.added.push(...made.map((m) => m.post));
  } catch {
    /* the browser's storage is full */
    r.failed.push(...made.map((m) => ({ id: m.post, why: "full" as const })));
  }
  return r;
}

const problemOf = (r: { data: Record<string, any> } | null) => (r === null ? "offline" : typeof r.data.result === "string" ? r.data.result : "other");
const wait = (ms: number) => new Promise((go) => setTimeout(go, ms));
const reducedMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
/* a list of posts as the server gave it, each checked to have the fields the page reads */
const postsOf = (data: Record<string, any>): Post[] =>
  (data.posts as Post[]).map((p) => ({ ...p, urls: Array.isArray(p.urls) ? p.urls.filter((u) => typeof u === "string") : [], description: typeof p.description === "string" ? p.description : "" }));

/** The Products page's button and its pop-up. `onImported`: the page reads its products again (they are on this
    browser by then). */
export function InstagramImport({ lang, onImported, onShowHidden, onShowImported }: { lang: Lang; onImported: () => void; onShowHidden: () => void; onShowImported: () => void }) {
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
    /* without an account: Diwan's switch from the guest route, and the token this page holds (if any) */
    if (guestMode()) {
      void call("/api/instagram/guest", "GET").then((r) => {
        if (live && r?.status === 200 && r.data.result === "ok") setStatus({ on: r.data.on === true, maxPosts: Number(r.data.maxPosts) || 0, connected: !!guestLink, username: guestLink?.username });
      });
      return () => {
        live = false;
      };
    }
    void call("/api/instagram", "GET").then((r) => {
      if (live && r?.status === 200 && r.data.result === "ok") setStatus({ on: r.data.on === true, maxPosts: Number(r.data.maxPosts) || 0, connected: r.data.connected === true, username: typeof r.data.username === "string" ? r.data.username : undefined, login: r.data.login === true });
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
      {open && <ImportBox lang={lang} status={status} setStatus={setStatus} back={back} onClose={() => { setOpen(false); setBack(null); }} onImported={onImported} onShowHidden={() => { setOpen(false); setBack(null); onShowHidden(); }} onShowImported={() => { setOpen(false); setBack(null); onShowImported(); }} />}
    </>
  );
}

function ImportBox({ lang, status, setStatus, back, onClose, onImported, onShowHidden, onShowImported }: { lang: Lang; status: Status; setStatus: (s: Status) => void; back: ConnectReturn | null; onClose: () => void; onImported: () => void; onShowHidden: () => void; onShowImported: () => void }) {
  const t = copy[lang];
  const cc = connectCopy[lang];
  /* Meta's sign-in came back without connecting: why (connected: the posts just load) */
  const [connectProblem, setConnectProblem] = useState<Exclude<ConnectReturn, "connected"> | null>(back && back !== "connected" ? back : null);
  /* "Connect with Instagram" first, the pasted token under "Advanced" (signed in, and the server has Meta's settings);
     without an account or in the tour the pasted token as before */
  const oauth = !!status.login && onServer();
  const pc = productsCopy[lang];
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

  /* ---- the review and its draft ---- */
  /* the tour keeps no draft (nothing of it is the merchant's) */
  const keepsDraft = onServer() || guestMode();
  const [items, setItems] = useState<DraftItem[]>(() => (keepsDraft ? readDraft(DRAFT_KEY) : []));
  const itemsNow = useRef(items);
  const [view, setView] = useState<"pick" | "review">("pick");
  /* in the review without a connection (a guest after a reload, a token that stopped working): connecting first */
  const [needConnect, setNeedConnect] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [origin, setOrigin] = useState<{ x: number; y: number } | null>(null);
  /* each card while importing: waiting, on its way, done, failed */
  const [cards, setCards] = useState<Record<string, "wait" | "work" | "done" | "fail">>({});
  /* "Draft saved" shows again after each change (its key replays the motion) */
  const [savedTick, setSavedTick] = useState(0);
  const [storageFull, setStorageFull] = useState(false);

  /** The review changed: shown, and kept as the draft at once (false: the browser's storage refused it) */
  const updateItems = (fn: (cur: DraftItem[]) => DraftItem[], quiet = false): boolean => {
    const next = fn(itemsNow.current);
    if (next === itemsNow.current) return true;
    itemsNow.current = next;
    setItems(next);
    if (!keepsDraft) return true;
    const ok = writeDraft(DRAFT_KEY, next);
    setStorageFull(!ok);
    if (ok && !quiet && next.length) setSavedTick((n) => n + 1);
    return ok;
  };

  /* a list of posts as the server gave it: shown; the draft takes their fresh picture addresses and drops the posts
     made into products meanwhile; picked are the draft's posts, or (no draft) every post not imported before */
  const showPosts = (list: Post[], moreToo: boolean) => {
    const done = guestMode() ? guestImported() : null;
    const shown = list.map((p) => (done?.has(p.id) ? { ...p, imported: true } : p));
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
    setLoading(true);
    setProblem(null);
    const guest = guestMode();
    if (guest && !guestLink) {
      setLoading(false);
      return setStatus({ ...status, connected: false, username: undefined });
    }
    const r = guest ? await guestCall({ step: "posts", token: guestLink!.token, lang }) : await call(`/api/instagram/posts?lang=${lang}`, "GET");
    setLoading(false);
    if (r?.status === 200 && Array.isArray(r.data.posts)) return showPosts(postsOf(r.data), r.data.more === true);
    const why = problemOf(r);
    /* the saved token stopped working (expired or taken back): he pastes a new one */
    if (why === "token" || why === "not-connected") {
      if (guest) guestLink = null;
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
    setConnectProblem(null);
    if (!onServer() && !guestMode()) return setProblem(demoActive() ? "tour" : "guest");
    if (guestMode()) {
      /* without an account: the token is checked by reading his posts, and kept on this page only */
      connecting.start();
      const t0 = token.trim();
      const r = await guestCall({ step: "posts", token: t0, lang });
      const ok = r?.status === 200 && r.data.result === "ok" && Array.isArray(r.data.posts);
      connecting.finish(ok);
      if (!ok) return setProblem(problemOf(r));
      guestLink = { token: t0, username: String(r!.data.username ?? "") };
      setToken("");
      showPosts(postsOf(r!.data), r!.data.more === true);
      setNeedConnect(false);
      setStatus({ ...status, connected: true, username: guestLink.username });
      return;
    }
    connecting.start();
    const r = await call("/api/instagram", "PUT", { token: token.trim() });
    const ok = r?.status === 200 && r.data.result === "ok";
    connecting.finish(ok);
    if (!ok) return setProblem(problemOf(r));
    setToken("");
    setPosts(null);
    setNeedConnect(false);
    setStatus({ ...status, connected: true, username: String(r!.data.username ?? "") });
  };

  const disconnect = async () => {
    setProblem(null);
    if (guestMode()) {
      guestLink = null;
      setPosts(null);
      setSummary(null);
      return setStatus({ ...status, connected: false, username: undefined });
    }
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
    setView("pick");
  };
  /* «ماعرفت كيف؟»: the how-to video over the import window */
  const [howShown, setHowShown] = useState(false);
  const [howOn, setHowOn] = useState(false);
  useEffect(() => {
    if (!howShown) return setHowOn(false);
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
    updateItems(() => [], true);
    setChosen(new Set(open.map((p) => p.id)));
    setView("pick");
  };
  const removeItem = (id: string) => {
    updateItems((cur) => cur.filter((x) => x.id !== id));
    setChosen((cur) => {
      const next = new Set(cur);
      next.delete(id);
      return next;
    });
    if (itemsNow.current.length === 0) setView("pick");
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
    const guest = guestMode();
    const fly = reducedMotion() ? 0 : FLY_MS;
    setCards(Object.fromEntries(ids.map((id) => [id, "wait" as const])));
    setProgress({ done: 0, total: ids.length });
    for (let i = 0; i < ids.length; i += IMPORT_BATCH) {
      const batch = ids.slice(i, i + IMPORT_BATCH);
      const edits = new Map(batch.map((id) => [id, editOf(byId.get(id)!)]));
      setCards((cur) => ({ ...cur, ...Object.fromEntries(batch.map((id) => [id, "work" as const])) }));
      let r: Awaited<ReturnType<typeof call>> = null;
      for (let tries = 0; tries < 4; tries++) {
        r = guest
          ? guestLink
            ? await guestCall({ step: "import", token: guestLink.token, ids: batch, lang, pick: Object.fromEntries(batch.map((id) => [id, edits.get(id)!.pictures])) })
            : { status: 400, data: { result: "token" } }
          : await call("/api/instagram/import", "POST", { ids: batch, lang, start, ranks: Object.fromEntries(batch.map((id) => [id, rank.get(id) ?? 0])), edits: Object.fromEntries(edits) });
        if (r && r.status === 429 && (r.data.result === "busy" || r.data.result === "slow-down" || r.data.result === "limit")) {
          await wait(5_000 * (tries + 1));
          continue;
        }
        break;
      }
      /* without an account: the products came back, and are kept in this browser with his changes */
      if (guest && r?.status === 200 && r.data.result === "ok") {
        const kept = await keepGuestProducts(Array.isArray(r.data.products) ? (r.data.products as GuestProduct[]) : [], (id) => start - (rank.get(id) ?? 0), edits);
        r = { status: 200, data: { result: "ok", added: kept.added, skipped: kept.skipped, failed: [...((r.data.failed ?? []) as { id: string; why: Fail }[]), ...kept.failed] } };
      }
      if (r?.status === 200 && r.data.result === "ok") {
        const added = (r.data.added ?? []) as string[];
        const skipped = (r.data.skipped ?? []) as string[];
        const failed = (r.data.failed ?? []) as { id: string; why: Fail }[];
        s.added += added.length;
        s.skipped += skipped.length;
        s.failed += failed.length;
        for (const f of failed) if (!s.why.includes(f.why)) s.why.push(f.why);
        for (const id of added) {
          const x = byId.get(id);
          if (x && s.landed.length < 5) s.landed.push(x.urls[x.order[0]] ?? "");
        }
        const gone = [...added, ...skipped];
        gone.forEach((id) => done.add(id));
        setCards((cur) => ({ ...cur, ...Object.fromEntries(gone.map((id) => [id, "done" as const])), ...Object.fromEntries(failed.map((f) => [f.id, "fail" as const])) }));
        /* the products made leave the draft once their card has flown */
        setTimeout(() => updateItems((cur) => cur.filter((x) => !gone.includes(x.id)), true), fly);
      } else {
        const why = problemOf(r);
        /* Instagram no longer takes the token, or Diwan switched the import off: the rest can't go either */
        s.failed += ids.length - i;
        s.stopped = why === "token" ? "expired" : why;
        if (guest && why === "token") guestLink = null;
        setCards((cur) => ({ ...cur, ...Object.fromEntries(ids.slice(i).map((id) => [id, "fail" as const])) }));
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
    if (guest) {
      if (s.added) onImported();
    } else if (s.added || s.stopped === "offline") {
      /* the new products onto this browser: fetched as the server has them (a browser with no products yet takes the
         server's copy), then the page reads them */
      await pullOnlineKeys();
      if (localStorage.getItem("seen-products") === null) await takeServerCopy("seen-products");
      onImported();
    }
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

  const close = () => {
    if (howShown) return setHowShown(false);
    if (askDelete) return setAskDelete(false);
    if (editing) return setEditing(null);
    if (!busy.current) onClose();
  };
  const fmt = merchantMoney;
  const cur = pc.currency;
  const picked = open.filter((p) => chosen.has(p.id)).length;
  const errorLine = problem && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{t.errors[problem] ?? t.errors.other}</p>;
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

  const connectButton = (
    <StatefulButton type="button" onClick={() => void connect()} state={connecting.state} disabled={!token.trim()} loadingText={t.connecting} successText={t.connected} className={oauth ? ghost : ink}>
      {t.connect}
    </StatefulButton>
  );
  const tokenBox = (
    <div>
      <label htmlFor="ig-token" className="mb-1 block text-sm font-semibold">{t.tokenLabel}</label>
      <input
        id="ig-token"
        data-autofocus={oauth ? undefined : true}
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
        className="h-11 w-full rounded-xl border border-control bg-card px-4 text-sm outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/25"
      />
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
        <button type="button" onClick={() => { setSummary(null); setView("pick"); }} className={ghost}>{t.again}</button>
      )}
      {summary.added > 0 ? (
        <button type="button" onClick={onShowImported} className={ink}>{t.seeImported}</button>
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
          {storageFull ? <span className="text-xs font-semibold text-rose-700">{t.draftFull}</span> : savedTick > 0 && <span key={savedTick} className="ig-saved"><Tick size={13} /> {t.draftSaved}</span>}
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
    <DashModal title={t.title} onClose={close} footer={footer} labelId="ig-import-title" closeLabel={t.close} wide>
      <div className="space-y-4">
        {showConnect ? (
          <>
            {inReview && <p className="rounded-xl bg-dk-tint px-4 py-3 text-sm font-semibold text-dk-brand-ink">{t.reconnect}</p>}
            {!inReview && draftOffer}
            {/* a friendly start: what happens, in three steps, then the token */}
            <div className="ig-hero">
              <ConnectArt />
              <h3>{t.heroTitle}</h3>
              <p>{t.intro}</p>
              {/* Meta's own sign-in is the only way to link (owner, 16 Dec 2026: no pasted access token, anywhere): a normal
                  link (the server sends him there and back). Guest mode is only the owner's preview (deleted before launch),
                  so it shows exactly what a signed-in merchant sees. Signed in but the server has no Meta settings: the
                  button stays, off, with why */}
              {oauth || !onServer() ? (
                <>
                  <a href={CONNECT_PATH} data-autofocus className="ig-cta big mt-2">
                    <InstagramIcon />
                    {cc.button}
                  </a>
                  <p className="text-xs">{cc.note}</p>
                </>
              ) : (
                <>
                  <span aria-disabled="true" className="ig-cta big mt-2 cursor-not-allowed opacity-50">
                    <InstagramIcon />
                    {cc.button}
                  </span>
                  <p className="text-xs">{t.notReady}</p>
                </>
              )}
              <button type="button" onClick={() => setHowShown(true)} className="mt-1 text-sm font-semibold text-primary underline underline-offset-2 hover:no-underline">
                {t.howOpen}
              </button>
            </div>
            {connectProblem && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{cc.errors[connectProblem]}</p>}
            <ol className="ig-steps">
              {t.steps.map(([b, small], i) => (
                <li key={b} style={{ animationDelay: `${120 + i * 90}ms` }}>
                  <b>{b}</b>
                  <small>{small}</small>
                </li>
              ))}
            </ol>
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
              <Done lang={lang} s={summary} onShowHidden={onShowHidden} />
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
                    <p className="text-sm text-muted">{t.hiddenNote} <HiddenLink lang={lang} go={onShowHidden} />{more ? ` ${t.newest(posts.length)}` : ""}</p>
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
                                <small>{p.price === null ? t.noPrice : <span dir="ltr">{fmt(p.price)} {cur}</span>}</small>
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
        onSave={(it) => updateItems((cur) => cur.map((x) => (x.id === it.id ? it : x)))}
        onClose={() => {
          const id = editing;
          setEditing(null);
          /* the keyboard goes back to the card it came from */
          if (id) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-card="${id}"]`)?.focus({ preventScroll: true }));
        }}
      />
      {howShown && (
        <div className={`pp-ov ${howOn ? "on" : ""}`} onMouseDown={(e) => e.target === e.currentTarget && setHowShown(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="ig-how-t" className="pp-askb !max-w-[440px]">
            <p id="ig-how-t">{t.howTitle}</p>
            {/* the owner's recorded how-to (Downloads/Dukkan-QA/instagram-switch-video), as a looping picture in this language */}
            {/* eslint-disable-next-line @next/next/no-img-element -- a fixed animated how-to from public/help */}
            <img src={`/help/instagram-business-${lang}.webp`} alt="" className="mx-auto mt-3 block max-h-[62vh] w-auto rounded-2xl" />
            <div className="pp-acts">
              <button type="button" onClick={() => setHowShown(false)} className="pp-btn pp-btn--ghost">{t.close}</button>
              <a href="/support" className="pp-btn pp-btn--ink">{t.howContact}</a>
            </div>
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
      {s.stopped && <p className="font-semibold text-rose-700">{t.errors[s.stopped] ?? t.errors.other}</p>}
      {s.left > 0 && <p className="font-semibold text-dk-brand-ink">{t.left(s.left)}</p>}
      {s.added > 0 && <p>{t.hiddenNote} <HiddenLink lang={lang} go={onShowHidden} /></p>}
    </div>
  );
}

/* the connect step's picture, in the icon rule's two tones (Dark line, Lavender tint): a post becoming a product */
function ConnectArt() {
  return (
    <svg className="ig-art" viewBox="0 0 300 110" aria-hidden>
      {/* Instagram's real logo, unchanged (owner, 16 Dec 2026): Meta lets apps show it to point to Instagram, in its own
          gradient, never recoloured, never bigger than Bastah's */}
      <g className="bob">
        <svg x="30" y="18" width="74" height="74" viewBox="0 0 24 24">
          <IgGlyph />
        </svg>
      </g>
      <path className="dash" d="M120 55 H176" />
      <path className="ln" d="M170 47 L179 55 L170 63" />
      <g className="bob2">
        <path className="tn" d="M236 20 L268 36 L268 74 L236 90 L204 74 L204 36 Z" />
        <path className="ln" d="M236 20 L268 36 L268 74 L236 90 L204 74 L204 36 Z M204 36 L236 52 L268 36 M236 52 V90 M220 28 L252 44" />
      </g>
      <path className="ln" d="M284 14 v10 M279 19 h10" />
      <path className="ln" d="M190 90 v7 M186.5 93.5 h7" />
    </svg>
  );
}

/* Instagram's real logo: the white glyph on Instagram's own gradient square. Its colours are Instagram's (a third party's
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
