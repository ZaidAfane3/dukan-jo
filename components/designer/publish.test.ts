/* What the designer's Save sends (publish.ts): the design with only what he changed beside it, and a page background that
   is on the server first: one that can't go now stays his unsaved change, and the store keeps the one it has. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const files = new Map<string, Blob>();
const place = { server: true };
vi.mock("../merchantApi", async (real) => ({ ...(await real<typeof import("../merchantApi")>()), onServer: () => place.server }));
vi.mock("../demoSandbox", async (real) => ({ ...(await real<typeof import("../demoSandbox")>()), demoActive: () => false, signedInAs: () => "a@b.co" }));
vi.mock("../storefront/mediaStore", async (real) => ({
  ...(await real<typeof import("../storefront/mediaStore")>()),
  getMedia: async (id: string) => files.get(id),
  mediaGone: async (id: string) => !files.has(id),
}));
vi.mock("../safe", async (real) => ({ ...(await real<typeof import("../safe")>()), checkImage: async () => ({ kind: "mp4", w: 0, h: 0, animated: false }) }));
const { identityChange, identityFromDraft, identityKeptHere, setupIdentity } = await import("./keptIdentity");
const { keepOp, picturesReady, publishOp, workBody } = await import("./publish");
const { holdsBrowserFile } = await import("../store/design");
const { opRule } = await import("../store/ops");
const { readKind } = await import("../store/kinds");
const { defaultConfig } = await import("../storefront/config");
const { designFrom } = await import("../storefront/designFrom");
import type { Kinds } from "../store/kinds";

const saw = readKind("setup", JSON.stringify({ name: "Olive", phone: "0791234567", color: "#112233" })) as Kinds["setup"];
const shown = setupIdentity(saw);
const config = designFrom(defaultConfig);
const page = { id: 40, type: 0 as const, published: true, footer: true, title: { en: "About", ar: "من نحن" }, content: { en: "Hello", ar: "أهلا" }, created: 1 };
const goes = (op: { kind: string; op: string }) => expect(opRule(op.kind as "design", op.op)?.read(JSON.parse(JSON.stringify(op)))).not.toBeNull();

describe("what a Save sends", () => {
  it("the design alone when nothing beside it changed", () => {
    const op = publishOp({ draft: { config, identity: shown }, v: "v1", saw });
    expect(op).toEqual({ op: "publish", kind: "design", id: "main", v: "v1", config, setupWhatsapp: "" });
    goes(op);
  });
  it("only the identity fields he changed, his page changes and the theme it is put on with", () => {
    const pages = { put: [page], gone: [], was: [] };
    const draft = { config, identity: { ...shown, name: " Green ", phone: "790000001" }, theme: "mada" };
    const op = publishOp({ draft, v: "", saw, pages });
    expect(op).toMatchObject({ identity: { was: { name: "Olive", phone: "+962791234567" }, set: { name: "Green", phone: "+962790000001" } }, pages, theme: "mada" });
    goes(op);
    const kept = keepOp({ draft, v: "", saw, pages });
    expect(kept).toMatchObject({ op: "keep", kind: "draft", id: "kept", pages, theme: "mada" });
    expect(Object.keys((kept as unknown as { body: object }).body).sort()).toEqual(["config", "identity", "setupWhatsapp"]);
    goes(kept);
    /* no page changed: none is named */
    expect(publishOp({ draft: { config, identity: shown }, v: "", saw, pages: { put: [], gone: [] } })).not.toHaveProperty("pages");
  });
  it("the setup's WhatsApp as the designer saw it goes with each", () => {
    const work = { draft: { config, identity: shown }, v: "", saw: { ...saw, whatsapp: "+962791111111" } };
    expect([publishOp(work), workBody(work), (keepOp(work) as unknown as { body: object }).body]).toEqual(Array(3).fill(expect.objectContaining({ setupWhatsapp: "+962791111111" })));
  });
  it("a phone number not finished goes in a draft as he typed it", () => {
    expect(workBody({ draft: { config, identity: { ...shown, phone: "791" } }, saw }).identity?.set).toEqual({ phone: "791" });
  });
});

