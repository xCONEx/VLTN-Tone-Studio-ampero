// Patch images of the Ampero II Stage (and the Ampero II, MP-350): same TLV chain as the Stomp's, with more scenes and footswitches.
// Layout and the "follows scene 1" flags follow geppo1988/hompero-studio (MIT) and jpfaria/hotone-ampero-2 (MIT), checked there on a
// real Stage with firmware 1.7.0. Nothing here talks to a pedal. See ../NOTICE.md.

const SLOTS = 12;
const PARAMS = 25;

/** What differs between the pedals; section 0 of a patch holds these counts: footswitches first, scenes sixth. */
export const DEVICES = Object.freeze({
  stomp: Object.freeze({ id: "stomp", name: "Ampero II Stomp", scenes: 3, footswitches: 3, tested: true }),
  stage: Object.freeze({ id: "stage", name: "Ampero II Stage", scenes: 5, footswitches: 7, tested: false }),
  ampero2: Object.freeze({ id: "ampero2", name: "Ampero II", scenes: 4, footswitches: 4, tested: false }),
});

export const deviceOfScenes = (n) => Object.values(DEVICES).find((d) => d.scenes === n) ?? null;

/** Offsets in the scenes section for `n` scenes (floats first, then one byte per scene and slot, and so on). */
export function sceneLayout(n) {
  const flags = 1216 * n;
  return {
    ON: 1200 * n,
    VOL: 1212 * n,
    TEMPO: 1214 * n,
    F_VOLUME: flags + n,
    POWER: flags + n + 2,
    PARAM: flags + n + 14,
    SIZE: 1225 * n + 314,
  };
}

/** Map(tag -> [start, length]) of the TLV chain that follows the patch's u32 index. Throws when the chain is damaged. */
export function sections(p) {
  const dv = new DataView(p.buffer, p.byteOffset, p.byteLength);
  const map = new Map();
  for (let at = 4; at < p.length; ) {
    if (at + 8 > p.length) throw new RangeError("damaged patch (section header)");
    const tag = dv.getUint32(at, true);
    const len = dv.getUint32(at + 4, true);
    if (at + 8 + len > p.length) throw new RangeError("damaged patch (section length)");
    map.set(tag, [at + 8, len]);
    at += 8 + len;
  }
  return map;
}

/** The number of scenes a patch image has, from its scenes section (1225 bytes per scene plus 314), or null. */
export function scenesOf(p) {
  try {
    const sc = sections(p).get(5);
    if (!sc) return null;
    const n = (sc[1] - 314) / 1225;
    return Number.isInteger(n) && n >= 3 && n <= 5 ? n : null;
  } catch {
    return null;
  }
}

const cstr = (b) => {
  const z = b.indexOf(0);
  return new TextDecoder().decode(z < 0 ? b : b.subarray(0, z));
};

/** The fields of a patch image with any number of scenes: the shape `parsePatch` gives for the Stomp. */
export function parseSceneImage(p) {
  const sec = sections(p);
  const n = scenesOf(p);
  if (n === null) throw new RangeError("not an Ampero II patch (scenes section)");
  const [s1] = sec.get(1) ?? [];
  const [s4] = sec.get(4) ?? [];
  const [s5] = sec.get(5);
  if (s1 === undefined || s4 === undefined || sec.get(4)[1] < 72) throw new RangeError("not an Ampero II patch (sections)");
  const L = sceneLayout(n);
  const dv = new DataView(p.buffer, p.byteOffset, p.byteLength);
  const sc = p.subarray(s5, s5 + sec.get(5)[1]);
  // Scenes after the first follow scene 1 until a value is changed in them (bit n of a flag byte): the stored number of a scene that
  // follows can be old, so the value of scene 1 counts. The Stomp's three scenes are read as stored.
  const from = (scene, flag) => (n > 3 && scene && (sc[flag] >> scene) & 1 ? 0 : scene);
  const params = Array.from({ length: n }, (_, s) =>
    Array.from({ length: SLOTS }, (_, i) => Array.from({ length: PARAMS }, (_, k) => dv.getFloat32(s5 + 4 * ((from(s, L.PARAM + i * PARAMS + k) * SLOTS + i) * PARAMS + k), true))),
  );
  return {
    index: p[0],
    name: cstr(p.subarray(s1 + 4, s1 + 21)),
    style: cstr(p.subarray(s1 + 91, s1 + 101)),
    order: Array.from(p.subarray(s4, s4 + SLOTS)),
    modules: Array.from(p.subarray(s4 + SLOTS, s4 + 2 * SLOTS)),
    codes: Array.from({ length: SLOTS }, (_, i) => dv.getUint32(s4 + 24 + 4 * i, true)),
    params,
    onoff: Array.from({ length: n }, (_, s) => Array.from({ length: SLOTS }, (_, i) => sc[L.ON + SLOTS * from(s, L.POWER + i) + i])),
    volumes: Array.from({ length: n }, (_, s) => dv.getUint16(s5 + L.VOL + 2 * from(s, L.F_VOLUME), true)),
    sceneNames: Array.from({ length: n }, (_, s) => cstr(sc.subarray(sc.length - 8 * n + 8 * s, sc.length - 8 * n + 8 * s + 8))),
    scenes: n,
  };
}

