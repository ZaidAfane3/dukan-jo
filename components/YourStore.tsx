"use client";

import { useEffect, useRef, useState } from "react";
import type { Lang } from "./content";
import { Nav } from "./Nav";
import { usePageTitle } from "./pageTitle";
import { isNewSlug, latinName, reservedForNew, slugDropped, slugDroppedText, SLUG_RULE, typedSlug } from "./safe";
import { Footer } from "./Sections";
import { STORE_PREFIX } from "./siteAddress";
import type { Bi } from "./siteContent";
import { useSite } from "./useSiteContent";
import "./home.css";

/* The page at the example store address (app/your-store). "your-store" is the address Dukkan shows in every example
   (the landing page, the FAQ, onboarding, the Store link page), and no store may ever take it (components/safe.ts), so
   whoever types it in finds this page instead of "store not found": a big address bar that types out made-up stores,
   a small storefront for each, and a box that checks a name of the visitor's own against the same answer onboarding
   gets (GET /api/shop/slug), without keeping or holding anything. */

/* Made-up stores, drawn with the demo stores' photos (public/demo). The first is the example address itself. */
type Example = { slug: string; name: Bi; tag: Bi; accent: string; hero: string; products: { src: string; name: Bi; price: number }[] };
const EXAMPLES: Example[] = [
  { slug: "your-store", name: { en: "Your store", ar: "متجرك" }, tag: { en: "", ar: "" }, accent: "#b85c17", hero: "", products: [] },
  {
    slug: "oud-alsharq",
    name: { en: "Oud Al Sharq", ar: "عود الشرق" },
    tag: { en: "Eastern scents that last all day", ar: "عطور شرقية تدوم طوال اليوم" },
    accent: "#7a4a22",
    hero: "/demo/perfume/p11.jpg",
    products: [
      { src: "/demo/perfume/p10.jpg", name: { en: "Rose water", ar: "ماء الورد" }, price: 32 },
      { src: "/demo/perfume/p7.jpg", name: { en: "Night amber", ar: "عنبر الليل" }, price: 45 },
      { src: "/demo/perfume/p2.jpg", name: { en: "White musk", ar: "مسك أبيض" }, price: 28 },
    ],
  },
  {
    slug: "layla-boutique",
    name: { en: "Layla Boutique", ar: "بوتيك ليلى" },
    tag: { en: "Everyday wear, made elegant", ar: "أزياء يومية بلمسة أنيقة" },
    accent: "#9b3b57",
    hero: "/demo/mada/hero.jpg",
    products: [
      { src: "/demo/mada/new-1.jpg", name: { en: "Linen blazer", ar: "بليزر كتان" }, price: 54 },
      { src: "/demo/mada/new-3.jpg", name: { en: "Summer set", ar: "طقم صيفي" }, price: 39 },
      { src: "/demo/mada/cat-bags.jpg", name: { en: "Handbag", ar: "حقيبة يد" }, price: 48 },
    ],
  },
  {
    slug: "cap-corner",
    name: { en: "Cap Corner", ar: "ركن القبعات" },
    tag: { en: "A cap for every mood", ar: "قبعة لكل مزاج" },
    accent: "#1f6e4f",
    hero: "/demo/lamma/cap-mint.jpg",
    products: [
      { src: "/demo/lamma/cap-sun.jpg", name: { en: "Sun cap", ar: "قبعة الشمس" }, price: 12 },
      { src: "/demo/lamma/cap-green.jpg", name: { en: "Forest cap", ar: "قبعة الغابة" }, price: 12 },
      { src: "/demo/lamma/cap-black.jpg", name: { en: "Black cap", ar: "قبعة سوداء" }, price: 10 },
    ],
  },
  {
    slug: "bahr-accessories",
    name: { en: "Bahr Accessories", ar: "بحر للإكسسوار" },
    tag: { en: "Bracelets and shades for a long summer", ar: "أساور ونظارات لصيف طويل" },
    accent: "#1f5f8f",
    hero: "/demo/lamma/sunglasses-beach.jpg",
    products: [
      { src: "/demo/lamma/bracelet.jpg", name: { en: "Rope bracelet", ar: "سوار الحبل" }, price: 8 },
      { src: "/demo/lamma/bracelet-wave.jpg", name: { en: "Wave bracelet", ar: "سوار الموج" }, price: 8 },
      { src: "/demo/lamma/sunglasses.jpg", name: { en: "Sunglasses", ar: "نظارة شمسية" }, price: 18 },
    ],
  },
];

