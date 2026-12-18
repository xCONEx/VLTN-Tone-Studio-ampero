// Things in the scene being played that are probably not what the player wants, from the idea of geppo1988/hompero-studio (MIT).
// Only what a patch image says: the routing of the chains is not read here, so no check depends on it.
import type { Patch } from "./lib/protocol.mjs";

export interface PatchNote {
  level: "bad" | "warn" | "info";
  text: string;
}

const AMP = 4;
const PRE_AMP = 5;
const CAB = 6;
const IR = 7;
const CLONE = 16;
const EMPTY = 0xff;

/** Possible problems of `scene` of `patch`, worst first. The names are the models' names as the screen shows them. */
export function checkScene(patch: Patch, scene: number): PatchNote[] {
  const notes: PatchNote[] = [];
  const add = (level: PatchNote["level"], text: string) => {
    if (!notes.some((n) => n.text === text)) notes.push({ level, text });
  };
  if (!patch.onoff[scene]) return notes;
  if (patch.volumes[scene] === 0) add("bad", "Patch volume is 0 in this scene: nothing will be heard.");
  const on = patch.order.filter((sid) => patch.modules[sid] !== EMPTY && patch.onoff[scene]![sid] === 1);
  const count = (...modules: number[]) => on.filter((sid) => modules.includes(patch.modules[sid]!)).length;
  const amps = count(AMP, PRE_AMP);
  const cabs = count(CAB, IR);
  const captures = count(CLONE);
  if (amps > 0 && cabs === 0 && captures === 0) add("warn", "An amp is on but no CAB or IR is: harsh on an FRFR speaker or headphones.");
  if (count(CAB) + count(IR) > 1) add("warn", "More than one CAB or IR is on: they stack.");
  if (captures > 0 && cabs > 0) add("info", "A capture plus a CAB or IR: turn the cab off if the capture already includes one.");
  if (on.length === 0 && patch.modules.some((m) => m !== EMPTY)) add("warn", "Every block is off in this scene.");
  const rank = { bad: 0, warn: 1, info: 2 } as const;
  return notes.sort((a, b) => rank[a.level] - rank[b.level]);
}
