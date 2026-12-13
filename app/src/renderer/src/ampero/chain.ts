// How an Ampero II patch reads as a rig: module colours, and the chain cut into "before the amp", "amp and cab" and "after the amp".
import { modelByCode, type AmperoModel } from "./catalog";

export const EMPTY_MODULE = 0xff;
export const MODULE_NAMES = ["DYN", "FREQ", "WAH", "DRV", "AMP", "PRE AMP", "CAB", "IR", "EQ", "MOD", "DLY", "RVB", "FX SND", "FX RTN", "FX LOOP", "VOL", "CLONE", "NAM"] as const;

/** A NAM capture loaded into the pedal. The catalog, made from the editor, has no entry for it: the pedal gives its name. */
export const NAM = 17;
const NAM_FIRST = 0x10000000;
/** The pedal's NAM slot (1..30) a code stands for */
export const namSlot = (code: number) => (code >>> 0) - NAM_FIRST + 1;

const AMP = 4;
const PRE_AMP = 5;
const CAB = 6;
const IR = 7;

/** One colour per module, as the Library paints a chain. */
export const MODULE_COLORS = ["#9ca3af", "#2dd4bf", "#f59e0b", "#f97316", "#ef4444", "#f43f5e", "#b4875a", "#d6a56b", "#84cc16", "#22d3ee", "#3b82f6", "#a855f7", "#64748b", "#64748b", "#64748b", "#e5e7eb", "#14b8a6", "#facc15"] as const;

export const moduleColor = (module: number) => MODULE_COLORS[module] ?? "#6b7280";

export type ChainGroup = "before" | "amp" | "after";

export interface ChainSlot {
  /** Screen position 0..11 */
  position: number;
  /** Slot id in the patch tables */
  sid: number;
  module: number;
  code: number;
  group: ChainGroup;
}

interface ChainSource {
  order: readonly number[];
  modules: readonly number[];
  codes: readonly number[];
}

/** The used blocks in screen order, each with its group. Blocks before the first amp are "before"; amp, pre amp, cab and IR are "amp"; the rest are "after". */
const chainCache = new WeakMap<object, ChainSlot[]>();

/** Cached per patch object, so a list of 300 summaries is worked out once, not on every render. */
export function chainOf(patch: ChainSource): ChainSlot[] {
  const hit = chainCache.get(patch);
  if (hit) return hit;
  const made = buildChain(patch);
  chainCache.set(patch, made);
  return made;
}

function buildChain(patch: ChainSource): ChainSlot[] {
  const used = patch.order
    .map((sid, position) => ({ position, sid, module: patch.modules[sid] ?? EMPTY_MODULE, code: patch.codes[sid] ?? 0 }))
    .filter((s) => s.module !== EMPTY_MODULE);
  const isAmpBlock = (m: number) => m === AMP || m === PRE_AMP || m === CAB || m === IR;
  const first = used.findIndex((s) => isAmpBlock(s.module));
  const last = used.findLastIndex((s) => isAmpBlock(s.module));
  return used.map((s, i) => ({ ...s, group: first < 0 || i < first ? "before" : i > last ? "after" : "amp" }));
}

/** The model of the amp (or the pre amp when there is no amp), for the Library column and the amp strip. */
export function ampOf(patch: ChainSource): { model: AmperoModel | undefined; slot: ChainSlot } | null {
  const chain = chainOf(patch);
  const slot = chain.find((s) => s.module === AMP) ?? chain.find((s) => s.module === PRE_AMP);
  return slot ? { model: modelByCode(slot.code), slot } : null;
}
