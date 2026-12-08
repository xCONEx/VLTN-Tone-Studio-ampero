import { describe, expect, it } from "vitest";
import { chocolateProject, midiMapText } from "./controllers";

const patches = [{ slot: 15, name: "AC30 WORSHIP" }, { slot: 200, name: "Lead" }, { slot: 0, name: "Clean" }, { slot: 1, name: "Dly" }, { slot: 2, name: "Five" }];

describe("controller files", () => {
  it("puts the setlist on switches A–D in groups of four, with the Ampero's bank and program", () => {
    const p = chocolateProject("Domingo", patches, 1);
    expect(p.groups).toHaveLength(2);
    expect(p.groups[0].switches.B.actions[0].messages[0]).toEqual({ type: "pc", channel: 1, program: 72, bank: { msb: 1 }, destinationId: "ampero" });
    expect(p.groups[1].switches.B).toEqual({ label: "", actions: [] });
    expect(p.groups[0].switches.A.label).toBe("016 AC30 WORSHIP");
  });
  it("refuses what a Chocolate Plus cannot hold", () => {
    expect(() => chocolateProject("x", Array.from({ length: 33 }, (_, i) => ({ slot: i, name: "p" })), 1)).toThrow(/32/);
    expect(() => chocolateProject("x", patches, 17)).toThrow(RangeError);
  });
  it("writes a map any controller can be set up from", () => {
    expect(midiMapText("Domingo", patches, 1)).toContain("2\t201\t1\t72\tLead");
  });
});
