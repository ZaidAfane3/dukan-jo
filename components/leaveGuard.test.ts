/* The leave guard (leaveGuard.ts): what asks, what doesn't, and that every form of the dashboard uses it. */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addLeaveForm, answerLeave, leaveAsking, leaveBusy, leaveFirst, leaveFree, leaveHeld, leaveReleased, onLeaveChange, type LeaveForm } from "./leaveGuard";

const offs: (() => void)[] = [];
const form = (s: { dirty?: boolean; busy?: boolean; own?: LeaveForm["own"] } = {}) => {
  const f = { state: s, dirty: () => !!s.dirty, busy: () => !!s.busy, own: s.own };
  offs.push(addLeaveForm(f));
  return f;
};

/* each test a while after the one before, so a "yes" given there is over */
let at = 1_000_000;
beforeEach(() => void vi.useFakeTimers({ now: (at += 60_000) }));
afterEach(() => {
  answerLeave(false);
  offs.splice(0).forEach((f) => f());
  vi.useRealTimers();
});

describe("leaving a form", () => {
  it("nothing changed: leaves at once, never asks", () => {
    const f = form();
    const go = vi.fn();
    leaveFirst(go, f);
    leaveFirst(go);
    expect(go).toHaveBeenCalledTimes(2);
    expect(leaveAsking()).toBeNull();
    expect(leaveHeld()).toBe(false);
  });

  it("changed: Cancel keeps it, Yes leaves once", () => {
    const f = form({ dirty: true });
    const go = vi.fn();
    leaveFirst(go, f);
    expect(leaveAsking()).not.toBeNull();
    answerLeave(false);
    expect(go).not.toHaveBeenCalled();
    leaveFirst(go, f);
    answerLeave(true);
    answerLeave(true);
    expect(go).toHaveBeenCalledTimes(1);
    /* only the form closed: the page's own exits still ask */
    expect(leaveReleased()).toBe(false);
  });

  it("a form's own sentence goes with the question, only while that form is what it asks about", () => {
    const words = { en: "These codes won't be shown again.", ar: "لن تظهر الرموز مرة أخرى." };
    const codes = { dirty: true };
    offs.push(addLeaveForm({ dirty: () => codes.dirty, busy: () => false, words }));
    const name = form({ dirty: true });
    leaveFirst(() => {});
    expect(leaveAsking()?.about.find((f) => f.words)?.words).toBe(words);
    answerLeave(false);
    /* closing the other form asks about that one alone */
    leaveFirst(() => {}, name);
    expect(leaveAsking()?.about.some((f) => f.words)).toBe(false);
    answerLeave(false);
    /* copied or saved: nothing left to say about them */
    codes.dirty = false;
    leaveFirst(() => {});
    expect(leaveAsking()?.about).toEqual([name]);
  });

  it("a clean form closes without asking about another one", () => {
    form({ dirty: true });
    const go = vi.fn();
    leaveFirst(go, form());
    expect(go).toHaveBeenCalledTimes(1);
  });

  it("leaving the page asks once, then asks again if the page is still there later", () => {
    form({ dirty: true });
    const go = vi.fn();
    leaveFirst(go);
    answerLeave(true);
    leaveFirst(go);
    expect(go).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(5_000);
    leaveFirst(go);
    expect(go).toHaveBeenCalledTimes(2);
    expect(leaveAsking()).not.toBeNull();
  });

  it("a message on its way: nothing closes it, even before its answer", () => {
    const f = form({ dirty: true, busy: true });
    const go = vi.fn();
    leaveFirst(go, f);
    leaveFirst(go);
    expect(go).not.toHaveBeenCalled();
    expect(leaveAsking()).toBeNull();
    expect(leaveHeld()).toBe(true);
  });

  it("a log out waits for a message on its way, at most so long, and asks only about what is left", async () => {
    const s = { dirty: true, busy: true };
    const f = form(s);
    let free = 0;
    void leaveFree(5_000).then(() => free++);
    await vi.advanceTimersByTimeAsync(1_000);
    expect([free, leaveBusy()]).toEqual([0, true]);
    Object.assign(s, { dirty: false, busy: false });
    /* any form's news is heard */
    offs.push(addLeaveForm({ dirty: () => false, busy: () => false }));
    await vi.advanceTimersByTimeAsync(0);
    expect([free, leaveBusy()]).toEqual([1, false]);
    const go = vi.fn();
    leaveFirst(go);
    expect(go).toHaveBeenCalled();
    s.busy = true;
    void leaveFree(5_000).then(() => free++);
    await vi.advanceTimersByTimeAsync(5_000);
    expect([free, f.busy()]).toEqual([2, true]);
  });

  it("saved or gone while the question is open: the question goes, nothing is left behind", () => {
    const heard = vi.fn();
    offs.push(onLeaveChange(heard));
    const f = form({ dirty: true });
    const go = vi.fn();
    leaveFirst(go, f);
    offs.splice(1).forEach((x) => x());
    expect(leaveAsking()).toBeNull();
    expect(go).not.toHaveBeenCalled();
    expect(heard).toHaveBeenCalled();
  });

  it("a form with its own question asks with it", () => {
    const own = vi.fn();
    form({ dirty: true, own });
    const go = vi.fn();
    leaveFirst(go);
    expect(own).toHaveBeenCalledWith(go);
    expect(leaveAsking()).toBeNull();
    expect(leaveHeld()).toBe(false);
  });
});

