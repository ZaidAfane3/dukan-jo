import { countNum, spanText, arForm } from "./arCount";
import { merchantCall } from "./merchantApi";
import { onAccountChange } from "./accountChange";
import { content, type Lang } from "./content";
import { demoActive, signedInAs } from "./demoSandbox";
import { pageTab } from "./pageStorage";
import { bounceIfSuspended } from "./suspended";
import { jodText, MERCHANT_MONEY } from "./moneyText";
import { dateText } from "./jordanTime";
import { howPaid } from "./orderWords";

/* The bell's list. Two sources, shown as one list:
   - this browser session: pages add to it when something happens here (a task is finished, a coupon is created, ...).
     Kept in sessionStorage; nothing leaves the browser. What names an order, a customer or a code of a signed-in store is
     kept in no storage at all (HERE_ONLY): it goes when the page loads again.
   - the server, when a merchant is signed in (never in the tour): what Bastah sent this shop (a ticket answered, a
     paper checked, a payment received, ... see server/notify.ts) and Bastah's announcements meant for it. Fetched
     from /api/notifications when the bell opens and every minute while the page is in view; read marks go back to the
     server. Their ids start with "s:". */

/* remindAllSent: «ذكّر الكل» / "Remind all" sent reminders ({n}: how many carts) */
export type LocalKind = "taskDone" | "couponCreated" | "reminderSent" | "remindAllSent" | "ticketCreated" | "orderCreated";
/* supportViewed is no longer sent ("Log in as merchant" was removed on 2026-11-16); kept so older messages still read */
export type ServerKind =
  | "ticketReplied" | "ticketStatus" | "documentStatus" | "shopSuspended" | "shopReactivated"
  | "paymentReceived" | "supportViewed" | "announcement" | "orderPlaced" | "shipDelivered" | "shipFailed" | "shipCityGone" | "payOff" | "twoStepOff" | "twoStepOn" | "lowStock" | "outOfStock" | "campaignStopped" | "storeBusy" | "contactMessage" | "freeUsed" | "freePaused" | "planEnding" | "planLate" | "planPaused" | "returnRequested";
export type NotificationKind = LocalKind | ServerKind;

/** Which filter tab a notification belongs to (matches the tab order in content.ts). */
export const NOTIFICATION_TAB: Record<NotificationKind, 1 | 2 | 3 | 4 | 5> = {
  taskDone: 5, /* Store activity */
  couponCreated: 5,
  ticketCreated: 5,
  reminderSent: 3, /* Abandoned carts */
  remindAllSent: 3,
  orderCreated: 2, /* Orders */
  ticketReplied: 1,
  ticketStatus: 5,
  documentStatus: 1,
  shopSuspended: 1,
  shopReactivated: 1,
  paymentReceived: 4, /* Payments */
  orderPlaced: 2, /* a customer's order on the public store (Orders) */
  shipDelivered: 2, /* Bastah Ship delivered one of his orders */
  shipFailed: 2, /* Bastah Ship could not deliver it */
  shipCityGone: 1, /* Bastah Ship no longer picks up from his city */
  payOff: 1, /* Bastah switched off the last way to pay his store had */
  twoStepOff: 1, /* his 2-step sign-in was turned off (by Bastah, or by him in Settings) */
  twoStepOn: 1, /* 2-step sign-in was turned on in his Settings (by email, or by WhatsApp to a phone) */
  lowStock: 1, /* an order took a product down to his low-stock number */
  outOfStock: 1, /* an order took a product's last piece */
  campaignStopped: 1, /* Bastah stopped one of his marketing campaigns */
  contactMessage: 5, /* a visitor wrote from his store's contact form (Store activity) */
  freeUsed: 1, /* his last free order came: he has some days to choose a plan */
  returnRequested: 2, /* a customer asked to return products of an order (Orders) */
  freePaused: 1, /* those days ended with no plan: new orders are paused */
  planEnding: 1, /* his plan ends soon, its paid time ended, or new orders paused for it */
  planLate: 1,
  planPaused: 1,
  storeBusy: 1, /* his store took as many orders as it can in an hour: new customers are asked to try again */
  supportViewed: 1,
  announcement: 1,
};

