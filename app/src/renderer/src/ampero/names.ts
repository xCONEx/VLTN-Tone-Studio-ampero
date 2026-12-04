// Names for the files loaded into the pedal. The pedal's own names of User IRs and NAM models are read when it connects; a name typed here
// comes first, and is the only way to name a Sound Clone, whose table is not known.
import { create } from "zustand";
import type { AmperoModel } from "./catalog";

const KEY = "ampero.aliases.v1";
export const ALIAS_MAX = 32;
const IR = 7;
const CLONE = 16;

function load(): Record<string, string> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, string>) : {};
  } catch {
    return {};
  }
}

interface Names {
  /** Typed on this computer */
  aliases: Record<string, string>;
  /** Read from the pedal */
  device: Record<string, string>;
  /** What to show: the pedal's names with the typed ones over them */
  all: Record<string, string>;
  fromPedal(device: Record<string, string>): void;
  rename(code: number, name: string): void;
}

export const useAliases = create<Names>((set, get) => ({
  aliases: load(),
  device: {},
  all: load(),
  fromPedal: (device) => set({ device, all: { ...device, ...get().aliases } }),
  rename(code, name) {
    const aliases = { ...get().aliases };
    const clean = name.trim().slice(0, ALIAS_MAX);
    if (clean) aliases[String(code >>> 0)] = clean;
    else delete aliases[String(code >>> 0)];
    set({ aliases, all: { ...get().device, ...aliases } });
    try {
      localStorage.setItem(KEY, JSON.stringify(aliases));
    } catch {
      /* storage full: the name lasts for this session */
    }
  },
}));

/** Slots that hold a file the user loaded: their names can be changed here. */
export const canName = (model: AmperoModel) => model.m === CLONE || (model.m === IR && /^user/i.test(model.c));

export const displayName = (code: number, model: AmperoModel | undefined, aliases: Record<string, string>) => aliases[String(code >>> 0)] ?? model?.n ?? `0x${(code >>> 0).toString(16)}`;

/** The name to show for a model, following the user's names. */
export function useModelName(code: number, model: AmperoModel | undefined): string {
  return useAliases((s) => displayName(code, model, s.all));
}
