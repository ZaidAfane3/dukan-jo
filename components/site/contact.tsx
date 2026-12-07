"use client";

import { Arrow, Icon } from "@/components/Nav";
import { supportLinks, useSupportContact } from "@/components/platformPublic";
import { useSiteLang } from "@/components/useSiteContent";
import { PageHero } from "./parts";
import { CONTACT_META, CONTACT_WORDS } from "./contactContent";
import "./resources.css";

/* The Contact page (/contact): where Dukkan is and how to reach it. The email, phone and WhatsApp are Dukkan support's
   as staff set them in Diwan (components/platformPublic.ts), each left out when empty, like the footer. No form: nothing
   takes a visitor's message on the server, so the panel beside the details opens the visitor's own email, WhatsApp or
   phone. Words: components/site/contactContent.ts. */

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
  chat: <path d="M21 11.5a8.4 8.4 0 0 1-12.3 7.5L3 21l2-5.6A8.4 8.4 0 1 1 21 11.5Z" />,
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
  const support = supportLinks({ support_contact: useSupportContact() });
  const any = support.mailto || support.whatsapp || support.tel;
  return (
    <>
      <PageHero crumbs={[{ label: CONTACT_META.title }]} eyebrow={w.eyebrow} title={w.headline} lead={w.lead} actions={false} />
      <section className="sec" style={{ paddingTop: 0 }}>
        <div className={`wrap${any ? " row" : ""}`} style={{ alignItems: "start" }}>
          <div data-rv="r">
            <ul className="ticks">
              {support.mailto && (
                <li>
                  <Icon>{icons.mail}</Icon>
                  <a href={support.mailto} dir="ltr">
                    {support.email}
                  </a>
                </li>
              )}
              <li>
                <Icon>{icons.pin}</Icon>
                {w.place[lang]}
              </li>
              {support.tel && (
                <li>
                  <Icon>{icons.phone}</Icon>
                  <a href={support.tel} dir="ltr">
                    {support.phone}
                  </a>
                </li>
              )}
              {support.whatsapp && (
                <li>
                  <Icon>{icons.chat}</Icon>
                  <a href={support.whatsapp} target="_blank" rel="noreferrer">
                    {w.whatsapp[lang]}
                  </a>
                </li>
              )}
              {w.number && (
                <li>
                  <Icon>{icons.shield}</Icon>
                  {`${w.registration[lang]} ${w.number}`}
                </li>
              )}
            </ul>
          </div>
          {any && (
            <div className="rs-reach" data-rv="l">
              <h2 className="rs-reach__h">{w.reach.title[lang]}</h2>
              <p className="rs-reach__p">{w.reach.body[lang]}</p>
              <div className="rs-reach__btns">
                {support.mailto && (
                  <a className="btn btn--fill" href={support.mailto}>
                    {w.reach.email[lang]}
                    <Arrow />
                  </a>
                )}
                {support.whatsapp && (
                  <a className="btn btn--ghost" href={support.whatsapp} target="_blank" rel="noreferrer">
                    {w.reach.whatsapp[lang]}
                  </a>
                )}
                {support.tel && (
                  <a className="btn btn--ghost" href={support.tel}>
                    {w.reach.call[lang]}
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
