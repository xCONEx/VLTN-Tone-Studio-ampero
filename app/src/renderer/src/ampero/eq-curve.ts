// The response of the pedal's global EQ, drawn as one curve. Each band is computed as the standard filter of its kind (Robert
// Bristow-Johnson's audio EQ cookbook) at the pedal's 44.1 kHz. Hotone's own filters may differ in detail: the curve is a close picture,
// not a measurement.
import { EQ_BANDS } from "./lib/eq.mjs";

const RATE = 44100;
export type BandKind = "lowcut" | "lowshelf" | "peak" | "highshelf" | "highcut";
export const KINDS: BandKind[] = ["lowcut", "lowshelf", "peak", "peak", "peak", "peak", "highshelf", "highcut"];

export interface Band {
  kind: BandKind;
  on: boolean;
  freq: number;
  q: number;
  gain: number;
}

export function bandsOf(values: readonly number[]): Band[] {
  return EQ_BANDS.map((b, i) => ({ kind: KINDS[i], on: values[b.on] >= 0.5, freq: values[b.freq], q: Math.max(0.1, values[b.q]), gain: b.gain === undefined ? 0 : values[b.gain] }));
}

function coefficients({ kind, freq, q, gain }: Band): number[] {
  const A = Math.pow(10, gain / 40);
  const w = (2 * Math.PI * Math.min(freq, RATE * 0.49)) / RATE;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / (2 * q);
  const s = 2 * Math.sqrt(A) * alpha;
  switch (kind) {
    case "peak":
      return [1 + alpha * A, -2 * cos, 1 - alpha * A, 1 + alpha / A, -2 * cos, 1 - alpha / A];
    case "lowshelf":
      return [A * (A + 1 - (A - 1) * cos + s), 2 * A * (A - 1 - (A + 1) * cos), A * (A + 1 - (A - 1) * cos - s), A + 1 + (A - 1) * cos + s, -2 * (A - 1 + (A + 1) * cos), A + 1 + (A - 1) * cos - s];
    case "highshelf":
      return [A * (A + 1 + (A - 1) * cos + s), -2 * A * (A - 1 + (A + 1) * cos), A * (A + 1 + (A - 1) * cos - s), A + 1 - (A - 1) * cos + s, 2 * (A - 1 - (A + 1) * cos), A + 1 - (A - 1) * cos - s];
    case "lowcut":
      return [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2, 1 + alpha, -2 * cos, 1 - alpha];
    case "highcut":
      return [(1 - cos) / 2, 1 - cos, (1 - cos) / 2, 1 + alpha, -2 * cos, 1 - alpha];
  }
}

/** Gain in dB of one band at frequency `f` */
export function bandDb(band: Band, f: number): number {
  const [b0, b1, b2, a0, a1, a2] = coefficients(band);
  const w = (2 * Math.PI * f) / RATE;
  const c1 = Math.cos(w), s1 = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w);
  const nr = b0 + b1 * c1 + b2 * c2, ni = -(b1 * s1 + b2 * s2);
  const dr = a0 + a1 * c1 + a2 * c2, di = -(a1 * s1 + a2 * s2);
  return 10 * Math.log10((nr * nr + ni * ni) / (dr * dr + di * di));
}

/** The whole EQ at frequency `f`: the bands that are on, added up */
export const curveDb = (bands: readonly Band[], f: number) => bands.reduce((sum, b) => (b.on ? sum + bandDb(b, f) : sum), 0);
