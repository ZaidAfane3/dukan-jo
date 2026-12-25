/* Every search compares words one way: Arabic digits, letter forms and marks never stop a match (23 Dec 2026) */
import { describe, expect, it } from "vitest";
import { foldText, searchMatches } from "./foldText";
import { orderMatches } from "./records";
import { readStoreNumber } from "@/server/storeNumber";
import { foldLike } from "@/server/foldSql";

describe("searchMatches", () => {
  it("letter forms, marks, digits, case and accents", () => {
    for (const q of ["احمد", "أحمد", "أَحْمَد", "إحمد", "AHMAD", "٢٤", "24", "۲۴", "", "  "]) expect(searchMatches(["أحمد Ahmad 24"], q), q).toBe(true);
    expect(searchMatches(["عباية سوداء"], "عبايه")).toBe(true);
    expect(searchMatches(["ليلى"], "ليلي")).toBe(true);
    expect(searchMatches(["Café"], "cafe")).toBe(true);
    expect(searchMatches(["قميص أزرق"], "ازرق قميص")).toBe(true);
    expect(searchMatches(["أحمد", undefined], "سارة")).toBe(false);
  });
});

describe("orderMatches", () => {
  const o = { id: 1234, customer: "أحمد عودة", phone: "0791112223", email: "sa***@gmail.com" };
  it("the number, the name and the phone, in either digits", () => {
    for (const q of ["1234", "١٢٣٤", "#١٢٣٤", "۱۲", "احمد", "عوده", "٠٧٩١١١", "0791112223", "gmail"]) expect(orderMatches(o, q), q).toBe(true);
    for (const q of ["٩٩", "سارة", "sara"]) expect(orderMatches(o, q), q).toBe(false);
  });
});

describe("Diwan", () => {
  it("a store number in Arabic digits; %, _ and \\ stay ordinary letters", () => {
    expect(readStoreNumber("#٤٨٢١٣")).toBe(48213);
    expect(foldLike("١٠٠٪_أ\\")).toBe("%100٪\\_ا\\\\%");
    expect(foldLike("100%")).toBe("%100\\%%");
    expect(foldText("ـ")).toBe("");
    expect(foldLike("ـ")).toBe("%ـ%");
  });
});
