import { describe, expect, it } from "vitest";
import { analyseRouting, describeRouting } from "./routing";
import type { Routing, RoutingIo } from "./lib/stage.mjs";

const io = (out: boolean, chain: 0 | 1, source: number): RoutingIo => ({ out, chain, source, a: 0, b: 0 });
const routing = (o: Partial<Routing> & { i1?: number; o0?: number; o1?: number }): Routing => ({
  split: o.split ?? null,
  mix: o.mix ?? null,
  in: [io(false, 0, 0), io(false, 1, o.i1 ?? 6)],
  out: [io(true, 0, o.o0 ?? 0), io(true, 1, o.o1 ?? 3)],
  serial: o.serial ?? false,
});

describe("routing", () => {
  it("says chain A only when B has no input", () => {
    const r = routing({});
    expect(analyseRouting(r).type).toBe("Chain A only");
    expect(describeRouting(r)).toMatch(/Chain B has no input/);
  });
  it("knows a serial chain: A, then B, out on B", () => {
    const r = routing({ split: 6, serial: true, i1: 5, o0: 2, o1: 0 });
    const a = analyseRouting(r);
    expect(a.type).toBe("Serial");
    expect(a.paths[0]!.pos.length).toBe(12);
    expect(describeRouting(r)).toMatch(/then all of chain B/);
  });
  it("describes a split and mix", () => {
    const r = routing({ split: 2, mix: 4, i1: 5 });
    expect(analyseRouting(r).type).toBe("Split-Mix");
    expect(describeRouting(r)).toMatch(/splits before A3/);
    expect(describeRouting(r)).toMatch(/join again before A5/);
  });
  it("tells two separate chains", () => {
    const r = routing({ i1: 0, o1: 0 });
    expect(analyseRouting(r).type).toBe("Parallel");
    expect(analyseRouting(r).usedB).toBe(true);
  });
});
