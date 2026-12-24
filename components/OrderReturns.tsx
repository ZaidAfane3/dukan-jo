"use client";

/* «طلبات الإرجاع» (/orders/returns): the products customers want to send back (owner, 22 Dec 2026). Cards with the
   products' pictures and a four-step track; a card opens its panel, where the merchant accepts or refuses, marks
   «وصلني المنتج» with what goes back into his stock, then «أعدت المبلغ» with how much and how. The settings (whether
   customers may ask, for how many days, what can't be returned) open from the top. Every rule is checked again on the
   server (server/returns.ts), which also moves the stock and the money, each once.
   In the tour the requests are samples kept in this tab's storage (tourReturnsKept.ts). */

import Link from "next/link";
import { merchantCall } from "./merchantApi";
import { useEffect, useMemo, useRef, useState } from "react";
import { brandName } from "./content";
import { DashboardBar } from "./DashboardBar";
import { DashModal } from "./DashModal";
import { EmptyState } from "./dash/EmptyState";
import { Select } from "./dash/Select";
import { Switch } from "./dash/Switch";
import { demoActive } from "./demoSandbox";
import { readTourReturns, saveTourReturns } from "./tourReturnsKept";
import { plainAmount } from "./digits";
import { searchMatches } from "./foldText";
import { dateText } from "./jordanTime";
import { jodText, currencyWord, MERCHANT_MONEY } from "./moneyText";
import { serverMode } from "./notifications";
import { Drawer, Money, PayMark, phoneShown, Toasts, TwoTone, useToasts, xIcon, IC, type Row } from "./OrderBoard";
import { useOrderFilter } from "./OrderFilter";
import { ordersCopy } from "./ordersContent";
import { usePageTitle } from "./pageTitle";
import { usePrefs } from "./Prefs";
import { orderMatches, typedMoney } from "./records";
import { RET_ICON } from "./returnIcons";
import { RETURN_EXCEPT_MAX, RETURN_NOTE_MAX, RETURN_REASONS, RETURN_STATES, type ReturnPay, type ReturnState, type StoreReturns } from "./returnRules";
import { daysWords, RETURN_REASON_WORDS, RETURN_STATE_WORDS, returnsCopy } from "./returnsContent";
import { visibleLength } from "./safe";
import { colourName } from "./safeOrder";
import type { Kinds } from "./store/kinds";
import { useKind } from "./store/memory";
import { Skeleton } from "./Skeleton";
import { useLeaveGuard } from "./leaveGuard";
import { StatefulButton } from "./StatefulButton";
import { useSaid, useSending } from "./useSending";
import { useSaveHold } from "./saveHold";
import { whyRefused } from "./whyRefused";
import { PIC_SIZES } from "./picture";
import { noPhotoHue, ProductPhoto } from "./storefront/NoPhoto";
import { returnSettingsNow } from "./storeReturnsNow";
import { changedOutside, reload as reloadKinds } from "./store/memory";
import { tourReturnStep } from "./tourReturns";
import type { MerchantReturn } from "@/server/returns";
import "./orders.css";

type Lang = "ar" | "en";
type Settings = StoreReturns & { on: boolean };
type Copy = (typeof returnsCopy)["en"];
type Card = Row & { ret: MerchantReturn };

/* how far along its four steps a request is (a refused or closed one stops where it was) */
const STEP_AT: Record<ReturnState, number> = { requested: 0, accepted: 1, received: 2, refunded: 3, refused: 0, closed: 0 };
const cardOf = (r: MerchantReturn): Card =>
  ({ id: r.number, customer: r.customer, phone: r.phone, city: r.city, pay: r.paid, status: "delivered", channel: r.source === "store" ? 1 : 0, created: r.created, total: r.amount ?? r.offer, items: r.lines.map((l) => ({ name: l.name, qty: l.q, price: l.price, image: l.image, id: l.id })), ret: r }) as unknown as Card;
