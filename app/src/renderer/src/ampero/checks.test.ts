import { describe, expect, it } from "vitest";
import type { Patch } from "./lib/protocol.mjs";
import { checkScene } from "./checks";

const patch = (modules: number[], on: number[], volume = 70): Patch => {
  const slots = (a: number[]) => [...a, ...Array(12 - a.length).fill(a === modules ? 0xff : 0)];
  return {
    index: 0, name: "t", style: "", order: Array.from({ length: 12 }, (_, i) => i),
    modules: slots(modules).map((m, i) => (i < modules.length ? m : 0xff)), codes: Array(12).fill(0), params: [], scenes: 3, sceneNames: [],
    onoff: [on.concat(Array(12 - on.length).fill(0)), [], []], volumes: [volume, 70, 70],
  } as Patch;
};

describe("checkScene", () => {
  it("warns about an amp without a cab", () => {
    expect(checkScene(patch([3, 4, 9], [1, 1, 1]), 0).map((n) => n.level)).toEqual(["warn"]);
  });
  it("is quiet for amp plus cab", () => {
    expect(checkScene(patch([4, 6], [1, 1]), 0)).toEqual([]);
  });
  it("calls volume 0 bad and lists it first", () => {
    const n = checkScene(patch([4], [1], 0), 0);
    expect(n[0]!.level).toBe("bad");
    expect(n.length).toBe(2);
  });
  it("warns about two cabs and about every block off", () => {
    expect(checkScene(patch([4, 6, 7], [1, 1, 1]), 0).some((n) => /stack/.test(n.text))).toBe(true);
    expect(checkScene(patch([4, 6], [0, 0]), 0).some((n) => /off in this scene/.test(n.text))).toBe(true);
  });
});
