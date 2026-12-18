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
