"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Lang } from "./content";
import { toast } from "./dash/Toast";
import { Skeleton } from "./Skeleton";
import { demoOffText, useDemo } from "./demoSandbox";
import { change as saveChange, useKind } from "./store/memory";
import { KindFailed, notKept } from "./store/words";
import { storeUrl, STORE_PREFIX } from "./siteAddress";
import { asDataUrl, QR_COLORS, saveFile, storeQrCode, storeQrPath, storeQrPlate, storeQrPng, storeQrSide, storeQrSvg, type QrColor, type StoreQrPrefs } from "./storeQr";

/* The store's QR code card on the Store link page (mock-up work-in-progress-dashboard-diwan.html:1295, 1572-1576 and the
   download pill 1681-1731, 1854-1901): the code as it prints (with «امسح للتسوق», the store's name and its address), his
   logo in the middle or not, black or purple, and Download, which opens PNG / SVG, fills a bar while the file is made,
   and ends on a tick. The choices are kept with the store (storeQr.ts STORE_QR_KEY). Diwan can switch the whole card off
   (platform setting store_qr): StoreLink.tsx then leaves it out. */

const words = {
  en: {
    title: "Your store's QR code",
    scan: "Scan to shop",
    logo: "Your store logo in the middle",
    logoHint: "Taken from your logo in Store setup.",
    color: "Colour",
    colors: { ink: "Black", brand: "Purple" } as Record<QrColor, string>,
    download: "Download",
    format: "File format",
    loading: "Downloading",
    done: "Downloaded",
    hint: "It's ready as soon as your store has a link and changes by itself when the link changes. It's the same code printed on your invoices.",
    file: "QR code ",
    code: "QR code",
    storeName: "Your store",
  },
  ar: {
    title: "رمز QR لمتجرك",
    scan: "امسح للتسوق",
    logo: "شعار متجرك في الوسط",
    logoHint: "يُؤخذ من شعارك في «تجهيز المتجر».",
    color: "اللون",
    colors: { ink: "أسود", brand: "بنفسجي" } as Record<QrColor, string>,
    download: "تحميل",
    format: "صيغة الملف",
    loading: "جارٍ التحميل",
    done: "تم تحميل",
    hint: "الرمز جاهز ما دام لمتجرك رابط، ويتغيّر وحده عند تغيير الرابط. هو نفسه المطبوع على فواتيرك.",
    file: "رمز QR ",
    code: "رمز QR",
    storeName: "متجرك",
  },
};

type Dl = "closed" | "open" | "load" | "done";
type Fmt = "PNG" | "SVG";

/* the two-tone download icon (Keyline, owner's icon rule): the arrow and tray in Dark, the tray filled Lavender tint */
const downloadIcon = (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="var(--icon-line)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 18H20V19C20 20.1046 19.1046 21 18 21H6C4.89543 21 4 20.1046 4 19Z" fill="var(--icon-tint)" />
    <path d="M12 3V14M8 10L12 14L16 10M4 18V19C4 20.1046 4.89543 21 6 21H18C19.1046 21 20 20.1046 20 19V18" />
  </svg>
);
/* the small tray with a falling arrow of the loading bar */
const dropIcon = (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="overflow-visible">
    <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
    <g className="dlp-drop">
      <path d="M12 4v10" />
      <path d="m8 10 4 4 4-4" />
    </g>
  </svg>
);

