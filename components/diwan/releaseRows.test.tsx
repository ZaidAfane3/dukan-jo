/* Diwan's release buttons as staff press them: what each page sends, and what it says when a colleague changed the thing
   meanwhile (the list is read again and the reason stays). The pages are drawn without a browser: what useState keeps is
   carried from one drawing to the next here, and a press calls the button's own onClick. */
import { createElement, type ComponentType, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const w = vi.hoisted(() => ({
  lang: "en", kept: [] as unknown[], at: 0,
  data: {} as Record<string, unknown>, buttons: [] as { words: ReactNode; press?: () => unknown; off?: boolean }[],
  sent: [] as { url: string; method: string; body: any }[], answers: [] as { status: number; data: unknown }[],
  rows: [] as (() => void)[], submit: null as null | ((e: object) => unknown),
  told: [] as string[], onReload: null as null | (() => void), setView: null as null | ((v: "now" | "past") => void),
}));
vi.mock("react", async (real) => {
  const react = await real<typeof import("react")>();
  const useState = (first: unknown) => {
    const i = w.at++;
    if (!(i in w.kept)) w.kept[i] = typeof first === "function" ? (first as () => unknown)() : first;
    return [w.kept[i], (v: unknown) => void (w.kept[i] = typeof v === "function" ? (v as (x: unknown) => unknown)(w.kept[i]) : v)];
  };
  return { ...react, default: react, useState };
});
/* a click on a row and a form's submit, which are not Btn's */
vi.mock("react/jsx-dev-runtime", async (real) => {
  const jsx = await real<typeof import("react/jsx-dev-runtime")>();
  const jsxDEV = (type: any, props: any, ...more: any[]) => {
    if (type === "tr" && props.onClick) w.rows.push(props.onClick);
    if (type === "form") w.submit = props.onSubmit;
    return (jsx.jsxDEV as (...x: any[]) => any)(type, props, ...more);
  };
  return { ...jsx, jsxDEV };
});
vi.mock("react-dom", async (real) => ({ ...(await real<object>()), createPortal: (x: ReactNode) => x }));
vi.mock("@/components/Prefs", async (real) => ({ ...(await real<object>()), usePrefs: () => ({ lang: w.lang }) }));
vi.mock("next/navigation", () => ({ usePathname: () => "/diwan", useParams: () => ({}), useRouter: () => ({ replace: () => {} }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/components/ThemePreview", () => ({ ThemePreview: () => null }));
vi.mock("./dialogs", async (real) => ({ ...(await real<object>()), askText: async () => "a note", askConfirm: async () => true, tell: async (o: { title: string }) => void w.told.push(o.title) }));
vi.mock("./pastRuns", async (real) => ({ ...(await real<object>()), RunTabs: ({ setView }: { setView: (v: "now" | "past") => void }) => ((w.setView = setView), null) }));
vi.mock("./ui", async (real) => {
  const ui = await real<typeof import("./ui")>();
  const state = (url: string | null) => ({ data: (url && w.data[url]) ?? null, error: null, loading: false, reload: () => w.onReload?.(), follow: () => {} });
  const Btn = ({ children, onClick, disabled }: { children: ReactNode; onClick?: () => unknown; disabled?: boolean }) => (w.buttons.push({ words: children, press: onClick, off: disabled }), createElement("b", null, children));
  return {
    ...ui, Btn, useApi: state, useMore: (url: string | null) => ({ ...state(url), more: () => {}, hasMore: false, moreLoading: false, moreFailed: false }),
    send: async (url: string, method: string, body: unknown) => {
      w.sent.push({ url, method, body });
      const a = w.answers.shift() ?? { status: 200, data: { result: "ok" } };
      return { ok: a.status === 200, ...a };
    },
  };
});

let page: ComponentType<object>;
const draw = () => {
  w.at = 0;
  w.buttons = [];
  w.rows = [];
  return renderToStaticMarkup(createElement(page));
};
/* presses the button with these words; gives the page as it is after the answer */
const press = async (words: string) => {
  draw();
  const b = w.buttons.find((x) => renderToStaticMarkup(createElement("i", null, x.words)) === `<i>${words}</i>`);
  if (!b || b.off) throw new Error(`no button "${words}" among ${w.buttons.map((x) => String(x.words)).join(", ")}`);
  await b.press?.();
  await new Promise((r) => setTimeout(r));
  return draw();
};
const at = "2026-12-24T10:00:00.000Z";
const CHANGED = "another staff member changed this meanwhile";
const refused = { status: 409, data: { result: "changed" } };
const all = { all: true };

beforeEach(() => {
  Object.assign(w, { lang: "en", kept: [], data: {}, sent: [], answers: [], told: [], onReload: null, setView: null });
});

describe("a pop-up", () => {
  const words = { template: "card", slots: { title: { en: "Offer checked", ar: "عرض" }, body: { en: "B", ar: "ن" } }, placement: "home", audience: all, startsAt: at, endsAt: null, priority: 0 };
  const row = (o: object = {}) => ({ id: "7", ...words, titleEn: "Offer checked", titleAr: "عرض", status: "draft", shown: "draft", createdAt: at, updatedAt: at, by: null, reach: 1, seen: 0, clicked: 0, stoppedAt: null, endedBy: null, ...o });
  const now = (...popups: object[]) => (w.data["/api/diwan/popups"] = { popups, shops: {} });
  const past = (...rows: object[]) => (w.data["/api/diwan/popups?view=past"] = { rows, shops: {}, page: 1, pages: 1 });
  beforeEach(async () => {
    page = (await import("@/app/diwan/(console)/popups/page")).default;
  });

  it("Release sends the row as it is shown; refused, the list is read again and the reason is told over it", async () => {
    now(row());
    w.answers = [refused];
    w.onReload = () => now(row({ titleEn: "DRAFT 50% off", slots: { ...words.slots, title: { en: "DRAFT 50% off", ar: "عرض" } } }));
    await press("Release");
    const html = await press("Yes");
    expect(w.sent).toEqual([{ url: "/api/diwan/popups/7", method: "PATCH", body: { status: "live", was: words, from: "draft" } }]);
    expect(html).toContain("DRAFT 50% off");
    expect(w.told[0]).toContain(CHANGED);
  });
  it("in Arabic too", async () => {
    w.lang = "ar";
    now(row());
    w.answers = [refused];
    await press("نشر");
    await press("نعم");
    expect(w.told[0]).toContain("غيّر أحد أعضاء الفريق هذا في هذه الأثناء");
  });
  it("one a colleague ended leaves the list, and the reason is still told", async () => {
    now(row());
    w.answers = [refused];
    w.onReload = () => now();
    await press("Release");
    await press("Yes");
    expect(w.told).toHaveLength(1);
    expect(w.told[0]).toContain(CHANGED);
  });
  it("End now sends no check", async () => {
    now(row({ status: "live", shown: "showing" }));
    await press("End now");
    await press("Yes");
    expect(w.sent[0].body).toEqual({ status: "ended" });
  });
  it("Start again sends the row too, and says why when it is refused", async () => {
    past(row({ status: "ended", shown: "ended", stoppedAt: at }));
    draw();
    w.setView!("past");
    w.answers = [refused, refused];
    await press("Start again");
    await press("Start it now");
    expect(w.told[0]).toContain(CHANGED);
    expect(w.sent[0].body).toEqual({ restart: true, endsAt: null, was: words });
    /* started by a colleague: it is no longer in the past */
    w.onReload = () => past();
    await press("Start again");
    await press("Start it now");
    expect(w.told).toHaveLength(2);
  });
});

describe("a page", () => {
  const words = { slug: "guide", titleEn: "Guide", titleAr: "دليل", summaryEn: "", summaryAr: "", bodyEn: "ready", bodyAr: "جاهز", inMenu: false, sort: 100, audience: all };
  const row = (o: object = {}) => ({ id: "3", ...words, status: "draft", publishedAt: null, updatedAt: at, createdAt: at, by: null, views: 0, reach: 1, ...o });
  const list = (...pages: object[]) => (w.data["/api/diwan/pages"] = { pages, shops: {} });
  beforeEach(async () => {
    page = (await import("@/app/diwan/(console)/pages/page")).default;
  });

  it("Publish and Show again send the row; refused, the list is read again and says so", async () => {
    for (const [status, button] of [["draft", "Publish"], ["hidden", "Show again"]]) {
      Object.assign(w, { kept: [], sent: [], answers: [refused] });
      list(row({ status }));
      const reload = vi.fn(() => list(row({ status, bodyEn: "half-written" })));
      w.onReload = reload;
      await press(button);
      const html = await press("Yes");
      expect(w.sent[0].body).toEqual({ status: "live", was: words, from: status });
      expect(reload).toHaveBeenCalledOnce();
      expect(html).toContain(CHANGED);
      expect(html).toContain("Press Edit to see its text.");
    }
  });
  it("Hide sends no check, and a Delete refused shows the page as it is now with the reason", async () => {
    list(row({ status: "live" }));
    await press("Hide");
    await press("Yes");
    expect(w.sent[0].body).toEqual({ status: "hidden" });
    Object.assign(w, { kept: [], answers: [{ status: 409, data: { result: "not-allowed" } }] });
    list(row());
    w.onReload = () => list(row({ status: "live", publishedAt: at }));
    await press("Delete");
    const html = await press("Yes");
    expect(html).toContain("Only a draft that was never published can be deleted.");
    expect(html).toContain(">Live<");
  });
  it("the question under a row is as wide as what is visible of the table", async () => {
    list(row());
    expect(await press("Delete")).toMatch(/overflow-x-auto p-0 \[container-type:inline-size\]"[\s\S]*<td colSpan="5" class="p-0 "><div class="sticky start-0 w-\[100cqw\] px-5 pb-4">[\s\S]*Delete this draft for good\?/);
  });
});

it("an announcement started again sends the row, and a refusal is told over the list read again", async () => {
  page = (await import("@/app/diwan/(console)/announcements/page")).default;
  vi.stubGlobal("window", { location: { search: "" }, addEventListener: () => {}, removeEventListener: () => {}, matchMedia: () => ({ matches: false }) });
  const words = { titleEn: "Hello", titleAr: "مرحبًا", bodyEn: "Text", bodyAr: "نص", audience: all, banner: true, startsAt: at, endsAt: at };
  w.data["/api/diwan/announcements?view=past"] = { rows: [{ id: "5", ...words, createdAt: at, by: null, status: "ended", reads: 0, reach: 1, endedEarly: false, endedBy: null }], shops: {}, page: 1, pages: 1 };
  draw();
  w.setView!("past");
  w.answers = [refused];
  const reload = (w.onReload = vi.fn());
  await press("Start again");
  await press("Start it now");
  expect(w.sent[0].body).toEqual({ restart: true, endsAt: null, was: { draft: false, ...words } });
  expect(reload).toHaveBeenCalled();
  expect(w.told[0]).toContain(CHANGED);
  vi.unstubAllGlobals();
});

it("a developer's item: a step sends what the row showed", async () => {
  page = (await import("@/app/diwan/(console)/marketplace/page")).default;
  const words = { name: "Item", description: "", price: 5, version: "1.0", developerId: null };
  w.data["/api/diwan/marketplace"] = { developers: [], items: [{ id: "9", kind: "theme", key: "k", ...words, status: "approved", note: "", developerName: null, reviewedBy: null, createdAt: at, updatedAt: at }] };
  w.answers = [refused];
  const reload = (w.onReload = vi.fn());
  expect(await press("Put live")).toContain(CHANGED);
  expect(w.sent[0].body).toEqual({ status: "live", note: "a note", from: "approved", was: words });
  expect(reload).toHaveBeenCalledOnce();
});

describe("a document and a store report opened under their rows", () => {
  const under = (html: string) => expect(html).toMatch(/overflow-x-auto p-0 \[container-type:inline-size\]"[\s\S]*<td colSpan="4" class="p-0 bg-dk-soft\/60"><div class="sticky start-0 w-\[100cqw\] px-5 pb-4 pt-1">/);
  const open = () => (draw(), w.rows[0](), draw());

  it("a courier's proof is approved with the phone the card shows; another by then, it says so over the list read again", async () => {
    page = (await import("@/app/diwan/(console)/documents/page")).default;
    const doc = { id: "d1", shopId: "1", shopName: "S", ownerName: "O", shopSlug: null, storePhone: "", kind: "courier_proof", seq: 1, name: "a.pdf", partner: "Ahmad", partnerKind: 1, courierPhone: "+962790000001", hasFile: false, mime: null, bytes: null, status: "waiting", note: "", reviewer: null, createdAt: at, removedAt: null };
    const list = (o: object = {}) => (w.data["/api/diwan/documents?status=waiting"] = { counts: { waiting: 1 }, rows: [{ ...doc, ...o }], next: null });
    list();
    under(open());
    await press("Approve");
    w.answers = [{ status: 409, data: { result: "courier-changed" } }];
    w.onReload = () => list({ courierPhone: "+962790000002" });
    await w.submit!({ preventDefault: () => {} });
    expect(w.sent[0].body).toEqual({ status: "approved", note: "", from: "waiting", courierPhone: "+962790000001" });
    const html = draw();
    expect(html).toContain("The merchant changed the courier meanwhile, so nothing was approved.");
    expect(html).toContain("+962790000002");
  });
  it("a store report", async () => {
    page = (await import("@/app/diwan/(console)/complaints/page")).default;
    const url = "/api/diwan/complaints?status=open";
    w.data[url] = { counts: { new: 1 }, rows: [{ id: "r1", shopId: "1", shopName: "S", ownerName: "O", shopSlug: null, shopStatus: "active", shopReports: 1, reason: "scam", body: "Never came", contact: "", from: "customer", status: "new", notes: "", handler: null, createdAt: at, updatedAt: at }], next: null };
    under(open());
  });
});

it("the tabs over Announcements and Pop-ups leave room for the saved line above the list", async () => {
  const { RunTabs } = await vi.importActual<typeof import("./pastRuns")>("./pastRuns");
  /* the line is up to 25px tall and 8px above the list: the 16px of mb-4 put it over the tabs */
  expect(renderToStaticMarkup(createElement(RunTabs, { view: "now", setView: () => {}, label: "x" }))).toMatch(/role="tablist"[^>]* class="mb-10 /);
});

describe("a theme", () => {
  const T = { en: "Theme", ar: "ثيم" };
  const time = (s: number) => `2026-12-24T10:00:0${s}.000Z`;
  const row = (o: object = {}) => ({ id: "t1", source: "design", status: "hidden", name: T, tagline: T, about: null, features: [], tags: [], price: 40, sort: 1, featured: false, demo: null, releasedAt: null, updatedAt: time(1), ...o });
  const list = (r: object) => (w.data["/api/diwan/themes"] = { themes: [r], nums: {} });
  const answer = (was: number, now: number) => ({ status: 200, data: { result: "ok", was: time(was), updatedAt: time(now) } });
  beforeEach(async () => {
    page = (await import("@/app/diwan/(console)/themes/page")).default;
    vi.stubGlobal("document", { body: {} });
    list(row());
    draw();
    /* the window open on the theme (the page's first state) */
    w.kept[0] = "t1";
    return () => vi.unstubAllGlobals();
  });
  const put = async () => (await press("Put in the store"), press("Yes"));

  it("goes in the store as this window shows it; changed meanwhile, the list is read again and the reason stays", async () => {
    w.answers = [refused];
    w.onReload = () => list(row({ price: 4, updatedAt: time(5) }));
    const html = await put();
    expect(w.sent[0].body).toEqual({ status: "live", updatedAt: time(1) });
    expect(html).toContain(CHANGED);
    await put();
    expect(w.sent[1].body).toEqual({ status: "live", updatedAt: time(5) });
  });
  it("right after a save on Details it goes, before the list has come again", async () => {
    w.answers = [answer(1, 2)];
    draw();
    await w.submit!({ preventDefault: () => {} });
    await put();
    expect(w.sent.map((x) => x.body.updatedAt)).toEqual([time(1), time(2)]);
    expect(w.sent[1].body.status).toBe("live");
  });
  it("right after a step made here it goes, before the list has come again; not over a change that step came upon", async () => {
    list(row({ status: "live" }));
    w.answers = [answer(1, 2)];
    await press("Hide from the store");
    await press("Yes");
    expect(w.sent[0].body).toEqual({ status: "hidden" });
    list(row());
    await put();
    expect(w.sent[1].body).toEqual({ status: "live", updatedAt: time(2) });
    Object.assign(w, { kept: ["t1"], sent: [], answers: [answer(3, 4)] });
    list(row({ status: "live" }));
    await press("Hide from the store");
    await press("Yes");
    list(row());
    await put();
    expect(w.sent[1].body).toEqual({ status: "live", updatedAt: time(1) });
  });
});
