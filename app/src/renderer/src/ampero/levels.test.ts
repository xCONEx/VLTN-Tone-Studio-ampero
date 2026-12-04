import { describe, expect, it } from "vitest";
import { FLOOR_DB, isClip, meterPosition, peakDb } from "./levels";

describe("pedal levels", () => {
  it("reads the peak in dB below full scale", () => {
    expect(peakDb([0, -0.5, 0.25])).toBeCloseTo(-6.02, 1);
    expect(peakDb([0, 0])).toBe(FLOOR_DB);
    expect(isClip(peakDb([1]))).toBe(true);
    expect(isClip(peakDb([0.9]))).toBe(false);
  });

  it("places a level on the meter", () => {
    expect([meterPosition(FLOOR_DB), meterPosition(-30), meterPosition(0)]).toEqual([0, 0.5, 1]);
  });
});
