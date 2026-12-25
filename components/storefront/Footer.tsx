"use client";

import dynamic from "next/dynamic";
import { footerColumns, heroTitleFamily, type LogoConfig, type StorefrontConfig } from "./config";
import { copy, icons, LogoMark } from "./parts";
import { inLang, type Design } from "./sections";
import { useStoreData } from "./useStoreData";
import type { Payment } from "../safeOrder";
import { PaymentMark } from "../PaymentMethodIcon";
import { footerColors, footerDim, footerNameSize, readsOn } from "./footerColors";
import { jordanNumber } from "../phone";
import { useSpots } from "./spotSignal";
import { jordanParts } from "../jordanTime";
import { PAY_WORDS } from "../orderWords";
import { linkGoneIn, type Resolved, type Network, resolveLink, whatsappHref, telegramHref } from "./storeLinks";
import { SpotHole, holeWords } from "./SpotHole";
import { COLUMN_PAD } from "./storeColumn";
import { Address } from "./AnnouncementBar";

/* the report form loads after the page, only in the browser: a visitor sees the store first (the cart stays: the
   sections use it too) */
const ReportStore = dynamic(() => import("./ReportStore").then((m) => m.ReportStore), { ssr: false });

/* Visa's blue (public/logos/visa.png), the lightest of the logos' letters */
const VISA_BLUE = "#1434cb";

