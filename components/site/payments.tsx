"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Icon } from "@/components/Nav";
import { merchantMoney } from "@/components/moneyText";
import { useSiteLang } from "@/components/useSiteContent";
import { PageCta, PageFaq, PageHero } from "./parts";
import { PAYMENTS } from "./paymentsContent";
import { PayArt, ShotBrowser, SiteRows, TextRow } from "./solutionsAParts";
import "./solutions-a.css";

/* The Payments page (/solutions/payments, /en/solutions/payments): the approved mock-up's sections, in its order: the
   top, the orders page in a browser frame, the ways to pay at checkout and the payments report, the questions and the
   closing banner. Words in ./paymentsContent.ts. */

const CASH = (
  <Icon>
    <path d="M22 17L22 7C22 5.8954 21.1046 5 20 5L4 5C2.8954 5 2 5.8954 2 7L2 17C2 18.1046 2.8954 19 4 19L20 19C21.1046 19 22 18.1046 22 17ZM14 12C14 13.1046 13.1046 14 12 14C10.8954 14 10 13.1046 10 12C10 10.8954 10.8954 10 12 10C13.1046 10 14 10.8954 14 12ZM17 9L18 9M7 15L6 15" />
  </Icon>
);
/* the ways' logos (public/landing/logos), at the mock-up's sizes: in the picker, and small in the report */
const LOGO = {
  visa: { src: "/landing/logos/visa-t.png", big: [74, 24], small: [46, 15] },
  ap: { src: "/landing/logos/applepay-t.png", big: [64, 26], small: [40, 16] },
  cliq: { src: "/landing/logos/cliq-t.png", big: [59, 26], small: [38, 17] },
} as const;
/* the report's colours, one per way to pay */
const COLOUR = { visa: "#1a1f71", ap: "var(--ink)", cliq: "var(--brand)", cod: "var(--good)" } as const;

type Way = "visa" | "ap" | "cliq" | "cod";
const WAYS: Way[] = ["visa", "ap", "cliq", "cod"];

/** "Choose a payment method" with the order's total and its button, as in the mock-up: a click (or the arrow keys)
    picks a way and the button's words follow it. Until the visitor picks one, the choice moves from way to way by
    itself while the card is on screen, and the button presses itself after the last (not with reduced motion). */
function PayPicker({ logo }: { logo: (k: Way) => React.ReactNode }) {
  const lang = useSiteLang();
  const w = PAYMENTS.picker;
  const [sel, setSel] = useState<Way>("visa");
  const [done, setDone] = useState(false);
  const [press, setPress] = useState(false);
  const auto = useRef(true);
  const card = useRef<HTMLDivElement>(null);
  const opts = useRef<Record<Way, HTMLSpanElement | null>>({ visa: null, ap: null, cliq: null, cod: null });
  const [hl, setHl] = useState<React.CSSProperties | null>(null);

  /* the highlight sits on the chosen way, and moves with the window's size */
  useLayoutEffect(() => {
    const place = () => {
      const o = opts.current[sel];
      if (o) setHl({ width: o.offsetWidth, height: o.offsetHeight, transform: `translate(${o.offsetLeft}px,${o.offsetTop}px)` });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [sel]);

  /* the choice moving by itself while the card is on screen */
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window) || !card.current) return;
    let timer = 0;
    let k = 0;
    const tick = () => {
      if (!auto.current) return;
      k = (k + 1) % WAYS.length;
      setDone(false);
      setSel(WAYS[k]);
      if (k === WAYS.length - 1) {
        timer = window.setTimeout(() => {
          if (!auto.current) return;
          setPress(true);
          timer = window.setTimeout(() => {
            setPress(false);
            if (!auto.current) return;
            setDone(true);
            timer = window.setTimeout(tick, 2200);
          }, 260);
        }, 1400);
      } else timer = window.setTimeout(tick, 1600);
    };
    const io = new IntersectionObserver(
      (es) =>
        es.forEach((e) => {
          window.clearTimeout(timer);
          /* the button's short press is ended by the timer just cleared */
          setPress(false);
          if (e.isIntersecting && auto.current) timer = window.setTimeout(tick, 1200);
        }),
      { threshold: 0.5 },
    );
    io.observe(card.current);
    return () => {
      io.disconnect();
      window.clearTimeout(timer);
    };
  }, []);

  const pick = (k: Way) => {
    auto.current = false;
    setDone(false);
    setSel(k);
  };
  const keys = (e: React.KeyboardEvent, i: number) => {
    const next = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      pick(WAYS[i]);
    } else if (next) {
      e.preventDefault();
      const n = WAYS[(i + next + WAYS.length) % WAYS.length];
      pick(n);
      opts.current[n]?.focus();
    }
  };
  return (
    <div ref={card} className="ui" style={{ maxWidth: 440, marginInline: "auto" }}>
      <div className="ui__title">
        <span>{w.title[lang]}</span>
      </div>
      <div className={`ui__pay${hl ? " has-hl" : ""}`} role="radiogroup" aria-label={w.title[lang]}>
        {WAYS.map((k, i) => (
          <span
            key={k}
            ref={(el) => {
              opts.current[k] = el;
            }}
            className={`${k === "cod" ? "cod" : ""}${sel === k ? " sel" : ""}`}
            role="radio"
            aria-checked={sel === k}
            aria-label={w[k][lang]}
            tabIndex={sel === k ? 0 : -1}
            onClick={() => pick(k)}
            onKeyDown={(e) => keys(e, i)}
          >
            {logo(k)}
            {k === "cod" && w.codTile[lang]}
          </span>
        ))}
        {hl && <i className="pay-hl" aria-hidden="true" style={hl} />}
      </div>
      <div className="pay-foot">
        <div className="pay-tot">
          <span>{w.total[lang]}</span>
          <b>{w.amount[lang]}</b>
        </div>
        <button
          type="button"
          className={`pay-btn${sel === "ap" ? " is-ap" : ""}${done ? " done" : ""}${press ? " press" : ""}`}
          onClick={() => {
            auto.current = false;
            setDone(true);
          }}
        >
          <span key={done ? "done" : sel} className="pay-btn__t swap">
            {done ? w.done[lang] : w.button[sel][lang]}
          </span>
          <svg className="pay-btn__ok" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
        </button>
      </div>
    </div>
  );
}

