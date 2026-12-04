import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { decode } from "../../../../../scripts/ampero-capture/decode.mjs";
import { CMD, encode, frames } from "../lib/protocol.mjs";

const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");

/** A SysEx frame as the 7-bit SysEx Universal MIDI Packets CoreMIDI would carry. */
function ump(frame) {
  const data = frame.subarray(1, -1);
  const out = [];
  for (let i = 0; i < data.length; i += 6) {
    const part = data.subarray(i, i + 6);
    const status = data.length <= 6 ? 0 : i === 0 ? 1 : i + 6 >= data.length ? 3 : 2;
    out.push(0x30, (status << 4) | part.length, ...part, ...new Array(6 - part.length).fill(0));
  }
  return Uint8Array.from(out);
}

describe("capture decoder", () => {
  const messages = frames(encode.param(1, 2, 3));

  it("puts plain MIDI packets back together, even split across lines, under the typed note", () => {
    const f = hex(messages[0]);
    const log = `1 MARK turn a knob\n2.0 OUT MIDI ${f.slice(0, 20)}\n2.1 OUT MIDI ${f.slice(20)}\n3.0 OUT MIDI c005\n`;
    const [mark, msg, program] = decode(log);
    assert.equal(mark.mark, "turn a knob");
    assert.deepEqual([msg.dir, msg.cmd], ["OUT", CMD.PARAM]);
    assert.equal(hex(program.other), "c005");
  });

  it("reads the same message from Universal MIDI Packets", () => {
    const [msg] = decode(`1.0 IN UMP ${hex(ump(messages[0]))}\n`);
    assert.deepEqual([msg.dir, msg.cmd], ["IN", CMD.PARAM]);
  });
});
