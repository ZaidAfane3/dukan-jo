"use client";

import { Fragment, useEffect, useState } from "react";
import { FREE_DELIVERY_AMOUNT, type StorefrontConfig } from "./config";
import { copy, icons, onColor } from "./parts";
import { inLang, RETURN_WORDS, type Design } from "./sections";
import { Marquee } from "./Marquee";
import type { FreeDelivery } from "../freeDeliveryStore";
import { freeMissText, type FreeShown } from "./Cart";
import { legibleOn } from "./footerColors";
import { returnsWords } from "../returnsPromise";
import { jodText } from "../moneyText";
import { type Network, resolveLink } from "./storeLinks";
import { SpotHole, holeWords } from "./SpotHole";

/* An email address in a narrow column: on one line where it fits, else the part after its @ goes to the next line whole, and only
   a part too long for a line of its own is cut, after a dot first (it broke in the middle of a word) */
export function Address({ text }: { text: string }) {
  const at = text.indexOf("@") + 1;
  const dots = (s: string) => (s.match(/[^.]+\.*|\.+/g) ?? []).map((part, i) => <Fragment key={i}>{i > 0 && <wbr />}{part}</Fragment>);
  return <>{dots(text.slice(0, at))}<wbr /><span className="inline-block max-w-full">{dots(text.slice(at))}</span></>;
}

/* The "free delivery above ..." offer from the Marketing menu, worded for the customer's basket:
   the offer itself, how much is left to add, or that the order already gets it. */
export function freeDeliveryText(fd: FreeDelivery, lang: "en" | "ar", total: number, prices: "en" | "ar", { left, from, miss }: FreeShown): string {
  if (!fd.on) return "";
  const ar = lang === "ar";
  const money = (n: number) => jodText(n, prices, { within: lang });
  if (total <= 0) return from === null ? "" : ar ? `توصيل مجاني للطلبات فوق ${money(from)}` : `Free delivery on orders above ${money(from)}`;
  /* no amount can be promised: why, when there is a reason to say */
  if (miss || left === null) return miss ? freeMissText(miss, lang) : "";
  if (left > 0) return ar ? `أضف ${money(left)} للحصول على توصيل مجاني` : `Add ${money(left)} more for free delivery`;
  return ar ? "طلبك يحصل على توصيل مجاني" : "Your order gets free delivery";
}

