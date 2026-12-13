// A simulated Ampero II Stomp for tests and `?mock=ampero`. It answers the messages the session sends, the way the code expects the pedal
// to answer them. It proves the app's own logic, not the pedal's behaviour.
import { EQ } from "./eq.mjs";
import { GROUP_READS, groupOf, paramAt } from "./globals.mjs";
import { compress, decompress } from "./lzo1x.mjs";
import { Assembler, CMD, OP, PATCH_BYTES, WRITE_ACK, frames } from "./protocol.mjs";

const NAMES = 300;
/** One model code per module the simulated patches use */
const CODES = { 0: 0x0000000, 3: 0x3000000, 4: 0x7000000, 6: 0x9000000, 7: 0xa100005, 9: 0x4000000, 10: 0xb00000d, 11: 0xc00000b, 16: 0xf000008 };
const USED = ["Clean Worship", "Ambient Swell", "Crunch", "Lead", "Dotted Delay", "Shimmer", "Edge", "Solo"];
/** Answer times in ms: the slot is quick, a patch dump is not. */
export const DELAYS = Object.freeze({ small: 20, patch: 170, names: 250 });

/** A literal-only LZO1X stream. */
function lzo(p) {
  let n = p.length - 18;
  const head = [0];
  while (n > 255) {
    head.push(0);
    n -= 255;
  }
  head.push(n);
  return Uint8Array.from([...head, ...p, 0x11, 0, 0]);
}

function message(cmd, body) {
  const b = new Uint8Array(8 + body.length);
  const d = new DataView(b.buffer);
  d.setUint32(0, cmd, true);
  d.setUint32(4, body.length, true);
  b.set(body, 8);
  return b;
}

function numberBody(v) {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setUint32(1, v, true);
  return b;
}

const nameOf = (i) => USED[i] ?? "Empty";
const text = (s) => new TextEncoder().encode(s);

/** A name table of `count` entries of `size` bytes, `stride` apart; the NAM one ends with one more byte per slot */
function table(count, size, names, stride = size) {
  const p = new Uint8Array(count * size);
  for (const [i, n] of Object.entries(names)) p.set(text(n), i * stride);
  return p;
}

function factoryPatch(i) {
  const p = new Uint8Array(PATCH_BYTES);
  const dv = new DataView(p.buffer);
  let at = 4;
  [10, 101, 6, 8, 72, 3989, 540, 178, 39, 45].forEach((n, tag) => {
    dv.setUint32(at, tag, true);
    dv.setUint32(at + 4, n, true);
    at += 8 + n;
  });
  // No MIDI messages set: every row's channel is "off"
  for (let m = 0; m < 15; m++) p[p.length - 45 + 3 * m] = 0xff;
  for (let scene = 0; scene < 3; scene++) dv.setUint16(3885 + 2 * scene, 100, true);
  p[0] = i & 0xff;
  p.set(text(nameOf(i)), 34);
  const modules = i < USED.length ? (i === 1 ? [0, 3, 16, 7, 9, 10, 11] : [0, 3, 4, 6, 9, 10, 11]) : [];
  for (let s = 0; s < 12; s++) {
    p[169 + s] = s;
    p[181 + s] = modules[s] ?? 0xff;
    dv.setUint32(193 + 4 * s, CODES[modules[s]] ?? 0, true);
    for (let scene = 0; scene < 3; scene++) {
      p[3849 + 12 * scene + s] = 1;
      for (let k = 0; k < 25; k++) dv.setFloat32(249 + 1200 * scene + 100 * s + 4 * k, 50, true);
    }
  }
  return p;
}

