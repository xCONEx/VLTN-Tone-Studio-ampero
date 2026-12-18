// Hotone Ampero II (Stomp) SysEx protocol: framing, commands, patch dump decoding.
// Facts and the LZO1X decoder logic follow JuliaNazka/ampero-remoto (hotone.js, GPL-3.0), itself ported from
// JuliaNazka/AmperoStompII-MCP; verified there on a real Ampero II Stomp, firmware 2.4.0. Not yet run by us on hardware.
//
// Frame: F0 21 25 4D 50 00 00 CHK OP Nlo Nhi OFFlo OFFhi <nibbles> F7
//   CHK = sum of the nibbles & 0x7F; OP 0x12 = data, 0x11 = query; N = whole message length, OFF = this chunk's offset
//   (both 7-bit pairs); every payload byte is sent as two nibbles; a chunk carries at most 185 bytes.
// Message: cmd u32 LE, length u32 LE, then the payload as an LZO1X-1 stream (a bare query is just the 8 bytes).

import { GROUP_READS, SETTING_ADDRESSES, paramAt, paramPayload } from "./globals.mjs";
import { EQ, EQ_RANGES, eqKind } from "./eq.mjs";
import { compress } from "./lzo1x.mjs";
import { parseSceneImage } from "./stage.mjs";

export const HEAD = Object.freeze([0x21, 0x25, 0x4d, 0x50, 0x00, 0x00]);
export const CHUNK = 185;
export const OP = Object.freeze({ SET: 0x12, QUERY: 0x11 });

export const CMD = Object.freeze({
  CURRENT: 0x00090000,
  PATCH: 0x01000000,
  NAMES: 0x01080000,
  SCENE: 0x03000001,
  MODEL: 0x01040002,
  PARAM: 0x01040003,
  ONOFF: 0x01090004,
  FIRMWARE: 0x03000005,
  SAVE: 0x05000000,
  // Read only (queries): the names of the files loaded into the pedal. Layouts from dtnprt/ampero2-com-re (MIT).
  IR_NAMES: 0x04000003,
  NAM_NAMES: 0x08000003,
  // Writes the editor makes, confirmed by captures in ampero2-com-re; the pedal answers WRITE_ACK. EXPERIMENTAL here.
  PRESET_WRITE: 0x01000001,
  IR_UPLOAD: 0x04000000,
  NAM_UPLOAD: 0x08000000,
  SCENE_VOLUME: 0x01090001,
  // The order of the chain on the edit buffer: captured from Hotone's editor 1.1.2 while a block was dragged
  ORDER: 0x01040001,
});

/** The pedal's answer to a write: u32 command, u32 1, u32 slot. Only ever received. */
export const WRITE_ACK = 0x06000000;
/** Bytes per frame the editor uses for its long writes */
export const WRITE_CHUNK = 183;

/** Commands the app may send to the pedal. Anything else (firmware update, reset, ...) is refused. */
const SENDABLE = new Set([...Object.values(CMD), ...GROUP_READS, ...SETTING_ADDRESSES, ...Object.values(EQ)]);

export const PATCH_BYTES = 5072;
export const NAME_BYTES = 16;
export const SLOTS = 12;
export const SCENES = 3;
export const PARAMS_PER_SLOT = 25;

/** Thrown when a message would reach the pedal with a command this toolkit does not know to be safe. */
export class DangerousFrameError extends Error {}

export function dangerOfCmd(cmd) {
  return SENDABLE.has(cmd >>> 0) ? null : `unknown command 0x${(cmd >>> 0).toString(16).padStart(8, "0")}`;
}

/** The command of an inner message, for the guard and the monitor. */
export function cmdOf(msg) {
  if (msg.length < 4) return null;
  return new DataView(msg.buffer, msg.byteOffset, msg.byteLength).getUint32(0, true);
}

/** Inner message: a command with an optional payload. */
export function inner(cmd, payload) {
  const danger = dangerOfCmd(cmd);
  if (danger) throw new DangerousFrameError(`Refusing to build a message: ${danger}.`);
  if (payload == null) {
    const b = new Uint8Array(8);
    new DataView(b.buffer).setUint32(0, cmd >>> 0, true);
    return b;
  }
  const data = compress(payload);
  const b = new Uint8Array(8 + data.length);
  const dv = new DataView(b.buffer);
  dv.setUint32(0, cmd >>> 0, true);
  dv.setUint32(4, data.length, true);
  b.set(data, 8);
  return b;
}