const T = {
  en: {
    title: "Dukkan | This could be your store",
    eyebrow: "The address from all our examples",
    before: "This could be ",
    highlight: "your store",
    after: ".",
    sub: "We use this address as the example all over Dukkan, so no real store will ever have it. But one just like it can be yours in a few minutes.",
    start: "Create your store for free",
    check: "Check a name",
    examples: "Made-up stores, just for show. Pick one:",
    pause: "Pause the examples",
    play: "Play the examples",
    shop: "Shop now",
    cur: "JOD",
    logo: "Your logo",
    nameHere: "Your store's name",
    cover: "Your cover photo",
    coverSub: "This is where your story starts",
    product: ["First product", "Second product", "Third product"],
    stamp: "Example only",
    claimTitle: "What would you call yours?",
    claimSub: "Type a name and we'll tell you right away if it's free. Arabic works too: we spell it in English letters.",
    label: "Your store link",
    ph: "my-store",
    spelled: "Arabic letters are spelled in English letters, since a link can only hold those.",
    short: "Keep going: a link has at least 3 letters.",
    invalid: "Use 3 to 30 letters (a to z), numbers or hyphens. It can't start or end with a hyphen.",
    checking: "Checking…",
    available: "It's free!",
    availableSub: "Checking doesn't keep it for you: it becomes yours when you choose it while setting up your store.",
    useIt: "Start my store",
    taken: "Another store already lives here.",
    reserved: "This name can't be used for a store.",
    ours: "Nice try! This one is ours: it's the example address, kept for this page.",
    oursSub: "Type the name of your own store instead.",
    tryThese: "How about:",
    slow: "That was a lot of checks. Wait a minute, then try again.",
    error: "We couldn't check right now.",
    retry: "Try again",
    stepsTitle: "From a name to orders",
    steps: [
      { title: "Pick a name", body: "Your store's name becomes its address: short, easy to type, and very you." },
      { title: "Add your products", body: "Photos, prices and options, then a theme that suits your store." },
      { title: "Share your link", body: "On WhatsApp, Instagram and everywhere else. Your address is ready for orders." },
    ],
  },
  ar: {
    title: "دكان | هنا يمكن أن يكون متجرك",
    eyebrow: "العنوان الذي تراه في كل أمثلتنا",
    before: "هنا يمكن أن يكون ",
    highlight: "متجرك",
    after: "",
    sub: "نستخدم هذا العنوان مثالًا في كل مكان على دكان، لذلك لن يحمله متجر حقيقي أبدًا. لكن عنوانًا مثله تمامًا يمكن أن يكون لك خلال دقائق.",
    start: "أنشئ متجرك مجانًا",
    check: "جرّب اسمًا",
    examples: "متاجر خيالية للعرض فقط. اختر واحدًا:",
    pause: "إيقاف الأمثلة",
    play: "تشغيل الأمثلة",
    shop: "تسوّق الآن",
    cur: "د.أ",
    logo: "شعارك",
    nameHere: "اسم متجرك",
    cover: "صورة الغلاف التي تختارها",
    coverSub: "من هنا تبدأ حكايتك",
    product: ["منتجك الأول", "منتجك الثاني", "منتجك الثالث"],
    stamp: "للعرض فقط",
    claimTitle: "ما الاسم الذي ستختاره لمتجرك؟",
    claimSub: "اكتب اسمًا ونخبرك فورًا إن كان متاحًا. يمكنك الكتابة بالعربية أيضًا، وسنكتبه بحروف إنجليزية.",
    label: "رابط متجرك",
    ph: "my-store",
    spelled: "كتبنا الحروف العربية بحروف إنجليزية، لأن الرابط لا يقبل غيرها.",
    short: "أكمل الكتابة: الرابط 3 أحرف على الأقل.",
    invalid: "استخدم من 3 إلى 30 حرفًا لاتينيًا (a-z) أو أرقامًا أو شرطات، ولا يبدأ أو ينتهي بشرطة.",
    checking: "جارٍ التحقق…",
    available: "الاسم متاح!",
    availableSub: "التحقق لا يحجزه لك: يصبح لك عندما تختاره أثناء إعداد متجرك.",
    useIt: "ابدأ متجري",
    taken: "هذا العنوان لمتجر آخر.",
    reserved: "لا يمكن استخدام هذا الاسم لمتجر.",
    ours: "محاولة لطيفة! هذا العنوان لنا: إنه العنوان المثال، ومحفوظ لهذه الصفحة.",
    oursSub: "اكتب اسم متجرك أنت.",
    tryThese: "ما رأيك في:",
    slow: "تحققت من أسماء كثيرة. انتظر دقيقة ثم حاول مجددًا.",
    error: "تعذّر التحقق الآن.",
    retry: "حاول مجددًا",
    stepsTitle: "من اسم إلى طلبات",
    steps: [
      { title: "اختر اسمًا", body: "اسم متجرك يصبح عنوانه: قصير، سهل الكتابة، ويشبهك." },
      { title: "أضف منتجاتك", body: "صور وأسعار وخيارات، ثم ثيم يناسب متجرك." },
      { title: "شارك رابطك", body: "على واتساب وإنستغرام وفي كل مكان. عنوانك جاهز لاستقبال الطلبات." },
    ],
  },
};
type Words = (typeof T)["en"];

