/* Long work is done a little at a time (components/steps.ts, server/pause.ts): the same answer as all at once, and what
   waits is let in between. */
import { describe, expect, it } from "vitest";
import { atOnce, mapSteps, type Steps } from "@/components/steps";
import { paced } from "./pause";

const busy = (ms: number) => {
  const end = performance.now() + ms;
  while (performance.now() < end);
};

describe("work done in steps", () => {
  it("gives the same whether done at once or with pauses", async () => {
    const list = Array.from({ length: 2_003 }, (_, i) => i);
    const odd = (x: number) => (x % 2 ? x * 3 : undefined);
    const want = list.filter((x) => x % 2).map((x) => x * 3);
    expect(atOnce(mapSteps(list, odd))).toEqual(want);
    expect(await paced(mapSteps(list, odd, 7))).toEqual(want);
  });

  it("others are served many times while it runs, never only at its end", async () => {
    function* work(): Steps<string> {
      for (let i = 0; i < 60; i++) {
        busy(5);
        yield;
      }
      return "done";
    }
    let served = 0;
    let on = true;
    const other = () => void (served++, on && setImmediate(other));
    setImmediate(other);
    expect(await paced(work())).toBe("done");
    on = false;
    /* 300 ms of work, at most about 17 ms at a time */
    expect(served).toBeGreaterThan(10);
  });

  it("what goes wrong inside is the caller's", async () => {
    function* work(): Steps<never> {
      yield;
      throw new Error("no");
    }
    await expect(paced(work())).rejects.toThrow("no");
  });
});
