// Preset files and upload payloads. A `.prst` as Hotone's editor writes it is base64 of "[b0,b1,…]", the bytes being the LZO1X-1
// compressed preset: a chain of tags 0..9, 5068 bytes on firmware 2.5. The pedal's dump is the same chain after a 4-byte slot number
// (checked against exports of a real editor: compressing the dump gives the file back byte for byte).
import { compress, decompress } from "./lzo1x.mjs";

export const PRESET_BYTES = 5068;
export const NAME_AT = 30;
const TAG_SIZES = [10, 101, 6, 8, 72, 3989, 540, 178, 39, 45];

/** Why these bytes are not a preset of this pedal and firmware, or null when they are. */
export function presetProblem(raw) {
  const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  if (raw.length !== PRESET_BYTES) return `A preset of firmware 2.5 has ${PRESET_BYTES} bytes, this one has ${raw.length}. It was made by another Ampero or an older firmware.`;
  let at = 0;
  for (const [tag, size] of TAG_SIZES.entries()) {
    if (dv.getUint32(at, true) !== tag || dv.getUint32(at + 4, true) !== size) return "The preset is damaged: its sections are not the expected ones.";
    at += 8 + size;
  }
  return null;
}

export function presetName(raw) {
  const field = raw.subarray(NAME_AT, NAME_AT + 17);
  const end = field.indexOf(0);
  return new TextDecoder().decode(end < 0 ? field : field.subarray(0, end));
}

/** Where tag 7 (expression) starts, and its min and max arrays (f32[8] each, data offsets 18 and 50) */
const EXP_RANGES_AT = TAG_SIZES.slice(0, 7).reduce((a, n) => a + n + 8, 0) + 8 + 18;
const EXP_RANGES_END = EXP_RANGES_AT + 64;

/**
 * True when `stored` differs from `sent` only in the expression ranges. The pedal fits a range to the target parameter by itself (seen on a
 * real Stomp: a maximum of 90 became 10 after the block under the target changed), so such a read-back is the pedal's answer, not a failed
 * write.
 */
export function onlyExpressionRangesDiffer(sent, stored) {
  if (sent.length !== stored.length) return false;
  for (let i = 0; i < sent.length; i++) if (sent[i] !== stored[i] && (i < EXP_RANGES_AT || i >= EXP_RANGES_END)) return false;
  return true;
}

/** The preset inside a pedal dump (u32 slot + preset). */
export const presetOfDump = (dump) => dump.subarray(4);

export function encodePrst(raw) {
  const problem = presetProblem(raw);
  if (problem) throw new Error(problem);
  return new TextEncoder().encode(btoa(`[${Array.from(compress(raw)).join(",")}]`));
}

export function decodePrst(bytes) {
  if (new TextDecoder().decode(bytes.subarray(0, 4)) === "TSRP") throw new Error("This file is from an earlier Ampero (not an Ampero II) and cannot be imported.");
  let list;
  try {
    list = JSON.parse(atob(new TextDecoder().decode(bytes).replace(/\s+/g, "")));
  } catch {
    throw new Error("This is not a .prst preset file.");
  }
  if (!Array.isArray(list) || !list.every((b) => Number.isInteger(b) && b >= 0 && b < 256)) throw new Error("This is not a .prst preset file.");
  const raw = decompress(Uint8Array.from(list));
  const problem = presetProblem(raw);
  if (problem) throw new Error(problem);
  return raw;
}

/** "A32-2-Name.prst", as the editor names its exports. */
export function prstFileName(slot, name) {
  const safe = name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_").trim() || "unnamed";
  return `A${String(Math.floor(slot / 3)).padStart(2, "0")}-${(slot % 3) + 1}-${safe}.prst`;
}

export const FACTORY_IRS = 30;
export const UPLOAD_NAME = 16;

const ascii = (name) => new TextEncoder().encode(Array.from(name.trim().slice(0, UPLOAD_NAME), (c) => (c >= " " && c < "\x7f" ? c : "_")).join(""));
const byteSum = (b, from, to = b.length) => {
  let s = 0;
  for (let i = from; i < to; i++) s += b[i];
  return s;
};

/** User IR `slot` (0..49): u32 30 + slot, char name[32], i32 samples[2048], u16 byte sum. */
export function irPayload(slot, name, samples) {
  if (!Number.isInteger(slot) || slot < 0 || slot > 49) throw new RangeError("a user IR slot is 0..49");
  const p = new Uint8Array(4 + 32 + 4 * 2048 + 2);
  const v = new DataView(p.buffer);
  v.setUint32(0, FACTORY_IRS + slot, true);
  p.set(ascii(name), 4);
  for (let i = 0; i < 2048; i++) v.setInt32(36 + 4 * i, samples[i] ?? 0, true);
  v.setUint16(p.length - 2, byteSum(p, 0, p.length - 2) & 0xffff, true);
  return p;
}

/** NAM slot `slot` (0..29): u32 byte sum, u32 slot, char name[16], u32 0, u32 1, the .namb file. */
export function namPayload(slot, name, namb) {
  if (!Number.isInteger(slot) || slot < 0 || slot > 29) throw new RangeError("a NAM slot is 0..29");
  const p = new Uint8Array(32 + namb.length);
  const v = new DataView(p.buffer);
  v.setUint32(4, slot, true);
  p.set(ascii(name), 8);
  v.setUint32(28, 1, true);
  p.set(namb, 32);
  v.setUint32(0, byteSum(p, 4) & 0xffff, true);
  return p;
}

// ------------------------------------------------------------------ MIDI messages of a patch (tag 9)
//
// 15 messages of 3 bytes: channel (0xFF off, 0..15), command (0..127 a CC number, 128 program change), value 0..127. Messages 0..8 are
// the footswitches' (footswitch n, row r at 3n + r), 9..14 are sent when the patch is loaded. The tag is the last of the preset.
export const MIDI_ROWS = 15;
export const MIDI_PC = 128;
export const MIDI_OFF = 0xff;
const MIDI_BYTES = 3 * MIDI_ROWS;

export function presetMidi(preset) {
  const o = preset.length - MIDI_BYTES;
  return Array.from({ length: MIDI_ROWS }, (_, i) => ({ channel: preset[o + 3 * i], command: preset[o + 3 * i + 1], value: preset[o + 3 * i + 2] }));
}

export const midiValid = (m) =>
  (m.channel === MIDI_OFF || (Number.isInteger(m.channel) && m.channel >= 0 && m.channel <= 15)) &&
  Number.isInteger(m.command) && m.command >= 0 && m.command <= MIDI_PC &&
  Number.isInteger(m.value) && m.value >= 0 && m.value <= 127;

/** The preset with these 15 messages. Rows that are off keep the bytes they had. */
export function withPresetMidi(preset, rows) {
  const problem = presetProblem(preset);
  if (problem) throw new Error(problem);
  if (rows.length !== MIDI_ROWS || !rows.every(midiValid)) throw new RangeError("a MIDI message is out of range");
  const out = preset.slice();
  const o = out.length - MIDI_BYTES;
  const before = presetMidi(preset);
  rows.forEach((m, i) => {
    if (m.channel === MIDI_OFF && before[i].channel === MIDI_OFF) return;
    out.set([m.channel, m.command, m.value], o + 3 * i);
  });
  return out;
}
