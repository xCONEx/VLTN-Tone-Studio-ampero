// Zoom of the Ampero pedal board, remembered between launches. The board fits the open group to its width; 90% is the size it starts at, and the bar zooms from there.
import { create } from "zustand";

const KEY = "ampero.rigZoom.v3";
export const AMPERO_ZOOM = { min: 0.5, max: 1.6, step: 0.1, start: 0.9 } as const;

const clamp = (z: number) => Math.round(Math.min(AMPERO_ZOOM.max, Math.max(AMPERO_ZOOM.min, z)) * 100) / 100;

function load(): number {
  try {
    const v = Number(localStorage.getItem(KEY));
    return Number.isFinite(v) && v > 0 ? clamp(v) : AMPERO_ZOOM.start;
  } catch {
    return AMPERO_ZOOM.start;
  }
}

export const useAmperoZoom = create<{ zoom: number; setZoom(z: number): void }>((set) => ({
  zoom: load(),
  setZoom(z) {
    const zoom = clamp(z);
    set({ zoom });
    try {
      localStorage.setItem(KEY, String(zoom));
    } catch {
      /* not remembered */
    }
  },
}));
