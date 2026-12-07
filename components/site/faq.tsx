"use client";

import { Faq } from "@/components/Sections";
import { useSiteLang } from "@/components/useSiteContent";
import { PageCta, PageHero } from "./parts";
import { FAQ_ITEMS, FAQ_META, FAQ_WORDS } from "./faqContent";
import "./resources.css";

/* The FAQ page (/faq): every question open on one page, drawn like the landing page's (components/Sections.tsx Faq).
   Words: components/site/faqContent.ts. */

export function FaqPage() {
  const lang = useSiteLang();
  const items = FAQ_ITEMS.map((x) => ({ q: x.q[lang], a: x.a[lang], ...(x.pending ? { pending: x.pending[lang] } : {}) }));
  return (
    <>
      <PageHero crumbs={[{ label: FAQ_META.title }]} eyebrow={FAQ_WORDS.eyebrow} title={FAQ_WORDS.headline} lead={FAQ_WORDS.lead} actions={false} />
      <div className="rs-faq">
        <Faq items={items} title={FAQ_META.title[lang]} all={false} />
      </div>
      <PageCta />
    </>
  );
}
