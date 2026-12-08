// Which family of pedal the app is showing: Hotone Ampero or Valeton. Both stay fully working; the app picks the one that is
// plugged in at launch, and the title bar switch changes it by hand. The choice is remembered.
import { create } from "zustand";

export type PedalMode = "ampero" | "valeton";
/** The Valeton screens are kept in the code but switched off in this build: only the Hotone Ampero is offered. */
export const VALETON_ENABLED = false;
const KEY = "tonestudio.pedalMode.v1";

function stored(): PedalMode {
  if (!VALETON_ENABLED) return "ampero";
  try {
    return localStorage.getItem(KEY) === "valeton" ? "valeton" : "ampero";
  } catch {
    return "ampero";
  }
}

export const usePedalMode = create<{ mode: PedalMode; setMode(mode: PedalMode): void }>((set) => ({
  mode: stored(),
  setMode(mode) {
    if (!VALETON_ENABLED && mode === "valeton") return;
    try {
      localStorage.setItem(KEY, mode);
    } catch {
      /* not remembered */
    }
    set({ mode });
  },
}));
