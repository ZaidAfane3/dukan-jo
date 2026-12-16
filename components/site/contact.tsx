"use client";

import { useRef, useState } from "react";
import { Arrow, Icon, menuIcons } from "@/components/Nav";
import { CopyButton, copyWords } from "@/components/CopyButton";
import { supportLinks, useSupportContact } from "@/components/platformPublic";
import { useHomeLink, useSite } from "@/components/useSiteContent";
import { PageHero } from "./parts";
import { ABOUT_WORDS } from "./aboutContent";
import { CONTACT_META, CONTACT_WORDS } from "./contactContent";
import "./resources.css";

/* The Contact page (/contact): one white panel with the ways to reach Bastah as rows (email, phone or WhatsApp, the
   place, the commercial registration) and the FAQ link as its last row, beside the mock-up's form. Email, phone and WhatsApp are the
   ones staff set in Diwan (Platform settings > Support contact, platformPublic.ts supportLinks); with no phone or
   WhatsApp set, the phone card keeps its "to confirm" note. The form is a preview: it sends nothing (its note says so),
   and sending only shows the thank-you line. Words: components/site/contactContent.ts (and the shared ones of
   siteContent.ts and aboutContent.ts). Styles: resources.css (.ct). */

/* Two-tone icons (CLAUDE.md): the outline in --icon-line, one shape in --icon-tint (.ct-ic in resources.css) */
const tint = { className: "ct-tn", stroke: "none" } as const;
const icons = {
  mail: (
    <>
      <rect x="2" y="4" width="20" height="16" rx="3" {...tint} />
      <path d="M5 4H19C20.6569 4 22 5.34315 22 7V17C22 18.6569 20.6569 20 19 20H5C3.34315 20 2 18.6569 2 17V7C2 5.34315 3.34315 4 5 4ZM2 7L11.2929 11C11.7154 11.2817 12.2846 11.2817 12.7071 11L22 7" />
    </>
  ),
  pin: (
    <>
      <path d="M17.962848 15.333333L12 22L6.037152 15.333333C4.725272 13.866607 4 11.96782 4 10C4 5.581722 7.581722 2 12 2C16.418278 2 20 5.581722 20 10C20 11.96782 19.274728 13.866607 17.962848 15.333333Z" {...tint} />
      <path d="M17.962848 15.333333L12 22L6.037152 15.333333C4.725272 13.866607 4 11.96782 4 10C4 5.581722 7.581722 2 12 2C16.418278 2 20 5.581722 20 10C20 11.96782 19.274728 13.866607 17.962848 15.333333ZM15 10C15 11.6569 13.6569 13 12 13C10.3431 13 9 11.6569 9 10C9 8.3431 10.3431 7 12 7C13.6569 7 15 8.3431 15 10Z" />
    </>
  ),
  phone: (
    <>
      <path d="M19 18V6C19 3.79086 17.2091 2 15 2H9C6.79086 2 5 3.79086 5 6V18C5 20.2091 6.79086 22 9 22H15C17.2091 22 19 20.2091 19 18Z" {...tint} />
      <path d="M10.5 6H13.5M19 18V6C19 3.79086 17.2091 2 15 2H9C6.79086 2 5 3.79086 5 6V18C5 20.2091 6.79086 22 9 22H15C17.2091 22 19 20.2091 19 18Z" />
    </>
  ),
  chat: (
    <>
      <path d="M12 3C16.9706 3 21 7.02944 21 12C21 16.9706 16.9706 21 12 21C10.4 21 8.9 20.6 7.6 19.9L3 21L4.2 16.6C3.4 15.2 3 13.7 3 12C3 7.02944 7.02944 3 12 3Z" {...tint} />
      <path d="M12 3C16.9706 3 21 7.02944 21 12C21 16.9706 16.9706 21 12 21C10.4 21 8.9 20.6 7.6 19.9L3 21L4.2 16.6C3.4 15.2 3 13.7 3 12C3 7.02944 7.02944 3 12 3ZM9 10.5C9 13 11 15 13.5 15" />
    </>
  ),
  shield: (
    <>
      <path d="M5.183 5.168C7.83 4.854 9.83 3.532 11.024 2.373C11.537 1.876 12.463 1.876 12.976 2.373C14.17 3.532 16.17 4.854 18.817 5.168C19.467 5.246 20 5.751 20 6.383V12.571C20 14.345 19.711 16.151 18.612 17.573C17.41 19.128 15.503 20.87 12.83 21.852C12.294 22.049 11.706 22.049 11.17 21.852C8.497 20.87 6.59 19.128 5.388 17.573C4.289 16.151 4 14.345 4 12.571V6.383C4 5.751 4.533 5.246 5.183 5.168Z" {...tint} />
      <path d="M8 12L10.667 15L16 9M5.183 5.168C7.83 4.854 9.83 3.532 11.024 2.373C11.537 1.876 12.463 1.876 12.976 2.373C14.17 3.532 16.17 4.854 18.817 5.168C19.467 5.246 20 5.751 20 6.383V12.571C20 14.345 19.711 16.151 18.612 17.573C17.41 19.128 15.503 20.87 12.83 21.852C12.294 22.049 11.706 22.049 11.17 21.852C8.497 20.87 6.59 19.128 5.388 17.573C4.289 16.151 4 14.345 4 12.571V6.383C4 5.751 4.533 5.246 5.183 5.168Z" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="10" {...tint} />
      {menuIcons.help}
    </>
  ),
};

