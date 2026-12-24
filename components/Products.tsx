"use client";

/* The merchant's Products page, built to the owner-approved mock-up of 13 Dec 2026 (redesign/wip/products.js): the list
   card at the start (search, the 12 filters in one dropdown, the sort, select all, refresh) and the editor beside it, in
   cards: product type, basic information, price, category, description, how it looks in the store, sizes, visibility,
   quantity and alerts, with a floating footer. Its look is components/products.css. */

import Link from "next/link";
import { usePlan } from "./planClient";
import { askPlanHref, FEATURE_NAMES } from "./plans";
import { LockIcon, planLockWords } from "./PlanLock";
import "./products.css";
import { FileDrop } from "./FileDrop";
import { useEffect, useMemo, useRef, useState } from "react";
import { SEARCH_OPEN } from "./searchSources";
import { brandName } from "./content";
import { DashboardBar } from "./DashboardBar";
import { FILTER_KEYS, kindWords, productsCopy, type FilterKey } from "./productsContent";
import { SizesEditor, sortSizes, type SizeRow } from "./SizesEditor";
import { ColoursEditor, colourTotal, colourWords, moveCells, type ColourDraft } from "./ColoursEditor";
import { moveSizeSkus } from "./sizeMoves";
import { usePrefs } from "./Prefs";
import { cleanSku, cleanSkus, cleanVatBp, colourSkuKey, sizeSkuKey, SKU_MAX, taxRegistered, typedSku } from "./reportFacts";
import { kindNow, ready as known, reload, send, useKind } from "./store/memory";
import { CATEGORIES } from "./store/categoryNames";
import { notKept } from "./store/words";
import { toast } from "./dash/Toast";
import { keptInBrowser, readPhoto } from "./designer/image";
import { demoActive, storageEventIs } from "./demoSandbox";
import { nextProductId } from "./productIds";
import { stepDoneHere } from "./setup";
import { STEP } from "./store/setup";
import { FocusPicker } from "./FocusPicker";
import { cutKeptAs, ImageCropper } from "./ImageCropper";
import { keepNewPicture, uploadImage } from "./media";
import { pictureLimitWords, type PictureLimit } from "./mediaRules";
import { onServer } from "./merchantApi";
import { MAX_COUNT, NEW_CATEGORY_MAX, PRODUCT_MAX, cleanProduct, cleanProductWords, productCategories, money, parseList, productProblems, typedCount, typedMoney, type Product, type ProductColour, type SendBy } from "./records";
import { cleanLine, cleanLines, imageRules, mostBytes } from "./safe";
import { RudeNote } from "./RudeNote";
import { StockChoice } from "./StockChoice";
import { CardPreview } from "./CardPeek";
import { KIND_ICONS } from "./kindIcons";
import { noPhotoHue, ProductPhoto } from "./storefront/NoPhoto";
import { categoryOfLink, designLinksTo, productOfLink } from "./storefront/categoryLinks";
import { categoryRenames, categorySearchNames, matchCategory, renamedCategory, shownCategory, storeCategories, withCategoryNames, type CategoryItem, type CategoryRenames } from "./storefront/categories";
import { readCategoryList } from "./storefront/useStoreData";
import { foldText, searchWords } from "./storefront/search";
import { loadConfig } from "./storefront/storage";
import { PRODUCT_KINDS, colourHex, colourWord, kindHasSizes, kindShips, renamedSizes, sizeKey, sizeName, sizeOf, sizeTwice, unitPrice, type ProductKind, type SizeStock } from "./safeOrder";
import type { Lang } from "./content";
import { arCount, countNum } from "./arCount";
import { dropUndos, listUndo, offerUndo } from "./undo";
import { usePageTitle } from "./pageTitle";
import { Skeleton } from "./Skeleton";
import { useLeaveGuard } from "./leaveGuard";
import { pullOnlineKeys, SAVES_CONFIRMED } from "./serverSync";
import { StatefulButton } from "./StatefulButton";
import { useBoxErrors } from "./useSending";
import { useSendSave } from "./useSendSave";
import { merchantMoney, currencyWord } from "./moneyText";
import { publicSettings, usePublicSettings, useSettingsHeard } from "./platformPublic";
import { InstagramImport, InstagramLinked } from "./InstagramImport";
import { amountText, categoryOver, CategoryPicker, IC, Ico, Lbl, loadCategoryList, useCategoryItems, XIcon } from "./productFields";
import { myOnlyLang, useStoreLanguage } from "./storefront/storeLanguageNow";
import { MissingChip, MissingNote, missingCopy } from "./MissingWords";
import { knownLabel, missingWords, otherLang, unusedWords, wordKey, type WordField } from "./productWords";
import { onCategoryRenames, withRenamedCategories } from "./categoryChanges";
import { applyCategoryChanges, categoriesAsk, categoriesButtonWords, discountsLosing, listsLosing, ProductCategories, productsWithCategories } from "./ProductCategories";
import { EmptyState } from "./dash/EmptyState";
import type { SalesTax } from "./diwan/platformSettings";
import { Jod } from "./Jod";

type Draft = {
  kind: ProductKind;
  /* clothing and shoes: each size and how many of it (typed, so a string) */
  sizes: SizeRow[];
  /* clothing and shoes: a picture of the size chart ("" none) */
  sizeChart: string;
  /* «ألوان المنتج»: the product has colours (ColoursEditor.tsx), each its own pictures (colourPics) and stock */
  colourOn: boolean;
  colourPics: boolean;
  colours: ColourDraft[];
  name: string;
  /* its name and description in the store's other language, kept under the language they are in (productWords.ts) */
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
  notesAr: string;
  notesEn: string;
  badgeAr: string;
  badgeEn: string;
  price: string;
  sale: string;
  cost: string;
  /* the product's own code (SKU), and each size's ("s:<size>") and colour's ("c:<id>") own (components/reportFacts.ts) */
  sku: string;
  skus: Record<string, string>;
  /* its VAT rate in hundredths of a percent, typed as a choice ("" Diwan's standard rate) */
  vat: string;
  categories: string[];
  brand: string;
  description: string;
  notes: string;
  badge: string;
  quantity: string;
  /* the stock has no limit: the quantity is not asked */
  unlimited: boolean;
  hidden: boolean;
  featured: boolean;
  shipping: boolean;
  lowAt: string;
  restockMin: string;
  restockPct: string;
  lowBy: SendBy;
  restockBy: SendBy;
  /* the product's notifications on (the section's switch) */
  alertsOn: boolean;
};

const KEY = "seen-products";
/* the most pictures a product has (OWNER DECIDES, gap 24: the mock-up has 8) */
const MAX_PHOTOS = 6;

const blank: Draft = {
  kind: "standard",
  sizes: [],
  sizeChart: "",
  colourOn: false,
  colourPics: false,
  colours: [],
  name: "",
  nameAr: "",
  nameEn: "",
  descriptionAr: "",
  descriptionEn: "",
  notesAr: "",
  notesEn: "",
  badgeAr: "",
  badgeEn: "",
  price: "",
  sale: "",
  cost: "",
  sku: "",
  skus: {},
  vat: "",
  categories: [],
  brand: "",
  description: "",
  notes: "",
  badge: "",
  /* empty until he types how many he has: no made-up "1" */
  quantity: "",
  unlimited: false,
  hidden: false,
  featured: false,
  shipping: true,
  /* the mock-up's starting alerts: warn him at 3 pieces by WhatsApp, tell customers by email once more than 15 are back
     (server/productAlerts.ts ALERT_START has the same, for when Diwan has the section off) */
  lowAt: "3",
  restockMin: "15",
  restockPct: "100",
  lowBy: "whatsapp",
  restockBy: "email",
  alertsOn: true,
};

/* An amount typed in a field: null when empty, NaN when it is not an amount Bastah accepts (more than a million too) */
const num = (v: string) => (v.trim() === "" ? null : money(v) ?? NaN);
/* An amount of money as he types it: one dot, at most three decimals (fils), no extra zeros in front ("007" becomes "7") */
const digits = (v: string) => typedMoney(v);
/* A whole number as he types it: digits only, no extra zeros in front, and never above `max` */
const whole = (v: string, max?: number) => typedCount(v, max);

/** The stock to save for a product he edited: what he changed in the editor (each size on its own), added to the stock
    the product has now. Pieces sold (or given back) since the editor was opened, on the store or in another tab, stay
    counted, so his save never puts sold pieces back on sale. A size that is new gets what he typed, one he renamed
    is counted from the name it had (`before`, sizesBefore), and a product that had no limit, or now has none, gets what
    he typed too. */
function stockSince(typed: { quantity: number; sizes: SizeStock[] }, opened: Product | null, now: Product | undefined, before: (name: string) => string) {
  if (!opened || !now) return typed;
  const keep = (n: number) => Math.max(0, Math.min(MAX_COUNT, n));
  if (typed.sizes.length) {
    const was = opened.sizes ?? [];
    const has = now.sizes ?? [];
    const sizes = typed.sizes.map((z) => {
      const a = sizeOf(was, before(z.name));
      const b = sizeOf(has, before(z.name));
      return a && b ? { ...z, quantity: keep(b.quantity + z.quantity - a.quantity) } : z;
    });
    return { quantity: sizes.reduce((n, z) => n + z.quantity, 0), sizes };
  }
  if (opened.unlimited || now.unlimited || (opened.sizes ?? []).length || (now.sizes ?? []).length) return typed;
  return { ...typed, quantity: keep(now.quantity + typed.quantity - opened.quantity) };
}

/** The name each size of the form had when it opened: a renamed row's old one, its own name for the others, and "" (none) for
    a size he added under a name another row had */
function sizesBefore(rows: SizeRow[]): (name: string) => string {
  const from = new Map(rows.filter((z) => z.from).map((z) => [sizeKey(z.name), z.from as string]));
  const taken = new Set([...from.values()].map(sizeKey));
  return (name) => from.get(sizeKey(name)) ?? (taken.has(sizeKey(name)) ? "" : name);
}

/** The same for a product in colours: each colour's stock (of each size) he changed in the editor, added to what that
    colour has now, so pieces sold meanwhile stay sold; a new colour (or size) gets what he typed. Then the product's
    totals (each size's and its quantity) are all its colours together. */
function coloursSince(typed: NonNullable<Product["colours"]>, sizes: SizeStock[], opened: Product | null, now: Product | undefined, before: (name: string) => string) {
  const keep = (n: number) => Math.max(0, Math.min(MAX_COUNT, n));
  const colours = typed.map((c) => {
    const a = opened?.colours?.find((x) => x.id === c.id);
    const b = now?.colours?.find((x) => x.id === c.id);
    if (!a || !b) return c;
    if (c.sizes) {
      const cells = Object.fromEntries(Object.entries(c.sizes).map(([k, v]) => {
        const x = sizeOf(opened?.sizes ?? [], before(k))?.name;
        const y = sizeOf(now?.sizes ?? [], before(k))?.name;
        return [k, a.sizes && b.sizes && x !== undefined && y !== undefined && x in a.sizes && y in b.sizes ? keep(b.sizes[y] + v - a.sizes[x]) : v];
      }));
      return { ...c, sizes: cells };
    }
    return a.quantity !== undefined && b.quantity !== undefined ? { ...c, quantity: keep(b.quantity + (c.quantity ?? 0) - a.quantity) } : c;
  });
  const sizesOut = sizes.map((z) => ({ ...z, quantity: colours.reduce((n, c) => n + (c.sizes?.[z.name] ?? 0), 0) }));
  const quantity = sizes.length ? sizesOut.reduce((n, z) => n + z.quantity, 0) : colours.reduce((n, c) => n + (c.quantity ?? 0), 0);
  return { colours, sizes: sizesOut, quantity };
}

/* What is saved is checked again when it is read: storage can hold old, broken or hand-changed products */
function load(): Product[] {
  try {
    return parseList(localStorage.getItem(KEY), cleanProduct);
  } catch {
    return [];
  }
}

const matches: Record<FilterKey, (p: Product) => boolean> = {
  all: () => true,
  deleted: (p) => !!p.deletedAt,
  unpriced: (p) => p.price === null,
  featured: (p) => p.featured,
  hidden: (p) => p.hidden,
  discounted: (p) => p.sale !== null,
  /* a product with unlimited stock never sells out and never runs low */
  soldOut: (p) => !p.unlimited && p.quantity <= 0,
  forSale: (p) => !p.hidden && (p.unlimited || p.quantity > 0) && p.price !== null,
  uncategorized: (p) => p.categories.length === 0,
  shipping: (p) => p.shipping,
  nearSoldOut: (p) => !p.unlimited && p.quantity > 0 && p.quantity <= p.lowAt,
  noDescription: (p) => !p.description.trim(),
  instagram: (p) => !!p.instagram,
};

const Chev = () => <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9L12 15L18 9" /></svg>;
/* owner, 9 Dec: the round Refresh keeps its old icon */
const RefreshIcon = () => <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></svg>;
const CropIcon = () => <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 2v14a2 2 0 0 0 2 2h14" /><path d="M18 22V8a2 2 0 0 0-2-2H2" /></svg>;
const BackIcon = () => <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 6L15 12L9 18" /></svg>;
/* the featured star inside the tinted tag: one colour */
const PinIcon = () => <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden><path d={IC.star.d} /></svg>;

/** A pop-up's content kept for its fade-out: the value while open, the last one for a moment after it closes, and
    whether it is shown (so it fades and scales in, and out, like the mock-up's) */
function useLinger<T>(v: T | null, ms = 220): [T | null, boolean] {
  const [kept, setKept] = useState<T | null>(v);
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (v !== null) {
      setKept(v);
      const r = requestAnimationFrame(() => setOn(true));
      return () => cancelAnimationFrame(r);
    }
    setOn(false);
    const t = setTimeout(() => setKept(null), ms);
    return () => clearTimeout(t);
  }, [v, ms]);
  return [v ?? kept, on && v !== null];
}

/** A switch row: the label, its line (or why it can't be changed, in its place), and the switch. PARITY: use GlassSwitch */
function SwitchRow({ label, hint, on, onChange, off }: { label: string; hint: string; on: boolean; onChange: (v: boolean) => void; off?: string }) {
  return (
    <div className={`pp-swr ${off ? "off" : ""}`}>
      <div>
        <b>{label}</b>
        <small>{off || hint}</small>
      </div>
      <button type="button" role="switch" aria-checked={on && !off} aria-label={label} disabled={!!off} className="pp-sw" onClick={() => onChange(!on)} />
    </div>
  );
}