export function PaymentsPage() {
  const lang = useSiteLang();
  const p = PAYMENTS;
  const r = p.report;
  const total = r.rows.reduce((a, x) => a + x.amount, 0);
  const share = (n: number) => `${((n / total) * 100).toFixed(1)}%`;
  const amount = (n: number) => (lang === "ar" ? `${merchantMoney(n)} ${r.currency.ar}` : `${merchantMoney(n)} ${r.currency.en}`);
  const logo = (k: Way, small = false) => {
    if (k === "cod") return CASH;
    const l = LOGO[k];
    const [w, h] = small ? l.small : l.big;
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={l.src} alt={small ? "" : p.picker[k][lang]} width={w} height={h} loading="lazy" />;
  };
  return (
    <>
      <PageHero crumbs={[{ label: p.crumb }]} eyebrow={p.eyebrow} title={p.title} lead={p.lead}>
        <PayArt />
      </PageHero>
      <ShotBrowser name="dash-orders" alt={p.shotAlt[lang]} />
      <SiteRows>
        <div className="row">
          <TextRow r={p.checkout} side="r" />
          <div className="row__media" data-rv="l">
            <div className="media-pad">
              <PayPicker logo={logo} />
            </div>
          </div>
        </div>
        <div className="row row--flip">
          <TextRow r={p.money} side="l" />
          <div className="row__media" data-rv="r">
            <div className="media-pad">
              <div className="ui pdash" style={{ maxWidth: 440, marginInline: "auto" }}>
                <div className="pdash__top">
                  <span className="pdash__lbl">{r.label[lang]}</span>
                  <span className="pdash__sub">{r.sub[lang]}</span>
                  <b className="pdash__sum">
                    {merchantMoney(total)} <small>{r.currency[lang]}</small>
                  </b>
                </div>
                <div className="pdash__bar" aria-hidden="true">
                  {r.rows.map((x) => (
                    <i key={x.kind} style={{ "--w": share(x.amount), "--c": COLOUR[x.kind] } as React.CSSProperties} />
                  ))}
                </div>
                <div className="pdash__rows">
                  {r.rows.map((x) => (
                    <div key={x.kind} className="pdash__row" style={{ "--c": COLOUR[x.kind] } as React.CSSProperties}>
                      <span className={`pdash__lg pdash__lg--${x.kind}`}>{logo(x.kind, true)}</span>
                      <span className="pdash__nm">
                        <b>{r.names[x.kind][lang]}</b>
                        {x.kind === "cod" && <> <span className="ph">{r.toConfirm[lang]}</span></>}
                        <span className="pdash__mini">
                          <i style={{ "--w": share(x.amount) } as React.CSSProperties} />
                        </span>
                      </span>
                      <span className="pdash__amt">{amount(x.amount)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </SiteRows>
      <PageFaq items={p.faq} />
      <PageCta />
    </>
  );
}
