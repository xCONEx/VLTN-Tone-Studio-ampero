import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { parsePatch } from "@/ampero/lib/protocol.mjs";
import { ChainDiagram } from "./ChainDiagram";

const stage = new Uint8Array(readFileSync(resolve(process.cwd(), "src/renderer/src/ampero/tests/fixtures/stage/patch_a57_1_midi_cc56.bin")));

describe("ChainDiagram", () => {
  it("draws both chains, the terminals and a sentence for the routing", () => {
    const html = renderToString(<ChainDiagram patch={{ ...parsePatch(stage), raw: stage }} scene={0} />);
    expect(html).toContain('aria-label="Signal chain"');
    expect(html).toContain("IN");
    expect(html).toContain("OUT");
    expect(html).toMatch(/runs through all of chain A, then all of chain B/); // this fixture is a serial patch
  });
  it("draws nothing for a patch whose bytes are unknown", () => {
    expect(renderToString(<ChainDiagram patch={parsePatch(stage)} scene={0} />)).toBe("");
  });
});
