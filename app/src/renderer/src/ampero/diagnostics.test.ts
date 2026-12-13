import { describe, expect, it } from "vitest";
import { diagnosticsText } from "./diagnostics";

describe("copy diagnostics", () => {
  it("writes the connection and the checks", () => {
    const text = diagnosticsText({ app: "1.0.0", system: "darwin", status: "error", error: "No answer", port: "", ports: [], firmware: "", slots: 0, checks: [{ name: "Ampero port", ok: false, detail: "No Ampero port" }] });
    expect(text).toContain("Connection: error — No answer");
    expect(text).toContain("MIDI outputs: none");
    expect(text).toContain("NO  Ampero port: No Ampero port");
  });
});