/** WhatsApp / Email / Both. PARITY: use Pill (the gliding pill) */
/* The add/edit form's sections fold, so the ones he is done with (or never uses) take one line (owner, 22 Dec 2026). The
   ones a product can do without start closed; what he opens and closes is remembered on this device. A closed section stays
   in the page, hidden: nothing typed in it is lost, and it opens by itself when Save finds a mistake in it. */
type SecKey = "kind" | "basic" | "price" | "category" | "description" | "preview" | "sizes" | "colours" | "visibility" | "stock" | "alerts";
const CLOSED_AT_FIRST: SecKey[] = ["category", "description", "preview", "visibility", "alerts"];
const FOLDS_KEY = "bastah-product-folds";
type Folds = { closed: Partial<Record<SecKey, boolean>>; set: (k: SecKey, closed: boolean) => void };
function useFolds(): Folds {
  const [closed, setClosed] = useState<Folds["closed"]>(() => Object.fromEntries(CLOSED_AT_FIRST.map((k) => [k, true])));
  useEffect(() => {
    try {
      const kept: unknown = JSON.parse(localStorage.getItem(FOLDS_KEY) ?? "null");
      if (kept && typeof kept === "object") setClosed((c) => ({ ...c, ...(kept as Folds["closed"]) }));
    } catch {}
  }, []);
  const set = (k: SecKey, v: boolean) =>
    setClosed((c) => {
      const next = { ...c, [k]: v };
      try {
        localStorage.setItem(FOLDS_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  return { closed, set };
}
function Sec({ id, k, folds, title, children }: { id?: string; k: SecKey; folds: Folds; title: React.ReactNode; children: React.ReactNode }) {
  const closed = !!folds.closed[k];
  return (
    <section id={id} className={`pp-card pp-sec scroll-mt-24 ${closed ? "shut" : ""}`}>
      <h3>
        <button type="button" className="pp-fold" aria-expanded={!closed} aria-controls={`p-sec-${k}`} onClick={() => folds.set(k, !closed)}>
          <span>{title}</span>
          <Chev />
        </button>
      </h3>
      <div id={`p-sec-${k}`} hidden={closed}>
        {children}
      </div>
    </section>
  );
}

function Seg({ value, onChange, words, label }: { value: SendBy; onChange: (v: SendBy) => void; words: { byWhatsapp: string; byEmail: string; byBoth: string }; label: string }) {
  const opts: [SendBy, string][] = [["whatsapp", words.byWhatsapp], ["email", words.byEmail], ["both", words.byBoth]];
  return (
    <div className="pp-seg" role="radiogroup" aria-label={label}>
      {opts.map(([k, t]) => (
        <button key={k} type="button" role="radio" aria-checked={value === k} onClick={() => onChange(k)}>{t}</button>
      ))}
    </div>
  );
}



/* note: a warning under the question (links of his store design that would stop showing) */
type Ask = { msg: string; yes: string; danger: boolean; then: () => void; note?: string };

/** What the store design loses when the products become `after` (menu test #5): the links to a category no product
    shows any more, or to a product that is deleted or hidden, said in one sentence; "" when nothing links there.
    `renames`: the categories window's renames and deletes, which the design takes too (applyCategoryChanges): a link to
    a renamed category still leads there, so only a deleted one (or one left with no product) is said. */
function linksLost(before: Product[], after: Product[], lang: "en" | "ar", listBefore: CategoryItem[] = readCategoryList(), listAfter: CategoryItem[] = listBefore, renames: CategoryRenames = new Map()): string {
  const shown = (list: Product[]) => list.filter((x) => !x.deletedAt && !x.hidden);
  /* his categories list's categories stay in the store with no product in them (storeCategories), named as the store
     names them (a link may name one in either language) */
  const cats = (list: Product[], catList: CategoryItem[]) => storeCategories(withCategoryNames(shown(list).map((x) => { const c = productCategories(x); return { category: c[0] ?? "", categories: c }; }), catList, lang), lang, catList);
  const was = cats(before, listBefore);
  const now = cats(after, listAfter);
  /* a category link that leads somewhere now and would lead nowhere then (named as the design will name it then) */
  const lostCat = (c: string) => {
    if (!matchCategory(c, was, listBefore)) return false;
    const then = renamedCategory(c, renames);
    return then === null || !matchCategory(then, now, listAfter);
  };
  const lostCats = was.filter(lostCat);
  const ids = new Set(shown(after).map((x) => x.id));
  const lostIds = shown(before).map((x) => x.id).filter((id) => !ids.has(id));
  if (!lostCats.length && !lostIds.length && listBefore === listAfter) return "";
  let uses: { names: string[]; count: number };
  try {
    const cfg = loadConfig();
    /* each link named as his store shows it (a store in one language: in it) */
    uses = designLinksTo(cfg, (l) => {
      const c = categoryOfLink(l);
      if (c !== null) return lostCat(c);
      const id = productOfLink(l);
      return id !== null && lostIds.includes(id);
    }, lang, myOnlyLang(publicSettings().store_english.on));
  } catch {
    return "";
  }
  if (!uses.count) return "";
  return productsCopy[lang].linksLost(uses.names, uses.count);
}

/** A product's VAT rate as the form opens it (`vat`: the draft's, "" for Diwan's standard): a rate Bastah has since taken
    off Diwan's list moves to the standard one, which its new orders save (components/reportFacts.ts productVat), and
    `removed` keeps it for the note that says so; any other rate stays as it is. */
export function vatOnOpen(vat: string, tax: SalesTax): { vat: string; removed: number | null } {
  if (vat === "") return { vat, removed: null };
  const n = Number(vat);
  return tax.rates.includes(n) ? { vat, removed: null } : { vat: "", removed: Number.isFinite(n) ? n : null };
}

/** The VAT rate a save writes for a product (registered store). The merchant picked one in the field: that one. He
    didn't: the form's rate came from vatOnOpen on the settings known when it opened (or when they last changed), which
    can be the defaults or an old cached copy until the server answers (platformPublic.ts useSettingsHeard), so until it
    has, the product keeps the rate it was saved with rather than a "removed" one moved to the standard by a stale list. */
export function vatToSave(draftVat: string, x: { touched: boolean; heard: boolean; stored: number | undefined }): number | undefined {
  if (!x.touched && !x.heard) return cleanVatBp(x.stored);
  return cleanVatBp(draftVat === "" ? undefined : Number(draftVat));
}

export function Products() {
  const { lang } = usePrefs();
  const p = productsCopy[lang];
  /* Diwan's switch for the editor's Alerts section (platform setting product_alerts) */
  const alertsOn = usePublicSettings().product_alerts.on;
  /* Diwan's switch for product colours (platform setting product_colours): off, the form hides them and a save keeps
     the colours the product already has (the server does the same: server/productColours.ts) */
  const coloursFeature = usePublicSettings().product_colours?.on !== false;
  /* Diwan's sales tax rates, and whether this store is registered for sales tax (its invoice settings): only then the
     form asks a product's VAT rate */
  const salesTax = usePublicSettings().sales_tax;
  /* the server has answered with the settings (until then salesTax can be the defaults or an old cached copy) */
  const settingsHeard = useSettingsHeard();
  const taxed = taxRegistered(useKind("invoice").value);
  const cw = colourWords[lang];

  const [items, setItems] = useState<Product[]>([]);
  const [ready, setReady] = useState(false);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [filterOpen, setFilterOpen] = useState(false);
  const filterBox = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState(0);
  const [editing, setEditing] = useState<number | "new" | null>(null);
  /* the product open now, for an undo that runs later (its put, below) */
  const editingNow = useRef<number | "new" | null>(null);
  editingNow.current = editing;
  const [draft, setDraft] = useState<Draft>(blank);
  /* the VAT rate the open product had that Bastah took off the list (vatOnOpen), for its note; null: none */
  const [vatGone, setVatGone] = useState<number | null>(null);
  /* the merchant changed the VAT field since the form opened (until then the form follows Diwan's list as it arrives) */
  const vatTouched = useRef(false);
  const folds = useFolds();
  const [picked, setPicked] = useState<number[]>([]);
  /* «تحديد»: the checkboxes and what can be done with the picked ones show only while it is on (owner, 23 Dec 2026) */
  const [selecting, setSelecting] = useState(false);
  /* the product just saved: its row flashes and comes into view */
  const [flash, setFlash] = useState<number | null>(null);
  /* the round Refresh turning once */
  const [spin, setSpin] = useState(false);
  /* the small box that asks first (delete, delete for good, leave without saving): never the browser's own windows */
  const [ask, setAsk] = useState<Ask | null>(null);
  const [askShown, askOn] = useLinger(ask);
  /* «التصنيفات»: his categories list in its window (ProductCategories.tsx), and its Save */
  const [catsOpen, setCatsOpen] = useState(false);
  const catSaving = useSendSave();
  /* which opening of the window it is: the answer of a save from an earlier one closes nothing */
  const catsTurn = useRef(0);
  /* the list whose renames were sent to his discounts with no answer: they may be done, so the same go first next time */
  const catsUnsure = useRef<CategoryItem[] | null>(null);
  /* his discounts, his pages and his saved themes name categories: read as the page opens */
  useKind("discounts");
  useKind("pages");
  useKind("themes");
  /* his store in both languages (its English on): each category gets an Arabic and an English name */
  const englishFeature = usePublicSettings().store_english.on;
  /* the languages his store is in (storeEnglish.ts): the categories window and the colours ask names in those only */
  const catsLangs = useStoreLanguage();
  /* a store in both languages: each product can have its name and description in the other one, and says when it has not */
  const bothLangs = catsLangs === "both";
  const mw = missingCopy[lang];
  /* the box he is typing in keeps its language, also while he empties it to write again */
  const [otherPin, setOtherPin] = useState<{ field: WordField; lang: Lang } | null>(null);
  const otherOf = (f: WordField) => (otherPin?.field === f ? otherPin.lang : otherLang(draft, f, lang));
  /* the box for it: in a store in both, and in a store in one language when what he kept in it is what customers read
     there (productWords.ts wordsInOnly) */
  const otherShown = (f: WordField) => bothLangs || (otherOf(f) === catsLangs && (otherPin?.field === f || !!draft[wordKey(f, otherOf(f))]?.trim()));
  /* words of his no customer sees any more (the main ones are in their language now), shown before a save removes them */
  const unusedNote = (f: WordField) =>
    unusedWords(draft).filter((x) => x.field === f).map((x) => (
      <MissingNote key={x.lang} className="mt-2">
        {mw.unused(x.lang, f)}
        <bdi lang={x.lang} className="mt-1 block max-h-32 overflow-y-auto whitespace-pre-wrap break-words font-semibold">{x.text}</bdi>
      </MissingNote>
    ));
  const missingNow = bothLangs
    ? (["en", "ar"] as Lang[]).map((l) => ({ lang: l, fields: missingWords(draft).filter((m) => m.lang === l).map((m) => m.field) })).filter((m) => m.fields.length)
    : [];
  /* his list, so a product's categories are named in the page's language (read again whenever it changes, here or in
     another tab) */
  const catNames = useCategoryItems();
  /* the list as it is now, for an undo (it checks nothing changed since) and for changes made one after the other */
  const itemsNow = useRef<Product[]>([]);
  useEffect(() => {
    itemsNow.current = items;
  }, [items]);
  /* only this page can put its list back: its undos go when it closes */
  useEffect(() => () => dropUndos("products"), []);
  /** A change to the products: saved like any edit (the list is saved below), with an Undo that puts back exactly the
      products it changed, the same way, unless one of them changed again since. */
  const change = (next: Product[], label: (l: Lang) => string) => {
    const before = itemsNow.current;
    itemsNow.current = next;
    setItems(next);
    const live = new Set(before.filter((x) => !x.deletedAt).map((x) => x.id));
    offerUndo({
      scope: "products",
      label,
      adds: next.filter((x) => !x.deletedAt && !live.has(x.id)).map((x) => x.id),
      undo: listUndo({
        before,
        after: next,
        key: (x) => x.id,
        now: () => itemsNow.current,
        put: (list) => {
          const was = itemsNow.current;
          itemsNow.current = list;
          setItems(list);
          /* the editor does not stay open on a product the undo changed or took away; one whose only change is shown/hidden
             (a bulk «إظهار»/«إخفاء» undone) stays open with his unsaved changes, taking the state back as setShown does */
          const e = editingNow.current;
          const a = typeof e === "number" ? was.find((x) => x.id === e) : undefined;
          const b = typeof e === "number" ? list.find((x) => x.id === e) : undefined;
          if (a && b && JSON.stringify({ ...a, hidden: b.hidden }) === JSON.stringify(b)) {
            if (!!a.hidden !== !!b.hidden) {
              if (dirtyNow.current) takeHidden(!!b.hidden);
              else openEdit(b);
            }
          } else setEditing((cur) => (typeof cur === "number" && JSON.stringify(was.find((x) => x.id === cur)) !== JSON.stringify(list.find((x) => x.id === cur)) ? null : cur));
        },
      }),
    });
  };
  const editorBox = useRef<HTMLElement>(null);
  /* On a wide screen the list and the form each scroll inside a column as tall as the screen below the bar (products.css).
     Before the page is scrolled the columns start lower (under the page's title), so a column of that height ran past
     the bottom of the screen and took the form's floating Save bar with it (designer notes: Save off the screen on a
     laptop). The columns' room is measured from where they really start: --pp-top, never above where they stick (6rem). */
  useEffect(() => {
    const grid = editorBox.current?.parentElement;
    if (!grid) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      grid.style.setProperty("--pp-top", `${Math.max(96, Math.round(grid.getBoundingClientRect().top))}px`);
    };
    const later = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", later, { passive: true });
    window.addEventListener("resize", later);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", later);
      window.removeEventListener("resize", later);
    };
  }, [editing]);
  const formRef = useRef<HTMLFormElement>(null);
  /* The product's photos: shrunk and saved with the product, so the store shows them */
  const [photos, setPhotos] = useState<string[]>([]);
  /* what went wrong with the last photos picked: a file refused ("bad"), more than fit ("max"), or no room for pictures
     in the store or in the day ("full", "day") */
  const [photoBad, setPhotoBad] = useState<false | "bad" | "max" | PictureLimit>(false);
  /* a photo just cut, on its way: Save waits for it */
  const [cutBusy, setCutBusy] = useState(0);
  /* photos still on their way: shown blurred with the Lavender scan line moving over them until they arrive */
  const [pending, setPending] = useState<{ key: number; url: string }[]>([]);
  const pendingKey = useRef(0);
  const uploading = pending.length;
  /* the size chart still uploading (SizesEditor): Save waits for it, as for the photos */
  const [chartBusy, setChartBusy] = useState(false);
  /* colour pictures still uploading (ColoursEditor): Save waits for them too */
  const [colourBusy, setColourBusy] = useState(0);
  /* which opening of the editor this is: each opening gets its own colours editor, so a colour picture still uploading
     for the product before is dropped, never added to this one */
  const [opening, setOpening] = useState(0);
  /* Save shows the product reaching the server (StatefulButton.tsx); once the server kept it the editor shows "Saved" a
     moment and closes, back to the list (owner, 15 Dec); a save that failed stays open with its "Try again" */
  const saving = useSendSave();
  /* which opening of the editor photos were picked in: a photo that finishes after another product (or a new one) was
     opened is dropped, not added to whichever product is open then */
  const photoRound = useRef(0);
  const [broken, setBroken] = useState<string[]>([]);
  /* a new category typed in the box but not added with its button yet */
  const [typedCat, setTypedCat] = useState("");
  /* the same as last saved: its box keeps the words after a save */
  const [cleanCat, setCleanCat] = useState("");
  /* the photo being cropped, in the «قصّ الصورة» pop-up */
  const [cropAt, setCropAt] = useState<number | null>(null);
  const [cropShown, cropOn] = useLinger(cropAt);
  /* the photo as it is being cropped, shown in its place right away (back to the old one on Cancel) */
  const [photoLive, setPhotoLive] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ x: number; y: number; zoom?: number }>({ x: 50, y: 50 });
  /* the product as it was when the editor opened (null for a new one): its stock then, so a save keeps what sold since */
  const opened = useRef<Product | null>(null);
  /* The editor as it was when opened or last saved, to know if there are unsaved changes */
  const [clean, setClean] = useState("");
  const snapshot = (d: Draft, imgs: string[], f: { x: number; y: number }) => JSON.stringify([d, imgs, f]);
  /* a new category typed but not added yet is a change too: Save keeps it */
  /* pictures still on their way are changes too: leaving would lose them */
  const sending = uploading > 0 || cutBusy > 0 || (kindHasSizes(draft.kind) && chartBusy) || colourBusy > 0;
  /* a box's mistake goes when the box changes (or what its rule compares it with), and "wait for the pictures" once they
     are in */
  const [errors, setErrors] = useBoxErrors<{ name?: string; price?: string; sale?: string; cost?: string; images?: string; quantity?: string; sizes?: string; colours?: string }>({
    name: draft.name,
    price: draft.price,
    sale: [draft.sale, draft.price],
    cost: draft.cost,
    images: [photos, broken, uploading > 0 || cutBusy > 0],
    quantity: [draft.quantity, draft.unlimited, kindHasSizes(draft.kind)],
    sizes: [draft.sizes, chartBusy, kindHasSizes(draft.kind)],
    colours: [draft.colourOn, draft.colours, colourBusy > 0],
  });
  const dirty = editing !== null && (saving.refused || sending || snapshot(draft, photos, focus) !== clean || cleanLine(typedCat, NEW_CATEGORY_MAX) !== cleanCat);
  /* for the close after "Saved": a change typed during that moment keeps the editor open */
  const dirtyNow = useRef(false);
  useEffect(() => {
    dirtyNow.current = dirty;
  }, [dirty]);

  usePageTitle(`${brandName(lang)} | ${p.title}`);

  /* the list as read from storage: not saved back (only a change he makes is), so opening the page on a device with an
     older copy never sends that copy over a newer one */
  const loadedList = useRef<Product[] | null>(null);
  const read = () => {
    const list = load();
    loadedList.current = list;
    setItems(list);
  };
  useEffect(() => {
    read();
    setReady(true);
    /* orders on the public store took stock on the server since this browser last looked: bring its count in */
    void pullOnlineKeys();
    /* Another tab changed the products (or the store sold some): take its list, so this tab never writes back an old one */
    const onStorage = (e: StorageEvent) => storageEventIs(e, KEY) && read();
    window.addEventListener("storage", onStorage);
    /* his categories window renamed or deleted categories (here or in another tab): the product open in the form takes
       the same names, keeping what he typed, so its Save never brings an old one back (categoryChanges.ts) */
    const stop = onCategoryRenames((r) => {
      setDraft((d) => withRenamedCategories(d, "categories", r));
      /* the form as opened takes them too: the renames alone are no unsaved change */
      setClean((c) => {
        if (!c) return c;
        const [d, ...rest] = JSON.parse(c) as [Draft, ...unknown[]];
        const n = withRenamedCategories(d, "categories", r);
        return n === d ? c : JSON.stringify([n, ...rest]);
      });
    });
    return () => {
      window.removeEventListener("storage", onStorage);
      stop();
    };
  }, []);

  /* A search result links here with ?open=ID. */
  useEffect(() => {
    if (!ready) return;
    const id = Number(new URLSearchParams(window.location.search).get("open"));
    const hit = id ? items.find((x) => x.id === id && !x.deletedAt) : undefined;
    if (hit) openEdit(hit);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
  /* ... also one picked in the search while this page is open */
  useEffect(() => {
    const onOpen = () => {
      const id = Number(new URLSearchParams(window.location.search).get("open"));
      const hit = id ? items.find((x) => x.id === id && !x.deletedAt) : undefined;
      if (hit) leave(() => openEdit(hit));
    };
    window.addEventListener(SEARCH_OPEN, onOpen);
    return () => window.removeEventListener(SEARCH_OPEN, onOpen);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  useEffect(() => {
    if (!ready || items === loadedList.current) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(items));
      /* a guest's first product finishes the setup's product step, as the server does for a merchant */
      if (!onServer() && items.some((x) => !x.deletedAt)) {
        stepDoneHere(STEP.product);
        void reload(["setup"]);
      }
    } catch {
      /* storage unavailable */
    }
  }, [items, ready]);

  /* the server finishes the setup's product step as it keeps the first product: the setup is read again then */
  useEffect(() => {
    const onKept = (e: Event) => {
      if ((e as CustomEvent<string[]>).detail.includes(KEY) && kindNow("setup")?.done[STEP.product] === false) void reload(["setup"]);
    };
    window.addEventListener(SAVES_CONFIRMED, onKept);
    return () => window.removeEventListener(SAVES_CONFIRMED, onKept);
  }, []);

  const test = (k: FilterKey) => (x: Product) => (k === "deleted" ? !!x.deletedAt : !x.deletedAt && matches[k](x));
  const counts = useMemo(() => Object.fromEntries(FILTER_KEYS.map((k) => [k, items.filter(test(k)).length])) as Record<FilterKey, number>, [items]);

  /* Each product's words folded once (the store's own search folding: hamza forms, ة/ه, ى/ي, tashkeel and tatweel never
     stop a match): its name, categories, brand, and its colours and sizes in both languages */
  const folded = useMemo(() => new Map(items.map((x) => [x.id, foldText([x.name, x.nameAr, x.nameEn, ...categorySearchNames(x.categories, catNames), x.brand, x.sku ?? "", ...Object.values(x.skus ?? {}), ...(x.colours ?? []).flatMap((c) => [c.ar, c.en]), ...(x.sizes ?? []).map((z) => z.name)].filter(Boolean).join(" "))])), [items, catNames]);

  const shown = useMemo(() => {
    /* every word typed must be found, as in the store's search */
    const words = searchWords(query);
    const list = items.filter(test(filter)).filter((x) => !words.length || words.every((w) => (folded.get(x.id) ?? "").includes(w)));
    const by = [
      (a: Product, b: Product) => b.created - a.created,
      (a: Product, b: Product) => a.name.localeCompare(b.name, lang),
      /* by the price customers pay: the sale price when there is a valid one (the store's filters count it the same way) */
      (a: Product, b: Product) => (unitPrice(a) ?? Infinity) - (unitPrice(b) ?? Infinity),
      (a: Product, b: Product) => (unitPrice(b) ?? -1) - (unitPrice(a) ?? -1),
    ][sort];
    return [...list].sort(by);
  }, [items, folded, filter, query, sort, lang]);

  const fmt = merchantMoney;

  /* Unsaved changes are only thrown away after he says so: what he was about to do waits until he answers «نعم», on every
     way out of the page too (leaveGuard.ts) */
  const leave = useLeaveGuard(dirty);
  const askYes = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (ask) askYes.current?.focus();
  }, [ask]);

  const openEdit = (x: Product) => {
    /* known sizes smallest first, as the editor lists them (a product saved in another order opens in this one) */
    const sizesD = sortSizes((x.sizes ?? []).map((z): SizeRow => ({ name: z.name, quantity: String(z.quantity), from: z.name, ...(z.was ? { was: z.was } : {}) })));
    const d: Draft = {
      kind: x.kind ?? "standard",
      sizes: sizesD,
      sizeChart: x.sizeChart ?? "",
      /* its colours, each with its stock per size in the editor's size order */
      colourOn: !!x.colours?.length,
      colourPics: x.colourPics === true,
      colours: (x.colours ?? []).map((c) => ({ id: c.id, ar: c.ar, en: c.en, hex: c.hex, qty: c.quantity !== undefined ? String(c.quantity) : "", cells: sizesD.map((z) => String(c.sizes?.[z.name] ?? 0)), images: c.images ?? [] })),
      name: x.name,
      nameAr: x.nameAr ?? "",
      nameEn: x.nameEn ?? "",
      descriptionAr: x.descriptionAr ?? "",
      descriptionEn: x.descriptionEn ?? "",
      notesAr: x.notesAr ?? "",
      notesEn: x.notesEn ?? "",
      badgeAr: x.badgeAr ?? "",
      badgeEn: x.badgeEn ?? "",
      price: amountText(x.price),
      sale: amountText(x.sale),
      cost: amountText(x.cost),
      sku: x.sku ?? "",
      skus: x.skus ?? {},
      vat: vatOnOpen(x.vatBp !== undefined ? String(x.vatBp) : "", salesTax).vat,
      categories: x.categories,
      brand: x.brand,
      description: x.description,
      notes: x.notes ?? "",
      badge: x.badge ?? "",
      quantity: String(x.quantity),
      unlimited: x.unlimited === true,
      hidden: x.hidden,
      featured: x.featured,
      shipping: x.shipping,
      lowAt: String(x.lowAt),
      lowBy: x.lowBy ?? "both",
      restockBy: x.restockBy ?? "both",
      alertsOn: !x.alertsOff,
      restockMin: String(x.restockMin),
      restockPct: String(x.restockPct),
    };
    setEditing(x.id);
    vatTouched.current = false;
    setVatGone(vatOnOpen(x.vatBp !== undefined ? String(x.vatBp) : "", salesTax).removed);
    opened.current = x;
    /* photos still on their way belong to the product they were picked for, never to this one */
    photoRound.current++;
    setPending([]);
    setOpening((n) => n + 1);
    setColourBusy(0);
    setDraft(d);
    setErrors({});
    setPhotos(x.images ?? []);
    setCropAt(null);
    setFocus(x.focus ?? { x: 50, y: 50 });
    setClean(snapshot(d, x.images ?? [], x.focus ?? { x: 50, y: 50 }));
    setPhotoBad(false);
    setBroken([]);
    saving.reset();
    setTypedCat("");
    setCleanCat("");
  };

  /* his plan's number of products (components/plans.ts): at it, a new or restored product has no room. Said on a card over
     the list, which a press on «+ منتج جديد» shows; the server keeps what goes over it in the bin (app/api/store). */
  const plan = usePlan();
  const planNote = useRef<HTMLDivElement>(null);
  const inStore = items.filter((x) => !x.deletedAt).length;
  const planFull = !!plan && ready && inStore >= plan.limits.products;
  const roomFor = (n: number) => {
    if (!plan || itemsNow.current.filter((x) => !x.deletedAt).length + n <= plan.limits.products) return true;
    setPlanSaid(true);
    requestAnimationFrame(() => {
      planNote.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      planNote.current?.focus({ preventScroll: true });
    });
    return false;
  };
  const [planSaid, setPlanSaid] = useState(false);

  const openNew = () => {
    if (!roomFor(1)) return;
    setEditing("new");
    vatTouched.current = false;
    setVatGone(null);
    opened.current = null;
    photoRound.current++;
    setPending([]);
    setOpening((n) => n + 1);
    setColourBusy(0);
    setDraft(blank);
    setErrors({});
    setPhotos([]);
    setCropAt(null);
    setFocus({ x: 50, y: 50 });
    setClean(snapshot(blank, [], { x: 50, y: 50 }));
    setPhotoBad(false);
    setBroken([]);
    saving.reset();
    setTypedCat("");
    setCleanCat("");
    /* the name gets the keyboard, without the page jumping */
    requestAnimationFrame(() => document.getElementById("p-name")?.focus({ preventScroll: true }));
  };

  /* back to the list (on a narrow screen it shows again) */
  const close = () => leave(() => setEditing(null));
  /* Cancel: a new product closes; a saved one goes back to how it was saved, still open */
  const cancel = () =>
    leave(() => {
      const x = typeof editing === "number" ? itemsNow.current.find((y) => y.id === editing) : undefined;
      if (x) openEdit(x);
      else setEditing(null);
    });

  const isDeleted = typeof editing === "number" && !!items.find((x) => x.id === editing)?.deletedAt;

  /* Escape closes the pop-ups first (the crop, the box that asks, the filter list); then the editor, asking first when
     there are unsaved changes. Ctrl+S (⌘S) saves the product. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s" && editing !== null && !isDeleted) {
        e.preventDefault();
        formRef.current?.requestSubmit();
        return;
      }
      /* (one a colour's swatch box already used closes only that box: ColoursEditor.tsx) */
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (cropAt !== null) return closeCrop();
      if (ask) return setAsk(null);
      if (filterOpen) return setFilterOpen(false);
      if (editing === null) return;
      leave(() => setEditing(null));
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, dirty, ask, cropAt, filterOpen, isDeleted, lang]);

  /* the filter list closes on a press anywhere else */
  useEffect(() => {
    if (!filterOpen) return;
    const away = (e: PointerEvent) => !filterBox.current?.contains(e.target as Node) && setFilterOpen(false);
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [filterOpen]);

  /* the product just saved: its row comes into view and flashes */
  useEffect(() => {
    if (flash === null) return;
    document.querySelector(`[data-row="${flash}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    const t = setTimeout(() => setFlash(null), 2400);
    return () => clearTimeout(t);
  }, [flash]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));

  /* Diwan's VAT rates arrived or changed while a product is open (the form opened on the defaults or an old cached copy):
     until the merchant touches the VAT field, its rate and the "no longer offered" note are worked out again from the
     product's own saved rate (vatOnOpen), and the form as opened takes it too, so it is no unsaved change */
  const taxKey = `${salesTax.rates.join(",")}/${salesTax.standard}`;
  useEffect(() => {
    const x = opened.current;
    if (typeof editing !== "number" || !x || x.id !== editing || vatTouched.current) return;
    const again = vatOnOpen(x.vatBp !== undefined ? String(x.vatBp) : "", salesTax);
    setVatGone(again.removed);
    setDraft((d) => (d.vat === again.vat ? d : { ...d, vat: again.vat }));
    setClean((c) => {
      try {
        const s = JSON.parse(c) as [Draft, string[], { x: number; y: number }];
        return s[0].vat === again.vat ? c : JSON.stringify([{ ...s[0], vat: again.vat }, s[1], s[2]]);
      } catch {
        return c;
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- salesTax is read through taxKey (a new object each answer)
  }, [taxKey, editing]);

  /* A signed-in store sends each photo to Bastah's server (shrunk in the browser first, components/media.ts) and keeps its
     address. Signed out or in the tour, or when it can't be sent right now, it is shrunk to a small picture kept in this
     browser (so a few of them fit in its storage); the next save sends it. With no room for pictures left (or none today)
     it is not taken at all, and the form says so: kept inside the product, a few of them would fill the product list. */
  const onePhoto = async (f: File): Promise<string | { limit: PictureLimit } | null> => {
    if (onServer()) {
      const up = await uploadImage(f, "product", { quiet: true });
      if ("url" in up) return up.url;
      if (up.problem === "full" || up.problem === "day") return { limit: up.problem };
      /* not a picture we take: no use trying again here */
      if (up.problem === "type" || up.problem === "size" || up.problem === "broken" || up.problem === "dimensions" || up.problem === "empty") return null;
    }
    /* kept in this browser: a big moving picture as its first frame (image.ts keptInBrowser), so the product can be kept */
    const read = await readPhoto(f, 900);
    return read && keptInBrowser(read, { max: 900 });
  };
  const addPhotos = async (files: File[]) => {
    if (!files.length) return;
    /* only as many as still fit (counting the ones on their way) are sent: picking 40 sends what fits, not 40 */
    const room = Math.max(0, MAX_PHOTOS - photos.length - pending.length);
    const fits = files.slice(0, room);
    const taken = fits.filter((f) => f.size <= mostBytes(imageRules.productPhoto));
    const round = photoRound.current;
    /* each one shows at once, blurred under the moving scan line, until it arrives */
    const mine = taken.map((f) => ({ key: ++pendingKey.current, url: URL.createObjectURL(f) }));
    setPending((cur) => [...cur, ...mine]);
    const made = await Promise.all(taken.map(onePhoto)).finally(() => {
      if (photoRound.current === round) setPending((cur) => cur.filter((x) => !mine.some((m) => m.key === x.key)));
      mine.forEach((m) => URL.revokeObjectURL(m.url));
    });
    /* another product was opened meanwhile: these photos are not its own */
    if (photoRound.current !== round) return;
    const ok = made.filter((u): u is string => typeof u === "string");
    const limit = made.find((u): u is { limit: PictureLimit } => !!u && typeof u === "object")?.limit;
    /* a file that is not a picture or is too big, and pictures past the ones that fit, are reported, not dropped silently */
    setPhotoBad(limit ?? (ok.length < taken.length || taken.length < fits.length ? "bad" : fits.length < files.length ? "max" : false));
    setPhotos((cur) => [...cur, ...ok].slice(0, MAX_PHOTOS));
  };

  const closeCrop = () => {
    setCropAt(null);
    setPhotoLive(null);
  };

  const kw = kindWords[lang];
  /* a saved product that leaves a category (or is hidden now) the store design links to: he is told first */
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    /* (just saved and about to close, with nothing new typed: the second press of the same one) */
    if (saving.state === "loading" || (saving.state === "success" && !dirty)) return;
    /* a category typed with no room for it: the picker says so under its box, and nothing typed is lost */
    if (categoryOver(draft.categories, typedCat, loadCategoryList(itemsNow.current))) {
      folds.set("category", false);
      setTimeout(() => {
        const el = document.getElementById("p-category");
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
        setTimeout(() => el?.focus({ preventScroll: true }), 350);
      }, 60);
      return;
    }
    if (typeof editing === "number") {
      const categories = productCategories({ categories: [...draft.categories, cleanLine(typedCat, NEW_CATEGORY_MAX)] });
      const after = itemsNow.current.map((x) => (x.id === editing ? { ...x, categories, category: categories[0] ?? "", hidden: draft.hidden } : x));
      const note = linksLost(itemsNow.current, after, lang);
      if (note) return setAsk({ msg: p.linksAsk, yes: p.saveAnyway, danger: false, then: () => saveNow(), note });
    }
    saveNow();
  };
  const saveNow = () => {
    if (saving.state === "loading") return;
    const next: typeof errors = {};
    const price = num(draft.price);
    const sale = num(draft.sale);
    /* only the photos that are really there count: one still uploading or that failed to show does not */
    const shownPhotos = photos.filter((u) => !broken.includes(u));
    const quantity = draft.quantity.trim() === "" ? null : Number(draft.quantity);
    /* The name, the price, a photo and (unless it is unlimited) the quantity must be filled (the same rules the server
       will use). The category is optional: without one the store shows the product under "Other". */
    const sized = kindHasSizes(draft.kind);
    /* colours (Diwan's switch on, a kind that ships, «ألوان المنتج» on): each one's stock, per size (by the size's name)
       or its own quantity; the product's stock is then all of them together */
    const coloursOn = coloursFeature && kindShips(draft.kind) && draft.colourOn;
    /* Diwan's switch off and the product has colours: its stock is still its colours' (locked in the form, the server
       makes the totals from them), so the counts below come from the colours it has */
    const held = !coloursFeature && draft.colourOn && draft.colours.length > 0;
    const byColour = coloursOn || held;
    const cnt = (v: string | undefined) => Math.max(0, Math.min(MAX_COUNT, Math.floor(Number(v) || 0)));
    const namedSizes = draft.sizes.map((z, i) => ({ name: sizeName(z.name), i })).filter((x) => x.name);
    const colours: ProductColour[] = byColour
      ? draft.colours.map((c) => ({
          id: c.id,
          ar: colourWord(c.ar),
          en: colourWord(c.en),
          hex: colourHex(c.hex) || "#888888",
          ...(draft.colourPics && c.images.length ? { images: c.images } : {}),
          ...(sized ? { sizes: Object.fromEntries(namedSizes.map((x) => [x.name, cnt(c.cells[x.i])])) } : { quantity: cnt(c.qty) }),
        }))
      : [];
    /* a size another device renamed since the form opened: the name it has there stays among its old ones */
    const sizesNow = (typeof editing === "number" && itemsNow.current.find((x) => x.id === editing)?.sizes) || [];
    const oldNames = (z: SizeRow) => {
      const n = z.from ? sizeOf(sizesNow, z.from) : undefined;
      return n && n.name !== z.from ? [...(z.was ?? []), ...(n.was ?? []), n.name] : z.was;
    };
    const sizes = sortSizes(renamedSizes(
      draft.sizes
        .map((z) => ({ from: z.from, was: oldNames(z), name: sizeName(z.name), quantity: byColour ? colours.reduce((n, c) => n + (c.sizes?.[sizeName(z.name)] ?? 0), 0) : Math.max(0, Math.floor(Number(z.quantity) || 0)) }))
        .filter((z) => z.name),
    ));
    const colourSum = colours.reduce((n, c) => n + (c.quantity ?? 0), 0);
    const bad = productProblems({ name: draft.name, price, sale, images: shownPhotos, quantity: byColour && !sized ? colourSum : quantity, unlimited: draft.unlimited, kind: draft.kind, sizes });
    if (bad.includes("name")) next.name = p.errName;
    /* a photo still on its way would be left out: Save says to wait for it (the mock-up's message) */
    if (uploading > 0 || cutBusy > 0) next.images = p.imagesUploading;
    else if (bad.includes("images")) next.images = p.errImages;
    if (bad.includes("price")) next.price = p.errPrice;
    if (bad.includes("sale")) next.sale = p.errSale;
    /* an amount that can't be kept is said, never left out quietly */
    if (Number.isNaN(num(draft.cost))) next.cost = p.errPrice;
    if (bad.includes("sizes")) next.sizes = kw.errSizes;
    /* two sizes with the same name would leave one of them without its stock: each size needs its own name */
    else if (sized && sizeTwice(sizes)) next.sizes = kw.errSizesTwice(sizeTwice(sizes));
    else if (sized && chartBusy) next.sizes = p.imagesUploading;
    /* (a number above 999 never gets here: the stock box turns it unlimited as he types) */
    if (bad.includes("quantity")) next.quantity = p.errQuantity;
    /* colours on: at least one, each named (in either language), and their pictures arrived */
    if (coloursOn) {
      if (!draft.colours.length) next.colours = cw.errNone;
      else if (colours.some((c) => !c.ar.trim() && !c.en.trim())) next.colours = cw.errName;
      else if (colourBusy > 0) next.colours = cw.errBusy;
    }
    setErrors(next);
    /* the first field with a mistake comes into view with the cursor in it */
    const first = (["name", "images", "price", "sale", "cost", "sizes", "colours", "quantity"] as const).find((k) => next[k]);
    if (first) {
      /* its section opens first, when he had closed it */
      const at = { name: "basic", images: "basic", price: "price", sale: "price", cost: "price", sizes: "sizes", colours: "colours", quantity: "stock" } as const;
      for (const k of Object.keys(at) as (keyof typeof at)[]) if (next[k]) folds.set(at[k], false);
      setTimeout(() => {
        const el = document.getElementById(first === "quantity" ? "p-qty" : `p-${first}`);
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
        setTimeout(() => el?.focus({ preventScroll: true }), 350);
      }, 60);
      return;
    }

    const base = {
      kind: draft.kind,
      /* only clothing and shoes keep sizes; their stock is all the sizes together and never "unlimited" */
      sizes: sized ? sizes : [],
      sizeChart: sized ? draft.sizeChart : "",
      name: cleanLine(draft.name, PRODUCT_MAX.name),
      /* the other language's words; one he emptied is taken off the product */
      nameAr: undefined,
      nameEn: undefined,
      descriptionAr: undefined,
      descriptionEn: undefined,
      notesAr: undefined,
      notesEn: undefined,
      badgeAr: undefined,
      badgeEn: undefined,
      ...cleanProductWords(draft),
      price,
      sale,
      cost: money(num(draft.cost)),
      /* his codes, each cleaned (one left empty or with nothing usable is none); only the sizes and colours it keeps */
      sku: cleanSku(draft.sku) || undefined,
      skus: cleanSkus(draft.skus, { kind: draft.kind, sizes: sized ? sizes : [], colours: coloursFeature ? colours : opened.current?.colours }),
      /* its VAT rate: chosen only by a store registered for sales tax; any other keeps the one it had */
      vatBp: taxed ? vatToSave(draft.vat, { touched: vatTouched.current, heard: settingsHeard, stored: opened.current?.vatBp }) : opened.current?.vatBp,
      /* a new category typed but not added with its button still counts; only spaces is no category */
      ...(() => {
        const categories = productCategories({ categories: [...draft.categories, cleanLine(typedCat, NEW_CATEGORY_MAX)] });
        return { categories, category: categories[0] ?? "" };
      })(),
      brand: cleanLine(draft.brand, PRODUCT_MAX.brand),
      description: cleanLines(draft.description, PRODUCT_MAX.description),
      notes: cleanLine(draft.notes, PRODUCT_MAX.notes),
      badge: cleanLine(draft.badge, PRODUCT_MAX.badge),
      quantity: sized ? sizes.reduce((n, z) => n + z.quantity, 0) : byColour && !draft.unlimited ? colourSum : Math.max(0, Math.floor(Number(draft.quantity) || 0)),
      unlimited: sized ? false : draft.unlimited,
      /* its colours; with Diwan's switch off, the ones it already has stay as they are */
      colours: coloursFeature ? colours : opened.current?.colours,
      colourPics: coloursFeature ? coloursOn && draft.colourPics : opened.current?.colourPics,
      hidden: draft.hidden,
      featured: draft.featured,
      shipping: kindShips(draft.kind) && draft.shipping,
      lowAt: Math.max(0, Math.floor(Number(draft.lowAt) || 0)),
      lowBy: draft.lowBy,
      restockBy: draft.restockBy,
      alertsOff: draft.alertsOn ? undefined : true,
      restockMin: Math.max(0, Math.floor(Number(draft.restockMin) || 0)),
      /* everyone who asked is told (the share was taken out of the form; kept in the record for the backend) */
      restockPct: 100,
      images: shownPhotos,
      focus,
    };

    const list = itemsNow.current;
    const name = base.name || p.untitled;
    /* the product saved: the editor goes on with it (a new one is now this product, so Save again after "Try again"
       never makes a second one) */
    let savedId = editing as number;
    if (editing === "new") {
      const id = nextProductId(list);
      savedId = id;
      change([{ id, created: Date.now(), ...base }, ...list], (l) => productsCopy[l].undoSaved(name));
    } else {
      /* the stock he typed, as a change from what the editor opened with: what sold meanwhile is not put back */
      const now = list.find((x) => x.id === editing);
      /* a product in colours: each colour (and size) on its own, then the totals from them */
      if (!base.unlimited && byColour) Object.assign(base, coloursSince(base.colours ?? [], base.sizes, opened.current, now, sizesBefore(draft.sizes)));
      else if (!base.unlimited) Object.assign(base, stockSince({ quantity: base.quantity, sizes: base.sizes }, opened.current, now, sizesBefore(draft.sizes)));
      /* if the product was removed meanwhile (in another tab), his edits bring it back instead of being lost */
      change(
        now ? list.map((x) => (x.id === editing ? { ...x, ...base } : x)) : [{ id: editing as number, created: Date.now(), ...base }, ...list],
        (l) => productsCopy[l].undoSaved(name),
      );
    }
    const saved = itemsNow.current.find((x) => x.id === savedId);
    setEditing(savedId);
    opened.current = saved ?? null;
    /* The editor now shows the stock that was saved (what he typed, less what sold meanwhile), each size on its own, so
       the next save (Try again, Ctrl+S, a change before it closes) starts from the same stock as `opened` and never
       puts those sold pieces back. */
    const after: Draft = !saved || saved.unlimited
      ? draft
      : byColour && saved.colours?.length
        ? {
            ...draft,
            colours: draft.colours.map((c) => {
              const hit = saved.colours?.find((x) => x.id === c.id);
              if (!hit) return c;
              return { ...c, qty: hit.quantity !== undefined ? String(hit.quantity) : c.qty, cells: hit.sizes ? draft.sizes.map((z, i) => (sizeName(z.name) ? String(hit.sizes?.[sizeName(z.name)] ?? 0) : c.cells[i] ?? "")) : c.cells };
            }),
            ...(sized ? { sizes: draft.sizes.map((z) => { const h = (saved.sizes ?? []).find((x) => x.name.toLowerCase() === sizeName(z.name).toLowerCase()); return h ? { ...z, quantity: String(h.quantity), from: h.name, was: h.was } : z; }) } : { quantity: String(saved.quantity) }),
          }
      : sized
        ? {
            ...draft,
            sizes: draft.sizes.map((z) => {
              const hit = (saved.sizes ?? []).find((x) => x.name.toLowerCase() === sizeName(z.name).toLowerCase());
              /* (its name now is the one the next rename keeps) */
              return hit ? { ...z, quantity: String(hit.quantity), from: hit.name, was: hit.was } : z;
            }),
          }
        : { ...draft, quantity: String(saved.quantity) };
    if (after !== draft) setDraft(after);
    setClean(snapshot(after, photos, focus));
    setCleanCat(cleanLine(typedCat, NEW_CATEGORY_MAX));
    /* saved: its row flashes and comes into view; a filter it no longer fits goes back to all */
    if (saved && filter !== "all" && !test(filter)(saved)) {
      setFilter("all");
      setPicked([]);
    }
    setFlash(savedId);
    /* kept by the server: "Saved" shows a moment, then the editor closes (unless another product was opened or he
       changed something meanwhile) */
    void saving.send().then((ok) => {
      if (ok) saving.afterSaved(() => setEditing((e) => (e === savedId && !dirtyNow.current ? null : e)));
    });
  };

  /* His categories list saved (ProductCategories.tsx): the list, and each product in a category he renamed or deleted;
     links of his store design that would lead nowhere then are said first (linksLost) */
  const saveCategories = async (list: CategoryItem[], before: CategoryItem[], applied: (list: CategoryItem[]) => void) => {
    const turn = catsTurn.current;
    const mine = () => turn === catsTurn.current;
    const notSaved = (why: keyof (typeof notKept)["en"]) => {
      if (!mine()) return;
      catSaving.finish(false);
      toast({ key: "categories", tone: "bad", title: notKept[lang][why] });
    };
    const renames = categoryRenames(before, list);
    /* what a delete takes from his discounts and his store design is said before it: they have to be known */
    const named = ["discounts", "design", "draft", "pages", "themes"] as const;
    if (renames.size && named.some((k) => !kindNow(k))) {
      catSaving.start();
      if (!(await known(...named))) return notSaved("offline");
      if (!mine()) return;
      catSaving.reset();
    }
    const was = itemsNow.current;
    const after = productsWithCategories(was, renames);
    const go = async () => {
      catSaving.start();
      let from = before;
      for (const to of [catsUnsure.current, list]) {
        if (!to) continue;
        const changed = categoryRenames(from, to);
        /* his discounts and his store design first: not kept, nothing is renamed anywhere */
        if (changed.size) {
          const r = await send([{ op: "categories", kind: "discounts", id: CATEGORIES, renames: [...changed] }]);
          if (mine()) catsUnsure.current = r.result === "offline" ? to : null;
          if (r.result !== "ok") return notSaved(r.result);
        }
        /* then the list and the products all at once, once: the window's next Save
           (a "Try again" too) starts from this list */
        const now = applyCategoryChanges(to, from, itemsNow.current);
        applied(to);
        if (now !== itemsNow.current) {
          itemsNow.current = now;
          setItems(now);
        }
        from = to;
      }
      if (!mine()) return;
      if (await catSaving.send()) catSaving.afterSaved(() => mine() && setCatsOpen(false));
    };
    /* a rename changes every place that names the category, so only a delete is said: the links, the product lists (a
       Product grid or its tab, by its title) and the discounts it leaves without it */
    const note = [linksLost(was, after, lang, before, list, renames), listsLosing(renames, lang, myOnlyLang(englishFeature), after, list), discountsLosing(renames, lang)].filter(Boolean).join(" ");
    if (note) setAsk({ ...categoriesAsk(lang), danger: false, note, then: () => void go() });
    else void go();
  };

  /* Deleting moves to "Deleted products" (nothing is lost, it can be restored from there), after he says yes */
  const trash = (ids: number[]) => {
    const list = itemsNow.current;
    const hit = ids.filter((id) => list.some((x) => x.id === id && !x.deletedAt));
    if (hit.length) {
      const at = Date.now();
      change(list.map((x) => (hit.includes(x.id) ? { ...x, deletedAt: at } : x)), (l) => productsCopy[l].undoBin(hit.length));
    }
    setPicked((cur) => cur.filter((id) => !ids.includes(id)));
    if (typeof editing === "number" && ids.includes(editing)) setEditing(null);
  };

  /* his unsaved changes stay, and the editor takes the new shown/hidden state too (as already saved), so his Save
     doesn't put the old one back */
  function takeHidden(hidden: boolean) {
    setDraft((d) => ({ ...d, hidden }));
    setClean((c) => {
      try {
        const s = JSON.parse(c) as [Draft, string[], { x: number; y: number }];
        return JSON.stringify([{ ...s[0], hidden }, s[1], s[2]]);
      } catch {
        return c;
      }
    });
  }

  /* «إظهار»: the picked hidden products go on the store at once (with an Undo, like every change here); one without a
     price stays hidden (a product on show needs a price) */
  /* «إظهار» / «إخفاء»: the picked products shown on the store, or hidden from it, at once */
  const setShown = (ids: number[], show: boolean) => {
    const list = itemsNow.current;
    const hit = ids.filter((id) => list.some((x) => x.id === id && !x.deletedAt && !!x.hidden === show && !(show && x.price === null)));
    if (hit.length) change(list.map((x) => (hit.includes(x.id) ? { ...x, hidden: !show } : x)), (l) => (show ? productsCopy[l].undoShown(hit.length) : productsCopy[l].undoHidden(hit.length)));
    setPicked((cur) => cur.filter((id) => !ids.includes(id)));
    /* the open one shows its new state (as restore does), unless he has unsaved changes there */
    if (typeof editing === "number" && hit.includes(editing)) {
      if (!dirty) {
        const back = itemsNow.current.find((x) => x.id === editing);
        if (back) openEdit(back);
      } else takeHidden(!show);
    }
  };

  const restore = (ids: number[]) => {
    const list = itemsNow.current;
    const hit = ids.filter((id) => list.some((x) => x.id === id && x.deletedAt));
    if (!roomFor(hit.length)) return;
    if (hit.length) change(list.map((x) => (hit.includes(x.id) ? { ...x, deletedAt: undefined } : x)), (l) => productsCopy[l].undoRestored(hit.length));
    setPicked((cur) => cur.filter((id) => !ids.includes(id)));
    /* the restored product opens with all its details (the mock-up) */
    if (typeof editing === "number" && ids.includes(editing)) {
      const back = itemsNow.current.find((x) => x.id === editing);
      if (back) openEdit(back);
    }
  };

  /* For good: it asks first (it can't be restored from "Deleted products"), then an Undo still puts it back for a moment */
  const remove = (ids: number[]) => {
    const list = itemsNow.current;
    const n = ids.filter((id) => list.some((x) => x.id === id)).length;
    change(list.filter((x) => !ids.includes(x.id)), (l) => productsCopy[l].undoForever(n));
    setPicked((cur) => cur.filter((id) => !ids.includes(id)));
    if (typeof editing === "number" && ids.includes(editing)) setEditing(null);
  };

  /* the links of his store design that lead to what goes: said under the question */
  const lostBy = (ids: number[]) => linksLost(itemsNow.current, itemsNow.current.map((x) => (ids.includes(x.id) ? { ...x, deletedAt: x.deletedAt ?? 1 } : x)), lang);
  const askTrash = (ids: number[]) => setAsk({ msg: ids.length > 1 ? p.bulkAsk(ids.length) : p.deleteAsk, yes: p.deleteYes, danger: true, then: () => trash(ids), note: lostBy(ids) || undefined });
  /* the bulk «إخفاء»: asked first only when the store design links to what it hides (as saving a hidden product does) */
  const askHide = (ids: number[]) => {
    const note = linksLost(itemsNow.current, itemsNow.current.map((x) => (ids.includes(x.id) ? { ...x, hidden: true } : x)), lang);
    if (!note) return setShown(ids, false);
    setAsk({ msg: p.hideAsk(ids.length), yes: p.hideAnyway, danger: false, then: () => setShown(ids, false), note });
  };
  const askForever = (ids: number[]) => setAsk({ msg: p.foreverAsk, yes: p.foreverYes, danger: true, then: () => remove(ids) });

  /* Refresh: the list read again (another tab may have changed it) and the store's online sales brought in */
  const refresh = () => {
    read();
    void pullOnlineKeys().then(read);
    setSpin(true);
    setTimeout(() => setSpin(false), 700);
  };

  const allPicked = shown.length > 0 && shown.every((x) => picked.includes(x.id));
  /* while selecting, a press anywhere on a row picks it; otherwise it opens the product */
  const rowPress = (x: Product) => (selecting ? togglePick(x.id) : openRow(x));
  const togglePick = (id: number) => setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const anyProducts = items.some((x) => !x.deletedAt);
  /* no product at all, not even a deleted one: the app's one empty state, and no search, filter, sort or «تحديد الكل»
     above it (nothing to look through; owner, 16 Dec 2026). They come back with the first product. */
  const noProducts = ready && items.length === 0;
  const openRow = (x: Product) => {
    if (x.id === editing) {
      /* the open product on a narrow screen: its editor shows again */
      if (window.innerWidth < 1100) editorBox.current?.scrollIntoView({ block: "start" });
      return;
    }
    leave(() => openEdit(x));
  };

  const priceLine = (price: number | null, sale: number | null) =>
    price === null ? (
      <span className="pp-noprice">{p.noPrice}</span>
    ) : sale !== null ? (
      <>
        <Jod num={fmt(sale)} lang={lang} className="pp-money" /> <s dir="ltr">{fmt(price)}</s>
      </>
    ) : (
      <Jod num={fmt(price)} lang={lang} className="pp-money" />
    );

  const sizedNow = kindHasSizes(draft.kind);
  /* colours on in the editor: the sizes' stock and the product's come from the colours */
  const coloursNow = coloursFeature && kindShips(draft.kind) && draft.colourOn;
  /* Diwan's switch off and the product has colours: the colours are hidden but still hold its stock, so the stock fields
     show their totals and can't be typed in (the server keeps the totals from its colours: server/productColours.ts) */
  const coloursHeld = !coloursFeature && draft.colourOn && draft.colours.length > 0;
  const heldNote = lang === "ar" ? "كمية هذا المنتج محفوظة لكل لون. ألوان المنتجات متوقفة الآن، لذلك لا تتغير الكمية من هنا." : "This product's stock is kept colour by colour. Product colours are paused for now, so its stock can't be changed here.";
  /* its colours keep their stock by each size's name and by its kind: a renamed or removed size, a new one or another
     kind would leave pieces out of the totals (server/productColours.ts keeps the stored colours), so those are held too */
  const heldSizesNote = lang === "ar" ? "مقاسات هذا المنتج وكمياتها محفوظة لكل لون. ألوان المنتجات متوقفة الآن، لذلك لا تتغير المقاسات ولا الكمية من هنا." : "This product's sizes and their stock are kept colour by colour. Product colours are paused for now, so its sizes and stock can't be changed here.";
  const heldKindNote = lang === "ar" ? "لهذا المنتج ألوان. ألوان المنتجات متوقفة الآن، لذلك لا يتغير نوعه من هنا." : "This product has colours. Product colours are paused for now, so its kind can't be changed here.";
  const colourCells = (coloursNow || coloursHeld) && sizedNow ? draft.sizes.map((_, i) => draft.colours.reduce((n, c) => n + Math.max(0, Math.floor(Number(c.cells[i]) || 0)), 0)) : undefined;
  const sizeTotal = colourCells ? colourCells.reduce((n, q) => n + q, 0) : draft.sizes.reduce((n, z) => n + Math.max(0, Math.floor(Number(z.quantity) || 0)), 0);
  const colourSumNow = draft.colours.reduce((n, c) => n + colourTotal(c, sizedNow, draft.sizes.length), 0);
  const deletedItem = isDeleted ? items.find((x) => x.id === editing) : undefined;
  const cost = num(draft.cost);
  const sellAt = num(draft.sale) ?? num(draft.price);

  const back = (
    <button type="button" className="pp-back" onClick={close}>
      <BackIcon />
      {p.back}
    </button>
  );

  return (
    <div className="dash min-h-screen bg-page">
      {/* the mock-up has no sub-tabs in the top bar (gap 19: «إدارة المنتجات» taken out) */}
      <DashboardBar active="products" subtabs={[]} activeSub={0} />

      <main data-lang-fade className="pp mx-auto max-w-[1720px] px-5 py-8 md:px-10">
        {/* PARITY: use PageHead */}
        <span className="pp-eyebrow">
          <Ico {...IC.box} size={15} />
          {p.title}
        </span>
        <div className="pp-phead">
          <div>
            <h1>
              {p.head1}
              <span className="pp-accent">{p.head2}</span>
            </h1>
            <p>{p.headP}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* «استيراد من إنستغرام»: his posts as hidden products, in one go (Diwan's switch instagram_import hides it) */}
            {/* his categories list: add, rename, delete (the editor closes first: a product open keeps no old name) */}
            <button type="button" onClick={() => leave(() => { setEditing(null); catSaving.reset(); catsTurn.current++; catsUnsure.current = null; setCatsOpen(true); })} className="pp-btn pp-btn--ghost">{categoriesButtonWords(lang)}</button>
            {plan && !plan.features.instagram ? (
              <>
              <Link href={askPlanHref("instagram", plan.from.instagram)} className="pp-btn pp-btn--ghost" title={planLockWords[lang].title("instagram", plan.from.instagram)}>
                <LockIcon size={18} />
                {FEATURE_NAMES.instagram[lang]}
                <span className="text-[11.5px] font-normal text-muted">{planLockWords[lang].chip(plan.from.instagram)}</span>
              </Link>
              {/* still connected from a plan that had it: he can always disconnect */}
              <InstagramLinked lang={lang} />
              </>
            ) : (
            <InstagramImport lang={lang} onImported={read} onShowHidden={() => { setFilter("hidden"); setPicked([]); setFilterOpen(false); }} onShowImported={() => { setFilter("instagram"); setPicked([]); setFilterOpen(false); }} />
            )}
            {/* with no product at all, «+ منتج جديد» is in the empty card instead (as Discounts) */}
            {!(noProducts && editing === null) && <button type="button" onClick={() => leave(openNew)} className="pp-btn pp-btn--ink">+ {p.newProduct}</button>}
          </div>
        </div>

        {plan && (planFull || planSaid) && (
          <div ref={planNote} tabIndex={-1} role="status" className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-[18px] border border-dk-line bg-card p-4 outline-none">
            <LockIcon size={26} />
            <p className="min-w-0 flex-1 basis-[220px] text-[13px] leading-relaxed">
              <b className="font-semibold tabular-nums">{lang === "ar" ? `${countNum(inStore)} من ${arCount(plan.limits.products, { one: "منتج واحد", two: "منتجين", few: "منتجات", many: "منتجًا" })} في باقتك.` : `${countNum(inStore)} of ${countNum(plan.limits.products ?? 0)} products in your plan.`}</b>{" "}
              <span className="text-muted">{lang === "ar" ? "كل ما لديك يبقى ويُباع كالمعتاد. لإضافة المزيد، احذف منتجًا لا تحتاجه أو اطلب الترقية." : "Everything you have stays and keeps selling. To add more, delete one you don't need or ask to upgrade."}</span>
            </p>
            {plan.more.products && (
              <Link href={askPlanHref("products", plan.more.products)} className="pp-btn pp-btn--ink">
                {planLockWords[lang].ask}
              </Link>
            )}
          </div>
        )}
        {/* the list at the start (on the right in Arabic), the editor beside it; under 1100 px one of them, with a way back */}
        {noProducts && editing === null ? (
          <EmptyState icon={<Ico {...IC.box} size={48} />} title={p.empty} hint={p.emptyHint} action={{ label: <>+ {p.newProduct}</>, onClick: () => leave(openNew) }} />
        ) : (
        <div className={`pp-grid ${editing !== null ? "mode-ed" : ""}`}>
          <section className="pp-card pp-list">
            {!noProducts && (
            <div className="pp-lh">
              <label className="pp-search">
                <Ico {...IC.search} />
                <input value={query} onChange={(e) => { setQuery(e.target.value); setPicked([]); }} placeholder={p.searchPh} aria-label={p.searchPh} autoComplete="off" className="pp-field" />
              </label>
              <div className="pp-row2">
                {/* the filters in one list that opens under the button, each with its count */}
                <div ref={filterBox} className={`pp-fw ${filterOpen ? "open" : ""} ${filter === FILTER_KEYS[0] ? "is-all" : ""}`}>
                  <button type="button" className="pp-fbtn" aria-haspopup="listbox" aria-label={p.filters[filter]} title={p.filters[filter]} aria-expanded={filterOpen} onClick={() => setFilterOpen((o) => !o)}>
                    <Ico {...IC.funnel} />
                    {/* the filter mark alone (owner, 22 Dec 2026); a filter that is on says its name, so he knows the list is cut */}
                    {filter !== FILTER_KEYS[0] && (
                      <>
                        <span className="pp-fl">{p.filters[filter]}</span>
                        <span className="pp-fc">{counts[filter]}</span>
                        <Chev />
                      </>
                    )}
                  </button>
                  <div className="pp-fpop" role="listbox" aria-label={p.filters[filter]}>
                    {FILTER_KEYS.map((k) => (
                      <button
                        key={k}
                        type="button"
                        role="option"
                        aria-selected={k === filter}
                        tabIndex={filterOpen ? 0 : -1}
                        className={k === "deleted" ? "sep" : undefined}
                        onClick={() => { setFilter(k); setPicked([]); setFilterOpen(false); }}
                      >
                        <span>{p.filters[k]}</span>
                        <span className="pp-fc">{counts[k]}</span>
                      </button>
                    ))}
                  </div>
                </div>
                {/* PARITY: use Gooey */}
                <select value={sort} onChange={(e) => setSort(Number(e.target.value))} aria-label={p.sort} className="pp-sort">
                  {p.sorts.map((s, i) => <option key={s} value={i}>{s}</option>)}
                </select>
                <button type="button" onClick={refresh} title={p.refresh} aria-label={p.refresh} className={`pp-ib ${spin ? "spin" : ""}`}>
                    <RefreshIcon />
                </button>
                <button type="button" aria-pressed={selecting} disabled={!selecting && !shown.length} onClick={() => { setSelecting((v) => !v); setPicked([]); }} className="pp-mini pp-selbtn">
                  {selecting ? p.cancel : p.select}
                </button>
              </div>
            </div>
            )}

            {!noProducts && selecting && (
            <div className="pp-tool">
              {/* PARITY: use GlassCheck */}
              <label className="pp-all">
                <input type="checkbox" className="pp-ck" checked={allPicked} disabled={!shown.length} onChange={() => setPicked(allPicked ? [] : shown.map((x) => x.id))} />
                {p.selectAll}
              </label>
              <span className="pp-sp" />
              {picked.length > 0 &&
                (filter === "deleted" ? (
                  <>
                    <button type="button" onClick={() => restore(picked)} className="pp-mini">{p.restore} ({picked.length})</button>
                    <button type="button" onClick={() => askForever(picked)} className="pp-mini bad">{p.deleteForever} ({picked.length})</button>
                  </>
                ) : (
                  <>
                    {/* the picked ones that are hidden, shown in one press; the ones on show, hidden in one press */}
                    {(() => {
                      const hid = picked.filter((id) => items.some((x) => x.id === id && x.hidden && !x.deletedAt && x.price !== null));
                      const unpriced = picked.filter((id) => items.some((x) => x.id === id && x.hidden && !x.deletedAt && x.price === null)).length;
                      const vis = picked.filter((id) => items.some((x) => x.id === id && !x.hidden && !x.deletedAt));
                      return (
                        <>
                          {hid.length > 0 && <button type="button" onClick={() => setShown(hid, true)} className="pp-mini">{p.showSelected} ({hid.length})</button>}
                          {vis.length > 0 && <button type="button" onClick={() => askHide(vis)} className="pp-mini">{p.hideSelected} ({vis.length})</button>}
                          {unpriced > 0 && <span className="text-xs text-muted">{p.noPriceStaysHidden(unpriced)}</span>}
                        </>
                      );
                    })()}
                    <button type="button" onClick={() => askTrash(picked)} className="pp-mini bad">
                      <Ico {...IC.trash} />
                      {p.deleteSelected} ({picked.length})
                    </button>
                  </>
                ))}
            </div>
            )}

            {/* still loading: rows of placeholders, not "No products yet" for a moment */}
            {!ready ? (
              <div className="space-y-3 px-5 py-5" aria-busy="true">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14 w-full" />)}</div>
            ) : (
              <ul className="pp-rows">
                {shown.length === 0 ? (
                  <li className="pp-none">
                    {/* no product at all (nothing searched, all products): how to start; a search: nothing matches it; only a
                        filter: none in that filter */}
                    {!anyProducts && filter === "all" && !query.trim() ? (
                      <EmptyState compact icon={<Ico {...IC.box} size={32} />} title={p.empty} hint={p.emptyHint} action={{ label: <>+ {p.newProduct}</>, onClick: () => leave(openNew) }} />
                    ) : (
                      <EmptyState compact live icon={<Ico {...IC.box} size={32} />} title={query.trim() ? p.noMatch : p.noneInFilter} />
                    )}
                  </li>
                ) : (
                  shown.map((x) => (
                    <li key={x.id} data-row={x.id} className={`pp-r ${editing === x.id ? "on" : ""} ${flash === x.id ? "flash" : ""} ${x.deletedAt ? "del" : ""}`} onClick={() => rowPress(x)}>
                      {/* PARITY: use GlassCheck */}
                      {selecting && <input type="checkbox" className="pp-ck" checked={picked.includes(x.id)} onClick={(e) => e.stopPropagation()} onChange={() => togglePick(x.id)} aria-label={x.name} />}
                      <button type="button" className="pp-ropen" onClick={(e) => { e.stopPropagation(); rowPress(x); }}>
                        {/* the store's own placeholder when there is no photo, so the product looks the same here as in the store */}
                        <ProductPhoto src={x.images?.[0]} hue={noPhotoHue(x.id)} className="pp-th" imgStyle={x.focus ? { objectPosition: `${x.focus.x}% ${x.focus.y}%` } : undefined} />
                        <span className="pp-rm">
                          <span className="pp-rn">
                            <span dir="auto">{x.name}</span>
                            {x.featured && !x.deletedAt && <span title={p.featuredTag} className="inline-grid flex-none"><Ico {...IC.star} tint={IC.star.d} /></span>}
                            {x.hidden && <span className="pp-tag">{p.hiddenTag}</span>}
                            {bothLangs && !x.deletedAt && missingWords(x).length > 0 && <MissingChip small>{mw.chip[missingWords(x)[0].lang]}</MissingChip>}
                            {!!x.deletedAt && <span className="pp-tag bad">{p.deletedTag}</span>}
                          </span>
                          <span className="pp-rmeta">
                            <bdi>{x.categories.map((n) => shownCategory(n, catNames, lang)).join(lang === "ar" ? "، " : ", ") || p.otherCategory}</bdi> ·{" "}
                            {x.unlimited ? p.unlimitedShort : x.quantity <= 0 ? <b className="pp-out">{p.soldOut}</b> : <bdi>{p.pcs(x.quantity)}</bdi>}
                          </span>
                          {/* its colours: a small swatch of each (the merchant's own colours), six at most then +N */}
                          {coloursFeature && !!x.colours?.length && (
                            <span className="mt-0.5 flex items-center gap-1" aria-label={x.colours.map((c) => (lang === "ar" ? c.ar || c.en : c.en || c.ar)).join(lang === "ar" ? "، " : ", ")}>
                              {x.colours.slice(0, 6).map((c) => <span key={c.id} aria-hidden title={lang === "ar" ? c.ar || c.en : c.en || c.ar} className="h-3 w-3 rounded-full border border-control" style={{ background: c.hex }} />)}
                              {x.colours.length > 6 && <span dir="ltr" aria-hidden className="text-[11px] text-dk-muted">+{x.colours.length - 6}</span>}
                            </span>
                          )}
                          <span className="pp-rp">{priceLine(x.price, x.sale)}</span>
                        </span>
                      </button>
                    </li>
                  ))
                )}
              </ul>
            )}
          </section>

          {/* Editor: on a wide screen it stays in view and scrolls by itself, not the whole page */}
          <section ref={editorBox} className="pp-ed">
            {editing === null ? (
              <EmptyState icon={<Ico {...IC.box} size={48} />} hint={p.pickOne} action={{ label: <>+ {p.newProduct}</>, onClick: openNew }} />
            ) : deletedItem ? (
              /* a deleted product: its own card, to restore it or delete it for good (not the form) */
              <>
                {back}
                <div className="pp-card pp-delcard">
                  <ProductPhoto src={deletedItem.images?.[0]} hue={noPhotoHue(deletedItem.id)} className="pp-delpic" />
                  <div>
                    <h2 dir="auto">{deletedItem.name || p.untitled}</h2>
                    <p className="pp-hint">{p.deletedNote}</p>
                    <div className="pp-acts">
                      <button type="button" onClick={() => restore([deletedItem.id])} className="pp-btn pp-btn--ink">{p.restore}</button>
                      <button type="button" onClick={() => askForever([deletedItem.id])} className="pp-btn pp-btn--ghost pp-danger">{p.deleteForever}</button>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <>
                {back}
                {/* no name yet: the chip alone in a slim header, no placeholder title (owner, 15 Dec) */}
                <div className={`pp-card pp-edh ${draft.name.trim() ? "" : "slim"}`}>
                  <div>
                    <span className="pp-eyebrow star">{editing === "new" ? p.newProduct : p.edit}</span>
                    {/* the product's name as he types it */}
                    {draft.name.trim() && <h2 dir="auto">{draft.name.trim()}</h2>}
                  </div>
                  <div className="pp-edtags">
                    {draft.hidden && <span className="pp-tag">{p.hiddenTag}</span>}
                    {draft.featured && <span className="pp-tag br"><PinIcon /> {p.featuredTag}</span>}
                  </div>
                </div>

                <form ref={formRef} onSubmit={save} noValidate className="contents">
                  {/* what kind of product: it decides whether it has sizes and whether it is shipped */}
                  <Sec k="kind" folds={folds} title={<>{kw.kind}</>}>
                    <p className="pp-hint">{kw.kindHint}</p>
                    <div role="radiogroup" aria-label={kw.kind} className="pp-kinds">
                      {PRODUCT_KINDS.map((k) => (
                        <button
                          key={k}
                          type="button"
                          role="radio"
                          aria-checked={draft.kind === k}
                          /* colours paused: the kind stays as it is (heldKindNote) */
                          disabled={coloursHeld && draft.kind !== k}
                          className={coloursHeld && draft.kind !== k ? "cursor-not-allowed opacity-50" : undefined}
                          onClick={() => {
                            if (coloursHeld) return;
                            setDraft((d) => ({ ...d, kind: k, shipping: !kindShips(k) ? false : !kindShips(d.kind) ? true : d.shipping, sizes: kindHasSizes(k) && kindHasSizes(d.kind) && k !== d.kind ? [] : d.sizes }));
                          }}
                        >
                          <Ico d={KIND_ICONS[k].line} tint={KIND_ICONS[k].tint} size={22} />
                          <b>{kw.names[k]}</b>
                          <small>{kw.about[k]}</small>
                        </button>
                      ))}
                    </div>
                    {coloursHeld && <p className="pp-off">{heldKindNote}</p>}
                  </Sec>

                  <Sec k="basic" folds={folds} title={<>{p.basic}</>}>
                    <div className="pp-f">
                      <Lbl id="p-name" required>{p.name}</Lbl>
                      <input id="p-name" aria-invalid={!!errors.name} value={draft.name} onChange={(e) => { set("name", e.target.value); }} placeholder={p.namePh} maxLength={PRODUCT_MAX.name} dir="auto" className={`pp-field ${errors.name ? "bad" : ""}`} />
                      {errors.name && <p role="alert" className="pp-err">{errors.name}</p>}
                      <RudeNote lang={lang} text={draft.name} />
                    </div>
                    {/* a store in both languages: its name in the other one (components/productWords.ts) */}
                    {otherShown("name") && (
                      <div className="pp-f">
                        <Lbl id="p-name-other" opt={mw.optional}>{mw.boxes.name[otherOf("name")]}</Lbl>
                        <input id="p-name-other" onFocus={() => setOtherPin({ field: "name", lang: otherOf("name") })} onBlur={() => setOtherPin(null)} value={draft[wordKey("name", otherOf("name"))]} onChange={(e) => set(wordKey("name", otherOf("name")), e.target.value)} maxLength={PRODUCT_MAX.name} dir={otherOf("name") === "ar" ? "rtl" : "ltr"} lang={otherOf("name")} className="pp-field" />
                        <RudeNote lang={lang} text={draft[wordKey("name", otherOf("name"))]} />
                      </div>
                    )}
                    {unusedNote("name")}
                    {missingNow.length > 0 && <MissingNote className="mt-2">{missingNow.map((m) => mw.product(m.lang, m.fields)).join(" ")}</MissingNote>}

                    <div className="pp-f">
                      <Lbl required>{p.images}</Lbl>
                      <p className="pp-hint">{p.imagesHint}</p>
                      {/* (the id is here, not on the add tile: a full box has none, and a mistake must still come into view) */}
                      <div id="p-images" tabIndex={-1} className="mt-2.5 outline-none" role="group" aria-label={p.images}>
                        <FileDrop
                          lang={lang}
                          multiple
                          accept="image/png,image/jpeg,image/webp"
                          invalid={!!errors.images}
                          label={p.addImage}
                          full={photos.length + uploading >= MAX_PHOTOS}
                          onFiles={(files) => void addPhotos(files)}
                          tiles={photos.length + pending.length > 0 && (
                            <>
                        {photos.map((u, i) => (
                          <div key={u} className={`pp-img ${demoActive() ? "" : "crop"}`}>
                            {/* clicking the picture crops it, any picture (owner, 15 Dec); the crop button does the same from the keyboard */}
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={i === cropAt && photoLive ? photoLive : u} alt="" title={demoActive() ? undefined : p.cropBtn} onClick={demoActive() ? undefined : () => { setPhotoLive(null); setCropAt(i); }} onError={() => setBroken((b) => (b.includes(u) ? b : [...b, u]))} onLoad={() => setBroken((b) => b.filter((x) => x !== u))} />
                            {broken.includes(u) && <span className="pp-broken">{p.imageBroken}</span>}
                            {i === 0 && <span className="pp-main">{p.primary}</span>}
                            <button type="button" className="pp-imx" onClick={() => { if (cropAt === i) closeCrop(); setPhotos((cur) => cur.filter((x) => x !== u)); }} title={p.removeImage} aria-label={p.removeImage}><XIcon /></button>
                            {!demoActive() && <button type="button" className="pp-imc" onClick={() => { setPhotoLive(null); setCropAt(i); }} title={p.cropBtn} aria-label={p.cropBtn}><CropIcon /></button>}
                          </div>
                        ))}
                        {pending.map((m) => (
                          <div key={m.key} className="pp-img up">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={m.url} alt="" />
                            <span className="pp-scan" aria-hidden />
                          </div>
                        ))}
                            </>
                          )}
                        />
                      </div>
                      {photoBad && <p role="alert" className="pp-err">{photoBad === "max" ? p.imagesMax : photoBad === "bad" ? p.imagesBad : pictureLimitWords[lang][photoBad]}</p>}
                      {errors.images && <p role="alert" className="pp-err">{errors.images}</p>}
                    </div>

                    {/* What stays visible: the store crops the picture to its shape, so he chooses the part that must always show */}
                    {photos.length > 0 && (
                      <div className="pp-focus">
                        <div className="pp-fhd">
                          <b>{p.focusTitle}</b>
                          <button type="button" className="pp-link" disabled={demoActive()} onClick={() => setFocus({ x: 50, y: 50, zoom: 1 })}>{p.focusCenter}</button>
                        </div>
                        <p className="pp-hint">{p.focusNote}</p>
                        <div className="mt-3">
                          <FocusPicker plain image={cropAt === 0 && photoLive ? photoLive : photos[0]} value={focus} onChange={setFocus} disabled={demoActive()} labels={{ tall: p.shapeTall, square: p.shapeSquare, wide: p.shapeWide, center: p.focusCenter }} />
                        </div>
                      </div>
                    )}
                  </Sec>

                  <Sec k="price" folds={folds} title={<>{p.price}</>}>
                    <div className="pp-3">
                      <div className="pp-f">
                        <Lbl id="p-price" required>{p.price}</Lbl>
                        <span className="pp-suf">
                          <input id="p-price" aria-invalid={!!errors.price} dir="ltr" inputMode="decimal" value={draft.price} onChange={(e) => { set("price", digits(e.target.value)); }} className={`pp-field ${errors.price ? "bad" : ""}`} />
                          <i>{currencyWord(lang)}</i>
                        </span>
                        {errors.price && <p role="alert" className="pp-err">{errors.price}</p>}
                        {/* Zero is allowed, but may be a slip */}
                        {draft.price !== "" && Number(draft.price) === 0 && <p className="pp-note">{p.priceZero}</p>}
                      </div>
                      <div className="pp-f">
                        <Lbl id="p-sale">{p.sale}</Lbl>
                        <span className="pp-suf">
                          <input id="p-sale" aria-invalid={!!errors.sale} dir="ltr" inputMode="decimal" value={draft.sale} onChange={(e) => { set("sale", digits(e.target.value)); }} className={`pp-field ${errors.sale ? "bad" : ""}`} />
                          <i>{currencyWord(lang)}</i>
                        </span>
                        <p className="pp-hint">{p.saleHint}</p>
                        {errors.sale && <p role="alert" className="pp-err">{errors.sale}</p>}
                      </div>
                      <div className="pp-f">
                        <Lbl id="p-cost">{p.cost}</Lbl>
                        <span className="pp-suf">
                          <input id="p-cost" aria-invalid={!!errors.cost} dir="ltr" inputMode="decimal" value={draft.cost} onChange={(e) => { set("cost", digits(e.target.value)); }} className={`pp-field ${errors.cost ? "bad" : ""}`} />
                          <i>{currencyWord(lang)}</i>
                        </span>
                        <p className="pp-hint">{p.costHint}</p>
                        {errors.cost && <p role="alert" className="pp-err">{errors.cost}</p>}
                        {/* a soft warning, it still saves: the cost is more than he sells it for */}
                        {cost !== null && !Number.isNaN(cost) && sellAt !== null && !Number.isNaN(sellAt) && cost > sellAt && <p role="status" className="pp-note">{p.costAbove}</p>}
                      </div>
                      {/* its VAT rate: only for a store registered for sales tax (a tax number in its invoice settings) */}
                      {taxed && (
                        <div className="pp-f">
                          <Lbl id="p-vat">{p.vat}</Lbl>
                          <select id="p-vat" value={draft.vat} onChange={(e) => { vatTouched.current = true; set("vat", e.target.value); }} className="pp-field">
                            <option value="">{p.vatStandard(String(salesTax.standard / 100))}</option>
                            {salesTax.rates.filter((r) => r !== salesTax.standard).map((r) => (
                              <option key={r} value={String(r)}>{`${r / 100}%`}</option>
                            ))}
                            {/* the standard rate chosen by its number (a rate Bastah took off the list never gets here: vatOnOpen) */}
                            {draft.vat !== "" && !salesTax.rates.filter((r) => r !== salesTax.standard).includes(Number(draft.vat)) && <option value={draft.vat}>{`${Number(draft.vat) / 100}%`}</option>}
                          </select>
                          {/* the rate it had is no longer offered: it moved to the standard one, which its orders use */}
                          {vatGone !== null && draft.vat === "" && <p role="status" className="pp-note">{p.vatGone(String(vatGone / 100), String(salesTax.standard / 100))}</p>}
                          <p className="pp-hint">{p.vatHint}</p>
                        </div>
                      )}
                    </div>
                  </Sec>

                  <Sec k="category" folds={folds} title={<>{p.category} <span className="pp-opt">{p.optional}</span></>}>
                    <p className="pp-hint">{p.catHint}</p>
                    <CategoryPicker key={opening} forgetUnsaved lang={lang} value={draft.categories} products={items} words={p} onChange={(v) => set("categories", v)} onTyped={setTypedCat} />
                    <RudeNote lang={lang} text={draft.categories.join(" ")} />
                    <div className="pp-f">
                      <Lbl id="p-brand">{p.brand}</Lbl>
                      <input id="p-brand" value={draft.brand} onChange={(e) => set("brand", e.target.value)} placeholder={p.brandPh} maxLength={PRODUCT_MAX.brand} dir="auto" className="pp-field" />
                      <RudeNote lang={lang} text={draft.brand} />
                    </div>
                    {/* his own code (SKU), and one for each size and colour it has */}
                    <div className="pp-f">
                      <Lbl id="p-sku">{p.sku}</Lbl>
                      <input id="p-sku" dir="ltr" value={draft.sku} onChange={(e) => set("sku", typedSku(e.target.value))} onBlur={() => setDraft((d) => (cleanSku(d.sku) === d.sku ? d : { ...d, sku: cleanSku(d.sku) }))} maxLength={SKU_MAX} autoComplete="off" spellCheck={false} className="pp-field" />
                      <p className="pp-hint">{p.skuHint}</p>
                      {(() => {
                        const variants = [
                          ...(kindHasSizes(draft.kind) ? draft.sizes.map((z) => sizeName(z.name)).filter(Boolean).map((z) => ({ key: sizeSkuKey(z), label: p.skuSize(z) })) : []),
                          ...(coloursFeature && draft.colourOn ? draft.colours.filter((c) => c.ar || c.en).map((c) => ({ key: colourSkuKey(c.id), label: p.skuColour(lang === "ar" ? c.ar || c.en : c.en || c.ar) })) : []),
                        ];
                        return variants.length > 0 && (
                          <details className="mt-2">
                            <summary className="cursor-pointer text-sm font-semibold">{p.skus}</summary>
                            <p className="pp-hint">{p.skusHint}</p>
                            {variants.map((x) => (
                              <label key={x.key} className="mt-2 block text-sm">
                                <span className="mb-1 block">{x.label}</span>
                                <input dir="ltr" value={draft.skus[x.key] ?? ""} onChange={(e) => set("skus", { ...draft.skus, [x.key]: typedSku(e.target.value) })} onBlur={() => setDraft((d) => { const v = d.skus[x.key]; return v === undefined || cleanSku(v) === v ? d : { ...d, skus: { ...d.skus, [x.key]: cleanSku(v) } }; })} maxLength={SKU_MAX} autoComplete="off" spellCheck={false} className="pp-field" />
                              </label>
                            ))}
                          </details>
                        );
                      })()}
                    </div>
                  </Sec>

                  <Sec k="description" folds={folds} title={<>{p.description}</>}>
                    <div className="pp-f">
                      <Lbl id="p-desc">{p.description}</Lbl>
                      <textarea id="p-desc" value={draft.description} onChange={(e) => set("description", e.target.value)} placeholder={p.descriptionPh} rows={4} maxLength={PRODUCT_MAX.description} dir="auto" className="pp-field" />
                      <RudeNote lang={lang} text={draft.description} />
                    </div>
                    {/* a store in both languages: its description in the other one (components/productWords.ts) */}
                    {otherShown("description") && (
                      <div className="pp-f">
                        <Lbl id="p-desc-other" opt={mw.optional}>{mw.boxes.description[otherOf("description")]}</Lbl>
                        <textarea id="p-desc-other" onFocus={() => setOtherPin({ field: "description", lang: otherOf("description") })} onBlur={() => setOtherPin(null)} rows={4} value={draft[wordKey("description", otherOf("description"))]} onChange={(e) => set(wordKey("description", otherOf("description")), e.target.value)} maxLength={PRODUCT_MAX.description} dir={otherOf("description") === "ar" ? "rtl" : "ltr"} lang={otherOf("description")} className="pp-field" />
                        <RudeNote lang={lang} text={draft[wordKey("description", otherOf("description"))]} />
                      </div>
                    )}
                    {unusedNote("description")}
                    <div className="pp-2">
                      <div className="pp-f">
                        <Lbl id="p-notes">{p.notes}</Lbl>
                        <input id="p-notes" value={draft.notes} onChange={(e) => set("notes", e.target.value)} placeholder={p.notesPh} maxLength={PRODUCT_MAX.notes} dir="auto" className="pp-field" />
                        <p className="pp-hint">{p.notesHint}</p>
                        <RudeNote lang={lang} text={draft.notes} />
                        {/* a store in both languages: the short line in the other one */}
                        {otherShown("notes") && (
                          <div className="mt-4">
                            <Lbl id="p-notes-other" opt={mw.optional}>{mw.boxes.notes[otherOf("notes")]}</Lbl>
                            <input id="p-notes-other" onFocus={() => setOtherPin({ field: "notes", lang: otherOf("notes") })} onBlur={() => setOtherPin(null)} value={draft[wordKey("notes", otherOf("notes"))]} onChange={(e) => set(wordKey("notes", otherOf("notes")), e.target.value)} maxLength={PRODUCT_MAX.notes} dir={otherOf("notes") === "ar" ? "rtl" : "ltr"} lang={otherOf("notes")} className="pp-field" />
                            <RudeNote lang={lang} text={draft[wordKey("notes", otherOf("notes"))]} />
                          </div>
                        )}
                        {unusedNote("notes")}
                      </div>
                      <div className="pp-f">
                        <Lbl id="p-badge">{p.badge}</Lbl>
                        <input id="p-badge" value={draft.badge} onChange={(e) => set("badge", e.target.value)} placeholder={p.badgePh} maxLength={PRODUCT_MAX.badge} dir="auto" className="pp-field" />
                        <p className="pp-hint">{p.badgeHint}</p>
                        <RudeNote lang={lang} text={draft.badge} />
                        {/* a store in both languages: the label in the other one; a common one («جديد») is said by itself, as the grey words show */}
                        {otherShown("badge") && (
                          <div className="mt-4">
                            <Lbl id="p-badge-other" opt={mw.optional}>{mw.boxes.badge[otherOf("badge")]}</Lbl>
                            <input id="p-badge-other" onFocus={() => setOtherPin({ field: "badge", lang: otherOf("badge") })} onBlur={() => setOtherPin(null)} value={draft[wordKey("badge", otherOf("badge"))]} onChange={(e) => set(wordKey("badge", otherOf("badge")), e.target.value)} placeholder={knownLabel(draft.badge, otherOf("badge"))} maxLength={PRODUCT_MAX.badge} dir={otherOf("badge") === "ar" ? "rtl" : "ltr"} lang={otherOf("badge")} className="pp-field" />
                            <RudeNote lang={lang} text={draft[wordKey("badge", otherOf("badge"))]} />
                          </div>
                        )}
                        {unusedNote("badge")}
                      </div>
                    </div>
                  </Sec>

                  {/* the store's product card, filled with what he types */}
                  <Sec k="preview" folds={folds} title={<>{p.peekAsk}</>}>
                    <CardPreview lang={lang} values={{ name: draft.name, notes: draft.notes, badge: draft.badge, category: draft.categories[0] ?? cleanLine(typedCat, NEW_CATEGORY_MAX), price: draft.price, sale: draft.sale, photo: cropAt === 0 && photoLive ? photoLive : photos[0], focus, id: typeof editing === "number" ? editing : undefined }} />
                  </Sec>

                  {/* clothing and shoes: each size with its own quantity; the other kinds say why there are no sizes */}
                  <Sec id="p-sizes-card" k="sizes" folds={folds} title={<>{kw.sizes}</>}>
                    {sizedNow ? (
                      /* its own for each opening, like the colours: a size chart still uploading for the product before is dropped */
                      <SizesEditor key={opening} bare lang={lang} kind={draft.kind} sizes={draft.sizes} chart={draft.sizeChart} onChart={(v) => set("sizeChart", v)} onBusy={setChartBusy} error={errors.sizes} inputClass="pp-field" lockedQty={colourCells} lockedNote={coloursHeld ? heldSizesNote : undefined} lockedSizes={coloursHeld} onChange={(sizes) => { setDraft((d) => ({ ...d, sizes, colours: moveCells(d.colours, d.sizes, sizes), skus: moveSizeSkus(d.skus, d.sizes, sizes) })); }} />
                    ) : (
                      <p className="pp-off">{kw.sizesOff(kw.names[draft.kind])}</p>
                    )}
                  </Sec>

                  {/* «ألوان المنتج»: colours inside this one product, each with its swatch, its own pictures if he wants
                      and its own stock (per size for clothing and shoes). Diwan can switch colours off (platform setting
                      product_colours); a code or a service has none */}
                  {coloursFeature && kindShips(draft.kind) && (
                    <Sec id="p-colours-card" k="colours" folds={folds} title={<>{cw.title}</>}>
                      <SwitchRow label={cw.on} hint={cw.onHint} on={draft.colourOn} onChange={(v) => { set("colourOn", v); }} />
                      {draft.colourOn && (
                        <>
                          <SwitchRow label={cw.pics} hint={cw.picsHint} on={draft.colourPics} onChange={(v) => set("colourPics", v)} />
                          <ColoursEditor
                            key={opening}
                            lang={lang}
                            languages={catsLangs}
                            colours={draft.colours}
                            onChange={(v) => { set("colours", v); }}
                            sizes={draft.sizes}
                            sized={sizedNow}
                            unlimited={!sizedNow && draft.unlimited}
                            pics={draft.colourPics}
                            error={errors.colours}
                            addPhoto={async (f) => (f.size <= mostBytes(imageRules.productPhoto) ? onePhoto(f) : null)}
                            onBusy={setColourBusy}
                          />
                        </>
                      )}
                    </Sec>
                  )}

                  <Sec k="visibility" folds={folds} title={<>{p.visibility}</>}>
                    <SwitchRow label={p.hidden} hint={p.hiddenHint} on={draft.hidden} onChange={(v) => set("hidden", v)} />
                    <SwitchRow label={p.featured} hint={p.featuredHint} on={draft.featured} onChange={(v) => set("featured", v)} />
                    <SwitchRow label={p.shipping} hint={p.shippingHint} on={draft.shipping} onChange={(v) => set("shipping", v)} off={kindShips(draft.kind) ? undefined : kw.shipOff(kw.names[draft.kind])} />
                  </Sec>

                  <Sec k="stock" folds={folds} title={<>{p.stock}</>}>
                    {sizedNow ? (
                      /* the total of the sizes, and where each size's quantity is set (its name takes him there) */
                      <div className="pp-off">
                        <b className="block text-[13.5px] font-semibold text-fg">{kw.stockTotal} {p.pieces(sizeTotal)}</b>
                        <span className="mt-0.5 block">
                          {kw.stockBySize.before}
                          <button type="button" onClick={() => { folds.set("sizes", false); setTimeout(() => { document.getElementById("p-sizes-card")?.scrollIntoView({ behavior: "smooth", block: "start" }); document.getElementById("p-sizes")?.focus({ preventScroll: true }); }, 60); }} className="font-semibold text-primary underline underline-offset-2 hover:text-royal">{kw.stockBySize.link}</button>
                          {kw.stockBySize.after}
                        </span>
                      </div>
                    ) : coloursHeld ? (
                      /* colours paused by Diwan: the stock its colours hold (or no limit), shown and not changed here */
                      <div className="pp-off">
                        <b className="block text-[13.5px] font-semibold text-fg">{draft.unlimited ? p.unlimitedShort : <>{kw.stockTotal} {p.pieces(colourSumNow)}</>}</b>
                        <span className="mt-0.5 block">{heldNote}</span>
                      </div>
                    ) : coloursNow && !draft.unlimited ? (
                      /* colours: the total of the colours, set colour by colour, or unlimited stock instead */
                      <div className="pp-off">
                        <b className="block text-[13.5px] font-semibold text-fg">{kw.stockTotal} {p.pieces(colourSumNow)}</b>
                        <span className="mt-0.5 block">{cw.stockNote}</span>
                        <button type="button" onClick={() => set("unlimited", true)} className="mt-1 font-semibold text-primary underline underline-offset-2 hover:text-royal">{cw.unlimitedOff}</button>
                      </div>
                    ) : (
                      <div className="mt-3">
                        {coloursNow && <p className="pp-hint mb-2">{cw.unlimitedNote}</p>}
                        <StockChoice
                          lang={lang}
                          unlimited={draft.unlimited}
                          quantity={draft.quantity}
                          onUnlimited={(v) => { set("unlimited", v); if (!v) requestAnimationFrame(() => document.getElementById("p-qty")?.focus()); }}
                          onQuantity={(v) => { set("quantity", whole(v)); }}
                          inputId="p-qty"
                          inputClass={`pp-field ${errors.quantity ? "bad" : ""}`}
                          error={errors.quantity}
                          required
                          neutral={!kindShips(draft.kind)}
                          unit={p.piece}
                          hint={p.quantityHint}
                        />
                      </div>
                    )}
                  </Sec>

                  {/* the notifications: when he is warned it runs low, and when customers waiting for it are told (Diwan
                      can switch this section off: platform setting product_alerts) */}
                  {alertsOn && (
                    <Sec k="alerts" folds={folds} title={<>{p.alerts}</>}>
                      {/* he may not want notifications for this product at all (owner, 16 Dec 2026) */}
                      <SwitchRow label={p.alertsSwitch} hint={p.alertsSwitchHint} on={draft.alertsOn} onChange={(v) => set("alertsOn", v)} />
                      {draft.alertsOn && (
                      <div className="pp-2">
                        <div>
                          <div className="pp-f">
                            <Lbl id="p-lowat">{p.lowAt}</Lbl>
                            <span className="pp-suf">
                              <input id="p-lowat" dir="ltr" inputMode="numeric" value={draft.lowAt} onChange={(e) => set("lowAt", whole(e.target.value).slice(0, 7))} className="pp-field" />
                              <i>{p.piece}</i>
                            </span>
                            <p className="pp-hint">{p.lowAtHint}</p>
                          </div>
                          <span className="pp-lb">{p.sendBy}</span>
                          <Seg value={draft.lowBy} onChange={(v) => set("lowBy", v)} words={p} label={p.sendBy} />
                        </div>
                        <div>
                          <div className="pp-f">
                            <Lbl id="p-restock">{p.restockMin}</Lbl>
                            <span className="pp-suf">
                              <input id="p-restock" dir="ltr" inputMode="numeric" value={draft.restockMin} onChange={(e) => set("restockMin", whole(e.target.value).slice(0, 7))} className="pp-field" />
                              <i>{p.piece}</i>
                            </span>
                          </div>
                          <span className="pp-lb">{p.sendByCustomers}</span>
                          <Seg value={draft.restockBy} onChange={(v) => set("restockBy", v)} words={p} label={p.sendByCustomers} />
                        </div>
                      </div>
                      )}
                    </Sec>
                  )}

                  {/* the floating footer: always says what * means; the Lavender dot on Save while there are unsaved changes */}
                  <div className={`pp-foot ${dirty ? "dirty" : ""}`}>
                    <span className="pp-reqn">{p.requiredNote}</span>
                    <span className="pp-sp" />
                    {typeof editing === "number" && (
                      <button type="button" onClick={() => askTrash([editing])} title={p.delete} aria-label={p.delete} className="pp-ib pp-danger">
                        <Ico {...IC.trash} />
                      </button>
                    )}
                    <button type="button" onClick={cancel} className="pp-btn pp-btn--ghost">{p.cancel}</button>
                    {/* PARITY: use the shared ink button */}
                    <StatefulButton type="submit" state={saving.state} aria-busy={saving.state === "loading"} className="pp-btn pp-btn--ink pp-save">{p.save}</StatefulButton>
                  </div>
                </form>
              </>
            )}
          </section>
        </div>
        )}
        {catsOpen && <ProductCategories lang={lang} languages={catsLangs} products={items} state={catSaving.state} refused={catSaving.refused} asking={!!ask} onClose={() => setCatsOpen(false)} onSave={saveCategories} />}
      </main>

      {/* the box that asks first: fades and scales in (the mock-up's own, never the browser's window) */}
      {askShown && (
        <div className={`pp-ov ${askOn ? "on" : ""}`} onMouseDown={(e) => e.target === e.currentTarget && setAsk(null)}>
          <div role="alertdialog" aria-modal="true" aria-labelledby="pp-ask" aria-describedby={askShown.note ? "pp-ask-note" : undefined} className="pp-askb">
            <p id="pp-ask">{askShown.msg}</p>
            {askShown.note && <p id="pp-ask-note" className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm font-semibold leading-relaxed text-amber-800">{askShown.note}</p>}
            <div className="pp-acts">
              <button type="button" onClick={() => setAsk(null)} className="pp-btn pp-btn--ghost">{p.cancel}</button>
              <button
                ref={askYes}
                type="button"
                onClick={() => {
                  const then = askShown.then;
                  setAsk(null);
                  then();
                }}
                className={`pp-btn ${askShown.danger ? "pp-dbtn" : "pp-btn--ink"}`}
              >
                {askShown.yes}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* the «قصّ الصورة» pop-up: any picture, the main one too */}
      {cropShown !== null && photos[cropShown] && (
        <div className={`pp-ov ${cropOn ? "on" : ""}`} onMouseDown={(e) => e.target === e.currentTarget && closeCrop()}>
          <div role="dialog" aria-modal="true" aria-labelledby="pp-crop" className="pp-cropb">
            <div className="pp-crh">
              <b id="pp-crop">{p.cropBtn}</b>
              <button type="button" onClick={closeCrop} aria-label={p.cancel} className="pp-ib"><XIcon /></button>
            </div>
            <ImageCropper
              key={photos[cropShown]}
              popup
              lang={lang}
              src={photos[cropShown]}
              shapes={["tall", "square", "wide", "original"]}
              start="square"
              out={900}
              type="image/jpeg"
              onLive={setPhotoLive}
              onCancel={closeCrop}
              onDone={(url) => {
                const at = cropShown;
                const was = photos[at];
                setPhotos((cur) => cur.map((x, j) => (j === at ? url : x)));
                setPhotoBad(false);
                closeCrop();
                setCutBusy((n) => n + 1);
                void keepNewPicture(url, "product")
                  .then((r) => {
                    /* no room for the cut one: the photo goes back to how it was */
                    const kept = "url" in r ? r.url : was;
                    if ("problem" in r) setPhotoBad(r.problem);
                    else if (kept !== url) cutKeptAs(url, kept);
                    if (kept !== url) setPhotos((cur) => cur.map((x) => (x === url ? kept : x)));
                  })
                  .finally(() => setCutBusy((n) => n - 1));
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