/** An inner message as complete SysEx frames (with F0 and F7), one per 185-byte chunk. */
export function frames(msg, op = OP.SET, chunk = CHUNK) {
  const out = [];
  const total = msg.length;
  if (total >= 1 << 14) throw new RangeError(`a message of ${total} bytes is too long for the pedal`);
  for (let off = 0; off < Math.max(total, 1); off += chunk) {
    const part = msg.subarray(off, off + chunk);
    const nib = [];
    for (const b of part) nib.push(b >> 4, b & 0xf);
    const chk = nib.reduce((a, x) => a + x, 0) & 0x7f;
    out.push(Uint8Array.from([0xf0, ...HEAD, chk, op, total & 0x7f, total >> 7, off & 0x7f, off >> 7, ...nib, 0xf7]));
  }
  return out;
}

/** A received frame without its F0 and F7 -> { op, total, off, data }, or null when it is not an Ampero II frame. `checksumOk` is reported, not enforced: the reference implementation never checked replies. */
export function parseFrame(d) {
  if (d.length < 12) return null;
  for (let i = 0; i < HEAD.length; i++) if (d[i] !== HEAD[i]) return null;
  const nib = d.subarray(12);
  if (nib.length % 2) return null;
  const checksumOk = (nib.reduce((a, x) => a + x, 0) & 0x7f) === d[6];
  const part = new Uint8Array(nib.length >> 1);
  for (let i = 0; i + 1 < nib.length; i += 2) part[i >> 1] = (nib[i] << 4) | nib[i + 1];
  return { op: d[7], total: d[8] | (d[9] << 7), off: d[10] | (d[11] << 7), data: part, checksumOk };
}

/** Puts chunks back together; `feed` returns { op, msg } once the whole message has arrived. */
export class Assembler {
  constructor() {
    this.buf = new Map();
    this.total = null;
  }

  feed(d) {
    const f = parseFrame(d);
    if (!f) return null;
    if (f.off === 0) {
      this.buf = new Map();
      this.total = f.total;
    }
    if (this.total == null) return null;
    this.buf.set(f.off, f.data);
    let got = 0;
    for (const v of this.buf.values()) got += v.length;
    if (got < this.total) return null;
    const msg = new Uint8Array(got);
    let p = 0;
    for (const k of [...this.buf.keys()].sort((a, b) => a - b)) {
      msg.set(this.buf.get(k), p);
      p += this.buf.get(k).length;
    }
    this.buf = new Map();
    this.total = null;
    return { op: f.op, msg };
  }
}

export const USER_IRS = 50;
export const NAM_SLOTS = 30;

/** The loaded files' names by model code, from the two plain name tables. Empty names are left out. */
export function parseUserNames(irPlain, namPlain) {
  const out = {};
  const take = (plain, count, size, base) => {
    if (!plain || plain.length < count * size) return;
    for (let i = 0; i < count; i++) {
      if (plain[i * size] === 0xff) continue; // a free NAM slot
      const name = cstr(plain.subarray(i * size, (i + 1) * size)).replace(/[^\x20-\u{10ffff}]/gu, "").trim();
      if (name) out[base + i] = name;
    }
  };
  take(irPlain, USER_IRS, 32, 0x0a100000);
  take(namPlain, NAM_SLOTS, 17, 0x10000000);
  return out;
}

/** { cmd, body } of an inner message. */
export function splitInner(msg) {
  const dv = new DataView(msg.buffer, msg.byteOffset, msg.byteLength);
  return { cmd: dv.getUint32(0, true), body: msg.subarray(8, 8 + dv.getUint32(4, true)) };
}

const u32 = (v) => {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, v >>> 0, true);
  return b;
};

