"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { campaignLang, EVERYONE, UNSUB_REASONS } from "./campaignRules";
import { brandName, type Lang } from "./content";
import { countNum } from "./arCount";
import { DashboardBar } from "./DashboardBar";
import { DashModal as Modal } from "./DashModal";
import { demoActive, demoOff, demoOffText } from "./demoSandbox";
import { onServer } from "./merchantApi";
import { usePageTitle } from "./pageTitle";
import { usePrefs } from "./Prefs";
import { whyRefused } from "./whyRefused";
import { CAMPAIGN_LIMIT_DEFAULTS } from "./diwan/platformSettings";
import { EmptyState } from "./dash/EmptyState";
import { PLANS_DEFAULT } from "./plans";
import { usePlan } from "./planClient";
import { PlanLock } from "./PlanLock";
import { InfoNote, marketingNotes } from "./dash/InfoNote";
import { accent } from "./headAccent";
import { calm, usePlay } from "./playOnce";
import { cmFunnelPath, sharePct } from "./campaignFunnel";
import "./campaignsList.css";
import { copy, type Copy, type Status } from "./campaignsWords";
import { btn, call, dateOf, type Full, type Info, type Row, type Stats, whyOf } from "./campaignParts";
import { CampaignForm } from "./CampaignForm";

/* Marketing > Campaigns: the merchant writes one message and Bastah sends it to his own store's customers
   (server/campaigns.ts; GET/POST /api/campaigns, /api/campaigns/<id>, .../send, /api/campaigns/test,
   /api/campaigns/audience). His numbers on top, every campaign in a list (newest first; one that is sending shows its
   progress, read again every few seconds), and one form for a new campaign or a draft: by email (subject, heading,
   message, an optional button to a page of his store) or by SMS / WhatsApp (written and saved only: no provider yet),
   the extra filters for who gets it, and how many customers that is now, counted by the server as he changes them.
   "Send now" saves the draft, asks once with the number, and starts it. In the tour (or signed out) the page shows
   sample campaigns and nothing can be saved or sent. */

const infoOf = (d: Record<string, any>): Info => ({
  stats: d.stats,
  gapDays: Number(d.gapDays) || 1,
  nextAt: typeof d.nextAt === "string" ? d.nextAt : null,
  emailOn: !!d.emailOn,
  mobileOn: !!d.mobileOn,
  tracking: d.tracking === true,
  slug: String(d.slug ?? ""),
  month: d.month && typeof d.month === "object" ? { limit: Number(d.month.limit) || 0, used: Number(d.month.used) || 0 } : null,
});

/* ---------------- the tour's samples ---------------- */

function samples(lang: Lang): { rows: Row[]; info: Info } {
  const ar = lang === "ar";
  const at = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
  const base = { audience: EVERYONE, note: null, skipped: 0, failed: 0 };
  /* the mock-up's three campaigns of the perfume store, with its numbers (38% / 4.1% opened and clicked, and so on) */
  const rows: Row[] = [
    { ...base, id: "s1", channel: "email", status: "sent", subject: ar ? "عروض الجمعة البيضاء" : "White Friday offers", preview: ar ? "خصومات على عطورنا المختارة…" : "Offers on our chosen perfumes…", recipients: 1240, sent: 1240, opened: 471, clicked: 51, createdAt: at(9), updatedAt: at(8), startedAt: at(8), finishedAt: at(7.9) },
    { ...base, id: "s2", channel: "email", status: "sending", subject: ar ? "وصل العود الجديد" : "New oud arrived", preview: ar ? "اكتشف عودنا الجديد…" : "Discover our new oud…", recipients: 860, sent: 412, opened: 0, clicked: 0, createdAt: at(0.2), updatedAt: at(0.01), startedAt: at(0.02), finishedAt: null },
    { ...base, id: "s3", channel: "email", status: "sent", subject: ar ? "شكرًا لعملائنا" : "Thank you customers", preview: ar ? "شكرًا لأنكم معنا…" : "Thank you for being with us…", recipients: 1102, sent: 1102, opened: 485, clicked: 29, createdAt: at(20), updatedAt: at(19), startedAt: at(19), finishedAt: at(18.9) },
  ];
  return { rows, info: { stats: { total: 3, drafts: 0, sent: 2754, lastAt: at(0.02), unsubscribed: 4, paused: 2, reasons: { "too-many": 2, "not-relevant": 1, "never-signed-up": 0, other: 1 } }, gapDays: CAMPAIGN_LIMIT_DEFAULTS.gapDays, nextAt: at(0.02 - CAMPAIGN_LIMIT_DEFAULTS.gapDays), emailOn: true, mobileOn: false, tracking: true, slug: "your-store", month: { limit: PLANS_DEFAULT.plans.pro.campaignEmails, used: 2754 } } };
}

