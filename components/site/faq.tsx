"use client";

import { Faq } from "@/components/Sections";
import { storePays, usePublicSettings } from "@/components/platformPublic";
import { useSiteLang } from "@/components/useSiteContent";
import { PageCta, PageHero } from "./parts";
import { FAQ_ITEMS, FAQ_META, FAQ_WORDS } from "./faqContent";
import "./resources.css";

/* The FAQ page (/faq): every question open on one page, drawn like the landing page's (components/Sections.tsx Faq).
   Words: components/site/faqContent.ts. The ways to pay are the ones Diwan has on now, so the answer never names one that
   is off. */

export function FaqPage() {
  const lang = useSiteLang();
  const pays = storePays(usePublicSettings());
  const p = FAQ_WORDS.pay;
  const names = pays.map((x) => p.names[x][lang]);
  const list = lang === "ar" ? names.join(" و") : names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names.join("");
  const payAnswer = p.answer[lang].replace("{list}", list) + (pays.includes("card") ? ` ${p.card[lang]}` : "");
  const items = FAQ_ITEMS.flatMap((x) =>
    x === "pay" ? (names.length ? [{ q: p.q[lang], a: payAnswer }] : []) : [{ q: x.q[lang], a: x.a[lang], ...(x.pending ? { pending: x.pending[lang] } : {}) }],
  );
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
