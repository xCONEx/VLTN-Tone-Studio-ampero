// What a model sounds like and how to use it: texts written by geppo1988/hompero-studio for its effect list (MIT, see info/NOTICE.md).
// Looked up by the model's name in the Hotone editor's list; a model without a text just has none.
import raw from "./info/effect-info.json";

export interface ModelInfo {
  /** The real gear the model is made after */
  basedOn?: string;
  /** What it sounds like */
  about?: string;
  /** A practical tip */
  tip?: string;
}

const table = raw as Record<string, ModelInfo>;

export const infoOf = (name: string | undefined): ModelInfo | null => (name ? (table[name] ?? null) : null);

/** The info as lines of plain text, for a tooltip */
export function infoText(name: string | undefined): string | undefined {
  const i = infoOf(name);
  if (!i) return undefined;
  return [i.basedOn && `Based on: ${i.basedOn}`, i.about, i.tip && `Tip: ${i.tip}`].filter(Boolean).join("\n");
}
