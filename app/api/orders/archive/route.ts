import { answer, currentAccount, readJson } from "@/server/auth";
import { archiveStoreOrders, setStoreArchiveHours, storeArchive } from "@/server/storeOrders";
import { merchantRoute } from "@/server/tickets";
import { archiveHoursOf } from "@/components/orderArchive";

export const dynamic = "force-dynamic";

/* The merchant's order archive (components/orderArchive.ts), for his own store orders only; from Bastah's own pages only
   (merchantRoute). Diwan's switch off (platform setting 'order_archive'): every change answers 403 "off".
     GET                              the store's setting: { on, hours, chosen, fallback }
     POST { ids: [serverId…], archived: true | false }
                                      moves delivered, cancelled or refunded orders to the archive, or back onto the
                                      board: { moved }; 409 "not-delivered" when one of them is none of these (nothing
                                      changes), 404 when one is not his. Cancelled and refunded orders go to the archive
                                      by themselves (components/orderArchive.ts); this puts one back.
     PUT { hours }                    the time delivered orders leave the board by themselves (one of ARCHIVE_HOURS;
                                      null: Diwan's default): the setting as it is now */
export const GET = merchantRoute(async (_req, me) => answer({ result: "ok", ...(await storeArchive(me.id)) }));

export const POST = merchantRoute(async (req, me) => {
  /* a store Bastah suspended changes nothing, like its other saves */
  if ((await currentAccount(req))?.suspended) return answer({ result: "suspended" }, 423);
  const body = await readJson(req, 20_000);
  if (!body) return answer({ result: "invalid" }, 400);
  const r = await archiveStoreOrders(me.id, body.ids, body.archived);
  if (r.result === "off") return answer({ result: "off" }, 403);
  if (r.result === "not-delivered") return answer({ result: "not-delivered" }, 409);
  if (r.result !== "ok") return answer({ result: "none" }, 404);
  return answer({ result: "ok", moved: r.moved });
});

export const PUT = merchantRoute(async (req, me) => {
  if ((await currentAccount(req))?.suspended) return answer({ result: "suspended" }, 423);
  const body = await readJson(req, 1_000);
  if (!body) return answer({ result: "invalid" }, 400);
  const hours = body.hours === null ? null : archiveHoursOf(body.hours);
  if (hours === null && body.hours !== null) return answer({ result: "invalid" }, 400);
  if (!(await storeArchive(me.id)).on) return answer({ result: "off" }, 403);
  await setStoreArchiveHours(me.id, hours);
  return answer({ result: "ok", ...(await storeArchive(me.id)) });
});
