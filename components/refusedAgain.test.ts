/* A save the server refuses for good while this browser keeps the copy (too big, not valid): pressing Save again with
   nothing changed sends that copy again. It used to say "Saved" with nothing sent, as writing the same copy is no change
   (demoSandbox.ts). A page writing it again on its own sends nothing. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import "./oldEngineKeys";

class FakeStorage {
  kept = new Map<string, string>();
  get length() {
    return this.kept.size;
  }
  key(i: number) {
    return [...this.kept.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.kept.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.kept.set(k, String(v));
  }
  removeItem(k: string) {
    this.kept.delete(k);
  }
}
const local = new FakeStorage();
const win = Object.assign(new EventTarget(), { localStorage: local, sessionStorage: new FakeStorage(), location: new URL("https://x.test/orders/invoices") });
const doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
Object.assign(globalThis, { Storage: FakeStorage, localStorage: local, sessionStorage: win.sessionStorage, window: win, document: doc });
const ME = "a@x.com";
local.setItem("bastah-account", ME);

let discount: object = { id: "a", code: "AAA", kind: "percent", value: 5 };
let status = 413;
const sent: Record<string, string>[] = [];
/* the changes that go one at a time (store/memory.ts) */
const changes: unknown[] = [];
vi.stubGlobal("fetch", async (url: string, o?: { body?: string }) => {
  if (url.startsWith("/api/store/kinds")) return new Response(JSON.stringify({ result: "ok", rev: 0, values: { goal: { amount: 0 }, invoice: {}, discounts: [discount] }, versions: { goal: "", invoice: "", discounts: "d0" } }), { status: 200 });
  if (url.startsWith("/api/store/change/")) {
    const [c] = (JSON.parse(o?.body ?? "{}") as { do: { kind: string; id?: string; set: object }[] }).do;
    changes.push(c.set);
    if (c.kind === "discounts" && status === 200) {
      discount = { ...discount, ...c.set };
      return new Response(JSON.stringify({ result: "ok", rev: changes.length, values: {}, versions: { discounts: { from: "d0", to: "d1" } }, items: { discounts: [{ id: c.id, at: 0, value: discount }] } }), { status });
    }
    return new Response(JSON.stringify(status === 200 ? { result: "ok", rev: changes.length, values: { [c.kind]: c.set }, versions: { [c.kind]: { from: "", to: "v1" } } } : { result: "too-big" }), { status });
  }
  if (url !== "/api/store") return new Response("{}", { status: 200 });
  sent.push((JSON.parse(o?.body ?? "{}") as { set: Record<string, string> }).set);
  return new Response(JSON.stringify({ result: status === 200 ? "ok" : "too-big" }), { status });
});

const { installAccounts, signInAs } = await import("./demoSandbox");
const { sendNow } = await import("./serverSync");
installAccounts();
signInAs(ME);

describe("Save again after the server refused it", () => {
  beforeEach(() => {
    sent.length = 0;
  });
  it("sends the same copy again, and says saved only once the server kept it", async () => {
    localStorage.setItem("seen-themes", "A");
    status = 413;
    expect(await sendNow()).toBe("refused");
    localStorage.setItem("seen-themes", "A");
    expect(await sendNow()).toBe("refused");
    status = 200;
    localStorage.setItem("seen-themes", "A");
    expect(await sendNow()).toBe("ok");
    expect(sent).toEqual([{ "seen-themes": "A" }, { "seen-themes": "A" }, { "seen-themes": "A" }]);
    /* kept now: the same copy again is no change */
    localStorage.setItem("seen-themes", "A");
    expect(await sendNow()).toBe("ok");
    expect(sent).toHaveLength(3);
  });
  it("another form's Save does not send it when its page did not write it again", async () => {
    status = 413;
    localStorage.setItem("seen-themes", "B");
    expect(await sendNow()).toBe("refused");
    status = 200;
    localStorage.setItem("seen-example", "5");
    expect(await sendNow()).toBe("ok");
    expect(sent).toEqual([{ "seen-themes": "B" }, { "seen-example": "5" }]);
  });
  it("a page that writes it again when it hears of the refusal never loops", async () => {
    const again = () => localStorage.setItem("seen-themes", "C");
    win.addEventListener("bastah-save-refused", again);
    status = 413;
    localStorage.setItem("seen-themes", "C");
    expect(await sendNow()).toBe("refused");
    await new Promise((r) => setTimeout(r, 1_000));
    win.removeEventListener("bastah-save-refused", again);
    expect(sent).toHaveLength(1);
  });
});

describe("the forms saved with the account's data", () => {
  it.each(["Delivery", "InfoPages", "MyThemes", "Products", "designer/Designer"])("%s knows its last save was refused (useSendSave.ts)", (f) => {
    const code = readFileSync(path.join(__dirname, `${f}.tsx`), "utf8");
    expect(code).toContain("useSendSave()");
    expect(code).not.toContain('(await sendNow()) === "ok"');
  });
});

