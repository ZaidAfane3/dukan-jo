"use client";

import { visitorEmail } from "../safeOrder";
import { sendChange } from "../sendChange";
import { useSending } from "../useSending";
import { useContext, useRef, useState } from "react";
import { heroTitleFamily, type SectionConfig } from "./config";
import { copy, fillColors, icons, onColor, picFill } from "./parts";
import { useWindowFocus } from "./useWindowFocus";
import { legibleOn } from "./footerColors";
import { useSpots } from "./spotSignal";
import { pictureProps, PIC_SIZES } from "../picture";
import { CONTACT_LIMITS } from "../limits";
import { type Ctx, scaled, linkProps, section, Say, inLang, Pick, ownKept, inkFor, SIGNUP_TIMEOUT, InFooter, useImgLoad, useOwn, groundMark, groundInk } from "./sectionBase";
import { CardBehind } from "./ProductCard";

/* ---------------- Newsletter: a dark block with an email field ----------------
   On the public store the email goes to Bastah's server for the merchant (POST /api/public/store/<link>/newsletter,
   server/storeSignups.ts), counted for the merchant in Marketing > Customer notifications (never the address). Nothing is ever kept in the visitor's
   own browser. In the merchant's preview and the tour the block answers as it would, and keeps nothing. */

const signupWords = {
  en: {
    sending: "Sending…",
    /* the button and the box when he emptied their words: Bastah's own, in the visitor's language */
    button: "Subscribe",
    placeholder: "Your email",
    /* the thank-you after signing up, when he emptied its words */
    thanks: "Thanks! You're signed up.",
    error: "We couldn't sign you up. Check your connection and try again.",
    slow: "Too many tries. Wait a few minutes and try again.",
    closed: "This store isn't taking sign-ups right now.",
    already: "You're already signed up.",
    preview: "This is a preview, so the email was not saved. Emails left on your live store are counted in Marketing > Customer notifications.",
  },
  ar: {
    sending: "جارٍ الإرسال…",
    button: "اشترك",
    placeholder: "بريدك الإلكتروني",
    thanks: "شكرًا! تم اشتراكك.",
    error: "تعذّر تسجيل اشتراكك. تأكّد من اتصالك وحاول مرة أخرى.",
    slow: "محاولات كثيرة. انتظر بضع دقائق ثم حاول مرة أخرى.",
    closed: "هذا المتجر لا يستقبل اشتراكات حاليًا.",
    already: "أنت مشترك بالفعل.",
    preview: "هذه معاينة، لذلك لم يُحفظ البريد. الإيميلات التي يتركها الزوّار في متجرك المنشور تُحسب في التسويق > إشعارات العملاء.",
  },
};

