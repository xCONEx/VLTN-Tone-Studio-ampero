// Global settings of the Ampero II Stomp. Addresses, layouts and options follow dtnprt's Ampero II web editor and ampero2-com-re (MIT
// License, Copyright (c) 2026 dtnprt), taken there from captures of Hotone's editor. See ../NOTICE.md.
//
// Every setting has an address 0xGGGG00nn. A query of 0xGGGG0000 answers one byte per setting, setting n at byte n-1 unless said
// otherwise. A setting is changed by sending its address with the value; the pedal answers nothing, so the group is read back.

const channel = (addr, name) => ({ addr, name, options: [...Array.from({ length: 16 }, (_, i) => `Channel ${i + 1}`), "Omni"] });
const onOff = (addr, name, extra = {}) => ({ addr, name, switch: true, ...extra });
const usb = ["USB Out OFF", "USB Out 1/2", "USB Out 3/4", "USB Out 5/6", "USB Out 7/8"];
const level = (addr, name, max) => ({ addr, name, range: [-61, max], unit: " dB", signed: true });
const input = ["Electric Guitar", "Acoustic Guitar", "Line"];
const noCab = ["OFF", "CAB Only", "IR Only", "CAB+IR"];
const sources = ["Normal", "USB Only", "Dry"];

export const GROUPS = Object.freeze([
  {
    id: "midi",
    title: "MIDI",
    params: [
      { addr: 0x00060001, name: "MIDI In Source", options: ["DIN Only", "USB Only", "Mixed"] },
      channel(0x00060002, "Input Channel (DIN)"),
      channel(0x00060003, "Input Channel (USB)"),
      { addr: 0x00060008, name: "Clock Source", options: ["Internal", "DIN Only", "USB Only", "External", "Mixed"] },
      onOff(0x00060006, "Clock Out (DIN)"),
      onOff(0x00060007, "Clock Out (USB)"),
      { addr: 0x00080004, name: "Bank Select Mode", options: ["Initial", "Wait"] },
    ],
  },
  {
    id: "io",
    title: "Input / Output",
    params: [
      { addr: 0x00010001, name: "Input Mode (L)", options: input },
      { addr: 0x00010002, name: "Input Mode (R)", options: input },
      { addr: 0x0001000e, name: "Output Level", options: ["Instrument", "Line"] },
      { addr: 0x00010009, name: "Bypass Mode", options: ["True Bypass", "DSP Bypass"] },
      { addr: 0x0001000f, name: "Output Source", options: sources },
      { addr: 0x00010008, name: "FX Send Source", options: sources },
      { addr: 0x00010010, name: "No Cab Mode (L)", options: noCab },
      { addr: 0x00010011, name: "No Cab Mode (R)", options: noCab },
    ],
  },
  {
    id: "usb",
    title: "USB Audio",
    params: [
      level(0x00020001, "Rec Level 1/2", 20),
      level(0x00020002, "Rec Level 3/4", 20),
      level(0x00020003, "Rec Level 5/6", 20),
      level(0x00020004, "Rec Level 7/8", 20),
      level(0x00020005, "Monitor Level", 6),
      { addr: 0x00020009, name: "Output Source", options: usb },
      { addr: 0x00020007, name: "FX Send Source", options: usb },
    ],
  },
  {
    id: "controls",
    title: "Controls",
    params: [
      // This group answers with its own layout, and the footswitch mode is written as a u32 starting at 0x33
      { addr: 0x00070005, name: "Patch Footswitch Function", options: ["Patch", "Patch/FX Slot 1", "Patch/Scene 2", "Patch/Bypass"], byte: 7, base: 0x33, size: 4 },
      onOff(0x00070006, "Global Tempo"),
      onOff(0x00080001, "Auto Cab Match"),
    ],
  },
  {
    id: "drum",
    title: "Drum / Metronome",
    params: [
      onOff(0x000a0005, "Play", { byte: 5 }),
      { addr: 0x000a0003, name: "BPM", range: [40, 300], byte: 2, size: 2 },
      { addr: 0x000a0002, name: "Volume", range: [0, 100] },
      { addr: 0x000a0004, name: "Rhythm number", range: [1, 100], byte: 4, base: -1 },
      onOff(0x000a0001, "Sync to the patch tempo"),
    ],
  },
  {
    id: "display",
    title: "Device Display",
    params: [
      { addr: 0x00080002, name: "Patch Mode", options: ["Mode 1", "Mode 2"] },
      { addr: 0x0008000d, name: "Stomp Mode", options: ["Footswitch", "Effect Chain"] },
      { addr: 0x00080006, name: "Colour", options: ["1", "2", "3", "4", "5", "6", "7"] },
      { addr: 0x00080007, name: "Display Time", options: ["Always On", "1 min", "5 min", "10 min", "20 min", "30 min", "40 min", "50 min", "60 min"] },
    ],
  },
]);

const PARAMS = new Map(GROUPS.flatMap((g) => g.params.map((p) => [p.addr, p])));
export const paramAt = (addr) => PARAMS.get(addr);
export const groupOf = (addr) => (addr & 0xffff0000) >>> 0;
/** Every group that has to be read to show all settings */
export const GROUP_READS = Object.freeze([...new Set([...PARAMS.keys()].map(groupOf))]);
export const SETTING_ADDRESSES = Object.freeze([...PARAMS.keys()]);

/** The value of a setting in its group's answer, or null when the answer does not reach it. */
export function paramValue(p, answer) {
  const at = p.byte ?? (p.addr & 0xffff) - 1;
  if (!answer || at + (p.size === 2 ? 2 : 1) > answer.length) return null;
  if (p.size === 2) return answer[at] | (answer[at + 1] << 8);
  const b = p.signed ? (answer[at] << 24) >> 24 : answer[at];
  return b - (p.base ?? 0);
}

export const limits = (p) => (p.switch ? [0, 1] : p.options ? [0, p.options.length - 1] : p.range);

/** The bytes that set a setting. Throws for a value outside what the editor offers. */
export function paramPayload(p, value) {
  const [min, max] = limits(p);
  if (!Number.isInteger(value) || value < min || value > max) throw new RangeError(`${p.name} takes ${min} to ${max}, not ${value}`);
  const raw = value + (p.base ?? 0);
  const b = new Uint8Array(p.size ?? 1);
  for (let i = 0; i < b.length; i++) b[i] = (raw >> (8 * i)) & 0xff;
  return b;
}
