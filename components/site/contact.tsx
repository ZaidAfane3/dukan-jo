"use client";

import { useRef, useState } from "react";
import { Icon } from "@/components/Nav";
import { useSiteLang } from "@/components/useSiteContent";
import { PageHero } from "./parts";
import { CONTACT_META, CONTACT_WORDS } from "./contactContent";
import "./resources.css";

/* The Contact page (/contact): where Dukkan is and how to reach it, beside the mock-up's form. The form is a preview: it
   sends nothing (its note says so), and sending only shows the thank-you line. Words: components/site/contactContent.ts. */

const icons = {
  mail: (
    <>
      <rect x="2" y="4" width="20" height="16" rx="2" />
      <path d="m22 7-10 6L2 7" />
    </>
  ),
  pin: (
    <>
      <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
      <circle cx="12" cy="10" r="3" />
    </>
  ),
  phone: (
    <>
      <rect x="5" y="2" width="14" height="20" rx="2" />
      <path d="M12 18h.01" />
    </>
  ),
  shield: (
    <>
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
};

export function ContactPage() {
  const lang = useSiteLang();
  const w = CONTACT_WORDS;
  const [sent, setSent] = useState(false);
  const done = useRef<HTMLDivElement>(null);
  return (
    <>
      <PageHero crumbs={[{ label: CONTACT_META.title }]} eyebrow={w.eyebrow} title={w.headline} lead={w.lead} actions={false} />
      <section className="sec" style={{ paddingTop: 0 }}>
        <div className="wrap row" style={{ alignItems: "start" }}>
          <div data-rv="r">
            <ul className="ticks">
              <li>
                <Icon>{icons.mail}</Icon>
                <a href={`mailto:${w.email}`} dir="ltr">
                  {w.email}
                </a>
              </li>
              <li>
                <Icon>{icons.pin}</Icon>
                {w.place[lang]}
              </li>
              <li>
                <Icon>{icons.phone}</Icon>
                {w.phone[lang]} <span className="ph">{w.phonePending[lang]}</span>
              </li>
              <li>
                <Icon>{icons.shield}</Icon>
                {w.registration[lang]}
              </li>
            </ul>
          </div>
          <form
            className={`form${sent ? " sent" : ""}`}
            data-rv="l"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              setSent(true);
              requestAnimationFrame(() => done.current?.focus());
            }}
          >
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
            <button className="btn btn--fill" type="submit">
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
