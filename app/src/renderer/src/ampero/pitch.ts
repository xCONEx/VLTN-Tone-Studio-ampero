// Pitch of a single note (the YIN method): for the on-screen tuner.

const LOWEST = 27; // a five-string bass's low B is 30.9 Hz
const HIGHEST = 1400;
const QUIET = 0.003;

/** The note's frequency in Hz, or null when there is silence or no clear pitch. */
export function detectPitch(samples: Float32Array, rate: number): number | null {
  const longest = Math.ceil(rate / LOWEST);
  const window = samples.length - longest;
  if (window < longest) return null;
  let energy = 0;
  for (let i = 0; i < samples.length; i++) energy += samples[i] * samples[i];
  if (Math.sqrt(energy / samples.length) < QUIET) return null;

  const diff = new Float64Array(longest + 1);
  diff[0] = 1;
  let running = 0;
  for (let lag = 1; lag <= longest; lag++) {
    let sum = 0;
    for (let i = 0; i < window; i++) {
      const d = samples[i] - samples[i + lag];
      sum += d * d;
    }
    running += sum;
    diff[lag] = running ? (sum * lag) / running : 1;
  }
  let lag = Math.max(2, Math.floor(rate / HIGHEST));
  while (lag < longest && diff[lag] >= 0.15) lag++;
  if (lag >= longest) return null;
  while (lag + 1 < longest && diff[lag + 1] < diff[lag]) lag++;
  const [a, b, c] = [diff[lag - 1], diff[lag], diff[lag + 1]];
  const bend = a - 2 * b + c;
  return rate / (lag + (bend ? (a - c) / (2 * bend) : 0));
}

const NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];

/** The nearest note with A4 = 440 Hz, and how far off it is in cents (-50..50). */
export function noteOf(hz: number) {
  const midi = 69 + 12 * Math.log2(hz / 440);
  const near = Math.round(midi);
  return { name: NAMES[((near % 12) + 12) % 12], octave: Math.floor(near / 12) - 1, cents: Math.round((midi - near) * 100) };
}
