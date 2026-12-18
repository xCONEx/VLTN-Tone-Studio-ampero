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
