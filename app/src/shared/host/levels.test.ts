import { describe, expect, it } from "vitest";
import { parseLevelsLine } from "./levels";

describe("level helper output", () => {
  it("reads the helper's lines and refuses anything else", () => {
    expect(parseLevelsLine("ready Ampero II Stomp Audio 8 44100")).toEqual({ kind: "ready", input: { name: "Ampero II Stomp Audio", channels: 8, rate: 44100 } });
    expect(parseLevelsLine("L 0.73200 0 0.1")).toEqual({ kind: "levels", peaks: [0.732, 0, 0.1] });
    expect(parseLevelsLine("error no audio input named Ampero")).toEqual({ kind: "error", text: "no audio input named Ampero" });
    expect(parseLevelsLine("L 0.5 nope")).toBeNull();
    expect(parseLevelsLine("hello")).toBeNull();
  });
});
