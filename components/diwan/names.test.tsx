/* Names on Diwan's pages, drawn as staff see them: a theme by its name and not its id, a saved city in the reader's
   language, and a name in the other language kept whole and in its own direction (look of 24 Dec 2026). */
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const now = vi.hoisted(() => ({ lang: "en", data: {} as Record<string, unknown> }));
vi.mock("@/components/Prefs", async (real) => ({ ...(await real<object>()), usePrefs: () => ({ lang: now.lang }) }));
vi.mock("next/navigation", () => ({ usePathname: () => "/diwan", useParams: () => ({}), useRouter: () => ({ replace: () => {} }), useSearchParams: () => new URLSearchParams() }));
/* what the server answers, by the address asked without its filters */
vi.mock("./ui", async (real) => {
  const ui = await real<typeof import("./ui")>();
  const state = (url: string | null) => ({ data: now.data[url?.split("?")[0] ?? ""] ?? null, error: null, loading: false, reload: () => {} });
  return { ...ui, useApi: state, useMore: (url: string | null) => ({ ...state(url), next: null, more: () => {}, moreLoading: false, moreFailed: false }) };
});

const draw = (c: unknown, props: object = {}) => renderToStaticMarkup(createElement(c as ComponentType<object>, props));
const words = (html: string) => html.replace(/<[^>]+>/g, "");

beforeEach(() => {
  now.lang = "en";
  now.data = {};
});

describe("a theme in the logs", () => {
  const line = (action: string, meta: object, themes?: object) => ({ id: "1", at: "2026-12-24T10:00:00Z", action, meta, shop: null, themes });
  const merchantLog = async (rows: object[]) => {
    now.data["/api/diwan/merchant-log"] = { rows, next: null, actions: [], shopName: null };
    return words(draw((await import("@/app/diwan/(console)/merchant-log/page")).default));
  };

  it("the merchant log names Bastah's own themes, in both languages", async () => {
    /* `themes` has no row for a theme with no name in the theme store's list (server/merchantLogRead.ts) */
    const rows = [line("theme.bought", { theme: "atelier", price: 19.99 }, {}), line("store.theme", { from: "lamma", to: "atelier" }, {})];
    const en = await merchantLog(rows);
    expect(en).toContain("Misk for 19.99");
    expect(en).toContain("from “Lamma” to “Misk”");
    now.lang = "ar";
    expect(await merchantLog(rows)).toContain("من «لَمّة» إلى «مِسك»");
  });
  it("a theme Diwan renamed keeps that name, one nobody knows its id", async () => {
    expect(await merchantLog([line("store.theme", { from: "gone-1", to: "atelier" }, { atelier: { en: "Oud", ar: "عود" } })])).toContain("from “gone-1” to “Oud”");
  });
  it("the staff log too", async () => {
    const { ActivityText } = await import("./ActivityLine");
    const row = { id: "1", at: "", action: "theme.status", targetId: "atelier", detail: { title: "atelier", changes: [] } };
    expect(words(draw(ActivityText, { row }))).toContain("“Misk”");
  });
});

describe("a saved pickup city", () => {
  const order = (pickupCity: string) => ({
    id: "1", number: 1001, createdAt: "2026-12-24T10:00:00Z", status: "pending", ship: { state: "waiting", note: null, at: null, by: null },
    store: { id: "7", name: "S", slug: "s", phone: "", pickupCity, pickupAddress: "" }, customer: { name: "C", phone: null, email: null, city: "Irbid", address: null, note: null },
    items: [], total: 5, delivery: 2, pay: "cash", payment: "unpaid", level: "standard",
  });
  const orders = async (city: string) => {
    now.data["/api/diwan/ship/orders"] = { result: "ok", rows: [order(city)], next: null, total: 1, counts: { waiting: 1, delivered: 0, failed: 0, cancelled: 0, all: 1 } };
    return draw((await import("./ShipOrders")).ShipOrders);
  };
  it("is in the reader's language on Bastah Ship's orders, as the customer's", async () => {
    expect(await orders("عمّان")).toMatch(/>Amman<[\s\S]*>Irbid</);
    now.lang = "ar";
    expect(await orders("Amman")).toMatch(/>عمّان<[\s\S]*>إربد</);
    /* one that is not on the list stays as it was saved */
    expect(await orders("Petra")).toContain(">Petra<");
  });
  it("the merchant's note for the courier keeps its own direction beside the label", async () => {
    const o = order("Amman");
    now.data["/api/diwan/ship/orders"] = { result: "ok", rows: [{ ...o, store: { ...o.store, courierNote: "الباب الجانبي." } }], next: null, total: 1, counts: { waiting: 1, delivered: 0, failed: 0, cancelled: 0, all: 1 } };
    expect(draw((await import("./ShipOrders")).ShipOrders)).toContain("note: <bdi>الباب الجانبي.</bdi>");
  });
});

describe("a name in the other language", () => {
  it("the marketplace keeps each one apart from the words around it", async () => {
    const at = "2026-12-24T10:00:00Z";
    now.data["/api/diwan/marketplace"] = {
      developers: [{ id: "1", name: "سامي (عمّان)", email: "s@example.test", company: "شركة (الأردن)", status: "waiting", sharePct: 70, createdAt: at, items: 1 }],
      items: [{ id: "1", kind: "theme", key: "qahwa", name: "قهوة 2", description: "", price: 0, version: "1.0", status: "sent", note: "", developerId: "1", developerName: "سامي (عمّان)", reviewedBy: "ليلى!", createdAt: at, updatedAt: at }],
    };
    const page = (await import("@/app/diwan/(console)/marketplace/page")).default;
    const en = draw(page);
    expect(en).toContain("“<bdi>قهوة 2</bdi>” theme");
    expect(en.split("<bdi>سامي (عمّان)</bdi>").length).toBe(3);
    expect(en).toContain("<bdi>شركة (الأردن)</bdi>");
    expect(en).toContain("<bdi>ليلى!</bdi>");
    now.lang = "ar";
    expect(draw(page)).toContain("ثيم «<bdi>قهوة 2</bdi>»");
  });
  it("a store's page and a ticket cut theirs at its own end, on the page's side; a phone shows the whole subject", async () => {
    const shop = { shop: { id: "7", name: "متجر ليلى", slug: "layla", status: "open", ship_mode: "seen", pickup_city: "عمّان", setup_done: 6, total_sales: "0", created_at: "2026-12-24T10:00:00Z", signed_up: "2026-12-24T10:00:00Z" }, can: {} };
    now.data["/api/diwan/shops/7"] = shop;
    const page = draw((await import("@/app/diwan/(console)/shops/[id]/page")).default, { params: Object.assign(Promise.resolve({ id: "7" }), { status: "fulfilled", value: { id: "7" } }) });
    expect(page).toMatch(/<h1 dir="auto" class="cut-end [^"]*">متجر ليلى</);
    expect(page).toContain("Amman");
    now.data["/api/diwan/tickets/5"] = {
      ticket: { number: 5, kind: "support", category: 5, subject: "مشكلة", status: "new", priority: "normal", assignee: "", created: 0, updated: "", messages: [], shop: { accountId: "7", name: "S", owner: "O", status: "open" } }, staff: [], me: "1",
    };
    expect(draw((await import("./TicketChat")).TicketChat, { area: "tickets", number: "5", embedded: true })).toMatch(/<bdi class="cut-end max-sm:whitespace-normal[^"]*">مشكلة</);
  });
});
