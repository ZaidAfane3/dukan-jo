"use client";

import { useState } from "react";
import type { Lang } from "./content";
import { canMarkPaid, type Row } from "./OrderBoard";
import { ordersCopy } from "./ordersContent";
import { stockLines, type StockLine } from "./orderStock";
import { CONFIRMED_STATUSES } from "./safeOrder";
import { serverRows } from "./useStoreOrders";

/* «تم استلام الدفع» / "Payment received" on a card or CliQ order from his public store, the same on the Orders page and
   in the archive: asked first, then the server marks it paid and takes its stock (POST /api/orders/<id>/paid). */

export type PaidAnswer = { ok: true; moved: boolean } | { ok: false; why: "no-stock"; short: StockLine[] } | { ok: false; why: "changed" | "failed" };

/** Asks the server to mark the order paid. "changed": cancelled meanwhile, or gone */
export async function sendPaid(serverId: string): Promise<PaidAnswer> {
  const r = await fetch(`/api/orders/${serverId}/paid`, { method: "POST", credentials: "same-origin" }).catch(() => null);
  const j = r ? ((await r.json().catch(() => null)) as { result?: unknown; moved?: unknown; short?: unknown } | null) : null;
  if (r?.ok) return { ok: true, moved: j?.moved === true };
  if (r?.status === 409 && j?.result === "no-stock") return { ok: false, why: "no-stock", short: stockLines(j.short) };
  return { ok: false, why: r?.status === 400 || r?.status === 404 ? "changed" : "failed" };
}

/** The order as the server has it now; null when it did not come */
export async function orderNow(row: Row): Promise<Row | null> {
  const r = await fetch(`/api/orders?number=${row.id}`, { credentials: "same-origin", cache: "no-store" }).catch(() => null);
  const j = r?.ok ? ((await r.json().catch(() => null)) as { orders?: unknown } | null) : null;
  return serverRows(j?.orders).find((x) => x.serverId === row.serverId) ?? null;
}

/** In the order summary, under the payment's status (OrderBoard.tsx OrderPanel): card and CliQ take nothing yet, so he
    marks the payment received once the customer paid him (it takes the stock then); moved on before that, the order says
    it takes no stock yet. Give it the order as its key, so another order asks afresh. */
export function PayReceived({ row, lang, onPay }: { row: Row; lang: Lang; onPay: (row: Row) => Promise<void> }) {
  const o = ordersCopy[lang];
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!canMarkPaid(row)) return null;
  const pay = async () => {
    if (busy) return;
    setBusy(true);
    await onPay(row);
    setBusy(false);
    setAsk(false);
  };
  return (
    <div className="mt-1 grid gap-2">
      {!ask ? (
        <div>
          <button type="button" onClick={() => setAsk(true)} className="rounded-lg bg-success-fill px-4 py-2 text-sm font-semibold text-fg transition hover:brightness-95">{o.payReceived}</button>
        </div>
      ) : (
        <div role="alert" className="flex flex-wrap items-center gap-3">
          <p className="text-sm font-semibold">{o.payReceivedAsk}</p>
          <button type="button" disabled={busy} onClick={() => void pay()} className="rounded-lg bg-success-fill px-4 py-2 text-sm font-semibold text-fg transition hover:brightness-95 disabled:opacity-60">
            {busy ? o.paySaving : o.payReceivedYes}
          </button>
          <button type="button" disabled={busy} onClick={() => setAsk(false)} className="rounded-lg border border-fg/20 px-4 py-2 text-sm font-semibold transition hover:bg-soft disabled:opacity-60">{o.payReceivedNo}</button>
        </div>
      )}
      {CONFIRMED_STATUSES.includes(row.status) && row.ship?.state !== "delivered" && <p role="status" className="text-sm font-semibold text-amber-700">{o.payNotYet}</p>}
    </div>
  );
}
