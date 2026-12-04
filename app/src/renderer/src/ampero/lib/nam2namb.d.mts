export function namToNamb(model: unknown, slim?: number): { namb: Uint8Array; weights: number; architecture: string; submodel: { index: number; count: number } | null };
export function isNamb(bytes: Uint8Array): boolean;