/** One way to reach Bastah, a row of the panel: its icon, a small label and the value, a copy button at the end. With
    `href` the whole row opens it (the value's link covers the row); the copy button sits above that link. */
function Way({ icon, label, value, href, external, copy, ltr }: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  href?: string;
  external?: boolean;
  copy?: string;
  ltr?: boolean;
}) {
  const { lang } = useSite();
  return (
    <li className={`ct-way${href ? " ct-way--link" : ""}`}>
      <Icon className="ct-ic">{icon}</Icon>
      <span className="ct-way__txt">
        <span className="ct-way__label">{label}</span>
        {href ? (
          <a className="ct-way__val" href={href} dir={ltr ? "ltr" : undefined} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
            {value}
          </a>
        ) : (
          <span className="ct-way__val" dir={ltr ? "ltr" : undefined}>
            {value}
          </span>
        )}
      </span>
      {copy && <CopyButton className="ct-way__copy" size="icon" value={copy} label={`${copyWords[lang].copy} ${copy}`} />}
    </li>
  );
}

export function ContactPage() {
  const { s, lang } = useSite();
  const homeLink = useHomeLink();
  const w = CONTACT_WORDS;
  const raw = useSupportContact();
  const support = supportLinks({ support_contact: raw });
  const email = support.email || w.email;
  const faq = s.nav.resourceLinks.find((l) => l.href === "/faq");
  /* the form's title: the Contact menu item's line («راسلنا في أي وقت.») */
  const write = s.nav.resourceLinks.find((l) => l.href === "/contact");
  const [sent, setSent] = useState(false);
  const done = useRef<HTMLDivElement>(null);
  return (
    <>
      <PageHero crumbs={[{ label: CONTACT_META.title }]} eyebrow={w.eyebrow} title={w.headline} lead={w.lead} actions={false} />
      <section className="sec sec--soft sec--tight pattern ct">
        <div className="wrap ct__grid">
          <div className="ct__panel" data-rv="r">
            <h2 className="ct__title">{ABOUT_WORDS.facts[2].title[lang]}</h2>
            <ul className="ct__ways">
              <Way icon={icons.mail} label={w.form.email[lang]} value={email} href={`mailto:${email}`} copy={email} ltr />
              {support.whatsapp && <Way icon={icons.chat} label={s.contact.whatsapp} value={raw.whatsapp} href={support.whatsapp} external copy={raw.whatsapp} ltr />}
              {support.tel && <Way icon={icons.phone} label={w.phone[lang]} value={support.phone} href={support.tel} copy={support.phone} ltr />}
              {!support.whatsapp && !support.tel && <Way icon={icons.phone} label={w.phone[lang]} value={<span className="ph">{w.phonePending[lang]}</span>} />}
              <Way icon={icons.pin} label={ABOUT_WORDS.facts[1].title[lang]} value={w.place[lang]} />
              <Way icon={icons.shield} label={s.legal.label} value={s.legal.number} href={s.legal.url} external copy={s.legal.number} ltr />
            </ul>
            {faq && (
              <a className="ct-faq" href={homeLink(faq.href)}>
                <Icon className="ct-ic">{icons.help}</Icon>
                <span className="ct-way__txt">
                  <b>{faq.label}</b>
                  <span className="ct-way__label">{faq.desc}</span>
                </span>
                <Arrow />
              </a>
            )}
          </div>
          <form
            className={`form ct__form${sent ? " sent" : ""}`}
            data-rv="l"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              setSent(true);
              requestAnimationFrame(() => done.current?.focus());
            }}
          >
            {write && <h2 className="ct__title">{write.desc}</h2>}
            <label>
              {w.form.name[lang]}
              <input name="name" autoComplete="name" required />
            </label>
            <label>
              {w.form.email[lang]}
              <input name="email" type="email" autoComplete="email" required dir="ltr" />
            </label>
            <label>
              {w.form.message[lang]}
              <textarea name="message" rows={5} required />
            </label>
            <button className="ct__send bg-ink text-onink hover:bg-deep" type="submit">
              {w.form.send[lang]}
            </button>
            <p className="form__note">{w.form.note[lang]}</p>
            <div className="form__done" tabIndex={-1} role="status" ref={done}>
              {w.form.done[lang]}
            </div>
          </form>
        </div>
      </section>
    </>
  );
}
