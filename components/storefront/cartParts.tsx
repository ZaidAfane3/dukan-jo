"use client";

import { useEffect, useRef, useState } from "react";
import type { Lang } from "../content";
import { colourName } from "../safeOrder";
import { roundFils } from "../moneyText";
import type { CartReward } from "../discounts";
import type { Coupon } from "../records";
import { lineStock } from "./basketKeys";
import { priceOf } from "./parts";
import type { StoreProduct } from "./useStoreData";

/* Parts of the cart page that only some themes have (theme.fx, config.ts): the size and colour of a line changed in the
   cart itself (cartPick), the steps of what a bigger basket gets (cartRewards), and the note for the store (cartNote). */

type Choice = { size?: string; colour?: string };

/** The size and the colour of a line as buttons: the other one is kept where it is in stock, and one with nothing left can't be picked.
    A product with one size and one colour has nothing to change (LineChoice says them). */
export const canPick = (p: StoreProduct): boolean => (p.sizes?.length ?? 0) > 1 || (p.colours?.length ?? 0) > 1;
export function LinePicks({ p, size, colour, lang, onPick }: { p: StoreProduct; size?: string; colour?: string; lang: Lang; onPick: (to: Choice) => void }) {
  const box = useRef<HTMLDivElement>(null);
  /* the line is drawn again under its new size: the keyboard stays on what he picked */
  const group = (kind: "size" | "colour", title: string, list: { key: string; name: string; hex?: string }[]) => list.length > 0 && (
    <div data-sf-pick={kind} role="group" aria-label={`${title}: ${p.name}`}>
      <p>{title}</p>
      <div>
        {list.map((o) => {
          /* a colour without this size left comes in its first size that has some, so every colour in stock can be picked */
          const own = lineStock(p, size, o.key) > 0 ? size : p.sizes?.find((z) => lineStock(p, z.name, o.key) > 0)?.name ?? size;
          const to: Choice = kind === "size" ? { size: o.key, colour } : { size: own, colour: o.key };
          const on = (kind === "size" ? size : colour) === o.key;
          const left = lineStock(p, to.size, to.colour) > 0;
          return (
            <button key={o.key} type="button" aria-pressed={on} disabled={!on && !left} data-pick={`${p.id}:${kind}:${o.key}`} onClick={() => {
              if (on) return;
              const list = box.current?.closest("ul");
              onPick(to);
              requestAnimationFrame(() => [...(list?.querySelectorAll<HTMLElement>("[data-pick]") ?? [])].find((x) => x.dataset.pick === `${p.id}:${kind}:${o.key}` && x.getAttribute("aria-pressed") === "true")?.focus({ preventScroll: true }));
            }}>
              {o.hex && <span aria-hidden style={{ background: o.hex }} />}
              <bdi>{o.name}</bdi>
            </button>
          );
        })}
      </div>
    </div>
  );
  return (
    <div ref={box} data-sf-picks="">
      {group("colour", lang === "ar" ? "اللون" : "Colour", (p.colours ?? []).map((c) => ({ key: c.id, name: colourName(c, lang), hex: c.hex })))}
      {group("size", lang === "ar" ? "المقاس" : "Size", (p.sizes ?? []).map((z) => ({ key: z.name, name: z.name })))}
    </div>
  );
}

const line = { fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, viewBox: "0 0 24 24", width: 22, height: 22, "aria-hidden": true };

/** What a bigger basket gets, one step beside the other: the store's own automatic discounts and its free delivery, never
    an offer it does not have. `left`: how much more the step asks for (0: he has it). */
