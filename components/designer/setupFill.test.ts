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
  /* review round 2 of PR #47: a draft the designer kept says which setup WhatsApp it was kept against */
  it("a WhatsApp he removed from a kept draft stays removed while the setup still has the number it was kept against", () => {
    const c = withWa("");
    expect(withSetupFill(c, { whatsapp: "0791234567" }, "0791234567")).toBe(c);
  });
  it("a WhatsApp changed in the setup since the draft was kept reaches it", () => {
    expect(withSetupFill(withWa(""), { whatsapp: "0781111111" }, "0791234567").footer.whatsapp).toBe("+962 781111111");
    expect(withSetupFill(withWa("+962 791234567"), { whatsapp: "0781111111" }, "0791234567").footer.whatsapp).toBe("+962 781111111");
    /* removed in the setup since: the draft has none either */
    expect(withSetupFill(withWa("+962 791234567"), { whatsapp: "" }, "0791234567").footer.whatsapp).toBe("");
  });
  it("a draft kept with its own number keeps it while the setup is unchanged", () => {
    const c = withWa("+962 78 000 0000");
    expect(withSetupFill(c, { whatsapp: "0791234567" }, "0791234567")).toBe(c);
  });
  it("no setup: a kept draft is left as it is", () => {
    const c = withWa("");
    expect(withSetupFill(c, null, "0791234567")).toBe(c);
  });
});
