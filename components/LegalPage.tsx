"use client";

import { Nav } from "./Nav";
import { Footer } from "./Sections";
import { dateLocale } from "./content";
import { LEGAL_DOCS, LEGAL_WORDS, type LegalKind } from "./legalContent";
import { LegalText } from "./LegalText";
import { SiteMeta, useSiteLang } from "./useSiteContent";
import "./home.css";

/* Bastah's own privacy policy (/privacy) and terms of use (/terms): the landing page's nav and footer around one
   readable column of text, in the language on screen like the rest of the website. The words are in
   components/legalContent.ts. */

/** The text column; also the loading screen's, as bars (components/site/SiteSkeleton.tsx LegalSkeleton) */
export function LegalArticle({ kind }: { kind: LegalKind }) {
  const lang = useSiteLang();
  const doc = LEGAL_DOCS[kind];
  const other: LegalKind = kind === "privacy" ? "terms" : "privacy";
  /* the date as the rest of Bastah writes it (Gregorian, Latin digits), read as a calendar day so no time zone moves it */
  const date = new Date(`${doc.updated}T00:00:00Z`).toLocaleDateString(dateLocale(lang), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <article className="mx-auto max-w-3xl px-5 py-16 sm:py-20">
      <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{doc.title[lang]}</h1>
      <p className="mt-3 text-sm text-muted">
        {LEGAL_WORDS.updated[lang]}: <time dateTime={doc.updated}>{date}</time>
      </p>
      <p className="mt-5 rounded-2xl bg-soft px-4 py-3 text-sm leading-relaxed text-fg/70 ring-1 ring-fg/10">{LEGAL_WORDS.draft[lang]}</p>
      <p className="mt-8 leading-relaxed text-fg/80">
        <LegalText text={doc.intro[lang]} />
      </p>
      {doc.sections.map((sec, i) => (
        <section key={i} className="mt-10">
          <h2 className="text-xl font-bold tracking-tight">{sec.title[lang]}</h2>
          {sec.body.map((b, j) =>
            "list" in b ? (
              <ul key={j} className="mt-3 list-disc space-y-2 ps-5 leading-relaxed text-fg/70 marker:text-primary">
                {b.list.map((x, k) => (
                  <li key={k}>
                    <LegalText text={x[lang]} />
                  </li>
                ))}
              </ul>
            ) : (
              <p key={j} className="mt-3 leading-relaxed text-fg/70">
                <LegalText text={b[lang]} />
              </p>
            ),
          )}
        </section>
      ))}
      <p className="mt-12 border-t border-fg/10 pt-6 text-sm text-muted">
        {LEGAL_WORDS.seeAlso[lang]} <LegalText text={`{${other}}`} />
      </p>
    </article>
  );
}

/** The whole page: its title and description in the language on screen, the nav, the text and the footer */
export function LegalPage({ kind }: { kind: LegalKind }) {
  const doc = LEGAL_DOCS[kind];
  return (
    <>
      <SiteMeta page={{ title: { en: `Bastah | ${doc.title.en}`, ar: `بسطة | ${doc.title.ar}` }, description: doc.description }} />
      <Nav />
      <main id="main" data-lang-fade>
        <LegalArticle kind={kind} />
      </main>
      <Footer />
    </>
  );
}
