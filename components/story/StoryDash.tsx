"use client";

import type { Lang } from "../content";
import { pictureProps } from "../picture";
import type { Payment } from "../safeOrder";
import { Shot } from "../Sections";
import { initialOf } from "../safe";
import { CARD, COL_W, ORDERS_PAGE, ORDERS_SHOT, PRODUCTS_PAGE, PRODUCTS_SHOT } from "./dashShots";
import { BUYERS, STORY } from "./storyContent";
import { PayMarks } from "./StoryStore";
import { money, wordsOn, type ShownProduct, type ShownStore } from "./useStory";

/* The dashboard's own pages in the story: real screenshots (dashShots.ts) with the visitor's products and his store's
   orders drawn where the page has them, as the page draws them (products.css .pp-r, orders.css .ob-card). Everything over
   the picture is in `em`, ten of the page's pixels each, so it stays in place at any size (story.css .sd). */

const at = ([l, t, w, h]: readonly [number, number, number, number]) => ({ left: `${l / 10}em`, top: `${t / 10}em`, width: `${w / 10}em`, height: `${h / 10}em` });

function Avatar({ store, box }: { store: ShownStore; box: readonly [number, number, number, number] }) {
  return (
    <span className="sd-av" style={at(box)}>
      <b>{initialOf(store.name)}</b>
    </span>
  );
}

/** The Products page: his products land in the list one after another, and each row follows what he types */
export function ProductsPage({ store, lang, on }: { store: ShownStore; lang: Lang; on: boolean }) {
  const s = PRODUCTS_SHOT[lang];
  const t = STORY.products;
  return (
    <div className={`sd${on ? " is-on" : ""}`} aria-hidden="true" style={{ "--c": store.color, "--on": wordsOn(store.color) } as React.CSSProperties}>
      <div className="sd-in" style={{ "--W": PRODUCTS_PAGE.w } as React.CSSProperties}>
        <Shot name={`story-products-${lang}`} widths={PRODUCTS_PAGE.widths} fallback={1200} sizes="(max-width: 900px) 580px, 600px" alt="" width={PRODUCTS_PAGE.w} height={PRODUCTS_PAGE.h} />
        <Avatar store={store} box={s.avatar} />
        <b className="sd-n" style={at(s.count)}>{on ? store.products.length : 0}</b>
        <ul style={at(s.row)}>
          {store.products.map((p, i) => (
            <li key={p.id} style={{ "--i": i } as React.CSSProperties}>
              <i />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img data-drop={p.id} {...pictureProps(p.image, "48px")} alt="" style={{ objectPosition: p.focus }} />
              <span>
                <b>{p.name}</b>
                <small>{[p.kind, p.qty && t.left[lang].replace("{n}", p.qty)].filter(Boolean).join(" · ") || "–"}</small>
                <em>{p.price ? money(p.price, lang) : "–"}</em>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** The orders the board shows: when each arrives (`in`) and moves on to the next columns, in ticks of the scroll. The first
    three are the ones the store's notifications told of (StoryJordan.tsx) */
const ORDERS = [
  { in: 1, moves: [3, 5, 7], far: false },
  { in: 2, moves: [5, 7], far: true },
  { in: 4, moves: [7], far: false },
  { in: 6, moves: [], far: false },
  { in: 8, moves: [], far: true },
];
export const BOARD_TICKS = 8;
const FIRST_NUMBER = 1001;

export type MadeOrder = { p: ShownProduct; pay: Payment | null };
/** The nth order: a product and a way to pay of his, in turn */
export const orderOf = (store: ShownStore, n: number): MadeOrder => ({ p: store.products[n % store.products.length], pay: store.pays.length ? store.pays[n % store.pays.length] : null });

/** The Orders page: orders drop into the board and move along it as `tick` goes from 0 to BOARD_TICKS */
export function OrdersPage({ store, lang, tick }: { store: ShownStore; lang: Lang; tick: number }) {
  const s = ORDERS_SHOT[lang];
  const t = STORY.jordan;
  /* as the dashboard does: a CliQ transfer waits to be reviewed first (column 1), the others are new (0) */
  const cards = ORDERS.map((o, n) => {
    const moved = o.moves.filter((m) => tick >= m).length;
    const order = orderOf(store, n);
    return { ...o, ...order, n, here: tick >= o.in, col: moved ? 1 + moved : order.pay === "cliq" ? 1 : 0 };
  });
  const inCol = (c: number) => cards.filter((o) => o.here && o.col === c);
  return (
    <div className="sd" role="img" aria-label={t.boardAlt[lang]}>
      <div className="sd-in" style={{ "--W": ORDERS_PAGE.w, "--top": s.top - 58, "--pan": tick >= 5 ? 62 : 28 } as React.CSSProperties}>
        <Shot name={`story-orders-${lang}`} widths={ORDERS_PAGE.widths} fallback={1200} sizes="(max-width: 900px) 820px, 860px" alt="" width={ORDERS_PAGE.w} height={ORDERS_PAGE.h} />
        <Avatar store={store} box={s.avatar} />
        <span className="sd-shop" style={at(s.name)}>{store.name}</span>
        {tick > 0 && <b key={tick} className="sd-bell" style={at(s.bell)}>{cards.filter((o) => o.here).length}</b>}
        {s.cols.map((x, c) => (
          <b key={x} className="sd-n sd-n--col" style={at([lang === "ar" ? x + 14 : x + COL_W - 34, s.top + 14, 20, 21])}>{inCol(c).length}</b>
        ))}
        {cards.map((o) => {
          /* the newest on top, as the board sorts them */
          const below = inCol(o.col).filter((x) => x.n > o.n).length;
          const x = s.cols[o.col] + CARD.x, y = s.top + CARD.y + below * CARD.step;
          return (
            <div key={o.n} className={`sd-card${o.here ? " is-here" : ""}`} style={{ width: `${CARD.w / 10}em`, height: `${CARD.h / 10}em`, transform: `translate(${x / 10}em, ${y / 10}em)` }}>
              <div>
                <span>
                  <bdi dir="ltr">#{FIRST_NUMBER + o.n}</bdi>
                  <span>{(o.col > 1 ? t.today : t.now)[lang]}</span>
                </span>
                <span>
                  <b>{BUYERS[o.n][lang]}</b>
                  <strong>{o.p.price ? money(o.p.price, lang) : ""}</strong>
                </span>
                <span>
                  <span>{(o.far ? STORY.jordan.zarqa : STORY.jordan.amman)[lang]}</span>
                  {o.pay && <i><PayMarks way={o.pay} one /></i>}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