export type AppNotification = {
  id: string;
  kind: NotificationKind;
  params: Record<string, string>;
  ts: number;
  /* from the server only: its own time (ms), not held back by this browser's clock as ts is; the bell's red number
     compares it with the moment its panel last showed (components/merchantBadges.ts bellSeen) */
  at?: number;
  read: boolean;
};

const KEY = "seen-notifications";
const EVENT = "seen-notifications";

const HERE_ONLY: readonly NotificationKind[] = ["orderCreated", "couponCreated"];
let hereOnly: AppNotification[] = [];

function localList(): AppNotification[] {
  try {
    const raw = pageTab.getItem(KEY);
    /* the old local welcome is now an announcement from Diwan: one saved before has no words any more, so it is left out */
    const kept = raw ? (JSON.parse(raw) as AppNotification[]).filter((n) => (n.kind as string) !== "welcome") : [];
    return hereOnly.length ? [...hereOnly, ...kept].sort((a, b) => b.ts - a.ts) : kept;
  } catch {
    return hereOnly;
  }
}

/* ---------------- from the server ---------------- */

const SERVER_KINDS = new Set<string>(["ticketReplied", "ticketStatus", "documentStatus", "shopSuspended", "shopReactivated", "paymentReceived", "supportViewed", "announcement", "orderPlaced", "shipDelivered", "shipFailed", "shipCityGone", "payOff", "twoStepOff", "twoStepOn", "lowStock", "outOfStock", "campaignStopped", "storeBusy", "freeUsed", "freePaused", "planEnding", "planLate", "planPaused", "contactMessage", "returnRequested"]);
let serverList: AppNotification[] = [];
/* the server's list has been answered at least once since the page loaded (an empty answer counts) */
let serverAnswered = false;
let loading: Promise<void> | null = null;
/* a request asked for after the one on its way (refreshServerNotifications `again`) */
let again: Promise<void> | null = null;
/* another account: the list of the one before goes, and a request still on its way for it is not used */
onAccountChange(() => {
  serverList = hereOnly = [];
  serverAnswered = false;
  loading = again = null;
  changed();
});

/* a notice as the server sends it (GET /api/notifications, GET /api/notifications/<id>) */
type ServerItem = { id: string; kind: string; params: Record<string, unknown>; ts: number; read: boolean };
const fromServer = (x: ServerItem): AppNotification => ({
  id: `s:${x.id}`,
  kind: x.kind as ServerKind,
  /* shown as plain text only */
  params: Object.fromEntries(Object.entries(x.params ?? {}).map(([k, v]) => [k, typeof v === "boolean" ? (v ? "1" : "") : String(v ?? "")])),
  /* the server dates an announcement from when it reached this store (never before the store joined); a
     clock here behind the server's must not show it "in" the future either */
  ts: Math.min(Number(x.ts) || 0, Date.now()),
  at: Number(x.ts) || 0,
  read: !!x.read,
});

/** True when the bell (and Support) talk to the server: a merchant is signed in and the tour is not running */
export const serverMode = () => typeof window !== "undefined" && !demoActive() && !!signedInAs();

/** True when getNotifications() holds the whole list: the server's part has been answered once since the page
    loaded, or there is no server part (the tour, signed out). Before that it holds only this tab's own notices. */
export const notificationsComplete = () => serverAnswered || !serverMode();

const changed = () => window.dispatchEvent(new Event(EVENT));

/** Fetches the server's part of the list (at most one request at a time). Does nothing in the tour or signed out.
    `again`: the server changed the list just now (a ticket's page marked its reply read), so a request already on its
    way may hold the list from before: one more goes once it is answered. */
