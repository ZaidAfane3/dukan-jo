/* Bastah Ship has a price per speed (standard, express, same day), so the words a merchant reads about it must not promise
   one price for every order, in either language */
import { describe, expect, it } from "vitest";
import { content } from "./content";
import { SETTING_DEFAULTS } from "./diwan/platformSettings";

describe("Bastah Ship's words", () => {
  const ship = SETTING_DEFAULTS.dukkan_ship;
  it("starts with more than one price", () => {
    expect(ship.levels.on && ship.levels.express.on).toBe(true);
    expect(ship.levels.express.price).not.toBe(ship.price);
  });
  it("never says one flat price", () => {
    for (const [en, ar] of [
      [content.en.onboarding.shipping.modes[1].desc, content.ar.onboarding.shipping.modes[1].desc],
      ...ship.features.map((f) => [f.en, f.ar]),
    ]) {
      expect(en).not.toMatch(/flat|one price/i);
      expect(ar).not.toMatch(/سعر ثابت|سعر واحد/);
    }
  });
});
