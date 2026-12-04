import { describe, expect, it } from "vitest";
import { findModels, rank } from "./search";

const model = (n: string, c: string, d = "") => ({ m: 7, n, c, d, i: null, p: [] });
const list = [
  { code: 1, model: model("User IR 6", "User IR") },
  { code: 2, model: model("User IR 16", "User IR") },
  { code: 3, model: model("TWD 1x12", "Celestion IR", "Based on a vintage Fender Tweed cabinet") },
];

describe("model search", () => {
  it("takes a number as a whole number", () => {
    expect(findModels(list, "ir 6", {}).map((f) => f.code)).toEqual([1]);
  });
  it("finds the user's own name, without accents", () => {
    expect(findModels(list, "violao", { "2": "Violão Taylor" }).map((f) => f.code)).toEqual([2]);
  });
  it("finds the gear a model is made after, ranked after names", () => {
    expect(findModels(list, "fender", {}).map((f) => f.code)).toEqual([3]);
    expect(rank("fender", "Fender Deluxe", "", "")).toBe(0);
    expect(rank("fender", "TWD", "", "Fender")).toBe(2);
  });
});
