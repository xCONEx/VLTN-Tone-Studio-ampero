// Putting files on the pedal: a preset into a slot (import and restore), an impulse response into a user IR slot, a NAM model into a NAM
// slot. Everything is read back. EXPERIMENTAL: the commands are the editor's, as captured by others; not yet run by us on a pedal.
import { irPayload, namPayload, onlyExpressionRangesDiffer, presetOfDump, presetProblem, FACTORY_IRS, UPLOAD_NAME } from "./lib/files.mjs";
import { wavToIr } from "./lib/irwav.mjs";
import { isNamb, namToNamb } from "./lib/nam2namb.mjs";
import { encode, type Patch } from "./lib/protocol.mjs";
import type { AmperoSession } from "./lib/session.mjs";

const SETTLE_MS = 400;
export const IR_BASE = 0x0a100000;
export const NAM_BASE = 0x10000000;

async function open(session: AmperoSession, slot: number, settle: number) {
  await session.select(slot);
  await new Promise((r) => setTimeout(r, settle));
  return session.patch(slot);
}

const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);

/** Write `preset` into `slot`. The slot as it was goes to `backup` first; nothing is written if that fails. Returns the slot as read back. */
export async function writePresetInto(session: AmperoSession, slot: number, preset: Uint8Array, backup: (before: Patch) => void, settle = SETTLE_MS): Promise<Patch> {
  const problem = presetProblem(preset);
  if (problem) throw new Error(problem);
  const before = await open(session, slot, settle);
  backup(before);
  await session.write(encode.presetWrite(slot, preset), slot);
  // Leave the slot and come back, so what is read is what was stored
  await open(session, slot === 0 ? 1 : slot - 1, settle);
  const stored = await open(session, slot, settle);
  if (!stored.raw || !(same(presetOfDump(stored.raw), preset) || onlyExpressionRangesDiffer(preset, presetOfDump(stored.raw)))) throw new Error(`Slot ${slot + 1} does not read back as the file. The slot as it was is in Device › Backups.`);
  return stored;
}

export interface Upload {
  kind: "ir" | "nam";
  /** Name to give, at most 16 characters */
  name: string;
  data: Int32Array | Uint8Array;
  note: string;
}

/** Read a chosen file. A .wav becomes an impulse response, a .nam or .namb a model. */
export function readUpload(fileName: string, bytes: Uint8Array): Upload {
  const name = fileName.replace(/\.[^.]+$/, "").slice(0, UPLOAD_NAME).trim();
  if (/\.wav$/i.test(fileName)) {
    const { samples, info } = wavToIr(bytes);
    const note = [`${info.rate} Hz, ${info.bits} bit`, info.truncated ? "cut to the first 46 ms the pedal keeps" : "", info.clipped ? `${info.clipped} samples clipped` : ""].filter(Boolean).join(", ");
    return { kind: "ir", name, data: samples, note };
  }
  if (/\.namb?$/i.test(fileName)) {
    if (isNamb(bytes)) return { kind: "nam", name, data: bytes, note: "ready-made .namb" };
    const made = namToNamb(JSON.parse(new TextDecoder().decode(bytes)));
    const note = `${made.architecture}${made.submodel ? ", the smallest of its sizes, as the editor does" : ""}`;
    return { kind: "nam", name, data: made.namb, note };
  }
  throw new Error("Choose a .wav impulse response or a .nam model.");
}

/** Send an upload into user IR slot 0..49 or NAM slot 0..29 and check the pedal now lists its name there. */
export async function sendUpload(session: AmperoSession, upload: Upload, slot: number, name: string): Promise<Record<number, string>> {
  const ir = upload.kind === "ir";
  const code = (ir ? IR_BASE : NAM_BASE) + slot;
  // The table must have answered: without it a used slot would look free
  const names = await session.userNames(upload.kind);
  if (names[code]) throw new Error(`That slot holds "${names[code]}". Files only go to free slots, because the pedal cannot give one back.`);
  const payload = ir ? irPayload(slot, name, upload.data as Int32Array) : namPayload(slot, name, upload.data as Uint8Array);
  await session.write(ir ? encode.irUpload(payload) : encode.namUpload(payload), ir ? FACTORY_IRS + slot : slot, 20, 15000);
  const after = await session.userNames(upload.kind);
  if (!after[code]) throw new Error("The pedal accepted the file but does not list it.");
  return after;
}
