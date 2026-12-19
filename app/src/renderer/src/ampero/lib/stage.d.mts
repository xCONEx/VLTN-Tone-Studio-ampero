export interface PedalModel {
  id: "stomp" | "stage" | "ampero2";
  name: string;
  scenes: number;
  footswitches: number;
  /** Every write of this app was tried on a real one */
  tested: boolean;
}
export const DEVICES: Readonly<Record<"stomp" | "stage" | "ampero2", PedalModel>>;
export function deviceOfScenes(n: number): PedalModel | null;
export function sceneLayout(n: number): Record<string, number>;
export function sections(p: Uint8Array): Map<number, [number, number]>;
export function scenesOf(p: Uint8Array): number | null;
export function parseSceneImage(p: Uint8Array): import("./protocol.mjs").Patch;
export const FS_NAMES: Readonly<Record<number, string>>;
export interface Controls {
  footswitches: { code: number; name: string; positions: number[] }[];
  quick: { pos: number; param: number }[];
  exp: { targets: { pos: number; param: number }[] }[];
}
export function readControls(p: Uint8Array): Controls | null;
export interface RoutingIo {
  out: boolean;
  chain: 0 | 1;
  source: number;
  a: number;
  b: number;
}
export interface Routing {
  split: number | null;
  mix: number | null;
  in: [RoutingIo, RoutingIo];
  out: [RoutingIo, RoutingIo];
  serial: boolean;
}
export function readRouting(p: Uint8Array): Routing | null;
