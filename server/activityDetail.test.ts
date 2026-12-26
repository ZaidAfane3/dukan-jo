/* The Staff log's lines about the platform settings (server/activityDetail.ts, components/diwan/ActivityLine.tsx): every
   part of every setting has words in both languages, and a switch says which way it went. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ActivityText } from "@/components/diwan/ActivityLine";
import { settingPartWords } from "@/components/diwan/activityWords";
import { SETTING_DEFAULTS } from "@/components/diwan/platformSettings";
import { describeActivity } from "./activityDetail";

const prefs = vi.hoisted(() => ({ lang: "en" }));
vi.mock("@/components/Prefs", () => ({ usePrefs: () => prefs }));

const row = async (key: string, before: unknown, after: unknown) =>
  (await describeActivity({ query: async () => ({ rows: [] }) }, [{ id: "1", at: "2026-12-23T00:00:00Z", staff_id: "1", staff_name: "S", action: "settings.change", target_type: "setting", target_id: key, reason: null, meta: { before, after } }] as never))[0];
const text = async (key: string, before: unknown, after: unknown) => renderToStaticMarkup(createElement(ActivityText, { row: await row(key, before, after) })).replace(/<[^>]+>/g, " ");

describe("a platform setting's change in the Staff log", () => {
  beforeEach(() => {
    prefs.lang = "en";
  });

  it("every part of every setting has its words", () => {
    const missing = Object.entries(SETTING_DEFAULTS).flatMap(([key, v]) => (v && typeof v === "object" && !Array.isArray(v) ? Object.keys(v).filter((p) => settingPartWords((en) => en, key, p) === "other details").map((p) => `${key}.${p}`) : []));
    expect(missing).toEqual([]);
  });

  it("a switch says from what to what, in both languages", async () => {
    expect(await text("store_qr", { on: true }, { on: false })).toContain("on → off");
    expect(await text("store_qr", null, { on: false })).toContain("on → off");
    expect(await text("discount_features", { ...SETTING_DEFAULTS.discount_features }, { ...SETTING_DEFAULTS.discount_features, combine: false })).toContain("combining discounts: on → off");
    prefs.lang = "ar";
    expect(await text("store_qr", { on: false }, { on: true })).toContain("متوقف ← مفعّل");
  });

  it("numbers are named, a way to pay's switch is told and its note only named", async () => {
    const guesses = SETTING_DEFAULTS.coupon_guesses;
    const said = await text("coupon_guesses", guesses, { ...guesses, visitorStore: 5 });
    expect(said).toContain("changed: wrong codes for one visitor in one store");
    const pay = SETTING_DEFAULTS.payment_methods;
    const off = { ...pay, cod: { on: false, note: pay.cod.note } };
    expect(await text("payment_methods", pay, off)).toContain("Cash on delivery: on → off");
    expect(await text("payment_methods", pay, off)).not.toContain("changed:");
    const secret = await row("payment_methods", pay, { ...pay, cod: { on: true, note: { en: "Private words", ar: "" } } });
    expect(secret.detail).toEqual({ changedFields: ["cod"] });
  });

  it("a part that is gone never shows its key", async () => {
    expect(await text("cart_reminders", { on: true, remindAll: 1 }, { on: true, remindAll: 2 })).toContain("changed: other details");
  });
});
