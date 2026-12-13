import { describe, expect, it } from "vitest";
import { parseLevelsLine, waveRate } from "@shared/host/levels";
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

describe("level reader lines", () => {
  it("reads the tuner's sound and its rate", () => {
    expect(parseLevelsLine("W 32767 0 -32767")).toEqual({ kind: "wave", samples: [1, 0, -1] });
    expect(parseLevelsLine("W 99999")).toBeNull();
    expect([waveRate(48000), waveRate(44100), waveRate(96000)]).toEqual([12000, 11025, 12000]);
  });
});
