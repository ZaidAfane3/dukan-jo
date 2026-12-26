import { describe, expect, it } from "vitest";
import { cleanSetting, SETTING_DEFAULTS, SETTING_KEYS } from "@/components/diwan/platformSettings";
import { saveFail, saveFailWords, type SaveFail } from "@/components/diwan/saveFail";
import { formChanged, formStart } from "@/components/diwan/useUnsaved";
import { addLeaveForm, answerLeave, leaveAsking, leaveExits, leaveFirst, leaveReleased } from "@/components/leaveGuard";
import { sameValue } from "./sameSetting";

describe("Diwan's settings", () => {
  /* a default that cleans to something else is refused as "changed" on its first save, or saves fields nothing reads */
  it.each(SETTING_KEYS)("%s: the default is its own cleaned value", (k) => {
    const cleaned = cleanSetting(k, structuredClone(SETTING_DEFAULTS[k]));
    expect(cleaned).toEqual(SETTING_DEFAULTS[k]);
    expect(sameValue(cleaned, SETTING_DEFAULTS[k])).toBe(true);
  });

  it("campaign tracking saved with the days it never had keeps only its switch", () => {
    expect(cleanSetting("campaign_tracking", { on: false, days: 7 })).toEqual({ on: false });
  });
});

describe("why a save did not go through", () => {
  it("each answer has its own reason, and only a refused value says to check the values", () => {
    const cases: [number, string | undefined, SaveFail][] = [
      [0, undefined, "offline"], [400, "invalid", "invalid"], [401, undefined, "signed-out"], [403, "not-allowed", "not-allowed"], [403, "origin", "outdated"],
      [409, "taken", "failed"], [413, "too-big", "invalid"], [429, undefined, "too-many"], [500, undefined, "server"], [503, undefined, "server"],
    ];
    for (const [status, result, why] of cases) expect(saveFail({ status, data: result ? { result } : null })).toBe(why);
    const en = (x: string) => x, ar = (_: string, x: string) => x;
    const all = [...new Set(cases.map((c) => c[2]))];
    for (const t of [en, ar]) {
      const words = all.map((k) => saveFailWords(t, k));
      expect(new Set(words).size).toBe(all.length);
      for (const w of words) expect(w).not.toMatch(/[\u2013\u2014]/);
    }
    expect(all.filter((k) => /check the values/.test(saveFailWords(en, k)))).toEqual(["invalid"]);
  });
});

describe("a form with changes that are not saved", () => {
  it("is changed only by typing, not by opening another one or closing it", () => {
    let s = formStart(null, { a: "1" }, 1);
    expect(formChanged(s, { a: "1" })).toBe(false);
    s = formStart(s, { a: "2" }, 1);
    expect(formChanged(s, { a: "2" })).toBe(true);
    expect(formChanged(s, { a: "1" })).toBe(false);
    s = formStart(s, { a: "9" }, 2);
    expect(formChanged(s, { a: "9" })).toBe(false);
    s = formStart(s, null, 2);
    expect(formChanged(s, null)).toBe(false);
    expect(formChanged(formStart(s, { a: "" }, 2), { a: "" })).toBe(false);
  });

  it("one form of a page does not hold another, and closing one is not leaving the page", () => {
    let done = "";
    const item = (f: { place?: string }) => f.place === "item", developer = (f: { place?: string }) => f.place === "developer";
    const off = [addLeaveForm({ dirty: () => true, busy: () => false, place: "item" }), addLeaveForm({ dirty: () => false, busy: () => false, place: "developer" })];
    const exits = leaveExits();
    leaveFirst(() => (done += "d"), developer);
    expect([done, leaveAsking()]).toEqual(["d", null]);
    leaveFirst(() => (done += "i"), item);
    expect(leaveAsking()).not.toBeNull();
    answerLeave(false);
    expect(done).toBe("d");
    leaveFirst(() => (done += "i"), item);
    answerLeave(true);
    expect([done, leaveExits() - exits, leaveReleased()]).toEqual(["di", 0, false]);
    off.forEach((f) => f());
    leaveFirst(() => (done += "!"), item);
    expect(done).toBe("di!");
  });
});
