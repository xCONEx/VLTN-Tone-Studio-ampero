import { describe, expect, it } from "vitest";
import { PRESET_BYTES } from "./lib/files.mjs";
import { namesFile, packRefs, packSlots, readNamesFile, refLabel, refsOf, relink, sourcesByName } from "./pack";

function preset(codes: number[], name = "New") {
  const raw = new Uint8Array(PRESET_BYTES);
  const v = new DataView(raw.buffer);
  let at = 0;
  [10, 101, 6, 8, 72, 3989, 540, 178, 39, 45].forEach((n, tag) => {
    v.setUint32(at, tag, true);
    v.setUint32(at + 4, n, true);
    at += 8 + n;
  });
  raw.set(new TextEncoder().encode(name), 30);
  raw.fill(0xff, 177, 189);
  codes.forEach((c, i) => {
    raw[177 + i] = c >>> 24;
    v.setUint32(189 + 4 * i, c, true);
  });
  return raw;
}

const IR6 = 0x0a100005;
const IR20 = 0x0a100013;
const FACTORY = 0x07000000;

describe("preset packs", () => {
  it("finds the loaded files a preset uses, and which presets use them", () => {
    expect(refsOf(preset([FACTORY, IR6, 0x0f000008]))).toEqual([IR6, 0x0f000008]);
    expect(packRefs([{ file: "a", preset: preset([IR6], "One") }, { file: "b", preset: preset([IR6], "Two") }])).toEqual([{ code: IR6, usedBy: ["One", "Two"] }]);
    expect(refLabel(IR6)).toBe("User IR 6");
  });

  it("points a preset at another slot and changes nothing else", () => {
    const before = preset([FACTORY, IR6]);
    const after = relink(before, new Map([[IR6, IR20]]));
    expect(refsOf(after)).toEqual([IR20]);
    expect(after.filter((b, i) => b !== before[i])).toHaveLength(1);
  });

  it("lets two slots trade places", () => {
    const after = relink(preset([IR6, IR20]), new Map([[IR6, IR20], [IR20, IR6]]));
    expect(refsOf(after)).toEqual([IR20, IR6]);
  });

  it("never turns a file of one kind into another", () => {
    expect(() => relink(preset([IR6]), new Map([[IR6, 0x10000000]]))).toThrow(/cannot become/);
  });

  it("takes empty slots only", () => {
    expect(packSlots(["A", "Empty", "B", "Empty"], 0, 2)).toEqual([1, 3]);
    expect(() => packSlots(["Empty", "A"], 1, 1)).toThrow(/0 empty/);
  });
});

describe("finding files by name", () => {
  it("carries the names of the files a preset uses, and only those", () => {
    const text = namesFile(preset([IR6]), { [IR6]: "Mesa 412", [IR20]: "Other" })!;
    expect(readNamesFile(text)).toEqual({ [IR6]: "Mesa 412" });
    expect(namesFile(preset([FACTORY]), {})).toBeNull();
    expect(() => readNamesFile("{}")).toThrow(/not a names file/);
  });

  it("finds a name on the pedal, its own slot first", () => {
    const find = (device: Record<string, string>) => sourcesByName([IR6], { [IR6]: "Mesa 412" }, device, device, [])[IR6];
    expect(find({ [IR20]: "mesa 412 " })).toEqual({ from: `slot:${IR20}` });
    expect(find({ [IR6]: "Mesa 412", [IR20]: "Mesa 412" })).toEqual({ from: "keep" });
    expect(find({ [IR6]: "Other" })).toBeUndefined();
    expect(sourcesByName([IR6], { [IR6]: "Mesa 412" }, {}, { [IR20]: "Mesa 412" }, [])).toEqual({});
  });

  it("sends a file of that name to a free slot", () => {
    const files = [{ kind: "ir" as const, name: "Mesa 412" }, { kind: "ir" as const, name: "Twin" }];
    const taken = { [IR6]: "Other" };
    expect(sourcesByName([IR6, IR20], { [IR6]: "Mesa 412", [IR20]: "Twin" }, taken, taken, files)).toEqual({ [IR6]: { from: "file:0", to: 0 }, [IR20]: { from: "file:1", to: 19 } });
  });
});
