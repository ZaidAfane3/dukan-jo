/* The Orders page's store orders: a move is made once, an order back from the archive joins the board, and a list read
   before a change never undoes it on the page. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MOVE_HOLD_MS, changeLog, countMove, gone, moveHolds, placeMoved, restart, upsert } from "./orderRows";

type R = { serverId?: string; status: string; archived?: number };
const row = (serverId: string, status: string, archived?: number): R => ({ serverId, status, ...(archived ? { archived } : {}) });
const page = readFileSync(path.join(__dirname, "Orders.tsx"), "utf8");

describe("one move at a time", () => {
  it("a store order is held until the server answered, and for the short hold", () => {
    let t = 0;
    const h = moveHolds(() => t);
    h.take("s:1", true);
    expect(h.busy("s:2")).toBe(false);
    t = MOVE_HOLD_MS + 5_000;
    expect(h.busy("s:1")).toBe(true);
    h.answered("s:1", true);
    expect(h.busy("s:1")).toBe(false);
    /* a quick answer: the second press of the double click still does nothing */
    h.take("s:1", true);
    h.answered("s:1", true);
    expect(h.busy("s:1")).toBe(true);
    t += MOVE_HOLD_MS;
    expect(h.busy("s:1")).toBe(false);
  });
  it("a refused or offline move is free at once; his own order after the short hold", () => {
    let t = 0;
    const h = moveHolds(() => t);
    h.take("s:1", true);
    h.answered("s:1", false);
    expect(h.busy("s:1")).toBe(false);
    h.take("l:1", false);
    expect(h.busy("l:1")).toBe(true);
    t = MOVE_HOLD_MS;
    expect(h.busy("l:1")).toBe(false);
  });
});

describe("a list read before a change", () => {
  it("does not put the old row back, on its way or answered since; the next check does count", () => {
    const log = changeLog();
    const old = log.now();
    log.start(["1"]);
    const here = [row("1", "processing"), row("2", "pending")];
    const answer = [row("1", "pending"), row("2", "shipping")];
    const during = log.now();
    expect(upsert(here, answer, log.since(old))).toEqual([row("1", "processing"), row("2", "shipping")]);
    log.end(["1"]);
    for (const began of [old, during]) expect(upsert(here, answer, log.since(began))[0].status).toBe("processing");
    expect(log.anySince(during)).toBe(true);
    const next = log.now();
    expect(log.anySince(next)).toBe(false);
    expect(upsert(here, answer, log.since(next))[0].status).toBe("pending");
  });
  it("two changes of one order: held until both were answered", () => {
    const log = changeLog();
    log.start(["1"]);
    log.start(["1"]);
    log.end(["1"]);
    expect(log.since(log.now())("1")).toBe(true);
    log.end(["1"]);
    expect(log.since(log.now())("1")).toBe(false);
  });
  it("does not take out an order that came back on the board since, nor when the list starts again", () => {
    const log = changeLog();
    const old = log.now();
    log.start(["5"]);
    const here = [row("9", "pending"), row("5", "pending")];
    expect(gone(here, [row("9", "pending")], false, log.since(old))).toBe(here);
    expect(gone(here, [row("9", "pending")], false)).toEqual([row("9", "pending")]);
    expect(restart(here, [row("9", "shipping")], log.since(old))).toEqual([row("9", "shipping"), row("5", "pending")]);
  });
});

describe("an order back from the archive", () => {
  it("joins the board once, and a list that brings it too adds no second one", () => {
    const list = placeMoved([row("9", "pending")], row("5", "pending"));
    expect(list).toEqual([row("9", "pending"), row("5", "pending")]);
    expect(placeMoved(list, row("5", "processing"))).toHaveLength(2);
    expect(upsert(list, [row("5", "pending"), row("9", "pending")])).toHaveLength(2);
  });
  it("stays off the list while it stays archived", () => expect(placeMoved([row("9", "pending")], row("5", "refunded", 7))).toHaveLength(1));
  it("the counts follow only what is on the board", () => {
    const c = { pending: 2, cancelled: 0 };
    const inArchive = { status: "cancelled", onBoard: false } as const;
    const back = { status: "pending", onBoard: true } as const;
    expect(countMove(c, inArchive, back)).toEqual({ pending: 3, cancelled: 0 });
    expect(countMove(countMove(c, inArchive, back), back, inArchive)).toEqual(c);
  });
});

describe("the page uses them", () => {
  it("every list of orders it reads leaves out the rows changed since", () => {
    for (const l of page.split("\n").filter((x) => /\b(upsert|restart|gone)\(/.test(x))) expect(l).toMatch(/newer\)/);
  });
  it("one of his own orders is read again, and refused when it changed or is gone", () => {
    const f = page.slice(page.indexOf("const setOrderStatus = "), page.indexOf("const markPaid = "));
    expect(f).toContain("ordersNow.current.find((x) => x.id === asked.id)");
    expect(f.indexOf("return refuse(o.statusChanged)")).toBeGreaterThan(0);
    expect(f.indexOf("return refuse(o.statusChanged)")).toBeLessThan(f.indexOf("moveLocalStock("));
    expect(f.indexOf('if (holds.busy(key)) return ""')).toBeGreaterThan(0);
  });
});
