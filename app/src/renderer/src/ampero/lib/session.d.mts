import type { Patch } from "./protocol.mjs";
export const PORT_RE: RegExp;
export const MODULES: readonly string[];
export class AmperoError extends Error {
  constructor(code: string, message: string);
  code: string;
}
export type AmperoEvent = { type: "program"; program: number } | { type: "disconnected" } | { type: "scene"; scene: number } | { type: "cc"; channel: number; cc: number; value: number } | { type: "onoff"; scene: number; states: number[] };
export class AmperoSession {
  constructor(input: MIDIInput, output: MIDIOutput);
  access: MIDIAccess | null;
  static connect(): Promise<AmperoSession>;
  readonly portName: string;
  firmware(quick?: boolean): Promise<string>;
  currentIndex(quick?: boolean): Promise<number>;
  names(quick?: boolean): Promise<string[]>;
  globals(groups?: readonly number[]): Promise<Record<number, Uint8Array>>;
  setGlobal(addr: number, value: number): Promise<Uint8Array>;
  eq(): Promise<{ on: boolean; values: number[] }>;
  setEq(index: number, value: number): Promise<{ on: boolean; values: number[] }>;
  userNames(required?: "ir" | "nam" | null): Promise<Record<number, string>>;
  write(msg: Uint8Array, index: number, gap?: number, timeout?: number): Promise<void>;
  sceneIndex(quick?: boolean): Promise<number>;
  setScene(scene: number): Promise<void>;
  patch(idx: number, quick?: boolean, wanted?: () => boolean): Promise<Patch>;
  select(idx: number): Promise<void>;
  /** The editor's greeting, after which the pedal announces its footswitch presses. Once per session. */
  greet(): Promise<void>;
  save(idx: number, name: string): Promise<void>;
  setModel(sid: number, module: number, code: number): Promise<void>;
  setParam(sid: number, paramId: number, value: number): Promise<void>;
  setVolume(scene: number, volume: number): Promise<void>;
  setBlock(position: number, on: boolean): Promise<void>;
  setTuner(on: boolean): Promise<void>;
  setOrder(order: readonly number[]): Promise<void>;
  subscribe(listener: (e: AmperoEvent) => void): () => void;
  close(): void;
}
