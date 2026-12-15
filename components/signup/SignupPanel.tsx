"use client";

import { useEffect, useRef, useState } from "react";
import { usePrefs } from "@/components/Prefs";
import { content } from "@/components/content";
import { AMMAN_ROUTE } from "./ammanRoute";

/* The dark panel beside the sign-up form on wide screens (the redesign, owner 5-6 Dec 2026), the same as the approved
   mock-up (Desktop/Websites/Dukkan-Dashboard-Redesign/signup.html): three short pages that take turns, with story bars
   at the bottom.
   1. a race to a first order: a glowing orb passes the onboarding steps (onboarding.tasks, the six a merchant really gets
      after signing up) and reaches the shop, the last of them;
   2. payments: today's sales count up as each order drops in;
   3. shipping: a truck follows a real route on a map of Amman (OpenStreetMap, credited) through four steps.
   It is a picture only (aria-hidden). Its texts are in content.ts (signup.side), its look in globals.css (.sp): the
   dark "Espresso" colours (a design of its own, the site has no dark mode), with light cards. A language switch keeps the page it is
   on: Prefs.tsx slides it out and back in ([data-lang-slide]). Below 1024 px it isn't shown. */

const DUR = [11800, 7000, 8200];
/* where the orb stops on the lane: five steps, then the shop itself is step 6 (one stop per onboarding step) */
const STOPS = [0, 0.16, 0.32, 0.48, 0.64, 0.8, 0.955];
/* the steps' marks on the lane, in % (every stop but the start and the shop) */
const MARKS = STOPS.slice(1, -1).map((s) => Math.round(s * 100));
const ease = (p: number) => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);

/* the route's first and last points (the store and the house), as percentages of the 400 × 185 map */
const ROUTE_PTS = AMMAN_ROUTE.match(/-?\d+(\.\d+)?/g)!.map(Number);
const pct = (x: number, y: number) => ({ left: `${x / 4}%`, top: `${y / 1.85}%` });
const SHOP_AT = pct(ROUTE_PTS[0], ROUTE_PTS[1]);
const HOME_AT = pct(ROUTE_PTS[ROUTE_PTS.length - 2], ROUTE_PTS[ROUTE_PTS.length - 1]);

const Star = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className="h-[13px] w-[13px] text-[rgb(var(--brand))]">
    <path d="M12 1l2.6 4.4L19.8 4.2l-1.2 5.2L23 12l-4.4 2.6 1.2 5.2-5.2-1.2L12 23l-2.6-4.4-5.2 1.2 1.2-5.2L1 12l4.4-2.6-1.2-5.2 5.2 1.2z" />
  </svg>
);
const Tick = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path pathLength={1} d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);
const Shop = ({ door = true }: { door?: boolean }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 9 4.5 4h15L21 9" />
    <path d="M4 9v11h16V9" />
    {door && <path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0" />}
    <path d="M10 20v-5h4v5" />
  </svg>
);
const Truck = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
    <path d="M15 18H9" />
    <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
    <circle cx="17" cy="18" r="2" />
    <circle cx="7" cy="18" r="2" />
  </svg>
);

function Heading({ kicker, heading }: { kicker: string; heading: [string, string] }) {
  return (
    <>
      <span className="sp-in mb-4 inline-flex items-center gap-2 rounded-full bg-brand/[.16] px-[13px] py-[7px] font-sans text-[13px] font-semibold leading-none text-primary">
        <Star />
        {kicker}
      </span>
      <h2 className="sp-in sp-h2 m-0 max-w-[400px] font-sans font-bold text-fg">
        {heading[0]}
        <span className="sp-calli">{heading[1]}</span>
      </h2>
    </>
  );
}

