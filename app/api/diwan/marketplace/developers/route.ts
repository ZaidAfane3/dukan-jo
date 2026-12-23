import type { NextRequest } from "next/server";
import { answer, readJson } from "@/server/auth";
import { db } from "@/server/db";
import { audit, staffRoute } from "@/server/staff";
import { cleanDeveloper } from "../shape";
import { plainParams } from "@/server/crypto";
import { onceByKey } from "@/server/onceKey";

export const dynamic = "force-dynamic";

/** Adds a developer: { name, email, company, status, sharePct }. Answers: "ok", "taken", "invalid". */
export const POST = staffRoute("marketplace", async (req: NextRequest, me) => {
  const body = await readJson(req, 4_000);
  const d = cleanDeveloper(body);
  if (!d) return answer({ result: "invalid" }, 400);
  /* made once under the form's key: sent again after a lost answer, it says "ok" and not "taken" */
  return onceByKey(`developer:${me.id}`, body?.requestKey, async () => {
    let id: string;
    try {
      const { rows } = await (await db()).query(
        `INSERT INTO developers (name, email, company, status, share_pct) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        plainParams([d.name, d.email, d.company, d.status, d.sharePct]),
      );
      id = String(rows[0].id);
    } catch (e) {
      if ((e as { code?: string }).code === "23505") return answer({ result: "taken" }, 409);
      throw e;
    }
    await audit(req, me.id, "marketplace.developer_add", { type: "developer", id }, null, { after: d });
    return answer({ result: "ok", id });
  });
});
