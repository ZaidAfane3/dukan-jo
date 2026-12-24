import { describe, expect, it } from "vitest";
import { codeEnds, codeStays, type StepAnswer } from "./EmailCodeStep";

describe("the code typed after its check", () => {
  it("stays when no answer came, so trying again is one press", () => {
    expect(codeStays("error")).toBe(true);
  });
  it("goes after every real answer: that code is wrong, old or used", () => {
    const real: StepAnswer[] = ["wrong", "expired", "too-many", "locked", "slow-down", "taken", "taken-phone", "gone", "made", "recovery-wait", { refused: { status: 401, reason: "signed-out" } as never }];
    for (const r of real) expect(codeStays(r)).toBe(false);
  });
  it("beside a password: goes only when the code itself was refused", () => {
    for (const r of ["wrong", "wrong-code", "expired", "too-many", "locked"]) expect(codeEnds(r)).toBe(true);
    for (const r of [undefined, "wrong-password", "slow-down", "server-error"]) expect(codeEnds(r)).toBe(false);
  });
});
