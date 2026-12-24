/* What his plan held back of a change is said by the page that sent it, in the words and with the way to ask of
   SaveNotice.tsx. */
import { describe, expect, it } from "vitest";
import { joinPlan, PLAN_ASK, words } from "./SaveNotice";

describe("what the plan held back is said", () => {
  it.each([["plan-next", "nextOrder"], ["plan-video", "backgroundVideo"]] as const)("%s: in both languages, with the way to ask for it", (why, about) => {
    expect([words.en[why], words.ar[why]].every(Boolean)).toBe(true);
    expect(PLAN_ASK[why]).toBe(about);
  });
  it("two things held are both said, each once", () => {
    const all = ["plan-next", "plan-video"];
    expect([...all, "plan-next", "stale"].reduce<ReturnType<typeof joinPlan>>(joinPlan, [])).toEqual(all);
  });
});