const jod = (n: number, lang: Lang) => jodText(n, lang, MERCHANT_MONEY);

export function RetPill({ state, lang }: { state: ReturnState; lang: Lang }) {
  return <span className={`ob-pill ret-pill ret-${state}`}>{RETURN_STATE_WORDS[state][lang]}</span>;
}

/* the four steps as one line of dots, filled to where it is */
function Track({ r, c }: { r: MerchantReturn; c: Copy }) {
  const at = STEP_AT[r.status];
  const off = r.status === "refused" || r.status === "closed";
  return (
    <span className={`ret-track${off ? " off" : ""}`} role="img" aria-label={c.steps[at]}>
      {c.steps.map((_, i) => <i key={i} className={i <= at ? "on" : ""} style={{ animationDelay: `${i * 90}ms` }} />)}
    </span>
  );
}

export function OrderReturns() {
  const { lang } = usePrefs();
  const c = returnsCopy[lang];
  const o = ordersCopy[lang];
  usePageTitle(`${brandName(lang)} | ${c.title}`);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [list, setList] = useState<MerchantReturn[]>([]);
  const [total, setTotal] = useState(0);
  /* the page after the ones loaded (null: every request is here), and how its fetch goes */
  const [next, setNext] = useState<string | null>(null);
  const [more, setMore] = useState<"idle" | "busy" | "failed">("idle");
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [setting, setSetting] = useState(false);
  const [toasts, toast] = useToasts();

  const load = async () => {
    if (demoActive() || !serverMode()) {
      const t = demoActive() ? readTourReturns() : null;
      setSettings(t?.settings ?? { on: true, ask: true, days: 7, except: [], digital: false });
      setList(t?.list ?? []);
      setTotal(t?.list.length ?? 0);
      return setState("ready");
    }
    const r = await fetch("/api/returns", { credentials: "same-origin", cache: "no-store" }).catch(() => null);
    const j = r?.ok ? ((await r.json().catch(() => null)) as { settings?: Settings; list?: MerchantReturn[]; total?: number; next?: string | null } | null) : null;
    if (!j?.settings || !Array.isArray(j.list)) return setState((s) => (s === "ready" ? s : "failed"));
    setSettings(j.settings);
    setList(j.list);
    setTotal(j.total ?? j.list.length);
    setNext(j.next ?? null);
    setMore("idle");
    setState("ready");
  };
  const loadMore = async () => {
    if (!next || more === "busy") return;
    setMore("busy");
    const r = await fetch(`/api/returns?before=${encodeURIComponent(next)}`, { credentials: "same-origin", cache: "no-store" }).catch(() => null);
    const j = r?.ok ? ((await r.json().catch(() => null)) as { list?: MerchantReturn[]; next?: string | null } | null) : null;
    const got = j?.list;
    if (!Array.isArray(got)) return setMore("failed");
    /* one finished since the first page can come again: shown once */
    setList((l) => [...l, ...got.filter((x) => !l.some((y) => y.id === x.id))]);
    setNext(j?.next ?? null);
    setMore("idle");
  };
  useEffect(() => void load(), []);

  const cards = useMemo(() => list.map(cardOf), [list]);
  const used = new Set(list.map((r) => r.reason));
  const states = new Set(list.map((r) => r.status));
  const filter = useOrderFilter(lang, cards, {
    sets: [
      { key: "state", title: c.state, choices: RETURN_STATES.filter((s) => states.has(s)).map((s) => [s, RETURN_STATE_WORDS[s][lang]]), of: (x) => (x as Card).ret.status },
      { key: "reason", title: c.reason, choices: RETURN_REASONS.filter((s) => used.has(s)).map((s) => [s, RETURN_REASON_WORDS[s][lang]]), of: (x) => (x as Card).ret.reason },
    ],
  });
  const text = q.trim();
  const shown = cards.filter((x) => filter.match(x) && (orderMatches(x, text) || searchMatches((x.items ?? []).map((i) => i.name), text)));
  /* a search or the filter looks in every request: the pages not loaded yet are brought one after another */
  const looking = !!text || filter.n > 0;
  useEffect(() => {
    if (looking && next && more === "idle") void loadMore();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [looking, next, more]);
  const current = list.find((r) => r.id === open) ?? null;
  const put = (r: MerchantReturn) => setList((l) => l.map((x) => (x.id === r.id ? r : x)));
  const when = (t: number) => dateText(t, lang, "dayMonthShort");

  return (
    <div className="dash min-h-screen bg-page">
      <DashboardBar active="orders" subtabs={[...o.tabs, c.title]} subHrefs={["/orders", "/orders/invoices", null]} activeSub={2} />
      <main data-lang-fade className="ob mx-auto max-w-[1720px] px-5 py-8 md:px-10">
        <span className="ob-eyebrow ob-reveal">
          <TwoTone {...IC.orders} size={15} />
          {c.eyebrow}
        </span>
        <div className="ob-head ob-reveal">
          <div>
            <h1 className="flex items-center gap-3">
              <TwoTone {...RET_ICON} size={38} className="ob-archopen" />
              {c.title}
            </h1>
            <p>{c.sub}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {settings?.on && (
              <button type="button" className="ob-btn ob-btn--ghost" aria-haspopup="dialog" onClick={() => setSetting(true)}>
                {c.settings}
              </button>
            )}
            <Link href="/orders" className="inline-flex items-center gap-2 px-4 py-2 text-sm font-bold transition hover:opacity-70">
              <span aria-hidden>{lang === "ar" ? "→" : "←"}</span> {c.back}
            </Link>
          </div>
        </div>

        <div className="ob-reveal">
          {state === "loading" ? (
            <div className="ob-archgrid ret-grid">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[196px] w-full !rounded-[18px]" />)}</div>
          ) : state === "failed" ? (
            <p role="alert" className="text-sm text-rose-600">
              {c.failed}{" "}
              <button type="button" className="font-semibold underline" onClick={() => { setState("loading"); void load(); }}>{c.retry}</button>
            </p>
          ) : !settings?.on && !list.length ? (
            <EmptyState icon={<TwoTone {...RET_ICON} size={48} />} title={c.offTitle} hint={c.off} />
          ) : !list.length ? (
            <EmptyState icon={<TwoTone {...RET_ICON} size={48} />} title={c.emptyTitle} hint={settings?.ask ? c.empty : c.emptyOff} />
          ) : (
            <>
              {!settings?.on && <p className="mb-4 text-sm text-[var(--o-muted)]">{c.offFinish}</p>}
              <div className="flex flex-wrap items-center gap-2.5">
                <input className="ob-field ob-archq min-w-0 flex-1" type="search" placeholder={c.search} aria-label={c.search} value={q} onChange={(e) => setQ(e.target.value)} />
                {filter.button}
              </div>
              {shown.length ? (
                <div className="ob-archgrid ret-grid">
                  {shown.map((x) => (
                    <button key={x.ret.id} type="button" className={`ob-card ret-card ret-${x.ret.status}`} onClick={() => setOpen(x.ret.id)}>
                      <span className="row1">
                        <span><bdi dir="ltr">#{x.id}</bdi> · {when(x.created)}</span>
                        <RetPill state={x.ret.status} lang={lang} />
                      </span>
                      <span className="who">
                        <span className="min-w-0 flex-1">
                          <b className="nm"><bdi className="cut-end">{x.customer}</bdi></b>
                          <small>{RETURN_REASON_WORDS[x.ret.reason][lang]}</small>
                        </span>
                        <span className="pics" aria-hidden>
                          {(x.items ?? []).slice(0, 3).map((it, k) => <ProductPhoto key={k} src={it.image} hue={noPhotoHue(it.id)} className="h-14 w-14 rounded-[14px]" sizes={PIC_SIZES.thumb} />)}
                        </span>
                      </span>
                      <Track r={x.ret} c={c} />
                      <span className="row2">
                        <small dir="auto" className="truncate">{x.ret.lines.map((l) => `${l.name} ×${l.q}`).join(lang === "ar" ? "، " : ", ")}</small>
                        <Money n={x.total} lang={lang} />
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <EmptyState compact live icon={<TwoTone {...RET_ICON} size={32} />} hint={c.noResults} className="mt-3" />
              )}
              {next && (
                <div className="mt-4 flex flex-col items-center gap-2 text-sm">
                  <p className="text-xs text-muted">{c.oldest(list.length, total)}</p>
                  <button type="button" onClick={() => void loadMore()} disabled={more === "busy"} className="ob-btn ob-btn--ghost ob-btn--sm">
                    {more === "busy" ? o.loadingMore : o.loadMore}
                  </button>
                  {more === "failed" && <p role="alert" className="text-xs text-rose-600">{o.moreFailed}</p>}
                </div>
              )}
            </>
          )}
        </div>
      </main>
      {filter.pop}
      {current && <ReturnPanel key={current.id} r={current} lang={lang} onClose={() => setOpen(null)} onChange={put} reload={load} toast={toast} />}
      {setting && settings && <ReturnSettings lang={lang} settings={settings} onSaved={setSettings} onClose={() => setSetting(false)} />}
      <Toasts list={toasts} />
    </div>
  );
}

/* ---------------- one request ---------------- */

export type StepBody = { step: "accept" } | { step: "refuse"; reason: string } | { step: "receive"; stock: boolean[] } | { step: "refund"; amount: number; pay: ReturnPay };
export type StepAnswer = { result?: string; ret?: MerchantReturn; full?: boolean; notBack?: { name: string; qty: number; size?: string }[] };

function ReturnPanel({ r, lang, onClose, onChange, reload, toast }: { r: MerchantReturn; lang: Lang; onClose: () => void; onChange: (r: MerchantReturn) => void; reload: () => Promise<void>; toast: (title: string, sub?: string, warn?: boolean) => void }) {
  const c = returnsCopy[lang];
  const save = useSending();
  const no = useSending();
  const [refusing, setRefusing] = useState(false);
  const [why, setWhy] = useState("");
  /* every returned piece goes back into the stock (owner, 23 Dec 2026), unless he switches one off */
  const [stock, setStock] = useState<boolean[]>(() => r.lines.map(() => true));
  const [amount, setAmount] = useState(() => String(r.offer));
  const [pay, setPay] = useState<ReturnPay>(r.paid === "cliq" ? "cliq" : "cash");
  const [error, setError] = useSaid([why, stock, amount, pay]);
  /* a step whose answer was lost: one done meanwhile is this panel's own */
  const lost = useRef(false);
  /* the amount as it was offered to him: only one he changed is his typing */
  const offered = useRef(amount);
  const typed = r.status === "received" ? amount !== offered.current : r.status === "accepted" && stock.some((x) => !x);
  const done = save.saved || no.saved;
  /* on its way, or done and about to move on: nothing changes, or it would be lost */
  const held = save.busy || no.busy;
  const hold = useSaveHold(held);
  const leave = useLeaveGuard(r.status !== "refused" && r.status !== "closed" && !done && (why.trim() !== "" || typed), save.state === "loading" || no.state === "loading");
  const close = () => leave(onClose);
  const at = STEP_AT[r.status];
  /* why a step failed: over its buttons, which stay in view (on a phone the end of the panel's body does not) */
  const steps = refusing || r.status === "requested" || r.status === "accepted" || r.status === "received";
  const said = error ? <p role="alert" className="w-full text-sm text-rose-600">{error}</p> : null;
  const ended = r.status === "refused" || r.status === "closed";
  const date = (t?: number) => (t ? dateText(t, lang, "dayMonthTime") : "");
  const times = [r.created, r.answered, r.received, r.refunded];

  const send = async (b: StepBody, by: ReturnType<typeof useSending>, done: (j: StepAnswer) => void) => {
    if (held) return;
    setError("");
    const res = await by.send(
      async () => (demoActive() ? { status: 200, data: tourReturnStep(r, b) } : merchantCall(`/api/returns/${r.id}`, "POST", b)),
      (x) => x?.status === 200 && !!x.data.ret,
    );
    /* the order is changed with its return: its page has it as it is now, also when the answer was lost on the way */
    if (demoActive()) void reloadKinds(["orders", "products", "discounts"]);
    else if (b.step === "refund" && r.source === "hand") changedOutside(["orders"]);
    if (res === undefined) return;
    const j = (res?.data as StepAnswer | undefined) ?? null;
    if (res?.status === 200 && j?.ret) {
      lost.current = false;
      const next = j.ret;
      by.afterSaved(() => {
        by.reset();
        setRefusing(false);
        onChange(next);
        offered.current = String(next.offer);
        setAmount(offered.current);
      });
      return done(j);
    }
    const x = j?.result;
    /* its own first try did it: the panel shows it as it is now, with no word about a change made elsewhere */
    const own = lost.current && x === "changed";
    lost.current = !res || res.status >= 500;
    if (!own) setError(x === "unpaid" ? c.unpaid : x === "not-delivered" ? c.notDelivered : x === "amount" ? c.amountMost(jod(r.most, lang)) : x === "changed" ? c.changed : whyRefused(lang, res) || c.saveFailed);
    if (x === "changed" || x === "none") void reload();
  };
  const money = (() => {
    const t = plainAmount(amount);
    return /^\d{1,7}(\.\d{1,3})?$/.test(t) ? Number(t) : null;
  })();
  const names = (list: { name: string; qty: number; size?: string }[]) => list.map((x) => `${x.name}${x.size ? ` (${x.size})` : ""} ×${x.qty}`).join(lang === "ar" ? "، " : ", ");

  return (
    <Drawer label={`${c.title} #${r.number}`} onClose={close}>
      <header>
        <span className="ob-av" aria-hidden>#</span>
        <div>
          <b>{c.order} <bdi dir="ltr">#{r.number}</bdi></b>
          <div className="text-xs text-[var(--o-muted)]">{date(r.created)}</div>
        </div>
        <span className="flex-1" />
        <RetPill state={r.status} lang={lang} />
        <button type="button" className="ob-x" onClick={close} aria-label={c.close} data-autofocus>{xIcon}</button>
      </header>
      <div ref={hold} className="body">
        {/* why, first: in the customer's own choice and words */}
        <div className="ob-soft flex items-center gap-3 p-3.5">
          <span className="ob-me" aria-hidden>{[...r.customer.trim()][0] ?? "؟"}</span>
          <div className="min-w-0 flex-1">
            <b className="block truncate"><bdi className="cut-end">{r.customer}</bdi></b>
            {r.phone && <bdi dir="ltr" className="cut-end text-[12.5px] text-[var(--o-muted)]">{phoneShown(r.phone)}</bdi>}
          </div>
          <span className="ret-why">{RETURN_REASON_WORDS[r.reason][lang]}</span>
        </div>
        {r.note && (
          <blockquote className="ret-note">
            <small>{r.by === "merchant" ? c.noteYours : c.note}</small>
            <p dir="auto">{r.note}</p>
          </blockquote>
        )}
        {r.photos.length > 0 && (
          <>
            <h3 className="ob-h3">{c.photos}</h3>
            <div className="ret-photos">
              {r.photos.map((p, i) => {
                const src = p.startsWith("/") ? p : `/api/returns/photos/${p}`;
                return (
                  <a key={p} href={src} target="_blank" rel="noopener noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element -- a private photo behind the merchant's session, never through the image optimizer */}
                    <img src={src} alt={c.photo(i + 1)} />
                  </a>
                );
              })}
            </div>
          </>
        )}

        <h3 className="ob-h3">{r.status === "accepted" ? c.stockQ : c.products}</h3>
        <ul className="grid gap-2">
          {r.lines.map((l, k) => (
            <li key={l.i} className="ret-line">
              <ProductPhoto src={l.image} hue={noPhotoHue(l.id)} className="h-14 w-14 shrink-0 rounded-[14px]" sizes={PIC_SIZES.thumb} />
              <span className="min-w-0 flex-1">
                <b className="block truncate"><bdi className="cut-end">{l.name}</bdi></b>
                <small>{[l.size, l.colour && colourName(l.colour, lang), c.of(l.q, l.qty)].filter(Boolean).join(" · ")}</small>
                {l.stock !== undefined && r.stock && <small className={l.stock ? "text-success" : ""}>{l.stock ? c.stockOn : c.stockOff}</small>}
              </span>
              {r.status === "accepted" && r.stock ? (
                <Switch checked={stock[k]} onCheckedChange={(v) => setStock((s) => s.map((x, i) => (i === k ? v : x)))} aria-label={`${c.stockOn}: ${l.name}`} />
              ) : null}
            </li>
          ))}
        </ul>
        {r.status === "accepted" && <p className="mt-2 text-xs text-[var(--o-muted)]">{r.unpaid ? c.unpaid : r.stock ? c.stockHint : c.stockHand}</p>}

        {r.status === "received" && (
          <section className="ret-money">
            <h3>{c.money}</h3>
            <p>{c.moneyHint}</p>
            <label htmlFor="ret-amount">{c.amount}</label>
            <span className="ret-amount">
              <input id="ret-amount" dir="ltr" inputMode="decimal" className="ob-field" value={amount} aria-invalid={money === null || money > r.most} aria-describedby="ret-amount-h" onChange={(e) => setAmount(typedMoney(e.target.value))} />
              <span>{currencyWord(lang)}</span>
            </span>
            <small id="ret-amount-h">{money === null ? c.amountBad : money > r.most ? c.amountMost(jod(r.most, lang)) : c.amountHint(jod(r.offer, lang))}</small>
            <span id="ret-how" className="lb">{c.how}</span>
            <div role="radiogroup" aria-labelledby="ret-how" className="ret-pays">
              {(["cliq", "cash"] as const).map((p) => (
                <button key={p} type="button" role="radio" aria-checked={pay === p} aria-label={c[p]} onClick={() => setPay(p)}>
                  <PayMark pay={p} lang={lang} cashWords={c.cash} />
                </button>
              ))}
            </div>
          </section>
        )}
        {r.status === "refunded" && (
          <div className="ret-done">
            <span>{c.returnedMoney}</span>
            <Money n={r.amount ?? 0} lang={lang} />
            {r.pay && <PayMark pay={r.pay} lang={lang} cashWords={c.cash} />}
          </div>
        )}
        {r.refuse && (
          <blockquote className="ret-note">
            <small>{c.refusedWhy}</small>
            <p dir="auto">{r.refuse}</p>
          </blockquote>
        )}

        {!ended && (
          <ul className="ob-timeline !mt-6">
            {c.steps.map((s, i) => (
              <li key={s} className={i <= at ? "done" : ""}>
                <span className="dot" aria-hidden>{i <= at ? "✓" : ""}</span>
                <div>
                  <b className="text-[13px] font-semibold">{i === 0 && r.by === "merchant" ? c.stepsMerchant : s}</b>
                  <div className="text-xs text-[var(--o-muted)]">{date(times[i])}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
        <Link href={`/orders?open=${r.number}`} className="mt-4 inline-block text-sm font-semibold text-primary underline">{c.openOrder}</Link>
        {!steps && said}
      </div>
      {refusing ? (
        <footer className="!block">
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">{r.source === "hand" ? c.refuseWhyHand : c.refuseWhy}</span>
            <textarea autoFocus dir="auto" className="ob-field ret-area" rows={2} maxLength={RETURN_NOTE_MAX} placeholder={c.refuseHint} value={why} readOnly={held} onChange={(e) => setWhy(e.target.value)} />
          </label>
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            {said}
            <button type="button" className="ob-btn ob-btn--ghost" disabled={held} onClick={() => setRefusing(false)}>{c.cancel}</button>
            <StatefulButton
              type="button" className="ob-btn ob-btn--ink" state={no.state} loadingText={c.refusing} successText={c.refused} disabled={visibleLength(why) < 2}
              onClick={() => void send({ step: "refuse", reason: why }, no, () => toast(c.refused, r.mail ? c.told : c.toldNot))}
            >
              {c.refuseTitle}
            </StatefulButton>
          </div>
        </footer>
      ) : (
        steps && (
          <footer>
            {said}
            {r.status !== "received" && <button type="button" className="ob-btn ob-btn--ghost" disabled={held} onClick={() => setRefusing(true)}>{c.refuse}</button>}
            {r.status === "requested" && (
              <StatefulButton type="button" className="ob-btn ob-btn--ink" state={save.state} loadingText={c.accepting} successText={c.accepted} onClick={() => void send({ step: "accept" }, save, () => toast(c.accepted, r.mail ? c.told : c.toldNot))}>
                {c.accept}
              </StatefulButton>
            )}
            {r.status === "accepted" && (
              <StatefulButton
                type="button" className="ob-btn ob-btn--ink" state={save.state} loadingText={c.receiving} successText={c.receivedDone} disabled={r.unpaid}
                onClick={() => void send({ step: "receive", stock }, save, (j) => (j.notBack?.length ? toast(c.receivedDone, c.notBack(names(j.notBack)), true) : toast(c.receivedDone)))}
              >
                {c.received}
              </StatefulButton>
            )}
            {r.status === "received" && (
              <StatefulButton
                type="button" className="ob-btn ob-btn--ink" state={save.state} loadingText={c.giving} successText={c.gaveDone} disabled={money === null || money > r.most}
                onClick={() =>
                  money !== null &&
                  void send({ step: "refund", amount: money, pay }, save, (j) => {
                    toast(c.gaveDone, j.full ? c.gaveFull : demoActive() ? undefined : c.gavePart);
                  })
                }
              >
                {c.gave}
              </StatefulButton>
            )}
          </footer>
        )
      )}
    </Drawer>
  );
}

/* ---------------- the settings ---------------- */

type Product = { id: number; name: string; names: string[]; image?: string };
/* his products (the same list the Products page shows) */
const productsOf = (list: Kinds["products"]): Product[] =>
  list.flatMap((p) => (p.deletedAt ? [] : [{ id: p.id, name: p.name, names: [p.name, p.nameAr, p.nameEn].filter((x): x is string => typeof x === "string"), ...(p.images?.[0] ? { image: p.images[0] } : {}) }]));
const DAY_CHOICES = [1, 3, 5, 7, 10, 14, 30, 60];

function ReturnSettings({ lang, settings, onSaved, onClose }: { lang: Lang; settings: Settings; onSaved: (s: Settings) => void; onClose: () => void }) {
  const c = returnsCopy[lang];
  const [s, setS] = useState<StoreReturns>({ ask: settings.ask, days: settings.days, except: settings.except, digital: settings.digital });
  const his = useKind("products").shown;
  const products = useMemo(() => productsOf(his), [his]);
  const [q, setQ] = useState("");
  const [error, setError] = useSaid(s);
  const save = useSending();
  const days = Array.from(new Set([...DAY_CHOICES, s.days])).sort((a, b) => a - b);
  const out = new Set(s.except);
  /* the ones left out first, then the rest as he has them */
  const [first] = useState(() => new Set(settings.except));
  const shown = products.filter((p) => searchMatches(p.names, q)).sort((a, b) => Number(first.has(b.id)) - Number(first.has(a.id)));
  const toggle = (id: number) => setS((x) => ({ ...x, except: x.except.includes(id) ? x.except.filter((n) => n !== id) : [...x.except, id] }));
  const send = async () => {
    if (save.busy) return;
    if (s.except.length > RETURN_EXCEPT_MAX) return setError(c.exceptMax(RETURN_EXCEPT_MAX));
    setError("");
    const r = await save.send(
      async () => {
        if (!demoActive()) return merchantCall("/api/returns", "PUT", s);
        const settings: Settings = { ...s, on: true };
        saveTourReturns({ ...readTourReturns(), settings });
        return { status: 200, data: { settings } };
      },
      (x) => x?.status === 200 && !!x.data.settings,
    );
    if (r === undefined) return;
    const next = r?.status === 200 ? ((r.data.settings as Settings | undefined) ?? null) : null;
    if (!next) return setError(whyRefused(lang, r) || c.saveFailed);
    returnSettingsNow(next);
    onSaved(next);
    save.afterSaved(onClose);
  };
  const row = "flex items-center justify-between gap-4";
  const sending = save.state === "loading";
  const key = (x: StoreReturns) => JSON.stringify([x.ask, x.days, x.digital, [...x.except].sort((a, b) => a - b)]);
  const leave = useLeaveGuard(!save.saved && key(s) !== key(settings), sending);
  const close = () => leave(onClose);
  return (
    <div className="ob">
      <DashModal
        title={c.settings} labelId="ret-set-t" closeLabel={c.close} onClose={close} locked={sending}
        footer={
          <>
            <StatefulButton type="button" className="ob-btn ob-btn--ink" state={save.state} onClick={() => void send()}>{c.save}</StatefulButton>
            <button type="button" className="ob-btn ob-btn--ghost" disabled={sending} onClick={close}>{c.cancel}</button>
            {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
          </>
        }
      >
        <div ref={save.hold} className="grid gap-5">
          <div className={row}>
            <span><b id="ret-ask" className="block text-sm">{c.ask}</b><small className="text-xs text-muted">{c.askHint}</small></span>
            <Switch checked={s.ask} onCheckedChange={(ask) => setS({ ...s, ask })} aria-labelledby="ret-ask" />
          </div>
          <div className={row}>
            <span><b id="ret-days" className="block text-sm">{c.days}</b><small className="text-xs text-muted">{c.daysHint}</small></span>
            <Select className="w-[200px] shrink-0" value={String(s.days)} disabled={!s.ask} onChange={(v) => setS({ ...s, days: Number(v) })} aria-labelledby="ret-days" options={days.map((d) => ({ value: String(d), label: daysWords(d, lang) }))} />
          </div>
          <div className={row}>
            <b id="ret-digital" className="text-sm">{c.digital}</b>
            <Switch checked={s.digital} onCheckedChange={(digital) => setS({ ...s, digital })} aria-labelledby="ret-digital" />
          </div>
          {products.length > 0 && (
            <section>
              <b className="block text-sm">{c.except}</b>
              <small className="text-xs text-muted">{out.size ? c.exceptSome(out.size) : c.exceptNone}</small>
              <input type="search" className="ob-field mt-2" placeholder={c.exceptSearch} aria-label={c.exceptSearch} value={q} onChange={(e) => setQ(e.target.value)} />
              <div className="ret-except">
                {shown.slice(0, 60).map((p) => (
                  <button key={p.id} type="button" aria-pressed={out.has(p.id)} onClick={() => toggle(p.id)}>
                    <ProductPhoto src={p.image} hue={noPhotoHue(p.id)} className="h-14 w-14 rounded-[14px]" sizes={PIC_SIZES.thumb} />
                    <span dir="auto">{p.name}</span>
                  </button>
                ))}
              </div>
            </section>
          )}
          <p className="ob-soft p-3.5 text-[13px]">
            {c.policy} <Link href="/pages" className="font-semibold text-primary underline">{c.policyLink}</Link>
          </p>
        </div>
      </DashModal>
    </div>
  );
}
