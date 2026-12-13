import { describe, expect, it } from "vitest";
import { detectPitch, noteOf } from "./pitch";

const RATE = 12000;
// A string-like tone: the fundamental with two weaker harmonics
const tone = (hz: number) => Float32Array.from({ length: 4096 }, (_, i) => [1, 0.5, 0.3].reduce((s, a, h) => s + 0.2 * a * Math.sin((2 * Math.PI * hz * (h + 1) * i) / RATE), 0));

describe("tuner pitch", () => {
  it("finds the open strings of bass and guitar within 2 cents", () => {
    for (const hz of [30.87, 41.2, 82.41, 110, 146.83, 196, 246.94, 329.63, 880]) {
      const got = detectPitch(tone(hz), RATE);
      expect(got, `${hz} Hz`).not.toBeNull();
      expect(Math.abs(1200 * Math.log2(got! / hz)), `${hz} Hz gave ${got}`).toBeLessThan(2);
    }
  });

  it("says nothing on silence or noise", () => {
    expect(detectPitch(new Float32Array(4096), RATE)).toBeNull();
    let seed = 1;
    expect(detectPitch(Float32Array.from({ length: 4096 }, () => ((seed = (seed * 48271) % 2147483647) / 2147483647 - 0.5) * 0.4), RATE)).toBeNull();
  });

  it("names the note and the cents", () => {
    expect(noteOf(440)).toEqual({ name: "A", octave: 4, cents: 0 });
    expect(noteOf(82.41)).toEqual({ name: "E", octave: 2, cents: 0 });
    expect(noteOf(440 * 2 ** (20 / 1200)).cents).toBe(20);
  });
});