export function AnnouncementBar({ config, lang, design, reduceMotion, offer, freeAmount, basketEmpty, offerColor, linkFor, linkShows, noReturns = false, returnDays, spotted = false }: { config: StorefrontConfig; lang: "en" | "ar"; design?: Design; reduceMotion: boolean; offer: string; /* the store's free delivery amount, "" while the offer is off */ freeAmount: string; basketEmpty: boolean; offerColor: string; /* a link's place, with its words (one naming a category opens it: linkProps) */ linkFor: (link: string, labels: (string | undefined)[]) => React.AnchorHTMLAttributes<HTMLAnchorElement>; /* whether a link to a block of the home page shows (partLinkShows: the header's, side menu's and footer's one rule) */ linkShows: (link: string, labels: (string | undefined)[]) => boolean; /* the store has no return policy customers can open: a message promising returns is left out (promises.ts Sells.returns) */ noReturns?: boolean; /* the days it takes returns for: Bastah's own returns message says them (returnsPromise.ts) */ returnDays?: number | null; /* its settings are open in the designer: switched off, it shows where it would be */ spotted?: boolean }) {
  const a = config.announcement;
  /* only what he wrote in this language: an empty message is skipped (never the other language's words in its place) */
  const written = a.show ? a.messages.map((m) => ({ ...m, label: returnsWords(m.text[lang] ?? "", lang, returnDays), bold: inLang(m.lead, lang) })).filter((m) => m.label.trim() || (m.bold && !m.text[lang]?.trim())) : [];
  /* a message naming the free delivery amount (FREE_DELIVERY_AMOUNT) gets the store's own amount, the one the cart and the
     product page use; while the offer is off it is left out, so it never promises what the store doesn't give */
  const namesFree = (m: { label: string; bold: string }) => m.label.includes(FREE_DELIVERY_AMOUNT) || m.bold.includes(FREE_DELIVERY_AMOUNT);
  const kept = written.filter((m) => (!namesFree(m) || freeAmount) && !(noReturns && RETURN_WORDS.test(`${m.label} ${m.bold}`)));
  const own = kept.map((m) => (namesFree(m) ? { ...m, label: m.label.split(FREE_DELIVERY_AMOUNT).join(freeAmount), bold: m.bold.split(FREE_DELIVERY_AMOUNT).join(freeAmount) } : m));
  /* The free delivery offer is one more message of the same bar, so there is never a second bar. With the basket empty it
     only repeats the amount, so it is left out when a message of his already names it. */
  const showOffer = !!offer && !(basketEmpty && kept.some(namesFree));
  const list = showOffer ? [...own, { text: { en: offer, ar: offer }, link: "", color: offerColor, textColor: "", label: offer, bold: "" }] : own;
  /* the links at the side of the bar (his words in this language only) and his social accounts at the other side: a computer only */
  /* for customers, never one to a block they don't see (the one rule of the header, side menu and footer: linkShows) */
  const sideLinks = a.show ? (a.links ?? []).map((l) => ({ label: inLang(l.text, lang), link: l.link, labels: [l.text.en, l.text.ar] })).filter((l) => l.label && (design || linkShows(l.link, l.labels))) : [];
  const sideSocial = a.show && a.social ? barNetworks.flatMap((key, k) => {
    const to = resolveLink(config.footer.social[key] ?? "", { social: key });
    return to?.kind === "url" ? [{ key, href: to.href, blank: to.blank, icon: icons.social[k] }] : [];
  }) : [];
  const sides = sideLinks.length > 0 || sideSocial.length > 0;
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const rotate = a.motion === "fade" && list.length > 1 && !reduceMotion;
  useEffect(() => {
    if (!rotate || paused) return;
    const id = setInterval(() => setI((n) => n + 1), Math.max(2, a.seconds) * 1000);
    return () => clearInterval(id);
  }, [rotate, paused, a.seconds]);

  if (!list.length && !sides) {
    /* turned on with nothing written yet: customers see no bar; the designer shows a dashed place that opens its settings */
    if (design && !a.show && spotted) return <div className="flex justify-center px-4 py-1.5"><SpotHole spot="announcement" text={holeWords[lang].bar} className="w-full" /></div>;
    if (!design || !a.show) return null;
    return (
      <button type="button" data-spot="announcement" onClick={() => design.select("announcement")} className="block w-full border-y border-dashed border-fg/25 bg-fg/[0.03] py-2 text-center text-xs font-semibold text-sf-text/55">
        {/* messages written in the other language only: the bar is not empty, it has no words in this language yet (designer notes) */}
        {a.messages.some((m) => (m.text[lang === "ar" ? "en" : "ar"] ?? "").trim())
          ? lang === "ar" ? "رسائل الشريط مكتوبة بالإنجليزية فقط: اكتبها بالعربية في الإعدادات لتظهر هنا" : "The bar's messages are written in Arabic only: write them in English in its settings to show them here"
          : lang === "ar" ? "اكتب رسالة الشريط الإعلاني في الإعدادات لتظهر هنا" : "Write the announcement bar's message in its settings to show it here"}
      </button>
    );
  }
  const inkOn = (m: { color: string; textColor: string }) => legibleOn(m.textColor || onColor(m.color), m.color, onColor(m.color));
  const item = (m: (typeof list)[number], key: string, extra = "") => {
    /* his text color, unless it vanishes on the bar's color: then the automatic one */
    const color = inkOn(m);
    /* a message is plain words: its "where it goes when pressed" setting was removed (owner, 18 Dec 2026), so a link an
       older design saved is not followed either (the bar's side links keep theirs) */
    const lead = false as boolean;
    /* <bdi>: his words keep their own direction ("خصم 20%" in an English store, or inside the left-to-right ticker).
       The bold words first, then the message in a lighter weight. */
    const words = m.bold ? <><bdi className="font-extrabold">{m.bold}</bdi>{m.label.trim() && <> <bdi className="font-normal">{m.label}</bdi></>}</> : <bdi>{m.label}</bdi>;
    return lead ? (
      <a key={key} {...linkFor(m.link, [m.text.en, m.text.ar])} className={`underline-offset-2 hover:underline ${extra}`} style={{ color }}>{words}</a>
    ) : (
      <span key={key} className={extra} style={{ color }}>{words}</span>
    );
  };

  const wrap = `overflow-hidden text-sm font-semibold transition-colors duration-500 ${design ? "cursor-pointer" : ""}`;
  /* the bar with its side parts: his links at the start, his accounts at the end, the messages in the middle */
  const frame = (bar: { color: string; textColor: string }, middle: React.ReactNode, extra: React.HTMLAttributes<HTMLDivElement> = {}) => {
    const ink = inkOn(bar);
    return (
      <div role="note" data-spot="announcement" onClick={() => design?.select("announcement")} className={wrap} style={{ background: bar.color }} {...extra}>
        <div className={sides ? "flex items-center gap-3 px-4" : ""}>
          {sides && (
            <ul className="hidden min-w-0 flex-1 basis-0 items-center gap-4 text-xs font-medium md:flex">
              {sideLinks.map((l, k) => (
                <li key={k} className="truncate">
                  {design || !l.link.trim() ? <span style={{ color: ink }}><bdi>{l.label}</bdi></span> : <a {...linkFor(l.link, l.labels)} className="underline-offset-2 hover:underline" style={{ color: ink }}><bdi>{l.label}</bdi></a>}
                </li>
              ))}
            </ul>
          )}
          <div className={sides ? "min-w-0 flex-[2] basis-0" : ""}>{middle}</div>
          {sides && (
            <ul className="hidden min-w-0 flex-1 basis-0 items-center justify-end gap-1 md:flex">
              {sideSocial.map((x) => (
                <li key={x.key}>
                  <a href={x.href} {...(x.blank ? { target: "_blank", rel: "noreferrer" } : {})} aria-label={copy[lang].networks[x.key]} onClick={design ? (e) => e.preventDefault() : undefined} className="grid h-7 w-7 place-items-center transition hover:opacity-70 [&_svg]:h-4 [&_svg]:w-4" style={{ color: ink }}>{x.icon}</a>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    );
  };
  /* no message in this language, only his links or accounts: those show on a computer only, so on a phone there is no
     bar at all (never an empty coloured strip) */
  if (!list.length) return frame(a.messages[0] ?? { color: "#1f0433", textColor: "" }, <div className="py-2">&nbsp;</div>, { className: `${wrap} hidden md:block` });

  /* A ticker: every message slides across, over and over, and stops while the mouse is over it */
  if (a.motion === "ticker" && !reduceMotion) {
    const chars = list.reduce((n, m) => n + m.label.length + m.bold.length, 0);
    /* one bar: every message in the colors of the first one (the free delivery offer too) */
    const bar = { color: list[0].color, textColor: list[0].textColor };
    const pace = { slow: 1.6, normal: 1, fast: 0.6 }[a.speed ?? "normal"];
    return frame(bar, (
      <Marquee base={3} seconds={Math.round(Math.max(20, chars * 0.9 * 3 / 2) * pace)} rtl={lang === "ar"} className="py-2">
        {(r, k) => list.map((m, n) => (
          <span key={n} className="flex items-center">
            {item({ ...m, ...bar }, `${k}${r}${n}`, "px-8")}
            <span aria-hidden className="opacity-50" style={{ color: inkOn(bar) }}>•</span>
          </span>
        ))}
      </Marquee>
    ));
  }

  const at = (((rotate || a.arrows ? i : 0) % list.length) + list.length) % list.length;
  const m = list[at];
  /* ‹ › to the last and the next message (one at a time, two messages or more, when he turned them on) */
  const arrows = !!a.arrows && a.motion === "fade" && list.length > 1;
  const arrow = (step: 1 | -1) => (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); setI(at + step); }}
      aria-label={step > 0 ? (lang === "ar" ? "الرسالة التالية" : "Next message") : (lang === "ar" ? "الرسالة السابقة" : "Previous message")}
      className="grid h-7 w-7 shrink-0 place-items-center rounded-full transition hover:bg-black/10"
      style={{ color: inkOn(m) }}
    >
      <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" style={(step > 0) === (lang === "ar") ? undefined : { transform: "rotate(180deg)" }} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
    </button>
  );
  return frame(m, (
    <div className={`flex items-center justify-center gap-2 py-2 text-center ${sides ? "" : "px-4"}`}>
      {arrows && arrow(-1)}
      <div key={rotate || arrows ? at : 0} className={`min-w-0 ${rotate || arrows ? "dk-ann-in" : ""}`}>{item(m, "m")}</div>
      {arrows && arrow(1)}
    </div>
  ), { onMouseEnter: () => setPaused(true), onMouseLeave: () => setPaused(false) });
}

const barNetworks: Network[] = ["instagram", "facebook", "x", "youtube", "snapchat", "tiktok"];
