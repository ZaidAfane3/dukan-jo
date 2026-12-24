/* The Reports page's Payments ring counts other orders than the Orders card (paid in the period or still to be paid,
   beside every order placed): its "?" says so in both languages, and the Wallet says whose orders it counts. */
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { reportsCopy } from "./reportsContent";

const src = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

it("the Payments card shows its note, in Arabic and English", () => {
  expect(src("./ReportsOverview.tsx")).toContain("<HelpTip info={{ title: w.payments, desc: w.paymentsNote }} />");
  expect(reportsCopy.en.paymentsNote).toContain("differ from the Orders card");
  expect(reportsCopy.ar.paymentsNote).toContain("«الطلبات»");
  expect(reportsCopy.en.paymentsNote + reportsCopy.ar.paymentsNote).not.toMatch(/[\u2013\u2014]/);
});

it("the Wallet says it is for the online store's orders", () => {
  expect(src("./Wallet.tsx")).toContain("For your online store's orders only. Orders you added yourself are in Reports.");
});
