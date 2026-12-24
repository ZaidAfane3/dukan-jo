/* His note for Bastah Ship's courier, after switching to his own courier and back (Delivery page and the setup): kept, as
   his pickup city and address are. It used to be lost with the switch (23 Dec 2026). */
import { beforeEach, describe, expect, it } from "vitest";
import { guestStore } from "./guestFixture";
import { cleanSetup } from "./safeAccount";

const kept = new Map<string, string>();
Object.assign(globalThis, { localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) } });
const { keptShipChoices } = await import("./Onboarding");

const ship = (mode: "own" | "seen", more = {}) => ({ name: "S", shipping: { mode, kind: 0, name: "Ali", phone: "0791234567", city: "Amman", address: "Street 1", courierNote: " Side door ", ...more } });

describe("the note for Bastah Ship's courier", () => {
  beforeEach(() => kept.clear());
  it("is saved with either way of delivering, cleaned; an emptied one is none", () => {
    for (const mode of ["own", "seen"] as const) {
      expect(cleanSetup(ship(mode))?.shipping?.courierNote).toBe("Side door");
      expect(cleanSetup(ship(mode, { courierNote: "  " }))?.shipping).not.toHaveProperty("courierNote");
    }
  });
  it("is kept by a setup step whichever way he picks; his own courier's options only with his own courier", () => {
    const options = [{ id: "oa", name: { en: "Fast", ar: "سريع" }, price: 2, time: { en: "", ar: "" }, on: true }];
    guestStore().set("seen-setup", JSON.stringify(ship("own", { options })));
    expect(keptShipChoices("seen")).toEqual({ courierNote: "Side door" });
    expect(keptShipChoices("own")).toMatchObject({ courierNote: "Side door", options: [{ id: "oa" }] });
    guestStore().set("seen-setup", JSON.stringify(ship("seen")));
    expect(keptShipChoices("own")).toEqual({ courierNote: "Side door" });
    guestStore().set("seen-setup", JSON.stringify(ship("seen", { courierNote: "" })));
    expect(keptShipChoices("own")).toEqual({});
  });
});
