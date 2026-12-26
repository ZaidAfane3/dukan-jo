/* Two merchants on one tab, one after the other, with no reload between them: nothing the pages kept in memory of the
   first may show to the second (accountChange.ts). */
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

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
const win = Object.assign(new EventTarget(), { localStorage: local, sessionStorage: new FakeStorage(), location: new URL("https://x.test/dashboard") });
const doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
Object.assign(globalThis, { Storage: FakeStorage, localStorage: local, sessionStorage: win.sessionStorage, window: win, document: doc });

type Call = { url: string; method: string; body: unknown };
const calls: Call[] = [];
let answers: Record<string, () => Response | Promise<Response>> = {};
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });
vi.stubGlobal("fetch", async (url: string, o?: { method?: string; body?: unknown }) => {
  calls.push({ url, method: o?.method ?? "GET", body: o?.body });
  const path = Object.keys(answers).find((k) => url.startsWith(k));
  return path ? answers[path]() : json({ result: "ok" });
});
const settle = () => new Promise((r) => setTimeout(r, 5));

const { installAccounts, signInAs } = await import("./demoSandbox");
const { onAccountChange } = await import("./accountChange");
const badges = await import("./merchantBadges");
const bell = await import("./notifications");
const { askDocuments, documentsChanged, refreshProofs, rejectionSeen, useProofs } = await import("./proofStatus");
const { notBought, refreshThemeAccess } = await import("./themes");
const { sendNewPicture, uploadImage } = await import("./media");
const { NOTE } = await import("./session");
installAccounts();

const A = "a@x.com";
const B = "b@x.com";
const Numbers = () => <i>{JSON.stringify(badges.useMerchantBadges("/dashboard"))}</i>;
const Proofs = () => <i>{useProofs().docs.length}</i>;
const notice = (id: string) => ({ items: [{ id, kind: "orderPlaced", params: { name: "Customer of A" }, ts: 5, read: false }] });

beforeEach(() => {
  signInAs(null);
  signInAs(A);
  calls.length = 0;
  answers = {};
});

