import { describe, expect, it } from "vitest";
import { infoOf, infoText } from "./info";

describe("model info", () => {
  it("finds the text of a model by its name", () => {
    expect(infoOf("Tweed Chap")?.basedOn).toMatch(/Fender/);
    expect(infoText("Tweed Chap")).toMatch(/Tip: /);
  });
  it("has nothing for an unknown model", () => {
    expect(infoOf("No Such Model")).toBeNull();
    expect(infoText(undefined)).toBeUndefined();
  });
});
