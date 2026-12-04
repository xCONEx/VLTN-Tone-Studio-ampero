// The pedal's global EQ (group 0x0003), as dtnprt's Ampero II web editor reads and sets it (MIT, see ../NOTICE.md). A query answers 37
// float32: [0] on/off, then the values below; a value is set by its index in that list minus one. Frequency, Q and gain ranges are the
// ones that editor offers and are not confirmed by a capture.
export const EQ = Object.freeze({ GET: 0x00030000, SWITCH: 0x00030001, VALUE: 0x00030002 });
export const EQ_VOLUME = 30;
export const EQ_BANDS = Object.freeze([
  { name: "Low Cut", on: 0, freq: 1, q: 2 },
  { name: "Low Shelf", on: 3, freq: 4, q: 5, gain: 6 },
  { name: "Band 1", on: 7, freq: 8, q: 9, gain: 10 },
  { name: "Band 2", on: 11, freq: 12, q: 13, gain: 14 },
  { name: "Band 3", on: 15, freq: 16, q: 17, gain: 18 },
  { name: "Band 4", on: 19, freq: 20, q: 21, gain: 22 },
  { name: "High Shelf", on: 23, freq: 24, q: 25, gain: 26 },
  { name: "High Cut", on: 27, freq: 28, q: 29 },
]);
export const EQ_RANGES = Object.freeze({ on: [0, 1], freq: [20, 20000], q: [0.1, 10], gain: [-15, 15], volume: [0, 100] });

/** Which kind of value sits at `index`, or null */
export function eqKind(index) {
  if (index === EQ_VOLUME) return "volume";
  for (const band of EQ_BANDS) for (const kind of ["on", "freq", "q", "gain"]) if (band[kind] === index) return kind;
  return null;
}

export function parseEq(plain) {
  if (plain.length < 4 * 32) return null;
  const v = new DataView(plain.buffer, plain.byteOffset, plain.byteLength);
  const all = Array.from({ length: Math.floor(plain.length / 4) }, (_, i) => v.getFloat32(4 * i, true));
  return { on: all[0] >= 0.5, values: all.slice(1) };
}