/* ---------------- the page ---------------- */

export function Campaigns() {
  const { lang } = usePrefs();
  const c = copy[lang];
  usePageTitle(`${brandName(lang)} | ${c.title}`);
  const plan = usePlan();
  /* null until known: false in the tour or signed out (samples, nothing sent) */
  const [live, setLive] = useState<boolean | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [info, setInfo] = useState<Info | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [moreLoading, setMoreLoading] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const [asking, setAsking] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [delFailed, setDelFailed] = useState<{ id: string; text: string } | null>(null);
  /* the form: a new campaign (null id) or a draft; the details of one that started */
  const [form, setForm] = useState<{ draft: Full | null } | null>(null);
  const [viewing, setViewing] = useState<Full | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  /* the campaign asked for last: the answer about an earlier one opens nothing over it */
  const asked = useRef(0);
  const [openFail, setOpenFail] = useState("");
  const reading = useRef(0);
  const shownRows = useRef(rows);
  shownRows.current = rows;

  useEffect(() => {
    setLive(!demoActive() && onServer());
  }, []);

  /* the tour's samples, in the page's language */
  useEffect(() => {
    if (live !== false) return;
    const s = samples(lang);
    setRows(s.rows);
    setInfo(s.info);
    setNext(null);
  }, [live, lang]);

  const read = useCallback(async () => {
    const n = ++reading.current;
    setLoading(true);
    setFailed(false);
    const r = await call("/api/campaigns", "GET");
    if (n !== reading.current) return;
    setLoading(false);
    if (r?.status === 200 && Array.isArray(r.data.campaigns)) {
      setRows(r.data.campaigns as Row[]);
      setNext(typeof r.data.next === "string" ? r.data.next : null);
      setInfo(infoOf(r.data));
    } else setFailed(true);
  }, []);
  useEffect(() => {
    if (live) void read();
  }, [live, read]);

  /* one campaign read again and put in its place in the list (wherever it is: a row "Show more" added is not in the
     newest page refresh reads), or taken out when it is gone */
  const readRow = useCallback(async (id: string) => {
    const n = reading.current;
    const r = await call(`/api/campaigns/${encodeURIComponent(id)}`, "GET");
    if (n !== reading.current) return;
    if (r?.status === 404) return setRows((all) => all.filter((x) => x.id !== id));
    if (r?.status !== 200 || !r.data.campaign) return;
    const { heading: _h, body: _b, buttonLabel: _l, buttonUrl: _u, ...row } = r.data.campaign as Full;
    setRows((all) => all.map((x) => (x.id === id ? (row as Row) : x)));
  }, []);

  /* the newest page read again, keeping the older pages already shown: the numbers of a campaign sending move on. One
     sending further down (an older draft sent after "Show more") is read again on its own. */
  const refresh = useCallback(async () => {
    const n = reading.current;
    const r = await call("/api/campaigns", "GET");
    if (n !== reading.current || !(r?.status === 200 && Array.isArray(r.data.campaigns))) return;
    const fresh = r.data.campaigns as Row[];
    const inFresh = new Set(fresh.map((x) => x.id));
    for (const x of shownRows.current) if (x.status === "sending" && !inFresh.has(x.id)) void readRow(x.id);
    setRows((all) => {
      const seen = new Set(fresh.map((x) => x.id));
      const oldest = fresh.length ? Math.min(...fresh.map((x) => Number(x.id))) : Infinity;
      /* the rows after the first page stay; a row of the first page that is gone (deleted elsewhere) goes */
      return [...fresh, ...all.filter((x) => !seen.has(x.id) && Number(x.id) < oldest)];
    });
    setInfo(infoOf(r.data));
  }, [readRow]);
  const sending = live && rows.some((x) => x.status === "sending");
  useEffect(() => {
    if (!sending) return;
    const t = setInterval(() => void refresh(), 4_000);
    return () => clearInterval(t);
  }, [sending, refresh]);

  const loadMore = async () => {
    if (!next || moreLoading) return;
    const n = reading.current;
    setMoreLoading(true);
    setMoreFailed(false);
    const r = await call(`/api/campaigns?before=${encodeURIComponent(next)}`, "GET");
    if (n !== reading.current) return;
    setMoreLoading(false);
    if (r?.status === 200 && Array.isArray(r.data.campaigns)) {
      setRows((all) => {
        const seen = new Set(all.map((x) => x.id));
        return [...all, ...(r.data.campaigns as Row[]).filter((x) => !seen.has(x.id))];
      });
      setNext(typeof r.data.next === "string" ? r.data.next : null);
    } else setMoreFailed(true);
  };

  const remove = async (id: string) => {
    setDeleting(id);
    setDelFailed(null);
    const r = await call(`/api/campaigns/${encodeURIComponent(id)}`, "DELETE");
    setDeleting((d) => (d === id ? null : d));
    setAsking((a) => (a === id ? null : a));
    if (r?.status === 200 || r?.status === 404) {
      setRows((all) => all.filter((x) => x.id !== id));
      void refresh();
    } else if (r?.data.result === "not-draft") {
      /* it started meanwhile (another tab): its row shows it as it is now, with no Delete */
      setDelFailed({ id, text: c.delStarted });
      void readRow(id);
      void refresh();
    } else setDelFailed({ id, text: r && c.why[String(r.data.result)] ? c.why[String(r.data.result)] : whyRefused(lang, r) || c.delFail });
  };

  /* a campaign's texts, for the form (a draft) or its details */
  const open = async (x: Row) => {
    const n = ++asked.current;
    setOpenFail("");
    if (!live) {
      const full: Full = { ...x, heading: "", body: x.preview, buttonLabel: "", buttonUrl: "" };
      return x.status === "draft" ? setForm({ draft: full }) : setViewing(full);
    }
    setOpening(x.id);
    const r = await call(`/api/campaigns/${encodeURIComponent(x.id)}`, "GET");
    if (n !== asked.current) return;
    setOpening(null);
    if (r?.status !== 200 || !r.data.campaign) return setOpenFail(whyOf(c, lang, r));
    const full = r.data.campaign as Full;
    if (full.status === "draft") setForm({ draft: full });
    else setViewing(full);
  };

  const create = () => {
    asked.current++;
    setOpening(null);
    setForm({ draft: null });
  };

  const stats = info?.stats;
  const shown = live === false || (live && !loading && !failed);

  /* The owner's entrance (19 Dec 2026): once the campaigns are in, the page
     waits hidden (is-waiting) until it is on screen, then plays once (is-playing for 2.2 s): the totals rise in and draw
     their strips, the cards rise in one after another, each funnel flows in from "Sent to", the bars fill. The owner's
     script did it with classList; here the same classes are React state, so a render never wipes them. With less motion
     asked for, nothing moves. */
  const ready = !!shown && !!info;
  const cmRef = useRef<HTMLElement>(null);
  const { phase, setPhase, play } = usePlay(cmRef, 2200);
  const watched = useRef(false);
  /* cmWatch: the first time the campaigns are in, hidden until 5% of the page is on screen, then played once */
  useLayoutEffect(() => {
    const root = cmRef.current;
    if (!ready || watched.current || !root || calm()) return;
    watched.current = true;
    if (!("IntersectionObserver" in window)) return play();
    let played = false;
    setPhase("is-waiting");
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries[0].isIntersecting) return;
        io.disconnect();
        played = true;
        play();
      },
      { threshold: 0.05 },
    );
    io.observe(root);
    return () => {
      io.disconnect();
      /* gone before it played (the page left, or React ran this twice): nothing stays hidden, and it can watch again */
      if (!played) {
        watched.current = false;
        setPhase("");
      }
    };
  }, [ready, play, setPhase]);

  return (
    <div className="dash min-h-screen bg-page">
      <DashboardBar active="marketing" subtabs={[c.title]} activeSub={0} />
      <main data-lang-fade className="mx-auto max-w-[1720px] space-y-5 px-5 py-8 md:px-10">
        {/* The mock-up's head: the chip with the page's icon, the title with its purple words, the line, and the dark
            «+ حملة جديدة» at its end */}
        <header className="flex flex-wrap items-end justify-between gap-4 motion-safe:animate-[rise_.7s_cubic-bezier(.22,1,.36,1)_both]">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-2 rounded-full bg-dk-tint px-3.5 py-[7px] text-[12.5px] font-semibold leading-none text-dk-brand-ink">
              {megaphoneIcon}
              {c.eyebrow}
            </span>
            <h1 className="mt-2.5 text-[32px] font-bold leading-[1.2] tracking-[-0.01em] text-dk-ink">
              {c.head.title}
              <span className={accent(lang)}>{c.head.accent}</span>
              <InfoNote title={marketingNotes.campaigns.title[lang]} text={marketingNotes.campaigns[lang]} />
            </h1>
            <p className="mt-1.5 max-w-[620px] text-muted">{c.head.sub}</p>
          </div>
          {/* with no campaign at all it is in the empty card instead (as Discounts) */}
          {!(live !== null && !(live && (loading || failed)) && rows.length === 0) && (
          <button
            type="button"
            onClick={create}
            disabled={!info}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-btn-ink px-4 py-[9px] text-[13px] font-semibold text-white transition duration-200 ease-[cubic-bezier(.22,1,.36,1)] enabled:hover:-translate-y-px enabled:hover:bg-btn-ink-hover dk-press disabled:cursor-not-allowed disabled:opacity-50 max-sm:w-full max-sm:justify-center"
          >
            + {c.create}
          </button>
          )}
        </header>

        {live && info && !info.emailOn && <p role="status" className="rounded-xl bg-amber-500/10 px-4 py-3 text-sm font-medium text-amber-800">{c.noSender}</p>}
        {/* not in his plan: his campaigns and drafts stay below, none can be sent (server/campaigns.ts startCampaign) */}
        {plan && !plan.features.campaigns && (
          <PlanLock lang={lang} feature="campaigns" plan={plan.from.campaigns} text={lang === "ar" ? "أرسل رسالة واحدة إلى كل عملائك بعرض أو منتجات جديدة. يمكنك كتابة مسودة الآن." : "Send one email to all your customers, with an offer or new products. You can write a draft now."} />
        )}
        {openFail && <p role="alert" className="text-sm text-rose-600">{openFail}</p>}

        {/* The owner's page of 19 Dec 2026 (components/campaignsList.css): the three totals first, each with a strip of its
            own colour, then one card per campaign with a coloured edge for its status, then who stopped his emails. The
            entrance plays once, the first time the campaigns are on screen. */}
        <section ref={cmRef} className={`cm${phase ? ` ${phase}` : ""}`} dir={lang === "ar" ? "rtl" : "ltr"} lang={lang}>
          {/* the funnels' colours, once for the page */}
          <svg className="cm-defs" width="0" height="0" aria-hidden="true">
            <defs>
              <linearGradient id="cm-flow" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor="#D9C2FF" />
                <stop offset="0.30" stopColor="#D9C2FF" />
                <stop offset="0.44" stopColor="#AE72FF" />
                <stop offset="0.64" stopColor="#AE72FF" />
                <stop offset="0.78" stopColor="#6D33D6" />
                <stop offset="1" stopColor="#6D33D6" />
              </linearGradient>
            </defs>
          </svg>

          {live === false && (
            <p className="cm-tour">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 16v-4" /><path d="M12 8h.01" /></svg>
              {c.tour}
            </p>
          )}

          {/* his numbers, and when he may send the next */}
          <div className="cm-totals" aria-live="polite">
            {([
              { k: "campaigns", label: c.cards.total, v: stats?.total, sub: info ? c.next(info.gapDays, info.nextAt ? dateOf(info.nextAt, lang) : "") : "" },
              { k: "sent", label: c.cards.sent, v: stats?.sent, sub: stats ? (stats.lastAt ? c.last(dateOf(stats.lastAt, lang)) : c.never) : "" },
              { k: "drafts", label: c.cards.drafts, v: stats?.drafts, sub: "" },
            ] as const).map((s, i) => (
              <div key={s.k} className={`cm-total cm-total-${s.k}`} style={{ "--i": i } as CSSProperties}>
                <span className="cm-total-label">{s.label}</span>
                <b className="cm-total-num">{shown && s.v !== undefined ? countNum(s.v) : <span className="cm-ghost-num" />}</b>
                <span className="cm-total-sub">{s.sub}</span>
              </div>
            ))}
          </div>

          {/* every campaign, newest first */}
          <section className="cm-list" aria-label={c.list}>
            {live === null || (live && loading) ? (
              <div className="cm-list" role="status" aria-label={c.loading}>
                {[0, 1, 2].map((i) => <div key={i} className="cm-ghost" />)}
              </div>
            ) : live && failed ? (
              <div className="py-6 text-center">
                <p role="alert" className="text-sm text-rose-600">{c.loadFail}</p>
                <button type="button" onClick={() => void read()} className={`${btn} mt-3 h-10 border border-fg/20 hover:bg-soft`}>{c.retry}</button>
              </div>
            ) : rows.length === 0 ? (
              <EmptyState icon={megaphoneBig} hint={c.empty} action={{ label: <>+ {c.create}</>, onClick: create, disabled: !info }} />
            ) : (
              <>
                {rows.map((x, i) => (
                  <CampaignCard
                    key={x.id}
                    x={x}
                    i={i}
                    c={c}
                    lang={lang}
                    tracking={!!info?.tracking}
                    busy={opening === x.id}
                    asking={asking === x.id}
                    deleting={deleting === x.id}
                    delFailed={delFailed?.id === x.id ? delFailed.text : ""}
                    tour={live === false}
                    onOpen={() => void open(x)}
                    onAsk={() => { setAsking(x.id); setDelFailed(null); }}
                    onKeep={() => setAsking(null)}
                    onDelete={() => void remove(x.id)}
                  />
                ))}
                {next && (
                  <div className="flex flex-col items-center gap-2">
                    <button type="button" onClick={() => void loadMore()} disabled={moreLoading} className={`${btn} h-10 border border-fg/20 bg-white hover:bg-soft`}>
                      {moreLoading ? c.loading : c.more}
                    </button>
                    {moreFailed && <p role="alert" className="text-xs text-rose-600">{c.loadFail}</p>}
                  </div>
                )}
              </>
            )}
          </section>

          {/* who stopped his emails: alone on the lower row (owner, 19 Dec 2026) */}
          {shown && stats && (!!stats.unsubscribed || !!stats.paused || UNSUB_REASONS.some((x) => stats.reasons?.[x])) && (
            <div className="cm-lower is-single">
              <LeftCard stats={stats} c={c} />
            </div>
          )}
        </section>

      </main>

      {form && info && (
        <CampaignForm
          c={c}
          lang={lang}
          info={info}
          draft={form.draft}
          tour={live === false}
          onClose={() => setForm(null)}
          onDone={(id) => {
            setForm(null);
            void refresh();
            if (id) void readRow(id);
          }}
          onSaved={(id) => {
            void refresh();
            void readRow(id);
          }}
        />
      )}
      {viewing && <CampaignDetails x={viewing} c={c} lang={lang} tracking={!!info?.tracking} onClose={() => setViewing(null)} />}
    </div>
  );
}

