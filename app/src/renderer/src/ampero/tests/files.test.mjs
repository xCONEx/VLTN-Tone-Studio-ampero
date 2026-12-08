import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compress, decompress } from "../lib/lzo1x.mjs";
import { namToNamb } from "../lib/nam2namb.mjs";
import { onlyExpressionRangesDiffer, decodePrst, encodePrst, irPayload, namPayload, presetName, presetProblem, prstFileName, PRESET_BYTES } from "../lib/files.mjs";
import { CMD, encode, splitInner } from "../lib/protocol.mjs";

const fixture = (name) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url));

/** A well formed preset of the current firmware, with a name */
function preset(name = "Sunday") {
  const sizes = [10, 101, 6, 8, 72, 3989, 540, 178, 39, 45];
  const raw = new Uint8Array(PRESET_BYTES);
  const v = new DataView(raw.buffer);
  let at = 0;
  sizes.forEach((n, tag) => {
    v.setUint32(at, tag, true);
    v.setUint32(at + 4, n, true);
    at += 8 + n;
  });
  raw.set(new TextEncoder().encode(name), 30);
  return raw;
}

describe("preset files", () => {
  it("compresses to the very bytes of an editor export", () => {
    const file = fixture("editor-export.prst").toString();
    const bin = Uint8Array.from(JSON.parse(Buffer.from(file, "base64").toString()));
    assert.deepEqual(compress(decompress(bin)), bin);
  });

  it("writes a .prst that reads back byte for byte", () => {
    const raw = preset();
    assert.deepEqual(decodePrst(encodePrst(raw)), raw);
    assert.equal(presetName(raw), "Sunday");
    assert.equal(prstFileName(97, "Empty"), "A32-2-Empty.prst");
  });

  it("refuses other sizes, other generations and damaged chains", () => {
    assert.match(presetProblem(new Uint8Array(5004)), /5004/);
    assert.throws(() => decodePrst(new TextEncoder().encode("TSRP\0\0\0\0")), /earlier Ampero/);
    assert.throws(() => decodePrst(fixture("editor-export.prst")), /older firmware/);
    const broken = preset();
    broken[18] = 9;
    assert.match(presetProblem(broken), /damaged/);
  });

  it("converts a NAM model to the editor's bytes", () => {
    const f = JSON.parse(fixture("nam-fixture.json").toString());
    assert.equal(Buffer.from(namToNamb(f.model).namb).toString("hex"), f.namb.replace(/\s+/g, ""));
  });

  it("builds upload payloads with their checksums, and sends them as one message", () => {
    const ir = irPayload(5, "York 2x12", Int32Array.from({ length: 2048 }, (_, i) => i - 1024));
    assert.equal(ir.length, 8230);
    assert.equal(new DataView(ir.buffer).getUint32(0, true), 35);
    const nam = namPayload(0, "JTM50", Uint8Array.of(1, 2, 3));
    assert.equal(new DataView(nam.buffer).getUint32(0, true), nam.subarray(4).reduce((a, b) => a + b, 0) & 0xffff);
    const msg = encode.irUpload(ir);
    const { cmd, body } = splitInner(msg);
    assert.equal(cmd, CMD.IR_UPLOAD);
    assert.deepEqual(decompress(body), ir);
  });

  it("accepts a read-back that differs only in the expression ranges, as the pedal fits them", () => {
    const sent = preset();
    const stored = sent.slice();
    // tag 7 data starts at 4790; max[0] is at data offset 50 (seen: 90.0 stored as 10.0)
    new DataView(stored.buffer).setFloat32(4790 + 50, 10, true);
    assert.equal(onlyExpressionRangesDiffer(sent, stored), true);
    stored[40] ^= 1;
    assert.equal(onlyExpressionRangesDiffer(sent, stored), false);
  });
});
