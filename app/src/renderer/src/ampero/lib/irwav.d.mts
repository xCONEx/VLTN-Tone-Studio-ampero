export const IR_SAMPLES: number;
export function wavToIr(bytes: Uint8Array): { samples: Int32Array; info: { rate: number; channels: number; bits: number; float: boolean; ms: number; clipped: number; truncated: boolean } };
