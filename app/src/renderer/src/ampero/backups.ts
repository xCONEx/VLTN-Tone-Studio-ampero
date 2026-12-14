// Copies of Ampero patches, kept on this computer. Before every Save the patch as it was stored on the pedal is copied here, so a change
// that turns out wrong can be taken back. The copies are the plain 5072-byte patch as the pedal sent it. They live in localStorage (about
// 7 KB each; the oldest go first past MAX_BACKUPS) and can be exported to a file.
import { encodePrst, presetOfDump, prstFileName } from "./lib/files.mjs";
import { namesFile } from "./pack";
import { PATCH_BYTES } from "./lib/protocol.mjs";
import { makeZip } from "./zip.mjs";

export interface PatchBackup {
  id: string;
  /** ms since 1970 */
  time: number;
  /** 0-based slot */
  slot: number;
  name: string;
  reason: "before-save" | "before-organize" | "manual";
  /** The plain patch, base64 */
  raw: string;
}

const KEY = "ampero.backups.v1";
export const MAX_BACKUPS = 150;
export const EXPORT_FORMAT = "ampero-ii-patches";

export function toBase64(bytes: Uint8Array): string {
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

export function fromBase64(text: string): Uint8Array {
  const raw = atob(text);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export function listBackups(): PatchBackup[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? (v as PatchBackup[]).filter((b) => typeof b?.raw === "string") : [];
  } catch {
    return [];
  }
}

function write(list: PatchBackup[]): void {
  localStorage.setItem(KEY, JSON.stringify(list));
}

/** Keeps a copy. Throws when it cannot be stored, so a caller that must have the copy (a Save) can stop. */
export function addBackup(entry: { slot: number; name: string; reason: PatchBackup["reason"]; raw: Uint8Array }): PatchBackup {
  if (entry.raw.length !== PATCH_BYTES) throw new Error(`A patch backup is ${PATCH_BYTES} bytes, got ${entry.raw.length}.`);
  const backup: PatchBackup = { id: crypto.randomUUID(), time: Date.now(), slot: entry.slot, name: entry.name, reason: entry.reason, raw: toBase64(entry.raw) };
  let list = [backup, ...listBackups()].slice(0, MAX_BACKUPS);
  for (;;) {
    try {
      write(list);
      return backup;
    } catch (e) {
      // Storage full: let the oldest copies go, but never the one just made.
      if (list.length <= 1) throw e;
      list = list.slice(0, Math.ceil(list.length / 2));
    }
  }
}

export function removeBackup(id: string): void {
  write(listBackups().filter((b) => b.id !== id));
}

/** A file holding patches: JSON with the plain bytes in base64, so it can be read back byte for byte. */
export function exportText(items: readonly { slot: number; name: string; time?: number; raw: Uint8Array }[], firmware = ""): string {
  return JSON.stringify(
    {
      format: EXPORT_FORMAT,
      version: 1,
      firmware,
      exportedAt: new Date().toISOString(),
      patches: items.map((i) => ({ slot: i.slot, name: i.name, time: i.time ?? null, raw: toBase64(i.raw) })),
    },
    null,
    1,
  );
}

/** Reads an exported file back. Null for anything that is not one, or has a patch of the wrong size. */
export function parseExport(text: string): { slot: number; name: string; raw: Uint8Array }[] | null {
  try {
    const v = JSON.parse(text);
    if (v?.format !== EXPORT_FORMAT || !Array.isArray(v.patches)) return null;
    const out = v.patches.map((p: { slot: unknown; name: unknown; raw: unknown }) => ({ slot: Number(p.slot), name: String(p.name ?? ""), raw: typeof p.raw === "string" ? fromBase64(p.raw) : new Uint8Array(0) }));
    return out.every((p: { slot: number; raw: Uint8Array }) => Number.isInteger(p.slot) && p.slot >= 0 && p.slot < 1000 && p.raw.length === PATCH_BYTES) ? out : null;
  } catch {
    return null;
  }
}

const namesFileName = (slot: number, name: string) => prstFileName(slot, name).replace(/\.prst$/, ".names.json");

/** Saves a file through the browser's download. */
export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** One patch dump as a `.prst` file that Hotone's editor, or Tone Studio on any Ampero II, can import. */
export function downloadPrst(slot: number, name: string, dump: Uint8Array, names: Readonly<Record<string, string>> = {}): void {
  const preset = presetOfDump(dump);
  downloadBlob(prstFileName(slot, name), new Blob([encodePrst(preset) as BlobPart], { type: "application/octet-stream" }));
  const text = namesFile(preset, names);
  if (text) downloadText(namesFileName(slot, name), text);
}

/** Every patch as `.prst` files in one ZIP, with the Tone Studio backup file beside them. */
export function downloadBackupZip(stamp: string, items: readonly { slot: number; name: string; raw: Uint8Array }[], firmware: string, names: Readonly<Record<string, string>> = {}): void {
  const files = items.flatMap((i) => {
    const preset = presetOfDump(i.raw);
    const text = namesFile(preset, names);
    const prst = { name: `presets/${prstFileName(i.slot, i.name)}`, data: encodePrst(preset) };
    return text ? [prst, { name: `presets/${namesFileName(i.slot, i.name)}`, data: new TextEncoder().encode(text) }] : [prst];
  });
  downloadBlob(`ampero-ii-backup-${stamp}.zip`, makeZip([...files, { name: "tone-studio-backup.json", data: new TextEncoder().encode(exportText(items, firmware)) }]));
}

/** Saves text as a file through the browser's download (the desktop app asks where). */
export function downloadText(filename: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