export function createMockAmpero(delays = DELAYS) {
  const state = { current: 0, scene: 0, mute: false, /** What the app sent, for tests */ log: [], saved: new Map(), edit: factoryPatch(0) };
  const stored = (i) => (state.saved.get(i) ?? factoryPatch(i)).slice();
  const input = { id: "mock-in", name: "Ampero II Stomp (simulated)", state: "connected", onmidimessage: null };
  const reply = (cmd, body, ms) => {
    if (state.mute) return;
    setTimeout(() => {
      if (!state.mute) for (const f of frames(message(cmd, body), OP.SET)) input.onmidimessage?.({ data: f });
    }, ms);
  };
  const go = (i) => {
    if (i === state.current) return;
    state.current = i;
    state.edit = stored(i);
  };
  const asm = new Assembler();
  const settings = Object.fromEntries(GROUP_READS.map((g) => [g, new Uint8Array(16)]));
  settings[0x00070000][7] = 0x33;
  settings[0x000a0000].set([0, 38, 120, 0, 5]);
  state.settings = settings;
  const eq = new Float32Array(37);
  eq.set([0, 80, 0.7], 1);
  eq[31] = 50;
  for (const at of [4, 8, 12, 16, 20, 24, 28]) eq.set([1000, 0.7], at + 1);
  const irs = { 5: "York 2x12 V30" };
  const nams = { 0: "JTM50 Normal" };
  const ack = (cmd, index) => {
    const p = new Uint8Array(12);
    const v = new DataView(p.buffer);
    v.setUint32(0, cmd, true);
    v.setUint32(4, 1, true);
    v.setUint32(8, index, true);
    reply(WRITE_ACK, compress(p), delays.small);
  };
  let bank = 0;
  const output = {
    id: "mock-out",
    name: "Ampero II Stomp (simulated)",
    state: "connected",
    send(data) {
      const a = Uint8Array.from(data);
      if (a[0] !== 0xf0) {
        const kind = a[0] & 0xf0;
        if (kind === 0xb0 && a[1] === 0) bank = a[2];
        else if (kind === 0xb0 && a[1] >= 48 && a[1] < 60) state.edit[3849 + 12 * state.scene + state.edit[169 + a[1] - 48]] = a[2] ? 1 : 0;
        else if (kind === 0xc0) {
          state.log.push(`PC ${bank * 128 + a[1]}`);
          go(bank * 128 + a[1]);
        }
        return;
      }
      const got = asm.feed(a.subarray(1, a.length - 1));
      if (!got) return;
      const dv = new DataView(got.msg.buffer, got.msg.byteOffset, got.msg.byteLength);
      const cmd = dv.getUint32(0, true);
      if (got.op === OP.QUERY) {
        if (cmd === CMD.FIRMWARE) reply(cmd, text("2.5.0"), delays.small);
        else if (cmd === CMD.IR_NAMES) reply(cmd, lzo(table(50, 32, irs)), delays.small);
        else if (cmd === CMD.NAM_NAMES) reply(cmd, lzo(table(30, 18, nams, 17)), delays.small);
        else if (settings[cmd]) reply(cmd, compress(settings[cmd]), delays.small);
        else if (cmd === EQ.GET) reply(cmd, compress(new Uint8Array(eq.buffer.slice(0))), delays.small);
        else if (cmd === CMD.CURRENT) reply(cmd, numberBody(state.current), delays.small);
        else if (cmd === CMD.SCENE) reply(cmd, numberBody(state.scene), delays.small);
        else if (cmd === CMD.NAMES) {
          const p = new Uint8Array(600 + 17 * NAMES);
          for (let i = 0; i < NAMES; i++) p.set(text(state.saved.has(i) ? savedName(i) : nameOf(i)), 600 + 17 * i);
          reply(cmd, lzo(p), delays.names);
        } else if (cmd === CMD.PATCH) {
          const i = dv.getUint32(9, true);
          state.log.push(`READ ${i}`);
          go(i);
          reply(cmd, lzo(state.edit), delays.patch);
        }
      } else if (cmd === CMD.ORDER) {
        state.edit.set(decompress(got.msg.subarray(8)), 169);
      } else if (cmd === CMD.SCENE_VOLUME) {
        const b = decompress(got.msg.subarray(8));
        new DataView(state.edit.buffer).setUint16(3885 + 2 * b[0], b[2], true);
        state.log.push("VOLUME");
      } else if (cmd === EQ.SWITCH) eq[0] = decompress(got.msg.subarray(8))[0];
      else if (cmd === EQ.VALUE) {
        const b = decompress(got.msg.subarray(8));
        const v = new DataView(b.buffer, b.byteOffset);
        eq[v.getUint32(0, true) + 1] = v.getFloat32(4, true);
      } else if (paramAt(cmd)) {
        const p = paramAt(cmd);
        settings[groupOf(cmd)].set(decompress(got.msg.subarray(8)), p.byte ?? (cmd & 0xffff) - 1);
        state.log.push(`SET ${cmd.toString(16)}`);
      } else if (cmd === CMD.PRESET_WRITE) {
        const p = decompress(got.msg.subarray(8));
        const slot = new DataView(p.buffer, p.byteOffset).getUint32(0, true);
        const dump = p.slice();
        state.saved.set(slot, dump);
        if (slot === state.current) state.edit = dump.slice();
        state.log.push(`WRITE ${slot}`);
        ack(cmd, slot);
      } else if (cmd === CMD.IR_UPLOAD || cmd === CMD.NAM_UPLOAD) {
        const p = decompress(got.msg.subarray(8));
        const v = new DataView(p.buffer, p.byteOffset);
        const ir = cmd === CMD.IR_UPLOAD;
        const index = v.getUint32(ir ? 0 : 4, true);
        const raw = p.subarray(ir ? 4 : 8, ir ? 36 : 24);
        (ir ? irs : nams)[ir ? index - 30 : index] = new TextDecoder().decode(raw).replace(/\0.*$/, "");
        ack(cmd, index);
      } else if (cmd === CMD.PARAM) {
        const at = 249 + 1200 * state.scene + 100 * dv.getUint16(9, true) + 4 * dv.getUint16(11, true);
        new DataView(state.edit.buffer).setFloat32(at, dv.getFloat32(13, true), true);
        state.log.push("PARAM");
      } else if (cmd === CMD.SCENE) state.scene = got.msg[9];
      else if (cmd === CMD.MODEL) new DataView(state.edit.buffer).setUint32(193 + 4 * got.msg[9], dv.getUint32(11, true), true);
      else if (cmd === CMD.SAVE) {
        const i = dv.getUint32(9, true);
        const copy = state.edit.slice();
        copy.fill(0, 34, 66);
        copy.set(got.msg.subarray(13, 29), 34);
        state.saved.set(i, copy);
        if (i === state.current) state.edit = copy.slice();
        state.log.push("SAVE");
      }
    },
  };
  const savedName = (i) => {
    const raw = state.saved.get(i).subarray(34, 50);
    return new TextDecoder().decode(raw.subarray(0, raw.indexOf(0) < 0 ? raw.length : raw.indexOf(0)));
  };
  const access = { inputs: new Map([[input.id, input]]), outputs: new Map([[output.id, output]]), onstatechange: null };
  return {
    state,
    access,
    input,
    output,
    unplug() {
      state.mute = true;
      access.onstatechange?.({ port: { id: input.id, state: "disconnected" } });
    },
    replug() {
      state.mute = false;
    },
  };
}
