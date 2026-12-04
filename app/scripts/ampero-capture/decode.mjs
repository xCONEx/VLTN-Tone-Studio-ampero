#!/usr/bin/env node
// Turns a recording made by capture.sh into messages, grouped under the notes typed during it. Read-only: it opens one file.
//   node scripts/ampero-capture/decode.mjs <captura.log> [--full]
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { Assembler, CMD } from "../../src/renderer/src/ampero/lib/protocol.mjs";

const known = new Map(Object.entries(CMD).map(([name, v]) => [v >>> 0, name]));
const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");

/** The MIDI 1.0 bytes inside Universal MIDI Packet words: 7-bit SysEx (type 3), channel voice (type 2). */
export function bytesOfUmp(words) {
  const out = [];
  for (let i = 0; i + 3 < words.length; ) {
    const type = words[i] >> 4;
    if (type === 3 && i + 7 < words.length) {
      const status = words[i + 1] >> 4;
      const n = words[i + 1] & 0xf;
      if (status <= 1) out.push(0xf0);
      out.push(...[...words.slice(i + 2, i + 8)].slice(0, n));
      if (status === 0 || status === 3) out.push(0xf7);
      i += 8;
    } else if (type === 2) {
      out.push(words[i + 1], words[i + 2], ...((words[i + 1] & 0xe0) === 0xc0 ? [] : [words[i + 3]]));
      i += 4;
    } else i += type >= 3 && type <= 4 ? 8 : 4;
  }
  return Uint8Array.from(out);
}

/** The log as a list of { mark } and { dir, cmd, op, msg } or { dir, other }. */
export function decode(text) {
  const out = [];
  const streams = { IN: { sysex: null, asm: new Assembler() }, OUT: { sysex: null, asm: new Assembler() } };
  for (const line of text.split("\n")) {
    const [time, dir, kind, ...rest] = line.split(" ");
    if (dir === "MARK") {
      out.push({ mark: [kind, ...rest].join(" ") });
      continue;
    }
    const st = streams[dir];
    if (!st || !rest[0]) continue;
    let bytes = Uint8Array.from(rest[0].match(/../g), (h) => parseInt(h, 16));
    if (kind === "UMP") bytes = bytesOfUmp(bytes);
    for (let i = 0; i < bytes.length; i++) {
      const b = bytes[i];
      if (b === 0xf0) st.sysex = [];
      else if (b === 0xf7 && st.sysex) {
        const frame = Uint8Array.from(st.sysex);
        st.sysex = null;
        const got = st.asm.feed(frame);
        if (got && got.msg.length >= 4) out.push({ time: Number(time), dir, op: got.op, cmd: new DataView(got.msg.buffer, got.msg.byteOffset).getUint32(0, true), msg: got.msg });
        else if (!(frame[0] === 0x21 && frame[1] === 0x25)) out.push({ time: Number(time), dir, other: frame });
      } else if (st.sysex) st.sysex.push(b);
      else if (b >= 0x80 && b < 0xf0) {
        const n = (b & 0xe0) === 0xc0 ? 2 : 3;
        out.push({ time: Number(time), dir, other: bytes.slice(i, i + n) });
        i += n - 1;
      }
    }
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [file, flag] = process.argv.slice(2);
  if (!file) {
    console.error("uso: node decode.mjs <captura.log> [--full]");
    process.exit(1);
  }
  let seen = new Map();
  const flush = () => {
    for (const [key, v] of seen) console.log(`  ${key}  x${v.count}  ${v.bytes} B  ${v.first}`);
    seen = new Map();
  };
  for (const e of decode(readFileSync(file, "utf8"))) {
    if (e.mark !== undefined) {
      flush();
      console.log(`\n== ${e.mark}`);
      continue;
    }
    const key = e.other ? `${e.dir} other` : `${e.dir} 0x${e.cmd.toString(16).padStart(8, "0")} ${known.get(e.cmd) ?? "NEW"} op ${e.op.toString(16)}`;
    const body = e.other ?? e.msg;
    if (flag === "--full") console.log(`  ${key}  ${hex(body)}`);
    else {
      const v = seen.get(key) ?? { count: 0, bytes: 0, first: hex(body.subarray(0, 40)) };
      v.count++;
      v.bytes += body.length;
      seen.set(key, v);
    }
  }
  flush();
}