const cta = "rounded-xl bg-ink px-6 py-3.5 font-semibold text-onink transition hover:-translate-y-0.5 hover:bg-deep";

export function YourStorePage() {
  const { lang } = useSite();
  const t = T[lang];
  usePageTitle(t.title);
  return (
    <>
      <Nav />
      <main id="main" data-lang-fade className="overflow-x-clip">
        <section className="relative bg-gradient-to-b from-soft from-60% to-page">
          {/* two soft glows in the brand's colours behind the window */}
          <span aria-hidden className="pointer-events-none absolute -top-24 start-[8%] h-72 w-72 rounded-full bg-brand/20 blur-3xl" />
          <span aria-hidden className="pointer-events-none absolute end-[6%] top-80 h-80 w-80 rounded-full bg-brand-2/20 blur-3xl" />
          <div className="relative mx-auto max-w-5xl px-4 pb-16 pt-12 text-center sm:px-5 sm:pt-16">
            <p className="inline-flex max-w-full items-center gap-2 rounded-full bg-card/80 px-4 py-1.5 text-xs font-semibold text-primary shadow-sm ring-1 ring-primary/15 sm:text-sm">
              <span className="h-2 w-2 shrink-0 rounded-full bg-brand" aria-hidden />
              {t.eyebrow}
            </p>
            <h1 className="mt-6 text-4xl font-extrabold leading-[1.1] tracking-tight sm:text-6xl">
              {t.before}
              <span className="relative inline-block text-primary">
                {t.highlight}
                {/* a hand-drawn underline under the word */}
                <svg aria-hidden viewBox="0 0 200 12" preserveAspectRatio="none" className="absolute -bottom-1 start-0 h-2.5 w-full text-brand/60 sm:h-3">
                  <path d="M2 9C40 3 90 2 198 6" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
                </svg>
              </span>
              {t.after}
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-muted sm:text-lg">{t.sub}</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <a href="/signup" className={cta}>{t.start}</a>
              <a href="#claim" className="rounded-xl border border-fg/20 px-6 py-3.5 font-semibold transition hover:-translate-y-0.5 hover:bg-card">{t.check}</a>
            </div>
            <Showcase lang={lang} t={t} />
          </div>
        </section>
        <Claim lang={lang} t={t} />
        <Steps t={t} />
      </main>
      <Footer />
    </>
  );
}

/* ---------- The address bar and the storefront under it ---------- */

const TYPE_MS = 85;
const ERASE_MS = 35;
const HOLD_MS = 3200;

