// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { createMockAmpero } from "./lib/mock-device.mjs";
import { AmperoSession } from "./lib/session.mjs";

describe("Ampero session with MIDI clock on", () => {
  it("does not wait for a quiet line while the pedal sends its clock", { timeout: 20000 }, async () => {
    const pedal = createMockAmpero({ small: 2, patch: 20, names: 20 });
    const s = new AmperoSession(pedal.input, pedal.output);
    const clock = setInterval(() => pedal.input.onmidimessage?.({ data: Uint8Array.of(0xf8) } as MIDIMessageEvent), 10);
    try {
      const t = performance.now();
      await s.firmware();
      await s.names();
      await s.globals();
      // Each of these waits up to 2 s for a quiet line when the clock counts as traffic
      expect(performance.now() - t).toBeLessThan(2500);
    } finally {
      clearInterval(clock);
      s.close();
    }
  });
});