/* ---------------- who stopped his emails ---------------- */

/* how many unsubscribed and paused now (unsubscribing is one click since 19 Dec 2026 and the pause is no longer offered,
   but people who paused before still count), and how many times each reason was given, as bars: counts only, never an
   address. Each bar is its count as a share of the largest. */
function LeftCard({ stats, c }: { stats: Stats; c: Copy }) {
  const l = c.left;
  const counts = UNSUB_REASONS.map((x) => stats.reasons?.[x] ?? 0);
  const most = Math.max(0, ...counts);
  return (
    <section className="cm-panel cm-stopped" aria-labelledby="cp-left">
      <h3 id="cp-left">{l.title}</h3>
      <div className="cm-stopped-body">
        <div className="cm-pair">
          <div><b>{countNum(stats.unsubscribed)}</b><span>{l.unsubscribed}</span></div>
          <div><b>{countNum(stats.paused ?? 0)}</b><span>{l.paused}</span></div>
        </div>
        {most > 0 && (
          <div className="cm-reasons-box">
            <h4>{l.reasons}</h4>
            <ul className="cm-reasons">
              {UNSUB_REASONS.map((x, i) => (
                <li key={x} className="cm-reason" style={{ "--p": `${Math.round((counts[i] / most) * 100)}%` } as CSSProperties}>
                  <span className="cm-reason-name">{l.reason[x]}</span>
                  <span className="cm-reason-bar"><span /></span>
                  <b>{countNum(counts[i])}</b>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <p className="cm-note">{l.note}</p>
    </section>
  );
}

/* ---------------- one campaign in the list ---------------- */

/* The status's words (and its pill's tones, for the details window): sent green, sending amber, a draft soft, failed or
   stopped red. On the list's cards only the words are used. */
function statusOf(x: Row, c: Copy): { text: string; tone: string } {
  const bad = "bg-dk-bad-tint text-dk-bad";
  if (x.status === "stopped") return { text: x.note === "dukkan" ? c.stoppedBastah : x.note === "suspended" ? c.stoppedSuspended : c.status.stopped, tone: bad };
  const tone: Record<Status, string> = {
    draft: "bg-dk-soft text-dk-muted",
    sending: "bg-dk-warn-tint text-dk-warn",
    sent: "bg-dk-good-tint text-dk-good",
    failed: bad,
    stopped: bad,
  };
  return { text: c.status[x.status], tone: tone[x.status] };
}

/* a share of the readers as the mock-up writes it: whole above 10% ("38%"), one decimal below ("4.1%") */
const pctOf = (part: number, whole: number) => `${sharePct(part, whole)}%`;

const tickIcon = <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>;
const planeIcon = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z" />
    <path d="m21.854 2.147-10.94 10.939" />
  </svg>
);

/* One campaign as the owner's card (19 Dec 2026, components/campaignsList.css): a coloured edge for its status (Emerald
   with a tick when sent, orange with a plane while sending; Silver with no icon for a draft, a failed or a stopped one),
   its name with the status's words under it, then its numbers: «مستلم» (how many it goes to), «فتح» and «نقر» (the share
   of those it reached who opened it and who pressed its button). A sent one draws them as a funnel; with no figures yet
   ("—": it carries no counting) there is no funnel, and with Diwan's campaign_tracking off only the first number shows.
   One that is sending shows "Sent to" and a bar of how many it reached so far (read again every few seconds: the bar
   slides on). At the card's end "View", or for a draft "Edit" and "Delete" (asked once). */
function CampaignCard({ x, i, c, lang, tracking, busy, asking, deleting, delFailed, tour, onOpen, onAsk, onKeep, onDelete }: {
  x: Row; i: number; c: Copy; lang: Lang; tracking: boolean; busy: boolean; asking: boolean; deleting: boolean; delFailed: string; tour: boolean;
  onOpen: () => void; onAsk: () => void; onKeep: () => void; onDelete: () => void;
}) {
  const st = statusOf(x, c);
  const title = x.channel === "email" ? x.subject || c.noSubject : x.preview || c.noSubject;
  const kind = x.status === "sent" ? " is-sent" : x.status === "sending" ? " is-sending" : "";
  const counted = x.status !== "sending" && x.status !== "draft" && x.opened !== null && x.sent > 0;
  const opened = counted ? sharePct(x.opened ?? 0, x.sent) : null;
  const clicked = counted ? sharePct(x.clicked ?? 0, x.sent) : null;
  const to = x.status === "draft" ? "-" : countNum(x.recipients);
  const steps: [string, string][] = [
    [to, c.nums.to],
    ...(tracking && x.status !== "sending"
      ? ([
          [opened === null ? "-" : `${opened}%`, c.nums.opened],
          [clicked === null ? "-" : `${clicked}%`, c.nums.clicked],
        ] as [string, string][])
      : []),
  ];
  const funnel = x.status === "sent" && tracking && opened !== null && clicked !== null;
  const share = x.recipients > 0 ? Math.min(100, (x.sent / x.recipients) * 100) : 0;
  const draft = x.status === "draft";
  return (
    <article className={`cm-card${kind}`} style={{ "--i": Math.min(i, 8) } as CSSProperties}>
      <span className="cm-flag" aria-hidden="true">{x.status === "sent" ? tickIcon : x.status === "sending" ? planeIcon : null}</span>
      <div className="cm-name">
        <h3 dir="auto">{title}</h3>
        <span className="cm-status">{st.text}</span>
        {x.channel === "mobile" && <span className="cm-channel">{c.channel.mobile}</span>}
      </div>
      <div className="cm-result">
        <div className="cm-steps">
          {steps.map(([v, k]) => (
            <div key={k} className="cm-step"><b>{v}</b><span>{k}</span></div>
          ))}
        </div>
        {funnel && (
          <svg className="cm-funnel" viewBox="0 0 720 64" preserveAspectRatio="none" aria-hidden="true" data-opened={opened} data-clicked={clicked}>
            <path d={cmFunnelPath(opened ?? 0, clicked ?? 0)} fill="url(#cm-flow)" />
          </svg>
        )}
        {x.status === "sending" && (
          <>
            <div className="cm-progress" style={{ "--p": `${share.toFixed(1)}%` } as CSSProperties}><span /></div>
            <p className="cm-progress-note">{c.progress(countNum(x.sent), countNum(x.recipients))}</p>
          </>
        )}
      </div>
      <div className="cm-act">
        {asking ? (
          <>
            <span className="text-sm font-bold">{c.delAsk}</span>
            <button type="button" disabled={deleting} onClick={onDelete} className="h-10 rounded-full bg-rose-600 px-5 text-sm font-bold text-white transition hover:bg-rose-700 disabled:opacity-60">{c.del}</button>
            <button type="button" disabled={deleting} onClick={onKeep} className="cm-view">{c.keep}</button>
          </>
        ) : (
          <>
            <button type="button" onClick={onOpen} disabled={busy} aria-label={`${draft ? c.edit : c.view}: ${title}`} className="cm-view">
              {draft ? c.edit : c.view}
            </button>
            {draft && (
              <button type="button" onClick={onAsk} disabled={tour} title={tour ? demoOffText(lang) : undefined} aria-label={`${c.del}: ${title}`} className={`h-10 rounded-full px-4 text-sm font-bold text-rose-600 transition hover:bg-rose-600/10 ${demoOff}`}>
                {c.del}
              </button>
            )}
          </>
        )}
        {delFailed && <p role="alert" className="cm-act-alert">{delFailed}</p>}
      </div>
    </article>
  );
}
/* ---------------- the head's pieces ---------------- */

/* the menu's two-tone megaphone (--icon-line, its body in --icon-tint, no tile): small in the chip, big on the empty list */
const MEGAPHONE_BODY = "M16 5.5C17.42 4.886 18.788 4.02 20 3.214C20.186 3.095 20.407 3.022 20.638 3.004C20.869 2.986 21.101 3.024 21.309 3.113C21.517 3.202 21.691 3.339 21.813 3.508C21.935 3.677 22 3.872 22 4.071V17.429C22 17.628 21.935 17.823 21.813 17.992C21.691 18.161 21.517 18.298 21.309 18.387C21.101 18.476 20.869 18.516 20.638 18.496C20.407 18.478 20.186 18.405 20 18.286C18.788 17.48 17.42 16.614 16 16C14.849 15.4 13.664 15 12.5 15H5C3.34315 15 2 13.6569 2 12V9.5C2 7.84315 3.34315 6.5 5 6.5H12.5C13.664 6.5 14.849 6.1 16 5.5Z";
const megaphone = (size: number) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="var(--icon-line)" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
    <path d={MEGAPHONE_BODY} fill="var(--icon-tint)" stroke="none" />
    <path d={`${MEGAPHONE_BODY}M10 15V19C10 20.1046 9.10457 21 8 21C6.2 21 5.5 18.5 5.5 15M16 5.5V16`} />
  </svg>
);
const megaphoneIcon = megaphone(15);
const megaphoneBig = megaphone(48);

/* ---------------- a campaign that started: what it said and how it went ---------------- */

function CampaignDetails({ x, c, lang, tracking, onClose }: { x: Full; c: Copy; lang: Lang; tracking: boolean; onClose: () => void }) {
  const d = c.details;
  const f = c.form;
  const st = statusOf(x, c);
  const a = x.audience;
  const who = x.channel === "mobile" ? f.mobileWho : a.who === "subscribers" ? f.whoSubs : a.who === "buyers" ? f.whoBuyers : f.whoAll;
  const extra = [a.days ? `${f.days} ${f.dayN(a.days)}` : "", a.minOrders > 1 ? `${f.minOrders} ${f.orders(a.minOrders)}` : ""].filter(Boolean).join(" · ");
  const note = x.note ? d.notes[x.note] : x.status === "failed" ? d.notes.failed : "";
  const dir = campaignLang(x) === "ar" ? "rtl" : "ltr";
  return (
    <Modal
      title={d.title}
      onClose={onClose}
      labelId="campaign-details-title"
      closeLabel={d.close}
      footer={<button type="button" data-autofocus onClick={onClose} className={`${btn} border border-fg/20 hover:bg-soft`}>{d.close}</button>}
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className={`inline-flex items-center rounded-full px-2.5 py-1 font-semibold ${st.tone}`}>{st.text}</span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-soft px-2.5 py-1 font-semibold">{c.channel[x.channel]}</span>
        </div>
        {note && <p className="rounded-xl bg-amber-500/10 px-4 py-3 text-sm text-amber-800">{note}</p>}
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            [d.recipients, x.recipients],
            [d.sent, x.sent],
            [d.failed, x.failed],
            [d.skipped, x.skipped],
            /* opened and clicked, as on its card, while Diwan counts them and this campaign carries the counting */
            ...(tracking && x.opened !== null ? [[c.nums.opened, x.sent && x.status !== "sending" ? pctOf(x.opened, x.sent) : "-"], [c.nums.clicked, x.sent && x.status !== "sending" ? pctOf(x.clicked ?? 0, x.sent) : "-"]] : []),
          ].map(([k, v]) => (
            <div key={k as string} className="rounded-xl bg-soft/70 px-3 py-2.5">
              <dt className="text-xs text-muted">{k}</dt>
              <dd className="mt-0.5 text-lg font-bold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
        {x.skipped > 0 && <p className="-mt-3 text-xs text-muted">{d.skippedHint}</p>}
        <dl className="space-y-1 text-sm">
          {x.startedAt && <div className="flex flex-wrap gap-2"><dt className="text-muted">{d.started}:</dt><dd>{dateOf(x.startedAt, lang)}</dd></div>}
          {x.finishedAt && <div className="flex flex-wrap gap-2"><dt className="text-muted">{d.finished}:</dt><dd>{dateOf(x.finishedAt, lang)}</dd></div>}
          <div className="flex flex-wrap gap-2"><dt className="text-muted">{d.audience}:</dt><dd>{who}{extra ? ` · ${extra}` : ""}</dd></div>
        </dl>
        <div dir={dir} className="space-y-3 rounded-2xl border border-fg/10 p-4">
          {x.subject && <p className="font-bold">{x.subject}</p>}
          {x.heading && <p className="text-lg font-bold">{x.heading}</p>}
          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{x.body}</p>
          {x.buttonUrl && (
            <p className="text-sm">
              <span className="text-muted">{x.channel === "email" ? d.button : d.link}: </span>
              {x.buttonLabel && <span className="font-semibold">{x.buttonLabel} · </span>}
              <bdi dir="ltr" className="break-all">{x.buttonUrl}</bdi>
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
}
