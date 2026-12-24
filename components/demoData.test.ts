import { describe, expect, it } from "vitest";
import { notificationLink, type AppNotification } from "./notifications";
import { demoSeed, tourVisitStats, TOUR_CARTS_KEY, TOUR_RETURNS_KEY, type TourCart } from "./demoData";

/* The platform tour shows every dashboard feature with sample data (owner, 18 Dec 2026): these check that the made-up
   store has what the pages need, in both languages. */
const DAY = 86_400_000;

it("the bars of the tour's last hour add up to its visitors, at any hour", () => {
  for (let h = 0; h < 24; h++) {
    const { lastHour, minutes } = tourVisitStats(Date.UTC(2026, 11, 24, h, 7));
    expect(minutes).toHaveLength(12);
    expect(Math.min(...minutes)).toBeGreaterThanOrEqual(0);
    expect(minutes.reduce((a, b) => a + b, 0)).toBe(lastHour.visitors);
  }
});

describe.each(["ar", "en"] as const)("demoSeed (%s)", (lang) => {
  const seed = demoSeed(lang);
  const orders = JSON.parse(seed.local["seen-orders"]) as { id: number; phone: string; created: number; status: string; channel: number; shipBy?: string; fulfil: string; discount?: number }[];
  const now = Date.now();
  const within = (from: number, to: number) => orders.filter((o) => o.created >= now - to * DAY && o.created < now - from * DAY);

  it("has orders in each of the last three months (Reports compares with the period before)", () => {
    for (const [a, b] of [[0, 30], [30, 60], [60, 90]]) expect(within(a, b).length).toBeGreaterThan(10);
  });

  it("has new customers in the last 30 days and the 30 before", () => {
    const first = new Map<string, number>();
    for (const o of orders) first.set(o.phone, Math.min(first.get(o.phone) ?? Infinity, o.created));
    const fresh = (a: number, b: number) => [...first.values()].filter((t) => t >= now - b * DAY && t < now - a * DAY).length;
    expect(fresh(0, 30)).toBeGreaterThan(0);
    expect(fresh(30, 60)).toBeGreaterThan(0);
  });

  it("has returning customers, refunds, discounts and every way of delivery", () => {
    const counts = new Map<string, number>();
    for (const o of orders) counts.set(o.phone, (counts.get(o.phone) ?? 0) + 1);
    expect([...counts.values()].some((n) => n > 3)).toBe(true);
    expect(within(0, 30).some((o) => o.status === "refunded")).toBe(true);
    expect(within(30, 60).some((o) => o.status === "refunded")).toBe(true);
    expect(orders.some((o) => (o.discount ?? 0) > 0)).toBe(true);
    for (const way of ["dukkan", "own", "pickup"]) expect(orders.some((o) => o.shipBy === way)).toBe(true);
  });

  it("numbers its orders once each", () => {
    expect(new Set(orders.map((o) => o.id)).size).toBe(orders.length);
  });

  it("has abandoned carts at every stage", () => {
    const carts = JSON.parse(seed.local[TOUR_CARTS_KEY]) as TourCart[];
    expect(carts.some((c) => c.sent === 0 && !c.back)).toBe(true);
    expect(carts.some((c) => c.sent > 0 && !c.back)).toBe(true);
    expect(carts.some((c) => c.back)).toBe(true);
  });

  it("asks for returns only after delivery, and rings the bell for the newest", () => {
    const list = (JSON.parse(seed.local[TOUR_RETURNS_KEY]) as { list: { number: number; created: number; status: string }[] }).list;
    for (const r of list) {
      const o = orders.find((x) => x.id === r.number) as { created: number; doneAt?: number } | undefined;
      expect(o).toBeTruthy();
      expect(r.created).toBeGreaterThan(o?.doneAt ?? o?.created ?? Infinity);
      expect(r.created).toBeLessThanOrEqual(now + 1000);
    }
    const bell = JSON.parse(seed.session["seen-notifications"] ?? seed.local["seen-notifications"]) as { kind: string; params: { number?: string } }[];
    expect(bell.find((n) => n.kind === "returnRequested")?.params.number).toBe(String(list[0].number));
  });

  it("lists the bell newest first, and every notice leads somewhere real", () => {
    const bell = JSON.parse(seed.session["seen-notifications"]) as AppNotification[];
    expect(bell.map((n) => n.ts)).toEqual(bell.map((n) => n.ts).sort((a, b) => b - a));
    const products = JSON.parse(seed.local["seen-products"]) as { id: number; name: string }[];
    const tickets = JSON.parse(seed.session["seen-tickets"]) as { id: string }[];
    for (const n of bell) {
      /* a contact message opens its reply form instead of a page (DashboardBar.tsx pick) */
      if (n.kind === "contactMessage") continue;
      const link = notificationLink(n);
      expect(link, n.kind).toBeTruthy();
      const to = new URL(link ?? "", "https://x.test");
      const open = to.searchParams.get("open");
      if (to.pathname === "/products") expect(products.find((p) => String(p.id) === open)?.name).toBe(n.params.name);
      if (to.pathname === "/orders") expect(orders.some((o) => String(o.id) === open)).toBe(true);
      if (to.pathname === "/support") expect(tickets.some((t) => t.id === `#${to.searchParams.get("ticket")}`)).toBe(true);
    }
  });

  it("has one deleted order in the archive, with its reason", () => {
    const gone = (orders as unknown as { status: string; archived?: number; deletedWhy?: string }[]).filter((o) => o.deletedWhy);
    expect(gone).toHaveLength(1);
    expect(gone[0].status).toBe("cancelled");
    expect(gone[0].archived).toBeGreaterThan(0);
  });

  it("gives every customer one name", () => {
    const names = new Map<string, string>();
    for (const o of orders as unknown as { phone: string; customer: string }[]) {
      expect(names.get(o.phone) ?? o.customer).toBe(o.customer);
      names.set(o.phone, o.customer);
    }
    expect(new Set(names.values()).size).toBe(names.size);
  });
});
