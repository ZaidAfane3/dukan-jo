/* A customer's return photo is kept by no cache: on a shared computer it can't be opened again after signing out */
import { expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

vi.mock("./returns", () => ({ returnPhoto: async (_me: string, id: string) => (id === "p1" ? { mime: "image/jpeg", bytes: new Uint8Array([1, 2]) } : null) }));
vi.mock("./tickets", () => ({
  merchantRoute: (fn: (r: NextRequest, me: object, c: object) => Promise<Response>) => async (r: NextRequest, c: { params: Promise<object> }) => fn(r, { id: "1" }, { params: await c.params }),
}));

it("the photo is answered with no-store", async () => {
  const { GET } = await import("@/app/api/returns/photos/[id]/route");
  const get = (id: string) => GET({} as NextRequest, { params: Promise.resolve({ id }) });
  const r = await get("p1");
  expect([r.status, r.headers.get("cache-control"), r.headers.get("content-type")]).toEqual([200, "private, no-store", "image/jpeg"]);
  expect((await get("p2")).status).toBe(404);
});
