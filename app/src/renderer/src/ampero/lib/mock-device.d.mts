export const DELAYS: Readonly<{ small: number; patch: number; names: number }>;
export function createMockAmpero(delays?: { small: number; patch: number; names: number }): {
  state: { current: number; scene: number; mute: boolean; log: string[]; saved: Map<number, Uint8Array>; edit: Uint8Array; settings: Record<number, Uint8Array> };
  access: MIDIAccess & { onstatechange: ((e: unknown) => void) | null };
  input: MIDIInput;
  output: MIDIOutput;
  unplug(): void;
  replug(): void;
};