export const encode = Object.freeze({
  queryCurrent: () => inner(CMD.CURRENT),
  /** The stored patch at `idx` (0-based), LZO1X compressed in the reply. */
  queryPatch: (idx) => inner(CMD.PATCH, u32(idx)),
  queryScene: () => inner(CMD.SCENE),
  queryNames: () => inner(CMD.NAMES),
  queryFirmware: () => inner(CMD.FIRMWARE),
  queryIrNames: () => inner(CMD.IR_NAMES),
  queryNamNames: () => inner(CMD.NAM_NAMES),
  /** The chain on the edit buffer: 12 slot ids, one per screen position */
  order: (order) => {
    if (order.length !== SLOTS || new Set(order).size !== SLOTS || !order.every((s) => Number.isInteger(s) && s >= 0 && s < SLOTS)) throw new RangeError("a chain order names each of the 12 slots once");
    return inner(CMD.ORDER, Uint8Array.from(order));
  },
  /** A whole preset (see files.mjs) into slot `idx` */
  presetWrite: (idx, preset) => {
    if (!Number.isInteger(idx) || idx < 0 || idx >= 300) throw new RangeError(`slot ${idx} is not 0..299`);
    const p = new Uint8Array(4 + preset.length);
    new DataView(p.buffer).setUint32(0, idx, true);
    p.set(preset, 4);
    return inner(CMD.PRESET_WRITE, p);
  },
  /** All settings of a global group */
  globalGet: (group) => {
    if (!GROUP_READS.includes(group)) throw new RangeError(`unknown setting group 0x${group.toString(16)}`);
    return inner(group);
  },
  /** One global setting */
  globalSet: (addr, value) => {
    const p = paramAt(addr);
    if (!p) throw new RangeError(`unknown setting 0x${addr.toString(16)}`);
    return inner(addr, paramPayload(p, value));
  },
  /** The volume (0..100) of a scene, on the edit buffer */
  sceneVolume: (scene, volume, count = SCENES) => {
    if (!Number.isInteger(scene) || scene < 0 || scene >= count) throw new RangeError(`scene ${scene} is not 0..${count - 1}`);
    if (!Number.isInteger(volume) || volume < 0 || volume > 100) throw new RangeError(`volume ${volume} is not 0..100`);
    const b = new Uint8Array(4);
    const dv = new DataView(b.buffer);
    dv.setUint16(0, scene, true);
    dv.setUint16(2, volume, true);
    return inner(CMD.SCENE_VOLUME, b);
  },
  eqGet: () => inner(EQ.GET),
  /** The global EQ's main switch (index -1) or one of its values */
  eqSet: (index, value) => {
    const kind = index === -1 ? "on" : eqKind(index);
    if (!kind) throw new RangeError(`the global EQ has no value ${index}`);
    const [min, max] = EQ_RANGES[kind];
    if (!Number.isFinite(value) || value < min || value > max) throw new RangeError(`that value is ${min} to ${max}`);
    if (index === -1) {
      const b = new Uint8Array(4);
      new DataView(b.buffer).setUint32(0, value ? 1 : 0, true);
      return inner(EQ.SWITCH, b);
    }
    const b = new Uint8Array(8);
    const dv = new DataView(b.buffer);
    dv.setUint32(0, index, true);
    dv.setFloat32(4, value, true);
    return inner(EQ.VALUE, b);
  },
  irUpload: (payload) => inner(CMD.IR_UPLOAD, payload),
  namUpload: (payload) => inner(CMD.NAM_UPLOAD, payload),
  /** Selecting a patch is a write of the current-patch record. */
  select: (idx) => inner(CMD.CURRENT, u32(idx)),
  scene: (scene, count = SCENES) => {
    if (!Number.isInteger(scene) || scene < 0 || scene >= count) throw new RangeError(`scene ${scene} is not 0..${count - 1}`);
    return inner(CMD.SCENE, Uint8Array.of(scene));
  },
  /** Knob `paramId` of slot `slotId` (0..11) to `value` (float32). */
  param: (slotId, paramId, value) => {
    if (!Number.isFinite(value)) throw new RangeError("a parameter value must be a finite number");
    const b = new Uint8Array(8);
    const dv = new DataView(b.buffer);
    dv.setUint16(0, slotId, true);
    dv.setUint16(2, paramId, true);
    dv.setFloat32(4, value, true);
    return inner(CMD.PARAM, b);
  },
  /** Model `code` of `module` in slot `slotId`. */
  model: (slotId, module, code) => {
    const b = new Uint8Array(7);
    b[0] = slotId;
    b[1] = module;
    new DataView(b.buffer).setUint32(2, code >>> 0, true);
    b[6] = 1;
    return inner(CMD.MODEL, b);
  },
  /** The edit buffer saved at `idx` under `name` (up to 16 bytes). This is the editor's "save as". */
  save: (idx, name) => {
    const b = new Uint8Array(21);
    new DataView(b.buffer).setUint32(0, idx >>> 0, true);
    b.set(new TextEncoder().encode(name).subarray(0, NAME_BYTES), 4);
    return inner(CMD.SAVE, b);
  },
});

