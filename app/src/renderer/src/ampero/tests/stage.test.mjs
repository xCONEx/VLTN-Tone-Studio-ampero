import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parsePatch, PATCH_BYTES } from "../lib/protocol.mjs";
import { scenesOf, deviceOfScenes, sections } from "../lib/stage.mjs";

// Real images of an Ampero II Stage (jpfaria/hotone-ampero-2, MIT): the u32 patch index, then 7701 bytes of sections.
const load = (f) => new Uint8Array(readFileSync(new URL(`./fixtures/stage/${f}`, import.meta.url)));

describe("Ampero II Stage patch images", () => {
  it("are told apart by their scenes", () => {
    const raw = load("patch_a57_1_midi_cc56.bin");
    assert.equal(raw.length, 7705);
    assert.equal(scenesOf(raw), 5);
    assert.equal(deviceOfScenes(5).id, "stage");
  });
  it("decode to the Stomp's shape with five scenes", () => {
    const p = parsePatch(load("patch_a57_1_midi_cc56.bin"));
    assert.equal(p.scenes, 5);
    assert.equal(p.name, "syn2 - bog ecs B");
    assert.equal(p.volumes.length, 5);
    assert.equal(p.volumes[0], 56);
    assert.equal(p.sceneNames[4], "Scene 5");
    assert.equal(p.params.length, 5);
    assert.equal(p.onoff[4].length, 12);
    assert.equal(p.order.length, 12);
    assert.deepEqual([...p.order].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    assert.ok(p.codes.some((c) => c !== 0xffffffff));
  });
  it("read every parameter as a finite number", () => {
    const p = parsePatch(load("patch_input_source_usb34.bin"));
    for (const sc of p.params) for (const slot of sc) for (const v of slot) assert.ok(Number.isFinite(v));
  });
  it("leave the Stomp's image as it was", () => {
    const raw = new Uint8Array(PATCH_BYTES);
    const dv = new DataView(raw.buffer);
    let at = 4;
    [10, 101, 6, 8, 72, 3989, 540, 178, 39, 45].forEach((n, tag) => {
      dv.setUint32(at, tag, true);
      dv.setUint32(at + 4, n, true);
      at += 8 + n;
    });
    raw.set(new TextEncoder().encode("Stomp patch"), 34);
    for (let s = 0; s < 12; s++) { raw[169 + s] = s; raw[181 + s] = s < 4 ? s : 0xff; dv.setUint32(193 + 4 * s, 7 + s, true); }
    for (let i = 0; i < 3 * 12 * 25; i++) dv.setFloat32(249 + 4 * i, i / 10, true);
    for (let s = 0; s < 3; s++) dv.setUint16(3885 + 2 * s, 40 + s, true);
    const legacy = parsePatch(raw);
    assert.equal(legacy.scenes, 3);
    assert.equal(legacy.name, "Stomp patch");
    assert.equal(scenesOf(raw), 3);
    assert.ok(sections(raw).get(5));
    assert.deepEqual(legacy.volumes, [40, 41, 42]);
  });
});

import { readControls } from "../lib/stage.mjs";
import * as patchLib from "../lib/patch.mjs";
import { PRESET_BYTES } from "../lib/files.mjs";

describe("controls of a patch", () => {
  it("are read from a real Stage image", () => {
    const c = readControls(load("patch_a57_1_midi_cc56.bin"));
    assert.equal(c.footswitches.length, 7);
    assert.equal(c.quick.length, 3);
    assert.equal(c.exp.length, 3);
    for (const f of c.footswitches) assert.equal(typeof f.name, "string");
  });
  it("match what patch.mjs reads on a Stomp-size image", () => {
    const base = new Uint8Array(PRESET_BYTES);
    const v = new DataView(base.buffer);
    let at = 0;
    [10, 101, 6, 8, 72, 3989, 540, 178, 39, 45].forEach((n, tag) => {
      v.setUint32(at, tag, true);
      v.setUint32(at + 4, n, true);
      at += 8 + n;
    });
    const preset = patchLib.setFootswitch(base, 0, 28);
    const raw = new Uint8Array(4 + preset.length);
    raw.set(preset, 4);
    const c = readControls(raw);
    assert.equal(c.footswitches.length, 3);
    assert.equal(c.footswitches[0].code, 28);
    assert.equal(c.footswitches[0].name, "Scene 2");
    assert.deepEqual(c.footswitches.map((f) => f.code), patchLib.footswitches(preset).map((f) => f.code));
    assert.deepEqual(c.quick.map((k) => k.pos), patchLib.quickKnobs(preset).map((k) => k.pos));
    for (let e = 0; e < 2; e++) for (let t = 0; t < 4; t++) assert.equal(c.exp[e].targets[t].pos, patchLib.expTarget(preset, e, t).pos);
  });
});
