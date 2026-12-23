import type { NextRequest } from "next/server";
import { cleanStaff, staffPasswordProblem } from "@/components/diwan/staffRules";
import { answer, hashPassword, readJson } from "@/server/auth";
import { emailKey, plainText, seal } from "@/server/crypto";
import { db } from "@/server/db";
import { audit, IDLE_MIN, staffRoute } from "@/server/staff";
import { tellOtherStaff } from "@/server/staffNotice";
import { passwordAgain } from "@/server/staffConfirm";
import { onceByKey } from "@/server/onceKey";

export const dynamic = "force-dynamic";

/** Everyone on Bastah's staff (owners only). emailConfirmed: the member typed a code sent to their email (at a sign-in,
    or when they changed it); an address an owner typed when adding them is not confirmed until then. */
export const GET = staffRoute("staff", async (_req, me) => {
  const { rows } = await (await db()).query(
    `SELECT id, name, email, role, active, email_confirmed_at, must_change_password, last_login_at, created_at,
            (SELECT count(*) FROM staff_sessions ss WHERE ss.staff_id = s.id AND ss.verified AND ss.expires_at > now()
                AND ss.last_used_at > now() - make_interval(mins => $1))::int AS sessions
       FROM staff s ORDER BY active DESC, role, lower(name)`,
    /* a session unused for IDLE_MIN is over (server/staff.ts staffFromToken refuses it), so it isn't counted as open */
    [IDLE_MIN],
  );
  return answer({
    me: me.id,
    staff: rows.map((r) => ({
      id: String(r.id), name: r.name, email: r.email, role: r.role, active: r.active, emailConfirmed: r.email_confirmed_at !== null,
      mustChange: r.must_change_password, lastLoginAt: r.last_login_at, createdAt: r.created_at, sessions: r.sessions,
    })),
  });
});

/** Adds a staff member with a temporary password the owner gives them; they choose their own at the first sign-in, with
    the code emailed to the address typed here (which confirms it; until then it counts as not confirmed). Every staff member is an owner (Diwan has no roles), so adding one needs the
    acting member's own password with it ({ myPassword }, server/staffConfirm.ts passwordAgain).
    Answers: "ok", "taken", "invalid", "weak", "password" (403), "slow-down" (429). */
export const POST = staffRoute("staff", async (req: NextRequest, me) => {
  const body = await readJson(req, 2_000);
  const who = cleanStaff({ name: body?.name, email: body?.email });
  if (!who) return answer({ result: "invalid" }, 400);
  const problem = staffPasswordProblem(body?.password);
  if (problem) return answer({ result: "weak", problem }, 400);
  const refused = await passwordAgain(req, me, body?.myPassword, "staff.add");
  if (refused) return refused;
  /* added once under the form's key: sent again after a lost answer, it says "ok" and not "taken" */
  return onceByKey(`staff:${me.id}`, body?.requestKey, async () => {
    const hash = await hashPassword(body!.password as string);
    let id: string;
    try {
      const { rows } = await (await db()).query(
        `INSERT INTO staff (email, email_hash, name, role, password_hash, must_change_password) VALUES ($1, $2, $3, 'owner', $4, true) RETURNING id`,
        /* the name is kept as plain text: one that only looks encrypted is sealed, so it is never opened as someone's data */
        [seal(who.email), emailKey(who.email), plainText(who.name), hash],
      );
      id = String(rows[0].id);
    } catch (e) {
      if ((e as { code?: string }).code === "23505") return answer({ result: "taken" }, 409);
      throw e;
    }
    await audit(req, me.id, "staff.add", { type: "staff", id }, null, { email: who.email, name: who.name });
    /* the other owners hear of it by email (never the temporary password) */
    tellOtherStaff(me, "added", who);
    return answer({ result: "ok", id });
  });
});
