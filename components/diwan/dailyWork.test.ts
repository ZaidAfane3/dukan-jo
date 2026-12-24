/* Diwan's daily work: every form asks before what is typed is lost, a plan goes by what its form showed, and a cut file
   says so. */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { cutNote, EXPORT_MAX } from "./exportCut";

const root = path.resolve(__dirname, "../..");
const read = (f: string) => readFileSync(path.join(root, f), "utf8").replace(/\r\n/g, "\n");
const tsx = (d: string) => readdirSync(path.join(root, d), { recursive: true }).map((f) => `${d}/${String(f).replace(/\\/g, "/")}`).filter((f) => f.endsWith(".tsx") && !f.endsWith(".test.tsx"));
const part = (s: string, from: string, to: string) => s.slice(s.indexOf(from), s.indexOf(to, s.indexOf(from) + 1));
const GUARD = /use(Unsaved|LeaveGuard|LeaveCheck)\(/;

describe("the unsaved question in Diwan", () => {
  it("every file with a text area has a guard", () => {
    const all = [...tsx("app/diwan"), ...tsx("components/diwan")].filter((f) => read(f).includes("<textarea"));
    expect(all.length).toBeGreaterThan(10);
    /* a settings card is guarded by its useSaver */
    expect(read("app/diwan/(console)/settings/parts.tsx")).toMatch(GUARD);
    expect(all.filter((f) => !GUARD.test(read(f)) && !/ from "\.\/parts"[^]*useSaver\(/.test(read(f)))).toEqual([]);
  });

  const forms: [string, string, string][] = [
    ["app/diwan/(console)/complaints/page.tsx", "function ReportForm", "function AddReport"],
    ["app/diwan/(console)/complaints/page.tsx", "function AddReport", "\n}\n"],
    ["app/diwan/(console)/documents/page.tsx", "function DocCard", "\n}\n"],
    ["app/diwan/(console)/shops/[id]/page.tsx", "function ActionPanel", "\n}\n"],
    ["app/diwan/(console)/staff/page.tsx", "function FixEmailDialog", "\n}\n"],
    ["app/diwan/(console)/staff/page.tsx", "function AddForm", "\n}\n"],
    ["components/diwan/ShopNotes.tsx", "function ShopNotes", "\n}\n"],
    ["components/diwan/PaymentEdit.tsx", "function EditPaymentDialog", "\n}\n"],
    ["components/diwan/ShipOrders.tsx", "function NotDelivered", "\n}\n"],
    ["components/diwan/StaffEmail.tsx", "function ChangeEmailDialog", "\n}\n"],
    ["components/diwan/MediaTakedown.tsx", "function MediaTakedown", "\n}\n"],
    ["components/diwan/pastRuns.tsx", "function StartAgain", "\n}\n"],
    ["components/diwan/dialogs.tsx", "function TextDialog", "\n}\n"],
  ];
  it.each(forms)("%s %s is guarded, never by a password", (f, from, to) => {
    const s = part(read(f), from, to);
    const call = s.split("\n").find((l) => GUARD.test(l));
    expect(call).toBeTruthy();
    expect(call).not.toMatch(/password/i);
  });

  it("its Cancel, Escape and backdrop go through the question", () => {
    for (const [f, from] of [["components/diwan/PaymentEdit.tsx", "function EditPaymentDialog"], ["components/diwan/ShipOrders.tsx", "function NotDelivered"], ["app/diwan/(console)/staff/page.tsx", "function FixEmailDialog"]]) {
      const s = part(read(f), from, "\n}\n");
      expect(s).toContain("leave(onClose)");
      expect(s).not.toMatch(/on(Close|Click)=\{onClose\}/);
    }
    expect(read("app/diwan/(console)/shops/[id]/page.tsx")).not.toMatch(/\(\) => setPanel\((?!p\))/);
  });
});

it("the plan and payment forms send the plan they opened with, not the one loaded since", () => {
  const s = part(read("app/diwan/(console)/shops/[id]/page.tsx"), "function ActionPanel", "\n}\n");
  expect(s).toContain("useState({ plan: sh.plan, paidUntil: sh.plan_paid_until, day: sh.plan_day })");
  expect(s.match(/sh\.plan_paid_until/g)).toHaveLength(2);
  expect(s).not.toMatch(/was: \{ plan: sh\./);
});

describe("a CSV file cut at the limit", () => {
  const en = (x: string) => x, ar = (_: string, x: string) => x;
  it("says how many it holds and how many match", () => {
    for (const t of [en, ar]) {
      const c = cutNote(t, EXPORT_MAX, 25_000)!;
      expect(c.body).toContain("20,000");
      expect(c.body).toContain("25,000");
      expect(c.title + c.body).not.toMatch(/[\u2013\u2014]/);
    }
  });
  it("says nothing of a whole file", () => {
    expect(cutNote(en, EXPORT_MAX, EXPORT_MAX)).toBeNull();
    expect(cutNote(en, 3, 3)).toBeNull();
    /* one more came between the two reads */
    expect(cutNote(en, 3, 4)).toBeNull();
  });
});