describe("Store identity when a kept draft opens", () => {
  it("shows what he typed, unless the setup has another value since", () => {
    const kept = identityKeptHere(saw, { ...shown, name: "G" });
    expect(identityFromDraft(kept, shown).name).toBe("G");
    expect(identityFromDraft(kept, { ...shown, name: "Set since" }).name).toBe("Set since");
    expect(identityFromDraft(kept, { ...shown, color: "#445566" })).toMatchObject({ name: "G", color: "#445566" });
    expect(identityFromDraft(undefined, shown)).toEqual(shown);
  });
  it("nothing he changed: nothing goes", () => expect(identityChange(saw, shown)).toBeUndefined());
});

describe("a new page background", () => {
  const url = (c: string) => `/media/${c.repeat(24)}`;
  const withBg = (media: string, kind: "image" | "video" | "none" = "image") => designFrom({ ...defaultConfig, pageBackground: { ...defaultConfig.pageBackground, kind, media, name: "x.jpg", size: 9 } });
  let n = 0;
  const chosen = () => {
    const id = `bg-mabc1234${n++}`;
    files.set(id, new Blob([`file ${id}`]));
    return id;
  };
  let upload: () => Response;
  const answer = (body: object, status = 200) => () => new Response(JSON.stringify(body), { status });
  beforeEach(() => {
    place.server = true;
    vi.stubGlobal("window", { dispatchEvent: () => true, location: { pathname: "/design", search: "" }, localStorage: {}, sessionStorage: {}, setTimeout, clearTimeout });
    vi.stubGlobal("fetch", async () => upload());
  });

  it("goes to the server first, and the design names it by its address", async () => {
    upload = answer({ result: "ok", url: url("b") });
    const r = await picturesReady(withBg(chosen()), withBg(url("a")));
    expect([r.config.pageBackground.media, r.waits]).toEqual([url("b"), undefined]);
  });
  for (const [why, reply] of [["day", answer({ result: "day" }, 409)], ["full", answer({ result: "full" }, 409)], ["later", answer({}, 503)]] as const)
    it(`${why}: the store keeps its own (or none), and the rest of the design goes`, async () => {
      upload = reply;
      const r = await picturesReady({ ...withBg(chosen()), theme: { ...config.theme, background: "#eeeeee" } }, withBg(url("a")));
      expect([r.config.pageBackground.media, r.waits, r.config.theme.background]).toEqual([url("a"), why, "#eeeeee"]);
      const none = await picturesReady(withBg(chosen()), null);
      expect([none.config.pageBackground.kind, none.waits]).toEqual(["none", why]);
      expect(holdsBrowserFile(none.config)).toBe(false);
    });
  it("a file that is gone or damaged: the store's own, said as gone; one hidden under a colour goes quietly", async () => {
    upload = answer({ result: "invalid" }, 400);
    const r = await picturesReady(withBg(chosen(), "video"), withBg(url("a")));
    expect([r.config.pageBackground.media, r.waits]).toEqual([url("a"), "gone"]);
    const hidden = await picturesReady(withBg("bg-gone1", "none"), withBg(url("a")));
    expect([hidden.config.pageBackground.kind, holdsBrowserFile(hidden.config), hidden.waits]).toEqual(["none", false, undefined]);
  });
  it("cut again under the same name is sent again, the same bytes only once", async () => {
    let at = 0;
    upload = () => answer({ result: "ok", url: url("defg"[at++]) })();
    const id = chosen();
    const out = async () => (await picturesReady(withBg(id), null)).config.pageBackground.media;
    expect([await out(), await out()]).toEqual([url("d"), url("d")]);
    files.set(id, new Blob(["the final cut"]));
    expect(await out()).toBe(url("e"));
  });
  it("a guest's stays in this browser", async () => {
    place.server = false;
    const mine = withBg(chosen());
    expect(await picturesReady(mine, null)).toEqual({ config: mine });
  });
});
