"use client";

import { useEffect, useRef, useState } from "react";
import { usePrefs } from "../Prefs";
import { CITIES, HOME_CITY, JORDAN, MAP_BOX } from "./jordanMap";
import { STORY } from "./storyContent";
import { BOARD_TICKS, orderOf, OrdersPage } from "./StoryDash";
import { pictureProps } from "../picture";
import { Awning, PayMarks, StoryStore } from "./StoryStore";
import { money, useShownStore, useStory, wordsOn } from "./useStory";

/* The story's last scene, in three acts, each order in it a product he put in his store and a way to pay he switched on:
   the store is live and the first purchases pop up beside it; his dashboard's Orders page comes up and the same orders land
   on its board and move along it (StoryDash.tsx); the store shrinks into a stall in Amman and orders arrive from one city
   after another. It follows the scroll both ways (nothing plays by itself). With less motion asked for, the finished board
   and map are simply shown. */

/* how far through the scene each thing happens (0 to 1) */
const FIRST = [0.03, 0.08, 0.13]; /* the first purchases */
const BOARD = { from: 0.19, up: 0.25, first: 0.27, last: 0.5, leave: 0.54, gone: 0.59 };
const MAP = { from: 0.6, shrunk: 0.69, last: 0.95 };
type Act = "live" | "board" | "map";
const between = (p: number, a: number, b: number) => Math.min(1, Math.max(0, (p - a) / (b - a)));
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
const STOPS = [{ ...HOME_CITY, id: "amman" as const, en: STORY.jordan.amman.en, ar: STORY.jordan.amman.ar, side: "r" as const, dy: undefined, minor: false }, ...CITIES];
/* the notifications kept on screen */
const KEEP = 4;

/** a road from Amman, bowed a little so the nearby ones don't lie on each other */
function road(c: { x: number; y: number }, i: number) {
  const mx = (HOME_CITY.x + c.x) / 2, my = (HOME_CITY.y + c.y) / 2;
  const dx = c.x - HOME_CITY.x, dy = c.y - HOME_CITY.y;
  const bow = i % 2 ? 0.22 : -0.22;
  return `M${HOME_CITY.x} ${HOME_CITY.y}Q${(mx - dy * bow).toFixed(1)} ${(my + dx * bow).toFixed(1)} ${c.x} ${c.y}`;
}