export function Footer({ config, data, compact, lang, shop, design, logo, namePlace, onPage, pageHref, onSection, toCategory, toProduct, partShows, reportSlug = "", onReturns, signup, pays = [], langSwitch = null }: { /* whether a link to a block of the home page shows (partLinkShows: the header's and side menu's one rule) */ partShows?: (link: string, labels: (string | undefined)[]) => boolean; /* the ways to pay whose marks the bottom row shows (footer.showPays: the checkout's own, sellsOf) */ pays?: Payment[]; /* the button that switches the language (footer.showLanguage) */ langSwitch?: React.ReactNode; /* the sign-ups he put inside the footer (sections.tsx footerSignups), at its top */ signup?: React.ReactNode; config: StorefrontConfig; data: ReturnType<typeof useStoreData>; compact: boolean; lang: "en" | "ar"; design?: Design; logo: LogoConfig; /* the designer's empty place for the store name (none: the name) */ namePlace?: React.ReactNode; onPage: (id: number) => void; /* a page's own address (?page=), so its link opens in a new tab or is copied (pages test #9, #22) */ pageHref?: (id: number) => string | undefined; onSection: (id: string) => void; /* a link that names a category of the store leads to its page (the menu's rule): which category, its address, opening it */ toCategory?: { of: (labels: (string | undefined)[], to?: string) => string | null; href: (name: string) => string | undefined; open: (name: string) => void }; /* a link to a product: its address and click (linkProps) */ toProduct?: (id: number) => { href: string; onClick?: (e: React.MouseEvent) => void; target?: string; rel?: string }; /* the store link "Report this store" is about (none: the link is not shown) */ reportSlug?: string; /* opens the return page: a store that takes return requests */ onReturns?: () => void; /* where a link to a category that is gone leads: the products customers see (shopTarget) */ shop: string }) {
  const c = copy[lang];
  const f = config.footer;
  const simple = f.style === "simple";
  /* A text in the page's language only: an empty one shows nothing (sectionBase.tsx inLang) */
  const bi = (v?: { en: string; ar: string }) => inLang(v, lang).trim();
  /* The sizes of the footer's texts, in px */
  const sizeTitle = f.sizes?.title ?? 14;
  const sizeText = f.sizes?.text ?? 14;
  const sizeName = footerNameSize(config, f.style);
  /* A title of a column: the merchant's word, or the default one */
  const word = (k: "pages" | "contact" | "follow" | "licenses") => bi(f.labels?.[k]) || c[k];
  /* The colors drawn (footerColors, the same the designer shows): the text reads on the background whatever the merchant picks.
     It is also the footer's `color`, so dimmed lines follow it; they stay readable (footerDim). */
  const fc = footerColors(config, data.color);
  const dim = (pct: number) => footerDim(fc, pct);
  /* the ways to pay's logos in their own colours (Visa's blue, black letters) don't read on this footer */
  const payTile = fc.dark || !fc.stops.every((s) => readsOn(VISA_BLUE, s));
  const ownVars = {
    "--sf-text": fc.text,
    /* a sweeping button fills with the text color and takes the ground's for its words (theme.fx sweep) */
    ...(config.theme.fx?.includes("sweep") && /^#[0-9a-f]{6}$/i.test(fc.bg) ? { "--sf-bg": fc.bg } : {}),
    "--sf-title": fc.title,
    "--sf-primary": fc.primary,
    "--sf-accent": fc.primary,
    "--sf-on": fc.onPrimary,
    color: fc.text,
    ...(fc.shadow ? { textShadow: fc.dark ? "0 1px 2px rgba(0,0,0,.55)" : "0 1px 2px rgba(255,255,255,.7)" } : {}),
  } as React.CSSProperties;
  /* In the designer a click on a text opens its field in the side panel */
  const edit = (field?: string) => (design ? (e: React.MouseEvent) => { e.stopPropagation(); design.select(field === "name" ? "identity" : "footer", field === "name" ? undefined : field); } : undefined);
  const hot = design ? "cursor-pointer rounded-md outline-2 outline-offset-4 outline-transparent transition hover:outline-dashed hover:outline-primary" : "";
  /* the same, for pieces with corners of their own (icons, the badge) */
  const hotShape = hot.replace("rounded-md ", "");
  const newTab = <span className="sr-only"> ({c.newTab})</span>;

  /* The links: a page that is gone is left out for visitors (the designer shows it struck through) */
  const pageIds = data.pages.map((p) => p.id);
  const sectionIds = [...config.sections.map((s) => s.id), "footer"];
  type Item = { key: string; title: string; to: Resolved; cat?: string | null };
  const items = (list: { id: string; label: { en: string; ar: string }; link: string; visible: boolean }[] | undefined): Item[] =>
    (list ?? [])
      /* for customers, never a link to a part of the page they don't see (it would do nothing): the header's and the side
         menu's one rule (partShows), so one whose words name a category still goes to its page. The designer keeps it,
         and its link list says so. */
      .filter((x) => x.visible && bi(x.label) && !linkGoneIn(x.link, data, config.sections) && (design || !partShows || partShows(x.link, [x.label.en, x.label.ar])))
      .map((x) => ({ key: x.id, title: bi(x.label), to: resolveLink(x.link, { pages: pageIds, sections: sectionIds }), cat: toCategory?.of([x.label.en, x.label.ar], x.link) }))
      .filter((x) => design || x.to?.kind !== "dead");
  /* The pages column: the pages of the store, then the merchant's own links. Its switch hides all of it. */
  const pageItems: Item[] = f.showLinks ? [...data.links.map((l) => ({ key: `p${l.id}`, title: l.title, to: { kind: "page", id: l.id } as Resolved })), ...items(f.tabs)] : [];
  const aProps = (to: Resolved, cat?: string | null): React.AnchorHTMLAttributes<HTMLAnchorElement> | null => {
    if (!to || to.kind === "dead") return null;
    if (design) return { href: "#", onClick: (e) => e.preventDefault() };
    if (cat && toCategory) {
      const href = toCategory.href(cat);
      return { href: href ?? "#", onClick: (e) => { if (href && (e.ctrlKey || e.metaKey || e.shiftKey || e.button > 0)) return; e.preventDefault(); toCategory.open(cat); } };
    }
    if (to.kind === "page") {
      /* its own address (a new tab or a copied link opens the page); a plain click opens it in place */
      const href = pageHref?.(to.id);
      return { href: href ?? "#", onClick: (e) => { if (href && (e.ctrlKey || e.metaKey || e.shiftKey || e.button > 0)) return; e.preventDefault(); onPage(to.id); } };
    }
    if (to.kind === "product") return toProduct ? toProduct(to.id) : null;
    if (to.kind === "section") return { href: `#${to.id}`, onClick: (e) => { e.preventDefault(); onSection(to.id); } };
    /* a category the store no longer has (renamed or removed): all the products */
    if (to.kind === "cat") {
      const sh = shop;
      return { href: sh ? `#${sh}` : "#", onClick: (e) => { e.preventDefault(); if (sh) onSection(sh); } };
    }
    return to.blank ? { href: to.href, target: "_blank", rel: "noreferrer" } : { href: to.href };
  };

  const networks: Network[] = ["instagram", "facebook", "x", "youtube", "snapchat", "tiktok"];
  const socials = networks.flatMap((key, i) => {
    const to = resolveLink(f.social[key] ?? "", { social: key });
    return to?.kind === "url" ? [{ key, href: to.href, blank: to.blank, icon: icons.social[i] }] : [];
  });
  type Line = { key: string; icon: React.ReactNode; text: string; /* an address with no spaces: too long for its column, it goes on after its @ or a dot (Address) */ breaks?: boolean; ltr: boolean; href: string; blank?: boolean };
  /* a Jordan number calls +962 and the number without its 0 (a "+962 079…" would call nowhere) */
  const tel = jordanNumber(data.phone) ? ({ kind: "url", href: `tel:+962${jordanNumber(data.phone)}`, blank: false } as const) : resolveLink(data.phone);
  const mail = resolveLink(f.email);
  /* the design's own WhatsApp, or the one given in setup */
  const whatsapp = f.whatsapp?.trim() || data.whatsapp;
  const address = bi(f.address);
  const contactLines: Line[] = ([
    data.phone && { key: "phone", icon: icons.phone, text: data.phone, ltr: true, href: tel?.kind === "url" && tel.href.startsWith("tel:") ? tel.href : "" },
    whatsapp && { key: "whatsapp", icon: icons.whatsapp, text: whatsapp, ltr: true, href: whatsappHref(whatsapp), blank: true },
    f.telegram?.trim() && { key: "telegram", icon: icons.telegram, text: f.telegram, ltr: true, href: telegramHref(f.telegram), blank: true },
    f.email?.trim() && { key: "email", icon: icons.mail, text: f.email, breaks: true, ltr: true, href: mail?.kind === "url" && mail.href.startsWith("mailto:") ? mail.href : "" },
    address && { key: "address", icon: icons.pin, text: address, ltr: false, href: "" },
  ] as (Line | false | "" | undefined)[]).filter((x): x is Line => !!x);
  /* The about text: the footer's own words when it has some, otherwise the store's description (Store identity) */
  const aboutText = (f.about == null ? "" : bi(f.about)) || data.description;

  /* His licenses: the first (certificate) and the others he added (moreCertificates, up to MAX_LICENSES in all), each its
     own badge; one with nothing in it is not shown */
  const certs = [f.certificate, ...(f.moreCertificates ?? [])].flatMap((cert) => {
    const number = cert?.number?.trim() ?? "";
    const other = cert?.kind === "other" ? cert.label?.trim() ?? "" : "";
    if (!cert || !(number || cert.logo || other)) return [];
    /* The words of the badge show with a number or a name of his own; a logo alone is named for screen readers */
    const text = number || other ? other || c.certificate[cert.kind] || c.certificate.commercial : "";
    const link = resolveLink(cert.url);
    return [{ number, other, text, logo: cert.logo, url: link?.kind === "url" ? link : null }];
  });
  const hasCertificate = certs.length > 0;

  /* The links of each link column. A page is listed once in the whole footer: the first column (in his order) that shows it keeps
     it, and the others leave it out. A theme's link column can lead to his page (Founders' «Exchanges» goes to his return policy,
     see mergeFooter in themes.ts) while his pages column lists all his pages, so his Returns page showed twice. Done here, when
     the footer is drawn, so stores saved before this are right too. A hidden column (or the pages column with its switch off,
     whose list is then empty) keeps nothing, so the page still shows where the customer can see it. */
  const listed = new Set<number>();
  const firstTime = (x: Item) => {
    /* a link that opens a category goes there, not to the page */
    if (x.to?.kind !== "page" || (x.cat && toCategory)) return true;
    if (listed.has(x.to.id)) return false;
    listed.add(x.to.id);
    return true;
  };
  const colItems = new Map<string, Item[]>();
  for (const col of footerColumns(f)) {
    if (col.visible === false || (col.kind !== "pages" && col.kind !== "custom")) continue;
    colItems.set(col.id, (col.kind === "pages" ? pageItems : items(col.links)).filter(firstTime));
  }
  const linksOf = (col: ReturnType<typeof footerColumns>[number]) => colItems.get(col.id) ?? [];
  /* The columns, in the order the merchant chose. Visitors only see a column with something in it; the designer also shows empty ones. */
  const isOn = (col: ReturnType<typeof footerColumns>[number]) => {
    if (col.visible === false) return false;
    if (col.kind === "about") return !!(f.showLogo || aboutText);
    if (col.kind === "pages") return f.showLinks && (linksOf(col).length > 0 || !!design);
    if (col.kind === "contact") return f.showContact && (contactLines.length > 0 || !!design);
    if (col.kind === "social") return f.showSocial && (socials.length > 0 || !!design);
    if (col.kind === "licenses") return hasCertificate;
    return linksOf(col).length > 0 || !!design;
  };
  /* the designer's settings of a column that does not show (hidden, or nothing in it yet) are open: it gets a dashed place */
  const spots = useSpots();
  const spotted = (col: ReturnType<typeof footerColumns>[number]) => !!design && spots.some((s) => s.key === `footer:${col.kind}`);
  const shown = footerColumns(f).filter((col) => isOn(col) || spotted(col));

  /* The parts both styles share */
  /* a long title breaks between words; inside a word only when one word alone is wider than the column */
  const heading = (text: string) => text && <h2 className={`${simple ? "mb-2" : "mb-3"} font-extrabold [overflow-wrap:break-word] [word-break:normal]`} style={{ fontSize: sizeTitle, color: "var(--sf-title)" }}><bdi>{text}</bdi></h2>;
  const brand = f.showLogo && (
    <div onClick={edit("name")} className={`inline-flex min-w-0 max-w-full items-center gap-2.5 font-extrabold ${hot}`} style={{ fontFamily: config.identity.nameFont ? heroTitleFamily(config.identity.nameFont) : "var(--sf-heading)", fontSize: sizeName, color: fc.name || undefined }}>
      {config.identity.showLogo && <LogoMark logo={logo} name={data.name} tile />}
      <span className="min-w-0">{namePlace ?? <bdi>{data.name}</bdi>}</span>
    </div>
  );
  const textSize = simple ? undefined : sizeText;
  const linkList = (label: string, list: Item[]) => (
    <nav aria-label={label || c.pages}>
      <ul className={simple ? "flex flex-wrap items-center gap-x-6 gap-y-2 font-medium" : "space-y-2"} style={{ color: dim(simple ? 75 : 70), fontSize: textSize }}>
        {/* an empty column: customers never see it; the designer says so and where to fill it */}
        {design && list.length === 0 && <li className="rounded-md border border-dashed border-current px-2 py-1 text-xs opacity-60">{lang === "ar" ? "لا روابط هنا بعد، فلا يراه العملاء. أضف روابطه من إعدادات التذييل" : "No links here yet, so customers don't see it. Add links in the footer settings"}</li>}
        {list.map((l) => {
          const p = aProps(l.to, l.cat);
          return (
            <li key={l.key}>
              {p ? (
                <a {...p} className="transition hover:text-[var(--sf-primary)]"><bdi>{l.title}</bdi>{p.target && newTab}</a>
              ) : l.to?.kind === "dead" ? (
                <span className="line-through opacity-50" title={c.missingPage}><bdi>{l.title}</bdi></span>
              ) : (
                <span><bdi>{l.title}</bdi></span>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
  const contactList = (
    <ul className={simple ? "space-y-2.5" : "space-y-2"} style={{ color: dim(simple ? 75 : 70), fontSize: textSize }}>
      {design && contactLines.length === 0 && <li className="rounded-md border border-dashed border-current px-2 py-1 text-xs opacity-60">{lang === "ar" ? "لا بيانات تواصل بعد، فلا يراه العملاء" : "No contact details yet, so customers don't see it"}</li>}
      {contactLines.map((x) => {
        const body = (
          <>
            <span className="shrink-0">{x.icon}</span>
            <span dir={x.ltr ? "ltr" : undefined} className="min-w-0">{x.breaks ? <Address text={x.text} /> : x.ltr ? x.text : <bdi>{x.text}</bdi>}</span>
          </>
        );
        return (
          <li key={x.key} data-spot={`footer:${x.key}`} onClick={edit(x.key)} className={`flex min-w-0 items-center gap-2 ${hot}`}>
            {x.href && !design ? (
              <a href={x.href} {...(x.blank ? { target: "_blank", rel: "noreferrer" } : {})} className="flex min-w-0 items-center gap-2 transition hover:text-[var(--sf-primary)]">{body}{x.blank && newTab}</a>
            ) : body}
          </li>
        );
      })}
    </ul>
  );
  const chip = simple
    ? "grid h-9 w-9 place-items-center rounded-full border-2 border-[var(--sf-text)] text-[var(--sf-text)]"
    : `grid h-10 w-10 place-items-center rounded-full text-[var(--sf-primary)] ring-1 ${fc.dark ? "bg-white/10 ring-white/15" : "bg-white ring-black/[0.08]"}`;
  const socialList =
    socials.length === 0 ? (
      /* no accounts yet: the networks, dimmed, in the designer only */
      <ul aria-hidden className="flex flex-wrap gap-2 opacity-40">
        {icons.social.map((icon, k) => <li key={k} onClick={edit(`social-${networks[k]}`)} className={`${chip} ${hotShape}`}>{icon}</li>)}
      </ul>
    ) : (
      <ul className="flex flex-wrap gap-2">
        {socials.map((x) => (
          <li key={x.key}>
            <a href={x.href} {...(x.blank ? { target: "_blank", rel: "noreferrer" } : {})} aria-label={x.blank ? `${c.networks[x.key]} (${c.newTab})` : c.networks[x.key]} onClick={design ? (e) => { e.preventDefault(); edit(`social-${x.key}`)?.(e); } : undefined} className={`${chip} ${hotShape} transition hover:-translate-y-0.5`}>
              {x.icon}
            </a>
          </li>
        ))}
      </ul>
    );
  const certBody = (cert: (typeof certs)[number]) => (
    <>
      {cert.logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={cert.logo} alt={cert.text ? "" : cert.other || c.licenses} className={simple ? "h-8 w-auto max-w-[5rem] object-contain" : "h-9 w-auto max-w-[5.5rem] object-contain"} />
      ) : (
        <span className="shrink-0 text-[var(--sf-primary)]">{icons.shield}</span>
      )}
      {cert.text && (
        <span className="min-w-[7rem] flex-1">
          {cert.text}
          {cert.number && <> <span dir="ltr">{cert.number}</span></>}
        </span>
      )}
    </>
  );
  /* the badge's words follow «النصوص والروابط» / "Texts and links" (a little smaller, as at the first size: 12 px at 14); in a
     narrow column they go under the logo instead of being squeezed into a thin strip beside it */
  const certCls = simple ? "flex max-w-full flex-wrap items-center gap-2 font-semibold" : `inline-flex max-w-full flex-wrap items-center gap-3 rounded-2xl px-3.5 py-2.5 font-semibold ring-1 ${fc.dark ? "bg-white/10 ring-white/15" : "bg-white ring-black/[0.08]"}`;
  const certSize = { fontSize: Math.round((sizeText * 6) / 7) };
  const certBadge = (cert: (typeof certs)[number], i: number) => cert.url ? (
    <a key={i} href={cert.url.href} {...(cert.url.blank ? { target: "_blank", rel: "noreferrer" } : {})} onClick={design ? (e) => { e.preventDefault(); edit("licenses")?.(e); } : undefined} className={`${certCls} ${hotShape} transition hover:-translate-y-0.5`} style={simple ? { ...certSize, color: dim(75) } : certSize}>{certBody(cert)}{cert.url.blank && newTab}</a>
  ) : (
    <div key={i} onClick={edit("licenses")} className={`${certCls} ${hotShape}`} style={simple ? { ...certSize, color: dim(75) } : certSize}>{certBody(cert)}</div>
  );

  /* One column: its title and its content */
  const column = (col: (typeof shown)[number]) => {
    const cls = "min-w-0 [overflow-wrap:anywhere]";
    /* each column says which part of the designer's footer settings fills it (see spotSignal) */
    const spot = `footer:${col.kind}`;
    if (!isOn(col)) {
      const hw = holeWords[lang];
      const title = col.kind === "about" ? "" : col.kind === "pages" ? word("pages") : col.kind === "contact" ? word("contact") : col.kind === "social" ? word("follow") : col.kind === "licenses" ? word("licenses") : bi(col.title);
      return (
        <div key={col.id} className={cls}>
          {heading(title)}
          <SpotHole spot={spot} text={col.visible === false ? hw.column : col.kind === "licenses" ? hw.license : col.kind === "about" ? hw.about : hw.column} />
        </div>
      );
    }
    if (col.kind === "about")
      return (
        <div key={col.id} data-spot={spot} className={`${cls} ${simple ? "max-w-xs" : ""}`} style={!simple && !compact ? { gridColumn: "span 2" } : undefined}>
          {brand}
          {aboutText && <p data-spot="footer:about" onClick={edit("about")} className={`${simple ? "mt-2" : "mt-3 max-w-sm"} block whitespace-pre-line leading-relaxed ${hot}`} style={{ color: dim(simple ? 70 : 65), fontSize: textSize }}><bdi>{aboutText}</bdi></p>}
          {!aboutText && design && spots.some((s) => s.key === "footer:about") && <SpotHole spot="footer:about" text={holeWords[lang].about} className="mt-3" />}
        </div>
      );
    if (col.kind === "pages" || col.kind === "custom") {
      const title = col.kind === "pages" ? word("pages") : bi(col.title);
      return (
        <div key={col.id} data-spot={spot} className={cls}>
          {heading(title)}
          {linkList(title, linksOf(col))}
        </div>
      );
    }
    if (col.kind === "contact")
      return (
        <div key={col.id} data-spot={spot} className={cls}>
          {heading(word("contact"))}
          {contactList}
        </div>
      );
    if (col.kind === "social")
      return (
        <div key={col.id} data-spot={spot} className={cls}>
          {heading(word("follow"))}
          {socialList}
        </div>
      );
    return (
      <div key={col.id} data-spot={spot} onClick={edit("licenses")} className={cls}>
        {heading(word("licenses"))}
        {certs.length > 1 ? <div className="flex flex-col items-start gap-2">{certs.map(certBadge)}</div> : certs.map(certBadge)}
      </div>
    );
  };

  const ring = design && <span aria-hidden className={`pointer-events-none absolute inset-1 rounded-xl ring-2 ring-primary transition ${design.selected === "footer" ? "opacity-100" : "opacity-0 group-hover/sel:opacity-100"}`} />;
  /* The copyright line and "Made with Bastah" are fixed. The merchant can neither change nor remove them, nor the
     "Report this store" link beside it (ReportStore.tsx) that customers of a live store get. */
  const bottom = (
    <div className={`flex flex-wrap items-center justify-between gap-2 border-t text-xs ${simple ? "border-sf-text/10" : fc.dark ? "border-white/10" : "border-black/[0.06]"} ${compact ? "px-4 py-4" : "px-8 py-5"}`} style={{ color: dim(55) }}>
      <span>© {jordanParts(Date.now()).y} <bdi>{data.name}</bdi>. {c.rights}</span>
      {(pays.length > 0 || langSwitch) && (
        <span className="flex flex-wrap items-center gap-2">
          {/* the marks of the ways to pay the store takes now: bare on a light footer; on a dark or coloured one each on a
              white tile, where the logos' dark letters could not be read */}
          {pays.length > 0 && (
            <ul className={`flex flex-wrap items-center ${payTile ? "gap-1.5" : "gap-x-4 gap-y-1.5"}`} aria-label={lang === "ar" ? "طرق الدفع" : "Ways to pay"}>
              {pays.map((k) => (
                <li key={k} className={`inline-flex h-8 items-center text-[11px] font-semibold ${payTile ? "rounded-md bg-white px-2 text-[#1f0433]" : ""}`}>
                  <PaymentMark method={k} name={PAY_WORDS[k][lang]} />
                </li>
              ))}
            </ul>
          )}
          {langSwitch}
        </span>
      )}
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span>{c.made}</span>
        {onReturns && (
          <button type="button" onClick={onReturns} className="underline-offset-2 hover:underline">
            {lang === "ar" ? "طلب إرجاع" : "Request a return"}
          </button>
        )}
        {reportSlug && <ReportStore slug={reportSlug} lang={lang} />}
      </span>
    </div>
  );

  /* The simple footer: the columns in one row that wraps, then the copyright line */
  if (simple)
    return (
      <footer data-sf="footer" onClick={() => design?.select("footer")} className={`group/sel relative ${config.theme.hairlines ? "mt-24 border-t border-[color-mix(in_srgb,var(--sf-primary)_60%,transparent)]" : "mt-6"} ${design ? "cursor-pointer" : ""}`} data-sf-name={config.theme.fx?.includes("nada") ? data.name.trim() : undefined} style={{ ...(config.theme.fx?.includes("nada") ? ({ "--sf-namelen": Math.max(4, data.name.trim().length) } as React.CSSProperties) : {}), background: fc.autoBg ? "transparent" : fc.bg, ...ownVars, paddingInline: COLUMN_PAD }}>
        {signup && <div onClick={(e) => design && e.stopPropagation()} className="border-b" style={{ borderColor: "color-mix(in srgb, currentColor 12%, transparent)" }}>{signup}</div>}
        <div className={`flex flex-wrap items-start justify-between gap-x-10 gap-y-5 ${compact ? "px-4 py-6" : "px-8 py-8"}`} style={{ fontSize: sizeText }}>
          {shown.map(column)}
        </div>
        {ring}
        {bottom}
      </footer>
    );
  /* The full footer: columns that wrap onto more rows (the about column twice as wide), one under the other on a phone */
  return (
    <footer data-sf="footer" onClick={() => design?.select("footer")} className={`group/sel relative mt-6 ${config.theme.hairlines ? "border-t border-[color-mix(in_srgb,var(--sf-primary)_60%,transparent)]" : ""} ${design ? "cursor-pointer" : ""}`} data-sf-name={config.theme.fx?.includes("nada") ? data.name.trim() : undefined} style={{ ...(config.theme.fx?.includes("nada") ? ({ "--sf-namelen": Math.max(4, data.name.trim().length) } as React.CSSProperties) : {}), background: fc.bg, ...ownVars, paddingInline: COLUMN_PAD }}>
      {signup && <div onClick={(e) => design && e.stopPropagation()} className="border-b" style={{ borderColor: "color-mix(in srgb, currentColor 12%, transparent)" }}>{signup}</div>}
      <div data-sf-footcols="" className={`grid gap-8 ${compact ? "grid-cols-1 px-4 py-9" : "px-8 py-12"}`} style={compact ? undefined : { gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))" }}>
        {shown.map(column)}
      </div>
      {ring}
      {bottom}
    </footer>
  );
}
