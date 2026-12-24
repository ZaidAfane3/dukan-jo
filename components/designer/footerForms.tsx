"use client";

/* The footer's forms: its columns, contact, social pages, licenses and look. */

import { Fragment, useEffect, useRef, useState } from "react";
import { latin } from "../digits";
import type { Lang } from "../content";
import { footerColumns, FOOTER_SIZES, type FooterColumn, isHisColumn, type StorefrontConfig } from "../storefront/config";
import { MAX_LICENSES } from "../storefront/config";
import { copy as storeCopy, fillColors, icons as storeIcons, isGradient } from "../storefront/parts";
import { staffStorePage } from "../staffStore";
import { useKind } from "../store/memory";
import { useItemKeys } from "./itemKeys";
import { hasStoreContact } from "../safe";
import { RudeNote } from "../RudeNote";
import { digitsOnlyError, isJordanNumber, numberError, typedAnyPhone, typedPhone } from "../phone";
import { useSpotWhile, type Spot } from "../storefront/spotSignal";
import { Blocked, ColorPicker, Field, input, Toggle } from "./controls";
import { dc } from "./copy";
import { storePays, usePublicSettings } from "../platformPublic";
import { storeOnlyLang } from "../storeEnglish";
import { orderPays, savedPays } from "../safeOrder";
import { load as loadInfoPages } from "../infoPagesStore";
import { footerColors, footerNameSize } from "../storefront/footerColors";
import { noText, popT, enLimit, arLimit, limitWords, englishT, listB } from "./panelWords";
import { why, type Draft, type Update, type SetCfg, configSetter, ic, Seg, FillPicker, Stepper, Part, CharCount, UploadBox, type FootBlock, Bad } from "./panelParts";
import { LinkAsk, ItemList, AddLimited, ItemCard, newId, reorder, OnOff, MoveRow, useGrip, useDragRow, Grip, OrderRow } from "./listParts";
import { type FooterCfg, type Tabs, okWeb, otherLinks, OwnLinksForm, newTab } from "./linkForms";

/* the footer's column each part of its screen fills (its layout and colors are the whole footer) */
const footSpot: Partial<Record<FootBlock, string>> = { links: "footer:pages", contact: "footer:contact", social: "footer:social", licenses: "footer:licenses" };
/** Points the preview at a part of the store while it is given (for places that are not a Part or a screen) */
function PointAt({ spot }: { spot: Spot | null }) {
  useSpotWhile(spot);
  return null;
}
const colFlag = { pages: "showLinks", contact: "showContact", social: "showSocial" } as const;
const hasFlag = (k: FooterColumn["kind"]): k is keyof typeof colFlag => k in colFlag;
function colOn(f: FooterCfg, col: FooterColumn) {
  if (col.visible === false) return false;
  return hasFlag(col.kind) ? f[colFlag[col.kind]] : true;
}
/* a column of his own details (his pages, about, contact, social: isHisColumn) turned on or off here is his own choice: a theme
   put on later keeps it (themes.ts mergeFooter) */
function colTurn(f: FooterCfg, id: string, v: boolean): FooterCfg {
  const columns = footerColumns(f).map((x) => (x.id === id ? { ...x, visible: v, ...(isHisColumn(x.kind) ? { byHim: true } : {}) } : x));
  const kind = columns.find((x) => x.id === id)?.kind;
  return kind && hasFlag(kind) ? { ...f, columns, [colFlag[kind]]: v } : { ...f, columns };
}
const colOf = (f: FooterCfg, kind: FooterColumn["kind"]) => footerColumns(f).find((x) => x.kind === kind) as FooterColumn;
const hasLicense = (f: FooterCfg) => [f.certificate, ...(f.moreCertificates ?? [])].some((c) => !!(c.number?.trim() || c.logo || (c.kind === "other" && c.label?.trim())));
/* The built-in columns keep their title in the footer's own words (empty: the store's usual word) */
const wordKey = { pages: "pages", contact: "contact", social: "follow", licenses: "licenses" } as const;
type WordKind = keyof typeof wordKey;
const isWord = (k: FooterColumn["kind"]): k is WordKind => k in wordKey;
/** The name a column has in the store, as the storefront picks it: this language, then the other one, then the usual word ("" for an untitled column of his own) */
function colName(f: FooterCfg, col: FooterColumn, lang: Lang) {
  const other = lang === "ar" ? "en" : "ar";
  if (col.kind === "custom") return col.title?.[lang]?.trim() || col.title?.[other]?.trim() || "";
  if (isWord(col.kind)) {
    const k = wordKey[col.kind];
    return f.labels?.[k]?.[lang]?.trim() || f.labels?.[k]?.[other]?.trim() || storeCopy[lang][k];
  }
  return popT[lang].cAbout;
}
const hexOr = (v: string, d: string) => {
  const c = fillColors(v)[0] ?? "";
  return /^#[0-9a-f]{6}$/i.test(c) ? c : d;
};
/** A social account: its page's address, or its name ("@shop", or "shop" with no dot), as the store reads it (StorefrontTheme resolveLink) */
export const okSocial = (v: string) => !v.trim() || /^@[\w.-]{1,60}$/.test(v.trim()) || /^[\w-]{1,60}$/.test(v.trim()) || okWeb(v);
export const okEmail = (v: string) => !v.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
/** A phone or WhatsApp number of the store: empty, or a Jordan mobile or landline (see jordanNumber) */
export const okPhone = (v: string) => !v.trim() || isJordanNumber(v);

