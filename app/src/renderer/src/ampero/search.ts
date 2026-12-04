// Finding a model by what the user remembers of it: their own name, the model's name or number, its kind, or the gear it is made after.
// Accents and capitals do not count, every typed word must be found, and matches in the name come first.
import type { AmperoModel } from "./catalog";

export interface Found {
  code: number;
  model: AmperoModel;
}

export const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Lower is better; null when a word is nowhere. A number must match a whole number, so "ir 6" is not "User IR 16". */
export function rank(query: string, name: string, alias: string, rest: string): number | null {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return 0;
  const names = `${fold(alias)} ${fold(name)}`.trim();
  const all = `${names} ${fold(rest)}`;
  const has = (hay: string, w: string) => (/^\d+$/.test(w) ? new RegExp(`(^|\\D)${w}(\\D|$)`).test(hay) : hay.includes(w));
  if (!words.every((w) => has(all, w))) return null;
  const q = words.join(" ");
  if (fold(alias).startsWith(q) || fold(name).startsWith(q)) return 0;
  if (words.every((w) => has(names, w))) return 1;
  return 2;
}

export function findModels(list: readonly Found[], query: string, aliases: Record<string, string>, extra: (f: Found) => string = () => ""): Found[] {
  if (!query.trim()) return [...list];
  return list
    .map((f) => ({ f, r: rank(query, f.model.n, aliases[String(f.code >>> 0)] ?? "", `${f.model.c} ${f.model.d ?? ""} ${extra(f)}`) }))
    .filter((x): x is { f: Found; r: number } => x.r !== null)
    .sort((a, b) => a.r - b.r || a.f.code - b.f.code)
    .map((x) => x.f);
}
