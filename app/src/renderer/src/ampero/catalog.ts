// The Ampero II model catalog: names, pictures and knobs by model code. It is made on this computer from Hotone's own editor
// (scripts/ampero-catalog-from-editor.mjs) and is never committed, so a build without it still runs and shows model codes.

import { findModels, type Found } from "./search";

export interface AmperoKnob {
  n: string;
  id: number;
  min: number;
  max: number;
  step: number;
  def: number;
  /** 0 knob, 2 list of options, 3 switch */
  t: number;
}

export interface AmperoModel {
  /** Module index (DYN 0 ... CLONE 16) */
  m: number;
  n: string;
  c: string;
  /** The editor's "based on" line: the real gear the model is made after, when it names one */
  d?: string;
  /** Picture path under /ampero-icons/, or null */
  i: string | null;
  p: AmperoKnob[];
}

interface Catalog {
  source: string;
  modules: string[];
  byCode: Record<string, AmperoModel>;
}

const found = import.meta.glob<Catalog>("./data/catalog.generated.json", { eager: true, import: "default" });
const catalog: Catalog | null = Object.values(found)[0] ?? null;

export const catalogSource = catalog?.source ?? null;

/** The model with this code (the pedal reports codes as unsigned 32-bit numbers), or undefined without a catalog. */
export function modelByCode(code: number): AmperoModel | undefined {
  return catalog?.byCode[String(code >>> 0)];
}

export function pictureUrl(model: AmperoModel | undefined): string | null {
  return model?.i ? `/ampero-icons/${model.i}` : null;
}

/** Display text of a knob value at the knob's own step. */
export function formatValue(value: number, step: number): string {
  const decimals = step >= 1 ? 0 : Math.min(3, Math.ceil(-Math.log10(step)));
  return value.toFixed(decimals);
}

/** Every model by code, for building a patch from a recipe */
export const allModels = (): Record<string, AmperoModel> => catalog?.byCode ?? {};

/** Every model of one module, in code order, for the model picker. */
export function modelsOfModule(module: number): { code: number; model: AmperoModel }[] {
  if (!catalog) return [];
  return Object.entries(catalog.byCode)
    .filter(([, m]) => m.m === module)
    .map(([code, model]) => ({ code: Number(code), model }))
    .sort((a, b) => a.code - b.code);
}

/** Every model, best matches of `query` first: by name, the user's own name, kind, module or the gear it is made after. */
export function searchModels(query: string, aliases: Record<string, string> = {}, limit = 24): Found[] {
  if (!catalog || !query.trim()) return [];
  const all = Object.entries(catalog.byCode).map(([code, model]) => ({ code: Number(code), model }));
  return findModels(all, query, aliases, ({ model }) => catalog.modules[model.m] ?? "").slice(0, limit);
}