export function refreshServerNotifications(o: { again?: boolean } = {}): Promise<void> {
  if (!serverMode()) return Promise.resolve();
  if (o.again && loading) {
    const who = signedInAs();
    again ??= loading.then(() => {
      if (signedInAs() !== who) return;
      again = null;
      return refreshServerNotifications();
    });
    return again;
  }
  if (loading) return loading;
  const mine: Promise<void> = fetch("/api/notifications", { credentials: "same-origin", cache: "no-store" })
    .then(async (r) => {
      if (loading !== mine) return;
      /* signed out while the page was open: if Bastah suspended the store, the merchant is shown why */
      if (r.status === 401) void bounceIfSuspended();
      if (!r.ok) return;
      const j = (await r.json()) as { items?: ServerItem[] };
      if (loading !== mine) return;
      serverList = (j.items ?? []).filter((x) => SERVER_KINDS.has(x.kind)).map(fromServer);
      serverAnswered = true;
      changed();
    })
    .catch(() => {
      /* offline: the bell keeps what it has */
    })
    .finally(() => {
      if (loading === mine) loading = null;
    });
  loading = mine;
  return mine;
}

/** One message from the store's contact form by its server id (digits), for its email's "Reply in Bastah" link when
    the bell's list doesn't hold it (an older one: the bell has only the newest and the unread ones). null: the server
    has no such message of this shop (gone, or not his); "offline": no answer. Not added to the bell's list. */
export async function fetchContactNotice(id: string): Promise<AppNotification | null | "offline"> {
  try {
    const r = await fetch(`/api/notifications/${encodeURIComponent(id)}`, { credentials: "same-origin", cache: "no-store" });
    if (r.status === 404) return null;
    if (!r.ok) return "offline";
    const j = (await r.json()) as { item?: ServerItem };
    return j.item && j.item.kind === "contactMessage" ? fromServer(j.item) : null;
  } catch {
    return "offline";
  }
}

/* (in parts of up to 100 ids, what the server takes at once: "mark all as read" may hold more) */
function markServer(body: { ids: string[] }) {
  /* (offline: it shows as unread again on the next fetch) */
  for (let i = 0; i < body.ids.length; i += 100) void merchantCall("/api/notifications/read", "POST", { ids: body.ids.slice(i, i + 100) }, { fresh: true });
}

/* ---------------- the list ---------------- */

/** Everything the bell shows, newest first: every notice the server sent (it bounds them: at most 130, its unread
    contact messages among them, which must not drop out unseen) with this tab's own (at most 50), and every live
    announcement however many notices came after it (the server sends them all) */
export function getNotifications(): AppNotification[] {
  const local = localList();
  if (!serverList.length) return local;
  const all = [...local, ...serverList].sort((a, b) => b.ts - a.ts);
  const notices = all.filter((n) => n.kind !== "announcement").slice(0, 180);
  return [...all.filter((n) => n.kind === "announcement"), ...notices].sort((a, b) => b.ts - a.ts);
}

/** The live announcements from the server that are not read yet (the dashboard shows those with a banner) */
export const unreadAnnouncements = () => serverList.filter((n) => n.kind === "announcement" && !n.read);

function save(all: AppNotification[]) {
  const list = all.slice(0, 50);
  const here = (n: AppNotification) => serverMode() && HERE_ONLY.includes(n.kind);
  hereOnly = list.filter(here);
  try {
    pageTab.setItem(KEY, JSON.stringify(list.filter((n) => !here(n))));
  } catch {
    /* storage unavailable: notifications just won't persist */
  }
  changed();
}

export function pushNotification(kind: LocalKind, params: Record<string, string> = {}) {
  const note: AppNotification = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, kind, params, ts: Date.now(), read: false };
  save([note, ...localList()]);
}

export function markRead(id: string) {
  if (id.startsWith("s:")) {
    const item = serverList.find((n) => n.id === id);
    /* one the list doesn't hold (an older contact message opened from its email: fetchContactNotice): the server only */
    if (!item) return markServer({ ids: [id.slice(2)] });
    if (item.read) return;
    serverList = serverList.map((n) => (n.id === id ? { ...n, read: true } : n));
    markServer({ ids: [id.slice(2)] });
    changed();
    return;
  }
  save(localList().map((n) => (n.id === id ? { ...n, read: true } : n)));
}

