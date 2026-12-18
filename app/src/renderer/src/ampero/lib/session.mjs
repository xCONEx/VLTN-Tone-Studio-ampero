// WebMIDI session for the Hotone Ampero II Stomp: one request at a time, replies matched by command.
// Reads are safe. The only writes here are Control Change 0 + Program Change to select a patch (the same bytes the pedal's own
// footswitches send); nothing saves, renames or deletes.
import { GROUP_READS, groupOf, paramAt, paramValue } from "./globals.mjs";
import { EQ, parseEq } from "./eq.mjs";
import { Assembler, CMD, OP, WRITE_ACK, WRITE_CHUNK, encode, frames, lzo1xDecompress, parseNames, parsePatch, parseUserNames, splitInner, cmdOf } from "./protocol.mjs";

export const PORT_RE = /ampero/i;
export const MODULES = ["DYN", "FREQ", "WAH", "DRV", "AMP", "PRE AMP", "CAB", "IR", "EQ", "MOD", "DLY", "RVB", "FX SND", "FX RTN", "FX LOOP", "VOL", "CLONE"];

export class AmperoError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export class AmperoSession {
  constructor(input, output) {
    this.input = input;
    this.output = output;
    this.asm = new Assembler();
    this.waiters = [];
    this.listeners = new Set();
    this.chain = Promise.resolve();
    /** Writes that must not wait behind reads (knobs, switches, scenes) go through this lane */
    this.fastChain = Promise.resolve();
    /** Requests sent whose answer has not arrived: a write waits for these, never for the quiet period of a read */
    this.inflight = 0;
    this.lastRx = 0;
    this.channel = 1;
    /** Scenes of the patches this pedal has: 3 on the Stomp until a patch says otherwise (5 on the Stage, 4 on the Ampero II) */
    this.scenes = 3;
    this.greeted = false;
    this.closed = false;
    /** Goes up with every patch selection */
    this.selections = 0;
    input.onmidimessage = (e) => this.#onMessage(e.data);
    this.access = null;
  }

  static async connect() {
    if (typeof navigator === "undefined" || !navigator.requestMIDIAccess) throw new AmperoError("no-webmidi", "This browser has no WebMIDI. Use Chrome, Edge or the desktop app.");
    let access;
    try {
      access = await navigator.requestMIDIAccess({ sysex: true });
    } catch (e) {
      throw new AmperoError("permission", `MIDI permission denied (${e.name}). Allow MIDI devices for this page.`);
    }
    const pick = (ports) => [...ports.values()].find((p) => p.state !== "disconnected" && PORT_RE.test(p.name ?? ""));
    const input = pick(access.inputs);
    const output = pick(access.outputs);
    if (!input || !output) {
      const seen = [...access.outputs.values()].map((p) => p.name).join(", ") || "none";
      throw new AmperoError("not-found", `No Ampero found. Plug it in by USB and close the Hotone editor. MIDI ports seen: ${seen}.`);
    }
    const session = new AmperoSession(input, output);
    session.access = access;
    // The cable was pulled or the pedal switched off: tell the listeners once, so the app can say so and look for it again.
    access.onstatechange = (e) => {
      if (e.port && (e.port.id === input.id || e.port.id === output.id) && e.port.state === "disconnected") for (const l of session.listeners) l({ type: "disconnected" });
    };
    return session;
  }

  get portName() {
    return this.output.name ?? "Ampero";
  }

