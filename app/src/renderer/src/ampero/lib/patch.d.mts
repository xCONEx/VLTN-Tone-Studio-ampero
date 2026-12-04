export const BLOCKS: number;
export const NONE: number;
export const TARGET_VOLUME: number;
export const TARGET_TEMPO: number;
export function positionName(pos: number): string;
export interface Block {
  pos: number;
  slot: number;
  module: number;
  code: number;
}
export function chainBlocks(preset: Uint8Array): Block[];
export function moveBlock(preset: Uint8Array, from: number, to: number): Uint8Array;
export function removeBlock(preset: Uint8Array, pos: number): Uint8Array;
export function addableModule(module: number): boolean;
export function addBlock(preset: Uint8Array, pos: number, module: number, code: number, knobs: readonly { id: number; def: number }[]): Uint8Array;
export const FS_FIXED: readonly (readonly [number, string])[];
export const FS_OWN: readonly number[];
export function footswitches(preset: Uint8Array): { code: number; hold: number; positions: boolean[] }[];
export function setFootswitch(preset: Uint8Array, fs: number, code: number): Uint8Array;
export function setFootswitchBlock(preset: Uint8Array, fs: number, pos: number, on: boolean): Uint8Array;
export function quickKnobs(preset: Uint8Array): { pos: number; param: number }[];
export function setQuickKnob(preset: Uint8Array, knob: number, pos: number, param: number): Uint8Array;
export const CURVES: readonly string[];
export interface ExpTarget {
  pos: number;
  param: number;
  min: number;
  max: number;
  curve: number;
}
export function expTarget(preset: Uint8Array, exp: number, t: number): ExpTarget;
export function defaultRange(pos: number): [number, number];
export function setExpTarget(preset: Uint8Array, exp: number, t: number, target: ExpTarget): Uint8Array;
export const TEMPLATES: readonly { name: string }[];
export function templateOf(preset: Uint8Array): number;
export function setTemplate(preset: Uint8Array, i: number): Uint8Array;
export function nodes(preset: Uint8Array): { split: number | null; mix: number | null };
export function setNodes(preset: Uint8Array, split: number | null, mix: number | null): Uint8Array;
export const IN_SOURCES: Readonly<Record<number, string>>;
export const OUT_TARGETS: Readonly<Record<number, string>>;
export function ioSources(out: boolean, chain: number): number[];
export function io(preset: Uint8Array, out: boolean, chain: number): { source: number; level: number | null; other: number | null };
export function setIoSource(preset: Uint8Array, out: boolean, chain: number, source: number): Uint8Array;
export function setIoLevel(preset: Uint8Array, out: boolean, chain: number, level: number): Uint8Array;
