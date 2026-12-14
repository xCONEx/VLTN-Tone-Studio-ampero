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

// A preset has no room for the name of a file it uses, so the names travel beside it, in `<preset>.names.json`.
type Names = Readonly<Record<string, string>>;

/** The text of the names file of a preset, or null when no file it uses has a name. */
export function namesFile(preset: Uint8Array, names: Names): string | null {
  const found = refsOf(preset).flatMap((c) => (names[String(c)] ? [[String(c), names[String(c)]]] : []));
  return found.length ? JSON.stringify({ amperoNames: 1, names: Object.fromEntries(found) }, null, 2) : null;
}

export function readNamesFile(text: string): Record<string, string> {
  const names = (JSON.parse(text) as { amperoNames?: unknown; names?: unknown } | null) ?? {};
  if (names.amperoNames !== 1 || !names.names || typeof names.names !== "object") throw new Error("This is not a names file of a preset.");
  return Object.fromEntries(Object.entries(names.names).filter((e): e is [string, string] => typeof e[1] === "string"));
}

/** Where a preset's file comes from: left where it is, another slot of the pedal, or a file of the pack sent to a free slot. */
export interface Source {
  /** "keep", "slot:<code>" or "file:<index>" */
  from: string;
  /** Free slot a pack file is sent to, 0-based */
  to?: number;
}

const plain = (name: string) => name.trim().slice(0, 16).trim().toLowerCase();

/**
 * Find each named file by its name: first on the pedal (its own slot wins), then among the pack's files. A name that is nowhere gets no
 * source. `device` is what the pedal lists, `names` that with the typed names over it.
 */
export function sourcesByName(codes: readonly number[], wanted: Names, device: Names, names: Names, files: readonly { kind: RefKind; name: string }[]): Record<number, Source> {
  const out: Record<number, Source> = {};
  const taken = new Set<number>();
  for (const code of codes) {
    const name = plain(wanted[String(code)] ?? "");
    const kind = kindOf(code);
    if (!name || !kind) continue;
    const { base, slots } = KINDS[kind];
    const all = [code, ...Array.from({ length: slots }, (_, i) => base + i)];
    // A typed name can outlive its file: only a slot the pedal lists can be used (its Sound Clone table is not known)
    const there = all.filter((c) => kind === "clone" || device[String(c)]).find((c) => [names[String(c)], device[String(c)]].some((n) => n !== undefined && plain(n) === name));
    if (there !== undefined) {
      out[code] = { from: there === code ? "keep" : `slot:${there}` };
      continue;
    }
    const file = files.findIndex((f) => f.kind === kind && plain(f.name) === name);
    const free = all.find((c) => !device[String(c)] && !taken.has(c));
    if (file < 0 || free === undefined) continue;
    taken.add(free);
    out[code] = { from: `file:${file}`, to: free - base };
  }
  return out;
}