export function Newsletter({ id, s, ctx }: { id: string; s: Extract<SectionConfig, { type: "newsletter" }>["settings"]; ctx: Ctx }) {
  const imgLoad = useImgLoad();
  const [email, setEmail] = useState("");
  const [bad, setBad] = useState(false);
  const [done, setDone] = useState(false);
  /* on its way to the server (the public store): the email box is held meanwhile, and an answer that comes after he left
     this page is dropped (it takes him nowhere) */
  const form = useSending();
  /* a line under the field: why it did not go through, that the address is already on the list (or had stopped the
     store's emails: only the unsubscribe page brings them back), or (the preview) that nothing was kept */
  const [note, setNote] = useState<"" | "error" | "slow" | "closed" | "already" | "preview">("");
  /* The pop-up after subscribing (when the merchant chose it): in the designer pressing the button shows it, to see and adjust it */
  const [pop, setPop] = useState(false);
  const popBox = useRef<HTMLDivElement>(null);
  /* (the button pressed is off while it sends, so it no longer has the keyboard: it goes back to the email box) */
  const emailBox = useRef<HTMLInputElement>(null);
  useWindowFocus(pop, popBox, () => setPop(false), { back: emailBox, still: !!ctx.design });
  /* while one of the pop-up's settings is open in the designer, the pop-up shows, so he sees what he changes */
  const spots = useSpots();
  const popEdited = !!ctx.design && s.after === "popup" && spots.some((x) => x.key === `sec:${id}:popup`);
  const l = ctx.lang;
  const pick = (b?: { en: string; ar: string }) => inLang(b, l);
  const pp = s.popup;
  const popTitle = pick(pp?.title) || (l === "ar" ? "شكرًا لانضمامك!" : "You are in!");
  const popText = pick(pp?.text) || pick(s.thanks);
  const popButton = pick(pp?.button) || (l === "ar" ? "تمام" : "Great");
  const title = pick(s.title);
  const accent = pick(s.accentWord).trim();
  /* The accent word is shown in the accent color wherever it appears in the title */
  const at = accent ? title.indexOf(accent) : -1;
  /* its words: white or dark for his band color; with no band color they sit on the page, in the page's text color */
  /* (for a theme, the background he gave the whole block is what is behind them) */
  const behind = useContext(CardBehind), onBg = useOwn("bg") ? behind : undefined, ownBand = useOwn("background") && !!s.background;
  const nlBg = s.background || onBg || ctx.config.theme.background;
  /* inside the footer with no band color: the footer's own words and store color (it sets them readable on its background) */
  const inFooter = useContext(InFooter);
  const bare = inFooter && !s.background;
  const on = s.background ? (onColor(fillColors(s.background)[0] ?? s.background) === "#ffffff" ? "#ffffff" : "#1c1a17") : bare || onBg ? "var(--sf-text)" : inkFor(ctx, nlBg);
  /* his accent where it reads on the band (or the page), else the words' color */
  const accentInk = s.accent ? (bare ? "var(--sf-primary)" : ownKept(s.accent, nlBg) ? s.accent : legibleOn(s.accent, nlBg, on)) : undefined;
  /* the text on a button: white on a dark button color, dark otherwise (and when the color is not one we can read) */
  const textOn = (fill?: string) => (fill && /#[0-9a-f]{6}/i.test(fill) && onColor(fill) === "#ffffff" ? "#ffffff" : "#1c1a17");
  return (
    <section className={`relative ${inFooter ? (ctx.compact ? "px-4 pt-8" : "px-8 pt-10") : section(ctx.compact)}`}>
      <div className={`flex gap-6 ${ctx.compact ? `flex-col ${bare ? "py-2" : "p-6"}` : `items-center justify-between ${bare ? "py-2" : "px-10 py-8"}`}`} data-sf-ground={s.background ? groundMark(ctx, s.background, ownBand) : undefined} style={{ ...(ownBand ? { ...groundInk(ctx, s.background, true), ["--sf-text" as string]: on } : {}), background: s.background, color: on, borderRadius: "var(--sf-r2)" }}>
        <div className="min-w-0">
          <Pick ctx={ctx} id={id} field="title" block>
            <h2 className="font-extrabold leading-tight" style={{ fontFamily: "var(--sf-heading)", fontSize: scaled(36, ctx.compact) }}>
              <Say>
                {at >= 0 ? (
                  <>
                    {title.slice(0, at)}
                    <span style={{ color: accentInk }}>{accent}</span>
                    {title.slice(at + accent.length)}
                  </>
                ) : (
                  title
                )}
              </Say>
            </h2>
          </Pick>
          <Pick ctx={ctx} id={id} field="text" block>
            <p data-sub className="mt-2 text-sm opacity-80"><Say>{pick(s.text)}</Say></p>
          </Pick>
        </div>
        {done ? (
          <div className="min-w-0">
            <p className="font-bold" style={{ color: accentInk }}><Say>{pick(s.thanks) || signupWords[l].thanks}</Say></p>
            {note === "preview" && <p role="status" className="mt-1 max-w-md text-xs opacity-80">{signupWords[l].preview}</p>}
          </div>
        ) : (
          <form
            ref={form.hold}
            noValidate
            className="flex w-full max-w-md flex-wrap items-center gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (ctx.design) {
                if (s.after === "popup") setPop(true);
                return;
              }
              if (!ctx.interactive || form.busy) return;
              const clean = visitorEmail(email);
              setBad(!clean);
              setNote("");
              if (!clean) return;
              /* signed up: the thank-you the merchant chose */
              const finish = () => {
                if (s.after === "popup") {
                  setPop(true);
                  setEmail("");
                  return;
                }
                setDone(true);
                /* "Go to...": after the thank-you, the visitor is taken where the merchant chose (a store page, a part of the page or a web address) */
                if (s.after === "link" && s.link?.trim()) {
                  const lp = linkProps(s.link, ctx);
                  if (lp.onClick) lp.onClick({ preventDefault() {} } as React.MouseEvent<HTMLAnchorElement>);
                  else if ("target" in lp) window.open(lp.href, "_blank", "noreferrer");
                  /* an email or a phone number opens the visitor's mail or phone app, in this tab */
                  else if (lp.href) window.location.href = lp.href;
                }
              };
              const to = ctx.signupTo;
              /* the merchant's preview or the tour: answered as on the store, nothing kept anywhere */
              if (!to) {
                setNote("preview");
                finish();
                return;
              }
              const r = await form.send(() => sendChange(`/api/public/store/${encodeURIComponent(to.slug)}/newsletter`, "POST", { email: clean, lang: l, ...(to.page !== null ? { page: to.page } : {}), ...(to.product ? { product: true } : {}) }, { wait: SIGNUP_TIMEOUT }));
              if (!r) return;
              form.reset();
              const j = r.data as { result?: string } | null;
              if (r.ok && j?.result === "ok") return finish();
              if (r.ok && j?.result === "already") return setNote("already");
              if (r.status === 400 && j?.result === "invalid") return setBad(true);
              setNote(r.status === 429 ? "slow" : r.status === 409 || r.status === 404 ? "closed" : "error");
            }}
          >
            <input
              ref={emailBox}
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setBad(false);
                if (note !== "preview") setNote("");
              }}
              maxLength={CONTACT_LIMITS.email}
              aria-invalid={bad}
              placeholder={pick(s.placeholder) || signupWords[l].placeholder}
              aria-label={pick(s.placeholder) || signupWords[l].placeholder}
              className="h-12 min-w-0 flex-1 rounded-full bg-white px-5 text-sm text-[#1c1a17] outline-none placeholder:text-[#1c1a17]/50"
            />
            {/* the button text is dark or white, whichever reads on his button color (a gradient is judged by its first color) */}
            <button type="submit" disabled={form.busy} aria-busy={form.busy} data-save-state="" className={`h-12 min-h-min max-w-full shrink-0 ${ctx.config.theme.buttonShape === "slight" ? "rounded-[var(--sf-btn)]" : "rounded-full"} px-6 text-sm font-extrabold transition hover:-translate-y-0.5 disabled:cursor-wait disabled:opacity-70 disabled:hover:translate-y-0`} data-sf-button="" style={{ background: s.buttonColor, color: textOn(s.buttonColor) }}>
              {form.busy ? signupWords[l].sending : <Say>{pick(s.button) || signupWords[l].button}</Say>}
            </button>
            {bad && <p role="alert" className="w-full text-xs font-semibold">{l === "ar" ? "اكتب بريدًا إلكترونيًا صحيحًا، مثل name@example.com" : "Enter a valid email, like name@example.com"}</p>}
            {note && note !== "preview" && note !== "already" && <p role="alert" className="w-full text-xs font-semibold">{signupWords[l][note]}</p>}
            {note === "already" && <p role="status" className="w-full text-xs font-semibold">{signupWords[l].already}</p>}
            {note === "preview" && <p role="status" className="w-full text-xs opacity-80">{signupWords[l].preview}</p>}
          </form>
        )}
      </div>
      {(pop || popEdited) && (
        /* A real pop-up on the store; in the designer it sits over the block itself, so it is seen where it is edited */
        <div ref={popBox} tabIndex={-1} className={`${ctx.design ? "absolute" : "fixed"} inset-0 z-50 grid place-items-center bg-black/55 p-4 outline-none`} role="dialog" aria-modal="true" aria-label={popTitle} onClick={(e) => { e.stopPropagation(); setPop(false); }}>
          <div className="relative w-full max-w-md overflow-hidden text-center" onClick={(e) => e.stopPropagation()} style={{ background: pp?.background || "#ffffff", color: onColor(pp?.background || "#ffffff") === "#ffffff" ? "#ffffff" : "#1c1a17", border: "2px solid var(--sf-text)", borderRadius: "var(--sf-r2)", boxShadow: "6px 6px 0 var(--sf-text)" }}>
            <button type="button" onClick={() => setPop(false)} aria-label={copy[l].close} className="absolute end-3 top-3 z-10 grid h-9 w-9 place-items-center rounded-full bg-white/80 text-[#1c1a17] transition hover:scale-105">
              {icons.close}
            </button>
            {pp?.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <div className="h-44 w-full overflow-hidden"><img {...imgLoad} {...pictureProps(pp.image, PIC_SIZES.half)} alt="" className="h-full w-full object-cover" style={picFill(pp.imagePos)} /></div>
            )}
            <div className="px-8 pb-8 pt-9">
              <h3 className="text-3xl font-extrabold leading-tight" style={{ fontFamily: "var(--sf-heading)" }}>{popTitle}</h3>
              <p className="mt-3 text-base leading-relaxed opacity-85" style={{ fontFamily: pp?.textFont ? heroTitleFamily(pp.textFont) : undefined }}>{popText}</p>
              <button type="button" onClick={() => setPop(false)} className="mt-6 h-12 rounded-full px-8 text-sm font-extrabold transition hover:-translate-y-0.5" style={{ background: pp?.accent || s.buttonColor, color: textOn(pp?.accent || s.buttonColor), border: "2px solid var(--sf-text)" }}>
                {popButton}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
