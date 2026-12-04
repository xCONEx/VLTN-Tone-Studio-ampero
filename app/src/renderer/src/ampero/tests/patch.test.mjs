import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as p from "../lib/patch.mjs";
import { PRESET_BYTES } from "../lib/files.mjs";

function preset() {
  const raw = new Uint8Array(PRESET_BYTES);
  const v = new DataView(raw.buffer);
  let at = 0;
  [10, 101, 6, 8, 72, 3989, 540, 178, 39, 45].forEach((n, tag) => {
    v.setUint32(at, tag, true);
    v.setUint32(at + 4, n, true);
    at += 8 + n;
  });
  // three blocks in slots 0..2, the rest empty
  for (let i = 0; i < 12; i++) {
    raw[165 + i] = i;
    raw[177 + i] = i < 3 ? [3, 4, 10][i] : 0xff;
    v.setUint32(189 + 4 * i, i < 3 ? [0x03000000, 0x07000000, 0x0b000000][i] : 0xffffffff, true);
  }
  return raw;
}
const changed = (a, b) => a.reduce((n, x, i) => n + (x !== b[i] ? 1 : 0), 0);

describe("chain", () => {
  it("moves a block by changing only the order", () => {
    const a = preset();
    const b = p.moveBlock(a, 2, 0);
    assert.deepEqual(p.chainBlocks(b).slice(0, 3).map((x) => x.slot), [2, 0, 1]);
    assert.equal(changed(a, b), 3);
  });
  it("adds a block with its defaults in the three scenes, and removes it again", () => {
    const a = preset();
    const b = p.addBlock(a, 5, 11, 0x0c00000b, [{ id: 0, def: 35 }, { id: 2, def: 60 }]);
    assert.equal(p.chainBlocks(b)[5].module, 11);
    const v = new DataView(b.buffer);
    for (let s = 0; s < 3; s++) assert.equal(v.getFloat32(245 + 1200 * s + 500 + 8, true), 60);
    assert.equal(p.chainBlocks(p.removeBlock(b, 5))[5].module, 0xff);
    assert.throws(() => p.addBlock(a, 0, 11, 1, []), /already/);
    assert.throws(() => p.addBlock(a, 5, 12, 1, []), /cannot be added/);
    assert.throws(() => p.removeBlock(a, 7), /no block/);
  });
});

describe("footswitches, quick knobs, expression", () => {
  it("offers only the Stomp's functions", () => {
    const b = p.setFootswitchBlock(p.setFootswitch(preset(), 1, 32), 1, 2, true);
    assert.equal(p.footswitches(b)[1].code, 32);
    assert.equal(p.footswitches(b)[1].positions[2], true);
    for (const bad of [30, 31, 34, 35]) assert.throws(() => p.setFootswitch(preset(), 0, bad), RangeError);
  });
  it("targets only blocks that exist", () => {
    const b = p.setQuickKnob(preset(), 0, 1, 2);
    assert.deepEqual(p.quickKnobs(b)[0], { pos: 1, param: 2 });
    assert.throws(() => p.setQuickKnob(preset(), 0, 7, 0), /no block/);
    const e = p.setExpTarget(preset(), 1, 2, { pos: p.TARGET_TEMPO, param: 0, min: 190, max: 100, curve: 1 });
    assert.deepEqual(p.expTarget(e, 1, 2), { pos: 13, param: 255, min: 190, max: 100, curve: 1 });
    assert.throws(() => p.setExpTarget(preset(), 0, 0, { pos: 0, param: 0, min: 0, max: 101, curve: 0 }), RangeError);
  });
});

describe("routing", () => {
  it("applies a factory chain, moves its nodes and keeps them in order", () => {
    const b = p.setTemplate(preset(), 2);
    assert.equal(p.templateOf(b), 2);
    assert.deepEqual(p.nodes(p.setNodes(b, 2, 4)), { split: 2, mix: 4 });
    assert.throws(() => p.setNodes(b, 4, 2), /before the mix/);
    assert.throws(() => p.setNodes(b, null, 4), /another chain/);
  });
  it("keeps a level per source", () => {
    let b = p.setIoSource(preset(), false, 0, 1);
    b = p.setIoLevel(b, false, 0, -6);
    assert.equal(p.io(b, false, 0).level, -6);
    assert.equal(p.io(p.setIoSource(b, false, 0, 0), false, 0).level, 0);
    assert.throws(() => p.setIoSource(preset(), false, 0, 5), RangeError);
  });
});
