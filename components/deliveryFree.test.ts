/* "Free delivery covers it" on his own courier's options: an option not finished yet (no name, or its time in one
   language) looked unticked, and ticking another one dropped it, so customers paid for it after the save (23 Dec 2026) */
import { describe, expect, it } from "vitest";
import { freeTicked } from "./Delivery";
import { freeCovers, freeKeys, ownSpeeds, savedFreeOwn, type OwnSpeed } from "./safeOrder";
import { cleanSetup } from "./safeAccount";

const rules = { freeChoice: true, freeDefault: { own: false }, ownSpeeds: true, ownMax: 4 };
const opt = (id: string, name: string, x: Partial<OwnSpeed> = {}): OwnSpeed => ({ id, name: { en: name, ar: name }, price: 2, time: { en: "", ar: "" }, on: true, ...x });
/* the tick box of `id` pressed, as OwnOptions does it */
const tick = (free: string[] | undefined, options: OwnSpeed[], id: string, on: boolean) => {
  const now = freeTicked(free, options, rules);
  return options.map((x) => x.id).filter((k) => (k === id ? on : now.includes(k)));
};
/* what a customer with free delivery pays for each option once the form is saved: the checkout and the server both ask
   freeKeys and ownSpeeds on the setup as it is kept */
const charged = (free: string[] | undefined, options: OwnSpeed[]) => {
  const kept = cleanSetup({ name: "S", shipping: { mode: "own", kind: "person", name: "Ali", phone: "0791234567", fee: 1, options, ...(free ? { free } : {}) } })?.shipping;
  const keys = freeKeys("own", kept, rules);
  return Object.fromEntries(ownSpeeds(kept, 1, rules).map((s) => [s.key ?? s.level, freeCovers(keys, s) ? 0 : s.fee]));
};

describe("free delivery on his own options", () => {
  it("a new option with no name shows its tick", () => {
    const list = [opt("oa", "")];
    expect(freeTicked(tick(undefined, list, "oa", true), list, rules)).toEqual(["oa"]);
  });

  it("an option with an empty name, or its time in one language, stays covered while another is ticked or unticked", () => {
    for (const half of [opt("oa", ""), opt("oa", "Fast", { time: { en: "1 day", ar: "" } }), opt("oa", "Fast", { name: { en: "Fast", ar: "" } })]) {
      const during = [half, opt("ob", "B")];
      const free = tick(["oa"], during, "ob", true);
      expect(free).toEqual(["oa", "ob"]);
      expect(tick(free, during, "ob", false)).toEqual(["oa"]);
      expect(charged(free, [opt("oa", "Faster"), opt("ob", "B")])).toEqual({ standard: 0, oa: 0, ob: 0 });
      expect(charged(tick(free, during, "ob", false), [opt("oa", "Faster"), opt("ob", "B")])).toEqual({ standard: 0, oa: 0, ob: 2 });
    }
  });

  it("deleted or put in another order: only the options left count, each keeping its own choice", () => {
    const list = [opt("ob", "B"), opt("oa", "A")];
    expect(charged(["oa"], list)).toEqual({ standard: 0, ob: 2, oa: 0 });
    expect(savedFreeOwn(["oa", "ogone"], list)).toEqual(["oa"]);
    expect(charged(["oa", "ogone"], [opt("ob", "B")])).toEqual({ standard: 0, ob: 2 });
  });

  it("no choice made, or Diwan's switch off: Diwan's default, on every option in the form", () => {
    const list = [opt("oa", ""), opt("ob", "B")];
    expect(freeTicked(undefined, list, rules)).toEqual([]);
    expect(freeTicked(undefined, list, { ...rules, freeDefault: { own: true } })).toEqual(["oa", "ob"]);
    expect(freeTicked(["oa"], list, { freeChoice: false, freeDefault: { own: false } })).toEqual([]);
  });
});