export function StoryJordan() {
  const { lang } = usePrefs();
  const { draft } = useStory();
  const store = useShownStore(draft, lang);
  const t = STORY.jordan;
  const scene = useRef<HTMLElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const home = useRef<SVGCircleElement>(null);
  const win = useRef<HTMLDivElement>(null);
  /* orders so far, 0 to STOPS.length; everything before the script runs (and with less motion): the finished picture */
  const [orders, setOrders] = useState(STOPS.length);
  const [act, setAct] = useState<Act>("map");
  const [first, setFirst] = useState(FIRST.length);
  const [tick, setTick] = useState(BOARD_TICKS);
  const [still, setStill] = useState(true);

  useEffect(() => {
    const el = scene.current, pn = panel.current, dot = home.current, w = win.current;
    if (!el || !pn || !dot || !w) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setStill(false);
    let raf = 0;
    /* from the middle of the store's window to Amman, measured with nothing moved */
    const measure = () => {
      const p = pn.getBoundingClientRect();
      const a = dot.getBoundingClientRect();
      pn.style.setProperty("--dx", `${a.left + a.width / 2 - (p.left + w.offsetLeft)}px`);
      pn.style.setProperty("--dy", `${a.top + a.height / 2 - (p.top + w.offsetTop)}px`);
    };
    const draw = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - pn.offsetHeight)));
      pn.style.setProperty("--e", ease(between(p, MAP.from, MAP.shrunk)).toFixed(4));
      /* the Orders page: 1 below the screen, 0 in place, then away the other way */
      pn.style.setProperty("--in", (1 - ease(between(p, BOARD.from, BOARD.up))).toFixed(4));
      pn.style.setProperty("--out", ease(between(p, BOARD.leave, BOARD.gone)).toFixed(4));
      setAct(p < BOARD.from + 0.02 ? "live" : p < BOARD.gone - 0.01 ? "board" : "map");
      setFirst(FIRST.filter((x) => p >= x).length);
      setTick(p < BOARD.first ? 0 : Math.min(BOARD_TICKS, 1 + Math.floor(between(p, BOARD.first, BOARD.last) * (BOARD_TICKS - 1) + 0.001)));
      setOrders(p < MAP.shrunk ? 0 : Math.min(STOPS.length, 1 + Math.floor(between(p, MAP.shrunk, MAP.last) * (STOPS.length - 1) + 0.001)));
    };
    const ask = () => (raf ||= requestAnimationFrame(draw));
    const resize = () => {
      measure();
      ask();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(pn);
    resize();
    window.addEventListener("scroll", ask, { passive: true });
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", ask);
    };
  }, []);

  const map = act === "map";
  /* the first purchases, from near home, are the board's first; then one from each city */
  const made = map ? STOPS.slice(0, orders).map((c, i) => ({ key: `m${i}`, city: c[lang], ...orderOf(store, i) })) : FIRST.slice(0, first).map((_, i) => ({ key: `f${i}`, city: (i === 1 ? t.zarqa : t.amman)[lang], ...orderOf(store, i) }));
  const sales = made.reduce((n, o) => n + o.p.price, 0);
  const spread = still || orders > 0;

  return (
    <section ref={scene} className={`sj${still ? " is-still" : ""}`} aria-label={t.title[lang]} style={{ "--c": store.color, "--on": wordsOn(store.color) } as React.CSSProperties}>
      <div ref={panel} className={`sj-panel${spread ? " is-spread" : ""}`} data-act={act}>
        <div className="wrap sj-grid">
          <div className="sj-words">
            <div className={`sj-say${act === "live" ? " is-on" : ""}`}>
              <h2>{t.live[lang].replace("{name}", store.name)}</h2>
              <p>{t.liveBody[lang]}</p>
            </div>
            <div className={`sj-say${act === "board" ? " is-on" : ""}`}>
              <h2>{t.board[lang]}</h2>
              <p>{t.boardBody[lang]}</p>
            </div>
            <div className={`sj-say sj-after${map ? " is-on" : ""}`}>
              <h2>{t.title[lang]}</h2>
              <p>{t.body[lang]}</p>
              <dl>
                <div>
                  <dt>{t.orders[lang]}</dt>
                  <dd>{orders}</dd>
                </div>
                <div>
                  <dt>{t.sales[lang]}</dt>
                  <dd>{money(sales, lang)}</dd>
                </div>
              </dl>
              <small>{t.note[lang]}</small>
            </div>
          </div>
          <div className="sj-map">
            <svg viewBox={`0 0 ${MAP_BOX.w} ${MAP_BOX.h}`} role="img" aria-label={t.mapAlt[lang]}>
              <path className="sj-land" d={JORDAN} />
              {CITIES.map((c, i) => (
                <path key={c.id} className={`sj-road${orders > i + 1 ? " is-on" : ""}`} d={road(c, i)} pathLength={1} />
              ))}
              {STOPS.map((c, i) => (
                <g key={c.id} className={`sj-city${orders > i ? " is-on" : ""}${c.minor ? " is-minor" : ""}`} transform={`translate(${c.x} ${c.y})`}>
                  <circle className="sj-ring" r="15" />
                  <circle className="sj-dot" r={i ? 5 : 7} />
                  <text x={i ? (c.side === "l" ? -13 : 13) : 24} y={i ? (c.dy ?? 5) : 17} textAnchor={c.side === "l" ? "end" : "start"} direction="ltr">
                    {c[lang]}
                  </text>
                </g>
              ))}
              <circle ref={home} cx={HOME_CITY.x} cy={HOME_CITY.y} r="1" fill="none" />
            </svg>
            <span className="sj-stall" style={{ left: `${(HOME_CITY.x / MAP_BOX.w) * 100}%`, top: `${(HOME_CITY.y / MAP_BOX.h) * 100}%` }} aria-hidden="true">
              <Awning />
            </span>
          </div>
          <ul className="sj-notes" aria-hidden="true">
            {made.slice(-KEEP).reverse().map(({ key, city, p, pay }) => (
              <li key={key}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img {...pictureProps(p.image, "52px")} alt="" width={52} height={52} style={{ objectPosition: p.focus }} />
                <div>
                  <small>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/brand/bastah-app-icon-lavender.svg" alt="" width={16} height={16} />
                    <span>{store.name}</span> · {t.now[lang]}
                  </small>
                  <p>
                    <b>{t.order[lang]} {city}</b>
                    <strong>{p.price ? `+${money(p.price, lang)}` : ""}</strong>
                  </p>
                  <p>
                    <em>{p.name}</em>
                    {pay && <PayMarks way={pay} />}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div ref={win} className="sj-store">
          <span className="sj-live">{t.badge[lang]}</span>
          <StoryStore store={store} lang={lang} scene={4} />
        </div>
        <div className="sj-dash">
          <OrdersPage store={store} lang={lang} tick={tick} />
        </div>
      </div>
    </section>
  );
}