export function markAllRead() {
  /* only what the bell has shown is marked: the ids it lists, never "everything on the server", so a notice or an
     announcement that arrived after the last fetch stays unread until the merchant has seen it */
  const shown = new Set(getNotifications().map((n) => n.id));
  const ids = serverList.filter((n) => !n.read && shown.has(n.id)).map((n) => n.id);
  if (ids.length) {
    const marked = new Set(ids);
    serverList = serverList.map((n) => (marked.has(n.id) ? { ...n, read: true } : n));
    markServer({ ids: ids.map((id) => id.slice(2)) });
  }
  save(localList().map((n) => ({ ...n, read: true })));
}

/** Run a callback whenever the list changes. */
export function onNotificationsChange(callback: () => void): () => void {
  window.addEventListener(EVENT, callback);
  return () => window.removeEventListener(EVENT, callback);
}

/* ---------------- wording ---------------- */

/** Where clicking a notification takes the merchant, if anywhere */
export function notificationLink(item: AppNotification): string | null {
  if ((item.kind === "ticketReplied" || item.kind === "ticketStatus") && /^\d+$/.test(item.params.number ?? "")) return `/support?ticket=${item.params.number}`;
  /* an order a customer placed on the public store: the Orders page opens it */
  if ((item.kind === "orderPlaced" || item.kind === "shipDelivered" || item.kind === "shipFailed") && /^\d+$/.test(item.params.number ?? "")) return `/orders?open=${item.params.number}`;
  /* his Bastah Ship pickup city was taken off the list: Delivery options, where he chooses another */
  if (item.kind === "shipCityGone") return "/delivery";
  /* the last way to pay his store had was switched off by Bastah: the Ways to pay card, where he turns on another */
  if (item.kind === "payOff") return "/wallet#wl-methods"; /* the ways to pay live in the Wallet (owner, 16 Dec 2026) */
  /* his 2-step sign-in was turned off (Settings, where he turns it on again) or on (where he sees how) */
  if (item.kind === "twoStepOff" || item.kind === "twoStepOn") return "/settings#two-step";
  /* a product running low or out: Products opens it, where he adds stock */
  if ((item.kind === "lowStock" || item.kind === "outOfStock") && /^-?\d+$/.test(item.params.id ?? "")) return `/products?open=${item.params.id}`;
  /* an order from his own store preview, kept in this browser: Orders opens it */
  if (item.kind === "orderCreated" && /^\d+$/.test(item.params.id ?? "")) return `/orders?open=${item.params.id}`;
  if (item.kind === "reminderSent" || item.kind === "remindAllSent") return "/marketing/abandoned-carts";
  if (item.kind === "couponCreated") return "/marketing/discounts";
  /* one of his campaigns was stopped: his campaigns, where it shows as stopped */
  if (item.kind === "campaignStopped") return "/marketing/campaigns";
  /* his store was turning customers away for an hour's worth of orders: Orders, where they all are */
  if (item.kind === "storeBusy") return "/orders";
  if (item.kind === "returnRequested") return "/orders/returns";
  if (["freeUsed", "freePaused", "planEnding", "planLate", "planPaused"].includes(item.kind)) return "/settings#plan";
  /* "Support ticket #1008 was created": Support, with that ticket open when it was sent to Bastah */
  if (item.kind === "ticketCreated") {
    const n = /^#(\d+)$/.exec(item.params.id ?? "")?.[1];
    return n && serverMode() ? `/support?ticket=${n}` : "/support";
  }
  return null;
}

/** "A reminder was sent to 12 carts" after «ذكّر الكل» / "Remind all", in the bell's language: the number in its counted
    form (content.ts notifications.remindAllSent; in Arabic سلة واحدة, سلتين, 3 to 10 سلات, 11 and up سلة) */
function remindAllText(n: number, lang: Lang): string {
  const w = content[lang].notifications.remindAllSent;
  return w[arForm(n)].split("{n}").join(countNum(n));
}

/** The text of a notification from the server, in the merchant's language (content.ts, notifications.server), and of
    the ones from this browser whose words are not one template (remindAllSent) */
