"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { Lang } from "../content";
import type { Payment } from "../safeOrder";
import { hasDoubleDash, imageRules, isNewSlug, SLUG_RULE, slugDropped, slugDroppedText, typedSlug, uploadProblemText } from "../safe";
import { ACCOUNT_LIMITS, reservedSlugError } from "../safeAccount";
import { SWATCHES } from "../storeSwatches";
import { pictureProps } from "../picture";
import { PayMarks } from "./StoryStore";
import { KINDS, sampleOf, samplesFor, STORY } from "./storyContent";
import type { Change } from "./useStory";
import { DEFAULT_COLOR, MAX_STORY_PRODUCTS, SELLS_MAX, type Kind, type StoryDraft } from "./storyDraft";

/* The story's steps after the store's name, each beside the same store (Story.tsx): what he sells, its link, products, colour and words,
   and ways to pay. Every field is the setup's own kind of field, with the setup's own rules, since what is entered here
   becomes the new store's setup (carryDraft.ts). Nothing is required: whoever only scrolls sees sample products. */

type StepProps = { lang: Lang; draft: StoryDraft; change: Change };

const Check = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m6 12.5 4 4 8-9" />
  </svg>
);

export function KindStep({ lang, draft, change }: StepProps) {
  const t = STORY.kind;
  const id = useId();
  const toggle = (k: Kind) => change({ kinds: KINDS.map((x) => x.id).filter((x) => (x === k ? !draft.kinds.includes(k) : draft.kinds.includes(x))) });
  return (
    <>
      <h2 className="st-h">{t.title[lang]}</h2>
      <p className="st-p">{t.body[lang]}</p>
      <div className="st-kinds" role="group" aria-label={t.group[lang]}>
        {KINDS.map((k) => (
          <button key={k.id} type="button" aria-pressed={draft.kinds.includes(k.id)} onClick={() => toggle(k.id)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img {...pictureProps(k.image, "64px")} alt="" loading="lazy" style={{ objectPosition: k.focus }} />
            <span>{k.name[lang]}</span>
            <i><Check /></i>
          </button>
        ))}
      </div>
      <label className="st-label" htmlFor={id}>{t.other[lang]}</label>
      <input id={id} className="st-field" value={draft.sells} placeholder={t.ph[lang]} maxLength={SELLS_MAX} autoComplete="off" onChange={(e) => change({ sells: e.target.value })} />
    </>
  );
}

type LinkState = "" | "short" | "bad" | "reserved" | "checking" | "free" | "taken";

export function LinkStep({ lang, draft, change }: StepProps) {
  const t = STORY.link;
  const id = useId();
  const [slug, setSlug] = useState(draft.slug);
  const [dropped, setDropped] = useState(false);
  const [state, setState] = useState<LinkState>("");
  /* the saved draft arrives after the page is drawn */
  const typed = useRef(false);
  useEffect(() => {
    if (!typed.current) setSlug(draft.slug);
  }, [draft.slug]);

  useEffect(() => {
    if (!slug) return setState("");
    if (slug.length < 3) return setState("short");
    const wellFormed = SLUG_RULE.test(slug) && !hasDoubleDash(slug);
    if (!isNewSlug(slug)) return setState(wellFormed ? "reserved" : "bad");
    setState("checking");
    const stop = new AbortController();
    /* asked once he stops typing; a visitor may ask this (app/api/shop/slug). Nothing is held for him by asking */
    const timer = window.setTimeout(async () => {
      try {
        const r = await fetch(`/api/shop/slug?slug=${encodeURIComponent(slug)}`, { credentials: "same-origin", cache: "no-store", signal: stop.signal });
        const { result } = (await r.json()) as { result?: string };
        setState(result === "available" ? "free" : result === "taken" ? "taken" : result === "reserved" ? "reserved" : "");
      } catch {
        /* not reached: nothing is claimed about the link; it is checked again when the account is made */
        if (!stop.signal.aborted) setState("");
      }
    }, 450);
    return () => {
      stop.abort();
      window.clearTimeout(timer);
    };
  }, [slug]);

  const say = state === "reserved" ? reservedSlugError[lang] : state ? t[state][lang] : "";
  const wrong = state === "taken" || state === "reserved" || state === "bad";
  return (
    <>
      <h2 className="st-h">{t.title[lang]}</h2>
      <p className="st-p">{t.body[lang]}</p>
      <label className="st-label" htmlFor={id}>{t.label[lang]}</label>
      <div className={`st-field st-field--link${wrong ? " is-wrong" : ""}`} dir="ltr">
        <span>bastah.co/</span>
        <input
          id={id}
          value={slug}
          placeholder={t.ph[lang]}
          spellCheck={false}
          autoCapitalize="none"
          autoComplete="off"
          aria-invalid={wrong}
          aria-describedby={`${id}-say`}
          onChange={(e) => {
            typed.current = true;
            const v = typedSlug(e.target.value);
            setDropped(slugDropped(e.target.value));
            setSlug(v);
            /* only a link that can be chosen is kept */
            change({ slug: isNewSlug(v) ? v : "" });
          }}
        />
        {state === "free" && <i className="st-ok"><Check /></i>}
      </div>
      <p id={`${id}-say`} role="status" className={`st-say${wrong ? " is-wrong" : state === "free" ? " is-ok" : ""}`}>
        {say || (dropped ? slugDroppedText[lang] : "")}
      </p>
    </>
  );
}

/* photos in the tray, beside "your photo" */
const TRAY = 7;

/* Arabic digits read as 0-9 */
const digits = (v: string) => v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));

