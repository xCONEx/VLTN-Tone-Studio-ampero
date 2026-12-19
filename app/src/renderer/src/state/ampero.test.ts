// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { decodePrst, encodePrst, presetMidi, presetOfDump, withPresetMidi } from "@/ampero/lib/files.mjs";
import { createMockAmpero } from "@/ampero/lib/mock-device.mjs";
import { refsOf, relink } from "@/ampero/pack";
import { RECIPES } from "@/ampero/tones";
import { footswitches, setFootswitch } from "@/ampero/lib/patch.mjs";
import { sections } from "@/ampero/lib/stage.mjs";
import { frames, inner } from "@/ampero/lib/protocol.mjs";

vi.mock("@/ampero/catalog", () => ({
  modelByCode: () => ({ p: [{ id: 0, min: 0, max: 100, step: 0.1 }] }),
  // A made-up model for every name the recipes use
  allModels: () => Object.fromEntries(RECIPES.flatMap((r) => r.blocks).map((b, i) => [String((b.module << 24) + i), { m: b.module, n: b.model, p: [0, 1, 2, 3, 4, 5, 6].map((id) => ({ id, def: 50 })) }])),
}));

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A fresh store connected to a fresh simulated pedal. */
async function connected() {
  vi.resetModules();
  localStorage.clear();
  const pedal = createMockAmpero({ small: 2, patch: 20, names: 20 });
  Object.defineProperty(navigator, "requestMIDIAccess", { configurable: true, value: async () => pedal.access });
  const { useAmpero } = await import("./ampero");
  await useAmpero.getState().connect();
  expect(useAmpero.getState().status).toBe("ready");
  return { pedal, store: useAmpero };
}

/** A short MIDI message arriving from the (simulated) pedal */
const midi = (pedal: ReturnType<typeof createMockAmpero>, ...bytes: number[]) => (pedal.input.onmidimessage as unknown as (e: { data: Uint8Array }) => void)({ data: Uint8Array.from(bytes) });

const settled = (store: Awaited<ReturnType<typeof connected>>["store"]) => vi.waitFor(() => expect(store.getState().loading).toBe(false), { timeout: 4000 });
const knob = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset).getFloat32(249, true);

/** Unplug the pedal at the moment the app sends its next SysEx request. */
function unplugOnNextRequest(pedal: ReturnType<typeof createMockAmpero>) {
  const send = pedal.output.send.bind(pedal.output);
  let armed = true;
  pedal.output.send = (data: Iterable<number>) => {
    const bytes = Uint8Array.from(data);
    if (armed && bytes[0] === 0xf0) {
      armed = false;
      pedal.unplug();
      return;
    }
    send(bytes);
  };
}