  #onMessage(d) {
    // Real-time bytes (clock, start, stop, active sensing) say nothing about an exchange. A pedal with Clock Out (USB) on sends the clock
    // about every 20 ms, which would otherwise make every wait for a quiet line run to its limit.
    if (d[0] >= 0xf8) return;
    this.lastRx = performance.now();
    if (d[0] === 0xf0) {
      const got = this.asm.feed(d.subarray(1, d[d.length - 1] === 0xf7 ? d.length - 1 : d.length));
      if (!got) return;
      const { cmd, body } = splitInner(got.msg);
      const i = this.waiters.findIndex((w) => w.cmd === cmd && (!w.accept || w.accept(body)));
      if (i >= 0) this.waiters[i].resolve(body);
      else if (cmd === CMD.SCENE && body.length === 8) {
        // The pedal announces a scene change by itself (checked on a real Stomp II): tell the app at once
        const scene = new DataView(body.buffer, body.byteOffset, body.byteLength).getUint32(1, true);
        if (scene < 5) for (const l of this.listeners) l({ type: "scene", scene });
      } else if (cmd === CMD.ONOFF) {
        // A footswitch that switches blocks makes the pedal announce the blocks' new state (seen on a Stomp II, after the editor's greeting):
        // scene, then one byte per slot
        try {
          const p = lzo1xDecompress(body);
          if (p.length >= 13 && p[0] < 5) for (const l of this.listeners) l({ type: "onoff", scene: p[0], states: Array.from(p.subarray(1, 13)) });
        } catch {
          /* a message that does not decode says nothing */
        }
      }
    } else if ((d[0] & 0xf0) === 0xc0) {
      for (const l of this.listeners) l({ type: "program", program: d[1] });
    } else if ((d[0] & 0xf0) === 0xb0 && d.length >= 3) {
      // A Control Change from the pedal or a controller on its port: footswitch actions and the MIDI monitor listen to these
      for (const l of this.listeners) l({ type: "cc", channel: (d[0] & 0x0f) + 1, cc: d[1], value: d[2] });
    }
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * The Stomp is the pedal these writes were tested on. A Stage or Ampero II has other layouts (global pages, patch images, footswitch
   * commands), and a wrong message can make it stop answering until it is switched off and on, so these stay closed there.
   */
  #stompOnly(what) {
    if (this.scenes !== 3) throw new AmperoError("not-stomp", `${what} is not available on this pedal yet: it was only tested on the Ampero II Stomp.`);
  }

  #alive() {
    if (this.closed) throw new AmperoError("closed", "The connection to the pedal was closed.");
  }

  #exclusive(fn) {
    const r = this.chain.then(() => {
      this.#alive();
      return fn();
    });
    this.chain = r.catch(() => {});
    return r;
  }

  /** A live edit goes out at once, in order with the other edits, but not in the middle of a dump from the pedal (that locked its USB once). */
  #fast(fn) {
    const r = this.fastChain.then(async () => {
      const t0 = performance.now();
      while ((this.inflight > 0 || performance.now() - this.lastRx < 30) && performance.now() - t0 < 300) await new Promise((res) => setTimeout(res, 4));
      this.#alive();
      return fn();
    });
    this.fastChain = r.catch(() => {});
    return r;
  }

  async #quiet(quiet = 250, max = 2000) {
    const t0 = performance.now();
    while (performance.now() - this.lastRx < quiet && performance.now() - t0 < max) await new Promise((r) => setTimeout(r, 20));
  }

  #request(msg, cmd, timeout = 4000, accept = null, send = null) {
    return new Promise((resolve, reject) => {
      this.#alive();
      let timer = null;
      /** Takes the waiter out once, whichever of the answer, the timeout, a failed send or close() comes first */
      const done = () => {
        clearTimeout(timer);
        const i = this.waiters.indexOf(w);
        if (i >= 0) this.waiters.splice(i, 1);
        this.inflight--;
      };
      const w = {
        cmd,
        accept,
        resolve: (body) => {
          done();
          resolve(body);
        },
        reject: (e) => {
          done();
          reject(e);
        },
      };
      this.inflight++;
      this.waiters.push(w);
      timer = setTimeout(() => w.reject(new AmperoError("timeout", "The pedal did not answer. If it keeps happening, replug the USB cable.")), timeout);
      try {
        if (send) void send().catch((e) => w.reject(e));
        else for (const f of frames(msg, OP.QUERY)) this.output.send(f);
      } catch (e) {
        w.reject(e);
      }
    });
  }

  firmware(quick = false) {
    return this.#exclusive(async () => {
      await (quick ? this.#quiet(30, 150) : this.#quiet());
      const b = await this.#request(encode.queryFirmware(), CMD.FIRMWARE, 2500);
      return new TextDecoder().decode(b).replace(/[^\x20-\x7e]/g, "").trim();
    });
  }

  currentIndex(quick = false) {
    return this.#exclusive(async () => {
      await (quick ? this.#quiet(30, 150) : this.#quiet());
      // The pedal also broadcasts messages with this command that are not the answer: only a short body with a slot number counts.
      const b = await this.#request(encode.queryCurrent(), CMD.CURRENT, 4000, (body) => body.length === 8 && new DataView(body.buffer, body.byteOffset, body.byteLength).getUint32(1, true) < 1000);
      return new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(1, true);
    });
  }

  /** The scene (0..2) the pedal is playing. */
  sceneIndex(quick = false) {
    return this.#exclusive(async () => {
      await (quick ? this.#quiet(30, 150) : this.#quiet());
      const b = await this.#request(encode.queryScene(), CMD.SCENE, 4000, (body) => body.length === 8 && new DataView(body.buffer, body.byteOffset, body.byteLength).getUint32(1, true) < 5);
      return new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(1, true);
    });
  }

  /** Model `code` of module `module` into slot `sid`, on the edit buffer only. Read the patch afterwards: the knobs change with the model. */
  setModel(sid, module, code) {
    const selections = this.selections;
    return this.#exclusive(async () => {
      await this.#quiet(200, 2000);
      if (selections !== this.selections) throw new AmperoError("stale", "Another patch was selected.");
      for (const f of frames(encode.model(sid, module, code), OP.SET)) this.output.send(f);
      await new Promise((r) => setTimeout(r, 300));
    });
  }

  /** Switch the pedal to scene `scene` (0..2). Live only: nothing is saved. */
  setScene(scene) {
    return this.#fast(async () => {
      for (const f of frames(encode.scene(scene, this.scenes), OP.SET)) this.output.send(f);
    });
  }

  names(quick = false) {
    return this.#exclusive(async () => {
      await (quick ? this.#quiet(30, 150) : this.#quiet());
      return parseNames(lzo1xDecompress(await this.#request(encode.queryNames(), CMD.NAMES, 7000)));
    });
  }

  /**
   * A long write (a preset, an IR, a NAM model) sent frame by frame as the editor does, then the pedal's acknowledgement for `index`.
   * Throws when the pedal reports a failure or does not answer. Callers read back what they wrote.
   */
  write(msg, index, gap = 40, timeout = 8000) {
    this.#stompOnly("Writing a preset, IR or NAM file");
    return this.#exclusive(async () => {
      await this.#quiet(200, 2000);
      const cmd = cmdOf(msg);
      const fields = (body) => {
        const p = lzo1xDecompress(body);
        const v = new DataView(p.buffer, p.byteOffset, p.byteLength);
        return p.length >= 12 ? [v.getUint32(0, true), v.getUint32(4, true), v.getUint32(8, true)] : null;
      };
      const body = await this.#request(msg, WRITE_ACK, timeout, (b) => {
        const f = fields(b);
        return !!f && f[0] === cmd;
      }, async () => {
        for (const f of frames(msg, OP.SET, WRITE_CHUNK)) {
          this.#alive();
          this.output.send(f);
          await new Promise((r) => setTimeout(r, gap));
        }
      });
      const [, status, at] = fields(body);
      if (status !== 1 || at !== index) throw new AmperoError("write", `The pedal did not accept the file (status ${status}).`);
    });
  }

  /** Every global settings group the pedal answers for, as { group: bytes }. Reading changes nothing. */
  globals(groups = GROUP_READS) {
    // The byte positions of the settings differ on a Stage: showing them would show wrong values
    if (this.scenes !== 3) return Promise.resolve({});
    return this.#exclusive(async () => {
      const out = {};
      for (const group of groups) {
        await this.#quiet(60, 600);
        try {
          out[group] = lzo1xDecompress(await this.#request(encode.globalGet(group), group, 2500));
        } catch (e) {
          if (e.code === "closed") throw e;
        }
      }
      return out;
    });
  }

  /** Change one global setting, read its group back and check it took. Returns the group's bytes. */
  async setGlobal(addr, value) {
    this.#stompOnly("Changing a pedal setting");
    const msg = encode.globalSet(addr, value);
    await this.#exclusive(async () => {
      await this.#quiet(100, 1000);
      for (const f of frames(msg, OP.SET)) this.output.send(f);
      await new Promise((r) => setTimeout(r, 150));
    });
    const group = groupOf(addr);
    const bytes = (await this.globals([group]))[group];
    if (!bytes || paramValue(paramAt(addr), bytes) !== value) throw new AmperoError("verify", "The pedal did not keep the setting.");
    return bytes;
  }

  /** The global EQ. Reading changes nothing. */
  eq() {
    return this.#exclusive(async () => {
      await this.#quiet(60, 600);
      const eq = parseEq(lzo1xDecompress(await this.#request(encode.eqGet(), EQ.GET, 2500)));
      if (!eq) throw new AmperoError("eq", "The pedal's global EQ answer is not the expected one.");
      return eq;
    });
  }

  /** Change one global EQ value (index -1: the main switch), read it back and check it took. */
  async setEq(index, value) {
    this.#stompOnly("Changing the global EQ");
    const msg = encode.eqSet(index, value);
    await this.#exclusive(async () => {
      await this.#quiet(100, 1000);
      for (const f of frames(msg, OP.SET)) this.output.send(f);
      await new Promise((r) => setTimeout(r, 150));
    });
    const eq = await this.eq();
    const kept = index === -1 ? Number(eq.on) : eq.values[index];
    if (Math.abs(kept - Math.fround(value)) > 0.001) throw new AmperoError("verify", "The pedal did not keep the value.");
    return eq;
  }

  /** The names the pedal keeps for loaded User IRs and NAM models, by model code. A table the pedal does not answer for is left out. */
  userNames(required = null) {
    return this.#exclusive(async () => {
      const table = async (msg, cmd) => {
        await this.#quiet(60, 600);
        try {
          return lzo1xDecompress(await this.#request(msg, cmd, 2500));
        } catch {
          return null;
        }
      };
      const irs = await table(encode.queryIrNames(), CMD.IR_NAMES);
      const nams = await table(encode.queryNamNames(), CMD.NAM_NAMES);
      if ((required === "ir" && !irs) || (required === "nam" && !nams)) throw new AmperoError("names", "The pedal did not list its files, so nothing was sent.");
      return parseUserNames(irs, nams);
    });
  }

  /**
   * The patch at `idx`. Reading the patch the pedal is on gives its edit buffer, live edits included. Reading ANOTHER slot makes the
   * pedal go to that slot (checked on a real Stomp II), which drops unsaved edits and changes the sound: callers do it only on purpose.
   */
  patch(idx, quick = false, wanted = null) {
    return this.#exclusive(async () => {
      await (quick ? this.#quiet(30, 150) : this.#quiet());
      // A read the caller no longer wants must not be sent: reading a slot makes the pedal go to it.
      if (wanted && !wanted()) throw new AmperoError("stale", "Another patch was selected.");
      const plain = lzo1xDecompress(await this.#request(encode.queryPatch(idx), CMD.PATCH, 5000));
      // The plain 5072 bytes ride along, so a backup keeps the patch exactly as the pedal sent it.
      const parsed = parsePatch(plain);
      this.scenes = parsed.scenes;
      return Object.assign(parsed, { raw: plain });
    });
  }

  /**
   * The greeting Hotone's editor sends when it connects. Until the pedal has had it, it does not announce its own footswitch presses
   * (checked with footswitch.command on a Stomp II). Sent once per session, only on request.
   */
  greet() {
    if (this.greeted) return Promise.resolve();
    this.greeted = true;
    const hello = [0xf0, 0x21, 0x25, 0x4d, 0x50, 0x00, 0x00, 0x0d, 0x11, 0x08, 0x00, 0x00, 0x00, 1, 7, 0, 0, 0, 0, 0, 5, 0, 0, 0, 0, 0, 0, 0, 0, 0xf7];
    const handshake = [0xf0, 0x21, 0x25, 0x7f, 0x4d, 0x50, 0x01, 0x2c, 0x11, 0x00, 0x00, 0x38, 0x00, 0x0e, 0x04, 0xf7];
    return this.#fast(async () => {
      this.output.send(hello);
      for (let i = 0; i < 5; i++) {
        await new Promise((r) => setTimeout(r, 200));
        this.#alive();
        this.output.send(handshake);
      }
    });
  }

  /** Select patch `idx` on the pedal (bank CC 0, then Program Change). Changes only which patch is active. */
  select(idx) {
    this.selections++;
    // The same bytes a footswitch sends, so it goes in the fast lane: after a dump already on the wire, ahead of queued reads.
    return this.#fast(async () => {
      this.output.send([0xb0 | (this.channel - 1), 0, Math.floor(idx / 128)]);
      this.output.send([0xc0 | (this.channel - 1), idx % 128]);
    });
  }

  /** Save the edit buffer into slot `idx` (0-based) under `name` (up to 16 bytes). The pedal answers nothing, so callers read the slot back. */
  save(idx, name) {
    return this.#exclusive(async () => {
      await this.#quiet(200, 2000);
      for (const f of frames(encode.save(idx, name), OP.SET)) this.output.send(f);
      await new Promise((r) => setTimeout(r, 900));
    });
  }

  /**
   * A knob of slot `sid` (0..11) to `value`, on the edit buffer only: nothing is saved. Display units, as the editor shows them.
   * Callers coalesce fast drags (the store keeps the latest value per knob).
   */
  setParam(sid, paramId, value) {
    return this.#fast(async () => {
      for (const f of frames(encode.param(sid, paramId, value), OP.SET)) this.output.send(f);
      await new Promise((r) => setTimeout(r, 20));
    });
  }

  /** The patch volume of `scene`, on the edit buffer only. */
  setVolume(scene, volume) {
    return this.#fast(async () => {
      for (const f of frames(encode.sceneVolume(scene, volume, this.scenes), OP.SET)) this.output.send(f);
      await new Promise((r) => setTimeout(r, 20));
    });
  }

  /** Block on or off by its screen position (0..11): the pedal's own Control Change 48 + position. Edit buffer only. */
  setBlock(position, on) {
    return this.#fast(async () => {
      this.output.send([0xb0 | (this.channel - 1), 48 + position, on ? 127 : 0]);
    });
  }

  /** The order of the blocks: `order[position]` is the slot id there. Edit buffer only: nothing is saved. */
  setOrder(order) {
    this.#stompOnly("Moving a block");
    const msg = encode.order(order);
    return this.#fast(async () => {
      for (const f of frames(msg, OP.SET)) this.output.send(f);
      await new Promise((r) => setTimeout(r, 20));
    });
  }

  /** The pedal's own tuner, open or closed: Control Change 60. Nothing is saved. */
  setTuner(on) {
    return this.#fast(async () => {
      this.output.send([0xb0 | (this.channel - 1), 60, on ? 127 : 0]);
    });
  }

  close() {
    this.closed = true;
    this.input.onmidimessage = null;
    if (this.access) this.access.onstatechange = null;
    for (const w of [...this.waiters]) w.reject(new AmperoError("closed", "The connection to the pedal was closed."));
    // Closing the ports lets the system finish what is queued and release them cleanly.
    void this.input.close?.().catch(() => {});
    void this.output.close?.().catch(() => {});
    this.listeners.clear();
  }
}