/* page 1: the race */
function Race({ live, c, titles }: { live: boolean; c: (typeof content)["ar"]["signup"]["side"]["race"]; titles: string[] }) {
  const track = useRef<HTMLDivElement>(null);
  const [reached, setReached] = useState(0); /* steps passed, 0-6 */
  const [shown, setShown] = useState(0); /* the step the card under the track shows (6: ready) */
  const [out, setOut] = useState(false);
  const [driving, setDriving] = useState(false);

  useEffect(() => {
    if (!live) return;
    const timers: number[] = [];
    let frame = 0;
    let off = false;
    const later = (f: () => void, ms: number) => timers.push(window.setTimeout(() => !off && f(), ms));
    const setP = (p: number) => track.current?.style.setProperty("--p", p.toFixed(4));
    setP(0);
    setReached(0);
    setShown(0);
    setOut(false);
    let at = 1100;
    for (let k = 1; k < STOPS.length; k++) {
      const last = k === STOPS.length - 1;
      later(() => {
        setDriving(true);
        const t0 = performance.now();
        const ms = last ? 600 : 750;
        const step = (t: number) => {
          if (off) return;
          const p = Math.min(1, (t - t0) / ms);
          setP(STOPS[k - 1] + (STOPS[k] - STOPS[k - 1]) * ease(p));
          if (p < 1) frame = requestAnimationFrame(step);
          else {
            setDriving(false);
            setReached(k);
            if (last) setShown(k);
            else {
              setOut(true);
              later(() => {
                setShown(k);
                setOut(false);
              }, 250);
            }
          }
        };
        frame = requestAnimationFrame(step);
      }, at);
      at += last ? 700 : 1250;
    }
    return () => {
      off = true;
      timers.forEach(clearTimeout);
      cancelAnimationFrame(frame);
    };
  }, [live]);

  const full = reached >= STOPS.length - 1;
  const task = c.steps[shown] && { ...c.steps[shown], title: titles[shown] };
  return (
    <div className={`sp-race sp-card ${full ? "full" : ""}`}>
      <header className="flex items-center gap-2.5">
        <span className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[10px] bg-[rgb(var(--brand-mist))] text-[rgb(var(--brand-deep))]">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]">
            <path d="M5 21V4" />
            <path d="M5 4h11l-2 4 2 4H5" />
          </svg>
        </span>
        <b className="flex-1 font-sans text-[15px] font-bold leading-snug">{c.title}</b>
        <em className="sp-count">
          <bdi>
            {reached}/{STOPS.length - 1}
          </bdi>
        </em>
      </header>
      <div ref={track} className={`sp-track ${driving ? "go" : ""}`}>
        <i className="sp-lane" />
        <i className="sp-lanefill" />
        {MARKS.map((x, i) => (
          <span key={x} className={`sp-cp ${reached > i ? "on" : ""}`} style={{ "--x": x } as React.CSSProperties}>
            <b>{i + 1}</b>
            <Tick />
          </span>
        ))}
        <span className="sp-fin">
          <Shop />
          <i />
          <i />
        </span>
        <span className="sp-orb" />
        <span className="sp-burst">
          {Array.from({ length: 12 }, (_, i) => (
            <i key={i} style={{ "--a": `${i * 30}deg`, "--d": `${26 + (i % 3) * 8}px` } as React.CSSProperties} />
          ))}
        </span>
      </div>
      <div className="sp-task">
        <div className={`sp-taskin ${out ? "out" : ""}`}>
          {task ? (
            <>
              <span className="sp-tktag">
                <span>
                  {c.step} {shown + 1}
                </span>
                <span>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7v5l3 2" />
                  </svg>
                  {task.time}
                </span>
              </span>
              <b>{task.title}</b>
              <p>{task.text}</p>
              <span className="sp-tkbtn">
                {c.start}
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m9 6 6 6-6 6" />
                </svg>
              </span>
            </>
          ) : (
            <>
              <b>{c.done.title}</b>
              <p>{c.done.text}</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const PAY_ICON: Record<string, string> = { cliq: "/logos/cliq-tight.png", applepay: "/logos/applepay.png", visa: "/logos/visa.png" };

/* page 2: payments */
function Pay({ live, c }: { live: boolean; c: (typeof content)["ar"]["signup"]["side"]["pay"] }) {
  const money = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = money.current;
    if (!el) return;
    el.textContent = "0.00";
    if (!live) return;
    const timers: number[] = [];
    let frame = 0;
    let total = 0;
    c.orders.forEach((o, k) => {
      timers.push(
        window.setTimeout(() => {
          const from = total;
          total += o.amount;
          const to = total;
          const t0 = performance.now();
          const step = (t: number) => {
            const p = Math.min(1, (t - t0) / 600);
            el.textContent = (from + (to - from) * p).toFixed(2);
            if (p < 1) frame = requestAnimationFrame(step);
          };
          frame = requestAnimationFrame(step);
        }, 1000 + k * 1100),
      );
    });
    return () => {
      timers.forEach(clearTimeout);
      cancelAnimationFrame(frame);
    };
    /* the amounts are the same in both languages: a language switch doesn't restart the count */
  }, [live]);

  return (
    <div className="flex flex-col items-stretch gap-3">
      <div className="sp-rise rounded-[18px] border border-fg/10 bg-card px-[18px] py-[13px] text-start">
        <small className="block text-[13px] text-muted">{c.today}</small>
        <b className="mt-0.5 block font-sans text-[26px] font-bold leading-tight text-fg [font-variant-numeric:tabular-nums]">
          <span ref={money}>0.00</span> {c.currency}
        </b>
      </div>
      <div className="grid gap-[9px]">
        {c.orders.map((o, i) => (
          <div key={o.n} className="sp-nt" style={{ "--i": i } as React.CSSProperties}>
            <img src="/icon-192.png" alt="" className="h-8 w-8 flex-none rounded-[9px]" />
            <span className="min-w-0 flex-1">
              <b className="block font-sans text-sm font-semibold leading-snug">
                {c.newOrder} <bdi>#{o.n}</bdi>
              </b>
              <small className="block text-[12.5px] text-[var(--sp-sub)]">
                {o.amount.toFixed(2)} {c.currency} · {o.method}
              </small>
            </span>
            <span className="grid h-8 w-[52px] flex-none place-items-center rounded-[9px] bg-[var(--sp-paper)]">
              {o.icon === "cash" ? (
                <svg viewBox="0 0 24 24" fill="none" stroke="#15803d" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-[22px] w-[22px]">
                  <rect x="2" y="6" width="20" height="12" rx="2" />
                  <circle cx="12" cy="12" r="2.5" />
                </svg>
              ) : (
                <img src={PAY_ICON[o.icon]} alt="" className="max-h-4 max-w-[38px]" />
              )}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* page 3: shipping on a map of Amman */
function Ship({ live, c }: { live: boolean; c: (typeof content)["ar"]["signup"]["side"]["ship"] }) {
  const route = useRef<SVGPathElement>(null);
  const van = useRef<HTMLSpanElement>(null);
  const [on, setOn] = useState(0); /* steps done, 0-4 */
  const [delivered, setDelivered] = useState(false);

  useEffect(() => {
    const rt = route.current;
    const vn = van.current;
    if (!rt || !vn) return;
    const len = rt.getTotalLength();
    const icon = vn.querySelector("svg");
    const at = (d: number) => {
      const p = rt.getPointAtLength(d * len);
      return [p.x, p.y] as const;
    };
    const put = (d: number) => {
      const [x, y] = at(d);
      vn.style.left = `${x / 4}%`;
      vn.style.top = `${y / 1.85}%`;
      /* the truck faces the way it drives (the map is real, so it is never mirrored) */
      const [ax] = at(Math.min(1, d + 0.01));
      if (icon && Math.abs(ax - x) > 0.08) icon.style.transform = ax < x ? "scaleX(-1)" : "none";
    };
    rt.style.strokeDashoffset = "1";
    put(0);
    setOn(0);
    setDelivered(false);
    if (!live) return;
    const timers: number[] = [];
    let frame = 0;
    let off = false;
    const later = (f: () => void, ms: number) => timers.push(window.setTimeout(() => !off && f(), ms));
    later(() => setOn(1), 900);
    later(() => setOn(2), 1500);
    later(() => setOn(3), 2100);
    later(() => {
      const t0 = performance.now();
      const step = (t: number) => {
        if (off) return;
        const p = Math.min(1, (t - t0) / 3600);
        const e = ease(p);
        put(e);
        rt.style.strokeDashoffset = String(1 - e);
        if (p < 1) frame = requestAnimationFrame(step);
        else {
          setOn(4);
          setDelivered(true);
        }
      };
      frame = requestAnimationFrame(step);
    }, 2300);
    return () => {
      off = true;
      timers.forEach(clearTimeout);
      cancelAnimationFrame(frame);
    };
  }, [live]);

  return (
    <div className={`sp-mp sp-card !p-2.5 ${delivered ? "dlv" : ""}`}>
      <div className="relative overflow-hidden rounded-[15px] [aspect-ratio:400/185]">
        <img src="/signup/amman-map.svg" alt="" className="absolute inset-0 block h-full w-full" />
        <svg viewBox="0 0 400 185" className="absolute inset-0 block h-full w-full" aria-hidden>
          <path d={AMMAN_ROUTE} fill="none" stroke="#fff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
          <path ref={route} className="sp-rt" pathLength={1} d={AMMAN_ROUTE} />
        </svg>
        <span dir="ltr" className="absolute bottom-1 right-1.5 z-[4] rounded bg-white/75 px-[5px] py-px font-[family-name:var(--font-plex)] text-[8.5px] leading-snug text-[var(--sp-sub)]">
          © OpenStreetMap
        </span>
        <span className="sp-mk" style={SHOP_AT}>
          <Shop door={false} />
        </span>
        <span className="sp-mk sp-mk--home" style={HOME_AT}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" />
            <path d="M3 10a2 2 0 0 1 .71-1.53l7-6a2 2 0 0 1 2.58 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
          </svg>
          <i />
        </span>
        <span ref={van} className="sp-van">
          <Truck />
        </span>
        <span className="sp-meta">
          <i />
          <span>{delivered ? c.delivered : c.eta}</span>
        </span>
      </div>
      <div className="flex items-center gap-[11px] px-1.5 pb-1 pt-3">
        <span className="grid h-9 w-9 flex-none place-items-center rounded-[11px] bg-[rgb(var(--brand-mist))] text-[rgb(var(--brand-deep))]">
          <Truck className="h-[19px] w-[19px] rtl:-scale-x-100" />
        </span>
        <span>
          <b className="block font-sans text-[14.5px] font-bold leading-snug">{c.courier}</b>
          <small className="text-[12.5px] text-[var(--sp-sub)]">{c.order}</small>
        </span>
      </div>
      <ol className="sp-stp" style={{ "--s": Math.max(0, on - 1) / 3 } as React.CSSProperties}>
        <i className="sp-stpline">
          <i />
        </i>
        {c.steps.map((s, i) => (
          <li key={i} className={on > i ? "on" : ""}>
            <span className="sp-sd">
              <Tick />
            </span>
            <b>{s.label}</b>
            <time>{i === c.steps.length - 1 && !delivered ? "—" : s.time}</time>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function SignupPanel() {
  const { lang } = usePrefs();
  const c = content[lang].signup.side;
  const steps = content[lang].onboarding.tasks.map((t) => t.title);
  const [page, setPage] = useState(0);
  /* bumped by a story bar, so pressing the page already shown starts it again */
  const [run, setRun] = useState(0);
  /* the panel only shows (and only moves) on wide screens */
  const [wide, setWide] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const rm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const check = () => {
      setWide(mq.matches);
      setReduced(rm.matches);
    };
    check();
    mq.addEventListener("change", check);
    return () => mq.removeEventListener("change", check);
  }, []);

  /* each page plays for its own time, then the next one; after the last it starts again from the first */
  useEffect(() => {
    if (!wide || reduced) return;
    const t = window.setTimeout(() => setPage((p) => (p + 1) % DUR.length), DUR[page]);
    return () => clearTimeout(t);
  }, [page, run, wide, reduced]);

  const pages = [
    { kicker: c.race.kicker, heading: c.race.heading, caption: c.race.caption },
    { kicker: c.pay.kicker, heading: c.pay.heading, caption: c.pay.caption },
    { kicker: c.ship.kicker, heading: c.ship.heading, caption: c.ship.caption },
  ];

  return (
    <aside
      data-lang-slide
      aria-hidden
      className="sp sticky top-3 m-3 ms-0 hidden h-[calc(100vh-24px)] min-h-[620px] flex-col items-center overflow-hidden rounded-[28px] bg-page px-9 pb-[30px] pt-10 text-center text-fg [isolation:isolate] lg:flex"
    >
      <span className="sp-pat" />
      <div className="relative w-full max-w-[440px] flex-1">
        {pages.map((p, i) => {
          const live = wide && page === i;
          return (
            <section key={i} className={`sp-sl ${page === i ? "on" : ""}`}>
              <Heading kicker={p.kicker} heading={p.heading} />
              <div className="sp-art">
                {i === 0 && <Race key={run} live={live} c={c.race} titles={steps} />}
                {i === 1 && <Pay key={run} live={live} c={c.pay} />}
                {i === 2 && <Ship key={run} live={live} c={c.ship} />}
              </div>
              <p className="sp-in sp-cap m-0 mt-7 text-[15px] text-muted">{p.caption}</p>
            </section>
          );
        })}
      </div>
      <div className="mt-5 flex w-full max-w-[240px] gap-1.5">
        {DUR.map((d, i) => (
          <button
            key={i === page ? `on-${run}-${page}` : i}
            type="button"
            tabIndex={-1}
            onClick={() => {
              setPage(i);
              setRun((r) => r + 1);
            }}
            className={`sp-dot h-3.5 flex-1 cursor-pointer border-0 bg-transparent py-[5px] ${i < page ? "done" : i === page ? "on" : ""}`}
            style={{ "--dur": `${d}ms` } as React.CSSProperties}
          >
            <i />
          </button>
        ))}
      </div>
    </aside>
  );
}
