import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { GROUPS, GROUP_READS, paramAt, paramPayload, paramValue } from "../lib/globals.mjs";
import { presetMidi, withPresetMidi, PRESET_BYTES, MIDI_OFF } from "../lib/files.mjs";
import { CMD, DangerousFrameError, encode, inner } from "../lib/protocol.mjs";

function preset() {
  const raw = new Uint8Array(PRESET_BYTES);
  const v = new DataView(raw.buffer);
  let at = 0;
  [10, 101, 6, 8, 72, 3989, 540, 178, 39, 45].forEach((n, tag) => {
    v.setUint32(at, tag, true);
    v.setUint32(at + 4, n, true);
    at += 8 + n;
  });
  for (let i = 0; i < 15; i++) raw.set([0xff, 0, 0], PRESET_BYTES - 45 + 3 * i);
  return raw;
}

describe("global settings", () => {
  it("reads values where each group keeps them", () => {
    assert.equal(paramValue(paramAt(0x00060003), Uint8Array.of(2, 0, 16)), 16);
    assert.equal(paramValue(paramAt(0x00020001), Uint8Array.of(0xc3)), -61);
    assert.equal(paramValue(paramAt(0x00070005), Uint8Array.of(0, 0, 0, 0, 0, 0, 0, 0x35)), 2);
    assert.equal(paramValue(paramAt(0x000a0003), Uint8Array.of(0, 38, 0x2c, 0x01)), 300);
    assert.equal(paramValue(paramAt(0x00060008), Uint8Array.of(1)), null);
  });

  it("refuses values the editor does not offer", () => {
    assert.throws(() => paramPayload(paramAt(0x00060002), 17), RangeError);
    assert.deepEqual(paramPayload(paramAt(0x00070005), 1), Uint8Array.of(0x34, 0, 0, 0));
  });

  it("can send every listed setting and group read, and still nothing destructive", () => {
    for (const g of GROUP_READS) assert.doesNotThrow(() => encode.globalGet(g));
    for (const g of GROUPS) for (const p of g.params) assert.doesNotThrow(() => encode.globalSet(p.addr, p.range ? p.range[0] : 0));
    assert.throws(() => inner(0x05000006, Uint8Array.of(0)), DangerousFrameError);
    assert.throws(() => encode.globalSet(0x05000006, 0), /unknown setting/);
    assert.ok(CMD.SAVE);
  });
});

describe("patch MIDI", () => {
  it("writes the 15 messages at the end of the preset and nothing else", () => {
    const before = preset();
    const rows = presetMidi(before);
    rows[9] = { channel: 1, command: 128, value: 5 };
    const after = withPresetMidi(before, rows);
    assert.deepEqual(presetMidi(after)[9], rows[9]);
    assert.deepEqual(after.subarray(0, PRESET_BYTES - 45), before.subarray(0, PRESET_BYTES - 45));
    assert.equal(after.filter((b, i) => b !== before[i]).length, 3);
  });

  it("refuses a message out of range", () => {
    const rows = presetMidi(preset());
    rows[0] = { channel: 16, command: 0, value: 0 };
    assert.throws(() => withPresetMidi(preset(), rows), RangeError);
    assert.equal(rows[1].channel, MIDI_OFF);
  });
});
