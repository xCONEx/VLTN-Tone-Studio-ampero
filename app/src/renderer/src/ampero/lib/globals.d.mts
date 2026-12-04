export interface GlobalParam {
  addr: number;
  name: string;
  options?: string[];
  range?: [number, number];
  switch?: boolean;
  unit?: string;
  signed?: boolean;
  byte?: number;
  base?: number;
  size?: number;
}
export const GROUPS: readonly { id: string; title: string; params: GlobalParam[] }[];
export function paramAt(addr: number): GlobalParam | undefined;
export function groupOf(addr: number): number;
export const GROUP_READS: readonly number[];
export const SETTING_ADDRESSES: readonly number[];
export function paramValue(p: GlobalParam, answer: Uint8Array | undefined): number | null;
export function limits(p: GlobalParam): [number, number];
export function paramPayload(p: GlobalParam, value: number): Uint8Array;