export function StoreQrCard({ slug, name, logo, lang, className = "" }: { slug: string; name: string; logo: string | null; lang: Lang; className?: string }) {
  const w = words[lang];
  const tour = useDemo();
  const kind = useKind("qr");
  /* a choice shows at once; one that was not kept goes back, and says so */
  const prefs: StoreQrPrefs = { ...kind.value, ...kind.going };
  /* until his choices are read, no code is shown or given: it would be the plain one, not his */
  const ready = kind.state === "ready";
  const change = async (p: StoreQrPrefs) => {
    if (!ready) return;
    const r = await saveChange("qr", prefs, p);
    if (r.result !== "ok") toast({ key: "store-qr", title: notKept[lang][r.result], tone: "bad" });
  };

  const url = storeUrl(slug);
  const color = QR_COLORS[prefs.color];
  const code = useMemo(() => storeQrCode(url, prefs.logo), [url, prefs.logo]);
  const side = code ? storeQrSide(code) : 0;

  /* ---------- the download pill ---------- */
  const [dl, setDl] = useState<Dl>("closed");
  const [fmt, setFmt] = useState<Fmt>("PNG");
  const [pct, setPct] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const mainBtn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const [width, setWidth] = useState<number | null>(null);
  const run = useRef(0);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (f: () => void, ms: number) => timers.current.push(window.setTimeout(f, ms));

  /* the pill springs to the width of what it shows: the button, the PNG | SVG menu, the bar (196px), the tick (38px) */
  useLayoutEffect(() => {
    const target = dl === "load" ? 196 : dl === "done" ? 38 : dl === "open" ? (menu.current?.scrollWidth ?? 0) + 2 : (mainBtn.current?.scrollWidth ?? 0) + 2;
    setWidth(target);
  }, [dl, lang]);

  useEffect(() => {
    if (dl !== "open") return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setDl("closed");
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [dl]);

  const fileName = `${w.file}${slug}`;
  const download = async (f: Fmt) => {
    if (!code || !ready || tour) return;
    const mine = ++run.current;
    setFmt(f);
    setPct(0);
    setDl("load");
    mainBtn.current?.focus({ preventScroll: true });
    const logoSrc = prefs.logo && logo ? logo : null;
    /* the file is made while the bar fills; it is saved when the bar is full. Quick: about half a second, the bigger
       PNG a little longer, never over 0.7 s (the mock-up's timing) */
    const making = f === "SVG"
      ? (logoSrc ? asDataUrl(logoSrc) : Promise.resolve(null)).then((src) => new Blob([storeQrSvg(code, color, src)], { type: "image/svg+xml" }))
      : storeQrPng(code, color, logoSrc);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const T = reduced ? 200 : f === "SVG" ? 420 : 620;
    const t0 = performance.now();
    const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
    await new Promise<void>((done) => {
      const step = (now: number) => {
        if (run.current !== mine) return done();
        const k = Math.min(1, (now - t0) / T);
        setPct(Math.round(ease(k) * 100));
        if (k < 1) requestAnimationFrame(step);
        else done();
      };
      requestAnimationFrame(step);
    });
    const blob = await making;
    if (run.current !== mine) return;
    if (blob) saveFile(blob, `${fileName}.${f.toLowerCase()}`);
    later(() => {
      if (run.current !== mine) return;
      setDl("done");
      later(() => run.current === mine && setDl("closed"), 1300);
    }, 120);
  };

  const onKey = (e: React.KeyboardEvent) => {
    const i = items.current.findIndex((b) => b === document.activeElement);
    if (e.target === mainBtn.current && (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") && dl === "closed") {
      e.preventDefault();
      setDl("open");
      later(() => items.current[0]?.focus(), 30);
      return;
    }
    if (i < 0) return;
    if (["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"].includes(e.key)) {
      e.preventDefault();
      const dir = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;
      const flip = document.documentElement.dir === "rtl" && (e.key === "ArrowRight" || e.key === "ArrowLeft") ? -1 : 1;
      items.current[(i + dir * flip + 2) % 2]?.focus();
    }
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setDl("closed");
      mainBtn.current?.focus();
    }
  };

  const layer = "absolute top-0 start-0 flex h-9 items-center whitespace-nowrap transition-[opacity,transform] duration-200";
  const shown = (on: boolean) => (on ? "opacity-100 scale-100" : "pointer-events-none opacity-0 scale-[.96]");
  const loadLabel = (
    <>
      {dropIcon}
      <b className="font-semibold">{w.loading}</b>
      <i className="w-[4ch] text-start not-italic tabular-nums opacity-80">{pct}%</i>
    </>
  );

  return (
    <section className={`rounded-[18px] border border-dk-line bg-card p-5 animate-[sp-up_.7s_cubic-bezier(.22,1,.36,1)_.08s_both] ${className}`}>
      <h2 className="mb-3 text-base font-semibold">{w.title}</h2>
      <div className="grid grid-cols-1 items-start justify-items-center gap-[18px] min-[1100px]:grid-cols-[auto_minmax(0,1fr)] min-[1100px]:justify-items-stretch">
        {/* the code as it prints: always on white, whatever is around it */}
        <div className="flex w-[190px] flex-col items-center gap-0.5 rounded-[18px] border border-dk-line bg-white px-3.5 pb-3 pt-3.5 text-center text-dk-ink shadow-[0_10px_30px_-18px_rgba(0,0,0,.35)]">
          {/* the tour's code is blurred: its link is made up, so it isn't offered to scan (owner, 14 Dec); the switches and
              Download stay on show, greyed */}
          {kind.state === "loading" && <Skeleton className="mb-2 aspect-square w-40" />}
          {kind.state === "failed" && <KindFailed lang={lang} className="mb-2 grid aspect-square w-40 place-content-center" />}
          {ready && code && (
            <svg viewBox={`0 0 ${side} ${side}`} role="img" aria-label={`${w.code}: ${url}`} className={`mb-2 block aspect-square w-40 ${tour ? "select-none blur-[5px]" : ""}`} shapeRendering="crispEdges">
              <rect width={side} height={side} fill="#fff" />
              <path d={storeQrPath(code)} fill={color} />
              {code.plate && <g dangerouslySetInnerHTML={{ __html: storeQrPlate(code, color, logo) }} />}
            </svg>
          )}
          <b className="text-[15px] font-bold leading-snug">{w.scan}</b>
          <span className="text-[13px] font-semibold leading-snug text-dk-ink-2">{name || w.storeName}</span>
          <small dir="ltr" className="text-[11px] text-dk-muted">{STORE_PREFIX}{slug}</small>
        </div>

        <div className="grid w-full min-w-0 gap-3">
          {/* the logo in the middle: his own from Store setup, or the store icon when he has none */}
          <div className="flex items-center justify-between gap-3.5">
            <div className="text-sm">
              {w.logo}
              <small className="mt-0.5 block text-xs text-muted">{w.logoHint}</small>
            </div>
            {/* PARITY: use <Switch> (the shared switch) */}
            <button
              type="button"
              role="switch"
              aria-checked={prefs.logo}
              aria-label={w.logo}
              disabled={tour || !ready}
              title={tour ? demoOffText(lang) : undefined}
              onClick={() => change({ ...prefs, logo: !prefs.logo })}
              className={`relative inline-block h-[22px] w-[38px] flex-none rounded-full transition-colors duration-300 disabled:opacity-50 ${prefs.logo ? "bg-ink" : "bg-dk-line"}`}
            >
              <span className={`absolute start-[3px] top-[3px] h-4 w-4 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,.25)] transition-transform duration-[350ms] ease-[cubic-bezier(.34,1.56,.64,1)] ${prefs.logo ? "translate-x-4 rtl:-translate-x-4" : ""}`} />
            </button>
          </div>

          <div>
            <span id="qr-color" className="mb-1.5 block text-[12.5px] text-muted">{w.color}</span>
            {/* PARITY: use <GlidingPill> (the shared segmented control) */}
            <div role="radiogroup" aria-labelledby="qr-color" className="inline-flex flex-wrap gap-0.5 rounded-full bg-dk-soft p-[3px]">
              {(["ink", "brand"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={prefs.color === k}
                  disabled={tour || !ready}
                  onClick={() => change({ ...prefs, color: k })}
                  className={`rounded-full px-[13px] py-[5px] text-[12.5px] transition-colors duration-200 ${prefs.color === k ? "bg-white text-dk-ink shadow-[0_1px_2px_rgb(var(--dark)/.1)]" : "text-muted"}`}
                >
                  {w.colors[k]}
                </button>
              ))}
            </div>
          </div>

          {/* Download: opens PNG | SVG, then a bar fills while the file is made, then a tick */}
          <div className="flex flex-wrap items-start gap-2">
            <div
              ref={box}
              onKeyDown={onKey}
              onBlur={(e) => dl === "open" && !box.current?.contains(e.relatedTarget as Node) && setDl("closed")}
              style={{ width: width ?? undefined }}
              className={`relative inline-block h-[38px] overflow-hidden rounded-[19px] border align-middle transition-[width,background-color,border-color,box-shadow] duration-[450ms] ease-[cubic-bezier(.34,1.56,.64,1)] ${dl === "done" ? "border-brand bg-brand text-onink" : dl === "load" ? "border-lavender-tint bg-white text-dk-ink" : dl === "open" ? "border-divider bg-white text-dk-ink shadow-[0_1px_2px_rgb(var(--dark)/.06),0_12px_40px_-12px_rgb(var(--dark)/.18)]" : "border-dk-line bg-white text-dk-ink hover:border-divider"}`}
            >
              <button
                ref={mainBtn}
                type="button"
                aria-haspopup="menu"
                aria-expanded={dl === "open"}
                aria-controls="qr-dl-menu"
                disabled={tour || !ready || !code}
                title={tour ? demoOffText(lang) : undefined}
                onClick={() => dl === "closed" && setDl("open")}
                className={`${dl === "closed" ? "relative" : "absolute start-0 top-0"} flex h-9 w-max items-center gap-2 whitespace-nowrap rounded-full px-4 text-[13px] font-semibold transition-[opacity,transform] duration-200 focus-visible:shadow-[inset_0_0_0_2px_rgb(var(--primary))] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${shown(dl === "closed")}`}
              >
                {downloadIcon}
                {w.download}
              </button>
              <div ref={menu} id="qr-dl-menu" role="menu" aria-label={w.format} className={`${layer} w-max gap-0.5 p-[3px] ${shown(dl === "open")}`}>
                {(["PNG", "SVG"] as const).map((f, i) => (
                  <span key={f} className="contents">
                    {i === 1 && <i aria-hidden="true" className="mx-0.5 h-4 w-px bg-dk-line" />}
                    <button
                      ref={(el) => {
                        items.current[i] = el;
                      }}
                      type="button"
                      role="menuitem"
                      tabIndex={dl === "open" ? 0 : -1}
                      onClick={() => void download(f)}
                      className="flex h-[30px] items-center justify-center rounded-full px-4 text-[12.5px] font-bold transition-colors duration-200 hover:bg-dk-hover focus-visible:bg-dk-hover focus-visible:outline-none"
                    >
                      {f}
                    </button>
                  </span>
                ))}
              </div>
              {/* the bar: drifting stripes under the words, and the Lavender fill (with Dark words) growing over them */}
              <span aria-hidden="true" className={`${layer} h-9 w-full overflow-hidden rounded-full ${shown(dl === "load")} ${dl === "load" ? "dlp-on" : ""}`}>
                <span className="dlp-stripes absolute inset-y-0 -inset-x-4 bg-[repeating-linear-gradient(-45deg,transparent_0_6px,rgb(var(--dark)/.07)_6px_8px)]" />
                <span className="absolute inset-0 flex items-center justify-center gap-2 text-[13px] font-semibold text-dk-ink">{loadLabel}</span>
                <span className="absolute inset-0 bg-brand" style={{ clipPath: lang === "ar" ? `inset(0 0 0 ${100 - pct}%)` : `inset(0 ${100 - pct}% 0 0)` }}>
                  <span className="absolute inset-y-0 w-10 bg-[linear-gradient(90deg,transparent,rgba(255,255,255,.3))] rtl:bg-[linear-gradient(270deg,transparent,rgba(255,255,255,.3))]" style={{ insetInlineStart: `calc(${pct}% - 40px)` }} />
                  <span className="absolute inset-0 flex items-center justify-center gap-2 text-[13px] font-semibold text-onink">{loadLabel}</span>
                </span>
              </span>
              <span aria-live="polite" className={`${layer} w-9 justify-center ${shown(dl === "done")}`}>
                {dl === "done" && (
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="dlp-chk text-onink">
                    <path d="M4.5 12.5l5 5L19.5 7" pathLength="1" />
                  </svg>
                )}
                <span className="sr-only">{dl === "done" ? `${w.done} ${fmt}` : ""}</span>
              </span>
            </div>
          </div>
          <small className="text-xs leading-normal text-muted">{w.hint}</small>
        </div>
      </div>
    </section>
  );
}
