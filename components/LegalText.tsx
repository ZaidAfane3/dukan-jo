"use client";

import { Fragment } from "react";
import { SETTING_DEFAULTS } from "./diwan/platformSettings";
import { LEGAL_WORDS, type LegalKind } from "./legalContent";
import { usePublicSettings } from "./platformPublic";
import { SITE_DEFAULTS } from "./siteContent";
import { inLang } from "./site/sitePages";
import { useSiteLang } from "./useSiteContent";

/* A line of Bastah's privacy policy or terms (components/LegalPage.tsx), or the sign-up form's "you agree to" line,
   kept apart from the pages so the sign-up form doesn't load the landing page's sections with it. */

const PAGE_OF: Record<LegalKind, string> = { privacy: "/privacy", terms: "/terms" };

/** One line of the legal text, with its {email}, {number}, {privacy} and {terms} filled in (components/legalContent.ts).
    The email is Bastah support's as staff set it in Diwan (Platform settings > Support contact), or the starting one when
    none is set, since these pages must always give a way to reach Bastah. `newTab`: the page links open in a new tab
    (under the sign-up form, so what was typed there stays). */
export function LegalText({ text, newTab = false }: { text: string; newTab?: boolean }) {
  const lang = useSiteLang();
  const email = usePublicSettings().support_contact.email || SETTING_DEFAULTS.support_contact.email;
  const link = "font-semibold text-primary underline-offset-2 hover:underline";
  return (
    <>
      {text.split(/(\{(?:email|number|privacy|terms)\})/).map((part, i) => {
        if (part === "{email}") return <a key={i} href={`mailto:${email}`} dir="ltr" className={link}>{email}</a>;
        if (part === "{number}") return <span key={i} dir="ltr">{SITE_DEFAULTS.legal.number}</span>;
        if (part === "{privacy}" || part === "{terms}") {
          const kind = part === "{privacy}" ? "privacy" : "terms";
          return (
            <a key={i} href={inLang(PAGE_OF[kind], lang)} className={link} {...(newTab ? { target: "_blank", rel: "noopener" } : {})}>
              {LEGAL_WORDS[kind][lang]}
            </a>
          );
        }
        return <Fragment key={i}>{part}</Fragment>;
      })}
    </>
  );
}
