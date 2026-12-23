/* A merchant's account is signed in on one device at a time (server/auth.ts makeSession). It holds only while every
   session is made there, and every merchant route answers a signed-out browser through signedOut, which says why. */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "..");
const files = ["app", "server"].flatMap((d) =>
  readdirSync(path.join(root, d), { recursive: true, encoding: "utf8" })
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
    .map((f) => path.join(d, f).replace(/\\/g, "/")),
);
const text = (f: string) => readFileSync(path.join(root, f), "utf8");
const makes = (s: string) => s.match(/\b(INSERT\s+INTO|MERGE\s+INTO|COPY)\s+"?sessions"?(?!\w)/gi)?.length ?? 0;

describe("one device at a time", () => {
  it("a merchant's session is made in one place, which ends the account's others", () => {
    expect(files.filter((f) => makes(text(f)))).toEqual(["server/auth.ts"]);
    const auth = text("server/auth.ts");
    expect(makes(auth)).toBe(1);
    const at = auth.indexOf("async function makeSession(");
    const body = auth.slice(at, auth.indexOf("\n}", at));
    expect(makes(body)).toBe(1);
    expect(body).toMatch(/if \(!pendingTotp\) await c\.query\(`UPDATE sessions SET replaced_at = now\(\) WHERE account_id = \$1 AND token_hash <> \$2/);
    /* every use of it runs under the account's lock */
    for (const m of auth.matchAll(/await makeSession\(/g)) {
      const before = auth.slice(0, m.index);
      expect(before.lastIndexOf("underAccountLock(")).toBeGreaterThan(before.lastIndexOf("\n}"));
    }
  });

  it("an ended session, or one waiting for its code, is never turned into a signed-in one", () => {
    for (const f of files) expect(text(f), f).not.toMatch(/UPDATE\s+sessions\s+SET[^`]*(replaced_at\s*=\s*NULL|pending_totp\s*=)/i);
  });

  it("only sessions still standing are read as signed in", () => {
    for (const f of files)
      for (const q of text(f).match(/(FROM|JOIN) sessions\b[^`]*/g) ?? []) {
        if (/account_id = \$1/.test(q) && !/token_hash/.test(q)) continue; /* ends them */
        if (/^FROM sessions WHERE token_hash = \$1$/.test(q)) continue; /* a log out, or whose lock to take */
        if (/^FROM sessions WHERE expires_at < now\(\) OR/.test(q)) continue; /* the clean-up */
        if (/account_id = \$1 AND token_hash <> \$2$/.test(q)) continue; /* a new password ends the others */
        expect(q, f).toContain("replaced_at");
      }
  });

  it("merchant routes say why he is signed out", () => {
    /* the visitor's own answers: a guest's import, and the 2-step code of a sign-in that is not finished */
    const own: Record<string, number> = { "app/api/instagram/guard.ts": 1 };
    for (const f of files.filter((x) => /\bcurrentAccount\(/.test(text(x)))) {
      const plain = text(f).match(/answer\(\{ result: "(none|signed-out)"[^)]*\}, 401\)/g)?.length ?? 0;
      expect(plain, f).toBe(own[f] ?? 0);
    }
  });
});
