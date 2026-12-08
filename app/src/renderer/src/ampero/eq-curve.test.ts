import { describe, expect, it } from "vitest";
import { bandDb, curveDb, type Band } from "./eq-curve";

const band = (kind: Band["kind"], freq: number, gain = 0, q = 0.7): Band => ({ kind, on: true, freq, q, gain });

describe("EQ curve", () => {
  it("peaks by the band's gain at its frequency and is flat far from it", () => {
    expect(bandDb(band("peak", 500, 12, 1.4), 500)).toBeCloseTo(12, 1);
    expect(Math.abs(bandDb(band("peak", 500, 12, 1.4), 15000))).toBeLessThan(0.3);
  });
  it("shelves and cuts go the right way", () => {
    expect(bandDb(band("lowshelf", 200, -6), 30)).toBeCloseTo(-6, 0);
    expect(bandDb(band("highshelf", 4000, 6), 16000)).toBeCloseTo(6, 0);
    expect(bandDb(band("lowcut", 100), 25)).toBeLessThan(-15);
    expect(bandDb(band("highcut", 5000), 18000)).toBeLessThan(-15);
  });
  it("adds only the bands that are on", () => {
    const a = band("peak", 500, 6, 1);
    expect(curveDb([a, { ...a, on: false }], 500)).toBeCloseTo(6, 1);
  });
});