const SLOT_FUNCTIONS = (c) => c === 12 || (c >= 32 && c <= 37);

/** The names of what a footswitch can do, by its code (Stage list; the Stomp's editor offers fewer of them) */
export const FS_NAMES = Object.freeze({
  255: "Off", 13: "Tap tempo", 15: "Bank +", 16: "Bank -", 17: "Looper", 18: "Tuner", 19: "Bypass", 20: "Patch / Stomp mode", 38: "Patch +", 39: "Patch -",
  40: "Bank select", 41: "EXP 1/2", 42: "Looper rec/play", 43: "Looper stop", 44: "Looper half speed", 45: "Looper reverse", 46: "Loop FX",
  47: "Looper undo/redo", 48: "Drum play/stop", 49: "Looper exit", 50: "Drum",
});

/**
 * Footswitches, quick knobs and expression targets of a patch image, read where the pedal keeps them. Positions are screen positions
 * (0..11), 12 is the patch volume, 13 the tempo, 255 nothing. Reading only.
 */
export function readControls(p) {
  const sec = sections(p);
  const n = scenesOf(p);
  const model = deviceOfScenes(n ?? -1);
  if (!model) return null;
  const fsCount = model.footswitches;
  const at = (tag) => {
    const s = sec.get(tag);
    return s ? p.subarray(s[0], s[0] + s[1]) : new Uint8Array(0);
  };
  const fs = at(3);
  const ctrl = at(8);
  const kn = at(2);
  const ex = at(7);
  const pedals = ex.length >= 266 ? 3 : 2;
  const targets = pedals * 4;
  return {
    footswitches: Array.from({ length: fsCount }, (_, i) => {
      const code = fs[i] ?? 255;
      const base = fsCount + 12 * i;
      const positions = SLOT_FUNCTIONS(code) ? Array.from(ctrl.subarray(base, base + 12)).flatMap((v, k) => (v === 1 ? [k] : [])) : [];
      return { code, name: SLOT_FUNCTIONS(code) ? "Effect slots" : (FS_NAMES[code] ?? (code < 12 ? `Block ${code + 1} on/off` : code >= 22 && code < 27 ? `Patch ${code - 21}` : code >= 27 && code < 32 ? `Scene ${code - 26}` : `Code ${code}`)), positions };
    }),
    quick: Array.from({ length: 3 }, (_, i) => ({ pos: kn[i] ?? 255, param: kn[3 + i] ?? 255 })),
    exp: Array.from({ length: pedals }, (_, e) => ({ targets: Array.from({ length: 4 }, (_, t) => ({ pos: ex[2 + e * 4 + t] ?? 255, param: ex[2 + targets + e * 4 + t] ?? 255 })) })),
  };
}

/**
 * How the two chains are wired (section 6): where each chain takes its signal from and sends it to, and the split and mix nodes.
 * Sources: inputs 0 Input, 1 FX RTN, 2-4 USB, 5 Chain A, 6 None; outputs 0 All, 1 FX SND, 2 Chain B, 3 None, 4 Unbalanced, 5 Balanced and phones.
 * `split` and `mix` are the A position the node sits before (0-5, 6 = after A6) or null. Layout from geppo1988/hompero-studio (MIT).
 */
export function readRouting(p) {
  const s = sections(p).get(6);
  if (!s || s[1] < 540) return null;
  const rt = p.subarray(s[0], s[0] + s[1]);
  const d = new DataView(p.buffer, p.byteOffset + s[0], s[1]);
  const io = (out, chain) => {
    const source = d.getInt16((out ? 4 : 0) + 2 * chain, true);
    const known = source >= 0 && source < 7;
    const base = (out ? 232 : 8) + 4 * (chain * 28 + (known ? source : 0) * 4);
    return { out, chain, source, a: known ? d.getFloat32(base, true) : NaN, b: known ? d.getFloat32(base + 4, true) : NaN };
  };
  const node = (v) => (v <= 6 ? v : null);
  const routing = { split: node(rt[456]), mix: node(rt[457]), in: [io(false, 0), io(false, 1)], out: [io(true, 0), io(true, 1)] };
  routing.serial = routing.mix === null && routing.in[1].source === 5;
  return routing;
}