/** The title of a built-in column, at the top of the form that edits what it shows */
function ColTitle({ lang, cfg, setCfg, kind }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg; kind: WordKind }) {
  const pp = popT[lang];
  const key = wordKey[kind];
  const other = lang === "ar" ? "en" : "ar";
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold text-fg/80">{pp.colTitle}</p>
      <input
        data-field={`title-${kind}`}
        value={cfg.footer.labels?.[key]?.[lang] ?? ""}
        onChange={(e) => {
          const v = e.target.value;
          setCfg((c) => ({ ...c, footer: { ...c.footer, labels: { pages: noText, contact: noText, follow: noText, licenses: noText, ...(c.footer.labels ?? {}), [key]: { ...(c.footer.labels?.[key] ?? noText), [lang]: v } } } }));
        }}
        placeholder={cfg.footer.labels?.[key]?.[other]?.trim() || storeCopy[lang][key]}
        aria-label={pp.colTitle}
        maxLength={30}
        className={`${input} h-11`}
      />
      <CharCount value={cfg.footer.labels?.[key]?.[lang] ?? ""} text={cfg.footer.labels?.[key]} max={30} />
      <RudeNote lang={lang} text={cfg.footer.labels?.[key]?.[lang]} />
      <p className="mt-1.5 text-xs text-muted">{pp.wordsHint}</p>
    </div>
  );
}

/** At the top of the form that fills a built-in column, while that column is hidden. A column is shown or hidden in one place
    only, its switch in the list of columns, so this says so and opens that list. */
function ColOff({ lang, cfg, kind, go }: { lang: Lang; cfg: StorefrontConfig; kind: FooterColumn["kind"]; go: (b: FootBlock) => void }) {
  if (colOn(cfg.footer, colOf(cfg.footer, kind))) return null;
  const pp = popT[lang];
  return (
    <div className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-800">
      <p>{pp.colHidden}</p>
      <button type="button" onClick={() => go("layout")} className="mt-1 font-semibold underline">{pp.colHiddenOpen}</button>
    </div>
  );
}

/** One part of a long screen (the footer's): its icon and name, a short look at what is in it while closed, and a ▾.
    Several can be open at once. It slides open like a Part, and while closed nothing inside can be reached with the keyboard. */
