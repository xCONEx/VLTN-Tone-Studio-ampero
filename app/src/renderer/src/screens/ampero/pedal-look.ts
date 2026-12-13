// What makes one model's box look different from the next: the knobs and the trim, chosen by its name. The catalog and the board share it.

export const KNOBS = [
  { skirt: "#111113", cap: ["#4a4a50", "#0c0c0e"], mark: "#ffffff" },
  { skirt: "#70737b", cap: ["#ffffff", "#8d9097"], mark: "#141416" },
  { skirt: "#b9ae93", cap: ["#fffaea", "#d8cba9"], mark: "#2a2418" },
];

/** A small number that stays the same for a name, so neighbours do not look alike */
const hash = (text: string) => [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

export function lookOf(name: string) {
  const seed = hash(name);
  return { knob: KNOBS[seed % KNOBS.length]!, trim: seed % 3 };
}

export type KnobLook = (typeof KNOBS)[number];
