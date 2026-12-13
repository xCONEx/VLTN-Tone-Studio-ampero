// Levels of every channel of a USB audio input, read by a small native helper (native/levels-mac.c) because the browser engine gives the
// app only two of the pedal's eight channels. Desktop app on macOS (CoreAudio) and Windows (WASAPI). Owner: the Ampero Rig's level bar.

export interface LevelsInput {
  name: string;
  channels: number;
  rate: number;
}

export interface LevelsApi {
  /** Start reading the audio input whose name contains `match` (stops any earlier reading). `wave`: also send that channel's sound. */
  start(match: string, wave?: number): Promise<LevelsInput>;
  /** The sound of the `wave` channel, -1..1, at waveRate(rate) samples a second */
  onWave(cb: (samples: number[]) => void): () => void;
  stop(): Promise<void>;
  /** Peaks since the last message, linear 0..1, one per channel, about 30 times a second */
  onLevels(cb: (peaks: number[]) => void): () => void;
}

/** The rate the helper averages a channel down to: about 12 kHz (the same sum as in levels-mac.c and levels-win.cpp). */
export const waveRate = (rate: number) => (rate > 18000 ? rate / Math.round(rate / 12000) : rate);

/** A helper output line: "ready <name> <channels> <rate>", "L <peaks…>", "W <samples…>", "error <text>", or null for anything else. */
export function parseLevelsLine(line: string): { kind: "ready"; input: LevelsInput } | { kind: "levels"; peaks: number[] } | { kind: "wave"; samples: number[] } | { kind: "error"; text: string } | null {
  if (line.startsWith("L ")) {
    const peaks = line.slice(2).trim().split(/\s+/).map(Number);
    return peaks.length && peaks.length <= 64 && peaks.every((p) => Number.isFinite(p) && p >= 0) ? { kind: "levels", peaks } : null;
  }
  if (line.startsWith("W ")) {
    const samples = line.slice(2).trim().split(/\s+/).map((v) => Number(v) / 32767);
    return samples.length <= 8192 && samples.every((v) => Math.abs(v) <= 1) ? { kind: "wave", samples } : null;
  }
  const ready = /^ready (.+) (\d+) (\d+)$/.exec(line);
  if (ready) return { kind: "ready", input: { name: ready[1], channels: Number(ready[2]), rate: Number(ready[3]) } };
  if (line.startsWith("error ")) return { kind: "error", text: line.slice(6).trim() };
  return null;
}
