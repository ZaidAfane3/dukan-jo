/* A ticket's unsent reply (ticketDrafts.ts): kept per ticket and per staff member, sent once, and only what was sent goes. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { forgetTicketDrafts, leftAfter, readDraft, saveDraft, sendingNow, sendOnce } from "./ticketDrafts";

const kept = new Map<string, string>();
vi.stubGlobal("sessionStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
const ME = "a@example.test";
const none = { text: "", note: false, pics: [] };

describe("a ticket's draft", () => {
  beforeEach(() => {
    vi.useRealTimers();
    forgetTicketDrafts();
  });

  it("is kept per ticket, with its mode and pictures, and gone once empty", () => {
    saveDraft(ME, 1001, { text: "Hello", note: false, pics: ["p1"] });
    saveDraft(ME, 1002, { text: "Only us", note: true, pics: [] });
    expect(readDraft(ME, "1001")).toEqual({ text: "Hello", note: false, pics: ["p1"] });
    expect(readDraft(ME, 1002)).toEqual({ text: "Only us", note: true, pics: [] });
    expect(readDraft(ME, 1003)).toEqual(none);
    saveDraft(ME, 1001, none);
    expect(readDraft(ME, 1001)).toEqual(none);
    expect(readDraft(ME, 1002).text).toBe("Only us");
  });

  it("is never another staff member's, goes at sign-out and after 12 hours", () => {
    saveDraft(ME, 1, { text: "Mine", note: false, pics: ["p"] });
    expect(readDraft("b@example.test", 1)).toEqual(none);
    saveDraft(ME, 1, { text: "Mine", note: false, pics: ["p"] });
    forgetTicketDrafts();
    expect(kept.size).toBe(0);
    expect(readDraft(ME, 1)).toEqual(none);
    vi.useFakeTimers();
    saveDraft(ME, 1, { text: "Old", note: false, pics: [] });
    vi.advanceTimersByTime(12 * 3600_000 + 1);
    expect(readDraft(ME, 1).text).toBe("");
  });

  it("broken storage keeps nothing and never throws", () => {
    for (const raw of ["{", "null", "[]", '{"who":"a@example.test"}', '{"who":"a@example.test","items":{"1":null,"2":{"text":3}}}']) {
      kept.set("diwan-ticket-drafts", raw);
      expect(readDraft(ME, 1)).toEqual(none);
    }
  });

  it("only what was sent goes: words and pictures added since stay", () => {
    const sent = { text: "Hello", note: false, pics: ["a", "a"] };
    expect(leftAfter(sent, sent)).toEqual(none);
    expect(leftAfter({ text: "Hello\n\nand this", note: false, pics: ["a", "a", "a", "b"] }, sent)).toEqual({ text: "and this", note: false, pics: ["a", "b"] });
    expect(leftAfter({ text: "Another", note: true, pics: [] }, sent)).toEqual({ text: "Another", note: true, pics: [] });
  });

  it("one send at a time per ticket; a retry of the same words has the same key, a new message a new one", async () => {
    const used: string[] = [];
    let end = (_ok: boolean) => {};
    const run = (key: string) => (used.push(key), new Promise<boolean>((r) => (end = r)));
    const first = sendOnce(7, { body: "Hi" }, run);
    expect(sendOnce(7, { body: "Hi" }, run)).toBeNull();
    expect(sendingNow("7")).not.toBeNull();
    end(false);
    expect(await first).toBe(false);
    expect(sendingNow(7)).toBeNull();
    for (const [body, ok] of [["Hi", true], ["Hi", false], ["Hi there", true]] as const) {
      const p = sendOnce(7, { body }, run);
      end(ok);
      await p;
    }
    expect(used[1]).toBe(used[0]);
    expect(new Set(used).size).toBe(3);
    const broken = sendOnce(8, "x", async () => Promise.reject(new Error("no")));
    await expect(broken).rejects.toThrow("no");
    expect(sendingNow(8)).toBeNull();
  });
});
