// The tone creator: ready recipes of a patch with three scenes (clean, drive, solo), built into an empty slot.
// A preset write keeps one set of values for all three scenes, so the patch is written with scene 1 and the other scenes are then set on
// the pedal, live, and saved (checked on a real Stomp II).
import { addBlock, chainBlocks, removeBlock, setFootswitch, NONE } from "./lib/patch.mjs";

/** A value, or one for each scene */
type PerScene = number | readonly [number, number, number];

interface RecipeBlock {
  /** Catalog module index and model name */
  module: number;
  model: string;
  /** Which scenes it is on in; all of them by default */
  on?: readonly [boolean, boolean, boolean];
  values: Record<number, PerScene>;
}

export interface Recipe {
  id: string;
  title: string;
  about: string;
  /** Patch name, at most 16 characters */
  name: string;
  volumes: readonly [number, number, number];
  blocks: RecipeBlock[];
}

export const SCENE_NAMES = ["CLEAN", "DRIVE", "SOLO"] as const;

const [DYN, DRV, AMP, CAB, MOD, DLY, RVB] = [0, 3, 4, 6, 9, 10, 11];
/** A cabinet with the lows and the fizz trimmed */
const cab = (model: string): RecipeBlock => ({ module: CAB, model, values: { 3: 80, 4: 7500 } });

export const RECIPES: readonly Recipe[] = [
  {
    id: "slash",
    title: "Slash",
    about: "Marshall with a yellow drive; the solo adds gain, mids and delay.",
    name: "SLASH 3 CENAS",
    volumes: [72, 60, 70],
    blocks: [
      { module: DYN, model: "Custom Gate", values: { 0: [20, 38, 36] } },
      { module: DRV, model: "Yellow Drive", on: [false, true, true], values: { 0: [11, 20, 34], 1: [40, 52, 62] } },
      { module: AMP, model: "Marshell 800", values: { 0: [24, 68, 80], 1: [55, 62, 55], 2: [55, 50, 52], 3: [55, 62, 55], 4: [60, 74, 84], 5: [62, 62, 56] } },
      cab("UK Green 4x12"),
      { module: DLY, model: "Digital Delay M", on: [false, false, true], values: { 0: 24, 1: 420, 2: 28, 5: 1 } },
      { module: RVB, model: "Small Plate", values: { 0: [18, 12, 18] } },
    ],
  },
  {
    id: "worship",
    title: "Worship ambient",
    about: "Wide clean with long delay and a big cloud reverb; light drive for the build.",
    name: "WORSHIP AMBIENT",
    volumes: [65, 58, 68],
    blocks: [
      { module: DYN, model: "Comprosso", values: { 0: 35, 1: 55 } },
      { module: DRV, model: "Green 9", on: [false, true, true], values: { 0: [25, 30, 46], 1: 55, 2: [50, 52, 60] } },
      { module: AMP, model: "Black Deluxe+", values: { 0: [30, 38, 42], 1: [50, 50, 52], 2: [45, 48, 48], 3: [55, 58, 55] } },
      cab("Black Dlx 1x12 A"),
      { module: DLY, model: "Digital Delay M", values: { 0: [28, 22, 32], 1: [500, 375, 500], 2: [40, 32, 42], 5: 1 } },
      { module: RVB, model: "Cloud", values: { 0: [45, 30, 38], 1: 40, 2: [90, 75, 85], 6: 1 } },
    ],
  },
  {
    id: "funk",
    title: "Funk clean",
    about: "Compressed, bright Twin with chorus; a crunch and a singing solo.",
    name: "FUNK LIMPO",
    volumes: [72, 62, 70],
    blocks: [
      { module: DYN, model: "Comprosso", values: { 0: [55, 40, 48], 1: [55, 50, 55] } },
      { module: DRV, model: "Green 9", on: [false, true, true], values: { 0: [15, 32, 55], 1: 65, 2: [50, 55, 60] } },
      { module: AMP, model: "Black Twin", values: { 0: [22, 30, 38], 1: 50, 2: [45, 48, 45], 3: [40, 52, 65], 4: [68, 62, 58], 5: 1 } },
      cab("Black Dlx 1x12 A"),
      { module: MOD, model: "Aozora Chorus", on: [true, false, false], values: { 0: 35, 1: 0.8, 2: 55 } },
      { module: DLY, model: "Digital Delay M", on: [false, false, true], values: { 0: 20, 1: 380, 2: 25, 5: 1 } },
      { module: RVB, model: "Small Plate", values: { 0: [14, 10, 18] } },
    ],
  },
];

export interface ToneModel {
  m: number;
  n: string;
  p: readonly { id: number; def: number }[];
}

export interface TonePlan {
  /** The preset to write, holding scene 1 */
  preset: Uint8Array;
  /** What each scene holds: the volume, the blocks on or off (by position) and the knobs (by slot) */
  scenes: { volume: number; on: { pos: number; slot: number; on: boolean }[]; params: { slot: number; id: number; value: number }[] }[];
}

// Offsets in a preset (the pedal's dump without its 4 leading bytes), as parsePatch reads them
const PARAMS = 245;
const ONOFF = 3845;
const VOLUMES = 3881;
const NAMES = 4210;
const NAME = 30;

const at = (v: PerScene, scene: number) => (typeof v === "number" ? v : v[scene]!);

/** The patch of `recipe`, made from the preset of an empty slot. Throws, before anything is written, when a model is missing. */
export function planTone(recipe: Recipe, empty: Uint8Array, models: Record<string, ToneModel>): TonePlan {
  let preset = empty;
  for (const b of chainBlocks(preset)) if (b.module !== NONE) preset = removeBlock(preset, b.pos);
  const found = recipe.blocks.map((block) => {
    const hit = Object.entries(models).find(([, m]) => m.m === block.module && m.n === block.model);
    if (!hit) throw new Error(`The model "${block.model}" is not in the model list.`);
    return { block, code: Number(hit[0]), model: hit[1] };
  });
  found.forEach((f, pos) => {
    preset = addBlock(preset, pos, f.block.module, f.code, f.model.p);
  });
  [27, 28, 29].forEach((code, fs) => (preset = setFootswitch(preset, fs, code)));
  const chain = chainBlocks(preset);
  const scenes = [0, 1, 2].map((scene) => ({
    volume: recipe.volumes[scene]!,
    on: found.map((f, pos) => ({ pos, slot: chain[pos]!.slot, on: f.block.on?.[scene] ?? true })),
    params: found.flatMap((f, pos) => Object.entries(f.block.values).map(([id, v]) => ({ slot: chain[pos]!.slot, id: Number(id), value: at(v, scene) }))),
  }));

  const out = preset.slice();
  const dv = new DataView(out.buffer, out.byteOffset, out.byteLength);
  const text = (offset: number, length: number, value: string) => {
    out.fill(0, offset, offset + length);
    out.set(new TextEncoder().encode(value).subarray(0, length), offset);
  };
  for (let scene = 0; scene < 3; scene++) {
    for (const p of scenes[0]!.params) dv.setFloat32(PARAMS + 1200 * scene + 100 * p.slot + 4 * p.id, p.value, true);
    for (const b of scenes[0]!.on) out[ONOFF + 12 * scene + b.slot] = b.on ? 1 : 0;
    dv.setUint16(VOLUMES + 2 * scene, scenes[0]!.volume, true);
    text(NAMES + 8 * scene, 8, SCENE_NAMES[scene]!);
  }
  text(NAME, 32, recipe.name);
  return { preset: out, scenes };
}
