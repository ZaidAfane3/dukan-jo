import { describe, expect, it } from "vitest";
import { setupEndStep, type SetupEndNow } from "./setupEnd";

const idle: SetupEndNow = { here: true, leaving: false, dirty: false, dialog: false, cutting: false, naming: false };

describe("the ready card after the setup's last save", () => {
  it("comes up when he is only looking at the designer", () => {
    expect(setupEndStep(idle)).toBe("go");
  });

  it("never takes him from something he started meanwhile", () => {
    for (const k of ["dirty", "dialog", "cutting", "naming"] as const) expect(setupEndStep({ ...idle, [k]: true }), k).toBe("stay");
  });

  it("does nothing once he left or is leaving, whatever was open", () => {
    expect(setupEndStep({ ...idle, here: false })).toBe("gone");
    expect(setupEndStep({ ...idle, leaving: true, dirty: true })).toBe("gone");
    expect(setupEndStep({ ...idle, here: false, dialog: true })).toBe("gone");
  });
});
