// Everything of a patch that is edited in the stored preset and written back with the editor's import command: footswitches, quick knobs,
// expression targets, the chain of blocks, and the routing. Layouts and values follow ampero2-com-re and dtnprt's Ampero II web editor
// (MIT License, Copyright (c) 2026 dtnprt), taken there from captures and exports of Hotone's editor. See ../NOTICE.md.
// Every function returns a changed copy and refuses values the Stomp's editor does not offer.
import { presetProblem } from "./files.mjs";

const SIZES = [10, 101, 6, 8, 72, 3989, 540, 178, 39, 45];
const OFFSET = SIZES.map((_, tag) => SIZES.slice(0, tag).reduce((a, n) => a + n + 8, 0) + 8);
const [QKNOBS, FS, EFFECT, SCENE, ROUTING, EXP, CTRL] = [OFFSET[2], OFFSET[3], OFFSET[4], OFFSET[5], OFFSET[6], OFFSET[7], OFFSET[8]];

export const BLOCKS = 12;
export const SCENES = 3;
export const NONE = 0xff;
export const TARGET_VOLUME = 0x0c;
export const TARGET_TEMPO = 0x0d;
const EMPTY_CODE = 0xffffffff;

export const positionName = (pos) => `${pos < 6 ? "A" : "B"}${(pos % 6) + 1}`;

function copy(preset) {
  const problem = presetProblem(preset);
  if (problem) throw new Error(problem);
  return preset.slice();
}
const view = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const index = (v, n, what) => {
  if (!Number.isInteger(v) || v < 0 || v >= n) throw new RangeError(`${what} ${v} is not 0..${n - 1}`);
  return v;
};

// ------------------------------------------------------------------ the chain (tag 4 and 5)

/** The 12 positions in screen order: { pos, slot, module (0xff = empty), code } */
export function chainBlocks(preset) {
  const dv = view(preset);
  return Array.from({ length: BLOCKS }, (_, pos) => {
    const slot = preset[EFFECT + pos] < BLOCKS ? preset[EFFECT + pos] : pos;
    return { pos, slot, module: preset[EFFECT + 12 + slot], code: dv.getUint32(EFFECT + 24 + 4 * slot, true) };
  });
}

/** The block at position `from` moved to position `to`, the ones between sliding over. Footswitches, quick knobs and expression stay on
 *  their positions, as they do on the pedal. */
export function moveBlock(preset, from, to) {
  const out = copy(preset);
  index(from, BLOCKS, "position");
  index(to, BLOCKS, "position");
  const order = chainBlocks(preset).map((b) => b.slot);
  const [slot] = order.splice(from, 1);
  order.splice(to, 0, slot);
  out.set(order, EFFECT);
  return out;
}

function setBlock(out, slot, module, code, params, on) {
  out[EFFECT + 12 + slot] = module;
  view(out).setUint32(EFFECT + 24 + 4 * slot, code >>> 0, true);
  for (let scene = 0; scene < SCENES; scene++) {
    for (let id = 0; id < 25; id++) view(out).setFloat32(SCENE + 1200 * scene + 100 * slot + 4 * id, params.get(id) ?? 0, true);
    out[SCENE + 3600 + 12 * scene + slot] = on ? 1 : 0;
  }
}

export function removeBlock(preset, pos) {
  const out = copy(preset);
  const block = chainBlocks(preset)[index(pos, BLOCKS, "position")];
  if (block.module === NONE) throw new Error("There is no block there.");
  setBlock(out, block.slot, NONE, EMPTY_CODE, new Map(), false);
  return out;
}

/** Modules a block can be added as: everything but the FX loop's three, which come in pairs. */
export const addableModule = (m) => Number.isInteger(m) && m >= 0 && m <= 16 && ![12, 13, 14].includes(m);

/** A new block with its default values in all scenes, switched on, into an empty position. */
export function addBlock(preset, pos, module, code, knobs) {
  const out = copy(preset);
  const block = chainBlocks(preset)[index(pos, BLOCKS, "position")];
  if (block.module !== NONE) throw new Error("That position already has a block.");
  if (!addableModule(module)) throw new Error("That kind of block cannot be added here.");
  setBlock(out, block.slot, module, code, new Map(knobs.map((k) => [k.id, k.def])), true);
  return out;
}

// ------------------------------------------------------------------ footswitches (tag 3 and 8)

