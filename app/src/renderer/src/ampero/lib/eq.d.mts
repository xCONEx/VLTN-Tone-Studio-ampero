export const EQ_VOLUME: number;
export const EQ_BANDS: readonly { name: string; on: number; freq: number; q: number; gain?: number }[];
export const EQ_RANGES: Readonly<Record<"on" | "freq" | "q" | "gain" | "volume", [number, number]>>;
export function eqKind(index: number): "on" | "freq" | "q" | "gain" | "volume" | null;
export function parseEq(plain: Uint8Array): { on: boolean; values: number[] } | null;
