/* A store in one language edits only that language's boxes of his own delivery options (r1 PR #47): emptying the time
   (or name) he sees empties the hidden language too, so an option saved while the store was in both languages can
   lose its time without a refusal about a box he can't see. */
import { describe, expect, it } from "vitest";
import { typedBi } from "./Delivery";

describe("his own option's words in a one-language store", () => {
  it("emptying the shown time empties the hidden one", () => {
    expect(typedBi({ ar: "يومان", en: "2 days" }, "ar", "", false)).toEqual({ ar: "", en: "" });
    expect(typedBi({ ar: "يومان", en: "2 days" }, "ar", "  ", false)).toEqual({ ar: "  ", en: "" });
    expect(typedBi({ ar: "Express", en: "Fast" }, "en", "", false)).toEqual({ ar: "", en: "" });
  });

  it("other edits keep the hidden words he wrote before, or copy into an empty one", () => {
    expect(typedBi({ ar: "يومان", en: "2 days" }, "ar", "يوم", false)).toEqual({ ar: "يوم", en: "2 days" });
    expect(typedBi({ ar: "", en: "" }, "ar", "يوم", false)).toEqual({ ar: "يوم", en: "يوم" });
    expect(typedBi({ ar: "يو", en: "يو" }, "ar", "يوم", false)).toEqual({ ar: "يوم", en: "يوم" });
  });

  it("a store in both languages: only the box typed in", () => {
    expect(typedBi({ ar: "يومان", en: "2 days" }, "ar", "", true)).toEqual({ ar: "", en: "2 days" });
  });
});
