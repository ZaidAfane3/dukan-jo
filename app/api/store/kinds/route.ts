import type { NextRequest } from "next/server";
import { isKind, keyOf, readKind, SOON, type Kind } from "@/components/store/kinds";
import { answer, currentAccount, guarded, otherAccount, signedOut, tooManyFor } from "@/server/auth";
import { db } from "@/server/db";
import { FILL, savedAtRev } from "@/server/store/read";
import { valueVersion } from "@/server/storeVersion";

export const dynamic = "force-dynamic";

/** The signed-in store's values of the kinds asked for (?of=goal,pause), each checked as it is read, with its version and
    the number of the store's last change (`rev`), which a change's answer carries too: a page never puts an older answer
    over a newer one. `have=goal:<version>`: what the page has already is only named in `same`, not sent again. Changed
    by POST /api/store/change/<kind>/<id>. */
export const GET = guarded(async (req: NextRequest) => {
  const a = await currentAccount(req);
  if (!a) return signedOut(req);
  if (otherAccount(req, a)) return answer({ result: "other-account" }, 409);
  if (tooManyFor(`store-read:${a.id}`, 600, 10)) return answer({ result: "slow-down" }, 429);
  const list = (name: string) => (req.nextUrl.searchParams.get(name) ?? "").split(",");
  const kinds = [...new Set(list("of"))].filter((k): k is Kind => isKind(k) && !SOON.includes(k));
  if (!kinds.length) return answer({ result: "invalid" }, 400);
  const have = new Set(list("have"));
  const q = await db();
  const { values: saved, rev } = await savedAtRev(q, a.id, kinds.map(keyOf));
  const values: Partial<Record<Kind, unknown>> = {};
  const versions: Partial<Record<Kind, string>> = {};
  const same: Kind[] = [];
  const read = async <K extends Kind>(k: K) => {
    const text = saved.get(keyOf(k)) ?? null;
    const v = (versions[k] = text === null ? "" : valueVersion(text));
    const fill = FILL[k];
    if (!fill && have.has(`${k}:${v}`)) same.push(k);
    else values[k] = fill ? await fill(q, a.id, readKind(k, text), text !== null) : readKind(k, text);
  };
  for (const k of kinds) await read(k);
  return answer({ result: "ok", rev, values, versions, same });
});
