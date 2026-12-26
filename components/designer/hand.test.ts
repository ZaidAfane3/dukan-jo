/* One movement of the hand is one Undo step (hand.ts), and a cancelled cut leaves none. */
import { beforeEach, describe, expect, it } from "vitest";
import { cancelCut, countStep, cutCancelling, dropCut, handOf, inCut, newHand, onCutCancel, openCut, watchPointer, type Steps } from "./hand";

let h: Steps<string>;
let cur: string;
let now: number;
const same = (a: string, b: string) => a === b;
/* a change of the design, coming from an event of this type */
const change = (to: string, event?: string, key: string | null = null) => {
  now += 10;
  countStep(h, cur, { key, el: null, hand: handOf(event), now, pause: 2500 });
  cur = to;
};
const box = new EventTarget() as unknown as Window;
const press = (type: string) => box.dispatchEvent(new Event(type));

beforeEach(() => {
  h = { past: [], future: [], key: null, tick: false };
  cur = "0";
  now = 0;
});

describe("a drag", () => {
  it("is one step however many times it moves, also after a pause", () => {
    const stop = watchPointer(box);
    change("a", "click");
    press("pointerdown");
    for (let i = 0; i < 150; i++) change(`m${i}`, "pointermove");
    now += 9000;
    change("end", "pointermove");
    press("pointerup");
    expect(h.past).toEqual(["0", "a"]);
    /* the next one is a step of its own */
    press("pointerdown");
    change("again", "pointermove");
    change("again2", "pointermove");
    press("pointerup");
    expect(h.past).toEqual(["0", "a", "end"]);
    stop();
  });

  it("holding a button down counts too, and a click after it is a new step", () => {
    const stop = watchPointer(box);
    press("pointerdown");
    change("1", "pointerdown");
    change("2");
    change("3");
    press("pointerup");
    change("4", "click");
    expect(h.past).toEqual(["0", "3"]);
    stop();
  });

  it("leaves typing and sliders as they were: a step per box", () => {
    const stop = watchPointer(box);
    press("pointerdown");
    change("1", "input", "zoom");
    change("2", "input", "zoom");
    now += 3000;
    change("3", "input", "zoom");
    change("4", "input", "title");
    press("pointerup");
    expect(h.past).toEqual(["0", "2", "3"]);
    stop();
  });
});

describe("a cut of a picture", () => {
  const cut = () => {
    const hand = newHand();
    const close = openCut(hand);
    return { hand, close, live: (to: string) => inCut(hand, () => change(to, "load")) };
  };
  const listen = () =>
    onCutCancel((hand) => {
      const was = dropCut(h, cur, hand, same);
      if (was !== null) cur = was;
    });

  it("is one step from its opening to Done", () => {
    const c = cut();
    for (let i = 0; i < 20; i++) c.live(`cut${i}`);
    c.live("done");
    c.close();
    change("next", "click");
    expect(h.past).toEqual(["0", "done"]);
  });

  it("Cancel leaves no step, and Redo is as it was", () => {
    h.past = ["p"];
    h.future = ["f"];
    const off = listen();
    const c = cut();
    c.live("cut1");
    c.live("cut2");
    expect(h.future).toEqual([]);
    let during = false;
    cancelCut(c.hand, () => {
      during = cutCancelling();
      change("0", "click");
    });
    expect([during, cutCancelling()]).toEqual([true, false]);
    expect([h.past, h.future, cur]).toEqual([["p"], ["f"], "0"]);
    off();
    c.close();
  });

  it("Cancel of a picture just added takes the step that added it too", () => {
    const off = listen();
    change("with it");
    const c = cut();
    c.live("cut1");
    cancelCut(c.hand, () => change("0", "click"));
    expect(h.past).toEqual([]);
    off();
    c.close();
  });

  it("what he did himself meanwhile keeps its own step, through a Cancel too", () => {
    const off = listen();
    const c = cut();
    c.live("cut1");
    change("cut1 + title", "input", "title");
    c.live("cut2 + title");
    change("cut2 + title + click", "click");
    expect(h.past).toEqual(["0", "cut1", "cut1 + title", "cut2 + title"]);
    cancelCut(c.hand, () => change("0 + title + click", "click"));
    expect(h.past).toHaveLength(5);
    expect(cur).toBe("0 + title + click");
    off();
    c.close();
  });

  it("a Cancel with nothing shown yet drops nothing", () => {
    change("1", "click");
    change("0", "click");
    const off = listen();
    const c = cut();
    cancelCut(c.hand, () => {});
    expect(h.past).toEqual(["0", "1"]);
    off();
    c.close();
  });
});