export function RewardSteps({ steps, lang, amount }: { steps: (CartReward & { left: number })[]; lang: Lang; amount: (n: number) => string }) {
  if (!steps.length) return null;
  const name = (s: CartReward) => (s.gives === "ship" ? (lang === "ar" ? "توصيل مجاني" : "Free delivery") : lang === "ar" ? `خصم ${s.percent ? `${s.percent}%` : amount(s.off ?? 0)}` : `${s.percent ? `${s.percent}%` : amount(s.off ?? 0)} off`);
  const next = steps.find((s) => s.left > 0);
  return (
    <section data-sf-rewards="" aria-label={lang === "ar" ? "مكافآت السلة" : "Cart rewards"}>
      <p role="status">
        {next ? (lang === "ar" ? <>باقي <b>{amount(next.left)}</b> وتحصل على {name(next)}</> : <>Add <b>{amount(next.left)}</b> more to get {next.gives === "ship" ? "free delivery" : name(next)}</>) : lang === "ar" ? "حصلت على كل مكافآت السلة" : "You have every reward of this cart"}
      </p>
      <ol>
        {steps.map((s) => (
          <li key={s.id} data-on={s.left <= 0 ? "" : undefined} data-next={s === next ? "" : undefined} style={{ "--done": `${Math.round((1 - s.left / s.min) * 100)}%` } as React.CSSProperties}>
            <span aria-hidden>
              {s.left <= 0 ? <svg {...line}><path d="m5 12 4 4 10-10" /></svg> : s.gives === "ship" ? <svg {...line}><path d="M3 6h11v10H3zM14 9h4l3 3v4h-7M7.5 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM17.5 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" /></svg> : <svg {...line}><path d="M18 6 6 18M8 9a1 1 0 1 0 0-2 1 1 0 0 0 0 2ZM16 17a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z" /></svg>}
            </span>
            <strong>{name(s)}</strong>
            <small>{s.left <= 0 ? (lang === "ar" ? "حصلت عليه" : "You have it") : s === next ? (lang === "ar" ? `باقي لك ${amount(s.left)}` : `${amount(s.left)} left`) : lang === "ar" ? `من ${amount(s.min)}` : `From ${amount(s.min)}`}</small>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The note for the store, written in the cart: the same note the checkout asks for. `fold`: behind its own title */
export function CartNote({ value, onChange, title, max, fold }: { value: string; onChange: (v: string) => void; title: string; max: number; fold: boolean }) {
  const [open, setOpen] = useState(!!value);
  useEffect(() => { if (value) setOpen(true); }, [value]);
  const box = <textarea id="cart-note" value={value} onChange={(e) => onChange(e.target.value)} rows={4} maxLength={max} aria-label={fold ? title : undefined} />;
  return fold ? (
    <div data-sf-cartnote="fold">
      <button type="button" aria-expanded={open} aria-controls="cart-note-box" onClick={() => setOpen((x) => !x)}><span>{title}</span><svg {...line} width={16} height={16}><path d="m6 9 6 6 6-6" /></svg></button>
      <div id="cart-note-box" hidden={!open}>{box}</div>
    </div>
  ) : (
    <div data-sf-cartnote="open"><label htmlFor="cart-note">{title}</label>{box}</div>
  );
}

/** The offers a ready theme's preview shows in its cart where the store looking at it has none of its own: a percent off,
    then free delivery, at amounts that fit the sample's prices. Never in a merchant's store (StorefrontTheme.tsx). */
export function sampleOffers(products: StoreProduct[]): Coupon[] {
  const prices = products.map(priceOf).filter((n) => n > 0).sort((a, b) => a - b);
  if (!prices.length) return [];
  const mid = prices[Math.floor(prices.length / 2)];
  const step = mid >= 20 ? 25 : 5;
  const at = (times: number) => roundFils(Math.max(step, Math.round((mid * times) / step) * step));
  const base = { type: 0, name: "", code: "", start: "", end: "", limit: 0, validDays: 0, used: 0, active: true, method: "auto" } as const;
  const both = { comb: { prod: true, order: true, ship: true } };
  return [
    { ...base, ...both, id: "sample-order", kind: "percent", value: 10, minOrder: at(2), dtype: "order", name: "10%" },
    { ...base, ...both, id: "sample-ship", type: 1, kind: "shipping", value: 0, minOrder: at(4), dtype: "ship" },
  ] as Coupon[];
}