function Block({ id, title, icon: ico, preview, open, onToggle, children }: { id: string; title: string; icon: React.ReactNode; preview?: string; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  /* what is inside is made the first time it opens, and then stays so it can slide closed again */
  const [made, setMade] = useState(open);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) setMade(true);
    box.current?.toggleAttribute("inert", !open);
  }, [open]);
  return (
    <section data-block={id} className={`scroll-mt-3 rounded-xl border transition ${open ? "border-fg/15 bg-card" : "border-fg/10"}`}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 px-3 py-2.5 text-start">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-soft text-primary">{ico}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold leading-snug text-black [overflow-wrap:anywhere]">{title}</span>
          {preview && !open && <span dir="auto" className="cut-end text-xs text-muted">{preview}</span>}
        </span>
        <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-md transition duration-300 ${open ? "rotate-180 text-primary" : "text-muted"}`}>{ic.chevron}</span>
      </button>
      <div ref={box} className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
        <div className="min-h-0 overflow-hidden">{made && <div className="space-y-4 border-t border-fg/10 px-3 pb-4 pt-3">{children}</div>}</div>
      </div>
    </section>
  );
}

/** The whole footer on one screen, in parts: its columns and style, its links, the contact details, the social media accounts,
    the licenses, and its colors and text sizes. The columns part is open at first (it is the map of the footer: each column's
    pencil opens the part that fills it). `ask` opens a part from outside (a text clicked in the preview). */
export function FooterForm({ lang, draft, update, ask }: { lang: Lang; draft: Draft; update: Update; ask: { block: FootBlock; n: number } | null }) {
  const t = dc[lang];
  const fb = t.footBlocks;
  const cfg = draft.config;
  const f = cfg.footer;
  const setCfg = configSetter(update);
  const [opened, setOpened] = useState<FootBlock[]>(() => [ask?.block ?? "layout"]);
  /* opens a part (the others stay as they are) and brings it into view */
  const go = (b: FootBlock) => {
    setOpened((o) => (o.includes(b) ? o : [...o, b]));
    setTimeout(() => document.querySelector(`[data-block="foot-${b}"]`)?.scrollIntoView({ block: "start", behavior: "smooth" }), 60);
  };
  useEffect(() => {
    if (ask) go(ask.block);
  }, [ask?.block, ask?.n]);
  const toggle = (b: FootBlock) => setOpened((o) => (o.includes(b) ? o.filter((x) => x !== b) : [...o, b]));
  /* an open part points the preview at its column (the newest one opened shows) */
  const block = (b: FootBlock, title: string, ico: React.ReactNode, preview: string | undefined, body: React.ReactNode) => (
    <Fragment key={b}>
      <PointAt spot={opened.includes(b) && footSpot[b] ? { key: footSpot[b]!, label: title } : null} />
      <Block id={`foot-${b}`} title={title} icon={ico} preview={preview} open={opened.includes(b)} onToggle={() => toggle(b)}>{body}</Block>
    </Fragment>
  );
  const off = (kind: FooterColumn["kind"]) => !colOn(f, colOf(f, kind));
  /* the links column lists the store pages shown in the footer, then his own links: the count says the same (only links
     the footer shows in this language: switched on, named in it, and leading somewhere) */
  const ownLinks = (loadInfoPages() as { published: boolean; footer: boolean }[]).filter((p) => p.published && p.footer).length + (f.tabs ?? []).filter((x) => x.visible && x.label[lang]?.trim() && x.link?.trim()).length;
  /* only the accounts the footer shows (one written wrong is not, and the save stops at it) */
  const socials = Object.values(f.social).filter((v) => v?.trim() && okSocial(v)).length;
  const contact = [draft.identity.phone && `+962 ${draft.identity.phone}`, f.whatsapp, f.email].find((v) => v?.trim()) || undefined;
  return (
    <>
      <p className="text-xs leading-relaxed text-muted">{fb.hint}</p>
      <div className="space-y-2.5">
        {block("layout", fb.layout, ic.columns, (f.style ?? "full") === "simple" ? popT[lang].footerSimple : popT[lang].footerFull, <FooterLayoutForm lang={lang} cfg={cfg} setCfg={setCfg} go={go} />)}
        {block("links", fb.links, ic.link, off("pages") ? fb.off : fb.count.replace("{n}", String(ownLinks)), <FooterLinksForm lang={lang} cfg={cfg} setCfg={setCfg} go={go} />)}
        {block("contact", t.rows.service, ic.headset, off("contact") ? fb.off : contact, <ServiceForm lang={lang} draft={draft} update={update} go={go} />)}
        {block("social", t.rows.social, ic.share, off("social") ? fb.off : fb.accounts.replace("{n}", String(socials)), <SocialForm lang={lang} cfg={cfg} setCfg={setCfg} go={go} />)}
        {block("licenses", t.rows.certificate, ic.badge, off("licenses") ? fb.off : f.certificate.number.trim() || undefined, <CertificateForm lang={lang} cfg={cfg} setCfg={setCfg} go={go} />)}
        {block("look", fb.look, ic.palette, undefined, <FooterLookForm lang={lang} cfg={cfg} setCfg={setCfg} storeColor={draft.identity.color} />)}
      </div>
    </>
  );
}

/** The footer's style and its columns (which ones, in which order) */
function FooterLayoutForm({ lang, cfg, setCfg, go }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg; /* opens another part of the footer's screen */ go: (b: FootBlock) => void }) {
  const pp = popT[lang];
  const style = cfg.footer.style ?? "full";
  return (
    <>
      <Part lang={lang} label={pp.footerStyle} preview={style === "simple" ? pp.footerSimple : pp.footerFull}>
        <Seg value={style} onChange={(st) => setCfg((c) => ({ ...c, footer: { ...c.footer, style: st } }))} options={[{ key: "full", label: pp.footerFull }, { key: "simple", label: pp.footerSimple }]} />
      </Part>
      <FooterColumnsForm lang={lang} cfg={cfg} setCfg={setCfg} go={go} />
      {/* «زر العودة للأعلى» / "Back to top button" (storefront BackToTop) */}
      <div className="space-y-1">
        <Toggle on={!!cfg.footer.backToTop} onChange={(backToTop) => setCfg((c) => ({ ...c, footer: { ...c.footer, backToTop } }))} label={lang === "ar" ? "زر «العودة للأعلى»" : "'Back to top' button"} />
        <p className="text-xs text-muted">{lang === "ar" ? "سهم صغير في زاوية الصفحة يظهر بعد النزول، يعيد العميل إلى أعلى الصفحة." : "A small arrow in the corner of the page, shown once customers scroll down, that takes them back to the top."}</p>
      </div>
      <FooterBottomForm lang={lang} cfg={cfg} setCfg={setCfg} />
    </>
  );
}

/* The footer's bottom row: the marks of the ways to pay and a language button (footer.showPays, footer.showLanguage) */
const footBottomT = {
  ar: { title: "أسفل التذييل", pays: "إظهار طرق الدفع", paysHint: "تظهر فقط الطرق التي يقبلها متجرك الآن عند الدفع (مثل كليك والدفع عند الاستلام). البطاقة تظهر حين تصبح متاحة.", paysNone: "متجرك لا يقبل أي طريقة دفع الآن، فلن يظهر شيء للعملاء.", lang: "إظهار زر تغيير اللغة", langHint: "زر «English» / «العربية» بجانب طرق الدفع." },
  en: { title: "Bottom of the footer", pays: "Show the ways to pay", paysHint: "Only the ways your store takes at checkout now show (like CliQ and Cash on delivery). Card shows once it is available.", paysNone: "Your store takes no way to pay right now, so customers see nothing here.", lang: "Show a language button", langHint: "An «English» / «العربية» button beside the ways to pay." },
} as const;
function FooterBottomForm({ lang, cfg, setCfg }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg }) {
  const w = footBottomT[lang];
  const platform = usePublicSettings();
  const englishOn = platform.store_english.on;
  const oneLang = storeOnlyLang(cfg, englishOn) !== null;
  const setup = useKind("setup", !staffStorePage());
  const takes = orderPays(storePays(platform), savedPays(setup.state === "ready" ? setup.value.pays : undefined));
  const set = (patch: Partial<StorefrontConfig["footer"]>) => setCfg((c) => ({ ...c, footer: { ...c.footer, ...patch } }));
  return (
    <Part lang={lang} label={w.title}>
      <div className="space-y-4">
        <div>
          <Toggle on={!!cfg.footer.showPays} onChange={(showPays) => set({ showPays })} label={w.pays} />
          <p className="mt-1.5 text-xs leading-relaxed text-muted">{takes.length ? w.paysHint : w.paysNone}</p>
        </div>
        <Blocked when={oneLang} why={why(lang, englishT.ar.footer, englishT.en.footer)}>
          <div>
            <Toggle on={!!cfg.footer.showLanguage} onChange={(showLanguage) => set({ showLanguage })} label={w.lang} />
            <p className="mt-1.5 text-xs leading-relaxed text-muted">{w.langHint}</p>
          </div>
        </Blocked>
      </div>
    </Part>
  );
}

/** The links column: its title, where its links come from, and his own links */
function FooterLinksForm({ lang, cfg, setCfg, go }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg; go: (b: FootBlock) => void }) {
  const pp = popT[lang];
  return (
    <>
      <ColOff lang={lang} cfg={cfg} kind="pages" go={go} />
      <ColTitle lang={lang} cfg={cfg} setCfg={setCfg} kind="pages" />
      <p className="text-xs leading-relaxed text-muted">{pp.pagesHint}</p>
      <OwnLinksForm lang={lang} tabs={cfg.footer.tabs ?? []} update={(fn) => setCfg((c) => ({ ...c, footer: { ...c.footer, tabs: fn(c.footer.tabs ?? []) } }))} title={pp.tabsTitle} hint={pp.tabsHint} add={pp.tabAdd} others={otherLinks(cfg, lang, "footer")} />
    </>
  );
}

function FooterLookForm({ lang, cfg, setCfg, storeColor }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg; storeColor?: string }) {
  const t = dc[lang];
  const pp = popT[lang];
  const f = cfg.footer;
  const set = (patch: Partial<StorefrontConfig["footer"]>) => setCfg((c) => ({ ...c, footer: { ...c.footer, ...patch } }));
  /* the colors the footer really draws now, and the ones it draws with nothing chosen */
  const drawn = footerColors(cfg, storeColor);
  const auto = footerColors({ ...cfg, footer: { ...f, background: "", text: "" } }, storeColor);
  const autoText = footerColors({ ...cfg, footer: { ...f, text: "" } }, storeColor).text;
  const bgHex = hexOr(drawn.bg, "#f4f1ea");
  const style = f.style ?? "full";
  const colorPreview = (v: string) => (!v ? pp.autoColor : isGradient(v) ? pp.fillGradient : v);
  const autoRow = (color: string) => (
    <span className="flex items-center gap-2 rounded-lg border border-fg/15 px-2.5 py-2 text-xs text-muted">
      <span aria-hidden className="h-6 w-6 shrink-0 rounded-full ring-1 ring-black/10" style={{ background: color }} />
      {pp.autoColorNow}
    </span>
  );
  return (
    <>
      <div className="space-y-3">
        <p className="text-sm font-semibold">{t.luxe.footerColors}</p>
        <Part lang={lang} label={t.luxe.footerBg} preview={colorPreview(f.background)} icon={<span aria-hidden className="h-4 w-4 shrink-0 rounded-full ring-1 ring-black/15" style={{ background: drawn.bg }} />}>
          <div className="space-y-3">
            <Seg value={f.background ? "own" : "auto"} onChange={(k) => set({ background: k === "auto" ? "" : bgHex })} options={[{ key: "auto", label: pp.autoColor }, { key: "own", label: pp.pickColor }]} />
            {f.background ? <FillPicker lang={lang} value={f.background} fallback={bgHex} onChange={(v) => set({ background: v })} label={t.luxe.footerBg} list={["#1f0433", "#3c1c54", "#f5f4f6"]} /> : autoRow(auto.bg)}
          </div>
        </Part>
        <Part lang={lang} label={t.luxe.footerText} preview={f.text && drawn.autoText ? pp.autoColor : colorPreview(f.text)} flag={f.text && drawn.autoText ? pp.lowContrast : undefined} icon={<span aria-hidden className="h-4 w-4 shrink-0 rounded-full ring-1 ring-black/15" style={{ background: drawn.text }} />}>
          <div className="space-y-3">
            <Seg value={f.text ? "own" : "auto"} onChange={(k) => set({ text: k === "auto" ? "" : hexOr(drawn.text, autoText) })} options={[{ key: "auto", label: pp.autoColor }, { key: "own", label: pp.pickColor }]} />
            {f.text ? <ColorPicker value={f.text} onChange={(v) => set({ text: v })} label={t.luxe.footerText} bad={t.identity.hexBad} list={["#ffffff", "#dcc6ff", "#1f0433", "#e9e1d3"]} /> : autoRow(autoText)}
          </div>
          <Bad show={!!f.text && drawn.autoText} text={pp.lowContrast} />
        </Part>
      </div>
      <div className="space-y-3">
        <p className="text-sm font-semibold">{pp.sizesTitle}</p>
        {([["title", pp.szTitles, 14, ...FOOTER_SIZES.title], ["text", pp.szText, 14, ...FOOTER_SIZES.text], ["name", pp.szName, footerNameSize({ ...cfg, footer: { ...f, sizes: { ...(f.sizes ?? {}), name: undefined } } }, style), ...FOOTER_SIZES.name]] as const).map(([k, label, def, min, max]) => (
          <Stepper key={k} lang={lang} label={label} value={f.sizes?.[k] ?? def} auto={f.sizes?.[k] === undefined} min={min} max={max} onChange={(v) => setCfg((c) => ({ ...c, footer: { ...c.footer, sizes: { ...(c.footer.sizes ?? {}), [k]: v } } }))} onReset={() => setCfg((c) => ({ ...c, footer: { ...c.footer, sizes: { ...(c.footer.sizes ?? {}), [k]: undefined } } }))} />
        ))}
      </div>
    </>
  );
}

function ServiceForm({ lang, draft, update, go }: { lang: Lang; draft: Draft; update: Update; go: (b: FootBlock) => void }) {
  const t = dc[lang];
  const pp = popT[lang];
  const f = draft.config.footer;
  const setCfg = configSetter(update);
  const set = (patch: Partial<StorefrontConfig["footer"]>) => setCfg((c) => ({ ...c, footer: { ...c.footer, ...patch } }));
  /* A number is said to be wrong once he has left its field (or it was already there when the form opened), not while he types it.
     A letter or symbol typed in it is not kept, and that is said right away. */
  const [left, setLeft] = useState(() => ({ phone: !!draft.identity.phone.trim(), whatsapp: !!f.whatsapp.trim() }));
  const [dropped, setDropped] = useState<"phone" | "whatsapp" | null>(null);
  const typed = (k: "phone" | "whatsapp", raw: string) => setDropped(/[^\d\s+\-().]/.test(latin(raw)) ? k : dropped === k ? null : dropped);
  const numberBad = (k: "phone" | "whatsapp", v: string) => (dropped === k ? digitsOnlyError[lang] : left[k] && !okPhone(v) ? numberError[lang] : "");
  const phoneBad = numberBad("phone", draft.identity.phone);
  const whatsappBad = numberBad("whatsapp", f.whatsapp);
  return (
    <>
      <ColOff lang={lang} cfg={draft.config} kind="contact" go={go} />
      <ColTitle lang={lang} cfg={draft.config} setCfg={setCfg} kind="contact" />
      <p className="text-xs text-muted">{t.sub.service.hint}</p>
      {!hasStoreContact(draft.identity.phone, f.whatsapp) && <p role="alert" className="rounded-lg bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-700">{pp.contactNeeded}</p>}
      <Part lang={lang} label={t.footerFields.servicePhone} hint={t.footerFields.servicePhoneHint} field="phone" preview={draft.identity.phone ? `+962 ${draft.identity.phone}` : ""}>
        <span dir="ltr" className="flex h-11 items-center overflow-hidden rounded-xl border border-control bg-card text-sm focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/25">
          <span className="flex h-full items-center border-e border-fg/15 bg-soft/60 px-3 font-semibold">+962</span>
          <input
            data-field="phone"
            value={draft.identity.phone}
            onChange={(e) => {
              const raw = e.target.value;
              typed("phone", raw);
              update((d) => ({ ...d, identity: { ...d.identity, phone: typedPhone(raw) } }));
            }}
            onBlur={() => setLeft((x) => ({ ...x, phone: true }))}
            inputMode="tel"
            maxLength={24}
            aria-label={t.footerFields.servicePhone}
            aria-invalid={!!phoneBad}
            className="h-full flex-1 bg-transparent px-3 outline-none"
          />
        </span>
        <Bad show={!!phoneBad} text={phoneBad} />
      </Part>
      <Part lang={lang} label={t.sub.service.whatsapp} field="whatsapp" preview={f.whatsapp}>
        <span className="relative block">
          <span className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-[#1fa855]">{storeIcons.whatsapp}</span>
          {/* digits only, with a + at the start if he likes */}
          <input data-field="whatsapp" dir="ltr" value={f.whatsapp} onChange={(e) => { const raw = e.target.value; typed("whatsapp", raw); set({ whatsapp: typedAnyPhone(raw) }); }} onBlur={() => setLeft((x) => ({ ...x, whatsapp: true }))} inputMode="tel" maxLength={20} placeholder="+962 7X XXX XXXX" aria-label={t.sub.service.whatsapp} aria-invalid={!!whatsappBad} className={`${input} h-11 text-start ps-10`} />
        </span>
        <Bad show={!!whatsappBad} text={whatsappBad} />
      </Part>
      <Part lang={lang} label={t.sub.service.telegram} field="telegram" preview={f.telegram}>
        <span className="relative block">
          <span className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-[#229ed9]">{storeIcons.telegram}</span>
          <input data-field="telegram" dir="ltr" value={f.telegram} onChange={(e) => set({ telegram: e.target.value })} maxLength={40} placeholder="@name" aria-label={t.sub.service.telegram} className={`${input} h-11 text-start ps-10`} />
        </span>
      </Part>
      <Part lang={lang} label={t.footerFields.email} field="email" preview={f.email}>
        <input data-field="email" dir="ltr" type="email" value={f.email} onChange={(e) => set({ email: e.target.value })} maxLength={80} aria-label={t.footerFields.email} aria-invalid={!okEmail(f.email)} className={`${input} h-11 text-start`} />
        <Bad show={!okEmail(f.email)} text={pp.emailBad} />
      </Part>
      <Part lang={lang} label={t.footerFields.address} field="address" preview={f.address[lang]}>
        <input data-field="address" value={f.address[lang]} onChange={(e) => { const v = e.target.value; setCfg((c) => ({ ...c, footer: { ...c.footer, address: { ...c.footer.address, [lang]: v } } })); }} maxLength={100} aria-label={t.footerFields.address} className={`${input} h-11`} />
        <CharCount value={f.address[lang] ?? ""} text={f.address} max={100} />
        <RudeNote lang={lang} text={f.address[lang]} />
      </Part>
    </>
  );
}

type License = StorefrontConfig["footer"]["certificate"];

/* The store's licenses: the first one's fields, then each other one (up to MAX_LICENSES in all) in its own card, added with
   "Add a license" (owner, 17 Dec 2026) */
function CertificateForm({ lang, cfg, setCfg, go }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg; go: (b: FootBlock) => void }) {
  const t = dc[lang].sub.certificate;
  const more = cfg.footer.moreCertificates ?? [];
  const keys = useItemKeys(more);
  const setFirst = (patch: Partial<License>) => setCfg((x) => ({ ...x, footer: { ...x.footer, certificate: { ...x.footer.certificate, ...patch } } }));
  const setMore = (list: (now: License[]) => License[]) => setCfg((x) => ({ ...x, footer: { ...x.footer, moreCertificates: list(x.footer.moreCertificates ?? []).slice(0, MAX_LICENSES - 1) } }));
  return (
    <>
      <ColOff lang={lang} cfg={cfg} kind="licenses" go={go} />
      <ColTitle lang={lang} cfg={cfg} setCfg={setCfg} kind="licenses" />
      <p className="rounded-xl bg-soft px-4 py-3 text-xs leading-relaxed text-muted">{t.hint}</p>
      <LicenseFields lang={lang} c={cfg.footer.certificate} set={setFirst} first />
      {more.length > 0 && (
        <ItemList>
          {more.map((m, i) => (
            <ItemCard key={keys[i]} lang={lang} name={(m.kind === "other" ? m.label?.trim() : "") || m.number?.trim() || undefined} empty={`${t.nth} ${i + 2}`} onRemove={() => setMore((now) => now.filter((_, j) => j !== i))} removeLabel={t.remove}>
              <LicenseFields lang={lang} c={m} set={(patch) => setMore((now) => now.map((x, j) => (j === i ? { ...x, ...patch } : x)))} />
            </ItemCard>
          ))}
        </ItemList>
      )}
      <AddLimited count={1 + more.length} max={MAX_LICENSES} label={t.add} words={lang === "ar" ? arLimit("الرخص", "رخص", "رخصةً") : enLimit("Licenses", "licenses")} onAdd={() => setMore((now) => [...now, { kind: "license", number: "", url: "", logo: "", label: "" }])} />
    </>
  );
}

/** One license's fields. The first one's number is the field the footer's badge opens (licenseNumber). */
function LicenseFields({ lang, c, set, first = false }: { lang: Lang; c: License; set: (patch: Partial<License>) => void; first?: boolean }) {
  const t = dc[lang].sub.certificate;
  return (
    <>
      <Part lang={lang} label={t.kind} preview={c.kind === "other" ? c.label || t.other : t[c.kind]}>
        <div className="grid grid-cols-3 gap-2">
          {(["commercial", "license", "other"] as const).map((k) => (
            <button key={k} type="button" onClick={() => set({ kind: k })} aria-pressed={c.kind === k} className={`rounded-xl border px-2 py-2.5 text-xs font-semibold transition ${c.kind === k ? "border-ink bg-ink text-onink [&_.text-muted]:!text-onink/80" : "border-fg/15 hover:bg-soft"}`}>
              {t[k]}
            </button>
          ))}
        </div>
      </Part>
      {/* "Other" opens a field where he writes what it is */}
      {c.kind === "other" && (
        <Part lang={lang} label={t.otherName} preview={c.label}>
          <input autoFocus value={c.label ?? ""} onChange={(e) => set({ label: e.target.value })} placeholder={t.otherNamePh} maxLength={40} className={`${input} h-11`} />
          <CharCount value={c.label ?? ""} max={40} />
          <RudeNote lang={lang} text={c.label} />
        </Part>
      )}
      <Part lang={lang} label={t.number} field={first ? "licenseNumber" : undefined} preview={c.number}>
        <input data-field={first ? "licenseNumber" : undefined} dir="ltr" value={c.number} onChange={(e) => set({ number: latin(e.target.value).slice(0, 30) })} maxLength={30} className={`${input} h-11 text-start`} />
        <CharCount value={c.number} max={30} />
      </Part>
      <Part lang={lang} label={t.logo}>
        <UploadBox lang={lang} current={c.logo || undefined} onImage={(logo) => set({ logo })} onRemove={() => set({ logo: "" })} size={256} shapes={["original", "square", "wide"]} spec={t.logoSpec} words={dc[lang].form.ups.license} />
      </Part>
      <Part lang={lang} label={t.url} preview={c.url}>
        <input dir="ltr" value={c.url} onChange={(e) => set({ url: e.target.value })} maxLength={160} placeholder="https://" aria-invalid={!okWeb(c.url)} className={`${input} h-11 text-start`} />
        <Bad show={!okWeb(c.url)} text={dc[lang].ownLinks.webBad} />
      </Part>
    </>
  );
}

function SocialForm({ lang, cfg, setCfg, go }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg; go: (b: FootBlock) => void }) {
  const t = dc[lang];
  const pp = popT[lang];
  const f = cfg.footer;
  const names: { k: keyof StorefrontConfig["footer"]["social"]; label: string }[] = [
    { k: "instagram", label: t.footerFields.instagram },
    { k: "facebook", label: t.footerFields.facebook },
    { k: "x", label: t.footerFields.x },
    { k: "youtube", label: t.footerFields.youtube },
    { k: "snapchat", label: t.sub.social.snapchat },
    { k: "tiktok", label: t.sub.social.tiktok },
  ];
  return (
    <>
      <ColOff lang={lang} cfg={cfg} kind="social" go={go} />
      <ColTitle lang={lang} cfg={cfg} setCfg={setCfg} kind="social" />
      <p className="text-xs text-muted">{t.footerFields.socialHint}</p>
      <div className="space-y-3">
        {names.map((n) => (
          <label key={n.k} className="block">
            <span className="mb-1.5 block text-xs font-semibold text-fg/80">{n.label}</span>
            <input data-field={`social-${n.k}`} dir="ltr" value={f.social[n.k]} onChange={(e) => { const v = e.target.value; setCfg((c) => ({ ...c, footer: { ...c.footer, social: { ...c.footer.social, [n.k]: v } } })); }} placeholder={pp.socialPh} aria-invalid={!okSocial(f.social[n.k])} maxLength={120} className={`${input} h-11 text-start`} />
            <Bad show={!okSocial(f.social[n.k])} text={pp.socialBad} />
          </label>
        ))}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  The footer's columns: which ones, in which order, and his own       */
/* ------------------------------------------------------------------ */

function FooterColumnsForm({ lang, cfg, setCfg, go }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg; go: (b: FootBlock) => void }) {
  const pp = popT[lang];
  const t = dc[lang];
  const f = cfg.footer;
  const other = lang === "ar" ? "en" : "ar";
  const cols = footerColumns(f);
  const [handle, setHandle] = useGrip();
  const [open, setOpen] = useState<string | null>(null);
  /* the custom column whose trash was pressed: it asks before it goes */
  const [asking, setAsking] = useState<string | null>(null);
  /* how many store pages asked to be in the footer */
  const [pagesIn, setPagesIn] = useState(0);
  useEffect(() => setPagesIn(loadInfoPages().filter((p) => p.published && p.footer).length), []);
  /* every change is made on the columns as they are at that moment */
  const setCols = (fn: (all: FooterColumn[]) => FooterColumn[]) => setCfg((c) => ({ ...c, footer: { ...c.footer, columns: fn(footerColumns(c.footer)) } }));
  const move = (from: number, to: number) => setCols((all) => reorder(all, from, to));
  const dragRow = useDragRow(move, handle, setHandle);
  const setTabs = (fn: (prev: Tabs) => Tabs) => setCfg((c) => ({ ...c, footer: { ...c.footer, tabs: fn(c.footer.tabs ?? []) } }));
  /* the part of the footer's screen where the content of each built-in column is edited */
  const contentOf: Partial<Record<FooterColumn["kind"], FootBlock>> = { pages: "links", contact: "contact", social: "social", licenses: "licenses" };
  const ownTabs = (f.tabs ?? []).filter((x) => x.visible).length;
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">{pp.colsTitle}</p>
      <p className="text-xs leading-relaxed text-muted">{pp.colsHint}</p>
      <ItemList>
      {cols.map((col, i) => {
        const name = colName(f, col, lang);
        const on = colOn(f, col);
        const sub = contentOf[col.kind];
        return (
          <div
            key={col.id}
            {...dragRow(i)}
          >
            <ItemCard
              lang={lang}
              name={name}
              empty={pp.colUntitled}
              force={open === col.id}
              extra={<Grip lang={lang} onDown={() => setHandle(i)} />}
              end={<OnOff on={on} onChange={(v) => setCfg((c) => ({ ...c, footer: colTurn(c.footer, col.id, v) }))} label={name || pp.colUntitled} />}
              onRemove={col.kind === "custom" ? () => setAsking(col.id) : undefined}
              removeLabel={pp.colRemove}
            >
            <OrderRow lang={lang} i={i} n={cols.length} move={move} />
            {/* links, contact, social and licenses: their words are filled in their own part of the screen (its title is at the top there) */}
            {sub && (
              <button type="button" onClick={() => go(sub)} className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-primary/40 bg-primary/5 text-sm font-semibold text-primary transition hover:bg-primary/10">
                {ic.edit}
                {pp.colContent}
              </button>
            )}
            {/* the name and about column: the logo-and-name switch and the about text sit right under it */}
            {col.kind === "about" && (
              <div className="space-y-2">
                {!on && <p className="text-xs text-muted">{pp.aboutColOff}</p>}
                <Toggle on={f.showLogo} onChange={(showLogo) => setCfg((c) => ({ ...c, footer: { ...c.footer, showLogo } }))} label={t.footer.showLogo} />
                <p className="text-xs text-muted">{f.showLogo && cfg.identity.showLogo === false ? pp.logoMarkHint : pp.logoNameHint}</p>
                <Part lang={lang} label={t.footerFields.about} hint={t.footerFields.aboutHint} field="about" preview={f.about[lang] || f.about[other]}>
                  <textarea data-field="about" value={f.about[lang]} onChange={(e) => { const v = e.target.value; setCfg((c) => ({ ...c, footer: { ...c.footer, about: { ...c.footer.about, [lang]: v } } })); }} rows={3} maxLength={200} aria-label={t.footerFields.about} className={`${input} resize-none py-3`} />
                  <CharCount value={f.about[lang] ?? ""} text={f.about} max={200} />
                  <RudeNote lang={lang} text={f.about[lang]} />
                </Part>
              </div>
            )}
            {/* the links column: where its links come from, and a quick way to add one */}
            {col.kind === "pages" && (
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <span className="text-xs text-muted">{pp.pagesFrom.replace("{p}", String(pagesIn)).replace("{o}", String(ownTabs))}</span>
                {(f.tabs ?? []).length < 8 ? (
                  <button type="button" onClick={() => { setTabs((all) => [...all, newTab()]); go("links"); }} className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
                    {ic.plus}
                    {pp.tabAdd}
                  </button>
                ) : (
                  <span className="text-xs font-semibold text-amber-700">{limitWords[lang].links.full(8)}</span>
                )}
              </div>
            )}
            {col.kind === "custom" && (
              <div className="space-y-4">
                <Field label={pp.colTitle}>
                  <input value={col.title?.[lang] ?? ""} onChange={(e) => { const v = e.target.value; setCols((all) => all.map((x) => (x.id === col.id ? { ...x, title: { en: x.title?.en ?? "", ar: x.title?.ar ?? "", [lang]: v } } : x))); }} placeholder={col.title?.[other] || listB[lang].colPh} aria-label={pp.colTitle} maxLength={30} className={`${input} h-11`} />
                  <CharCount value={col.title?.[lang] ?? ""} text={col.title} max={30} />
                  <RudeNote lang={lang} text={col.title?.[lang]} />
                </Field>
                <OwnLinksForm lang={lang} tabs={col.links ?? []} update={(fn) => setCols((all) => all.map((x) => (x.id === col.id ? { ...x, links: fn(x.links ?? []) } : x)))} title={pp.colLinksTitle} hint={pp.colLinksHint} add={pp.tabAdd} others={otherLinks(cfg, lang, col.id)} />
              </div>
            )}
            <MoveRow lang={lang} first={i === 0} last={i === cols.length - 1} onMove={(d) => move(i, i + d)} />
            {asking === col.id && <LinkAsk lang={lang} text={pp.colAsk} onYes={() => { setCols((all) => all.filter((x) => x.id !== col.id)); setAsking(null); }} onNo={() => setAsking(null)} />}
            </ItemCard>
            {/* the licenses column is on but has nothing to show: said under it, folded or not */}
            {col.kind === "licenses" && on && !hasLicense(f) && (
              <div className="mt-1 px-3">
                <p className="text-xs text-amber-700">{pp.licensesEmpty}</p>
                <button type="button" onClick={() => go("licenses")} className="mt-1 text-xs font-semibold text-primary hover:underline">{pp.licensesOpen}</button>
              </div>
            )}
          </div>
        );
      })}
      </ItemList>
      <AddLimited
        count={cols.filter((x) => x.kind === "custom").length}
        max={4}
        label={pp.colAdd}
        words={limitWords[lang].columns}
        onAdd={() => {
          const id = newId("col");
          setCols((all) => [...all, { id, kind: "custom", visible: true, title: { en: "", ar: "" }, links: [] }]);
          setOpen(id);
        }}
      />
    </div>
  );
}
