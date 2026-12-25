/* What is kept of a merchant's 2-step recovery codes: a fingerprint made with the server's key and his account, never
   one that a copy of the database is enough to check codes against. */
import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { expect, it } from "vitest";
import { newRecoveryCodes, recoveryHash, typedRecovery, useRecoveryCode } from "./recovery";

const sha = (t: string) => createHash("sha256").update(t).digest("hex");

it("what is kept can't be made from the code alone, and is another one for each account", () => {
  const { codes, hashes } = newRecoveryCodes("7");
  expect(new Set(codes).size).toBe(10);
  codes.forEach((shown, i) => {
    const code = typedRecovery(shown);
    expect(hashes[i]).toBe(recoveryHash("7", code));
    for (const open of [code, shown, `7:${code}`, `recovery:7:${code}`]) expect(hashes).not.toContain(sha(open));
    expect(recoveryHash("8", code)).not.toBe(hashes[i]);
  });
});

it("a code as it was shown, or typed loosely, is looked for as what is kept of it", async () => {
  const { codes, hashes } = newRecoveryCodes("7");
  const asked: unknown[][] = [];
  const q = { query: async (_: string, p: unknown[]) => (asked.push(p), { rowCount: hashes.includes(String(p[1])) ? 1 : 0 }) } as unknown as PoolClient;
  expect(await useRecoveryCode("7", ` ${codes[3].toLowerCase()} `, q)).toBe(true);
  expect(asked).toEqual([["7", hashes[3]]]);
  expect(await useRecoveryCode("8", codes[3], q)).toBe(false);
});
