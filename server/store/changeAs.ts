import { NextRequest } from "next/server";

/** Tests only: one change of the store signed in with this cookie, sent as its pages send it. The first of `changes` names
    the address. */
export async function changeAs(cookie: string, changes: readonly object[]) {
  const { kind, id } = changes[0] as { kind: string; id: string };
  const { POST } = await import("@/app/api/store/change/[kind]/[id]/route");
  const host = "localhost:3999";
  const res = await POST(new NextRequest(`http://${host}/api/store/change/${kind}/${id}`, { method: "POST", headers: { host, origin: `http://${host}`, cookie, "content-type": "application/json" }, body: JSON.stringify({ do: changes }) }));
  return { status: res.status, body: (await res.json()) as { result: string } & Record<string, unknown> };
}
