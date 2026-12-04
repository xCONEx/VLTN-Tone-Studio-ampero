// Installing new presets that point at User IRs, NAM models or Sound Clones. A preset only stores the slot number of such a file (as the
// model code of a block), so a preset can be pointed at another slot without touching anything else in it: knobs, scenes and the rest
// stay byte for byte. Only the presets being installed are changed.
import { presetName, presetProblem } from "./lib/files.mjs";

export type RefKind = "ir" | "nam" | "clone";

export const KINDS: Record<RefKind, { base: number; slots: number; label: string }> = {
  ir: { base: 0x0a100000, slots: 50, label: "User IR" },
  nam: { base: 0x10000000, slots: 30, label: "NAM Slot" },
  clone: { base: 0x0f000000, slots: 30, label: "Sound Clone" },
};

// Where the 12 blocks keep their module (0xff = no block) and model code, in a preset
const MODULES_AT = 177;
const CODES_AT = 189;
const BLOCKS = 12;

export function kindOf(code: number): RefKind | null {
  const found = (Object.keys(KINDS) as RefKind[]).find((k) => code >= KINDS[k].base && code < KINDS[k].base + KINDS[k].slots);
  return found ?? null;
}

export const refLabel = (code: number) => {
  const kind = kindOf(code);
  return kind ? `${KINDS[kind].label} ${code - KINDS[kind].base + 1}` : `0x${code.toString(16)}`;
};

const view = (preset: Uint8Array) => new DataView(preset.buffer, preset.byteOffset, preset.byteLength);

/** The codes of the loaded files a preset uses, each once. */
export function refsOf(preset: Uint8Array): number[] {
  const dv = view(preset);
  const found = new Set<number>();
  for (let i = 0; i < BLOCKS; i++) {
    const code = dv.getUint32(CODES_AT + 4 * i, true);
    if (preset[MODULES_AT + i] !== 0xff && kindOf(code)) found.add(code);
  }
  return [...found];
}

/** A copy of the preset with the files at `map`'s keys taken from its values. All moves happen at once, so two slots can trade places. */
export function relink(preset: Uint8Array, map: ReadonlyMap<number, number>): Uint8Array {
  const problem = presetProblem(preset);
  if (problem) throw new Error(problem);
  for (const [from, to] of map) if (kindOf(from) !== kindOf(to)) throw new Error(`${refLabel(from)} cannot become ${refLabel(to)}.`);
  const out = preset.slice();
  const dv = view(out);
  for (let i = 0; i < BLOCKS; i++) {
    if (out[MODULES_AT + i] === 0xff) continue;
    const to = map.get(view(preset).getUint32(CODES_AT + 4 * i, true));
    if (to !== undefined) dv.setUint32(CODES_AT + 4 * i, to, true);
  }
  return out;
}

export interface PackPreset {
  file: string;
  preset: Uint8Array;
}

export interface RefUse {
  code: number;
  /** Names of the presets of the pack that use it */
  usedBy: string[];
}

export function packRefs(presets: readonly PackPreset[]): RefUse[] {
  const map = new Map<number, string[]>();
  for (const p of presets) for (const code of refsOf(p.preset)) map.set(code, [...(map.get(code) ?? []), presetName(p.preset) || p.file]);
  return [...map].map(([code, usedBy]) => ({ code, usedBy })).sort((a, b) => a.code - b.code);
}

/** The empty slots the pack goes into: from `first` on, one per preset. Throws when there are not enough. */
export function packSlots(names: readonly string[], first: number, count: number): number[] {
  const free = names.map((n, i) => (n.trim() === "Empty" && i >= first ? i : -1)).filter((i) => i >= 0);
  if (free.length < count) throw new Error(`There are ${free.length} empty slots from there on, and the pack has ${count} presets.`);
  return free.slice(0, count);
}
