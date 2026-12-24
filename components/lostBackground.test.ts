/* A background whose file is not in this browser any more: which files the clean-up may take, and that the design is
   never saved naming one nobody can see. And how long a call that sends a file may take. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const here = { file: undefined as Blob | undefined, state: "gone" as "here" | "gone" | "elsewhere" | "unknown" };
vi.mock("./demoSandbox", async (real) => ({ ...(await real<typeof import("./demoSandbox")>()), demoActive: () => false, signedInAs: () => "a@b.co" }));
vi.mock("./storefront/mediaStore", async (real) => ({ ...(await real<typeof import("./storefront/mediaStore")>()), getMedia: async () => here.file, markMedia: async () => {}, mediaHere: async () => here.state }));

const { picturesOutOf } = await import("./media");
const { leftOverFiles } = await vi.importActual<typeof import("./storefront/mediaStore")>("./storefront/mediaStore");
const { FILE_TIMEOUT, merchantCall } = await import("./merchantApi");
const { words } = await import("./SaveNotice");

const said: string[] = [];
const design = (bg: object) => JSON.stringify({ header: { a: 1 }, pageBackground: { kind: "image", media: "bg-mabc12340", name: "x.jpg", size: 9, veil: 70, ...bg } });
const save = async (value: string, key = "seen-storefront") => JSON.parse(await picturesOutOf(key, value));

beforeEach(() => {
  here.file = undefined;
  here.state = "gone";
  said.length = 0;
  vi.stubGlobal("window", { dispatchEvent: (e: CustomEvent) => said.push(e.detail.what), location: { pathname: "/design", search: "" } });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("saving a design whose background file is gone", () => {
  it("goes without it, and he is told in both languages", async () => {
    expect(await save(design({}))).toEqual({ header: { a: 1 }, pageBackground: { kind: "none", media: "", name: "", size: 0, veil: 70 } });
    expect(said).toEqual(["background-gone"]);
    for (const l of ["ar", "en"] as const) expect(words[l]["background-gone"]).toBeTruthy();
  });
  it("one hidden under a colour goes quietly", async () => {
    expect((await save(design({ kind: "none", was: "image" }))).pageBackground.media).toBe("");
    expect(said).toEqual([]);
  });
  it("storage that can't be read, a draft or a saved theme, and a file on the server change nothing", async () => {
    here.state = "unknown";
    expect((await save(design({}))).pageBackground.media).toBe("bg-mabc12340");
    here.state = "gone";
    expect((await save(design({}), "seen-design-draft")).pageBackground.media).toBe("bg-mabc12340");
    expect((await save(design({ media: "/media/" + "a".repeat(24) }))).pageBackground.kind).toBe("image");
    expect(said).toEqual([]);
  });
});

it("clears only old background files that nothing names", () => {
  const now = Date.now();
  const id = (days: number, n: number) => `bg-${(now - days * 86_400_000).toString(36)}${n}`;
  const [named, old, fresh] = [id(9, 1), id(9, 2), id(0.5, 3)];
  const all = [named, old, fresh, "photo-1", "bg-x", `mark:${old}`];
  expect(leftOverFiles(all, [`{"media":"${named}"}`], now, new Set([named, old, fresh]))).toEqual([old]);
  /* the server never got it: the only copy stays 60 days */
  expect(leftOverFiles(all, [], now, new Set())).toEqual([]);
  expect(leftOverFiles([id(59, 4), id(61, 5)], [], now, new Set())).toEqual([id(61, 5)]);
});

it("a file gets 120 seconds, anything else 15", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", (_: string, o: { signal: AbortSignal }) => new Promise((_ok, no) => o.signal.addEventListener("abort", () => no(new Error("stopped")))));
  const ended: string[] = [];
  void merchantCall("/x", "POST", {}).then(() => ended.push("call"));
  void merchantCall("/y", "POST", {}, { wait: FILE_TIMEOUT }).then(() => ended.push("file"));
  await vi.advanceTimersByTimeAsync(15_100);
  expect(ended).toEqual(["call"]);
  await vi.advanceTimersByTimeAsync(100_000);
  expect(ended).toEqual(["call"]);
  await vi.advanceTimersByTimeAsync(5_000);
  expect(ended).toEqual(["call", "file"]);
});
