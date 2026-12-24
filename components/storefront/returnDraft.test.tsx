/* The return form when its access ends while it is open (ReturnRequest.tsx): a new code goes on with the same form, for
   the same order only */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CustomerOrder } from "@/server/returns";
import { draftFor, Find, OrderView, sendReturn, type Draft } from "./ReturnRequest";

const line = (i: number, left = 3, ok = true) => ({ i, name: `Oud ${i}`, qty: 3, left, price: 10, ok });
const order = (x: Partial<CustomerOrder> = {}): CustomerOrder => ({ number: 1042, until: Date.now() + 86_400_000, days: 7, mail: true, state: "ok", lines: [line(0), line(1)], returns: [], ...x });
const photo = "data:image/jpeg;base64,AAAA";
const draft: Draft = { slug: "rose", number: 1042, picked: { 0: 2, 1: 1 }, reason: "size", note: "Too small for me", photos: [photo] };
const answers = (...list: [number, unknown][]) => {
  const f = vi.fn(async (_url: string, _init: { body: string }) => {
    const [status, body] = list.shift() ?? [500, {}];
    return new Response(JSON.stringify(body), { status });
  });
  vi.stubGlobal("fetch", f);
  return f;
};
afterEach(() => vi.unstubAllGlobals());

describe("sending the form", () => {
  it("access that ended asks for a new code, by the link or signed in, never 'try again'", async () => {
    for (const who of [{ token: "x".repeat(43) }, { number: 1042 }]) {
      answers([404, { result: "none" }]);
      expect(await sendReturn("rose", who, draft)).toEqual({ lost: true });
      answers([409, { result: "late" }], [404, { result: "none" }]);
      expect(await sendReturn("rose", who, draft)).toEqual({ lost: true });
    }
  });
  it("a request saved before, and a real failure, are said as they are", async () => {
    const now = order({ state: "open" });
    const f = answers([409, { result: "open" }], [200, { result: "ok", order: now }]);
    expect(await sendReturn("rose", { number: 1042 }, { ...draft, picked: { 0: 2, 1: 0 } })).toEqual({ order: now });
    expect(JSON.parse(f.mock.calls[0][1].body)).toEqual({ number: 1042, lines: [{ i: 0, q: 2 }], reason: "size", note: "Too small for me", photos: [photo] });
    for (const [status, body, error] of [[429, {}, "slow"], [503, { result: "full" }, "full"], [400, { result: "photos" }, "photoBad"], [503, {}, "failed"]] as const) {
      answers([status, body]);
      expect(await sendReturn("rose", { number: 1042 }, draft)).toEqual({ error });
    }
    /* no answer at all: said as no connection, never thrown at the page */
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("offline"))));
    expect(await sendReturn("rose", { number: 1042 }, draft)).toEqual({ error: "net" });
    answers([409, { result: "late" }], [429, {}]);
    expect(await sendReturn("rose", { number: 1042 }, draft)).toEqual({ error: "slow" });
  });
});

describe("the kept form", () => {
  it("comes back for the same order of the same store only, with what can still be returned", () => {
    expect(draftFor(draft, "rose", order())).toEqual(draft);
    expect(draftFor(draft, "rose", order({ number: 1043 }))).toBeNull();
    expect(draftFor(draft, "lily", order())).toBeNull();
    expect(draftFor(draft, "rose", order({ lines: [line(0, 1), line(1, 3, false)] }))?.picked).toEqual({ 0: 1 });
  });
  const view = (d: Draft | null) =>
    renderToStaticMarkup(<OrderView slug="rose" lang="en" prices="en" compact order={order()} who={{ number: 1042 }} policy={null} just={false} draft={d} onOrder={() => {}} onLost={() => {}} />);
  it("is drawn with the picks, the reason, the note and the photos; none without it", () => {
    const html = view(draft);
    expect(html).toContain("2 of 3");
    expect(html).toContain("Too small for me");
    expect(html).toContain(photo);
    expect(html.match(/aria-checked="true"/g)).toHaveLength(1);
    const empty = view(null);
    for (const x of ["2 of 3", "Too small for me", photo, 'aria-checked="true"']) expect(empty).not.toContain(x);
  });
  it("the code step says why, with the number filled in, in both languages", () => {
    const find = (lang: "ar" | "en") => renderToStaticMarkup(<Find slug="rose" lang={lang} ended="lost" number="1042" setNumber={() => {}} onFound={() => {}} />);
    expect(find("en")).toContain("still kept");
    expect(find("ar")).toContain("ما زال محفوظًا");
    for (const l of ["ar", "en"] as const) {
      expect(find(l)).toContain('value="1042"');
      expect(find(l)).not.toMatch(/[\u2013\u2014]/);
    }
  });
});
