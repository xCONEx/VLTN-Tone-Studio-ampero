import { describe, expect, it } from "vitest";
import { createMockAmpero } from "./lib/mock-device.mjs";
import { AmperoSession } from "./lib/session.mjs";
import { presetOfDump, presetProblem } from "./lib/files.mjs";
import { parsePatch } from "./lib/protocol.mjs";
import { footswitches } from "./lib/patch.mjs";
import { planTone, RECIPES, type ToneModel } from "./tones";

// One made-up model for every name the recipes use, so the test does not need Hotone's catalog
const models: Record<string, ToneModel> = {};
RECIPES.flatMap((r) => r.blocks).forEach((b, i) => {
  models[String((b.module << 24) + i)] = { m: b.module, n: b.model, p: [0, 1, 2, 3, 4, 5, 6].map((id) => ({ id, def: 50 })) };
});

const asDump = (preset: Uint8Array) => {
  const dump = new Uint8Array(5072);
  dump.set(preset, 4);
  return dump;
};

describe("tone creator", () => {
  it("builds every recipe into an empty preset, with scene 1 in the bytes", async () => {
    const pedal = createMockAmpero({ small: 1, patch: 2, names: 2 });
    Object.defineProperty(globalThis.navigator, "requestMIDIAccess", { configurable: true, value: async () => pedal.access });
    const session = await AmperoSession.connect();
    const empty = presetOfDump((await session.patch(20)).raw!);
    session.close();
    for (const recipe of RECIPES) {
      expect(recipe.name.length).toBeLessThanOrEqual(16);
      const plan = planTone(recipe, empty, models);
      expect(presetProblem(plan.preset)).toBeNull();
      const p = parsePatch(asDump(plan.preset));
      expect(p.name).toBe(recipe.name);
      expect(p.sceneNames).toEqual(["CLEAN", "DRIVE", "SOLO"]);
      expect(p.volumes).toEqual([recipe.volumes[0], recipe.volumes[0], recipe.volumes[0]]);
      expect(p.order.map((s) => p.modules[s]).filter((m) => m !== 255)).toEqual(recipe.blocks.map((b) => b.module));
      expect(footswitches(plan.preset).map((f) => f.code)).toEqual([27, 28, 29]);
      for (const k of plan.scenes[0]!.params) expect(p.params[0]![k.slot]![k.id]).toBeCloseTo(k.value, 3);
      expect(plan.scenes[2]!.volume).toBe(recipe.volumes[2]);
    }
  });

  it("refuses a recipe whose model is not known", () => {
    expect(() => planTone(RECIPES[0]!, new Uint8Array(5068), {})).toThrow();
  });
});