describe("the forms that send one change (store/memory.ts)", () => {
  /* the copy refused above goes first, so nothing of the account's own saves is left */
  beforeAll(async () => {
    status = 200;
    expect(await sendNow()).toBe("ok");
  });
  it.each([
    ["goal", { amount: 5 }],
    ["invoice", { thanksText: "Mine" }],
  ] as const)("%s refused: Save again sends it again, and it is saved only once the server kept it", async (kind, typed) => {
    const { change, kindNow, ready } = await import("./store/memory");
    await ready(kind);
    const was = kindNow(kind)!;
    const mine = { ...was, ...typed };
    changes.length = sent.length = 0;
    for (status of [413, 400]) {
      expect(await change(kind, was, mine)).toEqual({ result: "refused", code: "too-big" });
      expect(kindNow(kind)).toEqual(was);
    }
    status = 200;
    expect(await change(kind, was, mine)).toEqual({ result: "ok", data: {} });
    expect(kindNow(kind)).toMatchObject(typed);
    expect(changes).toEqual([typed, typed, typed]);
    /* kept now: the same again is no change */
    expect(await change(kind, kindNow(kind)!, mine)).toEqual({ result: "ok", data: {} });
    expect(changes).toHaveLength(3);
    /* nothing of it went with the account's own saves, nor will */
    expect(await sendNow()).toBe("ok");
    expect(sent).toEqual([]);
  });
  it("a discount refused: Save again sends it again, and it is changed only once the server kept it", async () => {
    const { kindNow, ready, setItem } = await import("./store/memory");
    await ready("discounts");
    const [was] = kindNow("discounts")!;
    const mine = { ...was, value: 8 };
    changes.length = sent.length = 0;
    for (status of [413, 400]) {
      expect(await setItem("discounts", was, mine)).toEqual({ result: "refused", code: "too-big" });
      expect(kindNow("discounts")).toEqual([was]);
    }
    status = 200;
    expect(await setItem("discounts", was, mine)).toMatchObject({ result: "ok" });
    expect(kindNow("discounts")![0].value).toBe(8);
    expect(changes).toHaveLength(3);
    expect(changes[1]).toEqual(changes[0]);
    expect(changes[2]).toEqual(changes[0]);
    expect(await sendNow()).toBe("ok");
    expect(sent).toEqual([]);
  });
  it("DiscountsPage says on the form that its save was refused, and why", () => {
    const code = readFileSync(path.join(__dirname, "DiscountsPage.tsx"), "utf8").replace(/\r\n/g, "\n");
    const at = ["const r = await form.send(() => onSave(", "form.afterSaved(onClose)", "setErr({ code: w.errDup });\n      return toMarked();", "setWhy(notKept[lang][r.result]);"].map((x) => code.indexOf(x));
    expect(at.every((x) => x > 0)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(code.slice(at[0], at[1])).toContain('(o) => o.result === "ok")');
    expect(code.slice(at[0], at[1])).toContain('if (r.result === "ok") return');
    /* no Undo is offered for one that was not kept */
    expect(code.indexOf('offer("saved"')).toBeGreaterThan(code.indexOf('if (o.result !== "ok") return o;'));
    expect(code).toMatch(/\{why && <p role="alert"[^>]*>\{why\}/);
    expect(code).toContain("useLeaveGuard(!form.saved && key(d) !== key(from), form.busy || removing)");
    expect(code).not.toMatch(/useSendSave|sendNow/);
  });
  /* the button never says "Saved", nothing closes and no Undo is offered before the answer is "ok"; why it is not is said
     on the form, and leaving asks while what is typed is not what is saved */
  it.each([
    ["Dashboard", "const r = await goalSaving.send(() => saveChange(", "if (r.result !== \"ok\") return sayGoal(notKept[lang][r.result]);", /\{\(goalOver \|\| goalWhy\) && <p id="goal-e" role="alert"[^>]*>\{goalOver \? amountTooBig\[lang\] : goalWhy\}/, "goalSaving.afterSaved(closeGoal)", "useLeaveGuard(goalOpen && !goalSaving.saved && goalText !=="],
    ["Invoices", "const r = await saving.send(() => saveChange(", "return say(notKept[lang][r.result]);", /\{why && <p role="alert"[^>]*>\{why\}/, "setSaved(now);\n    /* changes typed since stay */", 'useLeaveGuard(dirty, saving.state === "loading")'],
  ] as const)("%s says on the form that its save was refused, and why", (f, sends, says, shown, kept, leaving) => {
    const code = readFileSync(path.join(__dirname, `${f}.tsx`), "utf8").replace(/\r\n/g, "\n");
    const at = [sends, says, kept].map((x) => code.indexOf(x));
    expect(at.every((x) => x > 0)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(code.slice(at[0], at[1])).toContain('(x) => x.result === "ok")');
    expect(code.slice(at[2])).toContain("offerUndo({");
    expect(code).toMatch(shown);
    expect(code).toContain(leaving);
    expect(code).not.toMatch(/useSendSave|sendNow/);
  });
});
