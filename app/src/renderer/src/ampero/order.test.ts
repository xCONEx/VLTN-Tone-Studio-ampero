import { describe, expect, it } from "vitest";
import { CMD, cmdOf, encode, lzo1xDecompress } from "./lib/protocol.mjs";

describe("chain order", () => {
  it("builds the message the editor sends", () => {
    const order = [0, 3, 1, 2, 4, 6, 7, 8, 5, 9, 10, 11];
    const msg = encode.order(order);
    expect(cmdOf(msg)).toBe(CMD.ORDER);
    expect([...lzo1xDecompress(msg.subarray(8))]).toEqual(order);
  });

  it("refuses an order that does not name every slot once", () => {
    expect(() => encode.order([0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10])).toThrow();
    expect(() => encode.order([0, 1, 2])).toThrow();
  });
});