export function serverNotificationText(item: AppNotification, lang: Lang): string {
  const w = content[lang].notifications.server;
  const p = item.params;
  /* what the merchant or staff wrote (a file's name, a subject, a note) keeps its own direction, so English inside an
     Arabic sentence (or the other way) does not scramble the words and marks around it */
  const iso = (v: string) => (v ? `\u2068${v}\u2069` : "");
  const fill = (t: string, extra: Record<string, string> = {}) =>
    Object.entries({ ...Object.fromEntries(Object.entries(p).map(([k, v]) => [k, iso(v)])), ...extra }).reduce((s, [k, v]) => s.split(`{${k}}`).join(v), t);
  const note = p.note ? `${w.sep}${iso(p.note)}` : "";
  /* an amount the server sent ("14.475", or "22.000" in older notices) written as on the merchant's other pages ("14.475",
     "22.00") */
  const amount = (v: string | undefined) => iso(v !== undefined && /^\d+(\.\d+)?$/.test(v) ? jodText(Number(v), lang, MERCHANT_MONEY) : v ?? "");
  switch (item.kind) {
    case "remindAllSent":
      return remindAllText(Math.max(0, Math.floor(Number(p.n) || 0)), lang);
    case "announcement":
      return (lang === "ar" ? p.titleAr : p.titleEn) || p.titleEn || p.titleAr || "";
    case "ticketReplied":
      return fill(w.ticketReplied);
    case "ticketStatus":
      return fill(p.status === "closed" ? w.ticketClosed : w.ticketSolved);
    case "documentStatus":
      return fill(p.status === "approved" ? w.documentApproved : p.status === "rejected" ? w.documentRejected : w.documentOther, { note, status: w.statusWords[p.status] ?? p.status ?? "" });
    case "shopSuspended":
      return fill(w.shopSuspended, { reason: p.reason ? `${w.sep}${iso(p.reason)}` : "" });
    case "shopReactivated":
      return w.shopReactivated;
    case "paymentReceived":
      return fill(w.paymentReceived, { amount: amount(p.amount), method: w.methods[p.method as keyof typeof w.methods] ?? p.method ?? "" });
    case "supportViewed":
      return w.supportViewed;
    case "orderPlaced": {
      /* how it is paid: cash on delivery (on pickup, or just cash with nothing to deliver), or waiting for a card or CliQ payment; nothing in older notices */
      const how = howPaid(p.pay, p.fulfil, lang);
      return fill(w.orderPlaced, { total: amount(p.total), how: how ? `${lang === "ar" ? "، " : ", "}${how}` : "" });
    }
    case "shipDelivered":
      return fill(w.shipDelivered);
    case "shipFailed":
      return fill(w.shipFailed, { note });
    case "shipCityGone":
      return fill(w.shipCityGone);
    case "payOff":
      return w.payOff;
    case "twoStepOff":
      return p.by === "self" ? w.twoStepOffSelf : w.twoStepOff;
    case "twoStepOn":
      return p.method === "phone" ? fill(w.twoStepOnPhone) : w.twoStepOnEmail;
    case "lowStock":
      return fill(w.lowStock);
    case "outOfStock":
      return fill(w.outOfStock);
    case "campaignStopped":
      return fill(w.campaignStopped);
    case "contactMessage":
      /* who wrote and how to reach him; the message itself shows under it (DashboardBar body) */
      return fill(w.contactMessage, { contact: p.subject ? `${w.sep}${iso(p.subject)}` : "" });
    case "freeUsed": {
      const days = Number(p.days) || 0;
      return fill(w.freeUsed, { orders: p.orders ?? "", days: spanText(days, "day", lang, { subject: true, alone: true }) });
    }
    case "returnRequested":
      return fill(w.returnRequested);
    case "freePaused":
      return w.freePaused;
    case "planEnding":
    case "planLate": {
      const day = (d: unknown) => dateText(String(d ?? ""), lang, "dayMonth");
      const stops = p.stops ? w.planStops.replace("{date}", day(p.stops)) : "";
      const days = Number(p.days) || 0;
      return (item.kind === "planLate" ? w.planLate : days === 0 ? w.planEndsToday : w.planEnding).replace("{date}", day(p.until)) + stops;
    }
    case "planPaused":
      return w.planPaused;
    case "storeBusy":
      /* the limit as a number with its thousands comma ("1,000"); 1,000 in a notice that somehow has none */
      return fill(w.storeBusy, { max: countNum(Number(p.max) || 1000) });
    default:
      return "";
  }
}