/** What the Stomp's editor offers for a preset footswitch, besides "switch its blocks" */
export const FS_FIXED = Object.freeze([[27, "Scene 1"], [28, "Scene 2"], [29, "Scene 3"], [13, "Tap Tempo"], [41, "EXP 1/2"], [19, "Bypass"], [18, "Tuner"], [17, "Looper"], [NONE, "Off"]]);
/** "Switch the blocks assigned to me": Ctrl 1, 2, 3 for footswitch 1, 2, 3 */
export const FS_OWN = Object.freeze([12, 32, 33]);

export function footswitches(preset) {
  return [0, 1, 2].map((fs) => ({ code: preset[FS + fs], hold: preset[FS + 3 + fs], positions: Array.from({ length: BLOCKS }, (_, p) => preset[CTRL + 3 + 12 * fs + p] === 1) }));
}

export function setFootswitch(preset, fs, code) {
  const out = copy(preset);
  index(fs, 3, "footswitch");
  if (code !== FS_OWN[fs] && !FS_FIXED.some(([c]) => c === code)) throw new RangeError(`function ${code} is not offered for footswitch ${fs + 1}`);
  out[FS + fs] = code;
  return out;
}

export function setFootswitchBlock(preset, fs, pos, on) {
  const out = copy(preset);
  out[CTRL + 3 + 12 * index(fs, 3, "footswitch") + index(pos, BLOCKS, "position")] = on ? 1 : 0;
  return out;
}

// ------------------------------------------------------------------ targets of quick knobs and expression pedals

const isTarget = (pos) => pos === NONE || pos === TARGET_VOLUME || pos === TARGET_TEMPO || (Number.isInteger(pos) && pos >= 0 && pos < BLOCKS);
function checkTarget(preset, pos, param) {
  if (!isTarget(pos)) throw new RangeError(`target ${pos} does not exist`);
  if (pos < BLOCKS) {
    if (chainBlocks(preset)[pos].module === NONE) throw new Error(`There is no block at ${positionName(pos)}.`);
    index(param, 25, "parameter");
  }
}

export const quickKnobs = (preset) => [0, 1, 2].map((k) => ({ pos: preset[QKNOBS + k], param: preset[QKNOBS + 3 + k] }));

export function setQuickKnob(preset, knob, pos, param) {
  const out = copy(preset);
  index(knob, 3, "knob");
  checkTarget(preset, pos, param);
  out[QKNOBS + knob] = pos;
  // A function carries no parameter; the editor stores 0 there for the knobs
  out[QKNOBS + 3 + knob] = pos < BLOCKS ? param : pos === NONE ? NONE : 0;
  return out;
}

export const CURVES = Object.freeze(["Line", "Exp", "Log"]);

/** Target `t` (0..3) of expression pedal `exp` (0, 1) */
export function expTarget(preset, exp, t) {
  const i = exp * 4 + t;
  const dv = view(preset);
  const f = (base) => dv.getFloat32(EXP + base + 4 * i, true);
  return { pos: preset[EXP + 2 + i], param: preset[EXP + 10 + i], min: f(18), max: f(50), curve: f(82) };
}

/** The range the pedal sets by itself when a target is chosen */
export const defaultRange = (pos) => (pos === TARGET_TEMPO ? [40, 300] : [0, 100]);

export function setExpTarget(preset, exp, t, { pos, param, min, max, curve }) {
  const out = copy(preset);
  const i = index(exp, 2, "expression pedal") * 4 + index(t, 4, "target");
  checkTarget(preset, pos, param);
  const [lo, hi] = pos === TARGET_TEMPO ? [40, 300] : [0, 100];
  for (const v of [min, max]) if (!Number.isFinite(v) || v < lo || v > hi) throw new RangeError(`the range is ${lo} to ${hi}`);
  index(curve, CURVES.length, "curve");
  const was = expTarget(preset, exp, t);
  const dv = view(out);
  out[EXP + 2 + i] = pos;
  out[EXP + 10 + i] = pos < BLOCKS ? param : NONE;
  dv.setFloat32(EXP + 18 + 4 * i, min, true);
  dv.setFloat32(EXP + 50 + 4 * i, max, true);
  dv.setFloat32(EXP + 82 + 4 * i, curve, true);
  if (was.pos !== pos || was.param !== out[EXP + 10 + i]) {
    dv.setFloat32(EXP + 114 + 4 * i, 0, true); // auto off
    dv.setFloat32(EXP + 146 + 4 * i, 600, true); // off time, ms
  }
  return out;
}