/* the picked photo flies from the tray into its row on the Products page beside it (StoryDash.tsx) */
function fly(from: HTMLElement, id: string) {
  const img = from.querySelector("img");
  if (!img || !("animate" in img) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const a = img.getBoundingClientRect();
  /* once the row is drawn */
  requestAnimationFrame(() => {
    const to = document.querySelector<HTMLElement>(`[data-drop="${CSS.escape(id)}"]`);
    const b = to?.getBoundingClientRect();
    if (!b?.width) return;
    const ghost = img.cloneNode() as HTMLImageElement;
    ghost.className = "st-fly";
    Object.assign(ghost.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px` });
    /* inside the landing page's box: its styles reach nothing outside it */
    (from.closest(".lp") ?? document.body).append(ghost);
    const move = `translate(${b.left - a.left}px, ${b.top - a.top}px) scale(${b.width / a.width})`;
    const mid = `translate(${(b.left - a.left) / 2}px, ${(b.top - a.top) / 2 - 70}px) scale(${(1 + b.width / a.width) / 2})`;
    ghost.animate([{ transform: "none" }, { transform: mid }, { transform: move }], { duration: 620, easing: "cubic-bezier(.45,.05,.3,1)" }).onfinish = () => ghost.remove();
  });
}

export function ProductsStep({ lang, draft, change }: StepProps) {
  const t = STORY.products;
  const id = useId();
  const file = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [problem, setProblem] = useState("");
  const list = draft.products;
  const full = list.length >= MAX_STORY_PRODUCTS;
  const editing = list.find((p) => p.id === open) ?? list[list.length - 1];

  const remove = (pid: string) => {
    change({ products: list.filter((p) => p.id !== pid) });
    setOpen(null);
  };
  const toggle = (sid: string, button: HTMLElement) => {
    setProblem("");
    const s = sampleOf(sid);
    if (!s) return;
    const has = list.find((p) => p.id === sid);
    /* the first press on a chosen one opens it to edit; pressing the open one takes it off the shelf */
    if (has) return editing?.id === sid ? remove(sid) : setOpen(sid);
    if (full) return setProblem(t.full[lang]);
    change({ products: [...list, { id: s.id, image: s.image, name: s.name[lang], price: String(s.price) }] });
    setOpen(sid);
    fly(button, sid);
  };
  const upload = async (f: File | undefined) => {
    if (!f) return;
    setProblem("");
    /* the setup's own picture checks, loaded only for whoever adds a photo */
    const { pickPicture } = await import("../designer/image");
    const r = await pickPicture(f, imageRules.productPhoto, 900, "image/jpeg", 0.82);
    if ("problem" in r) return setProblem(uploadProblemText[r.problem][lang]);
    const pid = `own-${Date.now().toString(36)}`;
    if (!change((d) => ({ products: [...d.products, { id: pid, image: r.url, name: "", price: "" }].slice(0, MAX_STORY_PRODUCTS) }))) return setProblem(t.notKept[lang]);
    setOpen(pid);
  };
  const edit = (patch: { name?: string; price?: string; qty?: string }) => editing && change({ products: list.map((p) => (p.id === editing.id ? { ...p, ...patch } : p)) });
  const own = list.filter((p) => p.id.startsWith("own-"));
  /* what he picked stays in the tray when he changes what he sells */
  const samples = samplesFor(draft.kinds);
  const kept = list.flatMap((p) => (samples.slice(0, TRAY).some((s) => s.id === p.id) ? [] : sampleOf(p.id) ?? []));
  const tray = [...kept, ...samples.filter((s) => !kept.includes(s))].slice(0, TRAY - own.length);

  return (
    <>
      <h2 className="st-h">{t.title[lang]}</h2>
      <p className="st-p">{t.body[lang]}</p>
      <div className="st-tray" role="group" aria-label={t.tray[lang]}>
        {own.map((p) => (
          <button key={p.id} type="button" aria-pressed="true" className={editing?.id === p.id ? "is-open" : ""} onClick={() => setOpen(p.id)} aria-label={p.name || t.own[lang]}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.image} alt="" />
            <i><Check /></i>
          </button>
        ))}
        {tray.map((s) => {
          const on = list.some((p) => p.id === s.id);
          return (
            <button key={s.id} type="button" aria-pressed={on} className={on && editing?.id === s.id ? "is-open" : ""} onClick={(e) => toggle(s.id, e.currentTarget)} aria-label={s.name[lang]}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img {...pictureProps(s.image, "88px")} alt="" loading="lazy" style={{ objectPosition: s.focus }} />
              <i><Check /></i>
            </button>
          );
        })}
        <button type="button" className="st-tray__own" onClick={() => (full ? setProblem(t.full[lang]) : file.current?.click())}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 16V5M7.5 9.5 12 5l4.500 4.500M5 19h14" />
          </svg>
          {t.own[lang]}
        </button>
        <input
          ref={file}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            void upload(f);
          }}
        />
      </div>
      {editing && (
        <div className="st-edit" key={editing.id}>
          <div>
            <label className="st-label" htmlFor={`${id}-n`}>{t.name[lang]}</label>
            <input id={`${id}-n`} className="st-field" value={editing.name} maxLength={ACCOUNT_LIMITS.productName} onChange={(e) => edit({ name: e.target.value })} />
          </div>
          <div>
            <label className="st-label" htmlFor={`${id}-p`}>{t.price[lang]}</label>
            <input
              id={`${id}-p`}
              className="st-field"
              dir="ltr"
              inputMode="decimal"
              value={editing.price}
              maxLength={9}
              onChange={(e) => {
                /* only an amount can be typed */
                const v = digits(e.target.value).replace(/[٫,]/g, ".");
                if (/^\d*\.?\d{0,3}$/.test(v)) edit({ price: v });
              }}
            />
          </div>
          <div>
            <label className="st-label" htmlFor={`${id}-q`}>{t.qty[lang]}</label>
            <input
              id={`${id}-q`}
              className="st-field"
              dir={editing.qty ? "ltr" : undefined}
              inputMode="numeric"
              value={editing.qty ?? ""}
              placeholder={t.qtyPh[lang]}
              maxLength={5}
              onChange={(e) => {
                const v = digits(e.target.value);
                if (/^\d*$/.test(v)) edit({ qty: v });
              }}
            />
          </div>
          <button type="button" className="st-link" onClick={() => remove(editing.id)}>{t.remove[lang]}</button>
        </div>
      )}
      <p role="status" className="st-say">{problem}</p>
    </>
  );
}

export function LookStep({ lang, draft, change }: StepProps) {
  const t = STORY.look;
  const id = useId();
  const color = draft.color || DEFAULT_COLOR;
  return (
    <>
      <h2 className="st-h">{t.title[lang]}</h2>
      <p className="st-p">{t.body[lang]}</p>
      <div className="st-sw" role="group" aria-label={t.color[lang]}>
        {SWATCHES.map((c) => (
          <button key={c} type="button" aria-pressed={c === color} aria-label={c} style={{ background: c }} onClick={() => change({ color: c })} />
        ))}
        <label className="st-sw__any" style={{ "--c": SWATCHES.includes(color) ? "transparent" : color } as React.CSSProperties}>
          <span className="sr-only">{t.color[lang]}</span>
          <input type="color" value={color} onChange={(e) => change({ color: e.target.value })} />
        </label>
      </div>
      <label className="st-label" htmlFor={id}>{t.about[lang]}</label>
      <input id={id} className="st-field" value={draft.about} placeholder={t.ph[lang]} maxLength={90} onChange={(e) => change({ about: e.target.value, aboutLang: lang })} />
    </>
  );
}

const WAYS: Payment[] = ["cliq", "card", "cash"];

export function PayStep({ lang, draft, change }: StepProps) {
  const t = STORY.pay;
  const on = draft.pays ?? WAYS;
  return (
    <>
      <h2 className="st-h">{t.title[lang]}</h2>
      <p className="st-p">{t.body[lang]}</p>
      <div className="st-pays">
        {WAYS.map((w) => (
          <button key={w} type="button" role="switch" aria-checked={on.includes(w)} onClick={() => change({ pays: WAYS.filter((x) => (x === w ? !on.includes(w) : on.includes(x))) })}>
            <span>{t[w][lang]}</span>
            <PayMarks way={w} />
            <i />
          </button>
        ))}
      </div>
    </>
  );
}