function Showcase({ lang, t }: { lang: Lang; t: Words }) {
  /* `at` is the store whose address is being typed; `shown` the store drawn under it, which changes once its address
     is typed out (like a page that opens after the address is entered). The first drawing shows the example address in
     full, so the server and the browser agree and it reads right without scripts. */
  const [at, setAt] = useState(0);
  const [shown, setShown] = useState(0);
  const [typed, setTyped] = useState(EXAMPLES[0].slug.length);
  const [phase, setPhase] = useState<"hold" | "erase" | "type">("hold");
  const [playing, setPlaying] = useState(true);
  /* less motion asked for: nothing types or changes by itself, the buttons below change the store at once */
  const [still, setStill] = useState(false);
  const [visible, setVisible] = useState(true);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    const set = () => setStill(m.matches);
    set();
    m.addEventListener("change", set);
    return () => m.removeEventListener("change", set);
  }, []);

  /* only runs while the window is on screen and the tab is open */
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let inView = true;
    const update = () => setVisible(inView && !document.hidden);
    const io = new IntersectionObserver(([e]) => {
      inView = e.isIntersecting;
      update();
    });
    io.observe(el);
    document.addEventListener("visibilitychange", update);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  const slug = EXAMPLES[at].slug;
  useEffect(() => {
    if (still) return;
    if (phase === "type") {
      if (typed < slug.length) {
        const id = window.setTimeout(() => setTyped((n) => n + 1), TYPE_MS);
        return () => window.clearTimeout(id);
      }
      setShown(at);
      setPhase("hold");
      return;
    }
    if (!playing || !visible) return;
    if (phase === "hold") {
      const id = window.setTimeout(() => setPhase("erase"), HOLD_MS);
      return () => window.clearTimeout(id);
    }
    if (typed > 0) {
      const id = window.setTimeout(() => setTyped((n) => n - 1), ERASE_MS);
      return () => window.clearTimeout(id);
    }
    setAt((i) => (i + 1) % EXAMPLES.length);
    setPhase("type");
  }, [still, phase, typed, slug.length, at, playing, visible]);

  const pick = (i: number) => {
    setAt(i);
    if (still) {
      setTyped(EXAMPLES[i].slug.length);
      setShown(i);
      setPhase("hold");
    } else {
      setTyped(0);
      setPhase("type");
    }
  };

  const loading = phase !== "hold";
  const ex = EXAMPLES[shown];
  return (
    <div className="mt-12 sm:mt-14">
      <div ref={box} className="mx-auto max-w-4xl overflow-hidden rounded-2xl bg-card text-start shadow-[0_40px_90px_-35px_rgba(20,20,20,0.55)] ring-1 ring-fg/10 sm:rounded-3xl">
        {/* the browser's bar: three dots, then the address being typed */}
        <div dir="ltr" className="relative flex items-center gap-2 border-b border-fg/10 bg-soft/70 px-3 py-3 sm:gap-4 sm:px-5 sm:py-4">
          <span className="hidden shrink-0 gap-1.5 sm:flex" aria-hidden>
            <span className="h-3 w-3 rounded-full bg-[#ff5f57]" /><span className="h-3 w-3 rounded-full bg-[#febc2e]" /><span className="h-3 w-3 rounded-full bg-[#28c840]" />
          </span>
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-full bg-card px-3 py-2 ring-1 ring-fg/10 sm:px-5 sm:py-3">
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 text-muted sm:h-5 sm:w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" />
            </svg>
            {/* on a narrow phone the site's part gives way (cut with "…"), never the store's name being typed */}
            <p className="flex min-w-0 items-baseline whitespace-nowrap text-[12.5px] font-medium sm:text-xl lg:text-2xl" aria-hidden>
              <span className="min-w-0 truncate text-muted">{STORE_PREFIX.slice(0, -1)}</span>
              <span className="shrink-0 text-muted">/</span>
              <span className="shrink-0 font-bold text-fg">{slug.slice(0, typed)}</span>
              <span className="ms-px inline-block h-[1.05em] w-[2px] shrink-0 translate-y-[0.15em] self-center bg-primary motion-safe:animate-pulse" />
            </p>
            <span className="sr-only">{STORE_PREFIX}{ex.slug}</span>
          </div>
          {/* a page loading while the address is typed */}
          <span aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-brand transition-transform duration-300" style={{ transform: `scaleX(${loading ? Math.max(0.08, typed / Math.max(1, slug.length)) * 0.9 : 0})` }} />
        </div>
        {/* the store: in its own light colours, as a merchant's storefront is, also when the site is dark */}
        <div className={`transition-opacity duration-300 ${loading && !still ? "opacity-60" : "opacity-100"}`}>
          <div key={shown} className="motion-safe:animate-[fadeIn_0.5s_ease]">
            {shown === 0 ? <Blank t={t} /> : <MiniStore ex={ex} lang={lang} t={t} />}
          </div>
        </div>
      </div>

      <div className="mx-auto mt-6 flex max-w-4xl flex-wrap items-center justify-center gap-2">
        <span className="w-full text-sm text-muted sm:w-auto sm:pe-1">{t.examples}</span>
        {EXAMPLES.map((e, i) => (
          <button
            key={e.slug}
            type="button"
            onClick={() => pick(i)}
            aria-pressed={at === i}
            className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ring-1 transition ${at === i ? "bg-ink text-onink ring-ink" : "bg-card text-fg ring-fg/15 hover:ring-primary/50"}`}
          >
            {e.name[lang]}
          </button>
        ))}
        {!still && (
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? t.pause : t.play}
            title={playing ? t.pause : t.play}
            className="grid h-9 w-9 place-items-center rounded-full bg-card text-fg ring-1 ring-fg/15 transition hover:ring-primary/50"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
              {playing ? <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /> : <path d="M8 5.5v13l11-6.5z" />}
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}

const money = (n: number, lang: Lang) => `${n.toFixed(2)} ${T[lang].cur}`;

/* One of the made-up stores: its bar, a cover with its line, and three products */
function MiniStore({ ex, lang, t }: { ex: Example; lang: Lang; t: Words }) {
  return (
    <div className="bg-white text-[#141414]">
      <div className="flex items-center justify-between gap-3 border-b border-black/10 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold text-white sm:h-9 sm:w-9" style={{ backgroundColor: ex.accent }} aria-hidden>
            {Array.from(ex.name[lang])[0]}
          </span>
          <span className="truncate text-sm font-bold sm:text-base">{ex.name[lang]}</span>
        </div>
        <span className="flex shrink-0 items-center gap-3 text-black/60" aria-hidden>
          <svg viewBox="0 0 24 24" className="h-4 w-4 sm:h-5 sm:w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4-4" /></svg>
          <span className="relative">
            <svg viewBox="0 0 24 24" className="h-4 w-4 sm:h-5 sm:w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 8h12l-1 12H7L6 8Z" /><path d="M9 8a3 3 0 0 1 6 0" /></svg>
            <span className="absolute -end-1.5 -top-1.5 grid h-3.5 w-3.5 place-items-center rounded-full text-[9px] font-bold text-white" style={{ backgroundColor: ex.accent }}>2</span>
          </span>
        </span>
      </div>
      <div className="relative h-36 overflow-hidden sm:h-60">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={ex.hero} alt="" draggable={false} className="h-full w-full select-none object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-2 p-4 sm:p-6">
          <p className="max-w-[16rem] text-base font-extrabold leading-snug text-white sm:max-w-sm sm:text-2xl">{ex.tag[lang]}</p>
          <span className="rounded-lg px-3 py-1.5 text-xs font-bold text-white sm:px-4 sm:py-2 sm:text-sm" style={{ backgroundColor: ex.accent }}>{t.shop}</span>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 p-3 sm:gap-4 sm:p-6">
        {ex.products.map((p) => (
          <div key={p.src} className="min-w-0">
            <div className="aspect-square overflow-hidden rounded-lg bg-black/5 sm:rounded-xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.src} alt="" draggable={false} loading="lazy" className="h-full w-full select-none object-cover" />
            </div>
            <p className="mt-1.5 truncate text-[11px] font-semibold sm:mt-2 sm:text-sm">{p.name[lang]}</p>
            <p className="text-[11px] font-bold sm:text-sm" style={{ color: ex.accent }}>{money(p.price, lang)}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

/* The example address's own "store": empty places waiting for the visitor's logo, cover and products, with a stamp
   saying it is only an example */
function Blank({ t }: { t: Words }) {
  const dashed = "border-2 border-dashed border-[#e67726]/55";
  return (
    <div className="relative bg-white text-[#141414] [background-image:repeating-linear-gradient(135deg,rgba(230,119,38,0.05)_0_12px,transparent_12px_24px)]">
      <div className="flex items-center justify-between gap-3 border-b border-black/10 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold text-[#b85c17] sm:h-9 sm:w-9 ${dashed}`}>?</span>
          <span className={`truncate rounded-md px-2 py-0.5 text-sm font-bold text-[#b85c17] sm:text-base ${dashed}`}>{t.nameHere}</span>
        </div>
        <span className="shrink-0 text-xs font-semibold text-black/40">{t.logo}</span>
      </div>
      <div className="p-3 sm:p-6">
        <div className={`grid h-28 place-items-center rounded-xl px-4 text-center sm:h-48 ${dashed}`}>
          <div>
            <p className="text-sm font-extrabold text-[#b85c17] sm:text-xl">{t.cover}</p>
            <p className="mt-1 text-xs text-black/55 sm:text-sm">{t.coverSub}</p>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 sm:mt-4 sm:gap-4">
          {t.product.map((name) => (
            <div key={name} className="min-w-0">
              <div className={`grid aspect-square place-items-center rounded-lg sm:rounded-xl ${dashed}`}>
                <svg viewBox="0 0 24 24" className="h-6 w-6 text-[#e67726]/70 sm:h-8 sm:w-8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
              </div>
              <p className="mt-1.5 truncate text-[11px] font-semibold text-black/60 sm:mt-2 sm:text-sm">{name}</p>
            </div>
          ))}
        </div>
      </div>
      {/* a rubber stamp across the corner */}
      <span aria-hidden className="pointer-events-none absolute end-3 top-14 -rotate-12 rounded-md border-[3px] border-[#b85c17]/70 px-2 py-0.5 text-xs font-extrabold uppercase tracking-wider text-[#b85c17]/80 sm:end-8 sm:top-20 sm:text-base">
        {t.stamp}
      </span>
    </div>
  );
}

/* ---------- Claim your own address ---------- */

type Result = "short" | "invalid" | "ours" | "reserved" | "checking" | "available" | "taken" | "slow-down" | "error";
const OURS = new Set(["your-store", "yourstore"]);

/* a few names close to one that is taken, only ones a store may choose; each is checked when picked */
function nearby(slug: string): string[] {
  const base = slug.replace(/-(shop|store|jo)$/, "");
  return [`${base}-shop`, `${base}-store`, `my-${base}`, `${base}-jo`, `the-${base}`].filter((s) => s !== slug && s.length <= 30 && isNewSlug(s)).slice(0, 3);
}

function Claim({ lang, t }: { lang: Lang; t: Words }) {
  const [slug, setSlug] = useState("");
  const [spelled, setSpelled] = useState(false);
  const [dropped, setDropped] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [again, setAgain] = useState(0);

  useEffect(() => {
    if (!slug) return setResult(null);
    if (slug.length < 3) return setResult("short");
    if (!SLUG_RULE.test(slug)) return setResult("invalid");
    if (OURS.has(slug)) return setResult("ours");
    if (reservedForNew(slug)) return setResult("reserved");
    setResult("checking");
    /* asked a moment after the typing stops, as the visitor (no cookies): a signed-in merchant's own link reads as
       taken here, as it is for anyone else. Asking keeps nothing. */
    const stop = new AbortController();
    const id = window.setTimeout(async () => {
      try {
        const r = await fetch(`/api/shop/slug?slug=${encodeURIComponent(slug)}`, { credentials: "omit", cache: "no-store", signal: stop.signal });
        const d = (await r.json().catch(() => ({}))) as { result?: string };
        const known: Result[] = ["available", "taken", "reserved", "slow-down"];
        setResult(known.includes(d.result as Result) ? (d.result as Result) : "error");
      } catch {
        if (!stop.signal.aborted) setResult("error");
      }
    }, 450);
    return () => {
      window.clearTimeout(id);
      stop.abort();
    };
  }, [slug, again]);

  const type = (v: string) => {
    const latin = latinName(v);
    setSpelled(latin !== v && /[؀-ۿ]/.test(v));
    setDropped(slugDropped(latin));
    setSlug(typedSlug(latin));
  };
  const choose = (s: string) => {
    setSlug(s);
    setSpelled(false);
    setDropped(false);
  };
  const others = result === "taken" || result === "reserved" ? nearby(slug) : [];

  return (
    <section id="claim" className="scroll-mt-20 px-4 py-20 sm:px-5">
      <div className="mx-auto max-w-3xl">
        <h2 className="text-center text-3xl font-extrabold tracking-tight sm:text-4xl">{t.claimTitle}</h2>
        <p className="mx-auto mt-4 max-w-xl text-center leading-relaxed text-muted">{t.claimSub}</p>
        <div className="mt-10 rounded-3xl bg-card p-4 shadow-sm ring-1 ring-fg/10 sm:p-8">
          <label htmlFor="claim-link" className="text-sm font-semibold">{t.label}</label>
          <div dir="ltr" className="mt-2 flex flex-col overflow-hidden rounded-xl border border-fg/15 bg-page text-base transition focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/25 sm:flex-row sm:items-stretch">
            <span className="flex items-center border-b border-fg/15 bg-soft/60 px-3 py-2 text-xs font-semibold text-muted sm:border-b-0 sm:border-e sm:py-0 sm:text-base">{STORE_PREFIX}</span>
            <input
              id="claim-link"
              value={slug}
              onChange={(e) => type(e.target.value)}
              placeholder={t.ph}
              spellCheck={false}
              autoCapitalize="none"
              autoComplete="off"
              maxLength={60}
              aria-describedby="claim-status"
              className="h-12 min-w-0 flex-1 bg-transparent px-3 font-semibold outline-none placeholder:font-normal placeholder:text-muted/70 sm:h-14"
            />
          </div>
          {(spelled || dropped) && (
            <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">{spelled ? t.spelled : slugDroppedText[lang]}</p>
          )}
          <div id="claim-status" aria-live="polite" className="min-h-[1.5rem]">
            {result && <Answer result={result} slug={slug} t={t} others={others} onPick={choose} onAgain={() => setAgain((n) => n + 1)} />}
          </div>
        </div>
      </div>
    </section>
  );
}

function Answer({ result, slug, t, others, onPick, onAgain }: { result: Result; slug: string; t: Words; others: string[]; onPick: (s: string) => void; onAgain: () => void }) {
  const line = "mt-4 flex items-start gap-2 text-sm font-semibold";
  const icon = (d: string, cls: string) => (
    <svg viewBox="0 0 24 24" className={`mt-0.5 h-4 w-4 shrink-0 ${cls}`} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
  );
  const cross = "M6 6l12 12M18 6 6 18";
  if (result === "short") return <p className={`${line} font-normal text-muted`}>{t.short}</p>;
  if (result === "invalid") return <p className={`${line} text-rose-600 dark:text-rose-400`}>{icon(cross, "")}{t.invalid}</p>;
  if (result === "checking")
    return (
      <p className={`${line} text-muted`}>
        <span className="mt-0.5 h-4 w-4 shrink-0 rounded-full border-2 border-primary/30 border-t-primary motion-safe:animate-spin" aria-hidden />
        {t.checking}
      </p>
    );
  if (result === "available")
    return (
      <div className="mt-5 rounded-2xl bg-emerald-500/10 p-4 sm:p-5">
        <p className="flex items-start gap-2 font-bold text-emerald-700 dark:text-emerald-300">{icon("m5 12 5 5 9-10", "")}{t.available}</p>
        <p dir="ltr" className="mt-2 text-start text-base font-bold [overflow-wrap:anywhere] sm:text-lg">{STORE_PREFIX}<wbr />{slug}</p>
        <p className="mt-2 text-sm text-muted">{t.availableSub}</p>
        <a href="/signup" className={`${cta} mt-4 inline-block`}>{t.useIt}</a>
      </div>
    );
  if (result === "slow-down") return <p className={`${line} text-amber-700 dark:text-amber-300`}>{t.slow}</p>;
  if (result === "error")
    return (
      <p className={`${line} flex-wrap text-rose-600 dark:text-rose-400`}>
        {t.error}
        <button type="button" onClick={onAgain} className="text-primary underline underline-offset-2">{t.retry}</button>
      </p>
    );
  const [head, sub] = result === "ours" ? [t.ours, t.oursSub] : [result === "taken" ? t.taken : t.reserved, ""];
  return (
    <div className="mt-4">
      <p className="flex items-start gap-2 text-sm font-semibold text-rose-600 dark:text-rose-400">{icon(cross, "")}{head}</p>
      {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
      {others.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">{t.tryThese}</span>
          {others.map((s) => (
            <button key={s} type="button" dir="ltr" onClick={() => onPick(s)} className="rounded-full border border-primary/40 px-3 py-1 text-xs font-semibold text-primary transition hover:bg-primary hover:text-onink">
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- Three steps ---------- */

function Steps({ t }: { t: Words }) {
  return (
    <section className="px-4 pb-24 sm:px-5">
      <div className="mx-auto max-w-5xl">
        <h2 className="text-center text-3xl font-extrabold tracking-tight sm:text-4xl">{t.stepsTitle}</h2>
        <ol className="mt-10 grid gap-4 sm:grid-cols-3">
          {t.steps.map((s, i) => (
            <li key={s.title} className="rounded-3xl bg-soft p-6">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-ink text-lg font-extrabold text-onink" aria-hidden>{i + 1}</span>
              <h3 className="mt-4 text-lg font-bold">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{s.body}</p>
            </li>
          ))}
        </ol>
        <div className="mt-10 text-center">
          <a href="/signup" className={`${cta} inline-block`}>{t.start}</a>
        </div>
      </div>
    </section>
  );
}