/** LZO1X decompression of a patch dump (the minilzo `lzo1x_decompress` state machine). Returns the plain bytes. */
export function lzo1xDecompress(src) {
  const out = [];
  let ip = 0;
  let t;
  const need = () => {
    if (ip >= src.length) throw new Error("LZO: stream ends early");
    return src[ip++];
  };
  const zeroExt = (base) => {
    let n = 0;
    while (src[ip] === 0) {
      n += 255;
      ip++;
      if (ip >= src.length) throw new Error("LZO: stream ends early");
    }
    return n + base + need();
  };
  const lits = (n) => {
    for (let i = 0; i < n; i++) out.push(need());
  };
  const copy = (back, n) => {
    const s = out.length - back;
    if (s < 0) throw new Error("LZO: match before the start");
    for (let i = 0; i < n; i++) out.push(out[s + i]);
  };
  let state = "loop";
  t = src[0];
  if (t > 17) {
    ip = 1;
    t -= 17;
    if (t < 4) state = "match_next";
    else {
      lits(t);
      state = "first_literal_run";
    }
  }
  for (;;) {
    if (state === "loop") {
      t = need();
      if (t >= 16) {
        state = "match";
        continue;
      }
      if (t === 0) t = zeroExt(15);
      lits(t + 3);
      state = "first_literal_run";
    } else if (state === "first_literal_run") {
      t = need();
      if (t >= 16) {
        state = "match";
        continue;
      }
      copy(1 + 0x0800 + (t >> 2) + (need() << 2), 3);
      state = "match_done";
    } else if (state === "match") {
      if (t >= 64) {
        copy(1 + ((t >> 2) & 7) + (need() << 3), (t >> 5) + 1);
      } else if (t >= 32) {
        let n = t & 31;
        if (n === 0) n = zeroExt(31);
        const back = 1 + ((src[ip] | (src[ip + 1] << 8)) >> 2);
        ip += 2;
        copy(back, n + 2);
      } else if (t >= 16) {
        let back = (t & 8) << 11;
        let n = t & 7;
        if (n === 0) n = zeroExt(7);
        back += (src[ip] | (src[ip + 1] << 8)) >> 2;
        ip += 2;
        if (back === 0) return Uint8Array.from(out); // end of stream
        copy(back + 0x4000, n + 2);
      } else {
        copy(1 + (t >> 2) + (need() << 2), 2);
      }
      state = "match_done";
    } else if (state === "match_done") {
      t = src[ip - 2] & 3;
      state = t === 0 ? "loop" : "match_next";
    } else {
      lits(t);
      t = need();
      state = "match";
    }
  }
}

const cstr = (b) => {
  const z = b.indexOf(0);
  return new TextDecoder().decode(z < 0 ? b : b.subarray(0, z));
};

/** The plain patch image (5072 bytes) -> its fields. Parameters are float32: params[scene][slot][param]. */
export function parsePatch(p) {
  // The Stage (5 scenes, 7701 bytes) and the Ampero II (4 scenes) have the same chain of sections with more of everything
  if (p.length > PATCH_BYTES) return parseSceneImage(p);
  if (p.length < PATCH_BYTES) throw new RangeError(`a patch is ${PATCH_BYTES} bytes, got ${p.length}`);
  const dv = new DataView(p.buffer, p.byteOffset, p.byteLength);
  const params = Array.from({ length: SCENES }, (_, s) =>
    Array.from({ length: SLOTS }, (_, i) => Array.from({ length: PARAMS_PER_SLOT }, (_, k) => dv.getFloat32(249 + 1200 * s + 100 * i + 4 * k, true))),
  );
  return {
    index: p[0],
    name: cstr(p.subarray(34, 66)),
    style: cstr(p.subarray(121, 131)),
    /** screen position -> slot id */
    order: Array.from(p.subarray(169, 181)),
    /** by slot id; 0xff = empty */
    modules: Array.from(p.subarray(181, 193)),
    codes: Array.from({ length: SLOTS }, (_, i) => dv.getUint32(193 + 4 * i, true)),
    params,
    onoff: Array.from({ length: SCENES }, (_, s) => Array.from(p.subarray(3849 + 12 * s, 3861 + 12 * s))),
    /** Patch volume of each scene, 0..100 */
    volumes: Array.from({ length: SCENES }, (_, s) => dv.getUint16(3885 + 2 * s, true)),
    sceneNames: Array.from({ length: SCENES }, (_, s) => cstr(p.subarray(4214 + 8 * s, 4222 + 8 * s))),
    scenes: SCENES,
  };
}

/** The names reply (plain) -> the 300 patch names. */
export function parseNames(plain) {
  return Array.from({ length: 300 }, (_, i) => cstr(plain.subarray(600 + 17 * i, 617 + 17 * i)));
}