// ------------------------------------------------------------------ routing (tag 6)

/** The five factory chains: bytes 2, 4, 6, 456 (split) and 457 (mix) of the routing section, as the pedal stores them */
export const TEMPLATES = Object.freeze([
  { name: "Serial", bytes: [0x05, 0x02, 0x00, 0x06, 0xff] },
  { name: "Parallel", bytes: [0x06, 0x00, 0x03, 0xff, 0xff] },
  { name: "Split → Mix", bytes: [0x06, 0x00, 0x03, 0x00, 0x06] },
  { name: "A/B → Y", bytes: [0x00, 0x00, 0x03, 0xff, 0x06] },
  { name: "Y → A/B", bytes: [0x06, 0x00, 0x00, 0x00, 0xff] },
]);
const TEMPLATE_AT = [2, 4, 6, 456, 457];

export const templateOf = (preset) => TEMPLATES.findIndex((t) => t.bytes.every((v, k) => preset[ROUTING + TEMPLATE_AT[k]] === v));

export function setTemplate(preset, i) {
  const out = copy(preset);
  TEMPLATES[index(i, TEMPLATES.length, "chain")].bytes.forEach((v, k) => (out[ROUTING + TEMPLATE_AT[k]] = v));
  return out;
}

/** Where the signal splits and where the branches meet again, as "before A position k" (0..6), or null */
export function nodes(preset) {
  const at = (v) => (v <= 6 ? v : null);
  return { split: at(preset[ROUTING + 456]), mix: at(preset[ROUTING + 457]) };
}

/** Move the nodes a chain has. A chain with both keeps the split before the mix. */
export function setNodes(preset, split, mix) {
  const out = copy(preset);
  const now = nodes(preset);
  if ((split === null) !== (now.split === null) || (mix === null) !== (now.mix === null)) throw new Error("Choose another chain to add or remove a node.");
  for (const v of [split, mix]) if (v !== null) index(v, 7, "node position");
  if (split !== null && mix !== null && split >= mix) throw new Error("The split has to come before the mix.");
  out[ROUTING + 456] = split ?? NONE;
  out[ROUTING + 457] = mix ?? NONE;
  return out;
}

export const IN_SOURCES = Object.freeze({ 0: "Input", 1: "FX Return", 2: "USB Out 3/4", 5: "Chain A", 6: "None" });
export const OUT_TARGETS = Object.freeze({ 0: "Output", 1: "FX Send", 2: "Chain B", 3: "None" });
const STOMP_IO = { in: [[0, 1, 2], [0, 1, 2, 5, 6]], out: [[0, 1, 2], [0, 1, 3]] };
export const ioSources = (out, chain) => STOMP_IO[out ? "out" : "in"][chain];
const hasParams = (out, source) => (out ? [0, 1].includes(source) : source >= 0 && source <= 4);
const ioAt = (out, chain, source, p) => ROUTING + (out ? 232 : 8) + 4 * (chain * 28 + source * 4 + p);

/** Input (out = false) or output of chain 0 (A) / 1 (B): { source, level, other } — `other` is the channel of an input, the pan of an output */
export function io(preset, out, chain) {
  const dv = view(preset);
  const source = dv.getInt16(ROUTING + (out ? 4 : 0) + 2 * chain, true);
  if (!hasParams(out, source)) return { source, level: null, other: null };
  const p = [0, 1].map((k) => dv.getFloat32(ioAt(out, chain, source, k), true));
  return out ? { source, level: p[0], other: p[1] } : { source, level: p[1], other: p[0] };
}

export function setIoSource(preset, out, chain, source) {
  const made = copy(preset);
  if (!ioSources(out, index(chain, 2, "chain")).includes(source)) throw new RangeError("that source is not offered there");
  view(made).setInt16(ROUTING + (out ? 4 : 0) + 2 * chain, source, true);
  return made;
}

export function setIoLevel(preset, out, chain, level) {
  const made = copy(preset);
  const { source } = io(preset, out, chain);
  if (!hasParams(out, source)) throw new Error("This node has no level.");
  if (!Number.isFinite(level) || level < -61 || level > 20) throw new RangeError("a level is -61 (mute) to 20 dB");
  view(made).setFloat32(ioAt(out, chain, source, out ? 0 : 1), level, true);
  return made;
}
