import { beforeEach, describe, expect, it } from "vitest";
import { addBackup, exportText, fromBase64, listBackups, MAX_BACKUPS, parseExport, removeBackup, toBase64 } from "./backups";
import { PATCH_BYTES } from "./lib/protocol.mjs";

const patch = (fill: number) => new Uint8Array(PATCH_BYTES).fill(fill);

beforeEach(() => localStorage.clear());

describe("backups", () => {
  it("keeps the patch byte for byte, newest first", () => {
    addBackup({ slot: 16, name: "TGT DUMBLE ATT", reason: "before-save", raw: patch(7) });
    addBackup({ slot: 17, name: "Other", reason: "before-save", raw: patch(9) });
    const list = listBackups();
    expect(list.map((b) => b.slot)).toEqual([17, 16]);
    expect(fromBase64(list[1].raw)).toEqual(patch(7));
  });

  it("refuses bytes that are not a whole patch", () => {
    expect(() => addBackup({ slot: 0, name: "x", reason: "manual", raw: new Uint8Array(10) })).toThrow();
    expect(listBackups()).toEqual([]);
  });

  it("drops the oldest copies past the limit and removes one on request", () => {
    for (let i = 0; i < MAX_BACKUPS + 5; i++) addBackup({ slot: i, name: `p${i}`, reason: "manual", raw: patch(i & 255) });
    const list = listBackups();
    expect(list).toHaveLength(MAX_BACKUPS);
    expect(list[0].slot).toBe(MAX_BACKUPS + 4);
    removeBackup(list[0].id);
    expect(listBackups()).toHaveLength(MAX_BACKUPS - 1);
  });

  it("writes an export file and reads it back", () => {
    const text = exportText([{ slot: 3, name: "EM Clean", raw: patch(1) }, { slot: 4, name: "EM Dual Dly", raw: patch(2) }], "V2.5.0");
    const back = parseExport(text);
    expect(back?.map((p) => [p.slot, p.name])).toEqual([[3, "EM Clean"], [4, "EM Dual Dly"]]);
    expect(back?.[1].raw).toEqual(patch(2));
    expect(toBase64(fromBase64(toBase64(patch(255))))).toBe(toBase64(patch(255)));
  });

  it("does not read a file that is not an export, or has a patch of the wrong size", () => {
    expect(parseExport("not json")).toBeNull();
    expect(parseExport(JSON.stringify({ format: "other", patches: [] }))).toBeNull();
    expect(parseExport(JSON.stringify({ format: "ampero-ii-patches", patches: [{ slot: 1, name: "x", raw: toBase64(new Uint8Array(10)) }] }))).toBeNull();
  });
});
