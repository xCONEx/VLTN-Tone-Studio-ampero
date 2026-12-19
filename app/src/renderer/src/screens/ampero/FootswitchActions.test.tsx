// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createMockAmpero } from "@/ampero/lib/mock-device.mjs";

vi.mock("@/ampero/catalog", () => ({
  modelByCode: () => ({ n: "Test model", m: 0, c: "x", i: null, p: [{ id: 0, n: "Gain", min: 0, max: 100, step: 1, def: 0, t: 0 }] }),
  allModels: () => ({}),
  catalogSource: null,
  pictureUrl: () => null,
  formatValue: (v: number) => String(v),
  searchModels: () => [],
  modelsOfModule: () => [],
}));

/** A fresh store connected to a simulated pedal, and the panel on screen */
async function mounted() {
  vi.resetModules();
  localStorage.clear();
  const pedal = createMockAmpero({ small: 2, patch: 20, names: 20 });
  Object.defineProperty(navigator, "requestMIDIAccess", { configurable: true, value: async () => pedal.access });
  const { useAmpero } = await import("@/state/ampero");
  await useAmpero.getState().connect();
  await vi.waitFor(() => expect(useAmpero.getState().loading).toBe(false), { timeout: 4000 });
  const { FootswitchActions } = await import("./FootswitchActions");
  render(<FootswitchActions />);
  return useAmpero;
}

describe("FootswitchActions", { timeout: 20000 }, () => {
  afterEach(() => {
    cleanup();
    window.dispatchEvent(new Event("pagehide"));
  });

  it("shows without crashing, adds an action, and switches it to the pedal's footswitches", async () => {
    const store = await mounted();
    expect(screen.getByText("Footswitch actions")).toBeTruthy();
    expect(screen.getByText(/No action for this patch/)).toBeTruthy();
    fireEvent.click(screen.getByText("Add action"));
    expect(store.getState().actionRules[store.getState().current!]!.length).toBe(1);
    fireEvent.change(screen.getByLabelText("Source"), { target: { value: "pedal" } });
    const rule = store.getState().actionRules[store.getState().current!]![0]!;
    expect(rule.source).toBe("pedal");
    expect(screen.getByLabelText("Footswitch")).toBeTruthy();
    fireEvent.click(screen.getByText("Remove"));
    expect(screen.getByText(/No action for this patch/)).toBeTruthy();
  });
});
