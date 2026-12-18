import { describe, expect, it } from "vitest";
import { paramHelp } from "./param-help";

describe("paramHelp", () => {
  it("knows the common knobs whatever the case", () => {
    expect(paramHelp("Gain")).toMatch(/driven/);
    expect(paramHelp(" hi cut ")).toMatch(/fizz/);
  });
  it("has nothing for a knob it does not know", () => {
    expect(paramHelp("Zzz")).toBeUndefined();
    expect(paramHelp(undefined)).toBeUndefined();
  });
});
