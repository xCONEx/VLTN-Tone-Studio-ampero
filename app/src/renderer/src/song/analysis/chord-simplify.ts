// Plain names for the detected chords. A band's chart says D, A, G, Bm: the detector sees what a pad or a delay adds as well (Asus4,
// Gsus2, D5, Bm7), and a power chord has no third at all. Naming the triad of the key keeps the chart readable, and the band generator
// still plays the right notes. The song's key, when it is known, decides the third of a chord that has none or a suspended one.

import { CHORD_STATES, CHORD_TYPES, NOTE_NAMES, chordNameOf, templateOf, type ChordState } from "./chord-templates";
import { parseKey } from "./chord-hmm";

type Quality = "major" | "minor";

const MAJOR_KEY: ReadonlyArray<readonly [number, Quality | "dim"]> = [[0, "major"], [2, "minor"], [4, "minor"], [5, "major"], [7, "major"], [9, "minor"], [11, "dim"]];
const MINOR_KEY: ReadonlyArray<readonly [number, Quality | "dim"]> = [[0, "minor"], [2, "dim"], [3, "major"], [5, "minor"], [7, "minor"], [8, "major"], [10, "major"]];

const typeIndex = (suffix: string) => CHORD_TYPES.findIndex((t) => t.suffix === suffix);
const MAJOR = typeIndex("");
const MINOR = typeIndex("m");

/** Chord types whose third is unknown or hidden, so the key decides it. */
const UNDECIDED = new Set(["5", "sus2", "sus4"]);
/** Types that only add notes to a triad that is already there. */
const MINOR_FAMILY = new Set(["m", "m7"]);
const MAJOR_FAMILY = new Set(["", "7", "maj7"]);

/** The quality the key gives a chord on `root`, or null when the root is not on the scale (or the key is unknown). */
export function keyQuality(root: number, key: string | null | undefined): Quality | null {
  const parsed = parseKey(key);
  if (!parsed) return null;
  const degree = (root - parsed.tonic + 12) % 12;
  const found = (parsed.mode === "major" ? MAJOR_KEY : MINOR_KEY).find(([d]) => d === degree);
  return !found || found[1] === "dim" ? null : found[1];
}

/** The triad state a detected state is named as: its type stripped to major or minor, and for 5, sus2 and sus4 the key's third. */
export function simplifiedState(state: ChordState, key: string | null | undefined): ChordState {
  if (state.type < 0) return state;
  const suffix = CHORD_TYPES[state.type].suffix;
  if (MAJOR_FAMILY.has(suffix)) return { root: state.root, type: MAJOR };
  if (MINOR_FAMILY.has(suffix)) return { root: state.root, type: MINOR };
  if (UNDECIDED.has(suffix)) return { root: state.root, type: keyQuality(state.root, key) === "minor" ? MINOR : MAJOR };
  return state; // dim and aug keep their names
}

/** The index of a state in CHORD_STATES, for callers that carry state numbers. */
export const stateIndex = (state: ChordState) => CHORD_STATES.findIndex((s) => s.root === state.root && s.type === state.type);

/** How much worse than the detected chord a chord of the key may fit the sound and still replace it. */
export const KEY_FIT_MARGIN = 0.1;

function fit(state: ChordState, treble: ArrayLike<number>): number {
  const template = templateOf(state.root, CHORD_TYPES[state.type]);
  let dot = 0,
    energy = 0;
  for (let i = 0; i < 12; i++) {
    dot += treble[i] * template[i];
    energy += treble[i] * treble[i];
  }
  return dot / (Math.sqrt(energy) || 1);
}

/**
 * The name of a detected chord as plain triads in the song's key. The type is simplified first. Then a chord the key does not have is
 * looked at again against the sound: a root on the scale with the wrong third (E in D major) becomes the key's chord (Em) when that fits
 * nearly as well, and a root off the scale becomes a chord of the key with that note in the bass (C#m is A/C#) when that fits nearly as
 * well. A chord the key does not have and the sound clearly says (C in D major) keeps its name. `treble` and `bass` are the run's mean chroma.
 */
export function nameInKey(state: ChordState, key: string | null | undefined, treble: ArrayLike<number>, bass: ArrayLike<number> | null): string {
  const plain = simplifiedState(state, key);
  const name = chordNameOf(plain, bass);
  if (plain.type < 0 || !parseKey(key)) return name;
  const here = fit(plain, treble);
  const quality = keyQuality(plain.root, key);
  if (quality) {
    const want = quality === "minor" ? MINOR : MAJOR;
    if (want !== plain.type && fit({ root: plain.root, type: want }, treble) >= here - KEY_FIT_MARGIN) return chordNameOf({ root: plain.root, type: want }, bass);
    return name;
  }
  let best: ChordState | null = null;
  let bestFit = here - KEY_FIT_MARGIN;
  for (let root = 0; root < 12; root++) {
    if (root === plain.root) continue;
    for (const type of [MAJOR, MINOR]) {
      if ((keyQuality(root, key) === "minor") !== (type === MINOR) || keyQuality(root, key) === null) continue;
      if (!CHORD_TYPES[type].tones.some((tone) => (root + tone) % 12 === plain.root)) continue;
      const score = fit({ root, type }, treble);
      if (score > bestFit) {
        bestFit = score;
        best = { root, type };
      }
    }
  }
  return best ? `${NOTE_NAMES[best.root]}${CHORD_TYPES[best.type].suffix}/${NOTE_NAMES[plain.root]}` : name;
}
