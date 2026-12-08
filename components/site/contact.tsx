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
      <path d="M5 4H19C20.6569 4 22 5.34315 22 7V17C22 18.6569 20.6569 20 19 20H5C3.34315 20 2 18.6569 2 17V7C2 5.34315 3.34315 4 5 4ZM2 7L11.2929 11C11.7154 11.2817 12.2846 11.2817 12.7071 11L22 7" />
    </>
  ),
  pin: (
    <>
      <path d="M17.962848 15.333333L12 22L6.037152 15.333333C4.725272 13.866607 4 11.96782 4 10C4 5.581722 7.581722 2 12 2C16.418278 2 20 5.581722 20 10C20 11.96782 19.274728 13.866607 17.962848 15.333333ZM15 10C15 11.6569 13.6569 13 12 13C10.3431 13 9 11.6569 9 10C9 8.3431 10.3431 7 12 7C13.6569 7 15 8.3431 15 10Z" />
    </>
  ),
  phone: (
    <>
      <path d="M10.5 6H13.5M19 18V6C19 3.79086 17.2091 2 15 2H9C6.79086 2 5 3.79086 5 6V18C5 20.2091 6.79086 22 9 22H15C17.2091 22 19 20.2091 19 18Z" />
    </>
  ),
  shield: (
    <>
      <path d="M8 12L10.667 15L16 9M5.183 5.168C7.83 4.854 9.83 3.532 11.024 2.373C11.537 1.876 12.463 1.876 12.976 2.373C14.17 3.532 16.17 4.854 18.817 5.168C19.467 5.246 20 5.751 20 6.383V12.571C20 14.345 19.711 16.151 18.612 17.573C17.41 19.128 15.503 20.87 12.83 21.852C12.294 22.049 11.706 22.049 11.17 21.852C8.497 20.87 6.59 19.128 5.388 17.573C4.289 16.151 4 14.345 4 12.571V6.383C4 5.751 4.533 5.246 5.183 5.168Z" />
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
              <input autoComplete="name" required />
            </label>
            <label>
              {w.form.email[lang]}
              <input type="email" autoComplete="email" required dir="ltr" />
            </label>
            <label>
              {w.form.message[lang]}
              <textarea rows={5} required />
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
