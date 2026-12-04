import assert from "node:assert/strict";
import { test } from "node:test";
import { Assembler, CHUNK, CMD, DangerousFrameError, HEAD, PATCH_BYTES, encode, frames, inner, lzo1xDecompress, parseFrame, parseNames, parsePatch, splitInner } from "../lib/protocol.mjs";

const strip = (frame) => frame.subarray(1, frame.length - 1);

test("a bare query is the command and a zero length", () => {
  assert.deepEqual([...inner(CMD.NAMES)], [0x00, 0x00, 0x08, 0x01, 0, 0, 0, 0]);
});

test("a message with payload ends with 11 00 00 and starts the payload at 0x11 + n", () => {
  const msg = inner(CMD.SCENE, Uint8Array.of(2));
  assert.deepEqual([...msg], [0x01, 0x00, 0x00, 0x03, 5, 0, 0, 0, 0x12, 2, 0x11, 0, 0]);
});

test("frame layout: header, checksum of the nibbles, op, length and offset", () => {
  const [f] = frames(Uint8Array.of(0xab, 0x01));
  assert.equal(f[0], 0xf0);
  assert.deepEqual([...f.subarray(1, 7)], HEAD);
  assert.equal(f[7], (0xa + 0xb + 0 + 1) & 0x7f);
  assert.equal(f[8], 0x12);
  assert.deepEqual([...f.subarray(9, 13)], [2, 0, 0, 0]);
  assert.deepEqual([...f.subarray(13, 17)], [0xa, 0xb, 0, 1]);
  assert.equal(f[17], 0xf7);
  assert.ok(f.every((b, i) => i === 0 || i === f.length - 1 || b < 0x80), "7-bit clean");
});

test("a long message is cut into 185-byte chunks and reassembles", () => {
  const msg = Uint8Array.from({ length: 500 }, (_, i) => (i * 7) & 0xff);
  const out = frames(msg);
  assert.equal(out.length, Math.ceil(500 / CHUNK));
  const asm = new Assembler();
  let result = null;
  for (const f of out) result = asm.feed(strip(f));
  assert.deepEqual([...result.msg], [...msg]);
  assert.equal(result.op, 0x12);
});

test("chunks may arrive out of order after the first", () => {
  const msg = Uint8Array.from({ length: 400 }, (_, i) => i & 0xff);
  const out = frames(msg);
  const asm = new Assembler();
  assert.equal(asm.feed(strip(out[0])), null);
  assert.equal(asm.feed(strip(out[2])), null);
  assert.deepEqual([...asm.feed(strip(out[1])).msg], [...msg]);
});

test("parseFrame rejects other pedals and odd nibble counts, and reports a bad checksum", () => {
  const [f] = frames(Uint8Array.of(1, 2, 3));
  const body = Uint8Array.from(strip(f));
  assert.equal(parseFrame(body).checksumOk, true);
  const bad = Uint8Array.from(body);
  bad[6] ^= 1;
  assert.equal(parseFrame(bad).checksumOk, false);
  const other = Uint8Array.from(body);
  other[3] = 0x4e;
  assert.equal(parseFrame(other), null);
  assert.equal(parseFrame(body.subarray(0, body.length - 1)), null);
});

test("param: slot, param id and a float32 value, little endian", () => {
  const { cmd, body } = splitInner(encode.param(3, 5, 0.5));
  assert.equal(cmd, CMD.PARAM);
  assert.deepEqual([...body.subarray(1, 9)], [3, 0, 5, 0, 0, 0, 0, 0x3f]);
  assert.throws(() => encode.param(0, 0, NaN), RangeError);
});

test("model: slot, module, u32 code and a trailing 1", () => {
  const { body } = splitInner(encode.model(4, 5, 0x0102));
  assert.deepEqual([...body.subarray(1, 8)], [4, 5, 2, 1, 0, 0, 1]);
});

test("save: the index, then the name in 16 bytes NUL padded", () => {
  const { cmd, body } = splitInner(encode.save(75, "Clean Test"));
  assert.equal(cmd, CMD.SAVE);
  assert.equal(body[1], 75);
  assert.equal(new TextDecoder().decode(body.subarray(5, 15)), "Clean Test");
  assert.equal(body[15], 0);
  const long = splitInner(encode.save(1, "ABCDEFGHIJKLMNOPQRSTUVWXYZ")).body;
  assert.equal(new TextDecoder().decode(long.subarray(5, 21)), "ABCDEFGHIJKLMNOP");
});

test("scene outside 0..2 is refused", () => {
  assert.throws(() => encode.scene(3), RangeError);
});

test("an unknown command (a firmware or reset frame) is refused before it is built", () => {
  assert.throws(() => inner(0x0a000000, Uint8Array.of(1)), DangerousFrameError);
  assert.throws(() => inner(0xffffffff), DangerousFrameError);
});

test("LZO1X: a literal run followed by the end marker", () => {
  assert.deepEqual([...lzo1xDecompress(Uint8Array.of(21, 0x61, 0x62, 0x63, 0x64, 0x11, 0, 0))], [0x61, 0x62, 0x63, 0x64]);
});

test("LZO1X: a stream that ends early throws instead of hanging", () => {
  assert.throws(() => lzo1xDecompress(Uint8Array.of(21, 0x61)), /LZO/);
});

test("parsePatch reads name, order, modules, codes, float params and scene names at the documented offsets", () => {
  const p = new Uint8Array(PATCH_BYTES);
  const dv = new DataView(p.buffer);
  p[0] = 9;
  p.set(new TextEncoder().encode("Lead"), 34);
  for (let i = 0; i < 12; i++) p[169 + i] = 11 - i;
  p.fill(0xff, 181, 193);
  p[181 + 4] = 4;
  dv.setUint32(193 + 4 * 4, 77, true);
  dv.setFloat32(249 + 1200 * 1 + 100 * 4 + 4 * 2, 1.5, true);
  p[3849 + 12 + 4] = 1;
  p.set(new TextEncoder().encode("Solo"), 4214 + 8);
  const r = parsePatch(p);
  assert.equal(r.index, 9);
  assert.equal(r.name, "Lead");
  assert.deepEqual(r.order.slice(0, 3), [11, 10, 9]);
  assert.equal(r.modules[4], 4);
  assert.equal(r.modules[0], 0xff);
  assert.equal(r.codes[4], 77);
  assert.equal(r.params[1][4][2], 1.5);
  assert.equal(r.onoff[1][4], 1);
  assert.equal(r.sceneNames[1], "Solo");
  assert.throws(() => parsePatch(new Uint8Array(10)), RangeError);
});

test("parseNames reads 300 names of 17 bytes from offset 600", () => {
  const plain = new Uint8Array(600 + 17 * 300);
  plain.set(new TextEncoder().encode("Crunch"), 600 + 17 * 2);
  const names = parseNames(plain);
  assert.equal(names.length, 300);
  assert.equal(names[2], "Crunch");
  assert.equal(names[0], "");
});

test("queryPatch carries the index as a u32, queryScene is bare", () => {
  const { cmd, body } = splitInner(encode.queryPatch(16));
  assert.equal(cmd, CMD.PATCH);
  assert.deepEqual([...body.subarray(1, 5)], [16, 0, 0, 0]);
  assert.deepEqual([...encode.queryScene()], [1, 0, 0, 3, 0, 0, 0, 0]);
});
