export const PRESET_BYTES: number;
export function presetProblem(raw: Uint8Array): string | null;
export function presetName(raw: Uint8Array): string;
export function presetOfDump(dump: Uint8Array): Uint8Array;
export function encodePrst(raw: Uint8Array): Uint8Array;
export function decodePrst(bytes: Uint8Array): Uint8Array;
export function prstFileName(slot: number, name: string): string;
export const FACTORY_IRS: number;
export const UPLOAD_NAME: number;
export function irPayload(slot: number, name: string, samples: Int32Array): Uint8Array;
export function namPayload(slot: number, name: string, namb: Uint8Array): Uint8Array;
export const MIDI_ROWS: number;
export const MIDI_PC: number;
export const MIDI_OFF: number;
export interface MidiMessage {
  channel: number;
  command: number;
  value: number;
}
export function presetMidi(preset: Uint8Array): MidiMessage[];
export function midiValid(m: MidiMessage): boolean;
export function withPresetMidi(preset: Uint8Array, rows: MidiMessage[]): Uint8Array;
export function onlyExpressionRangesDiffer(sent: Uint8Array, stored: Uint8Array): boolean;
