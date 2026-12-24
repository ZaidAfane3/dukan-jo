/* The store's room for pictures, or what it may send in a day, is used up: a new photo is not taken, and the form says so
   (it is never kept inside the product list or the setup); one already inside goes on being saved there, in silence. And
   a list too big for the server is made to fit without losing his other changes. */
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("./demoSandbox", async (real) => ({ ...(await real<typeof import("./demoSandbox")>()), demoActive: () => false, signedInAs: () => "a@b.co" }));
/* a moving GIF is sent as it is, so no canvas is needed */
vi.mock("./safe", async (real) => ({ ...(await real<typeof import("./safe")>()), checkImage: async () => ({ kind: "gif", w: 9, h: 9, animated: true }) }));
const { keepNewPicture, picturesOutOf, sendNewPicture } = await import("./media");
const { pictureLimitWords } = await import("./mediaRules");
const { fitList } = await import("./listMerge");
const { words } = await import("./SaveNotice");

const said: string[] = [];
let answer: () => Response;
const url = `/media/${"a".repeat(24)}`;
const limit = (result: string) => () => new Response(JSON.stringify({ result }), { status: 409 });
const picture = (s: string) => `data:image/gif;base64,${btoa(s)}`;

beforeEach(() => {
  said.length = 0;
  vi.stubGlobal("window", { dispatchEvent: (e: CustomEvent) => said.push(e.detail.what), location: { pathname: "/products", search: "" }, localStorage: {}, sessionStorage: {} });
  vi.stubGlobal("fetch", vi.fn(async () => answer()));
});
afterEach(() => vi.unstubAllGlobals());

it.each(["full", "day"] as const)("no room (%s): a new picture is told to the form, and taken once there is room", async (why) => {
  const p = picture(`new-${why}`);
  answer = limit(why);
  expect(await keepNewPicture(p, "product")).toEqual({ problem: why });
  expect(said).toEqual([]);
  answer = () => new Response("{}", { status: 503 });
  expect(await keepNewPicture(p, "product")).toEqual({ url: p });
  answer = () => new Response(JSON.stringify({ result: "ok", url }));
  expect(await keepNewPicture(p, "product")).toEqual({ url });
  answer = limit(why);
  expect(await keepNewPicture(p, "product")).toEqual({ url });
});

it("where only an address can be kept, whatever stopped it is told, and it is sent again after", async () => {
  const p = picture("address");
  answer = () => { throw new TypeError("Failed to fetch"); };
  expect(await sendNewPicture(p, "logo")).toEqual({ problem: "offline" });
  answer = limit("full");
  expect(await sendNewPicture(p, "logo")).toEqual({ problem: "full" });
  answer = () => new Response(JSON.stringify({ result: "ok", url }));
  expect(await sendNewPicture(p, "logo")).toEqual({ url });
  expect(await sendNewPicture(url, "logo")).toEqual({ url });
  expect(said).toEqual([]);
});

it("a picture already inside a list stays there in silence, and moves out once there is room", async () => {
  const list = JSON.stringify([{ id: 1, images: [picture("old".repeat(900))] }]);
  answer = limit("full");
  expect(await picturesOutOf("seen-products", list)).toBe(list);
  expect(said).toEqual([]);
  answer = () => new Response(JSON.stringify({ result: "ok", url }));
  expect(JSON.parse(await picturesOutOf("seen-products", list))[0].images).toEqual([url]);
});

it("the words are there in both languages, with no long dashes", () => {
  for (const l of ["ar", "en"] as const) for (const w of ["full", "day"] as const) for (const t of [pictureLimitWords[l][w], words[l][`media-${w}`]]) expect(t).toMatch(/^[^\u2013\u2014]{20,}$/);
});

it("a list too big: what made it grow goes back, the rest of his changes stay", () => {
  const item = (id: number, x: string, price = 1) => ({ id, price, x });
  const server = JSON.stringify([item(1, "a"), item(2, "b".repeat(500)), item(3, "c")]);
  /* a big one added, one grown, one priced, one deleted that made room */
  const mine = JSON.stringify([item(4, "d".repeat(900)), item(1, "a", 7), item(2, "b".repeat(700))]);
  const fit = JSON.parse(fitList(mine, server, server.length)) as { id: number; price: number }[];
  expect(fit.map((x) => [x.id, x.price])).toEqual([[1, 7], [2, 1]]);
  expect(fitList(mine, server, 5_000)).toBe(mine);
  expect(fitList(mine, server, 10)).toBe(server);
  expect(fitList("not a list", server, 5_000)).toBe(server);
  expect(fitList(mine, null, 20)).toBe("[]");
});
