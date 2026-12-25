import { describe, expect, it } from "vitest";
import { orderStatusName } from "./ordersContent";
import { listStep } from "./storeOrderRows";

describe("the Orders page's check for new orders", () => {
  const p = { first: false, meets: true, more: true, page: 0, newRule: false };
  it("starts again when the archive's time changed, though it meets orders already here", () => {
    expect(listStep({ ...p, newRule: true })).toBe("over");
    expect(listStep({ ...p, newRule: true, more: false })).toBe("over");
  });
  it("otherwise stops where it meets them, or goes on, 20 pages at most", () => {
    expect(listStep(p)).toBe("done");
    expect(listStep({ ...p, meets: false })).toBe("more");
    expect(listStep({ ...p, meets: false, more: false })).toBe("done");
    expect(listStep({ ...p, meets: false, page: 19 })).toBe("over");
    expect(listStep({ ...p, first: true, meets: false })).toBe("done");
  });
});

it("a deleted order says so in both languages, a cancelled one does not", () => {
  expect(orderStatusName({ status: "cancelled", deletedWhy: "x" }, "ar")).toBe("محذوف");
  expect(orderStatusName({ status: "cancelled", deletedWhy: "x" }, "en")).toBe("Deleted");
  expect(orderStatusName({ status: "cancelled" }, "en")).toBe("Cancelled");
});