describe("Ampero store", { timeout: 20000 }, () => {
  afterEach(() => window.dispatchEvent(new Event("pagehide")));

  it("saves the last knob value when Save follows the knob at once", async () => {
    const { pedal, store } = await connected();
    store.getState().setParam(0, 0, 2);
    store.getState().setParam(0, 0, 7);
    await store.getState().save();
    expect(store.getState().error).toBeNull();
    expect(knob(pedal.state.saved.get(0)!)).toBe(7);
  });

  it("undoes and redoes knob edits on the pedal, a drag counting as one step", async () => {
    const { pedal, store } = await connected();
    const start = store.getState().patch!.params[0]![0]![0]!;
    store.getState().setParam(0, 0, 20);
    store.getState().setParam(0, 0, 30);
    store.getState().setParam(0, 0, 40);
    expect(store.getState().canUndo).toBe(true);
    await store.getState().undo();
    expect(store.getState().canUndo).toBe(false);
    expect(store.getState().canRedo).toBe(true);
    expect(store.getState().patch!.params[0]![0]![0]).toBeCloseTo(start, 3);
    expect(store.getState().edited).toBe(false);
    await vi.waitFor(() => expect(knob(pedal.state.edit)).toBeCloseTo(start, 3), { timeout: 4000 });
    await store.getState().redo();
    expect(store.getState().patch!.params[0]![0]![0]).toBeCloseTo(40, 3);
    await vi.waitFor(() => expect(knob(pedal.state.edit)).toBeCloseTo(40, 3), { timeout: 4000 });
  });

  it("moves a knob by a step on each press of a controller, stops at the limit, and goes back", async () => {
    const { pedal, store } = await connected();
    const st = store.getState();
    const sid = st.patch!.order[0]!;
    const start = st.patch!.params[0]![sid]![0]!;
    st.setActionRules(st.current!, [
      { id: "up", cc: 20, gesture: "single", scenes: [], steps: [{ position: 0, paramId: 0, op: "add", amount: 40 }] },
      { id: "back", cc: 21, gesture: "single", scenes: [], steps: [{ position: 0, paramId: 0, op: "restore", amount: 0 }] },
    ]);
    const press = (cc: number) => {
      midi(pedal, 0xb0, cc, 127);
      midi(pedal, 0xb0, cc, 0);
    };
    const knobNow = () => store.getState().patch!.params[0]![sid]![0]!;
    press(20);
    expect(knobNow()).toBeCloseTo(Math.min(100, start + 40), 3);
    press(20);
    press(20);
    expect(knobNow()).toBe(100);
    expect(store.getState().lastMidi).toMatch(/Control Change 20/);
    press(21);
    expect(knobNow()).toBeCloseTo(start, 3);
  });

  it("runs an action when the pedal announces a footswitch's block changed, and a double press waits for the second", async () => {
    const { pedal, store } = await connected();
    const st = store.getState();
    const patch = st.patch!;
    // Footswitch 1 is set to switch the block at position 0
    const raw = Uint8Array.from(patch.raw!);
    const sec = sections(raw);
    raw[sec.get(3)![0]] = 12;
    raw[sec.get(8)![0] + 3 + 0] = 1;
    store.setState({ patch: { ...patch, raw } });
    const sid = patch.order[0]!;
    const knob = () => store.getState().patch!.params[0]![sid]![0]!;
    const start = knob();
    st.setPedalTriggers(true);
    st.setActionRules(st.current!, [{ id: "p", source: "pedal", fs: 0, cc: 0, gesture: "single", scenes: [], steps: [{ position: 0, paramId: 0, op: "add", amount: 5 }] }]);
    // Let the app's own writes settle, then the pedal announces the block turned off
    await wait(700);
    const was = store.getState().patch!.onoff[0]!;
    const announce = (states: number[]) => {
      const plain = Uint8Array.from([0, ...states, 0, 0, 0]);
      for (const f of frames(inner(0x01090004, plain), 0x12)) (pedal.input.onmidimessage as unknown as (e: { data: Uint8Array }) => void)({ data: f });
    };
    announce(was.map((v, i) => (i === sid ? 1 - v : v)));
    expect(knob()).toBeCloseTo(Math.min(100, start + 5), 3);
    expect(store.getState().lastPedal).toMatch(/footswitch 1 stepped on/);
  });

  it("sends the editor's greeting once when listening to the pedal's footswitches is turned on", async () => {
    const { pedal, store } = await connected();
    const sent: number[][] = [];
    const send = pedal.output.send.bind(pedal.output);
    pedal.output.send = (data: Iterable<number>) => {
      const bytes = Array.from(data);
      if (bytes[3] === 0x4d && bytes[7] === 0x0d) sent.push(bytes);
      send(bytes);
    };
    store.getState().setPedalTriggers(true);
    store.getState().setPedalTriggers(true);
    await wait(1400);
    expect(sent.length).toBe(1);
    expect(sent[0]![0]).toBe(0xf0);
    store.getState().setPedalTriggers(false);
  });

  it("learns the controller number of the next press", async () => {
    const { pedal, store } = await connected();
    store.getState().startLearn();
    midi(pedal, 0xb0, 33, 127);
    expect(store.getState().learning).toBe(false);
    expect(store.getState().learnedCc).toBe(33);
  });

  it("forgets the undo history after a Save", async () => {
    const { store } = await connected();
    store.getState().setParam(0, 0, 12);
    expect(store.getState().canUndo).toBe(true);
    await store.getState().save();
    expect(store.getState().canUndo).toBe(false);
  });

  it("verifies a Save of a knob with decimals", async () => {
    const { store } = await connected();
    store.getState().setParam(0, 0, 3.3);
    await store.getState().save();
    expect(store.getState().error).toBeNull();
    expect(store.getState().edited).toBe(false);
  });

  it("discards on the pedal too, which does not reload the patch it is already on", async () => {
    const { pedal, store } = await connected();
    const before = [...store.getState().patch!.order];
    store.getState().setOrder([before[1]!, before[0]!, ...before.slice(2)]);
    await vi.waitFor(() => expect(pedal.state.edit[169]).toBe(before[1]), { timeout: 4000 });
    await store.getState().discard();
    await settled(store);
    expect(store.getState().patch!.order).toEqual(before);
    expect(pedal.state.edit[169]).toBe(before[0]);
  });

  it("creates a tone with three different scenes in an empty slot", async () => {
    const { pedal, store } = await connected();
    const slot = store.getState().names.findIndex((n) => n.trim() === "Empty");
    expect(await store.getState().createTone(RECIPES[0]!, slot)).toBe(true);
    await settled(store);
    expect(store.getState().notice?.ok).toBe(true);
    expect(store.getState().current).toBe(slot);
    const patch = store.getState().patch!;
    expect(patch.name).toBe(RECIPES[0]!.name);
    expect(patch.volumes).toEqual([...RECIPES[0]!.volumes]);
    expect(pedal.state.saved.has(slot)).toBe(true);
    expect(await store.getState().createTone(RECIPES[1]!, slot)).toBe(false);
  });

  it("reads only the last of several quick patch changes", async () => {
    const { pedal, store } = await connected();
    pedal.state.log.length = 0;
    for (let i = 0; i < 3; i++) {
      await store.getState().step(1);
      await wait(60);
    }
    await settled(store);
    expect(pedal.state.log).toEqual(["PC 1", "PC 2", "PC 3", "READ 3"]);
    expect(store.getState().patch?.name).toBe(store.getState().names[3]);
  });

  it("ignores edits until the selected patch has been read", async () => {
    const { pedal, store } = await connected();
    await store.getState().step(1);
    expect(store.getState().loading).toBe(true);
    pedal.state.log.length = 0;
    store.getState().setParam(0, 0, 9);
    await settled(store);
    expect(pedal.state.log).not.toContain("PARAM");
  });

  it("shows a patch read before as soon as it is chosen again", async () => {
    const { store } = await connected();
    await store.getState().step(1);
    await settled(store);
    await store.getState().step(-1);
    expect(store.getState().patch?.name).toBe(store.getState().names[0]);
    await settled(store);
  });

  it("still knows about unsaved edits after the cable comes back", async () => {
    const { pedal, store } = await connected();
    store.getState().setParam(0, 0, 9);
    await wait(150);
    pedal.unplug();
    pedal.replug();
    await store.getState().connect();
    expect(store.getState().edited).toBe(true);
  });

  it("goes on reading after the cable was pulled in the middle of a request", async () => {
    const { pedal, store } = await connected();
    unplugOnNextRequest(pedal);
    await vi.waitFor(() => expect(store.getState().status).toBe("error"), { timeout: 4000 });
    pedal.replug();
    await store.getState().connect();
    pedal.state.log.length = 0;
    await vi.waitFor(() => expect(pedal.state.log).toContain("READ 0"), { timeout: 4000 });
  });

  it("leaves a scan unstuck when the cable is pulled during it", async () => {
    const { pedal, store } = await connected();
    store.setState({ summaries: {} });
    unplugOnNextRequest(pedal);
    await store.getState().scanAll();
    expect(store.getState().scanning).toBe(false);
  });

  it("takes no patch change during a scan, and a scan can be stopped", async () => {
    const { pedal, store } = await connected();
    store.setState({ summaries: {} });
    const scan = store.getState().scanAll();
    await wait(50);
    await store.getState().select(5);
    store.getState().cancelScan();
    await scan;
    await settled(store);
    expect(pedal.state.log).not.toContain("PC 5");
    expect(store.getState().current).toBe(0);
    expect(pedal.state.current).toBe(0);
  });

  const nameIn = (bytes: Uint8Array) => new TextDecoder().decode(bytes.subarray(34, 50)).replace(/\0.*$/, "");

  it("renames a patch and reads the name back", async () => {
    const { pedal, store } = await connected();
    await store.getState().organize({ kind: "rename", slot: 2, name: "Sunday" });
    expect(store.getState().notice?.ok).toBe(true);
    expect(nameIn(pedal.state.saved.get(2)!)).toBe("Sunday");
    expect(store.getState().names[2].trim()).toBe("Sunday");
  });

  it("moves a patch to an empty slot and frees the old one, keeping copies", async () => {
    const { pedal, store } = await connected();
    await store.getState().organize({ kind: "move", from: 1, to: 20 });
    expect(store.getState().notice?.ok).toBe(true);
    expect(store.getState().names[20].trim()).toBe("Ambient Swell");
    expect(store.getState().names[1].trim()).toBe("Empty");
    expect(store.getState().backups.map((b) => b.slot).sort()).toEqual([1, 20]);
    expect(pedal.state.current).toBe(0);
  });

  it("swaps two patches and leaves no extra copy", async () => {
    const { store } = await connected();
    await store.getState().organize({ kind: "swap", a: 0, b: 3 });
    expect(store.getState().notice?.ok).toBe(true);
    const names = store.getState().names.map((n) => n.trim());
    expect([names[0], names[3]]).toEqual(["Lead", "Clean Worship"]);
    expect(names.filter((n) => n !== "Empty")).toHaveLength(8);
    await settled(store);
    expect(store.getState().current).toBe(3);
  });

  it("writes nothing when a copy would go over a used slot, or with unsaved edits", async () => {
    const { pedal, store } = await connected();
    await store.getState().organize({ kind: "copy", from: 1, to: 2 });
    expect(store.getState().notice?.ok).toBe(false);
    store.getState().setParam(0, 0, 9);
    await store.getState().organize({ kind: "copy", from: 1, to: 20 });
    expect(store.getState().notice?.ok).toBe(false);
    expect(pedal.state.saved.size).toBe(0);
  });

  it("stops and says so when the pedal does not store what was saved", async () => {
    const { pedal, store } = await connected();
    const send = pedal.output.send.bind(pedal.output);
    pedal.output.send = (data: Iterable<number>) => {
      const before = pedal.state.saved.size;
      send(data);
      if (pedal.state.saved.size > before) pedal.state.saved.clear();
    };
    await store.getState().organize({ kind: "move", from: 1, to: 20 });
    expect(store.getState().notice?.ok).toBe(false);
    expect(store.getState().names[1].trim()).toBe("Ambient Swell");
  });

  const slotCode = (store: Awaited<ReturnType<typeof connected>>["store"]) => store.getState().patch!.codes[1];

  it("shows a chosen model at once and sends only the latest of quick clicks", async () => {
    const { pedal, store } = await connected();
    const send = vi.spyOn(pedal.output, "send");
    void store.getState().setModel(1, 0x3000001);
    expect(slotCode(store)).toBe(0x3000001);
    void store.getState().setModel(1, 0x3000002);
    void store.getState().setModel(1, 0x3000003);
    await vi.waitFor(() => expect(store.getState().swapping).toBe(false), { timeout: 4000 });
    expect(slotCode(store)).toBe(0x3000003);
    expect(new DataView(pedal.state.edit.buffer).getUint32(197, true)).toBe(0x3000003);
    expect(send.mock.calls.length).toBeLessThan(8);
  });

  it("never puts a chosen model on the patch selected right after", async () => {
    const { pedal, store } = await connected();
    store.setState({ edited: false });
    void store.getState().setModel(1, 0x3000001);
    store.setState({ edited: false });
    await store.getState().select(2);
    await settled(store);
    await wait(600);
    expect(pedal.state.current).toBe(2);
    expect(new DataView(pedal.state.edit.buffer).getUint32(197, true)).toBe(0x3000000);
  });

  it("reads the names of the loaded IRs and NAM models from the pedal", async () => {
    await connected();
    const { useAliases } = await import("@/ampero/names");
    await vi.waitFor(() => expect(useAliases.getState().all[0x0a100005]).toBe("York 2x12 V30"), { timeout: 4000 });
    expect(useAliases.getState().all[0x10000000]).toBe("JTM50 Normal");
    useAliases.getState().rename(0x0a100005, "Mine");
    expect(useAliases.getState().all[0x0a100005]).toBe("Mine");
  });

  it("edits nothing while the pedal is in Scene 4 or 5", async () => {
    const { pedal, store } = await connected();
    pedal.state.scene = 3;
    await vi.waitFor(() => expect(store.getState().sceneLocked).toBe(true), { timeout: 5000 });
    pedal.state.log.length = 0;
    store.getState().setParam(0, 0, 9);
    void store.getState().setModel(1, 0x3000001);
    await wait(200);
    expect(pedal.state.log).not.toContain("PARAM");
    expect(store.getState().swapping).toBe(false);
    store.getState().setScene(0);
    expect(store.getState().sceneLocked).toBe(false);
  });

  it("imports an exported preset into another slot, keeping what was there, and reads it back", async () => {
    const { pedal, store } = await connected();
    const dump = (await store.getState().readSlot(2))!;
    const preset = presetOfDump(dump);
    expect(await store.getState().importPreset(20, decodePrst(encodePrst(preset)))).toBe(true);
    expect(store.getState().names[20].trim()).toBe(store.getState().names[2].trim());
    expect(pedal.state.saved.get(20)!.subarray(4)).toEqual(preset);
    expect(store.getState().backups[0].slot).toBe(20);
    await settled(store);
    expect(store.getState().current).toBe(0);
  });

  it("sends an impulse response to a free slot only", async () => {
    const { store } = await connected();
    const upload = { kind: "ir" as const, name: "My cab", data: new Int32Array(2048), note: "" };
    expect(await store.getState().upload(upload, 5, "My cab")).toBe(false);
    expect(store.getState().notice?.text).toContain("York");
    expect(await store.getState().upload(upload, 7, "My cab")).toBe(true);
    const { useAliases } = await import("@/ampero/names");
    expect(useAliases.getState().device[0x0a100007]).toBe("My cab");
  });

  it("sends a NAM model to a free slot", async () => {
    const { store } = await connected();
    expect(await store.getState().upload({ kind: "nam", name: "Amp", data: Uint8Array.from({ length: 7000 }, (_, i) => (i * 7) & 255), note: "" }, 3, "Amp")).toBe(true);
  });

  it("writes nothing when the pedal does not list its files", async () => {
    const { pedal, store } = await connected();
    const send = pedal.output.send.bind(pedal.output);
    let writes = 0;
    pedal.output.send = (data: Iterable<number>) => {
      const b = Uint8Array.from(data);
      // The User IR table query (command 0x04000003, sent as nibbles after the header) goes unanswered
      if (b[0] === 0xf0 && b[8] === 0x11 && b.subarray(13, 21).join() === "0,3,0,0,0,0,0,4") return;
      if (b[0] === 0xf0 && b[8] === 0x12) writes++;
      send(b);
    };
    expect(await store.getState().upload({ kind: "ir", name: "x", data: new Int32Array(2048), note: "" }, 7, "x")).toBe(false);
    expect(writes).toBe(0);
  });

  it("reads the global settings and changes one, read back", async () => {
    const { pedal, store } = await connected();
    await store.getState().loadGlobals();
    expect(store.getState().globals?.[0x00060000]).toBeDefined();
    await store.getState().setGlobal(0x00060003, 16);
    expect(store.getState().globalsError).toBeNull();
    expect(pedal.state.settings[0x00060000][2]).toBe(16);
    expect(store.getState().globals![0x00060000][2]).toBe(16);
  });

  it("says so when the pedal does not keep a setting, and sends nothing out of range", async () => {
    const { pedal, store } = await connected();
    await store.getState().loadGlobals();
    pedal.state.log.length = 0;
    await store.getState().setGlobal(0x00060003, 40);
    expect(store.getState().globalsError).toContain("takes");
    expect(pedal.state.log.filter((l) => l.startsWith("SET"))).toEqual([]);
  });

  it("writes a patch's MIDI messages into its slot", async () => {
    const { pedal, store } = await connected();
    const preset = presetOfDump(store.getState().patch!.raw!);
    const rows = presetMidi(preset);
    rows[9] = { channel: 2, command: 128, value: 7 };
    expect(await store.getState().importPreset(0, withPresetMidi(preset, rows))).toBe(true);
    expect(presetMidi(presetOfDump(pedal.state.saved.get(0)!))[9]).toEqual(rows[9]);
    expect(presetMidi(presetOfDump(store.getState().patch!.raw!))[9]).toEqual(rows[9]);
  });

  it("sets the patch volume live, saves the latest value and verifies it", async () => {
    const { pedal, store } = await connected();
    expect(store.getState().patch!.volumes[0]).toBe(100);
    store.getState().setVolume(80);
    store.getState().setVolume(63);
    expect(store.getState().edited).toBe(true);
    await store.getState().save();
    expect(store.getState().error).toBeNull();
    expect(new DataView(pedal.state.saved.get(0)!.buffer).getUint16(3885, true)).toBe(63);
  });

  it("installs a pack: sends its file to a free slot and points only the new preset at it", async () => {
    const { pedal, store } = await connected();
    const original = presetOfDump((await store.getState().readSlot(1))!).slice();
    expect(refsOf(original)).toContain(0x0a100005);
    const preset = relink(original, new Map([[0x0a100005, 0x0a100009]]));
    const upload = { kind: "ir" as const, name: "Pack cab", data: new Int32Array(2048), note: "" };
    expect(await store.getState().installPack([{ slot: 30, preset }], [{ upload, slot: 9, name: "Pack cab" }])).toBe(true);
    expect(refsOf(presetOfDump(pedal.state.saved.get(30)!))).toContain(0x0a100009);
    expect(pedal.state.saved.has(1)).toBe(false);
    const { useAliases } = await import("@/ampero/names");
    expect(useAliases.getState().device[0x0a100009]).toBe("Pack cab");
  });

  it("installs nothing over a used slot", async () => {
    const { pedal, store } = await connected();
    const preset = presetOfDump(store.getState().patch!.raw!).slice();
    expect(await store.getState().installPack([{ slot: 2, preset }], [])).toBe(false);
    expect(pedal.state.saved.size).toBe(0);
  });

  it("reads the global EQ, changes a value and reads it back, refusing one out of range", async () => {
    const { store } = await connected();
    await store.getState().loadEq();
    await store.getState().setEq(10, -3.5);
    expect(store.getState().globalsError).toBeNull();
    expect(store.getState().eq!.values[10]).toBe(-3.5);
    await store.getState().setEq(-1, 1);
    expect(store.getState().eq!.on).toBe(true);
    await store.getState().setEq(10, 40);
    expect(store.getState().globalsError).toContain("is -15 to 15");
  });

  it("finds the patches using a file and points them all at another slot", async () => {
    const { pedal, store } = await connected();
    const hits = await store.getState().findRef(0x0a100005);
    expect(hits!.map((h) => h.slot)).toEqual([1]);
    expect(pedal.state.saved.size).toBe(0);
    const file = { kind: "ir" as const, name: "Moved cab", data: new Int32Array(2048), note: "" };
    expect(await store.getState().replaceRef(0x0a100005, 0x0a100014, hits!, file)).toBe(true);
    expect(refsOf(presetOfDump(pedal.state.saved.get(1)!))).toContain(0x0a100014);
    expect(store.getState().backups[0].slot).toBe(1);
  });

  it("relinks nothing over a patch that changed since it was read", async () => {
    const { pedal, store } = await connected();
    const hits = (await store.getState().findRef(0x0a100005))!;
    hits[0].preset[40] ^= 1;
    expect(await store.getState().replaceRef(0x0a100005, 0x0a100005 + 1, hits, null)).toBe(false);
    expect(pedal.state.saved.size).toBe(0);
  });

  it("writes patch settings into the slot", async () => {
    const { pedal, store } = await connected();
    const preset = presetOfDump(store.getState().patch!.raw!);
    const made = setFootswitch(preset, 0, 27);
    expect(await store.getState().importPreset(0, made)).toBe(true);
    expect(footswitches(presetOfDump(pedal.state.saved.get(0)!))[0].code).toBe(27);
  });
});