describe("the dashboard's forms", () => {
  const dir = path.resolve(__dirname);
  const read = (f: string) => readFileSync(path.join(dir, f), "utf8");
  /* the page editor and a new ticket ask with a question of their own; the designer is not a dashboard page */
  const guarded = ["CampaignForm", "CartAutoReminders", "CloseAccount", "CustomDomainCard", "CustomerEmails", "CustomerMail", "Dashboard", "Delivery", "DiscountForm", "InfoPages", "InstagramReview", "Invoices", "MyThemes", "Onboarding", "OnboardingContact", "OnboardingDelivery", "OnboardingLink", "OnboardingProduct", "OnboardingStore", "OrderBoard", "OrderReturnOpen", "OrderReturns", "Orders", "ProductCategories", "Products", "ReportsPanels", "Settings", "StoreLink", "Support", "SupportThread"];
  it.each(guarded)("%s asks before what is typed is lost", (f) => {
    expect(read(`${f}.tsx`)).toMatch(/use(LeaveGuard|OwnLeave)\(/);
  });
  it("one that stays open after its save asks again as soon as the save is answered, not once the button is done saying so", () => {
    expect(read("Invoices.tsx")).toContain('useLeaveGuard(dirty, saving.state === "loading")');
  });
  it("a page with a text area is one of them", () => {
    /* never opens today («قريبًا») */
    const not = ["Reminders.tsx"];
    const all = readdirSync(dir).filter((f) => f.endsWith(".tsx") && !f.endsWith(".test.tsx") && !not.includes(f) && read(f).includes("<textarea"));
    expect(all.filter((f) => !guarded.includes(f.slice(0, -4)))).toEqual([]);
  });
  it("only one guard: no page keeps a watch of its own", () => {
    const own = readdirSync(dir, { recursive: true }).map((f) => String(f).replace(/\\/g, "/")).filter((f) => /(?<!\.test)\.tsx?$/.test(f) && read(f).includes('addEventListener("beforeunload"')).sort();
    expect(own).toEqual(["InfoPages.tsx", "Support.tsx", "designer/Designer.tsx", "heldSend.tsx", "leaveWatch.ts", "store/memory.ts"]);
  });
  it("the search, the bell, the account menu and the toasts go through it", () => {
    for (const f of ["GlobalSearch.tsx", "DashboardBar.tsx", "ProfileMenu.tsx", "dash/Toast.tsx"]) expect(read(f)).toContain("leaveFirst(");
  });
});
