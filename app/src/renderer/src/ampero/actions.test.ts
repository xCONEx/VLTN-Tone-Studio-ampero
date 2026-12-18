import { describe, expect, it } from "vitest";
import { GestureDetector, nextValue, ruleApplies, type Gesture, type Rule, type Timers } from "./actions";

describe("nextValue", () => {
  it("adds and subtracts but never passes a limit", () => {
    expect(nextValue("add", 35, 10, 0, 100, 35)).toBe(45);
    expect(nextValue("add", 95, 10, 0, 100, 35)).toBe(100);
    expect(nextValue("sub", 5, 10, 0, 100, 35)).toBe(0);
  });
  it("changes by a percentage, sets, and goes back to the original", () => {
    expect(nextValue("percent", 40, 25, 0, 100, 40)).toBe(50);
    expect(nextValue("percent", 90, 25, 0, 100, 40)).toBe(100);
    expect(nextValue("set", 40, 80, 0, 100, 40)).toBe(80);
    expect(nextValue("restore", 90, 0, 0, 100, 40)).toBe(40);
  });
  it("climbs the way the example in the request does: Gain 35 +10, +10", () => {
    let v = 35;
    const seen = [1, 2, 3].map(() => (v = nextValue("add", v, 10, 0, 100, 35)));
    expect(seen).toEqual([45, 55, 65]);
  });
});

describe("ruleApplies", () => {
  const rule: Rule = { id: "a", cc: 20, gesture: "single", scenes: [0, 2], steps: [] };
  it("checks controller, gesture and scene", () => {
    expect(ruleApplies(rule, 20, "single", 0)).toBe(true);
    expect(ruleApplies(rule, 20, "single", 1)).toBe(false);
    expect(ruleApplies(rule, 21, "single", 0)).toBe(false);
    expect(ruleApplies(rule, 20, "double", 0)).toBe(false);
    expect(ruleApplies({ ...rule, scenes: [] }, 20, "single", 4)).toBe(true);
  });
});

/** Timers that only move when the test says so */
function clock() {
  let now = 0;
  const jobs = new Map<number, { at: number; fn: () => void }>();
  let next = 1;
  const timers: Timers = {
    set: (fn, ms) => {
      jobs.set(next, { at: now + ms, fn });
      return next++;
    },
    clear: (id) => void jobs.delete(id as number),
  };
  const advance = (ms: number) => {
    now += ms;
    for (const [id, j] of [...jobs]) if (j.at <= now) {
      jobs.delete(id);
      j.fn();
    }
  };
  return { timers, advance };
}

function detector(double: boolean) {
  const out: Gesture[] = [];
  const c = clock();
  const d = new GestureDetector((_cc, g) => out.push(g), () => double, { holdMs: 500, doubleMs: 300 }, c.timers);
  return { out, d, advance: c.advance };
}

describe("GestureDetector", () => {
  it("reports a single press at once when no rule needs a double press", () => {
    const { out, d } = detector(false);
    d.input(20, 127);
    d.input(20, 0);
    expect(out).toEqual(["single"]);
  });
  it("waits for a second press when a rule needs one", () => {
    const { out, d, advance } = detector(true);
    d.input(20, 127);
    d.input(20, 0);
    expect(out).toEqual([]);
    advance(300);
    expect(out).toEqual(["single"]);
  });
  it("reports a double press", () => {
    const { out, d, advance } = detector(true);
    d.input(20, 127);
    d.input(20, 0);
    advance(100);
    d.input(20, 127);
    d.input(20, 0);
    advance(1000);
    expect(out).toEqual(["double"]);
  });
  it("reports hold while pressed, then long and release on letting go", () => {
    const { out, d, advance } = detector(false);
    d.input(20, 127);
    advance(500);
    expect(out).toEqual(["hold"]);
    d.input(20, 0);
    expect(out).toEqual(["hold", "long", "release"]);
  });
  it("keeps controllers apart and ignores repeated values", () => {
    const { out, d } = detector(false);
    d.input(20, 127);
    d.input(20, 127);
    d.input(21, 127);
    d.input(20, 0);
    d.input(21, 0);
    expect(out).toEqual(["single", "single"]);
  });
});

import { PEDAL_KEY, pressedFootswitches, triggerKey } from "./actions";

describe("pedal footswitch triggers", () => {
  const order = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const fs = [[1], [2, 3], []];
  const used = () => true;
  const states = (on: number[]) => Array.from({ length: 12 }, (_, i) => (on.includes(i) ? 1 : 0));

  it("finds the footswitch whose block changed", () => {
    expect(pressedFootswitches(states([1]), states([]), order, fs, used)).toEqual([0]);
    expect(pressedFootswitches(states([]), states([3]), order, fs, used)).toEqual([1]);
    expect(pressedFootswitches(states([]), states([]), order, fs, used)).toEqual([]);
  });
  it("follows the order of the blocks, not the slot numbers", () => {
    // slot 5 sits at position 1
    const moved = [0, 5, 2, 3, 4, 1, 6, 7, 8, 9, 10, 11];
    expect(pressedFootswitches(states([]), states([5]), moved, fs, used)).toEqual([0]);
  });
  it("ignores empty slots and blocks no footswitch holds", () => {
    expect(pressedFootswitches(states([]), states([1]), order, fs, (slot) => slot !== 1)).toEqual([]);
    expect(pressedFootswitches(states([]), states([9]), order, fs, used)).toEqual([]);
  });
  it("gives the pedal's footswitches keys apart from any Control Change", () => {
    expect(triggerKey({ id: "x", source: "pedal", fs: 2, cc: 20, gesture: "single", scenes: [], steps: [] })).toBe(PEDAL_KEY + 2);
    expect(triggerKey({ id: "x", cc: 20, gesture: "single", scenes: [], steps: [] })).toBe(20);
  });
});
