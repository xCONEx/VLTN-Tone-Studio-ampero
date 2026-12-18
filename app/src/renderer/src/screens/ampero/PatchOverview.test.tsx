import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { parsePatch } from "@/ampero/lib/protocol.mjs";
import { PatchOverview } from "./PatchOverview";

const stage = new Uint8Array(readFileSync(resolve(process.cwd(), "src/renderer/src/ampero/tests/fixtures/stage/patch_a57_1_midi_cc56.bin")));

describe("PatchOverview", () => {
  it("draws a column for each of the five scenes of a Stage patch and its footswitches", () => {
    const html = renderToString(<PatchOverview patch={{ ...parsePatch(stage), raw: stage }} scene={0} />);
    expect(html).toContain("Blocks by scene");
    expect(html).toContain("Scene 5");
    expect(html).toContain("Footswitches");
    expect(html).toContain("None set."); // this patch has every footswitch off
  });
});
