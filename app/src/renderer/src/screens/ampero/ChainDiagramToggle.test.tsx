// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { parsePatch } from "@/ampero/lib/protocol.mjs";
import { ChainDiagram } from "./ChainDiagram";

const stage = new Uint8Array(readFileSync(resolve(process.cwd(), "src/renderer/src/ampero/tests/fixtures/stage/patch_a57_1_midi_cc56.bin")));
const patch = { ...parsePatch(stage), raw: stage };

describe("ChainDiagram open and close", () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it("closes to a slim bar with the routing sentence and opens again, remembering the choice", () => {
    localStorage.clear();
    const { unmount } = render(<ChainDiagram patch={patch} scene={0} />);
    expect(screen.getByRole("group", { name: "Signal chain" })).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Hide the chains"));
    expect(screen.queryByRole("group", { name: "Signal chain" })).toBeNull();
    expect(screen.getByText(/runs through all of chain A/)).toBeTruthy();
    unmount();
    render(<ChainDiagram patch={patch} scene={0} />);
    expect(screen.queryByRole("group", { name: "Signal chain" })).toBeNull();
    fireEvent.click(screen.getByLabelText("Show the chains"));
    expect(screen.getByRole("group", { name: "Signal chain" })).toBeTruthy();
  });
});
