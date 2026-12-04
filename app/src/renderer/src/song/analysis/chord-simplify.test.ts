import { describe, expect, it } from "vitest";
import { CHORD_STATES, CHORD_TYPES, templateOf } from "./chord-templates";
import { keyQuality, nameInKey, simplifiedState } from "./chord-simplify";

const state = (root: number, suffix: string) => ({ root, type: CHORD_TYPES.findIndex((t) => t.suffix === suffix) });
const suffixOf = (s: { type: number }) => CHORD_TYPES[s.type].suffix;

describe("keyQuality", () => {
  it("gives the triad quality of a scale degree, and null off the scale or without a key", () => {
    expect(keyQuality(11, "D major")).toBe("minor"); // Bm
    expect(keyQuality(9, "D major")).toBe("major"); // A
    expect(keyQuality(0, "D major")).toBeNull(); // C is not in D major
    expect(keyQuality(9, null)).toBeNull();
  });
});

describe("simplifiedState", () => {
  it("strips sevenths, keeping the triad", () => {
    expect(suffixOf(simplifiedState(state(11, "m7"), "D major"))).toBe("m");
    expect(suffixOf(simplifiedState(state(2, "maj7"), "D major"))).toBe("");
    expect(suffixOf(simplifiedState(state(9, "7"), "D major"))).toBe("");
  });

  it("lets the key decide the third of a power chord or a sus chord", () => {
    expect(suffixOf(simplifiedState(state(2, "5"), "D major"))).toBe(""); // D5 is D
    expect(suffixOf(simplifiedState(state(9, "sus4"), "D major"))).toBe(""); // Asus4 is A
    expect(suffixOf(simplifiedState(state(11, "sus2"), "D major"))).toBe("m"); // Bsus2 is Bm in D
    expect(suffixOf(simplifiedState(state(0, "5"), "D major"))).toBe(""); // C5 off the scale: major
    expect(suffixOf(simplifiedState(state(7, "sus2"), null))).toBe(""); // no key: major
  });

  it("leaves diminished, augmented and no chord alone", () => {
    expect(simplifiedState(state(1, "dim"), "D major")).toEqual(state(1, "dim"));
    expect(simplifiedState(state(1, "aug"), "D major")).toEqual(state(1, "aug"));
    expect(simplifiedState(CHORD_STATES[CHORD_STATES.length - 1], "D major").type).toBe(-1);
  });
});

/** A chroma with the chord's template, normalised: what a clean recording of that chord looks like. */
const chroma = (root: number, suffix: string) => Array.from(templateOf(root, CHORD_TYPES[CHORD_TYPES.findIndex((t) => t.suffix === suffix)]));
const bassOf = (pc: number) => Array.from({ length: 12 }, (_, i) => (i === pc ? 1 : 0));

describe("nameInKey", () => {
  it("keeps a chord the key has, and plain names of the key", () => {
    expect(nameInKey(state(2, "5"), "D major", chroma(2, "5"), null)).toBe("D");
    expect(nameInKey(state(9, "sus4"), "D major", chroma(9, "sus4"), null)).toBe("A");
    expect(nameInKey(state(11, "m7"), "D major", chroma(11, "m7"), null)).toBe("Bm");
  });

  it("reads C#m with C# in the bass as A/C# when the sound is an A chord", () => {
    expect(nameInKey(state(1, "m7"), "D major", chroma(9, ""), bassOf(1))).toBe("A/C#");
  });

  it("keeps a chord off the key that the sound clearly says", () => {
    expect(nameInKey(state(0, ""), "D major", chroma(0, ""), bassOf(0))).toBe("C");
  });

  it("turns E into Em in D major when the third is not clearly major", () => {
    const ambiguous = chroma(4, "5");
    expect(nameInKey(state(4, ""), "D major", ambiguous, null)).toBe("Em");
    expect(nameInKey(state(4, ""), "D major", chroma(4, ""), null)).toBe("E");
  });

  it("does nothing without a key", () => {
    expect(nameInKey(state(11, "m7"), null, chroma(11, "m7"), null)).toBe("Bm");
  });
});