describe("another account on the same tab", () => {
  it("tells of another account or none, not of the same one or its new email", () => {
    const told = vi.fn();
    const stop = onAccountChange(told);
    signInAs(A);
    signInAs("new@x.com", { renamed: true });
    expect(told).not.toHaveBeenCalled();
    signInAs(null);
    signInAs(B);
    expect(told).toHaveBeenCalledTimes(2);
    stop();
    signInAs(null);
    expect(told).toHaveBeenCalledTimes(2);
  });

  it("the menu's numbers and the bell's moment start again", async () => {
    answers["/api/badges"] = () => json({ counts: { orders: 7 }, bellSeen: 9_000 });
    badges.loadBadges();
    await settle();
    expect(renderToString(<Numbers />)).toContain("7");
    signInAs(B);
    expect(renderToString(<Numbers />)).not.toContain("7");
    calls.length = 0;
    /* older than what A had seen: still B's own to mark */
    badges.bellSeen(100);
    expect(calls.map((c) => c.method)).toEqual(["POST"]);
  });

  it("the menu asks for B although A's session had ended, and A's late answer is not used", async () => {
    answers["/api/badges"] = () => json({}, 401);
    badges.loadBadges();
    await settle();
    let late = (_: Response) => {};
    signInAs(null);
    signInAs(A);
    answers["/api/badges"] = () => new Promise<Response>((r) => (late = r));
    badges.loadBadges();
    signInAs(B);
    late(json({ counts: { orders: 7 }, bellSeen: 9_000 }));
    await settle();
    expect(renderToString(<Numbers />)).not.toContain("7");
    calls.length = 0;
    badges.loadBadges();
    expect(calls).toHaveLength(1);
  });

  it("the bell's list goes, and A's late list never lands in B's bell", async () => {
    answers["/api/notifications"] = () => json(notice("1"));
    await bell.refreshServerNotifications();
    expect(bell.getNotifications()).toHaveLength(1);
    signInAs(B);
    expect(bell.getNotifications()).toHaveLength(0);
    expect(bell.notificationsComplete()).toBe(false);

    signInAs(A);
    let late = (_: Response) => {};
    answers["/api/notifications"] = () => new Promise<Response>((r) => (late = r));
    void bell.refreshServerNotifications();
    signInAs(B);
    answers["/api/notifications"] = () => json({ items: [] });
    const own = bell.refreshServerNotifications();
    late(json(notice("2")));
    await own;
    await settle();
    expect(bell.getNotifications()).toHaveLength(0);
    expect(bell.notificationsComplete()).toBe(true);
  });

  it("a notice that names an order, a customer or a code is in the bell, never in the browser's storage", () => {
    bell.pushNotification("taskDone", { task: "2" });
    bell.pushNotification("orderCreated", { id: "41", name: "Lina", total: "12" });
    bell.pushNotification("couponCreated", { code: "OUD10" });
    const kinds = () => bell.getNotifications().map((n) => n.kind).sort();
    expect(kinds()).toEqual(["couponCreated", "orderCreated", "taskDone"]);
    bell.markAllRead();
    expect(bell.getNotifications().every((n) => n.read)).toBe(true);
    const kept = win.sessionStorage.getItem("seen-notifications");
    expect(kept).toContain("taskDone");
    expect(kept).not.toMatch(/Lina|OUD10|orderCreated/);
    signInAs(B);
    expect(kinds()).toEqual(["taskDone"]);
    win.sessionStorage.removeItem("seen-notifications");
  });

  it("the courier's proofs and the bought themes are B's own", async () => {
    answers["/api/documents"] = () => json({ documents: [{ id: "1", kind: "courier_proof", status: "approved", createdAt: "" }] });
    answers["/api/themes/access"] = () => json({ paid: ["zz-paid"], bought: [] });
    await refreshProofs();
    await refreshThemeAccess();
    expect(renderToString(<Proofs />)).toContain("1");
    expect(notBought("zz-paid")).toBe(true);
    signInAs(B);
    expect(renderToString(<Proofs />)).toContain("0");
    expect(notBought("zz-paid")).toBe(false);
  });

  it("his documents are asked for once as a page opens, again once one changed, and A's late answer is not B's", async () => {
    let status = "waiting";
    const of = () => json({ documents: [{ id: "1", kind: "courier_proof", status, createdAt: "" }] });
    answers["/api/documents"] = of;
    const asks = () => calls.filter((c) => c.url === "/api/documents").length;
    /* the bar, the Delivery page's list and the rejected document's pop-up, a moment later */
    await Promise.all([refreshProofs(), askDocuments()]);
    expect((await askDocuments())?.[0].status).toBe("waiting");
    expect(asks()).toBe(1);
    status = "rejected";
    documentsChanged();
    expect((await askDocuments())?.[0].status).toBe("rejected");
    expect(asks()).toBe(2);
    /* no answer is not kept */
    answers["/api/documents"] = () => json({}, 503);
    documentsChanged();
    expect(await askDocuments()).toBeNull();
    answers["/api/documents"] = of;
    expect(await askDocuments()).toHaveLength(1);
    let late = (_: Response) => {};
    answers["/api/documents"] = () => new Promise<Response>((r) => (late = r));
    documentsChanged();
    const old = refreshProofs();
    await settle();
    signInAs(B);
    late(of());
    await old;
    expect(renderToString(<Proofs />)).toContain("0");
  });

  it("a rejection just read is not told again by a page opened with the same press", async () => {
    let seen = false;
    let noted = () => {};
    answers["/api/documents/7"] = () => new Promise<Response>((r) => (noted = () => ((seen = true), r(json({ result: "ok" })))));
    answers["/api/documents"] = () => json({ documents: [{ id: "7", kind: "courier_proof", status: "rejected", rejectionSeen: seen, createdAt: "" }] });
    rejectionSeen("7");
    /* the next page's bar asks before the server has noted it; its pop-up asks a moment later */
    expect((await askDocuments())?.[0].rejectionSeen).toBe(false);
    noted();
    await settle();
    expect((await askDocuments())?.[0].rejectionSeen).toBe(true);
  });

  it("the same picture is sent again for B, never given A's address", async () => {
    const pic = `data:image/png;base64,${"A".repeat(40)}`;
    const shown: unknown[] = [];
    const on = (e: Event) => shown.push((e as CustomEvent).detail.what);
    window.addEventListener(NOTE, on);
    vi.spyOn(await import("./safe"), "checkImage").mockResolvedValue({ kind: "gif", animated: true } as never);
    answers["/api/media"] = () => json({ result: "ok", url: "/media/of-a" });
    const first = await sendNewPicture(pic, "product");
    signInAs(B);
    /* asked twice at once, it goes once */
    answers["/api/media"] = () => json({ result: "ok", url: "/media/of-b" });
    calls.length = 0;
    const second = await Promise.all([sendNewPicture(pic, "product"), sendNewPicture(pic, "product")]);
    expect([first, ...second].map((x) => "url" in x && x.url)).toEqual(["/media/of-a", "/media/of-b", "/media/of-b"]);
    expect(calls).toHaveLength(1);

    /* A's answer that comes once B is here is not B's */
    signInAs(A);
    let late = (_: Response) => {};
    answers["/api/media"] = () => new Promise<Response>((r) => (late = r));
    const slow = sendNewPicture(pic, "product");
    await settle();
    signInAs(B);
    answers["/api/media"] = () => json({ result: "ok", url: "/media/of-b2" });
    const own = sendNewPicture(pic, "product");
    late(json({ result: "ok", url: "/media/of-a" }));
    await slow;
    expect([await own, await sendNewPicture(pic, "product")]).toEqual([{ url: "/media/of-b2" }, { url: "/media/of-b2" }]);

    /* what may be sent in a day is used up: its own words, not "your space is full" */
    signInAs(A);
    answers["/api/media"] = () => json({ result: "day" }, 409);
    expect(await uploadImage(pic, "product")).toEqual({ problem: "day" });
    answers["/api/media"] = () => json({ result: "full" }, 409);
    expect(await uploadImage(pic, "product")).toEqual({ problem: "full" });
    expect(shown).toEqual(["media-day", "media-full"]);
    window.removeEventListener(NOTE, on);
  });
});
