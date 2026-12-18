export interface Patch {
  index: number;
  name: string;
  style: string;
  order: number[];
  modules: number[];
  codes: number[];
  params: number[][][];
  onoff: number[][];
  volumes: number[];
  /** How many scenes the pedal has: 3 on the Stomp, 5 on the Stage, 4 on the Ampero II */
  scenes: number;
  sceneNames: string[];
  /** The plain patch bytes as the pedal sent them (only on patches read from the pedal) */
  raw?: Uint8Array;
}
export const CMD: Readonly<Record<"CURRENT" | "PATCH" | "NAMES" | "SCENE" | "MODEL" | "PARAM" | "ONOFF" | "FIRMWARE" | "SAVE" | "ORDER", number>>;
export function cmdOf(msg: Uint8Array): number | null;
export const PATCH_BYTES: number;
export function parsePatch(p: Uint8Array): Patch;
export function parseNames(plain: Uint8Array): string[];
export function lzo1xDecompress(src: Uint8Array): Uint8Array;
export function parseUserNames(irPlain: Uint8Array | null, namPlain: Uint8Array | null): Record<number, string>;
export namespace encode {
  function presetWrite(idx: number, preset: Uint8Array): Uint8Array;
  function irUpload(payload: Uint8Array): Uint8Array;
  function namUpload(payload: Uint8Array): Uint8Array;
}
export namespace encode {
  function globalGet(group: number): Uint8Array;
  function globalSet(addr: number, value: number): Uint8Array;
}
export namespace encode {
  function sceneVolume(scene: number, volume: number): Uint8Array;
}
export namespace encode {
  function eqGet(): Uint8Array;
  function eqSet(index: number, value: number): Uint8Array;
}
export namespace encode {
  function order(order: readonly number[]): Uint8Array;
}
export function inner(cmd: number, payload?: Uint8Array | null): Uint8Array;
export function frames(msg: Uint8Array, op?: number, chunk?: number): Uint8Array[];
