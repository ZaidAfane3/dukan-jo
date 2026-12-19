/* The setup's WhatsApp fills the design the designer opens, a new one or a draft (review of PR #47, 19 Dec 2026): a
   draft made from the store's design when the store language was picked in setup had none, and its Save erased the
   setup's WhatsApp. */
import { describe, expect, it } from "vitest";
import { defaultConfig } from "../storefront/config";
import { withSetupFill } from "./setupFill";

const withWa = (whatsapp: string) => ({ ...defaultConfig, footer: { ...defaultConfig.footer, whatsapp } });

describe("withSetupFill", () => {
  it("a design with no WhatsApp takes the setup's", () => {
    expect(withSetupFill(withWa(""), { whatsapp: "0791234567" }).footer.whatsapp).toBe("+962 791234567");
    expect(withSetupFill(withWa("  "), { whatsapp: "0791234567" }).footer.whatsapp).toMatch(/^\+962 /);
  });
  it("a design with its own WhatsApp keeps it", () => {
    const c = withWa("+962 78 000 0000");
    expect(withSetupFill(c, { whatsapp: "0791234567" })).toBe(c);
  });
  it("no setup, or a setup without WhatsApp, changes nothing", () => {
    const c = withWa("");
    expect(withSetupFill(c, null)).toBe(c);
    expect(withSetupFill(c, { whatsapp: "" })).toBe(c);
    expect(withSetupFill(c, {})).toBe(c);
  });
});
